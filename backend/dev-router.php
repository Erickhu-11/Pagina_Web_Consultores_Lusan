<?php
/**
 * Servidor de desarrollo local (sin Apache). Desde la raíz del repo:
 *   php -S localhost:8000 -t public backend/dev-router.php
 * Luego abrí http://localhost:8000
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$public = realpath(__DIR__ . '/../public');

if (preg_match('#^/api(/|$)#', $path)) {
    define('PUBLIC_DIR', $public);
    require __DIR__ . '/index.php';
    return true;
}
if (preg_match('#^/sibo(/|$)#', $path) && !is_file($public . $path)) {
    readfile($public . '/sibo/index.html');
    return true;
}
if (!is_file($public . $path) && is_file($public . rtrim($path, '/') . '.html')) {
    $_SERVER['SCRIPT_NAME'] = rtrim($path, '/') . '.html';
    header('Content-Type: text/html; charset=utf-8');
    readfile($public . rtrim($path, '/') . '.html');
    return true;
}
return false; // archivo estático normal
