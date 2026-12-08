<?php
declare(strict_types=1);
require __DIR__ . '/runtime.php';

function pageLanguage(): string
{
    foreach ([$_GET['lang'] ?? '', $_COOKIE['advent_language'] ?? ''] as $candidate) {
        if (in_array($candidate, ['de', 'en'], true)) {
            return $candidate;
        }
    }
    $languages = [];
    foreach (explode(',', $_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '') as $preference) {
        if (preg_match('/^\s*(de|en)(?:-[a-z0-9]+)*(?:\s*;\s*q=([0-9.]+))?\s*$/iD', $preference, $match)) {
            $quality = isset($match[2]) ? (float) $match[2] : 1;
            $language = strtolower($match[1]);
            $languages[$language] = max($quality, $languages[$language] ?? 0);
        }
    }
    arsort($languages, SORT_NUMERIC);
    return array_key_first(array_filter($languages)) ?? 'en';
}

headersForApp();
$manifestPath = __DIR__ . '/build/.vite/manifest.json';
if (!is_file($manifestPath)) {
    http_response_code(503);
    exit('Build the front end with npm ci and npm run build.');
}
$entry = json_decode(file_get_contents($manifestPath), true, flags: JSON_THROW_ON_ERROR)['src/main.jsx'];
$admin = isset($_GET['maintain']);
$preview = !$admin && isCalendarPreview($_GET);
$language = pageLanguage();
$initial = ['admin' => $admin, 'preview' => $preview, 'language' => $language, 'explicitLanguage' =>
    in_array($_GET['lang'] ?? '', ['de', 'en'], true) || in_array($_COOKIE['advent_language'] ?? '', ['de', 'en'], true)];
if (!$admin) {
    try {
        $initial += collectionView(readState(), $_GET);
    } catch (RequestError $error) {
        http_response_code($error->status);
        $initial['error'] = $error->getMessage();
    } catch (Throwable $error) {
        error_log((string) $error);
        $initial['error'] = 'The calendar service is temporarily unavailable.';
        http_response_code(503);
    }
}
$calendar = $initial['calendar'] ?? null;
$german = $language === 'de';
$title = $admin ? ($german ? 'Kalenderverwaltung' : 'Maintainer studio')
    : (($german ? $calendar['titleDe'] ?? '' : '') ?: ($calendar['title'] ?? 'December After Dark'));
$description = (($german ? $calendar['descriptionDe'] ?? '' : '') ?: ($calendar['description'] ?? ''))
    ?: ($german ? 'Ein Adventskalender mit einer neuen Überraschung an jedem Tag bis Weihnachten.'
        : 'A Christmas Advent calendar with a new surprise every day.');
$share = null;
if (!empty($calendar['shareImage']) && preg_match('/^[a-z0-9.-]+(?::[0-9]+)?$/iD', $_SERVER['HTTP_HOST'] ?? '')) {
    $scheme = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http';
    $base = $scheme . '://' . $_SERVER['HTTP_HOST'] . rtrim(dirname($_SERVER['SCRIPT_NAME']), '/') . '/';
    $share = [
        'url' => $base . substr($calendar['url'], 2),
        'title' => $title . ' · ' . $calendar['year'],
        'image' => $base . $calendar['shareImage'],
    ];
}
function html(string $value): string { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
?><!doctype html>
<html lang="<?= html($language) ?>">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#090f1d">
  <meta name="description" content="<?= html($description) ?>">
  <?php if ($preview): ?>
  <meta name="robots" content="noindex, nofollow">
  <?php endif; ?>
  <?php if ($share): ?>
  <link rel="canonical" href="<?= html($share['url']) ?>">
  <meta property="og:type" content="website">
  <meta property="og:url" content="<?= html($share['url']) ?>">
  <meta property="og:title" content="<?= html($share['title']) ?>">
  <meta property="og:description" content="<?= html($description) ?>">
  <meta property="og:image" content="<?= html($share['image']) ?>">
  <meta property="og:image:alt" content="<?= html(($german ? 'Titelbild für ' : 'Cover artwork for ') . $title) ?>">
  <?php endif; ?>
  <title><?= html($title) ?></title>
  <?php foreach ($entry['css'] ?? [] as $css): ?>
  <link rel="stylesheet" href="<?= html('build/' . $css) ?>">
  <?php endforeach; ?>
</head>
<body>
  <div id="root" data-initial="<?= html(json_encode($initial, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)) ?>"></div>
  <noscript><?= $german ? 'Aktiviere JavaScript, um den Adventskalender zu öffnen.' : 'Enable JavaScript to visit the Advent calendar.' ?></noscript>
  <script type="module" src="<?= html('build/' . $entry['file']) ?>"></script>
</body>
</html>
