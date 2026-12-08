<?php
declare(strict_types=1);
require __DIR__ . '/runtime.php';

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
try {
    $method = $_SERVER['REQUEST_METHOD'];
    if ($method !== 'GET' && $method !== 'HEAD') {
        header('Allow: GET, HEAD');
        throw new RequestError(405, 'Method unavailable.');
    }
    $calendar = requestedCalendar(readState(), $_GET);
    if (!calendarIsPublic($calendar) || !$calendar['cover']) {
        throw new RequestError(404, 'Preview unavailable.');
    }

    $path = assetPath($calendar['cover']);
    $details = @getimagesize($path);
    $bytes = @filesize($path);
    $canResize = function_exists('imagecreatefromstring') && $details && $bytes && $bytes <= 12 * 1024 * 1024
        && $details[0] * $details[1] <= 16000000;
    $source = $canResize ? @imagecreatefromstring(@file_get_contents($path) ?: '') : false;
    if (!$source) {
        header('Location: ' . mediaUrl($calendar, 'cover'), true, 302);
        exit;
    }

    $width = 1200;
    $height = 630;
    $cropWidth = min($details[0], (int) round($details[1] * $width / $height));
    $cropHeight = min($details[1], (int) round($details[0] * $height / $width));
    $image = imagecreatetruecolor($width, $height);
    imagefill($image, 0, 0, imagecolorallocate($image, 9, 15, 29));
    imagecopyresampled(
        $image, $source, 0, 0,
        intdiv($details[0] - $cropWidth, 2), intdiv($details[1] - $cropHeight, 2),
        $width, $height, $cropWidth, $cropHeight,
    );
    header('Content-Type: image/jpeg');
    if ($method === 'GET') {
        imagejpeg($image, null, 86);
    }
} catch (RequestError $error) {
    http_response_code($error->status);
    header('Content-Type: text/plain; charset=utf-8');
    echo $error->getMessage();
} catch (Throwable $error) {
    error_log((string) $error);
    http_response_code(500);
}
