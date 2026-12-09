<?php
declare(strict_types=1);

/**
 * API del portal SIBö. Traducción de sibo-backend/routes/*.js (Express) a PHP.
 * Antes corría en http://localhost:3001/api/...  →  ahora en /api/sibo/...
 *
 * @var Router $router
 */

// ===================== Middlewares =====================

$verifyToken = function (Request $req): void {
    $token = $req->bearerToken();
    if (!$token) {
        respond(['message' => 'Token de acceso requerido'], 401);
    }
    $payload = Jwt::verify($token, config('sibo_jwt_secret'));
    if ($payload === null) {
        respond(['message' => 'Token inválido o expirado'], 401);
    }
    $req->user = $payload;
};

$requireRole = function (string ...$roles): callable {
    return function (Request $req) use ($roles): void {
        if (!in_array($req->user['rol'] ?? null, $roles, true)) {
            respond(['message' => 'Sin permisos suficientes para esta operación'], 403);
        }
    };
};

$checkPermiso = fn(string $usuarioId, string $modulo, string $accion): bool => (bool)Db::one(
    'SELECT id FROM permisos_delegados WHERE usuario_id = ? AND modulo = ? AND accion = ?',
    [$usuarioId, $modulo, $accion]
);

$requirePermiso = function (string $modulo, string $accion) use ($checkPermiso): callable {
    return function (Request $req) use ($modulo, $accion, $checkPermiso): void {
        if (($req->user['rol'] ?? null) === 'SUBUSUARIO_CONTRATISTA'
            && !$checkPermiso($req->user['id'], $modulo, $accion)) {
            respond(['message' => 'Sin permiso delegado para esta operación'], 403);
        }
    };
};

$signTokens = function (array $payload): array {
    return [
        'accessToken' => Jwt::sign($payload, config('sibo_jwt_secret'), 15 * 60),
        'refreshToken' => Jwt::sign(
            ['id' => $payload['id'], 'type' => 'refresh', 'jti' => uuid4()],
            config('sibo_jwt_refresh_secret'),
            7 * 24 * 3600
        ),
    ];
};

$registrar = function (?string $usuarioId, string $accion, string $entidad, ?string $entidadId, string $descripcion): void {
    Db::run(
        'INSERT INTO bitacora_eventos (id, usuario_id, accion, entidad, entidad_id, descripcion) VALUES (?, ?, ?, ?, ?, ?)',
        [uuid4(), $usuarioId, $accion, $entidad, $entidadId, $descripcion]
    );
};

$hash = fn(string $p): string => password_hash($p, PASSWORD_BCRYPT, ['cost' => 12]);

$esAdmin = fn(Request $req): bool => ($req->user['rol'] ?? null) === 'ADMIN_LUSAN';

/** Equivalente a `valor ?? null` de JavaScript para campos opcionales del body. */
$opt = fn(Request $req, string $k) => $req->input($k);

// ===================== /auth =====================

$payloadDe = fn(array $u): array => [
    'id' => $u['id'],
    'nombreCompleto' => $u['nombre_completo'],
    'correo' => $u['correo'],
    'rol' => $u['rol_nombre'],
    'empresaId' => $u['empresa_contratista_id'],
    'debeCambiarPassword' => (bool)$u['debe_cambiar_password'],
];

$guardarRefresh = function (string $usuarioId, string $token): void {
    Db::run(
        'INSERT INTO refresh_tokens (id, usuario_id, token, expires_at) VALUES (?, ?, ?, ?)',
        [uuid4(), $usuarioId, $token, gmdate('Y-m-d H:i:s', time() + 7 * 24 * 3600)]
    );
};

$router->post('/auth/login', function (Request $req) use ($payloadDe, $signTokens, $guardarRefresh, $registrar) {
    $correo = $req->input('correo');
    $password = $req->input('password');
    if (!$correo || !$password) {
        respond(['message' => 'Correo y contraseña son requeridos'], 400);
    }
    $usuario = Db::one(
        'SELECT u.*, r.nombre AS rol_nombre FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.correo = ? AND u.activo = 1',
        [$correo]
    );
    if (!$usuario || !password_verify((string)$password, $usuario['password_hash'])) {
        respond(['message' => 'Credenciales incorrectas'], 401);
    }
    $payload = $payloadDe($usuario);
    $tokens = $signTokens($payload);
    $guardarRefresh($usuario['id'], $tokens['refreshToken']);
    $registrar($usuario['id'], 'LOGIN', 'Usuario', $usuario['id'], 'Inicio de sesión: ' . $usuario['correo']);
    respond(['accessToken' => $tokens['accessToken'], 'refreshToken' => $tokens['refreshToken'], 'usuario' => $payload]);
});

$router->post('/auth/refresh', function (Request $req) use ($payloadDe, $signTokens, $guardarRefresh) {
    $refreshToken = $req->input('refreshToken');
    if (!$refreshToken) {
        respond(['message' => 'Refresh token requerido'], 400);
    }
    $stored = Db::one('SELECT * FROM refresh_tokens WHERE token = ? AND expires_at > UTC_TIMESTAMP()', [$refreshToken]);
    if (!$stored) {
        respond(['message' => 'Refresh token inválido o expirado'], 401);
    }
    $decoded = Jwt::verify($refreshToken, config('sibo_jwt_refresh_secret'));
    if ($decoded === null) {
        Db::run('DELETE FROM refresh_tokens WHERE token = ?', [$refreshToken]);
        respond(['message' => 'Refresh token inválido'], 401);
    }
    $usuario = Db::one(
        'SELECT u.*, r.nombre AS rol_nombre FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ? AND u.activo = 1',
        [$decoded['id']]
    );
    if (!$usuario) {
        respond(['message' => 'Usuario no encontrado'], 401);
    }
    Db::run('DELETE FROM refresh_tokens WHERE token = ?', [$refreshToken]);
    $tokens = $signTokens($payloadDe($usuario));
    $guardarRefresh($usuario['id'], $tokens['refreshToken']);
    respond($tokens);
});

