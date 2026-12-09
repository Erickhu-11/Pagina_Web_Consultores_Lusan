<?php
declare(strict_types=1);

/**
 * Crea las tablas y los datos iniciales la primera vez que se usa la API
 * (igual que hacía database/db.js en la versión Node).
 */
final class Installer
{
    private const VERSION = '1';

    /** Contraseñas de ejemplo que nunca deben usarse para crear un administrador real. */
    private static function checkPassword(string $who, ?string $password): void
    {
        $p = (string)$password;
        if (strlen($p) < 8 || preg_match('/^(cambiar|escribir)/i', $p)) {
            throw new RuntimeException("Configuración incompleta: escriba en config.php una contraseña real (mínimo 8 caracteres) para $who.");
        }
    }

    public static function ensure(): void
    {
        $flag = BACKEND_DIR . '/storage/installed-v' . self::VERSION;
        if (is_file($flag)) {
            return;
        }
        // Candado: si llegan varias peticiones a la vez en la primera visita, solo una instala
        Db::value("SELECT GET_LOCK('lusan_install', 30)");
        try {
            if (is_file($flag)) {
                return;
            }
            self::runSqlFile(BACKEND_DIR . '/sql/lusan.sql');
            self::runSqlFile(BACKEND_DIR . '/sql/sibo.sql');
            self::seedLusan();
            self::seedSibo();
            @file_put_contents($flag, now_utc() . "\n");
        } finally {
            Db::value("SELECT RELEASE_LOCK('lusan_install')");
        }
    }

