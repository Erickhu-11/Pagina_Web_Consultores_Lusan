<?php
declare(strict_types=1);

/**
 * API del sitio LUSAN. Traducción directa de routes/*.js (Express) a PHP.
 * Las rutas quedan bajo /api/... exactamente igual que antes.
 *
 * @var Router $router
 */

// ===================== Middlewares =====================

$authenticateToken = function (Request $req): void {
    $token = $req->bearerToken();
    if (!$token) {
        respond(['error' => 'Token de autenticación requerido'], 401);
    }
    $user = Jwt::verify($token, config('jwt_secret'));
    if ($user === null) {
        respond(['error' => 'Token inválido o expirado'], 403);
    }
    $req->user = $user;
};

$requireRole = function (string ...$roles): callable {
    return function (Request $req) use ($roles): void {
        if (!$req->user) {
            respond(['error' => 'No autenticado'], 401);
        }
        if (!in_array($req->user['role'] ?? null, $roles, true)) {
            respond(['error' => 'No tienes permisos para esta acción'], 403);
        }
    };
};

$signUser = function (array $user): string {
    return Jwt::sign(
        ['id' => (int)$user['id'], 'email' => $user['email'], 'role' => $user['role'], 'nombre' => $user['nombre']],
        config('jwt_secret'),
        24 * 3600
    );
};

$hash = fn(string $password): string => password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

$isTrue = fn($v): int => ($v === '1' || $v === 'true' || $v === true || $v === 1) ? 1 : 0;

/** Guarda la imagen subida en public_html/uploads y devuelve su URL pública, o null. */
$saveUpload = function (Request $req, string $field): ?string {
    $file = $req->files[$field] ?? null;
    if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if ($file['error'] !== UPLOAD_ERR_OK) {
        respond(['error' => 'No se pudo subir la imagen (código ' . $file['error'] . ')'], 400);
    }
    if ($file['size'] > 10 * 1024 * 1024) {
        respond(['error' => 'La imagen supera el máximo de 10 MB'], 413);
    }
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp'], true)) {
        respond(['error' => 'Formato de imagen no permitido (use JPG, PNG, GIF o WEBP)'], 400);
    }
    $dir = PUBLIC_DIR . '/uploads';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $name = (int)floor(microtime(true) * 1000) . '-' . random_int(0, 1000000) . '.' . $ext;
    $target = $dir . '/' . $name;
    $ok = !empty($file['manual']) ? rename($file['tmp_name'], $target) : move_uploaded_file($file['tmp_name'], $target);
    if (!$ok) {
        throw new RuntimeException('No se pudo guardar el archivo subido');
    }
    @chmod($target, 0644);
    return '/uploads/' . $name;
};

$notifySubscribers = function (array $post): void {
    $subs = Db::all('SELECT email, nombre FROM subscribers WHERE active = 1');
    if (!$subs) {
        return;
    }
    if (!Mailer::configured()) {
        error_log('[Email] SMTP no configurado. Se notificaría a ' . count($subs) . ' suscriptores sobre: "' . $post['titulo'] . '"');
        return;
    }
    $site = rtrim((string)config('site_url', ''), '/');
    $e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    $postUrl = $site . '/blog/post.html?id=' . $post['id'];
    $imgTag = $post['imagen_principal']
        ? '<img src="' . $e($site . $post['imagen_principal']) . '" alt="' . $e($post['titulo']) . '" style="width:100%;max-width:600px;border-radius:12px;margin-bottom:20px;" />'
        : '';
    $html = '
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
        <div style="text-align:center;margin-bottom:24px;">
          <img src="' . $e($site) . '/PNGS/LOGO_COLOR.png" alt="LUSAN" style="height:40px;" />
        </div>
        <h1 style="color:#1C4E82;font-size:22px;">' . $e($post['titulo']) . '</h1>
        ' . $imgTag . '
        <p style="color:#444;font-size:15px;line-height:1.7;">' . $e($post['descripcion']) . '</p>
        <a href="' . $e($postUrl) . '" style="display:inline-block;background:#2DB87A;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:16px;">Leer publicación completa</a>
        <hr style="border:none;border-top:1px solid #eee;margin:32px 0;" />
        <p style="color:#999;font-size:11px;">Recibiste este correo porque estás suscrito al blog de Consultores LUSAN.</p>
      </div>';
    try {
        foreach ($subs as $sub) {
            Mailer::send($sub['email'], 'Nuevo en el Blog: ' . $post['titulo'], $html);
        }
    } catch (Throwable $ex) {
        error_log('[Email] Error enviando notificaciones: ' . $ex->getMessage());
    }
};

