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

/**
 * Claves JWT: si en config.php quedan vacías (o con el texto "cambiar..."), se generan al azar
 * una sola vez y se guardan en storage/secrets.php, fuera de la web y fuera de git.
 */
function ensure_secrets(): void
{
    $keys = ['jwt_secret', 'sibo_jwt_secret', 'sibo_jwt_refresh_secret'];
    $missing = array_filter($keys, fn($k) => strlen((string)config($k, '')) < 32 || str_starts_with((string)config($k, ''), 'cambiar'));
    if (!$missing) {
        return;
    }
    $dir = BACKEND_DIR . '/storage';
    $file = $dir . '/secrets.php';
    $read = function () use ($file): array {
        $data = is_file($file) ? (include $file) : [];
        return is_array($data) ? $data : [];
    };
    $stored = $read();
    if (array_diff($missing, array_keys(array_filter($stored)))) {
        // Generar solo una vez aunque lleguen varias peticiones a la vez
        if (!is_dir($dir)) {
            mkdir($dir, 0700, true);
        }
        $lock = fopen($dir . '/secrets.lock', 'c');
        flock($lock, LOCK_EX);
        try {
            $stored = $read();
            foreach ($missing as $k) {
                if (empty($stored[$k])) {
                    $stored[$k] = bin2hex(random_bytes(32));
                }
            }
            $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
            if (file_put_contents($tmp, '<?php return ' . var_export($stored, true) . ";\n") === false || !rename($tmp, $file)) {
                throw new RuntimeException('No se pudo guardar storage/secrets.php');
            }
            @chmod($file, 0600);
            if (function_exists('opcache_invalidate')) {
                @opcache_invalidate($file, true);
            }
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
    foreach ($missing as $k) {
        $GLOBALS['__config'][$k] = $stored[$k];
    }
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

/** Guarda el error en storage/api-errors.log (sin datos sensibles) para poder diagnosticar en el hosting. */
function log_api_error(Throwable $e): void
{
    $line = sprintf("[%s] %s: %s @ %s:%d | %s %s\n", gmdate('Y-m-d H:i:s'), get_class($e), $e->getMessage(),
        basename($e->getFile()), $e->getLine(), $_SERVER['REQUEST_METHOD'] ?? '', $_SERVER['REQUEST_URI'] ?? '');
    error_log('[API] ' . trim($line));
    @file_put_contents(BACKEND_DIR . '/storage/api-errors.log', $line, FILE_APPEND | LOCK_EX);
}

/** Traduce errores de configuración frecuentes a un mensaje que ayude a corregirlos. */
function friendly_error(Throwable $e): ?string
{
    $msg = $e->getMessage();
    if (str_starts_with($msg, 'Configuración incompleta')) {
        return $msg;
    }
    if ($e instanceof PDOException) {
        if (str_contains($msg, '[1045]') || str_contains($msg, 'Access denied')) {
            return 'Configuración incompleta: el usuario o la contraseña de la base de datos en config.php no coinciden con los de cPanel.';
        }
        if (str_contains($msg, '[1049]') || str_contains($msg, 'Unknown database')) {
            return 'Configuración incompleta: el nombre de la base de datos en config.php no existe.';
        }
        if (str_contains($msg, '[2002]')) {
            return 'Configuración incompleta: no se pudo conectar al servidor MySQL (revise "host" en config.php).';
        }
    }
    return null;
}

set_exception_handler(function (Throwable $e) use ($errorKey) {
    log_api_error($e);
    $body = [$errorKey => friendly_error($e) ?? 'Error interno del servidor'];
    if (config('debug')) {
        $body['detail'] = $e->getMessage();
    }
    respond($body, 500);
});

// Contraseña de la base sin completar
if (preg_match('/^(ESCRIBIR|cambiar)/i', (string)(config('db', [])['password'] ?? ''))) {
    respond([$errorKey => 'Configuración incompleta: falta escribir la contraseña de la base de datos en config.php.'], 500);
}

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
