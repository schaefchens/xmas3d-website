"""Upload the built Advent calendar to the SFTP destination in .env."""
import argparse
import base64
import hashlib
import json
import os
import re
import secrets
import subprocess
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from email.utils import parseaddr
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PRIVATE = '_advent_private'


def deploy_settings():
    settings = {}
    for line in (ROOT / '.env').read_text(encoding='utf-8').splitlines():
        if '=' not in line or line.lstrip().startswith('#'):
            continue
        key, value = line.split('=', 1)
        value = value.strip()
        if value[:1] in ("'", '"') and value[-1:] == value[:1]:
            value = value[1:-1]
        settings[key.strip().removeprefix('export ')] = value
    required = ('SITE_BASE_URL', 'SFTP_HOST', 'SFTP_PORT', 'SFTP_USER', 'SFTP_PASSWORD', 'SFTP_REMOTE_ROOT')
    if not all(settings.get(key) for key in required):
        raise SystemExit('Missing one or more deployment settings in .env.')
    url = urllib.parse.urlsplit(settings['SITE_BASE_URL'])
    if url.scheme != 'https' or not url.hostname or url.username or url.query or url.fragment:
        raise SystemExit('SITE_BASE_URL must be the public HTTPS address of the calendar.')
    if not re.fullmatch(r'[A-Za-z0-9._/-][A-Za-z0-9._/ -]*', settings['SFTP_REMOTE_ROOT']):
        raise SystemExit('Use a plain path for SFTP_REMOTE_ROOT.')
    if any(not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*', settings[key]) for key in ('SFTP_USER', 'SFTP_HOST')):
        raise SystemExit('Invalid SFTP host or user.')
    if not settings['SFTP_PORT'].isdigit():
        raise SystemExit('Invalid SFTP port.')
    return settings


def quote(path):
    return '"' + str(path).replace('\\', '\\\\').replace('"', '\\"') + '"'


def transfer(settings, commands):
    reader, writer = os.pipe()
    try:
        with os.fdopen(writer, 'w') as pipe:
            pipe.write(settings['SFTP_PASSWORD'] + '\n')
        connection = [
            'sshpass', '-d', str(reader), 'sftp', '-oBatchMode=no',
            '-oStrictHostKeyChecking=yes', '-oConnectTimeout=12', '-P', settings['SFTP_PORT'],
            '-b', '-', settings['SFTP_USER'] + '@' + settings['SFTP_HOST'],
        ]
        batch = ['cd ' + quote(settings['SFTP_REMOTE_ROOT']), *commands]
        result = subprocess.run(connection, input='\n'.join(batch) + '\n', text=True,
                                capture_output=True, pass_fds=(reader,), timeout=180)
    finally:
        os.close(reader)
    if result.returncode:
        last_command = next((line for line in reversed(result.stdout.splitlines()) if line.startswith('sftp> ')), '')
        detail = result.stderr.strip().replace(settings['SFTP_USER'], '[sftp-user]')
        raise RuntimeError(f'SFTP transfer failed. {last_command} {detail}')
    return result.stdout


def probe(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Advent deployment verification'})
    try:
        with urllib.request.urlopen(request, timeout=16) as response:
            return response.status, response.read(512)
    except urllib.error.HTTPError as error:
        return error.code, b''


def protect_private_directory(settings, url):
    probe_name = 'advent-deploy-check-' + secrets.token_hex(12) + '.txt'
    local_value = secrets.token_hex(20)
    with tempfile.TemporaryDirectory(prefix='advent-deploy-') as scratch:
        file = Path(scratch) / probe_name
        file.write_text(local_value, encoding='ascii')
        transfer(settings, [
            '-mkdir ' + PRIVATE,
            'put ' + quote(ROOT / 'app/.htaccess') + ' ' + PRIVATE + '/.htaccess',
            'put ' + quote(file) + ' ' + probe_name,
            'put ' + quote(file) + ' ' + PRIVATE + '/' + probe_name,
        ])
        try:
            if probe(url + probe_name) != (200, local_value.encode('ascii')):
                raise RuntimeError('The HTTPS address does not serve the configured SFTP directory.')
            status, _ = probe(url + PRIVATE + '/' + probe_name)
            if status not in (403, 404):
                raise RuntimeError('The host allows HTTP access to the private directory.')
        finally:
            transfer(settings, ['-rm ' + probe_name, '-rm ' + PRIVATE + '/' + probe_name])


def owner_verifier(directory):
    path = ROOT / '.maintainer-setup-key'
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        key = path.read_text(encoding='ascii').strip()
    else:
        key = secrets.token_hex(24)
        with os.fdopen(fd, 'w', encoding='ascii') as file:
            file.write(key + '\n')
    if not re.fullmatch(r'[a-f0-9]{48}', key):
        raise RuntimeError('The local maintainer setup key file is invalid.')
    verifier = hashlib.sha256(key.encode('ascii')).hexdigest()
    source = Path(directory) / 'owner-setup.php'
    source.write_text("<?php\nreturn '" + verifier + "';\n", encoding='ascii')
    return source


def mail_configuration(settings, directory, from_address=None):
    encryption = settings.get('EMAIL_SMTP_SERVER_ENCRYPTION', '').lower()
    modes = {'starttls': 'starttls', 'tls': 'starttls', 'ssl': 'smtps', 'ssl/tls': 'smtps', 'smtps': 'smtps'}
    host = settings.get('EMAIL_SMTP_SERVER', '')
    port = settings.get('EMAIL_SMTP_SERVER_PORT', '')
    username = settings.get('SENDER_EMAIL', '')
    password = settings.get('SENDER_EMAIL_PASSWORD', '')
    sender = parseaddr(from_address or settings.get('SENDER_EMAIL_FROM', ''))[1]
    if not (re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9.-]*', host) and port.isascii() and port.isdecimal()
            and len(port) <= 5 and 1 <= int(port) <= 65535 and encryption in modes and username and password
            and re.fullmatch(r"[^\s<>@]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", sender)):
        raise RuntimeError('Check the SMTP settings and public SENDER_EMAIL_FROM address in .env.')
    config = {
        'host': host, 'port': int(port), 'encryption': modes[encryption], 'username': username,
        'password': password, 'from': sender, 'baseUrl': settings['SITE_BASE_URL'],
    }
    encoded = base64.b64encode(json.dumps(config).encode('utf-8')).decode('ascii')
    source = Path(directory) / 'mail-config.php'
    with os.fdopen(os.open(source, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w', encoding='ascii') as file:
        file.write("<?php\nreturn json_decode(base64_decode('" + encoded + "'), true, flags: JSON_THROW_ON_ERROR);\n")
    return source


def file_upload(source, target):
    temporary = str(Path(target).with_name('.advent-release-' + secrets.token_hex(6) + Path(target).suffix))
    return ['put ' + quote(source) + ' ' + quote(temporary),
            'rename ' + quote(temporary) + ' ' + quote(target)]


def build_uploads(manifest):
    commands = ['-mkdir build', '-mkdir build/assets', '-mkdir build/.vite']
    for asset in sorted((ROOT / 'public/build/assets').iterdir()):
        commands += file_upload(asset, 'build/assets/' + asset.name)
    return commands + file_upload(manifest, 'build/.vite/manifest.json')


def stage_release(settings, manifest):
    commands = ['-mkdir ' + PRIVATE,
                'put ' + quote(ROOT / 'app/.htaccess') + ' ' + PRIVATE + '/.htaccess',
                '-mkdir ' + PRIVATE + '/staged']
    commands += build_uploads(manifest)
    app_sources = [ROOT / 'app' / name for name in ['events.php', 'event-demos.php', 'bootstrap.php', 'editor.php', 'account-email.php']]
    for source in [*app_sources, *sorted((ROOT / 'public').glob('*.php'))]:
        commands += file_upload(source, PRIVATE + '/staged/' + source.name)
    transfer(settings, commands)
    transfer(settings, ['ls build/.vite/manifest.json', 'ls ' + PRIVATE + '/staged/index.php'])
    print('Staged the compiled frontend and PHP source. HTTPS activation is pending.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage', action='store_true', help='Upload the frontend and inactive PHP sources while DNS or HTTPS is pending.')
    parser.add_argument('--skip-owner-setup', action='store_true', help='Deploy without creating or replacing a setup key.')
    parser.add_argument('--configure-mail', action='store_true', help='Install the SMTP configuration from .env in the private directory.')
    parser.add_argument('--mail-from', help='Set the public sender address when configuring mail.')
    args = parser.parse_args()
    if args.stage and args.configure_mail:
        parser.error('SMTP configuration requires a verified live deployment.')
    settings = deploy_settings()
    url = settings['SITE_BASE_URL'].rstrip('/') + '/'
    manifest = ROOT / 'public/build/.vite/manifest.json'
    if not manifest.is_file():
        raise SystemExit('Run npm run build before deploying.')
    entry = json.loads(manifest.read_text())['src/main.jsx']['file']
    if not (manifest.parents[1] / entry).is_file():
        raise SystemExit('The build manifest points to a missing asset.')
    root_listing = transfer(settings, ['ls -a'])
    looks_like_existing_site = re.search(r'(?<![\w/.-])(?:index\.php|index\.html)(?![\w/.-])', root_listing)
    if looks_like_existing_site and PRIVATE not in root_listing:
        raise SystemExit('The configured directory contains an existing website. Choose an empty Advent calendar directory.')
    if args.stage:
        stage_release(settings, manifest)
        return
    protect_private_directory(settings, url)
    listing = '' if args.skip_owner_setup else transfer(settings, ['ls -a ' + PRIVATE])
    commands = build_uploads(manifest)
    commands.append('-mkdir ' + PRIVATE + '/demo')
    for demo in sorted((ROOT / 'app/demo').iterdir()):
        if demo.is_file() and not demo.name.startswith('.'):
            commands += file_upload(demo, PRIVATE + '/demo/' + demo.name)
    for name in ['events.php', 'event-demos.php', 'bootstrap.php', 'editor.php', 'account-email.php']:
        commands += file_upload(ROOT / 'app' / name, PRIVATE + '/' + name)
    provision = not args.skip_owner_setup and not re.search(r'(?<![\w.-])(?:config|owner-setup)\.php(?![\w.-])', listing)
    for name in ['.htaccess', 'runtime.php', 'api.php', 'media.php', 'share-image.php']:
        commands += file_upload(ROOT / 'public' / name, name)
    commands += file_upload(ROOT / 'public/index.php', 'index.php')
    with tempfile.TemporaryDirectory(prefix='advent-private-config-') as scratch:
        if provision:
            commands += file_upload(owner_verifier(scratch), PRIVATE + '/owner-setup.php')
            commands.append('chmod 600 ' + PRIVATE + '/owner-setup.php')
        if args.configure_mail:
            commands += file_upload(mail_configuration(settings, scratch, args.mail_from), PRIVATE + '/mail-config.php')
            commands.append('chmod 600 ' + PRIVATE + '/mail-config.php')
        transfer(settings, commands)
    if provision:
        print('The one-time key is saved locally in ' + str(ROOT / '.maintainer-setup-key'))
    if probe(url)[0] != 200 or probe(url + 'build/' + entry)[0] != 200:
        raise RuntimeError('The files were uploaded, but the live app did not return HTTP 200.')
    print('Deployed and verified at ' + url)


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, urllib.error.URLError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None