$router->post('/auth/logout', $verifyToken, function (Request $req) use ($registrar) {
    $refreshToken = $req->input('refreshToken');
    if ($refreshToken) {
        Db::run('DELETE FROM refresh_tokens WHERE token = ?', [$refreshToken]);
    }
    $registrar($req->user['id'], 'LOGOUT', 'Usuario', $req->user['id'], 'Cierre de sesión: ' . $req->user['correo']);
    respond(['message' => 'Sesión cerrada']);
});

// ===================== /empresas =====================

$estadoDocumento = "CASE
    WHEN fecha_vencimiento IS NULL THEN 'VIGENTE'
    WHEN fecha_vencimiento < UTC_DATE() THEN 'VENCIDO'
    WHEN fecha_vencimiento < UTC_DATE() + INTERVAL 60 DAY THEN 'POR_VENCER'
    ELSE 'VIGENTE' END";

$mapEmpresa = fn(array $r): array => [
    'id' => $r['id'],
    'razonSocial' => $r['razon_social'],
    'nombreComercial' => $r['nombre_comercial'],
    'cedulaJuridica' => $r['cedula_juridica'],
    'actividadEconomica' => $r['actividad_economica'],
    'telefono' => $r['telefono'],
    'correoContacto' => $r['correo_contacto'],
    'direccion' => $r['direccion'],
    'activa' => (bool)$r['activa'],
    'fechaIncorporacion' => $r['fecha_incorporacion'],
];

$mapDocumento = fn(array $r): array => [
    'id' => $r['id'],
    'empresaContratistaId' => $r['empresa_contratista_id'],
    'tipoDocumento' => $r['tipo_documento'],
    'nombreArchivo' => $r['nombre_archivo'],
    'urlArchivo' => $r['url_archivo'],
    'fechaEmision' => $r['fecha_emision'],
    'fechaVencimiento' => $r['fecha_vencimiento'],
    'estado' => $r['estado'],
];

$accesoEmpresa = function (Request $req, string $empresaId) use ($esAdmin): void {
    if (!$esAdmin($req) && ($req->user['empresaId'] ?? null) !== $empresaId) {
        respond(['message' => 'Sin acceso a esta empresa'], 403);
    }
};

$router->get('/empresas', $verifyToken, $requirePermiso('M1_EMPRESAS', 'LEER'), function (Request $req) use ($esAdmin, $mapEmpresa) {
    $rows = $esAdmin($req)
        ? Db::all('SELECT * FROM empresas_contratistas ORDER BY razon_social')
        : Db::all('SELECT * FROM empresas_contratistas WHERE id = ?', [$req->user['empresaId']]);
    respond(array_map($mapEmpresa, $rows));
});

$router->post('/empresas', $verifyToken, $requireRole('ADMIN_LUSAN'), function (Request $req) use ($mapEmpresa, $registrar, $opt) {
    $razonSocial = $req->input('razonSocial');
    $cedulaJuridica = $req->input('cedulaJuridica');
    $actividadEconomica = $req->input('actividadEconomica');
    if (!$razonSocial || !$cedulaJuridica || !$actividadEconomica) {
        respond(['message' => 'Razón social, cédula jurídica y actividad económica son requeridos'], 400);
    }
    if (Db::one('SELECT id FROM empresas_contratistas WHERE cedula_juridica = ?', [$cedulaJuridica])) {
        respond(['message' => 'Ya existe una empresa con esa cédula jurídica'], 409);
    }
    $id = uuid4();
    Db::run(
        'INSERT INTO empresas_contratistas (id, razon_social, nombre_comercial, cedula_juridica, actividad_economica, telefono, correo_contacto, direccion, fecha_incorporacion)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, $razonSocial, $opt($req, 'nombreComercial'), $cedulaJuridica, $actividadEconomica,
         $opt($req, 'telefono'), $opt($req, 'correoContacto'), $opt($req, 'direccion'), gmdate('Y-m-d')]
    );
    $registrar($req->user['id'], 'CREAR', 'EmpresaContratista', $id, "Empresa creada: $razonSocial");
    respond($mapEmpresa(Db::one('SELECT * FROM empresas_contratistas WHERE id = ?', [$id])), 201);
});

$router->get('/empresas/:id', $verifyToken, $requirePermiso('M1_EMPRESAS', 'LEER'), function (Request $req) use ($accesoEmpresa, $mapEmpresa) {
    $accesoEmpresa($req, $req->params['id']);
    $row = Db::one('SELECT * FROM empresas_contratistas WHERE id = ?', [$req->params['id']]);
    if (!$row) {
        respond(['message' => 'Empresa no encontrada'], 404);
    }
    respond($mapEmpresa($row));
});

$mapCentro = fn(array $r): array => [
    'id' => $r['id'],
    'empresaId' => $r['empresa_id'],
    'nombre' => $r['nombre'],
    'direccion' => $r['direccion'],
    'provincia' => $r['provincia'],
    'activo' => (bool)$r['activo'],
];

$router->get('/empresas/:id/centros-trabajo', $verifyToken, $requirePermiso('M1_EMPRESAS', 'LEER'), function (Request $req) use ($accesoEmpresa, $mapCentro) {
    $accesoEmpresa($req, $req->params['id']);
    $rows = Db::all('SELECT * FROM centros_trabajo WHERE empresa_id = ? AND activo = 1 ORDER BY nombre', [$req->params['id']]);
    respond(array_map($mapCentro, $rows));
});

