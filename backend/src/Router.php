<?php
declare(strict_types=1);

/**
 * Enrutador mínimo al estilo Express: rutas con parámetros (:id) y
 * una cadena de "middlewares" (funciones que reciben el Request).
 * La primera ruta registrada que coincide es la que responde.
 */
final class Router
{
    /** @var array<int,array{method:string,regex:string,names:array<int,string>,handlers:array<int,callable>}> */
    private array $routes = [];

    public function add(string $method, string $pattern, callable ...$handlers): void
    {
        $names = [];
        $pattern = '/' . trim($pattern, '/');
        $regex = preg_replace_callback('#:([A-Za-z_][A-Za-z0-9_]*)#', function ($m) use (&$names) {
            $names[] = $m[1];
            return '([^/]+)';
        }, $pattern);
        $this->routes[] = [
            'method' => strtoupper($method),
            'regex' => '#^' . ($regex === '/' ? '/?' : $regex . '/?') . '$#',
            'names' => $names,
            'handlers' => $handlers,
        ];
    }

    public function get(string $p, callable ...$h): void { $this->add('GET', $p, ...$h); }
    public function post(string $p, callable ...$h): void { $this->add('POST', $p, ...$h); }
    public function put(string $p, callable ...$h): void { $this->add('PUT', $p, ...$h); }
    public function patch(string $p, callable ...$h): void { $this->add('PATCH', $p, ...$h); }
    public function delete(string $p, callable ...$h): void { $this->add('DELETE', $p, ...$h); }

    /** Ejecuta la ruta que coincide. Devuelve false si ninguna coincide. */
    public function dispatch(Request $req, string $path): bool
    {
        $path = $path === '' ? '/' : $path;
        foreach ($this->routes as $route) {
            if ($route['method'] !== $req->method) {
                continue;
            }
            if (!preg_match($route['regex'], $path, $m)) {
                continue;
            }
            array_shift($m);
            $req->params = [];
            foreach ($route['names'] as $i => $name) {
                $req->params[$name] = rawurldecode($m[$i]);
            }
            foreach ($route['handlers'] as $handler) {
                $handler($req);
            }
            return true;
        }
        return false;
    }
}
