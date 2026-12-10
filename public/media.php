<?php
declare(strict_types=1);
require __DIR__ . '/runtime.php';

header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
header('Cache-Control: no-store');
try {
    if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
        throw new RequestError(405, 'Method unavailable.');
    }
    $slot = $_GET['slot'] ?? '';
    $doorSlots = ['image', 'extra', 'soundtrack'];
    if (!in_array($slot, ['cover', 'coverVideo', 'background', 'backgroundVideo', 'music', ...$doorSlots], true)) {
        throw new RequestError(404, 'Media unavailable.');
    }
    $day = in_array($slot, $doorSlots, true) ? integer($_GET['day'] ?? null, 1, MAX_CALENDAR_DOORS) : 0;
    $read = static function (array $state) use ($slot, $day) {
        $calendar = requestedCalendar($state, $_GET);
        if (!$calendar || $day > calendarCount($calendar)) {
            throw new RequestError(404, 'Media unavailable.');
        }
        $accessible = calendarIsPublic($calendar);
        if ($accessible && $day) {
            $schedule = readEventSchedule($calendar);
            $status = publicDoorStatus($calendar, $schedule, $day, calendarDate($calendar));
            $accessible = $status === 'available' || ($status === 'closed'
                && canRevisitDoor($state, $calendar, $schedule, $day, $_GET['receipt'] ?? null));
        }
        $account = sessionAccount($state);
        if (!$accessible && (!$account || $account['temporary'] || accountWorkspace($account) !== calendarWorkspace($calendar))) {
            return null;
        }
        $asset = $day ? ($calendar['doors'][$day][$slot] ?? null) : ($calendar[$slot] ?? null);
        $file = $asset ? @fopen(assetPath($asset), 'rb') : false;
        if (!$file) {
            throw new RequestError(404, 'Media unavailable.');
        }
        return [$file, $asset['type'], fstat($file)['size']];
    };
    $result = accessState($read);
    if ($result === null && isset($_COOKIE['advent_maintainer'])) {
        startSession();
        session_write_close();
        $result = accessState($read);
    }
    if ($result === null) {
        throw new RequestError(404, 'Media unavailable.');
    }
    [$file, $type, $size] = $result;
    $start = 0;
    $end = $size - 1;
    $range = $_SERVER['HTTP_RANGE'] ?? '';
    if ($range !== '') {
        if (preg_match('/^bytes=(\d*)-(\d*)$/D', $range, $parts) && ($parts[1] !== '' || $parts[2] !== '')) {
            if ($parts[1] === '') {
                $start = $size - min($size, (int) $parts[2]);
            } else {
                $start = (int) $parts[1];
                $end = $parts[2] !== '' ? min($end, (int) $parts[2]) : $end;
            }
        } else {
            $start = $size;
        }
        if ($start > $end) {
            header("Content-Range: bytes */$size");
            throw new RequestError(416, 'Range unavailable.');
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    $remaining = $end - $start + 1;
    header('Content-Type: ' . $type);
    header('Accept-Ranges: bytes');
    header('Content-Length: ' . $remaining);
    if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') {
        fseek($file, $start);
        while ($remaining > 0 && !feof($file) && !connection_aborted()) {
            $chunk = fread($file, min(65536, $remaining));
            if ($chunk === false || $chunk === '') {
                break;
            }
            echo $chunk;
            $remaining -= strlen($chunk);
            flush();
        }
    }
    fclose($file);
} catch (RequestError $error) {
    http_response_code($error->status);
    header('Content-Type: text/plain; charset=utf-8');
    echo $error->getMessage();
} catch (Throwable $error) {
    error_log((string) $error);
    http_response_code(500);
}