$router->post('/empresas/:id/centros-trabajo', $verifyToken, $requirePermiso('M1_EMPRESAS', 'CREAR'), function (Request $req) use ($accesoEmpresa, $registrar, $opt) {
    $accesoEmpresa($req, $req->params['id']);
    $nombre = $req->input('nombre');
    $direccion = $req->input('direccion');
    if (!$nombre || !$direccion) {
        respond(['message' => 'Nombre y dirección son requeridos'], 400);
    }
    if (!Db::one('SELECT id FROM empresas_contratistas WHERE id = ?', [$req->params['id']])) {
        respond(['message' => 'Empresa no encontrada'], 404);
    }
    $id = uuid4();
    $provincia = $opt($req, 'provincia');
    Db::run('INSERT INTO centros_trabajo (id, empresa_id, nombre, direccion, provincia) VALUES (?, ?, ?, ?, ?)',
        [$id, $req->params['id'], $nombre, $direccion, $provincia]);
    $registrar($req->user['id'], 'CREAR', 'CentroTrabajo', $id, "Centro de trabajo creado: $nombre");
    respond(['id' => $id, 'empresaId' => $req->params['id'], 'nombre' => $nombre, 'direccion' => $direccion, 'provincia' => $provincia, 'activo' => true], 201);
});

$router->get('/empresas/:id/documentos-legales', $verifyToken, $requirePermiso('M1_EMPRESAS', 'LEER'), function (Request $req) use ($accesoEmpresa, $estadoDocumento, $mapDocumento) {
    $accesoEmpresa($req, $req->params['id']);
    $rows = Db::all(
        "SELECT *, ($estadoDocumento) AS estado FROM documentos_legales WHERE empresa_contratista_id = ? ORDER BY fecha_vencimiento ASC",
        [$req->params['id']]
    );
    respond(array_map($mapDocumento, $rows));
});

$router->post('/empresas/:id/documentos-legales', $verifyToken, $requirePermiso('M1_EMPRESAS', 'CREAR'), function (Request $req) use ($accesoEmpresa, $estadoDocumento, $mapDocumento, $registrar, $opt) {
    $accesoEmpresa($req, $req->params['id']);
    $tipo = $req->input('tipoDocumento');
    $nombreArchivo = $req->input('nombreArchivo');
    $urlArchivo = $req->input('urlArchivo');
    if (!$tipo || !$nombreArchivo || !$urlArchivo) {
        respond(['message' => 'Tipo, nombre y URL del archivo son requeridos'], 400);
    }
    if (!Db::one('SELECT id FROM empresas_contratistas WHERE id = ?', [$req->params['id']])) {
        respond(['message' => 'Empresa no encontrada'], 404);
    }
    $id = uuid4();
    Db::run(
        'INSERT INTO documentos_legales (id, empresa_contratista_id, tipo_documento, nombre_archivo, url_archivo, fecha_emision, fecha_vencimiento)
         VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$id, $req->params['id'], $tipo, $nombreArchivo, $urlArchivo, $opt($req, 'fechaEmision') ?: null, $opt($req, 'fechaVencimiento') ?: null]
    );
    $registrar($req->user['id'], 'CREAR', 'DocumentoLegal', $id, "Documento cargado: $tipo");
    respond($mapDocumento(Db::one("SELECT *, ($estadoDocumento) AS estado FROM documentos_legales WHERE id = ?", [$id])), 201);
});

// ===================== /accidentes =====================

$mapAccidente = fn(array $r): array => [
    'id' => $r['id'],
    'empresaContratistaId' => $r['empresa_contratista_id'],
    'centroTrabajoId' => $r['centro_trabajo_id'],
    'estado' => $r['estado'],
    'gravedad' => $r['gravedad'],
    'fechaHoraEvento' => $r['fecha_hora_evento'],
    'descripcionEvento' => $r['descripcion_evento'],
    'lugarEvento' => $r['lugar_evento'],
    'trabajadorNombre' => $r['trabajador_nombre'],
    'trabajadorCedula' => $r['trabajador_cedula'],
    'trabajadorPuesto' => $r['trabajador_puesto'],
    'investigacionCausaRaiz' => $r['investigacion_causa_raiz'],
    'accionesInmediatas' => $r['acciones_inmediatas'],
    'numeroReporteIns' => $r['numero_reporte_ins'],
    'registradoPorId' => $r['registrado_por_id'],
    'enviadoRevisionAt' => $r['enviado_revision_at'],
    'cerradoAt' => $r['cerrado_at'],
    'createdAt' => $r['created_at'],
];

$router->get('/accidentes', $verifyToken, $requirePermiso('M2_ACCIDENTES', 'LEER'), function (Request $req) use ($esAdmin, $mapAccidente) {
    $sql = 'SELECT * FROM accidentes WHERE 1=1';
    $params = [];
    if (!$esAdmin($req)) {
        $sql .= ' AND empresa_contratista_id = ?';
        $params[] = $req->user['empresaId'];
    }
    if (!empty($req->query['estado'])) {
        $sql .= ' AND estado = ?';
        $params[] = $req->query['estado'];
    }
    $sql .= ' ORDER BY created_at DESC';
    respond(array_map($mapAccidente, Db::all($sql, $params)));
});

$router->post('/accidentes', $verifyToken, $requirePermiso('M2_ACCIDENTES', 'CREAR'), function (Request $req) use ($mapAccidente, $registrar, $opt) {
    if (empty($req->user['empresaId'])) {
        respond(['message' => 'Los administradores LUSAN no pueden registrar accidentes directamente'], 403);
    }
    $fecha = $req->input('fechaHoraEvento');
    $descripcion = $req->input('descripcionEvento');
    $trabajador = $req->input('trabajadorNombre');
    if (!$fecha || !$descripcion || !$trabajador) {
        respond(['message' => 'Fecha, descripción y nombre del trabajador son requeridos'], 400);
    }
    $id = uuid4();
    Db::run(
        'INSERT INTO accidentes (id, empresa_contratista_id, fecha_hora_evento, descripcion_evento, lugar_evento, trabajador_nombre, trabajador_cedula, trabajador_puesto, registrado_por_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, $req->user['empresaId'], $fecha, $descripcion, $opt($req, 'lugarEvento'), $trabajador,
         $opt($req, 'trabajadorCedula'), $opt($req, 'trabajadorPuesto'), $req->user['id']]
    );
    $registrar($req->user['id'], 'CREAR', 'Accidente', $id, "Accidente registrado: $trabajador");
    respond($mapAccidente(Db::one('SELECT * FROM accidentes WHERE id = ?', [$id])), 201);
});

