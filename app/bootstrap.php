<?php
declare(strict_types=1);

const DOOR_TEXT_LIMIT = 30000;
const CALENDAR_EFFECTS = [
    'snow' => true, 'petals' => false, 'lighting' => true, 'sparkles' => true, 'sound' => true, 'vibration' => true,
];

final class RequestError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function settings(): array
{
    static $settings;
    if ($settings !== null) {
        return $settings;
    }
    $env = array_filter([
        'setup_token' => getenv('ADVENT_SETUP_TOKEN'),
        'setup_token_hash' => getenv('ADVENT_SETUP_TOKEN_HASH'),
        'data_dir' => getenv('ADVENT_DATA_DIR'),
    ], static fn ($value) => $value !== false && $value !== '');
    return $settings = $env + (is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : []) + [
        'setup_token' => '',
        'setup_token_hash' => is_file(__DIR__ . '/owner-setup.php') ? require __DIR__ . '/owner-setup.php' : '',
        'data_dir' => basename(__DIR__) === '_advent_private' ? __DIR__ . '/storage' : dirname(__DIR__) . '/var',
        'seed_demo' => true,
        'timezone' => 'Europe/Berlin',
    ];
}

function emptyCalendar(int $year, string $title, string $workspace = 'main'): array
{
    return [
        'year' => $year,
        'workspace' => $workspace,
        'title' => $title,
        'titleDe' => '',
        'description' => 'A little wonder behind every door. A new surprise every day until Christmas.',
        'descriptionDe' => 'Hinter jedem Türchen steckt ein kleines Wunder. Bis Weihnachten wartet jeden Tag eine neue Überraschung.',
        'timezone' => settings()['timezone'],
        'layout' => 'scattered',
        'orientation' => 'landscape',
        'viewerMode' => 'optional',
        'giftReceivers' => [],
        'published' => false,
        'cover' => null,
        'coverVideo' => null,
        'background' => null,
        'backgroundVideo' => null,
        'music' => null,
        'musicPlayback' => 'repeat',
        'effects' => CALENDAR_EFFECTS,
        'revision' => 0,
        'doors' => array_fill(1, 24, emptyDoor()),
    ];
}

function emptyDoor(): array
{
    return [
        'title' => '', 'text' => '', 'image' => null, 'extra' => null, 'youtube' => '',
        'soundtrack' => null, 'soundtrackPlayback' => 'once', 'revision' => 0,
    ];
}

function demoAsset(string $name, string $type): array
{
    return ['file' => $name, 'type' => $type, 'demo' => true];
}

function standardGiftReceivers(): array
{
    return [[
        'title' => 'Open Doors',
        'text' => 'If you’d like to give this Advent, you can support persecuted Christians through Open Doors.',
        'textDe' => 'Wenn du im Advent etwas schenken möchtest, kannst du über Open Doors verfolgte Christen unterstützen.',
        'link' => 'https://www.opendoors.de/aktiv-werden/spenden/jetzt-spenden',
    ], [
        'title' => 'Hilfsaktion Märtyrerkirche',
        'text' => 'Help Hilfsaktion Märtyrerkirche support Christians facing persecution.',
        'textDe' => 'Hilf der Hilfsaktion Märtyrerkirche, verfolgte Christen zu unterstützen.',
        'link' => 'https://verfolgte-christen.org/spenden/',
    ], [
        'title' => 'DKMS',
        'text' => 'Help DKMS find stem cell donors for people with leukemia and other blood cancers.',
        'textDe' => 'Hilf der DKMS, Stammzellspender für Menschen mit Leukämie und anderen Blutkrebsarten zu finden.',
        'link' => 'https://www.dkms.de/aktiv-werden/geld-spenden',
    ]];
}

function defaultGiftReceivers(array $state): array
{
    return ($state['defaultGiftReceivers'] ?? []) ?: standardGiftReceivers();
}

function calendarGiftReceivers(array $calendar): array
{
    $list = $calendar['giftReceivers'] ?? [];
    // The original demo prefilled a single receiver. Let that unedited list inherit the site defaults.
    if (empty($calendar['giftReceiversCustomized']) && calendarId($calendar) === 'main-2026'
        && $list === [standardGiftReceivers()[0]]) {
        return [];
    }
    return $list;
}