$admin = $requireRole('administrador');
$staff = $requireRole('administrador', 'trabajador');

// ===================== /api/auth =====================

$router->post('/auth/register', function (Request $req) use ($hash, $signUser) {
    $nombre = $req->input('nombre');
    $email = $req->input('email');
    $password = $req->input('password');
    if (!$nombre || !$email || !$password) {
        respond(['error' => 'Nombre, email y contraseña son requeridos'], 400);
    }
    if (mb_strlen((string)$password) < 6) {
        respond(['error' => 'La contraseña debe tener al menos 6 caracteres'], 400);
    }
    if (Db::one('SELECT id FROM users WHERE email = ?', [$email])) {
        respond(['error' => 'Ya existe una cuenta con ese correo'], 409);
    }
    Db::run("INSERT INTO users (nombre, email, password_hash, role) VALUES (?, ?, ?, 'usuario')", [$nombre, $email, $hash((string)$password)]);
    $user = Db::one('SELECT id, nombre, email, role, created_at FROM users WHERE id = ?', [Db::lastId()]);
    respond(['token' => $signUser($user), 'user' => $user], 201);
});

$router->post('/auth/login', function (Request $req) use ($signUser) {
    $email = $req->input('email');
    $password = $req->input('password');
    if (!$email || !$password) {
        respond(['error' => 'Email y contraseña son requeridos'], 400);
    }
    $user = Db::one('SELECT * FROM users WHERE email = ?', [$email]);
    if (!$user) {
        respond(['error' => 'Credenciales incorrectas'], 401);
    }
    if (!$user['active']) {
        respond(['error' => 'Cuenta desactivada. Contacte al administrador'], 403);
    }
    if (!password_verify((string)$password, $user['password_hash'])) {
        respond(['error' => 'Credenciales incorrectas'], 401);
    }
    respond([
        'token' => $signUser($user),
        'user' => [
            'id' => $user['id'],
            'nombre' => $user['nombre'],
            'email' => $user['email'],
            'role' => $user['role'],
            'created_at' => $user['created_at'],
        ],
    ]);
});

$router->get('/auth/me', $authenticateToken, function (Request $req) {
    $user = Db::one('SELECT id, nombre, email, role, active, created_at FROM users WHERE id = ?', [$req->user['id']]);
    if (!$user) {
        respond(['error' => 'Usuario no encontrado'], 404);
    }
    respond(['user' => $user]);
});

// ===================== /api/users (solo administrador) =====================

$router->get('/users', $authenticateToken, $admin, function () {
    respond(['users' => Db::all('SELECT id, nombre, email, role, active, created_at, updated_at FROM users ORDER BY created_at DESC')]);
});

$router->post('/users', $authenticateToken, $admin, function (Request $req) use ($hash) {
    $nombre = $req->input('nombre');
    $email = $req->input('email');
    $password = $req->input('password');
    $role = $req->input('role');
    if (!$nombre || !$email || !$password || !$role) {
        respond(['error' => 'Todos los campos son requeridos'], 400);
    }
    if (!in_array($role, ['usuario', 'administrador', 'trabajador'], true)) {
        respond(['error' => 'Rol inválido'], 400);
    }
    if (Db::one('SELECT id FROM users WHERE email = ?', [$email])) {
        respond(['error' => 'Ya existe una cuenta con ese correo'], 409);
    }
    Db::run('INSERT INTO users (nombre, email, password_hash, role) VALUES (?, ?, ?, ?)', [$nombre, $email, $hash((string)$password), $role]);
    respond(['user' => Db::one('SELECT id, nombre, email, role, active, created_at FROM users WHERE id = ?', [Db::lastId()])], 201);
});

