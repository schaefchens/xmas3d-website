<?php
declare(strict_types=1);

return [
    // Generate a long random key locally: php -r 'echo bin2hex(random_bytes(24)), PHP_EOL;'
    'setup_token' => 'REPLACE_WITH_YOUR_RANDOM_SETUP_KEY',
    // Optional absolute path. The default is the var directory beside app and public.
    // 'data_dir' => '/absolute/path/to/private/advent-data',
    'seed_demo' => true,
    'timezone' => 'Europe/Berlin',
];