$router->get('/accidentes/:id', $verifyToken, $requirePermiso('M2_ACCIDENTES', 'LEER'), function (Request $req) use ($esAdmin, $mapAccidente) {
    $row = Db::one('SELECT * FROM accidentes WHERE id = ?', [$req->params['id']]);
    if (!$row) {
        respond(['message' => 'Accidente no encontrado'], 404);
    }
    if (!$esAdmin($req) && $row['empresa_contratista_id'] !== $req->user['empresaId']) {
        respond(['message' => 'Sin acceso a este registro'], 403);
    }
    respond($mapAccidente($row));
});

$router->patch('/accidentes/:id/enviar-revision', $verifyToken, $requirePermiso('M2_ACCIDENTES', 'ACTUALIZAR'), function (Request $req) use ($mapAccidente, $registrar) {
    $id = $req->params['id'];
    $row = Db::one('SELECT * FROM accidentes WHERE id = ?', [$id]);
    if (!$row) {
        respond(['message' => 'Accidente no encontrado'], 404);
    }
    if ($row['empresa_contratista_id'] !== ($req->user['empresaId'] ?? null)) {
        respond(['message' => 'Sin acceso a este registro'], 403);
    }
    if ($row['estado'] !== 'BORRADOR') {
        respond(['message' => "No se puede enviar a revisión un accidente en estado {$row['estado']}"], 409);
    }
    if ($req->user['rol'] === 'SUBUSUARIO_CONTRATISTA') {
        respond(['message' => 'Solo un Usuario Contratista puede enviar a revisión'], 403);
    }
    Db::run("UPDATE accidentes SET estado = 'EN_REVISION_LUSAN', enviado_revision_at = ? WHERE id = ?", [now_utc(), $id]);
    $registrar($req->user['id'], 'ACTUALIZAR', 'Accidente', $id, 'Accidente enviado a revisión LUSAN');
    respond($mapAccidente(Db::one('SELECT * FROM accidentes WHERE id = ?', [$id])));
});

$router->patch('/accidentes/:id/cerrar', $verifyToken, $requireRole('ADMIN_LUSAN'), function (Request $req) use ($mapAccidente, $registrar, $opt) {
    $id = $req->params['id'];
    $row = Db::one('SELECT * FROM accidentes WHERE id = ?', [$id]);
    if (!$row) {
        respond(['message' => 'Accidente no encontrado'], 404);
    }
    if ($row['estado'] !== 'EN_REVISION_LUSAN') {
        respond(['message' => 'Solo se pueden cerrar accidentes en estado EN_REVISION_LUSAN'], 409);
    }
    $gravedad = $req->input('gravedad');
    $investigacion = $req->input('investigacionCausaRaiz');
    $acciones = $req->input('accionesInmediatas');
    if (!$gravedad || !$investigacion || !$acciones) {
        respond(['message' => 'Gravedad, investigación y acciones inmediatas son requeridos'], 400);
    }
    Db::run(
        "UPDATE accidentes SET estado = 'CERRADO', gravedad = ?, investigacion_causa_raiz = ?, acciones_inmediatas = ?,
         numero_reporte_ins = ?, cerrado_at = ? WHERE id = ?",
        [$gravedad, $investigacion, $acciones, $opt($req, 'numeroReporteIns'), now_utc(), $id]
    );
    $registrar($req->user['id'], 'ACTUALIZAR', 'Accidente', $id, "Accidente cerrado con gravedad: $gravedad");
    respond($mapAccidente(Db::one('SELECT * FROM accidentes WHERE id = ?', [$id])));
});

// ===================== /planes-emergencia =====================

$estadoVersion = "CASE
    WHEN fecha_vigencia_hasta < UTC_DATE() THEN 'VENCIDO'
    WHEN fecha_vigencia_hasta < UTC_DATE() + INTERVAL 30 DAY THEN 'POR_VENCER'
    ELSE 'VIGENTE' END";

$mapPlan = function (array $r) use ($estadoVersion): array {
    $versiones = Db::all(
        "SELECT *, ($estadoVersion) AS estado FROM versiones_plan WHERE plan_emergencia_id = ? ORDER BY numero_version ASC",
        [$r['id']]
    );
    return [
        'id' => $r['id'],
        'empresaContratistaId' => $r['empresa_contratista_id'],
        'centroTrabajoId' => $r['centro_trabajo_id'],
        'nombre' => $r['nombre'],
        'brigadaResponsable' => $r['brigada_responsable'],
        'versiones' => array_map(fn($v) => [
            'id' => $v['id'],
            'planEmergenciaId' => $v['plan_emergencia_id'],
            'numeroVersion' => $v['numero_version'],
            'urlArchivo' => $v['url_archivo'],
            'fechaVigenciaDesde' => $v['fecha_vigencia_desde'],
            'fechaVigenciaHasta' => $v['fecha_vigencia_hasta'],
            'estado' => $v['estado'],
        ], $versiones),
    ];
};

$router->get('/planes-emergencia', $verifyToken, $requirePermiso('M3_PLANES_EMERGENCIA', 'LEER'), function (Request $req) use ($esAdmin, $mapPlan) {
    $rows = $esAdmin($req)
        ? Db::all('SELECT * FROM planes_emergencia ORDER BY created_at DESC')
        : Db::all('SELECT * FROM planes_emergencia WHERE empresa_contratista_id = ? ORDER BY created_at DESC', [$req->user['empresaId']]);
    respond(array_map($mapPlan, $rows));
});

