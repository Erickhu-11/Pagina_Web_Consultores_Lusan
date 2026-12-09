<?php
/**
 * Configuración del backend LUSAN + SIBö.
 *
 * 1. Copiá este archivo como config.php en la misma carpeta.
 * 2. Llená los datos de la base de datos MySQL que creaste en cPanel.
 * 3. Cambiá TODAS las claves que dicen "cambiar".
 *
 * config.php NO se sube a GitHub (está en .gitignore).
 */
return [
    // --- Base de datos MySQL (cPanel → Manage My Databases) ---
    'db' => [
        'host'     => 'localhost',
        'port'     => 3306,
        'name'     => 'ehslusan_lusan',      // nombre completo, con el prefijo de cPanel
        'user'     => 'ehslusan_lusan',      // usuario completo, con el prefijo de cPanel
        'password' => 'cambiar-clave-de-la-base-de-datos',
    ],

    // --- Claves de los tokens de sesión ---
    // Dejalas vacías: el servidor genera unas al azar la primera vez y las guarda en storage/secrets.php
    'jwt_secret'               => '',
    'sibo_jwt_secret'          => '',
    'sibo_jwt_refresh_secret'  => '',

    // --- Administradores que se crean la primera vez (si no existen) ---
    'lusan_admin' => [
        'nombre'   => 'Administrador LUSAN',
        'email'    => 'admin@lusan.com',
        'password' => 'cambiar-clave-admin',
    ],
    'sibo_admin' => [
        'nombre'   => 'Administrador LUSAN',
        'correo'   => 'admin@sibo.lusan.com',
        'password' => 'cambiar-clave-admin-sibo',
    ],

    // --- Sitio y correo ---
    'site_url'   => 'https://ehslusan.com',
    'from_email' => 'contacto@ehslusan.com',   // remitente de todos los correos (debe ser del dominio)
    'from_name'  => 'Consultores LUSAN',
    'contact_to' => 'info@ehslusan.com',       // a dónde llegan los mensajes del formulario Contáctenos

    // SMTP (recomendado). Si 'host' queda vacío se usa el correo del servidor (mail() de PHP).
    // Datos en cPanel → Cuentas de correo electrónico → "Connect Devices" del buzón.
    'smtp' => [
        'host' => 'mail.ehslusan.com',   // vacío = usar el correo del servidor
        'port' => 465,                   // 465 (SSL) o 587 (TLS)
        'user' => 'contacto@ehslusan.com',
        'pass' => '',
    ],

    // --- Orígenes extra permitidos para CORS (desarrollo local de SIBö con Vite) ---
    'cors_origins' => ['http://localhost:5173', 'http://127.0.0.1:5173'],

    // Mostrar errores detallados en las respuestas (solo para desarrollo)
    'debug' => false,
];
