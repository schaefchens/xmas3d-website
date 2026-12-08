<?php
declare(strict_types=1);

$adventApp = is_dir(__DIR__ . '/_advent_private') ? __DIR__ . '/_advent_private' : dirname(__DIR__) . '/app';
require $adventApp . '/bootstrap.php';
require $adventApp . '/events.php';
require $adventApp . '/event-demos.php';
require $adventApp . '/editor.php';
require $adventApp . '/account-email.php';
