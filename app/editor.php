<?php
declare(strict_types=1);

function emailField(array $body): string
{
    $email = strtolower(field($body, 'email', 254, true));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new RequestError(400, 'Enter a valid email address.');
    }
    return $email;
}

function passwordField(array $body): string
{
    $password = $body['password'] ?? '';
    if (!is_string($password) || strlen($password) < 12 || strlen($password) > 72 || str_contains($password, "\0")) {
        throw new RequestError(400, 'Use a password of 12 to 72 bytes.');
    }
    return $password;
}

function newAccount(string $email, string $role, string $password, bool $temporary, string $workspace = 'main'): array
{
    return [
        'email' => $email, 'role' => $role, 'temporary' => $temporary, 'workspace' => $workspace,
        'hash' => password_hash($password, PASSWORD_DEFAULT), 'version' => bin2hex(random_bytes(16)),
    ];
}

function attemptKey(string $action): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    return hash('sha256', $action === 'signup' ? "signup:$ip" : $ip);
}

function limitSignIn(array &$state, string $action): bool
{
    $cutoff = time() - 600;
    $key = attemptKey($action);
    $state['attempts'] = array_filter($state['attempts'], static fn ($value) => $value['since'] >= $cutoff);
    $attempts = $state['attempts'][$key] ?? ['since' => time(), 'count' => 0];
    if ($attempts['count'] >= 12) {
        return false;
    }
    $attempts['count']++;
    $state['attempts'][$key] = $attempts;
    return true;
}

function setupAvailable(): bool
{
    $settings = settings();
    $key = $settings['setup_token'];
    return validSetupHash($settings['setup_token_hash'])
        || (strlen($key) >= 24 && $key !== 'REPLACE_WITH_YOUR_RANDOM_SETUP_KEY');
}

function needsOwner(array $state): bool
{
    foreach ($state['accounts'] as $account) {
        if ($account['role'] === 'owner') {
            return false;
        }
    }
    return true;
}

function validSetupHash(string $hash): bool
{
    return preg_match('/^[a-f0-9]{64}$/D', $hash) === 1;
}

function acceptsSetupKey(string $key): bool
{
    $settings = settings();
    if (validSetupHash($settings['setup_token_hash'])) {
        return hash_equals($settings['setup_token_hash'], hash('sha256', $key));
    }
    return setupAvailable() && hash_equals($settings['setup_token'], $key);
}

function authenticate(string $action, array $body): array
{
    $email = emailField($body);
    $password = passwordField($body);
    $setupKey = $action === 'setup' ? field($body, 'setupKey', 256, true) : '';
    $result = accessState(static function (array &$state) use ($action, $email, $password, $setupKey) {
        if (!limitSignIn($state, $action)) {
            return new RequestError(429, 'Too many sign-in attempts. Try again in ten minutes.');
        }
        if ($action === 'setup') {
            if (!needsOwner($state) || !acceptsSetupKey($setupKey)) {
                return new RequestError(403, 'The setup key is invalid or setup is closed.');
            }
            if (isset($state['accounts'][$email])) {
                return new RequestError(409, 'This email already has an account.');
            }
            return $state['accounts'][$email] = newAccount($email, 'owner', $password, false);
        }
        if ($action === 'signup') {
            if (isset($state['accounts'][$email])) {
                return new RequestError(409, 'This email already has an account.');
            }
            return $state['accounts'][$email] = newAccount($email, 'maintainer', $password, false, bin2hex(random_bytes(12)));
        }
        $account = $state['accounts'][$email] ?? null;
        $matches = password_verify($password, $account['hash'] ?? '$2y$12$4GFMsrvO/1KN/7sAVP3kPuCQKc20kj9rt/Et3nXZOtFL55YDUn5li');
        if (!$account || !$matches) {
            return new RequestError(401, 'The email or password is incorrect.');
        }
        unset($state['attempts'][attemptKey($action)]);
        return $account;
    }, true);
    if ($result instanceof RequestError) {
        throw $result;
    }
    signIn($result);
    return ['account' => accountView($result), 'csrf' => $_SESSION['csrf'], 'setup' => needsOwner(readState())];
}

