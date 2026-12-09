<?php
declare(strict_types=1);

/**
 * Punto de entrada de la API (LUSAN + SIBö).
 * Lo carga public/api/index.php, que es lo único expuesto en public_html.
 *
 *   /api/...        → sitio LUSAN (routes/lusan.php)
 *   /api/sibo/...   → portal SIBö (routes/sibo.php)
 */

define('BACKEND_DIR', __DIR__);
if (!defined('PUBLIC_DIR')) {
    define('PUBLIC_DIR', dirname(__DIR__) . '/public');
}

require __DIR__ . '/src/Http.php';
require __DIR__ . '/src/Db.php';
require __DIR__ . '/src/Jwt.php';
require __DIR__ . '/src/Router.php';
require __DIR__ . '/src/Mailer.php';
require __DIR__ . '/src/Installer.php';

$GLOBALS['__config'] = is_file(__DIR__ . '/config.php')
    ? require __DIR__ . '/config.php'
    : null;

function config(string $key, $default = null)
{
    return $GLOBALS['__config'][$key] ?? $default;
}

$req = Request::fromGlobals();
$isSibo = (bool)preg_match('#^/api/sibo(/|$)#', $req->path);
$errorKey = $isSibo ? 'message' : 'error';

// --- CORS ---
// LUSAN: abierto (igual que cors() en Express). SIBö: solo los orígenes configurados.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($isSibo) {
    if ($origin !== '' && in_array($origin, config('cors_origins', []), true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Credentials: true');
        header('Vary: Origin');
    }
} else {
    header('Access-Control-Allow-Origin: *');
}
if ($req->method === 'OPTIONS') {
    header('Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE');
    header('Access-Control-Allow-Headers: ' . ($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS'] ?? 'Content-Type, Authorization'));
    http_response_code(204);
    exit;
}

if ($GLOBALS['__config'] === null) {
    respond([$errorKey => 'Falta backend/config.php. Copiá config.example.php y completalo.'], 500);
}

set_exception_handler(function (Throwable $e) use ($errorKey) {
    error_log('[API] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    $body = [$errorKey => 'Error interno del servidor'];
    if (config('debug')) {
        $body['detail'] = $e->getMessage();
    }
    respond($body, 500);
});

Db::connect(config('db'));
Installer::ensure();

if ($req->path === '/api/health' || $req->path === '/health') {
    respond(['status' => 'ok', 'timestamp' => gmdate('Y-m-d\TH:i:s.v\Z')]);
}

$router = new Router();
if ($isSibo) {
    require __DIR__ . '/routes/sibo.php';
    $sub = substr($req->path, strlen('/api/sibo'));
} else {
    require __DIR__ . '/routes/lusan.php';
    $sub = substr($req->path, strlen('/api'));
}

if (!$router->dispatch($req, $sub)) {
    respond([$errorKey => 'Ruta no encontrada'], 404);
}
