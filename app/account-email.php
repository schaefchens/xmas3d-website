<?php
declare(strict_types=1);

function accountMailSettings(): ?array
{
    static $loaded = false, $config = null;
    if (!$loaded) {
        $loaded = true;
        $path = getenv('ADVENT_MAIL_CONFIG') ?: __DIR__ . '/mail-config.php';
        if (extension_loaded('curl') && is_file($path)) {
            $config = require $path;
        }
    }
    return $config;
}

function accountMailConfig(): array
{
    return accountMailSettings() ?? throw new RequestError(503, 'Account email is currently unavailable. Try again later.');
}

function sendAccountMail(array $config, string $address, string $subject, string $body): void
{
    $from = $config['from'];
    $domain = substr(strrchr($from, '@'), 1);
    $id = bin2hex(random_bytes(16)) . '@' . $domain;
    $headers = [
        'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000',
        "Message-ID: <$id>",
        "From: Advent Calendar <$from>",
        "Reply-To: <$from>",
        "To: <$address>",
        'Subject: ' . mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n"),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    $message = implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($body));
    $offset = 0;
    $scheme = $config['encryption'] === 'smtps' ? 'smtps' : 'smtp';
    $curl = curl_init($scheme . '://' . $config['host'] . ':' . $config['port']);
    curl_setopt_array($curl, [
        CURLOPT_USE_SSL => CURLUSESSL_ALL,
        CURLOPT_USERNAME => $config['username'],
        CURLOPT_PASSWORD => $config['password'],
        CURLOPT_MAIL_FROM => $from,
        CURLOPT_MAIL_RCPT => [$address],
        CURLOPT_UPLOAD => true,
        CURLOPT_INFILESIZE => strlen($message),
        CURLOPT_READFUNCTION => static function ($handle, $input, int $length) use ($message, &$offset): string {
            $next = substr($message, $offset, $length);
            $offset += strlen($next);
            return $next;
        },
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_RETURNTRANSFER => true,
    ]);
    if (isset($config['caFile'])) {
        curl_setopt($curl, CURLOPT_CAINFO, $config['caFile']);
    }
    if (curl_exec($curl) === false) {
        // SMTP responses can contain mailbox addresses. Log the numeric error only.
        error_log('Advent SMTP delivery failed. cURL error ' . curl_errno($curl) . '.');
        throw new RequestError(503, 'The email could not be sent right now. Try again later.');
    }
}

function deliverAccountLink(array $config, string $kind, string $email, string $token, bool $german): void
{
    $filtered = ['signup-email' => 'register', 'forgot-password' => 'reset', 'request-account-verification' => 'verify'];
    $url = rtrim($config['baseUrl'], '/') . '/?maintain=1&mode=' . $filtered[$kind]
        . '&lang=' . ($german ? 'de' : 'en') . '#token=' . $token;
    [$subject, $instruction, $expiry] = $german ? match ($kind) {
        'signup-email' => ['Dein Adventskalender-Konto', 'Willkommen! Über diesen Link kannst du dein Passwort festlegen und dein Konto erstellen.', '60 Minuten'],
        'forgot-password' => ['Passwort für deinen Adventskalender zurücksetzen', 'Über diesen Link kannst du ein neues Passwort festlegen.', '30 Minuten'],
        default => ['E-Mail-Adresse für deinen Adventskalender bestätigen', 'Über diesen Link kannst du deine E-Mail-Adresse bestätigen.', '60 Minuten'],
    } : match ($kind) {
        'signup-email' => ['Your Advent calendar account', 'Welcome! Open this link to choose a password and create your account.', '60 minutes'],
        'forgot-password' => ['Reset your Advent calendar password', 'Open this link to choose a new password.', '30 minutes'],
        default => ['Verify your Advent calendar email address', 'Open this link to verify your email address.', '60 minutes'],
    };
    $note = $german
        ? "Der Link ist $expiry gültig. Falls du ihn nicht angefordert hast, kannst du diese E-Mail ignorieren."
        : "This link expires in $expiry. If you did not request it, you can ignore this email.";
    sendAccountMail($config, $email, $subject, "$instruction\n\n$url\n\n$note");
}

function allowAccountEmail(array &$state, string $email, int $now): bool
{
    $window = $now - 600;
    $state['mailAttempts'] = array_filter($state['mailAttempts'] ?? [], static fn ($value) => $value['since'] >= $window);
    $ip = hash('sha256', 'ip:' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $address = hash('sha256', 'email:' . $email);
    $initial = ['since' => $now, 'count' => 0, 'last' => 0];
    $client = $state['mailAttempts'][$ip] ?? $initial;
    if ($client['count'] >= 15) {
        return false;
    }
    $client['count']++;
    $state['mailAttempts'][$ip] = $client;
    $target = $state['mailAttempts'][$address] ?? $initial;
    if ($target['count'] >= 3 || $target['last'] > $now - 60) {
        return false;
    }
    $target['count']++;
    $target['last'] = $now;
    $state['mailAttempts'][$address] = $target;
    return true;
}

function requestAccountEmail(string $kind, array $body): array
{
    $config = accountMailConfig();
    $email = $kind === 'request-account-verification' ? null : emailField($body);
    $token = bin2hex(random_bytes(32));
    $key = hash('sha256', $token);
    $recipient = accessState(static function (array &$state) use ($kind, $email, $key) {
        $account = $email === null ? requireAccount($state) : ($state['accounts'][$email] ?? null);
        $address = $email ?? $account['email'];
        $now = time();
        if (!allowAccountEmail($state, $address, $now)) {
            return null;
        }
        $eligible = match ($kind) {
            'signup-email' => $account === null,
            'forgot-password' => !empty($account['emailVerified']),
            'request-account-verification' => empty($account['emailVerified']),
        };
        if (!$eligible) {
            return null;
        }
        $state['mailTokens'] = array_filter($state['mailTokens'] ?? [], static fn ($item) => $item['expires'] >= $now);
        $state['mailTokens'][$key] = [
            'email' => $address, 'kind' => $kind, 'version' => $account['version'] ?? null,
            'expires' => $now + ($kind === 'forgot-password' ? 1800 : 3600),
        ];
        return $address;
    }, true);
    if ($recipient !== null) {
        try {
            deliverAccountLink($config, $kind, $recipient, $token, ($body['language'] ?? '') === 'de');
        } catch (RequestError $error) {
            accessState(static function (array &$state) use ($key) { unset($state['mailTokens'][$key]); }, true);
            if ($kind === 'request-account-verification') {
                throw $error;
            }
        }
    }
    return ['emailRequested' => true];
}

function redeemAccountEmail(string $action, array $body): array
{
    accountMailConfig();
    $token = $body['token'] ?? null;
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D', $token)) {
        throw new RequestError(400, 'This email link is invalid or has expired. Request a new one.');
    }
    $key = hash('sha256', $token);
    $kind = match ($action) {
        'register' => 'signup-email', 'reset-password' => 'forgot-password', 'verify-account-email' => 'request-account-verification',
    };
    $password = $action === 'verify-account-email' ? null : passwordField($body);
    $result = accessState(static function (array &$state) use ($key, $kind, $password) {
        $entry = $state['mailTokens'][$key] ?? null;
        $account = $state['accounts'][$entry['email'] ?? ''] ?? null;
        if (!$entry || $entry['kind'] !== $kind || $entry['expires'] < time()
            || ($account['version'] ?? null) !== $entry['version']) {
            throw new RequestError(400, 'This email link is invalid or has expired. Request a new one.');
        }
        $email = $entry['email'];
        if ($kind === 'signup-email') {
            $account = newAccount($email, 'maintainer', $password, false, bin2hex(random_bytes(12)));
        } elseif ($kind === 'forgot-password') {
            $account = newAccount($email, $account['role'], $password, false, accountWorkspace($account));
        }
        $account['emailVerified'] = true;
        $state['accounts'][$email] = $account;
        $state['mailTokens'] = array_filter($state['mailTokens'], static fn ($item) => $item['email'] !== $email);
        return $account;
    }, true);
    if ($action === 'verify-account-email') {
        return ['emailVerified' => true];
    }
    signIn($result);
    return ['account' => accountView($result), 'csrf' => $_SESSION['csrf']];
}