function initialData(): array
{
    $data = ['accounts' => [], 'calendars' => [], 'attempts' => []];
    if (!settings()['seed_demo']) {
        return $data;
    }
    $year = 2026;
    $calendar = emptyCalendar($year, 'December After Dark');
    $calendar['description'] = 'A little wonder behind every door. Explore a snowy village and discover a new surprise every day until Christmas.';
    $calendar['descriptionDe'] = 'Hinter jedem Türchen steckt ein kleines Wunder. Entdecke ein verschneites Dorf und jeden Tag bis Weihnachten eine neue Überraschung.';
    $calendar['published'] = true;
    $calendar['cover'] = demoAsset('cover.webp', 'image/webp');
    $calendar['music'] = demoAsset('winter-waltz.mp3', 'audio/mpeg');
    foreach (require __DIR__ . '/demo/messages.php' as $index => [$title, $text]) {
        $day = $index + 1;
        $calendar['doors'][$day]['title'] = $title;
        $calendar['doors'][$day]['text'] = $text;
        $calendar['doors'][$day]['image'] = demoAsset("day-$day.webp", 'image/webp');
    }
    $data['calendars'][$year] = $calendar;
    return $data;
}

function readState(): array
{
    $state = accessState(static fn (array $state) => $state);
    $seedDemos = settings()['seed_demo'] && isset($state['calendars'][2026]);
    $needsEvents = $seedDemos && empty($state['eventDemosInstalled']) && function_exists('eventDemoAssetsAvailable') && eventDemoAssetsAvailable();
    $needsBackdrops = $seedDemos && empty($state['demoBackgroundsInstalled']) && ($needsEvents || !empty($state['eventDemosInstalled']))
        && function_exists('demoBackgroundAssetsAvailable') && demoBackgroundAssetsAvailable();
    $removeDemoLoops = !empty($state['demoVideoLoopsInstalled']) && function_exists('removeDemoVideoLoops');
    $pendingBackdropVideos = $seedDemos && ($needsBackdrops || !empty($state['demoBackgroundsInstalled']))
        && function_exists('pendingDemoBackdropVideos') ? pendingDemoBackdropVideos($state) : [];
    $needsDemoMusic = $seedDemos && empty($state['eventDemoMusicInstalled'])
        && ($needsEvents || !empty($state['eventDemosInstalled']))
        && function_exists('eventDemoMusicAvailable') && eventDemoMusicAvailable();
    if (!$needsEvents && !$needsBackdrops && !$removeDemoLoops && !$pendingBackdropVideos && !$needsDemoMusic) return $state;
    return accessState(static function (array &$latest) use ($needsEvents, $needsBackdrops, $removeDemoLoops, $pendingBackdropVideos, $needsDemoMusic) {
        if ($needsEvents) installEventDemos($latest);
        if ($needsBackdrops) installDemoBackgrounds($latest);
        if ($removeDemoLoops) removeDemoVideoLoops($latest);
        if ($pendingBackdropVideos) installDemoBackdropVideos($latest, $pendingBackdropVideos);
        if ($needsDemoMusic) installEventDemoMusic($latest);
        return $latest;
    }, true);
}

function accessState(callable $work, bool $write = false): mixed
{
    $dir = settings()['data_dir'];
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('Calendar storage is unavailable.');
    }
    $lock = fopen("$dir/state.lock", 'c');
    if ($lock === false) {
        throw new RuntimeException('Calendar storage lock is unavailable.');
    }
    try {
        if (!flock($lock, $write ? LOCK_EX : LOCK_SH)) {
            throw new RuntimeException('Calendar storage could not be locked.');
        }
        $path = "$dir/state.json";
        $state = is_file($path)
            ? json_decode(file_get_contents($path), true, flags: JSON_THROW_ON_ERROR)
            : initialData();
        $result = $work($state);
        if ($write) {
            $temporary = tempnam($dir, 'state-');
            if ($temporary === false) {
                throw new RuntimeException('Calendar storage could not be prepared.');
            }
            try {
                $json = json_encode($state, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
                if (file_put_contents($temporary, $json) !== strlen($json) || !rename($temporary, $path)) {
                    throw new RuntimeException('Calendar storage could not be saved.');
                }
            } finally {
                if (is_file($temporary)) {
                    unlink($temporary);
                }
            }
        }
        return $result;
    } finally {
        fclose($lock);
    }
}

