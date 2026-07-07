const express = require('express');
const db = require('../database/db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', (req, res) => {
  const { nombre, email, mensaje } = req.body;
  if (!nombre || !email || !mensaje) {
    return res.status(400).json({ error: 'Nombre, email y mensaje son requeridos' });
  }
  db.prepare('INSERT INTO contact_messages (nombre, email, mensaje) VALUES (?, ?, ?)').run(nombre, email, mensaje);
  res.status(201).json({ message: '¡Mensaje enviado! Nos pondremos en contacto con usted pronto.' });
});

router.get('/', authenticateToken, requireRole('administrador'), (req, res) => {
  const messages = db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC').all();
  res.json({ messages });
});

router.put('/:id/leido', authenticateToken, requireRole('administrador'), (req, res) => {
  db.prepare('UPDATE contact_messages SET leido = 1 WHERE id = ?').run(req.params.id);
  res.json({ message: 'Marcado como leído' });
});

module.exports = router;
