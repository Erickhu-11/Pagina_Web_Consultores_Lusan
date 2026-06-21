const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

router.get('/', requireRole('administrador'), (req, res) => {
  const users = db.prepare(`
    SELECT id, nombre, email, role, active, created_at, updated_at
    FROM users ORDER BY created_at DESC
  `).all();

  res.json({ users });
});

router.post('/', requireRole('administrador'), (req, res) => {
  const { nombre, email, password, role } = req.body;

  if (!nombre || !email || !password || !role) {
    return res.status(400).json({ error: 'Todos los campos son requeridos' });
  }

  const validRoles = ['usuario', 'administrador', 'trabajador'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ error: 'Rol inválido' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'Ya existe una cuenta con ese correo' });
  }

  const hash = bcrypt.hashSync(password, 12);

  const result = db.prepare(`
    INSERT INTO users (nombre, email, password_hash, role) VALUES (?, ?, ?, ?)
  `).run(nombre, email, hash, role);

  const user = db.prepare('SELECT id, nombre, email, role, active, created_at FROM users WHERE id = ?').get(result.lastInsertRowid);

  res.status(201).json({ user });
});

router.put('/:id', requireRole('administrador'), (req, res) => {
  const { id } = req.params;
  const { nombre, email, role, active } = req.body;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }

  if (user.role === 'administrador' && req.user.id !== user.id) {
    const adminCount = db.prepare('SELECT COUNT(*) as count FROM users WHERE role = ? AND active = 1').get('administrador');
    if (adminCount.count <= 1 && (role !== 'administrador' || active === 0)) {
      return res.status(400).json({ error: 'No se puede desactivar o cambiar el rol del único administrador' });
    }
  }

  db.prepare(`
    UPDATE users SET
      nombre = COALESCE(?, nombre),
      email = COALESCE(?, email),
      role = COALESCE(?, role),
      active = COALESCE(?, active),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(nombre || null, email || null, role || null, active !== undefined ? active : null, id);

  const updated = db.prepare('SELECT id, nombre, email, role, active, created_at, updated_at FROM users WHERE id = ?').get(id);

  res.json({ user: updated });
});

router.put('/:id/password', requireRole('administrador'), (req, res) => {
  const { id } = req.params;
  const { password } = req.body;

  if (!password || password.length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
  }

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!user) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }

  const hash = bcrypt.hashSync(password, 12);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(hash, id);

  res.json({ message: 'Contraseña actualizada' });
});

router.delete('/:id', requireRole('administrador'), (req, res) => {
  const { id } = req.params;

  if (parseInt(id) === req.user.id) {
    return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ message: 'Usuario eliminado' });
});

module.exports = router;
