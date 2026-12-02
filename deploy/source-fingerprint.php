<?php

$root = $argv[1] ?? getcwd();
$entries = ['app', 'config', 'database/migrations', 'database/seeders', 'resources', 'routes',
    'public/index.php', 'public/.htaccess', 'composer.json', 'composer.lock', 'artisan'];
foreach (glob($root.'/bootstrap/*.php') as $bootstrap) {
    $entries[] = 'bootstrap/'.basename($bootstrap);
}
$files = [];
$collect = function (string $entry) use (&$collect, &$files, $root): void {
    $path = $root.'/'.$entry;
    if (!file_exists($path)) {
        return;
    }
    if (is_dir($path)) {
        foreach (array_diff(scandir($path), ['.', '..']) as $child) {
            $collect($entry.'/'.$child);
        }
    } else {
        $files[] = $entry;
    }
};
foreach ($entries as $entry) {
    $collect($entry);
}
sort($files, SORT_STRING);
$hash = hash_init('sha256');
foreach ($files as $file) {
    hash_update($hash, $file."\0");
    hash_update_file($hash, $root.'/'.$file);
    hash_update($hash, "\0");
}
echo json_encode(['schema' => 1, 'sourceSha256' => hash_final($hash), 'files' => count($files)]).PHP_EOL;