function calendarDate(array $calendar): DateTimeImmutable
{
    return new DateTimeImmutable('now', new DateTimeZone($calendar['timezone']));
}

function calendarWorkspace(array $calendar): string
{
    return $calendar['workspace'] ?? 'main';
}

function accountWorkspace(array $account): string
{
    return $account['workspace'] ?? 'main';
}

function calendarKey(string $workspace, int $year, ?string $edition = null): int|string
{
    if ($edition !== null) return "$workspace-$year-$edition";
    return $workspace === 'main' ? $year : "$workspace-$year";
}

function calendarId(array $calendar): string
{
    $workspace = calendarWorkspace($calendar);
    $year = $calendar['year'];
    return isset($calendar['edition']) ? "$workspace-$year-" . $calendar['edition'] : "$workspace-$year";
}

function calendarRecordKey(array $calendar): int|string
{
    return calendarKey(calendarWorkspace($calendar), $calendar['year'], $calendar['edition'] ?? null);
}

function calendarUrl(array $calendar): string
{
    return './?' . http_build_query(calendarQuery($calendar));
}

function calendarQuery(array $calendar): array
{
    return calendarWorkspace($calendar) === 'main' && !isset($calendar['edition'])
        ? ['year' => $calendar['year']] : ['calendar' => calendarId($calendar)];
}

function requestedCalendar(array $state, array $query): ?array
{
    if (isset($query['calendar'])) {
        if (!is_string($query['calendar']) || !preg_match('/^(main|[a-f0-9]{24})-([1-9][0-9]{3})(?:-([a-f0-9]{12}))?$/D', $query['calendar'], $id)) {
            return null;
        }
        return $state['calendars'][calendarKey($id[1], (int) $id[2], $id[3] ?? null)] ?? null;
    }
    $year = integer($query['year'] ?? null, 1900, 9999);
    return $state['calendars'][$year] ?? null;
}

function calendarIsPublic(?array $calendar): bool
{
    return !empty($calendar['published']) && empty($calendar['moderated']);
}

function isCalendarPreview(array $query): bool
{
    return ($query['preview'] ?? '') === '1';
}

function requestedPreviewCalendar(array $state, array $query): array
{
    startSession();
    $account = requireAccount($state);
    $calendar = requestedCalendar($state, $query);
    if (!$calendar || calendarWorkspace($calendar) !== accountWorkspace($account)) {
        throw new RequestError(404, 'This calendar is unavailable.');
    }
    return $calendar;
}

function mediaUrl(array $calendar, string $slot, int $day = 0, ?string $receipt = null): ?string
{
    $asset = $day ? ($calendar['doors'][$day][$slot] ?? null) : ($calendar[$slot] ?? null);
    if ($asset === null) {
        return null;
    }
    return 'media.php?' . http_build_query(calendarQuery($calendar) + [
        'slot' => $slot,
        'day' => $day ?: null, 'v' => substr(hash('sha256', $asset['file']), 0, 12),
        'receipt' => $receipt,
    ]);
}

function shareImageUrl(array $calendar): ?string
{
    $cover = $calendar['cover'];
    if (!$cover) {
        return null;
    }
    return 'share-image.php?' . http_build_query(calendarQuery($calendar) + [
        'v' => substr(hash('sha256', $cover['file']), 0, 12),
    ]);
}

function doorView(array $calendar, int $day, ?string $receipt = null): array
{
    $door = $calendar['doors'][$day];
    $demo = [];
    if (calendarId($calendar) === 'main-2026' && $day <= 24 && (!isset($door['titleDe']) || !isset($door['textDe']))) {
        static $original, $german;
        $original ??= require __DIR__ . '/demo/messages.php';
        $german ??= require __DIR__ . '/demo/messages-de.php';
        if ($original[$day - 1] === [$door['title'], $door['text']]) {
            $demo = $german[$day - 1];
        }
    }
    return [
        'day' => $day, 'title' => $door['title'], 'text' => $door['text'],
        'titleDe' => $door['titleDe'] ?? $demo[0] ?? '',
        'textDe' => $door['textDe'] ?? $demo[1] ?? '',
        'size' => $door['size'] ?? 'random',
        'mediaFormat' => $door['mediaFormat'] ?? 'auto',
        'link' => $door['link'] ?? '',
        'image' => mediaUrl($calendar, 'image', $day, $receipt),
        'extra' => mediaUrl($calendar, 'extra', $day, $receipt),
        'extraType' => $door['extra']['type'] ?? null,
        'youtube' => $door['youtube'],
        'soundtrack' => mediaUrl($calendar, 'soundtrack', $day, $receipt),
        'soundtrackPlayback' => $door['soundtrackPlayback'] ?? 'once',
    ];
}

