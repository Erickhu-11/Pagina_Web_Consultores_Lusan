<?php
declare(strict_types=1);

/**
 * Envía una respuesta JSON y termina la ejecución.
 */
function respond($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    exit;
}

/**
 * Datos de la petición actual: método, ruta, query, body, archivos y token.
 */
final class Request
{
    public string $method;
    public string $path;
    /** @var array<string,mixed> */
    public array $query;
    /** @var array<string,mixed> */
    public array $body = [];
    /** @var array<string,array<string,mixed>> */
    public array $files = [];
    /** @var array<string,string> */
    public array $params = [];
    /** Usuario autenticado (payload del JWT) */
    public ?array $user = null;

    public static function fromGlobals(): self
    {
        $r = new self();
        $r->method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        $uri = $_SERVER['REQUEST_URI'] ?? '/';
        $path = parse_url($uri, PHP_URL_PATH) ?: '/';
        $r->path = '/' . trim($path, '/');
        $r->query = $_GET;

        $contentType = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
        if (str_contains($contentType, 'application/json')) {
            $raw = file_get_contents('php://input') ?: '';
            $decoded = $raw === '' ? [] : json_decode($raw, true);
            if ($raw !== '' && !is_array($decoded)) {
                respond(['error' => 'JSON inválido'], 400);
            }
            $r->body = $decoded ?? [];
        } elseif (str_contains($contentType, 'multipart/form-data')) {
            if ($r->method === 'POST') {
                $r->body = $_POST;
                $r->files = $_FILES;
            } else {
                // PHP solo procesa multipart en POST: para PUT/PATCH lo leemos a mano
                [$r->body, $r->files] = Multipart::parse(file_get_contents('php://input') ?: '', (string)($_SERVER['CONTENT_TYPE'] ?? ''));
            }
        } elseif (str_contains($contentType, 'application/x-www-form-urlencoded')) {
            if ($r->method === 'POST') {
                $r->body = $_POST;
            } else {
                parse_str(file_get_contents('php://input') ?: '', $parsed);
                $r->body = $parsed;
            }
        }
        return $r;
    }

    /** Devuelve un campo del body, o null si no viene (equivalente a undefined en Node). */
    public function input(string $key)
    {
        return array_key_exists($key, $this->body) ? $this->body[$key] : null;
    }

    public function has(string $key): bool
    {
        return array_key_exists($key, $this->body);
    }

    public function bearerToken(): ?string
    {
        $header = $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? null;
        if ($header === null && function_exists('getallheaders')) {
            foreach (getallheaders() as $name => $value) {
                if (strtolower($name) === 'authorization') {
                    $header = $value;
                    break;
                }
            }
        }
        if (!$header) {
            return null;
        }
        $parts = explode(' ', $header);
        return $parts[1] ?? null;
    }
}

/**
 * Lector de multipart/form-data para métodos distintos de POST.
 */
final class Multipart
{
    /** @return array{0: array<string,mixed>, 1: array<string,array<string,mixed>>} */
    public static function parse(string $raw, string $contentType): array
    {
        if (!preg_match('/boundary=(?:"([^"]+)"|([^;]+))/i', $contentType, $m)) {
            return [[], []];
        }
        $boundary = $m[1] !== '' ? $m[1] : trim($m[2]);
        $fields = [];
        $files = [];
        $parts = explode('--' . $boundary, $raw);
        foreach ($parts as $part) {
            if ($part === '' || str_starts_with($part, '--')) {
                continue;
            }
            $part = preg_replace('/^\r\n/', '', $part, 1);
            $split = strpos($part, "\r\n\r\n");
            if ($split === false) {
                continue;
            }
            $rawHeaders = substr($part, 0, $split);
            $content = substr($part, $split + 4);
            $content = preg_replace('/\r\n$/', '', $content, 1);

            if (!preg_match('/name="([^"]*)"/i', $rawHeaders, $nm)) {
                continue;
            }
            $name = $nm[1];
            if (preg_match('/filename="([^"]*)"/i', $rawHeaders, $fm)) {
                if ($fm[1] === '') {
                    continue; // input file vacío
                }
                $tmp = tempnam(sys_get_temp_dir(), 'upl');
                file_put_contents($tmp, $content);
                $type = preg_match('/Content-Type:\s*([^\r\n]+)/i', $rawHeaders, $tm) ? trim($tm[1]) : 'application/octet-stream';
                $files[$name] = [
                    'name' => $fm[1],
                    'type' => $type,
                    'tmp_name' => $tmp,
                    'error' => UPLOAD_ERR_OK,
                    'size' => strlen($content),
                    'manual' => true,
                ];
            } else {
                $fields[$name] = $content;
            }
        }
        return [$fields, $files];
    }
}
