<?php
/**
 * Puerta de entrada pública de la API.
 * El código real vive FUERA de public_html para que nadie pueda descargarlo:
 *   - en el hosting:  /home/ehslusan/lusan-backend/
 *   - en el repo:     backend/
 */
define('PUBLIC_DIR', dirname(__DIR__));

$candidatos = [
    dirname(__DIR__, 2) . '/lusan-backend/index.php', // hosting (cPanel)
    dirname(__DIR__, 2) . '/backend/index.php',       // repositorio / desarrollo local
];
foreach ($candidatos as $archivo) {
    if (is_file($archivo)) {
        require $archivo;
        exit;
    }
}

http_response_code(500);
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['error' => 'No se encontró el backend. Revisá el deploy (carpeta lusan-backend).']);
