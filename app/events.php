<?php
declare(strict_types=1);

const MAX_CALENDAR_DOORS = 48;

function calendarCount(array $calendar): int
{
    return $calendar['doorCount'] ?? 24;
}

function activeDoors(array $calendar): array
{
    return array_slice($calendar['doors'], 0, calendarCount($calendar), true);
}

function defaultCalendarStart(int $year): string
{
    return "$year-12-01T00:00";
}

function calendarSchedule(array $calendar): array
{
    return ($calendar['schedule'] ?? []) + [
        'mode' => 'daily', 'start' => defaultCalendarStart($calendar['year']), 'end' => '', 'afterClose' => 'revisit',
    ];
}

function calendarDesign(array $calendar): array
{
    return ($calendar['design'] ?? []) + [
        'theme' => 'christmas', 'visibility' => 'visible', 'shape' => 'rectangle', 'placement' => 'automatic', 'showCount' => true,
    ];
}

function calendarAppearance(array $calendar): array
{
    return ($calendar['appearance'] ?? []) + [
        'palette' => 'automatic', 'base' => '#3a1924', 'accent' => '#ef8794',
    ];
}

function calendarTime(string $value, DateTimeZone $zone): ?DateTimeImmutable
{
    if ($value === '') return null;
    $date = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $value, $zone);
    if (!$date || $date->format('Y-m-d\TH:i') !== $value) {
        throw new RequestError(400, 'Enter a valid local date and time.');
    }
    return $date;
}

function readEventSchedule(array $calendar): array
{
    $schedule = calendarSchedule($calendar);
    $zone = new DateTimeZone($calendar['timezone']);
    return $schedule + ['startDate' => calendarTime($schedule['start'], $zone), 'endDate' => calendarTime($schedule['end'], $zone)];
}

function doorOpeningTime(array $calendar, array $schedule, int $day): ?DateTimeImmutable
{
    $start = $schedule['startDate'];
    if ($schedule['mode'] === 'all') return $start;
    if ($schedule['mode'] === 'daily') return $start?->modify('+' . ($day - 1) . ' days');
    $doorTime = calendarTime($calendar['doors'][$day]['opensAt'] ?? '', new DateTimeZone($calendar['timezone']));
    return $doorTime && $start && $start > $doorTime ? $start : $doorTime;
}

function publicDoorStatus(array $calendar, array $schedule, int $day, DateTimeImmutable $now): string
{
    if ($schedule['endDate'] && $now >= $schedule['endDate']) {
        return 'closed';
    }
    $opening = doorOpeningTime($calendar, $schedule, $day);
    return ($opening ? $now >= $opening : $schedule['mode'] === 'all') ? 'available' : 'locked';
}

function eventReader(): ?string
{
    $reader = $_COOKIE['advent_reader'] ?? null;
    return is_string($reader) && preg_match('/^[a-f0-9]{32}$/D', $reader) ? $reader : null;
}

function eventReceipt(array $calendar, int $day, string $key, string $reader): string
{
    return hash_hmac('sha256', $reader . ':' . calendarId($calendar) . ':' . $day, $key);
}

function hasEventReceipt(array $state, array $calendar, int $day, mixed $receipt): bool
{
    $reader = eventReader();
    return $reader !== null && isset($state['eventReceiptKey']) && is_string($receipt) && strlen($receipt) === 64
        && hash_equals(eventReceipt($calendar, $day, $state['eventReceiptKey'], $reader), $receipt);
}

function issueEventReceipt(array $state, array $calendar, int $day): string
{
    $key = $state['eventReceiptKey'] ?? accessState(static function (array &$latest): string {
        return $latest['eventReceiptKey'] ??= bin2hex(random_bytes(32));
    }, true);
    $reader = eventReader();
    if ($reader === null) {
        $reader = bin2hex(random_bytes(16));
        setcookie('advent_reader', $reader, [
            'expires' => time() + 34560000,
            'path' => rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/'), '/') . '/',
            'httponly' => true, 'samesite' => 'Lax',
            'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        ]);
    }
    return eventReceipt($calendar, $day, $key, $reader);
}

function canRevisitDoor(array $state, array $calendar, array $schedule, int $day, mixed $receipt): bool
{
    return $schedule['afterClose'] === 'revisit' && hasEventReceipt($state, $calendar, $day, $receipt);
}

function unlockedThrough(int $year, DateTimeImmutable $now): int
{
    $currentYear = (int) $now->format('Y');
    if ($year < $currentYear) return 24;
    if ($year > $currentYear || $now->format('n') !== '12') return 0;
    return min(24, (int) $now->format('j'));
}

function dateOrNull(?DateTimeImmutable $date): ?string
{
    return $date?->format(DATE_ATOM);
}

function calendarAvailability(array $calendar, DateTimeImmutable $now): array
{
    $schedule = readEventSchedule($calendar);
    $times = [];
    $days = [];
    $through = 0;
    foreach (activeDoors($calendar) as $day => $door) {
        $times[] = dateOrNull(doorOpeningTime($calendar, $schedule, $day));
        if (publicDoorStatus($calendar, $schedule, $day, $now) === 'available') {
            $days[] = $day;
            if ($through === $day - 1) $through = $day;
        }
    }
    return [
        'releaseMode' => $schedule['mode'], 'availableDays' => $days, 'openingTimes' => $times,
        'unlockedThrough' => isset($calendar['schedule']) ? $through : unlockedThrough($calendar['year'], $now),
        'isClosed' => $schedule['endDate'] !== null && $now >= $schedule['endDate'],
        'revisitAfterClose' => $schedule['afterClose'] === 'revisit',
        'startsAt' => dateOrNull($schedule['startDate']), 'endsAt' => dateOrNull($schedule['endDate']),
    ];
}