function canManageTeam(array $account): bool
{
    return in_array($account['role'], ['owner', 'maintainer'], true);
}

function moderationView(array $state): array
{
    $maintainers = [];
    foreach ($state['accounts'] as $account) {
        if ($account['role'] === 'maintainer') {
            $maintainers[accountWorkspace($account)] = $account['email'];
        }
    }
    $calendars = [];
    foreach ($state['calendars'] as $calendar) {
        $workspace = calendarWorkspace($calendar);
        if ($workspace !== 'main') {
            $calendars[] = [
                'id' => calendarId($calendar), 'url' => calendarUrl($calendar),
                'year' => $calendar['year'], 'title' => $calendar['title'],
                'maintainer' => $maintainers[$workspace] ?? '',
                'published' => $calendar['published'], 'moderated' => !empty($calendar['moderated']),
            ];
        }
    }
    return array_reverse($calendars);
}

function studioView(array $state, array $account): array
{
    $workspace = accountWorkspace($account);
    $calendars = array_values(array_map('editingView', array_filter(
        $state['calendars'], static fn ($calendar) => calendarWorkspace($calendar) === $workspace
    )));
    usort($calendars, static fn ($a, $b) => $b['year'] <=> $a['year']);
    $view = [
        'calendars' => $calendars,
        'maintainers' => canManageTeam($account) ? array_values(array_map('accountView', array_filter(
            $state['accounts'], static fn ($member) => accountWorkspace($member) === $workspace
        ))) : [],
        'maxUpload' => ini_get('upload_max_filesize'),
    ];
    if ($account['role'] === 'owner') {
        $view['moderation'] = moderationView($state);
        $view['defaultGiftReceivers'] = defaultGiftReceivers($state);
        $view['defaultGiftRevision'] = $state['defaultGiftRevision'] ?? 0;
    }
    return $view;
}

function updateSite(string $action, array $body): array
{
    return accessState(static function (array &$state) use ($action, $body) {
        if (requireAccount($state)['role'] !== 'owner') {
            throw new RequestError(403, 'Only the supermaintainer can manage the site.');
        }
        if ($action === 'save-default-gifts') {
            $revision = $state['defaultGiftRevision'] ?? 0;
            verifyRevision($body, $revision);
            $state['defaultGiftReceivers'] = giftReceiverList($body['giftReceivers'] ?? null);
            $state['defaultGiftRevision'] = $revision + 1;
            return ['defaultGiftReceivers' => defaultGiftReceivers($state), 'defaultGiftRevision' => $state['defaultGiftRevision']];
        }
        $calendar = requestedCalendar($state, ['calendar' => $body['calendar'] ?? '']);
        if (!$calendar || calendarWorkspace($calendar) === 'main') {
            throw new RequestError(404, 'That calendar does not exist.');
        }
        if (!is_bool($body['moderated'] ?? null)) {
            throw new RequestError(400, 'Invalid request data.');
        }
        $key = calendarKey(calendarWorkspace($calendar), $calendar['year']);
        if ($body['moderated'] !== !empty($calendar['moderated'])) {
            $state['calendars'][$key]['moderated'] = $body['moderated'];
            $state['calendars'][$key]['revision']++;
        }
        return ['moderation' => moderationView($state)];
    }, true);
}