$router->post('/planes-emergencia', $verifyToken, $requirePermiso('M3_PLANES_EMERGENCIA', 'CREAR'), function (Request $req) use ($mapPlan, $registrar, $opt) {
    if (empty($req->user['empresaId'])) {
        respond(['message' => 'Los administradores LUSAN no pueden crear planes directamente'], 403);
    }
    $nombre = $req->input('nombre');
    $centroId = $req->input('centroTrabajoId');
    if (!$nombre || !$centroId) {
        respond(['message' => 'Nombre y centro de trabajo son requeridos'], 400);
    }
    if (!Db::one('SELECT id FROM centros_trabajo WHERE id = ? AND empresa_id = ?', [$centroId, $req->user['empresaId']])) {
        respond(['message' => 'Centro de trabajo no válido para esta empresa'], 400);
    }
    $id = uuid4();
    Db::run(
        'INSERT INTO planes_emergencia (id, empresa_contratista_id, centro_trabajo_id, nombre, brigada_responsable) VALUES (?, ?, ?, ?, ?)',
        [$id, $req->user['empresaId'], $centroId, $nombre, $opt($req, 'brigadaResponsable')]
    );
    $registrar($req->user['id'], 'CREAR', 'PlanEmergencia', $id, "Plan de emergencia creado: $nombre");
    respond($mapPlan(Db::one('SELECT * FROM planes_emergencia WHERE id = ?', [$id])), 201);
});

$router->post('/planes-emergencia/:id/versiones', $verifyToken, $requirePermiso('M3_PLANES_EMERGENCIA', 'CREAR'), function (Request $req) use ($esAdmin, $mapPlan, $registrar) {
    $planId = $req->params['id'];
    $plan = Db::one('SELECT * FROM planes_emergencia WHERE id = ?', [$planId]);
    if (!$plan) {
        respond(['message' => 'Plan no encontrado'], 404);
    }
    if (!$esAdmin($req) && $plan['empresa_contratista_id'] !== $req->user['empresaId']) {
        respond(['message' => 'Sin acceso a este plan'], 403);
    }
    $url = $req->input('urlArchivo');
    $desde = $req->input('fechaVigenciaDesde');
    $hasta = $req->input('fechaVigenciaHasta');
    if (!$url || !$desde || !$hasta) {
        respond(['message' => 'URL, fecha desde y fecha hasta son requeridos'], 400);
    }
    $numero = (int)(Db::value('SELECT MAX(numero_version) FROM versiones_plan WHERE plan_emergencia_id = ?', [$planId]) ?? 0) + 1;
    $id = uuid4();
    Db::run(
        'INSERT INTO versiones_plan (id, plan_emergencia_id, numero_version, url_archivo, fecha_vigencia_desde, fecha_vigencia_hasta) VALUES (?, ?, ?, ?, ?, ?)',
        [$id, $planId, $numero, $url, $desde, $hasta]
    );
    $registrar($req->user['id'], 'CREAR', 'VersionPlan', $id, "Nueva versión $numero del plan: {$plan['nombre']}");
    respond($mapPlan(Db::one('SELECT * FROM planes_emergencia WHERE id = ?', [$planId])), 201);
});

// ===================== /auditorias =====================

$getPlantilla = function (string $plantillaId): ?array {
    $p = Db::one('SELECT * FROM plantillas_checklist WHERE id = ?', [$plantillaId]);
    if (!$p) {
        return null;
    }
    $items = Db::all('SELECT * FROM items_checklist WHERE plantilla_id = ? ORDER BY orden', [$plantillaId]);
    return [
        'id' => $p['id'],
        'nombre' => $p['nombre'],
        'descripcion' => $p['descripcion'],
        'items' => array_map(fn($i) => [
            'id' => $i['id'], 'plantillaId' => $i['plantilla_id'], 'orden' => $i['orden'], 'criterio' => $i['criterio'],
        ], $items),
    ];
};

$mapAuditoria = function (array $r, bool $incluirPlantilla = false) use ($getPlantilla): array {
    $respuestas = Db::all('SELECT * FROM respuestas_checklist WHERE auditoria_id = ?', [$r['id']]);
    $hallazgos = Db::all('SELECT * FROM hallazgos_auditoria WHERE auditoria_id = ? ORDER BY created_at ASC', [$r['id']]);
    $out = [
        'id' => $r['id'],
        'empresaContratistaId' => $r['empresa_contratista_id'],
        'plantillaId' => $r['plantilla_id'],
        'estado' => $r['estado'],
        'fechaProgramada' => $r['fecha_programada'],
        'fechaEjecucion' => $r['fecha_ejecucion'],
        'observacionesGenerales' => $r['observaciones_generales'],
        'respuestas' => array_map(fn($x) => [
            'id' => $x['id'], 'itemId' => $x['item_id'], 'cumple' => (bool)$x['cumple'], 'observacion' => $x['observacion'],
        ], $respuestas),
        'hallazgos' => array_map(fn($h) => [
            'id' => $h['id'],
            'auditoriaId' => $h['auditoria_id'],
            'descripcion' => $h['descripcion'],
            'criticidad' => $h['criticidad'],
            'estado' => $h['estado'],
            'accionCorrectiva' => $h['accion_correctiva'],
            'responsableAccion' => $h['responsable_accion'],
            'fechaLimiteAccion' => $h['fecha_limite_accion'],
            'createdAt' => $h['created_at'],
        ], $hallazgos),
    ];
    if ($incluirPlantilla) {
        $out['plantilla'] = $getPlantilla($r['plantilla_id']);
    }
    return $out;
};

$router->get('/auditorias/plantillas', $verifyToken, function () use ($getPlantilla) {
    $rows = Db::all('SELECT id FROM plantillas_checklist ORDER BY nombre');
    respond(array_map(fn($p) => $getPlantilla($p['id']), $rows));
});

$router->get('/auditorias', $verifyToken, $requirePermiso('M4_AUDITORIAS', 'LEER'), function (Request $req) use ($esAdmin, $mapAuditoria) {
    $rows = $esAdmin($req)
        ? Db::all('SELECT * FROM auditorias ORDER BY fecha_programada DESC')
        : Db::all('SELECT * FROM auditorias WHERE empresa_contratista_id = ? ORDER BY fecha_programada DESC', [$req->user['empresaId']]);
    respond(array_map(fn($r) => $mapAuditoria($r, false), $rows));
});