$router->put('/users/:id/password', $authenticateToken, $admin, function (Request $req) use ($hash) {
    $password = $req->input('password');
    if (!$password || mb_strlen((string)$password) < 6) {
        respond(['error' => 'La contraseña debe tener al menos 6 caracteres'], 400);
    }
    if (!Db::one('SELECT id FROM users WHERE id = ?', [$req->params['id']])) {
        respond(['error' => 'Usuario no encontrado'], 404);
    }
    Db::run('UPDATE users SET password_hash = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?', [$hash((string)$password), $req->params['id']]);
    respond(['message' => 'Contraseña actualizada']);
});

$router->put('/users/:id', $authenticateToken, $admin, function (Request $req) {
    $id = $req->params['id'];
    $nombre = $req->input('nombre');
    $email = $req->input('email');
    $role = $req->input('role');
    $active = $req->input('active');

    $user = Db::one('SELECT * FROM users WHERE id = ?', [$id]);
    if (!$user) {
        respond(['error' => 'Usuario no encontrado'], 404);
    }
    if ($user['role'] === 'administrador' && (int)$req->user['id'] !== (int)$user['id']) {
        $adminCount = (int)Db::value("SELECT COUNT(*) FROM users WHERE role = 'administrador' AND active = 1");
        if ($adminCount <= 1 && ($role !== 'administrador' || $active === 0 || $active === false)) {
            respond(['error' => 'No se puede desactivar o cambiar el rol del único administrador'], 400);
        }
    }
    Db::run(
        'UPDATE users SET nombre = COALESCE(?, nombre), email = COALESCE(?, email), role = COALESCE(?, role),
         active = COALESCE(?, active), updated_at = UTC_TIMESTAMP() WHERE id = ?',
        [$nombre ?: null, $email ?: null, $role ?: null, $req->has('active') ? $active : null, $id]
    );
    respond(['user' => Db::one('SELECT id, nombre, email, role, active, created_at, updated_at FROM users WHERE id = ?', [$id])]);
});

$router->delete('/users/:id', $authenticateToken, $admin, function (Request $req) {
    $id = $req->params['id'];
    if ((int)$id === (int)$req->user['id']) {
        respond(['error' => 'No puedes eliminar tu propia cuenta'], 400);
    }
    if (!Db::one('SELECT * FROM users WHERE id = ?', [$id])) {
        respond(['error' => 'Usuario no encontrado'], 404);
    }
    if ((int)Db::value('SELECT COUNT(*) FROM blog_posts WHERE autor_id = ?', [$id]) > 0) {
        respond(['error' => 'No se puede eliminar: el usuario es autor de publicaciones del blog. Puede desactivarlo en su lugar.'], 409);
    }
    Db::run('DELETE FROM users WHERE id = ?', [$id]);
    respond(['message' => 'Usuario eliminado']);
});

// ===================== /api/posts =====================