function youtubeId(string $value): string
{
    if ($value === '') {
        return '';
    }
    $url = parse_url($value);
    $host = strtolower($url['host'] ?? '');
    $path = $url['path'] ?? '';
    $candidate = '';
    if (($url['scheme'] ?? '') === 'https') {
        if ($host === 'youtu.be') {
            $candidate = trim($path, '/');
        } elseif (in_array($host, ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'], true)) {
            if ($path === '/watch') {
                parse_str($url['query'] ?? '', $query);
                $candidate = $query['v'] ?? '';
            } elseif (preg_match('~^/(?:embed|shorts|live)/([^/]+)/?$~', $path, $matches)) {
                $candidate = $matches[1];
            }
        }
    }
    if (!is_string($candidate) || !preg_match('/^[A-Za-z0-9_-]{11}$/D', $candidate)) {
        throw new RequestError(400, 'Enter an HTTPS YouTube video link.');
    }
    return $candidate;
}

function externalLink(string $url): string
{
    if ($url === '') {
        return '';
    }
    $parts = parse_url($url);
    if (empty($parts['host']) || !in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
        || isset($parts['user']) || isset($parts['pass']) || preg_match('/[\x00-\x20\x7f\\\\]/', $url)) {
        throw new RequestError(400, 'Enter a valid HTTP or HTTPS link.');
    }
    return $url;
}

function giftReceiverList(mixed $raw): array
{
    $receivers = is_string($raw) ? json_decode($raw, true) : $raw;
    if (!is_array($receivers) || !array_is_list($receivers)) {
        throw new RequestError(400, 'Enter a valid list of gift receivers.');
    }
    return array_map(static function ($receiver) {
        if (!is_array($receiver)) {
            throw new RequestError(400, 'Enter a valid list of gift receivers.');
        }
        return [
            'title' => field($receiver, 'title', 100, true),
            'text' => field($receiver, 'text', 500, true),
            'textDe' => field($receiver, 'textDe', 500),
            'link' => externalLink(field($receiver, 'link', 2048, true)),
        ];
    }, $receivers);
}

function doorText(array $body, string $key): string
{
    if (isset($body[$key]) && is_string($body[$key])) {
        $body[$key] = str_replace(["\r\n", "\r"], "\n", $body[$key]);
    }
    return field($body, $key, DOOR_TEXT_LIMIT);
}

function assetPath(array $asset): string
{
    $dir = !empty($asset['demo']) ? __DIR__ . '/demo' : settings()['data_dir'] . '/uploads';
    return $dir . '/' . basename($asset['file']);
}

function replaceAsset(?array $current, string $slot, array $body, array &$created, array &$retired): ?array
{
    $upload = $_FILES[$slot] ?? null;
    $failure = $upload['error'] ?? UPLOAD_ERR_NO_FILE;
    $remove = ($body['remove_' . $slot] ?? '') === '1';
    if ($failure === UPLOAD_ERR_NO_FILE && !$remove) {
        return $current;
    }
    if ($current && empty($current['demo'])) {
        $retired[] = assetPath($current);
    }
    if ($failure === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if ($failure !== UPLOAD_ERR_OK || $upload['size'] < 1 || $upload['size'] > 100 * 1024 * 1024) {
        throw new RequestError(400, 'This file could not be uploaded. Check the hosting upload limit and the 100 MB application limit.');
    }
    $images = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
    $audio = ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm'];
    $video = ['video/mp4', 'video/webm', 'video/ogg'];
    $allowed = match ($slot) {
        'cover', 'image' => $images,
        'music' => $audio,
        'extra' => array_merge($images, $audio, $video),
    };
    $type = (new finfo(FILEINFO_MIME_TYPE))->file($upload['tmp_name']);
    if ($type === 'application/ogg') {
        $type = match (strtolower(pathinfo($upload['name'], PATHINFO_EXTENSION))) {
            'ogv' => 'video/ogg',
            'ogg', 'oga' => 'audio/ogg',
            default => $type,
        };
    }
    if (!in_array($type, $allowed, true)) {
        throw new RequestError(400, 'This file type is not supported for that upload.');
    }
    if (in_array($type, $images, true)) {
        $dimensions = @getimagesize($upload['tmp_name']);
        if (!$dimensions || max($dimensions[0], $dimensions[1]) > 12000 || $dimensions[0] * $dimensions[1] > 40000000) {
            throw new RequestError(400, 'Use a valid image with at most 40 megapixels and 12,000 pixels on each side.');
        }
    }
    $dir = settings()['data_dir'] . '/uploads';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('Upload storage is unavailable.');
    }
    $file = bin2hex(random_bytes(20));
    if (!move_uploaded_file($upload['tmp_name'], "$dir/$file")) {
        throw new RuntimeException('The uploaded file could not be stored.');
    }
    chmod("$dir/$file", 0600);
    $created[] = "$dir/$file";
    return ['file' => $file, 'type' => $type];
}

function readyDoor(array $door): bool
{
    return $door['title'] !== '' && $door['text'] !== '' && ($door['image'] || $door['extra'] || $door['youtube'] !== '');
}

function updateCalendarEffects(array $current, mixed $submitted): array
{
    if (!is_array($submitted)) {
        throw new RequestError(400, 'Choose valid calendar effects.');
    }
    $effects = $current + CALENDAR_EFFECTS;
    foreach ($submitted as $name => $enabled) {
        if (!array_key_exists($name, CALENDAR_EFFECTS) || !in_array($enabled, [true, false, '0', '1'], true)) {
            throw new RequestError(400, 'Choose valid calendar effects.');
        }
        $effects[$name] = $enabled === '1' || $enabled === true;
    }
    return $effects;
}

function assertPublishable(array $calendar): void
{
    if (!$calendar['cover']) {
        throw new RequestError(400, 'Upload a full-cover image before publishing.');
    }
    $missing = [];
    foreach ($calendar['doors'] as $day => $door) {
        if (!readyDoor($door)) {
            $missing[] = $day;
        }
    }
    if ($missing) {
        throw new RequestError(400, 'Add a title, text, and media for doors ' . implode(', ', $missing) . ' before publishing.');
    }
}

function saveCalendar(string $action, array $body): array
{
    $year = integer($body['year'] ?? null, 1900, 9999);
    $created = [];
    $retired = [];
    $committed = false;
    try {
        $calendar = accessState(static function (array &$state) use ($action, $body, $year, &$created, &$retired) {
            $workspace = accountWorkspace(requireAccount($state));
            $key = calendarKey($workspace, $year);
            if ($action === 'create-calendar') {
                if (isset($state['calendars'][$key])) {
                    throw new RequestError(409, 'A calendar already exists for that year.');
                }
                return $state['calendars'][$key] = emptyCalendar($year, field($body, 'title', 80, true), $workspace);
            }
            if (!isset($state['calendars'][$key])) {
                throw new RequestError(404, 'That calendar does not exist.');
            }
            $calendar = &$state['calendars'][$key];
            if ($action === 'save-calendar') {
                verifyRevision($body, $calendar['revision']);
                $timezone = field($body, 'timezone', 100, true);
                if (!in_array($timezone, DateTimeZone::listIdentifiers(), true)) {
                    throw new RequestError(400, 'Use an IANA timezone such as Europe/Berlin.');
                }
                $layout = $body['layout'] ?? $calendar['layout'] ?? 'scattered';
                if (!in_array($layout, ['scattered', 'grid'], true)) {
                    throw new RequestError(400, 'Choose either the scattered or grid layout.');
                }
                $orientation = $body['orientation'] ?? $calendar['orientation'] ?? 'landscape';
                $viewerMode = $body['viewerMode'] ?? $calendar['viewerMode'] ?? 'optional';
                if (!in_array($orientation, ['landscape', 'portrait'], true)
                    || !in_array($viewerMode, ['standard', 'optional', 'focus'], true)) {
                    throw new RequestError(400, 'Choose a valid orientation and viewer mode.');
                }
                $musicPlayback = $body['musicPlayback'] ?? $calendar['musicPlayback'] ?? 'repeat';
                if (!in_array($musicPlayback, ['repeat', 'once'], true)) {
                    throw new RequestError(400, 'Choose a valid music playback mode.');
                }
                $calendar['title'] = field($body, 'title', 80, true);
                $calendar['description'] = field($body, 'description', 400);
                foreach (['titleDe' => 80, 'descriptionDe' => 400] as $key => $limit) {
                    if (array_key_exists($key, $body)) {
                        $calendar[$key] = field($body, $key, $limit);
                    }
                }
                $calendar['timezone'] = $timezone;
                $calendar['layout'] = $layout;
                $calendar['orientation'] = $orientation;
                $calendar['viewerMode'] = $viewerMode;
                $calendar['musicPlayback'] = $musicPlayback;
                if (array_key_exists('effects', $body)) {
                    $calendar['effects'] = updateCalendarEffects($calendar['effects'] ?? [], $body['effects']);
                }
                if (array_key_exists('giftReceivers', $body)) {
                    $calendar['giftReceivers'] = giftReceiverList($body['giftReceivers']);
                    $calendar['giftReceiversCustomized'] = true;
                }
                $calendar['cover'] = replaceAsset($calendar['cover'], 'cover', $body, $created, $retired);
                $calendar['music'] = replaceAsset($calendar['music'], 'music', $body, $created, $retired);
                $calendar['published'] = ($body['published'] ?? '') === '1';
                if ($calendar['published']) {
                    assertPublishable($calendar);
                }
                $calendar['revision']++;
            } else {
                $day = integer($body['day'] ?? null, 1, 24);
                $door = &$calendar['doors'][$day];
                verifyRevision($body, $door['revision']);
                $size = $body['size'] ?? $door['size'] ?? 'random';
                $format = $body['mediaFormat'] ?? $door['mediaFormat'] ?? 'auto';
                if (!in_array($size, ['random', 'extra-small', 'small', 'medium', 'large', 'extra-large'], true)
                    || !in_array($format, ['auto', 'landscape', 'portrait', 'square'], true)) {
                    throw new RequestError(400, 'Choose a valid door size and media format.');
                }
                $door['title'] = field($body, 'title', 100);
                $door['text'] = doorText($body, 'text');
                $door['size'] = $size;
                $door['mediaFormat'] = $format;
                if (array_key_exists('link', $body)) {
                    $door['link'] = externalLink(field($body, 'link', 2048));
                }
                if (array_key_exists('titleDe', $body)) {
                    $door['titleDe'] = field($body, 'titleDe', 100);
                }
                if (array_key_exists('textDe', $body)) {
                    $door['textDe'] = doorText($body, 'textDe');
                }
                $door['youtube'] = youtubeId(field($body, 'youtube', 500));
                $door['image'] = replaceAsset($door['image'], 'image', $body, $created, $retired);
                $door['extra'] = replaceAsset($door['extra'], 'extra', $body, $created, $retired);
                if ($door['extra'] && $door['youtube'] !== '') {
                    throw new RequestError(400, 'Choose an extra upload or a YouTube video.');
                }
                if ($calendar['published'] && !readyDoor($door)) {
                    throw new RequestError(400, 'A published door needs a title, text, and media.');
                }
                $door['revision']++;
            }
            return $calendar;
        }, true);
        $committed = true;
        return ['calendar' => editingView($calendar)];
    } finally {
        foreach ($committed ? $retired : $created as $path) {
            @unlink($path);
        }
    }
}

function updateAccount(string $action, array $body): array
{
    $password = passwordField($body);
    $changed = accessState(static function (array &$state) use ($action, $body, $password) {
        $account = requireAccount($state, $action === 'change-password');
        if ($action === 'change-password') {
            $current = $body['currentPassword'] ?? null;
            if (!is_string($current) || !password_verify($current, $account['hash'])) {
                throw new RequestError(400, 'The current password is incorrect.');
            }
            if (password_verify($password, $account['hash'])) {
                throw new RequestError(400, 'Choose a different password.');
            }
            $email = $account['email'];
            return $state['accounts'][$email] = newAccount($email, $account['role'], $password, false, accountWorkspace($account))
                + ['emailVerified' => !empty($account['emailVerified'])];
        }
        if (!canManageTeam($account)) {
            throw new RequestError(403, 'Only the calendar owner can manage maintainers.');
        }
        $email = emailField($body);
        if ($action === 'add-maintainer' && isset($state['accounts'][$email])) {
            throw new RequestError(409, 'This email already has an account.');
        }
        $workspace = accountWorkspace($account);
        $member = $state['accounts'][$email] ?? [];
        if ($action === 'reset-maintainer' && (($member['role'] ?? '') !== 'editor' || accountWorkspace($member) !== $workspace)) {
            throw new RequestError(404, 'That maintainer could not be found.');
        }
        return $state['accounts'][$email] = newAccount($email, 'editor', $password, true, $workspace)
            + ['emailVerified' => !empty($member['emailVerified'])];
    }, true);
    if ($action === 'change-password') {
        signIn($changed);
        return ['account' => accountView($changed), 'csrf' => $_SESSION['csrf']];
    }
    return ['maintainer' => accountView($changed)];
}