function calendarEffects(array $calendar): array
{
    return ($calendar['effects'] ?? []) + ['petals' => calendarDesign($calendar)['theme'] === 'easter'] + CALENDAR_EFFECTS;
}

function calendarView(array $calendar): array
{
    $date = calendarDate($calendar);
    $doors = activeDoors($calendar);
    return [
        'id' => calendarId($calendar), 'url' => calendarUrl($calendar),
        'year' => $calendar['year'], 'title' => $calendar['title'], 'description' => $calendar['description'],
        'titleDe' => $calendar['titleDe'] ?? '',
        'descriptionDe' => $calendar['descriptionDe'] ?? match ($calendar['description']) {
            'A little wonder behind every door. Explore a snowy village and discover a new surprise every day until Christmas.' =>
                'Hinter jedem Türchen steckt ein kleines Wunder. Entdecke ein verschneites Dorf und jeden Tag bis Weihnachten eine neue Überraschung.',
            'A little wonder behind every door. A new surprise every day until Christmas.' =>
                'Hinter jedem Türchen steckt ein kleines Wunder. Bis Weihnachten wartet jeden Tag eine neue Überraschung.',
            default => '',
        },
        'layout' => $calendar['layout'] ?? 'scattered',
        'orientation' => $calendar['orientation'] ?? 'landscape',
        'viewerMode' => $calendar['viewerMode'] ?? 'optional',
        'doorCount' => calendarCount($calendar), 'design' => calendarDesign($calendar),
        'doorSizes' => array_values(array_map(static fn ($door) => $door['size'] ?? 'random', $doors)),
        'doorLabels' => array_values(array_map(static fn ($door) => $door['label'] ?? '', $doors)),
        'doorPositions' => array_values(array_map(static fn ($door) => $door['position'] ?? null, $doors)),
        'hiddenDoors' => array_keys(array_filter($doors, static fn ($door, $day) => $door['huntHidden'] ?? ($day % 2 === 0), ARRAY_FILTER_USE_BOTH)),
        'cover' => mediaUrl($calendar, 'cover'), 'music' => mediaUrl($calendar, 'music'),
        'coverVideo' => mediaUrl($calendar, 'coverVideo'),
        'background' => mediaUrl($calendar, 'background'), 'backgroundVideo' => mediaUrl($calendar, 'backgroundVideo'),
        'appearance' => calendarAppearance($calendar),
        'musicPlayback' => $calendar['musicPlayback'] ?? 'repeat',
        'effects' => calendarEffects($calendar),
        'shareImage' => shareImageUrl($calendar),
        'today' => $date->format('Y-m-d'), 'timezone' => $calendar['timezone'],
    ] + calendarAvailability($calendar, $date);
}

function collectionView(array $state, array $query): array
{
    if (isCalendarPreview($query)) {
        $calendar = requestedPreviewCalendar($state, $query);
        $unfinished = array_keys(array_filter(activeDoors($calendar), static fn ($door) => !readyDoor($door)));
        $days = range(1, calendarCount($calendar));
        return [
            'calendar' => array_replace(calendarView($calendar), [
                'availableDays' => array_values(array_diff($days, $unfinished)), 'unlockedThrough' => calendarCount($calendar),
                'isClosed' => false, 'unfinishedDoors' => $unfinished, 'shareImage' => null,
            ]),
            'seasons' => [],
        ];
    }
    $explicit = isset($query['year']) || isset($query['calendar']);
    $selected = $explicit ? requestedCalendar($state, $query) : null;
    if ($explicit && !calendarIsPublic($selected)) {
        throw new RequestError(404, 'This calendar is unavailable.');
    }
    $workspace = $selected ? calendarWorkspace($selected) : 'main';
    $public = [];
    foreach ($state['calendars'] as $calendar) {
        if (calendarWorkspace($calendar) === $workspace && calendarIsPublic($calendar)) {
            $public[calendarId($calendar)] = $calendar;
        }
    }
    uasort($public, static fn ($a, $b) => $b['year'] <=> $a['year'] ?: strcasecmp($a['title'], $b['title']));
    $currentYear = (int) (new DateTimeImmutable('now', new DateTimeZone(settings()['timezone'])))->format('Y');
    $previous = array_filter($public, static fn ($calendar) => $calendar['year'] <= $currentYear);
    $featured = $workspace === 'main' ? ($state['featuredCalendar'] ?? '') : '';
    $default = $public[$featured] ?? $public['main-' . $currentYear] ?? (reset($previous) ?: (end($public) ?: null));
    $selected ??= $default;
    return [
        'calendar' => $selected === null ? null : calendarView($selected),
        'seasons' => array_values(array_map(static fn ($c) => [
            'id' => calendarId($c), 'year' => $c['year'], 'title' => $c['title'], 'titleDe' => $c['titleDe'] ?? '', 'url' => calendarUrl($c),
        ], $public)),
    ];
}

