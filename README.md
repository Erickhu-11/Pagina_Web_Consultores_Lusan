# Consultores LUSAN — sitio web + portal SIBö

Sitio de [ehslusan.com](https://ehslusan.com) con panel de administración (blog, SKOL, servicios, usuarios)
y el portal **SIBö** de gestión de salud ocupacional para contratistas.

Corre en hosting compartido cPanel con **PHP 8 + MySQL**, sin Node.js en el servidor.

## Estructura

```
public/          Lo que ve el visitante → se copia a ~/public_html
  api/index.php  Puerta de entrada de la API (solo carga el backend)
  sibo/          Portal SIBö compilado (React)
  uploads/       Imágenes subidas desde el panel (solo en el servidor)
backend/         API en PHP → se copia a ~/lusan-backend (fuera de public_html)
  routes/lusan.php   /api/...       auth, users, posts, subscribers, skol, servicios, contact
  routes/sibo.php    /api/sibo/...  auth, empresas, accidentes, planes, auditorías, reportes, usuarios, bitácora
  sql/               Esquemas MySQL (se crean solos la primera vez)
  config.example.php Plantilla de configuración
sibo-app/        Código fuente del portal SIBö (React + TypeScript + Vite)
deploy.sh        Lo ejecuta cPanel al hacer "Deploy HEAD Commit"
```

## Instalación en cPanel (una sola vez)

1. **PHP 8**: *Software → MultiPHP Manager* → marcar `ehslusan.com` → elegir **PHP 8.1 o superior** (mínimo 8.0).
2. **Base de datos**: *Bases de datos → Database Wizard*
   - Base: `lusan` (cPanel la nombra `ehslusan_lusan`).
   - Usuario: `lusan` (queda `ehslusan_lusan`) con una contraseña fuerte. Guardala.
   - Privilegios: **ALL PRIVILEGES**.
3. **Código**: *Archivos → Git™ Version Control → Administrar → Pull or Deploy*
   → **Update from Remote** y luego **Deploy HEAD Commit**.
4. **Configuración**: *Administrador de archivos* → carpeta `lusan-backend`
   → copiar `config.example.php` como `config.php` → **Editar** y completar:
   - datos de la base del paso 2,
   - las tres claves `jwt` (textos largos y aleatorios),
   - contraseñas de los administradores iniciales de LUSAN y SIBö,
   - correo: `contact_to` (a dónde llegan los mensajes de Contáctenos) y `from_email`.
5. **Correo** (formulario de contacto y avisos del blog):
   - Funciona sin configurar nada usando el correo del servidor, pero para que no caiga en spam se recomienda
     crear un buzón en *Correo electrónico → Cuentas de correo* (ej. `contacto@ehslusan.com`) y poner sus datos
     en `smtp` dentro de `config.php` (host `mail.ehslusan.com`, puerto 465).
   - En *Correo electrónico → Email Deliverability* revisar que SPF y DKIM estén en verde.
6. Abrir **https://ehslusan.com/api/health** → debe responder `{"status":"ok",...}`.
   Esa primera llamada crea las tablas y los datos iniciales (servicios, cursos SKOL, posts del blog).
7. Entrar a **/auth/login.html** (sitio) y a **/sibo/** (portal) con los administradores configurados.

## Funciones con correo

- **Contáctenos**: guarda el mensaje y lo envía a `contact_to`. Responder al correo le contesta directo al visitante.
  Incluye validación, campo trampa antispam y máximo 5 mensajes por hora desde la misma conexión.
- **Blog**: los visitantes se suscriben desde el blog o desde cada publicación y reciben un correo de bienvenida.
  Al **publicar** un post, cada suscriptor recibe un aviso con el enlace directo. Todos los correos traen
  un enlace para darse de baja (`/blog/baja.html`).

## SKÖL

Está oculto mientras sigue en desarrollo: sin enlaces en menú/footer y `/skol` redirige al inicio
(regla en `public/.htaccess`). Se sigue administrando desde el panel. Para publicarlo, borrar esa regla
y quitar los comentarios `<!-- SKÖL oculto ... -->` de los HTML.

## Actualizar el sitio

Push a GitHub → en cPanel: *Git™ Version Control → Administrar → Pull or Deploy*
→ **Update from Remote** → **Deploy HEAD Commit**.

El deploy no toca `config.php`, la base de datos ni las imágenes subidas.

## Desarrollo local

Requiere PHP 8 y MySQL/MariaDB (por ejemplo XAMPP).

```bash
cp backend/config.example.php backend/config.php   # y completarlo con tu MySQL local
php -S localhost:8000 -t public backend/dev-router.php
```

Abrir http://localhost:8000. La API queda en http://localhost:8000/api.

### Portal SIBö

```bash
cd sibo-app
npm install
npm run dev     # http://localhost:5173/sibo/  (la API se reenvía a localhost:8000)
npm run build   # compila a public/sibo/
```