$router->post('/auditorias', $verifyToken, $requireRole('ADMIN_LUSAN'), function (Request $req) use ($mapAuditoria, $registrar) {
    $empresaId = $req->input('empresaId');
    $plantillaId = $req->input('plantillaId');
    $fecha = $req->input('fechaProgramada');
    if (!$empresaId || !$plantillaId || !$fecha) {
        respond(['message' => 'Empresa, plantilla y fecha programada son requeridos'], 400);
    }
    if (!Db::one('SELECT id FROM empresas_contratistas WHERE id = ?', [$empresaId])
        || !Db::one('SELECT id FROM plantillas_checklist WHERE id = ?', [$plantillaId])) {
        respond(['message' => 'Empresa o plantilla no válida'], 400);
    }
    $id = uuid4();
    Db::run('INSERT INTO auditorias (id, empresa_contratista_id, plantilla_id, fecha_programada) VALUES (?, ?, ?, ?)', [$id, $empresaId, $plantillaId, $fecha]);
    $registrar($req->user['id'], 'CREAR', 'Auditoria', $id, "Auditoría programada para $fecha");
    respond($mapAuditoria(Db::one('SELECT * FROM auditorias WHERE id = ?', [$id])), 201);
});

// Las rutas de hallazgos van antes de /auditorias/:id/...
$router->patch('/auditorias/hallazgos/:hallazgoId/subsanar', $verifyToken, $requirePermiso('M4_AUDITORIAS', 'ACTUALIZAR'), function (Request $req) use ($registrar, $opt) {
    $hid = $req->params['hallazgoId'];
    $h = Db::one('SELECT * FROM hallazgos_auditoria WHERE id = ?', [$hid]);
    if (!$h) {
        respond(['message' => 'Hallazgo no encontrado'], 404);
    }
    if ($h['estado'] !== 'ABIERTO') {
        respond(['message' => "No se puede subsanar un hallazgo en estado {$h['estado']}"], 409);
    }
    $accion = $req->input('accionCorrectiva');
    if (!$accion) {
        respond(['message' => 'Acción correctiva es requerida'], 400);
    }
    Db::run(
        "UPDATE hallazgos_auditoria SET estado = 'EN_SUBSANACION', accion_correctiva = ?, responsable_accion = ?, url_evidencia_subsanacion = ? WHERE id = ?",
        [$accion, $opt($req, 'responsableAccion'), $opt($req, 'urlEvidenciaSubsanacion'), $hid]
    );
    $registrar($req->user['id'], 'ACTUALIZAR', 'HallazgoAuditoria', $hid, 'Hallazgo en proceso de subsanación');
    respond(['id' => $h['id'], 'estado' => 'EN_SUBSANACION']);
});

$router->patch('/auditorias/hallazgos/:hallazgoId/cerrar', $verifyToken, $requireRole('ADMIN_LUSAN'), function (Request $req) use ($registrar) {
    $hid = $req->params['hallazgoId'];
    $h = Db::one('SELECT * FROM hallazgos_auditoria WHERE id = ?', [$hid]);
    if (!$h) {
        respond(['message' => 'Hallazgo no encontrado'], 404);
    }
    if ($h['estado'] === 'CERRADO') {
        respond(['message' => 'El hallazgo ya está cerrado'], 409);
    }
    Db::run("UPDATE hallazgos_auditoria SET estado = 'CERRADO' WHERE id = ?", [$hid]);
    $registrar($req->user['id'], 'ACTUALIZAR', 'HallazgoAuditoria', $hid, 'Hallazgo cerrado');
    respond(['id' => $h['id'], 'estado' => 'CERRADO']);
});

$router->get('/auditorias/:id', $verifyToken, $requirePermiso('M4_AUDITORIAS', 'LEER'), function (Request $req) use ($esAdmin, $mapAuditoria) {
    $row = Db::one('SELECT * FROM auditorias WHERE id = ?', [$req->params['id']]);
    if (!$row) {
        respond(['message' => 'Auditoría no encontrada'], 404);
    }
    if (!$esAdmin($req) && $row['empresa_contratista_id'] !== $req->user['empresaId']) {
        respond(['message' => 'Sin acceso a esta auditoría'], 403);
    }
    respond($mapAuditoria($row, true));
});

$router->patch('/auditorias/:id/ejecutar', $verifyToken, $requireRole('ADMIN_LUSAN'), function (Request $req) use ($mapAuditoria, $registrar) {
    $id = $req->params['id'];
    $row = Db::one('SELECT * FROM auditorias WHERE id = ?', [$id]);
    if (!$row) {
        respond(['message' => 'Auditoría no encontrada'], 404);
    }
    if ($row['estado'] === 'FINALIZADA') {
        respond(['message' => 'La auditoría ya fue finalizada'], 409);
    }
    $respuestas = is_array($req->input('respuestas')) ? $req->input('respuestas') : [];
    $hallazgos = is_array($req->input('hallazgos')) ? $req->input('hallazgos') : [];
    $observaciones = $req->input('observacionesGenerales');

    Db::transaction(function () use ($id, $respuestas, $hallazgos, $observaciones, $req, $registrar) {
        Db::run("UPDATE auditorias SET estado = 'FINALIZADA', fecha_ejecucion = ?, observaciones_generales = ? WHERE id = ?",
            [now_utc(), $observaciones, $id]);
        foreach ($respuestas as $r) {
            Db::run(
                'REPLACE INTO respuestas_checklist (id, auditoria_id, item_id, cumple, observacion) VALUES (?, ?, ?, ?, ?)',
                [uuid4(), $id, $r['itemId'] ?? null, !empty($r['cumple']) ? 1 : 0, $r['observacion'] ?? null]
            );
        }
        foreach ($hallazgos as $h) {
            if (!empty($h['descripcion'])) {
                $hId = uuid4();
                Db::run('INSERT INTO hallazgos_auditoria (id, auditoria_id, descripcion, criticidad) VALUES (?, ?, ?, ?)',
                    [$hId, $id, $h['descripcion'], $h['criticidad'] ?? 'MEDIA']);
                $registrar($req->user['id'], 'CREAR', 'HallazgoAuditoria', $hId, 'Hallazgo registrado: ' . mb_substr($h['descripcion'], 0, 60));
            }
        }
    });
    $registrar($req->user['id'], 'ACTUALIZAR', 'Auditoria', $id, 'Auditoría ejecutada y finalizada');
    respond($mapAuditoria(Db::one('SELECT * FROM auditorias WHERE id = ?', [$id]), true));
});