function editingView(array $calendar): array
{
    return calendarView($calendar) + [
        'previewUrl' => './?' . http_build_query(calendarQuery($calendar) + ['preview' => 1]),
        'published' => $calendar['published'], 'moderated' => !empty($calendar['moderated']), 'timezone' => $calendar['timezone'],
        'giftReceivers' => calendarGiftReceivers($calendar),
        'doorTextLimit' => DOOR_TEXT_LIMIT,
        'maxDoors' => MAX_CALENDAR_DOORS, 'schedule' => calendarSchedule($calendar),
        'revision' => $calendar['revision'],
        'doors' => array_map(static fn ($day) => doorView($calendar, $day) + [
            'revision' => $calendar['doors'][$day]['revision'],
            'label' => $calendar['doors'][$day]['label'] ?? '', 'position' => $calendar['doors'][$day]['position'] ?? null,
            'huntHidden' => $calendar['doors'][$day]['huntHidden'] ?? ($day % 2 === 0),
            'opensAt' => $calendar['doors'][$day]['opensAt'] ?? '',
        ], range(1, calendarCount($calendar))),
    ];
}

function startSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('advent_maintainer');
    session_set_cookie_params([
        'path' => rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/',
        'httponly' => true, 'samesite' => 'Lax',
        'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    ]);
    session_start();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function sessionAccount(array $state): ?array
{
    $account = $state['accounts'][$_SESSION['email'] ?? ''] ?? null;
    return $account && hash_equals($account['version'], $_SESSION['version'] ?? '') ? $account : null;
}

function requireAccount(array $state, bool $allowTemporary = false): array
{
    $account = sessionAccount($state);
    if (!$account) {
        throw new RequestError(401, 'Sign in to continue.');
    }
    if (!$allowTemporary && $account['temporary']) {
        throw new RequestError(403, 'Choose a new password first.');
    }
    return $account;
}

function accountView(?array $account): ?array
{
    return $account ? array_intersect_key($account, array_flip(['email', 'role', 'temporary']))
        + ['emailVerified' => !empty($account['emailVerified'])] : null;
}

function signIn(array $account): void
{
    session_regenerate_id(true);
    $_SESSION = ['email' => $account['email'], 'version' => $account['version'], 'csrf' => bin2hex(random_bytes(32))];
}

function headersForApp(): void
{
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('X-Frame-Options: DENY');
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    header('Cache-Control: no-store');
}

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function integer(mixed $value, int $min, int $max): int
{
    $number = is_scalar($value) ? filter_var($value, FILTER_VALIDATE_INT) : false;
    if ($number === false || $number < $min || $number > $max) {
        throw new RequestError(400, 'A submitted number is out of range.');
    }
    return $number;
}

function field(array $body, string $key, int $maximum, bool $required = false): string
{
    $value = $body[$key] ?? '';
    if (!is_string($value) || !preg_match('//u', $value) || mb_strlen($value) > $maximum) {
        throw new RequestError(400, "Invalid $key.");
    }
    $value = trim($value);
    if ($required && $value === '') {
        throw new RequestError(400, "Enter a $key.");
    }
    return $value;
}

function verifyRevision(array $body, int $revision): void
{
    if (integer($body['revision'] ?? null, 0, PHP_INT_MAX) !== $revision) {
        throw new RequestError(409, 'Another maintainer saved changes here. Reload this editor before saving again.');
    }
}