$router->get('/posts', function (Request $req) {
    $search = $req->query['search'] ?? '';
    $year = $req->query['year'] ?? '';
    $page = max(1, (int)($req->query['page'] ?? 1));
    $limit = (int)($req->query['limit'] ?? 10);
    $safeLimit = min($limit > 0 ? $limit : 10, 100);
    $offset = ($page - 1) * $safeLimit;

    $where = 'WHERE p.published = 1';
    $params = [];
    if ($search !== '') {
        $where .= ' AND (p.titulo LIKE ? OR p.descripcion LIKE ?)';
        $params[] = "%$search%";
        $params[] = "%$search%";
    }
    if ($year !== '') {
        $where .= " AND DATE_FORMAT(p.created_at, '%Y') = ?";
        $params[] = (string)$year;
    }
    $total = (int)Db::value("SELECT COUNT(*) FROM blog_posts p $where", $params);
    $posts = Db::all(
        "SELECT p.id, p.titulo, p.descripcion, p.imagen_principal, p.created_at, p.updated_at, u.nombre AS autor_nombre
         FROM blog_posts p LEFT JOIN users u ON p.autor_id = u.id
         $where ORDER BY p.created_at DESC LIMIT ? OFFSET ?",
        array_merge($params, [$safeLimit, $offset])
    );
    respond([
        'posts' => $posts,
        'pagination' => ['total' => $total, 'page' => $page, 'limit' => $safeLimit, 'pages' => (int)ceil($total / $safeLimit)],
    ]);
});

$router->get('/posts/years', function () {
    $rows = Db::all("SELECT DISTINCT DATE_FORMAT(created_at, '%Y') AS year FROM blog_posts WHERE published = 1 ORDER BY year DESC");
    respond(['years' => array_column($rows, 'year')]);
});

$router->get('/posts/all', $authenticateToken, $staff, function () {
    respond(['posts' => Db::all(
        'SELECT p.*, u.nombre AS autor_nombre FROM blog_posts p LEFT JOIN users u ON p.autor_id = u.id ORDER BY p.created_at DESC'
    )]);
});

$router->get('/posts/:id', function (Request $req) {
    $post = Db::one(
        'SELECT p.*, u.nombre AS autor_nombre, u.email AS autor_email FROM blog_posts p LEFT JOIN users u ON p.autor_id = u.id WHERE p.id = ?',
        [$req->params['id']]
    );
    if (!$post) {
        respond(['error' => 'Publicación no encontrada'], 404);
    }
    respond(['post' => $post]);
});

$router->post('/posts', $authenticateToken, $staff, function (Request $req) use ($saveUpload, $isTrue, $notifySubscribers) {
    $titulo = $req->input('titulo');
    if (!$titulo) {
        respond(['error' => 'El título es requerido'], 400);
    }
    $imagen = $saveUpload($req, 'imagen') ?? ($req->input('imagen_principal') ?: null);
    Db::run(
        "INSERT INTO blog_posts (titulo, descripcion, contenido, imagen_principal, imagenes, links, autor_id, published)
         VALUES (?, ?, ?, ?, '[]', ?, ?, ?)",
        [$titulo, $req->input('descripcion') ?: '', $req->input('contenido') ?: '', $imagen,
         $req->input('links') ?: '[]', $req->user['id'], $isTrue($req->input('published'))]
    );
    $post = Db::one('SELECT * FROM blog_posts WHERE id = ?', [Db::lastId()]);
    if ($post['published']) {
        $notifySubscribers($post);
    }
    respond(['post' => $post], 201);
});

$router->put('/posts/:id', $authenticateToken, $staff, function (Request $req) use ($saveUpload, $isTrue, $notifySubscribers) {
    $id = $req->params['id'];
    $existing = Db::one('SELECT * FROM blog_posts WHERE id = ?', [$id]);
    if (!$existing) {
        respond(['error' => 'Publicación no encontrada'], 404);
    }
    $imagen = $saveUpload($req, 'imagen') ?? ($req->input('imagen_principal') ?: $existing['imagen_principal']);
    Db::run(
        'UPDATE blog_posts SET titulo = COALESCE(?, titulo), descripcion = COALESCE(?, descripcion),
         contenido = COALESCE(?, contenido), imagen_principal = ?, links = COALESCE(?, links),
         published = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
        [$req->input('titulo'), $req->input('descripcion'), $req->input('contenido'), $imagen,
         $req->input('links'), $isTrue($req->input('published')), $id]
    );
    $post = Db::one('SELECT * FROM blog_posts WHERE id = ?', [$id]);
    if (!$existing['published'] && $post['published']) {
        $notifySubscribers($post);
    }
    respond(['post' => $post]);
});