    private static function runSqlFile(string $file): void
    {
        $sql = (string)file_get_contents($file);
        $sql = preg_replace('/^\s*--.*$/m', '', $sql);
        foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
            Db::pdo()->exec($statement);
        }
    }

    private static function seedLusan(): void
    {
        $admin = config('lusan_admin');
        if (!Db::one("SELECT id FROM users WHERE role = 'administrador'")) {
            self::checkPassword('lusan_admin', $admin['password'] ?? null);
            Db::run(
                'INSERT IGNORE INTO users (nombre, email, password_hash, role) VALUES (?, ?, ?, ?)',
                [$admin['nombre'], $admin['email'], password_hash($admin['password'], PASSWORD_BCRYPT, ['cost' => 12]), 'administrador']
            );
        }
        $aid = (int)(Db::value("SELECT id FROM users WHERE role = 'administrador' ORDER BY id LIMIT 1") ?? 1);

        $seed = json_decode((string)file_get_contents(BACKEND_DIR . '/sql/seed_lusan.json'), true);

        if ((int)Db::value('SELECT COUNT(*) FROM blog_posts') === 0) {
            foreach ($seed['blog_posts'] as $p) {
                Db::run(
                    "INSERT INTO blog_posts (titulo, descripcion, contenido, imagen_principal, imagenes, links, autor_id, published, created_at)
                     VALUES (?, ?, ?, ?, '[]', '[]', ?, 1, UTC_TIMESTAMP() - INTERVAL ? DAY)",
                    [$p['titulo'], $p['descripcion'], $p['contenido'], $p['imagen_principal'], $aid, (int)$p['days_ago']]
                );
            }
        }

        if ((int)Db::value('SELECT COUNT(*) FROM skol_courses') === 0) {
            foreach ($seed['skol_courses'] as $c) {
                Db::run(
                    "INSERT INTO skol_courses (nombre, descripcion, objetivos, alcance, temario, inversion, video_url, imagen, active, orden)
                     VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 1, ?)",
                    [$c['nombre'], $c['descripcion'], $c['objetivos'], $c['alcance'], $c['temario'], $c['inversion'], (int)$c['orden']]
                );
            }
        }

        if ((int)Db::value('SELECT COUNT(*) FROM servicios') === 0) {
            foreach ($seed['servicios'] as $s) {
                Db::run(
                    'INSERT INTO servicios (nombre, slug, icono, portada, titulo, label, descripcion, active, orden) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
                    [$s['nombre'], $s['slug'], $s['icono'], $s['portada'], $s['titulo'], $s['label'], $s['descripcion'], (int)$s['orden']]
                );
            }
            foreach ($seed['servicio_cards'] as $c) {
                $sid = Db::value('SELECT id FROM servicios WHERE slug = ?', [$c['slug']]);
                if ($sid) {
                    Db::run(
                        'INSERT INTO servicio_cards (servicio_id, imagen, label, tooltip, orden) VALUES (?, ?, ?, ?, ?)',
                        [(int)$sid, $c['imagen'], $c['label'], $c['tooltip'], (int)$c['orden']]
                    );
                }
            }
        }
    }

    private static function seedSibo(): void
    {
        $roles = [
            ['rol-admin-lusan', 'ADMIN_LUSAN', 'Administrador LUSAN'],
            ['rol-usuario-contratista', 'USUARIO_CONTRATISTA', 'Usuario Contratista'],
            ['rol-subusuario-contratista', 'SUBUSUARIO_CONTRATISTA', 'Sub-usuario Contratista'],
        ];
        foreach ($roles as $r) {
            Db::run('INSERT IGNORE INTO roles (id, nombre, etiqueta) VALUES (?, ?, ?)', $r);
        }

        $admin = config('sibo_admin');
        if (!Db::one('SELECT id FROM usuarios WHERE id = ?', ['admin-lusan-seed-id'])) {
            self::checkPassword('sibo_admin', $admin['password'] ?? null);
            Db::run(
                'INSERT INTO usuarios (id, rol_id, empresa_contratista_id, nombre_completo, correo, password_hash) VALUES (?, ?, NULL, ?, ?, ?)',
                ['admin-lusan-seed-id', 'rol-admin-lusan', $admin['nombre'], $admin['correo'], password_hash($admin['password'], PASSWORD_BCRYPT, ['cost' => 12])]
            );
        }

        $p1 = 'plantilla-general-id';
        $p2 = 'plantilla-doc-id';
        Db::run('INSERT IGNORE INTO plantillas_checklist (id, nombre, descripcion) VALUES (?, ?, ?)',
            [$p1, 'Auditoría General de Salud Ocupacional', 'Checklist estándar para contratistas - condiciones generales de trabajo']);
        Db::run('INSERT IGNORE INTO plantillas_checklist (id, nombre, descripcion) VALUES (?, ?, ?)',
            [$p2, 'Auditoría Documental', 'Verificación de documentación legal y pólizas vigentes']);

        $generales = [
            'El área de trabajo está ordenada y limpia',
            'Los EPP están disponibles y en buen estado',
            'Las salidas de emergencia están libres y señalizadas',
            'Los extintores están vigentes y accesibles',
            'El personal conoce el plan de emergencia',
            'No se observan condiciones inseguras en el área',
            'Los equipos eléctricos están en buen estado',
            'Se cuenta con botiquín de primeros auxilios completo',
        ];
        foreach ($generales as $i => $criterio) {
            Db::run('INSERT IGNORE INTO items_checklist (id, plantilla_id, orden, criterio) VALUES (?, ?, ?, ?)',
                ['item-gen-' . ($i + 1), $p1, $i + 1, $criterio]);
        }
        $documentales = [
            'Póliza de riesgos del trabajo vigente (INS)',
            'Reglamento de Salud Ocupacional presentado al MTSS',
            'Programa de Salud Ocupacional actualizado',
            'Actas de Comisión de Salud Ocupacional al día',
            'Registros de capacitaciones del último semestre',
            'Certificados de idoneidad de equipos (grúas, montacargas, etc.)',
        ];
        foreach ($documentales as $i => $criterio) {
            Db::run('INSERT IGNORE INTO items_checklist (id, plantilla_id, orden, criterio) VALUES (?, ?, ?, ?)',
                ['item-doc-' . ($i + 1), $p2, $i + 1, $criterio]);
        }
    }
}
