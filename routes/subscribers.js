const express = require('express');
const nodemailer = require('nodemailer');
const db = require('../database/db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

const SMTP_CONFIG = {
  host: process.env.SMTP_HOST || '',
  port: parseInt(process.env.SMTP_PORT || '587'),
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || ''
  }
};

const FROM_EMAIL = process.env.FROM_EMAIL || 'blog@consultoreslusan.com';
const SITE_URL = process.env.SITE_URL || 'http://localhost:3000';

router.post('/', async (req, res) => {
  const { email, nombre } = req.body;

  if (!email) return res.status(400).json({ error: 'El correo es requerido' });

  const existing = db.prepare('SELECT * FROM subscribers WHERE email = ?').get(email);

  if (existing) {
    if (!existing.active) {
      db.prepare('UPDATE subscribers SET active = 1 WHERE id = ?').run(existing.id);
      return res.json({ message: 'Suscripción reactivada exitosamente' });
    }
    return res.json({ message: 'Ya estás suscrito al blog' });
  }

  db.prepare('INSERT INTO subscribers (email, nombre) VALUES (?, ?)').run(email, nombre || '');
  res.status(201).json({ message: 'Suscripción exitosa. Recibirás notificaciones de nuevas publicaciones.' });
});

router.delete('/', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email requerido' });

  db.prepare('UPDATE subscribers SET active = 0 WHERE email = ?').run(email);
  res.json({ message: 'Suscripción cancelada' });
});

router.get('/', authenticateToken, requireRole('administrador'), (req, res) => {
  const subs = db.prepare('SELECT id, email, nombre, active, created_at FROM subscribers ORDER BY created_at DESC').all();
  res.json({ subscribers: subs });
});

async function notifySubscribers(post) {
  const subs = db.prepare('SELECT email, nombre FROM subscribers WHERE active = 1').all();
  if (subs.length === 0) return;

  if (!SMTP_CONFIG.host || !SMTP_CONFIG.auth.user) {
    console.log(`[Email] SMTP not configured. Would notify ${subs.length} subscribers about: "${post.titulo}"`);
    console.log(`[Email] Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS env vars to enable.`);
    return;
  }

  try {
    const transporter = nodemailer.createTransport(SMTP_CONFIG);

    const postUrl = `${SITE_URL}/blog/post.html?id=${post.id}`;
    const imgTag = post.imagen_principal ? `<img src="${SITE_URL}${post.imagen_principal}" alt="${post.titulo}" style="width:100%;max-width:600px;border-radius:12px;margin-bottom:20px;" />` : '';

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
        <div style="text-align:center;margin-bottom:24px;">
          <img src="${SITE_URL}/PNGS/LOGO_COLOR.png" alt="LUSAN" style="height:40px;" />
        </div>
        <h1 style="color:#1C4E82;font-size:22px;">${post.titulo}</h1>
        ${imgTag}
        <p style="color:#444;font-size:15px;line-height:1.7;">${post.descripcion}</p>
        <a href="${postUrl}" style="display:inline-block;background:#2DB87A;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:16px;">Leer publicación completa</a>
        <hr style="border:none;border-top:1px solid #eee;margin:32px 0;" />
        <p style="color:#999;font-size:11px;">Recibiste este correo porque estás suscrito al blog de Consultores LUSAN.</p>
      </div>
    `;

    for (const sub of subs) {
      await transporter.sendMail({
        from: `"Consultores LUSAN" <${FROM_EMAIL}>`,
        to: sub.email,
        subject: `Nuevo en el Blog: ${post.titulo}`,
        html
      });
    }

    console.log(`[Email] Notified ${subs.length} subscribers about: "${post.titulo}"`);
  } catch (err) {
    console.error('[Email] Error sending notifications:', err.message);
  }
}

module.exports = router;
module.exports.notifySubscribers = notifySubscribers;