$router->delete('/posts/:id', $authenticateToken, $admin, function (Request $req) {
    if (!Db::one('SELECT id FROM blog_posts WHERE id = ?', [$req->params['id']])) {
        respond(['error' => 'Publicación no encontrada'], 404);
    }
    Db::run('DELETE FROM blog_posts WHERE id = ?', [$req->params['id']]);
    respond(['message' => 'Publicación eliminada']);
});

// ===================== /api/subscribers =====================

$router->post('/subscribers', function (Request $req) {
    $email = $req->input('email');
    if (!$email) {
        respond(['error' => 'El correo es requerido'], 400);
    }
    $existing = Db::one('SELECT * FROM subscribers WHERE email = ?', [$email]);
    if ($existing) {
        if (!$existing['active']) {
            Db::run('UPDATE subscribers SET active = 1 WHERE id = ?', [$existing['id']]);
            respond(['message' => 'Suscripción reactivada exitosamente']);
        }
        respond(['message' => 'Ya estás suscrito al blog']);
    }
    Db::run('INSERT INTO subscribers (email, nombre) VALUES (?, ?)', [$email, $req->input('nombre') ?: '']);
    respond(['message' => 'Suscripción exitosa. Recibirás notificaciones de nuevas publicaciones.'], 201);
});

$router->delete('/subscribers', function (Request $req) {
    $email = $req->input('email');
    if (!$email) {
        respond(['error' => 'Email requerido'], 400);
    }
    Db::run('UPDATE subscribers SET active = 0 WHERE email = ?', [$email]);
    respond(['message' => 'Suscripción cancelada']);
});

$router->get('/subscribers', $authenticateToken, $admin, function () {
    respond(['subscribers' => Db::all('SELECT id, email, nombre, active, created_at FROM subscribers ORDER BY created_at DESC')]);
});

// ===================== /api/skol =====================

$router->get('/skol', function () {
    respond(['courses' => Db::all('SELECT * FROM skol_courses WHERE active = 1 ORDER BY orden ASC')]);
});

$router->get('/skol/all', $authenticateToken, $staff, function () {
    respond(['courses' => Db::all('SELECT * FROM skol_courses ORDER BY orden ASC')]);
});

$router->get('/skol/:id', function (Request $req) {
    $course = Db::one('SELECT * FROM skol_courses WHERE id = ?', [$req->params['id']]);
    if (!$course) {
        respond(['error' => 'Curso no encontrado'], 404);
    }
    respond(['course' => $course]);
});

$router->post('/skol', $authenticateToken, $staff, function (Request $req) {
    $nombre = $req->input('nombre');
    if (!$nombre) {
        respond(['error' => 'El nombre es requerido'], 400);
    }
    Db::run(
        'INSERT INTO skol_courses (nombre, descripcion, objetivos, alcance, temario, inversion, video_url, imagen, active, orden)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$nombre, $req->input('descripcion') ?: '', $req->input('objetivos') ?: '', $req->input('alcance') ?: '',
         $req->input('temario') ?: '[]', $req->input('inversion') ?: '', $req->input('video_url') ?: '',
         $req->input('imagen') ?: '', $req->has('active') && $req->input('active') !== null ? $req->input('active') : 1,
         $req->input('orden') ?: 0]
    );
    respond(['course' => Db::one('SELECT * FROM skol_courses WHERE id = ?', [Db::lastId()])], 201);
});