// ===================== /reportes =====================

$mapIndicador = fn(array $r): array => [
    'id' => $r['id'],
    'empresaContratistaId' => $r['empresa_contratista_id'],
    'anio' => $r['anio'],
    'mes' => $r['mes'],
    'totalAccidentes' => $r['total_accidentes'],
    'totalHorasHombreTrabajadas' => $r['total_horas_hombre_trabajadas'],
    'indiceFrecuencia' => $r['indice_frecuencia'],
    'indiceGravedad' => $r['indice_gravedad'],
    'porcentajeCumplimientoDocumental' => $r['porcentaje_cumplimiento_documental'],
    'calculadoAt' => $r['calculado_at'],
];

$router->get('/reportes/indicadores/historico', $verifyToken, $requirePermiso('M5_REPORTES', 'LEER'), function (Request $req) use ($esAdmin, $mapIndicador) {
    $rows = $esAdmin($req)
        ? Db::all('SELECT * FROM indicadores_periodo ORDER BY anio DESC, mes DESC')
        : Db::all('SELECT * FROM indicadores_periodo WHERE empresa_contratista_id = ? ORDER BY anio DESC, mes DESC', [$req->user['empresaId']]);
    respond(array_map($mapIndicador, $rows));
});

$router->post('/reportes/horas-hombre', $verifyToken, $requirePermiso('M5_REPORTES', 'CREAR'), function (Request $req) use ($mapIndicador, $registrar) {
    $empresaId = $req->user['empresaId'] ?? null;
    if (!$empresaId) {
        respond(['message' => 'Los administradores LUSAN no pueden registrar horas-hombre directamente'], 403);
    }
    $anio = $req->input('anio');
    $mes = $req->input('mes');
    $horas = $req->input('totalHorasHombreTrabajadas');
    if (!$anio || !$mes || !$req->has('totalHorasHombreTrabajadas')) {
        respond(['message' => 'Año, mes y horas-hombre trabajadas son requeridos'], 400);
    }
    if (!is_numeric($horas) || $horas <= 0) {
        respond(['message' => 'Las horas-hombre deben ser un valor positivo'], 400);
    }
    $anio = (int)$anio;
    $mes = (int)$mes;
    $horas = (int)$horas;

    $totalAccidentes = (int)Db::value(
        "SELECT COUNT(*) FROM accidentes WHERE empresa_contratista_id = ? AND estado = 'CERRADO'
         AND SUBSTRING(cerrado_at, 1, 4) = ? AND SUBSTRING(cerrado_at, 6, 2) = ?",
        [$empresaId, (string)$anio, str_pad((string)$mes, 2, '0', STR_PAD_LEFT)]
    );
    $indiceFrecuencia = $horas > 0 ? ($totalAccidentes / $horas) * 1000000 : 0.0;
    $indiceGravedad = 0;

    // Porcentaje de documentos vigentes (vencen en más de 60 días o no vencen)
    $docs = Db::all('SELECT fecha_vencimiento FROM documentos_legales WHERE empresa_contratista_id = ?', [$empresaId]);
    if (!$docs) {
        $cumplimiento = 100;
    } else {
        $vigentes = 0;
        $hoy = time();
        foreach ($docs as $d) {
            $f = $d['fecha_vencimiento'];
            $ts = $f ? strtotime($f . (strlen($f) === 10 ? ' UTC' : '')) : false;
            if (!$f || $ts === false || ($ts >= $hoy && ($ts - $hoy) / 86400 > 60)) {
                $vigentes++;
            }
        }
        $cumplimiento = (int)round($vigentes / count($docs) * 100);
    }

    $existing = Db::one('SELECT id FROM indicadores_periodo WHERE empresa_contratista_id = ? AND anio = ? AND mes = ?', [$empresaId, $anio, $mes]);
    if ($existing) {
        $id = $existing['id'];
        Db::run(
            'UPDATE indicadores_periodo SET total_accidentes = ?, total_horas_hombre_trabajadas = ?, indice_frecuencia = ?,
             indice_gravedad = ?, porcentaje_cumplimiento_documental = ?, calculado_at = UTC_TIMESTAMP() WHERE id = ?',
            [$totalAccidentes, $horas, (float)$indiceFrecuencia, $indiceGravedad, $cumplimiento, $id]
        );
    } else {
        $id = uuid4();
        Db::run(
            'INSERT INTO indicadores_periodo (id, empresa_contratista_id, anio, mes, total_accidentes, total_horas_hombre_trabajadas,
             indice_frecuencia, indice_gravedad, porcentaje_cumplimiento_documental) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$id, $empresaId, $anio, $mes, $totalAccidentes, $horas, (float)$indiceFrecuencia, $indiceGravedad, $cumplimiento]
        );
    }
    $registrar($req->user['id'], 'CREAR', 'IndicadorPeriodo', $id,
        sprintf('Indicadores calculados para %d/%d — IF: %.2f', $mes, $anio, $indiceFrecuencia));
    respond($mapIndicador(Db::one('SELECT * FROM indicadores_periodo WHERE id = ?', [$id])), 201);
});

// ===================== /usuarios =====================