$router->put('/skol/:id', $authenticateToken, $staff, function (Request $req) {
    $id = $req->params['id'];
    if (!Db::one('SELECT id FROM skol_courses WHERE id = ?', [$id])) {
        respond(['error' => 'Curso no encontrado'], 404);
    }
    $f = fn($k) => $req->input($k);
    Db::run(
        'UPDATE skol_courses SET nombre = COALESCE(?, nombre), descripcion = COALESCE(?, descripcion),
         objetivos = COALESCE(?, objetivos), alcance = COALESCE(?, alcance), temario = COALESCE(?, temario),
         inversion = COALESCE(?, inversion), video_url = COALESCE(?, video_url), imagen = COALESCE(?, imagen),
         active = COALESCE(?, active), orden = COALESCE(?, orden), updated_at = UTC_TIMESTAMP() WHERE id = ?',
        [$f('nombre'), $f('descripcion'), $f('objetivos'), $f('alcance'), $f('temario'), $f('inversion'),
         $f('video_url'), $f('imagen'), $f('active'), $f('orden'), $id]
    );
    respond(['course' => Db::one('SELECT * FROM skol_courses WHERE id = ?', [$id])]);
});

$router->delete('/skol/:id', $authenticateToken, $admin, function (Request $req) {
    if (!Db::one('SELECT id FROM skol_courses WHERE id = ?', [$req->params['id']])) {
        respond(['error' => 'Curso no encontrado'], 404);
    }
    Db::run('DELETE FROM skol_courses WHERE id = ?', [$req->params['id']]);
    respond(['message' => 'Curso eliminado']);
});

// ===================== /api/servicios =====================

$cardsOf = fn($servicioId) => Db::all('SELECT * FROM servicio_cards WHERE servicio_id = ? ORDER BY orden ASC', [$servicioId]);

$router->get('/servicios', function () {
    respond(['servicios' => Db::all('SELECT * FROM servicios WHERE active = 1 ORDER BY orden ASC')]);
});

$router->get('/servicios/all', $authenticateToken, $staff, function () {
    respond(['servicios' => Db::all('SELECT * FROM servicios ORDER BY orden ASC')]);
});

$router->get('/servicios/:slug', function (Request $req) use ($cardsOf) {
    $servicio = Db::one('SELECT * FROM servicios WHERE slug = ?', [$req->params['slug']]);
    if (!$servicio) {
        respond(['error' => 'Servicio no encontrado'], 404);
    }
    respond(['servicio' => $servicio, 'cards' => $cardsOf($servicio['id'])]);
});

$router->get('/servicios/id/:id', function (Request $req) use ($cardsOf) {
    $servicio = Db::one('SELECT * FROM servicios WHERE id = ?', [$req->params['id']]);
    if (!$servicio) {
        respond(['error' => 'Servicio no encontrado'], 404);
    }
    respond(['servicio' => $servicio, 'cards' => $cardsOf($servicio['id'])]);
});

$router->post('/servicios', $authenticateToken, $staff, function (Request $req) {
    $nombre = $req->input('nombre');
    $slug = $req->input('slug');
    $titulo = $req->input('titulo');
    if (!$nombre || !$slug || !$titulo) {
        respond(['error' => 'Nombre, slug y título son requeridos'], 400);
    }
    if (Db::one('SELECT id FROM servicios WHERE slug = ?', [$slug])) {
        respond(['error' => 'Ya existe un servicio con ese slug'], 409);
    }
    Db::run(
        'INSERT INTO servicios (nombre, slug, icono, portada, titulo, label, descripcion, active, orden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$nombre, $slug, $req->input('icono') ?: '', $req->input('portada') ?: '', $titulo, $req->input('label') ?: '',
         $req->input('descripcion') ?: '', $req->has('active') && $req->input('active') !== null ? $req->input('active') : 1,
         $req->input('orden') ?: 0]
    );
    respond(['servicio' => Db::one('SELECT * FROM servicios WHERE id = ?', [Db::lastId()])], 201);
});

// Las rutas de cards van antes de /servicios/:id para que no se confundan
$router->put('/servicios/cards/:cardId', $authenticateToken, $staff, function (Request $req) {
    $cardId = $req->params['cardId'];
    if (!Db::one('SELECT id FROM servicio_cards WHERE id = ?', [$cardId])) {
        respond(['error' => 'Card no encontrada'], 404);
    }
    Db::run(
        'UPDATE servicio_cards SET imagen = COALESCE(?, imagen), label = COALESCE(?, label), tooltip = COALESCE(?, tooltip), orden = COALESCE(?, orden) WHERE id = ?',
        [$req->input('imagen'), $req->input('label'), $req->input('tooltip'), $req->input('orden'), $cardId]
    );
    respond(['card' => Db::one('SELECT * FROM servicio_cards WHERE id = ?', [$cardId])]);
});

$router->delete('/servicios/cards/:cardId', $authenticateToken, $admin, function (Request $req) {
    Db::run('DELETE FROM servicio_cards WHERE id = ?', [$req->params['cardId']]);
    respond(['message' => 'Card eliminada']);
});

$router->put('/servicios/:id', $authenticateToken, $staff, function (Request $req) {
    $id = $req->params['id'];
    if (!Db::one('SELECT id FROM servicios WHERE id = ?', [$id])) {
        respond(['error' => 'Servicio no encontrado'], 404);
    }
    $f = fn($k) => $req->input($k);
    Db::run(
        'UPDATE servicios SET nombre = COALESCE(?, nombre), slug = COALESCE(?, slug), icono = COALESCE(?, icono),
         portada = COALESCE(?, portada), titulo = COALESCE(?, titulo), label = COALESCE(?, label),
         descripcion = COALESCE(?, descripcion), active = COALESCE(?, active), orden = COALESCE(?, orden),
         updated_at = UTC_TIMESTAMP() WHERE id = ?',
        [$f('nombre'), $f('slug'), $f('icono'), $f('portada'), $f('titulo'), $f('label'), $f('descripcion'), $f('active'), $f('orden'), $id]
    );
    respond(['servicio' => Db::one('SELECT * FROM servicios WHERE id = ?', [$id])]);
});

$router->delete('/servicios/:id', $authenticateToken, $admin, function (Request $req) {
    if (!Db::one('SELECT id FROM servicios WHERE id = ?', [$req->params['id']])) {
        respond(['error' => 'Servicio no encontrado'], 404);
    }
    Db::run('DELETE FROM servicios WHERE id = ?', [$req->params['id']]);
    respond(['message' => 'Servicio eliminado']);
});

$router->post('/servicios/:id/cards', $authenticateToken, $staff, function (Request $req) {
    $id = $req->params['id'];
    if (!Db::one('SELECT id FROM servicios WHERE id = ?', [$id])) {
        respond(['error' => 'Servicio no encontrado'], 404);
    }
    $label = $req->input('label');
    if (!$label) {
        respond(['error' => 'El label es requerido'], 400);
    }
    Db::run(
        'INSERT INTO servicio_cards (servicio_id, imagen, label, tooltip, orden) VALUES (?, ?, ?, ?, ?)',
        [$id, $req->input('imagen') ?: '', $label, $req->input('tooltip') ?: '', $req->input('orden') ?: 0]
    );
    respond(['card' => Db::one('SELECT * FROM servicio_cards WHERE id = ?', [Db::lastId()])], 201);
});

// ===================== /api/contact =====================

$router->post('/contact', function (Request $req) {
    $nombre = $req->input('nombre');
    $email = $req->input('email');
    $mensaje = $req->input('mensaje');
    if (!$nombre || !$email || !$mensaje) {
        respond(['error' => 'Nombre, email y mensaje son requeridos'], 400);
    }
    Db::run('INSERT INTO contact_messages (nombre, email, mensaje) VALUES (?, ?, ?)', [$nombre, $email, $mensaje]);
    respond(['message' => '¡Mensaje enviado! Nos pondremos en contacto con usted pronto.'], 201);
});

$router->get('/contact', $authenticateToken, $admin, function () {
    respond(['messages' => Db::all('SELECT * FROM contact_messages ORDER BY created_at DESC')]);
});

$router->put('/contact/:id/leido', $authenticateToken, $admin, function (Request $req) {
    Db::run('UPDATE contact_messages SET leido = 1 WHERE id = ?', [$req->params['id']]);
    respond(['message' => 'Marcado como leído']);
});