$mapUsuario = function (array $u): array {
    $rol = Db::one('SELECT * FROM roles WHERE id = ?', [$u['rol_id']]);
    return [
        'id' => $u['id'],
        'empresaContratistaId' => $u['empresa_contratista_id'],
        'rol' => ['id' => $rol['id'], 'nombre' => $rol['nombre'], 'etiqueta' => $rol['etiqueta']],
        'nombreCompleto' => $u['nombre_completo'],
        'correo' => $u['correo'],
        'telefono' => $u['telefono'],
        'activo' => (bool)$u['activo'],
        'creadoPorUsuarioId' => $u['creado_por_usuario_id'],
    ];
};

$subusuariosDe = fn(?string $empresaId) => Db::all(
    "SELECT u.* FROM usuarios u JOIN roles r ON r.id = u.rol_id
     WHERE r.nombre = 'SUBUSUARIO_CONTRATISTA' AND u.empresa_contratista_id = ? ORDER BY u.nombre_completo",
    [$empresaId]
);

$router->get('/usuarios/mis-subusuarios', $verifyToken, $requireRole('USUARIO_CONTRATISTA'), function (Request $req) use ($mapUsuario, $subusuariosDe) {
    respond(array_map($mapUsuario, $subusuariosDe($req->user['empresaId'])));
});

$router->get('/usuarios', $verifyToken, $requirePermiso('M6_USUARIOS', 'LEER'), function (Request $req) use ($esAdmin, $mapUsuario, $subusuariosDe) {
    $rows = $esAdmin($req)
        ? Db::all('SELECT * FROM usuarios ORDER BY nombre_completo')
        : $subusuariosDe($req->user['empresaId']);
    respond(array_map($mapUsuario, $rows));
});

$router->post('/usuarios/contratistas', $verifyToken, $requireRole('ADMIN_LUSAN'), function (Request $req) use ($mapUsuario, $registrar, $hash, $opt) {
    $empresaId = $req->input('empresaId');
    $nombre = $req->input('nombreCompleto');
    $correo = $req->input('correo');
    $password = $req->input('passwordTemporal');
    if (!$empresaId || !$nombre || !$correo || !$password) {
        respond(['message' => 'Empresa, nombre, correo y contraseña son requeridos'], 400);
    }
    if (mb_strlen((string)$password) < 8) {
        respond(['message' => 'La contraseña debe tener al menos 8 caracteres'], 400);
    }
    if (Db::one('SELECT id FROM usuarios WHERE correo = ?', [$correo])) {
        respond(['message' => 'Ya existe un usuario con ese correo'], 409);
    }
    if (!Db::one('SELECT id FROM empresas_contratistas WHERE id = ?', [$empresaId])) {
        respond(['message' => 'Empresa no encontrada'], 400);
    }
    $rolId = Db::value("SELECT id FROM roles WHERE nombre = 'USUARIO_CONTRATISTA'");
    $id = uuid4();
    Db::run(
        'INSERT INTO usuarios (id, rol_id, empresa_contratista_id, nombre_completo, correo, password_hash, telefono, debe_cambiar_password, creado_por_usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
        [$id, $rolId, $empresaId, $nombre, $correo, $hash((string)$password), $opt($req, 'telefono'), $req->user['id']]
    );
    $registrar($req->user['id'], 'CREAR', 'Usuario', $id, "Usuario Contratista creado: $correo");
    respond($mapUsuario(Db::one('SELECT * FROM usuarios WHERE id = ?', [$id])), 201);
});

$router->post('/usuarios/subusuarios', $verifyToken, $requireRole('USUARIO_CONTRATISTA'), function (Request $req) use ($mapUsuario, $registrar, $hash, $opt) {
    $nombre = $req->input('nombreCompleto');
    $correo = $req->input('correo');
    $password = $req->input('passwordTemporal');
    $permisos = is_array($req->input('permisos')) ? $req->input('permisos') : [];
    if (!$nombre || !$correo || !$password) {
        respond(['message' => 'Nombre, correo y contraseña son requeridos'], 400);
    }
    if (mb_strlen((string)$password) < 8) {
        respond(['message' => 'La contraseña debe tener al menos 8 caracteres'], 400);
    }
    if (Db::one('SELECT id FROM usuarios WHERE correo = ?', [$correo])) {
        respond(['message' => 'Ya existe un usuario con ese correo'], 409);
    }
    $rolId = Db::value("SELECT id FROM roles WHERE nombre = 'SUBUSUARIO_CONTRATISTA'");
    $id = uuid4();
    Db::transaction(function () use ($id, $rolId, $req, $nombre, $correo, $password, $permisos, $hash, $opt) {
        Db::run(
            'INSERT INTO usuarios (id, rol_id, empresa_contratista_id, nombre_completo, correo, password_hash, telefono, debe_cambiar_password, creado_por_usuario_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
            [$id, $rolId, $req->user['empresaId'], $nombre, $correo, $hash((string)$password), $opt($req, 'telefono'), $req->user['id']]
        );
        foreach ($permisos as $p) {
            if (!empty($p['modulo']) && !empty($p['accion'])) {
                Db::run('INSERT IGNORE INTO permisos_delegados (id, usuario_id, modulo, accion) VALUES (?, ?, ?, ?)',
                    [uuid4(), $id, $p['modulo'], $p['accion']]);
            }
        }
    });
    $registrar($req->user['id'], 'CREAR', 'Usuario', $id, "Sub-usuario creado: $correo con " . count($permisos) . ' permiso(s)');
    respond($mapUsuario(Db::one('SELECT * FROM usuarios WHERE id = ?', [$id])), 201);
});

// ===================== /bitacora =====================

$router->get('/bitacora', $verifyToken, $requireRole('ADMIN_LUSAN'), function () {
    $rows = Db::all('SELECT * FROM bitacora_eventos ORDER BY created_at DESC, seq DESC LIMIT 500');
    respond(array_map(fn($r) => [
        'id' => $r['id'],
        'accion' => $r['accion'],
        'entidad' => $r['entidad'],
        'entidadId' => $r['entidad_id'],
        'descripcion' => $r['descripcion'],
        'createdAt' => $r['created_at'],
    ], $rows));
});
