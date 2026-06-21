const express = require('express');
const db = require('../database/db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const servicios = db.prepare('SELECT * FROM servicios WHERE active = 1 ORDER BY orden ASC').all();
  res.json({ servicios });
});

router.get('/all', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const servicios = db.prepare('SELECT * FROM servicios ORDER BY orden ASC').all();
  res.json({ servicios });
});

router.get('/:slug', (req, res) => {
  const servicio = db.prepare('SELECT * FROM servicios WHERE slug = ?').get(req.params.slug);
  if (!servicio) return res.status(404).json({ error: 'Servicio no encontrado' });
  const cards = db.prepare('SELECT * FROM servicio_cards WHERE servicio_id = ? ORDER BY orden ASC').all(servicio.id);
  res.json({ servicio, cards });
});

router.get('/id/:id', (req, res) => {
  const servicio = db.prepare('SELECT * FROM servicios WHERE id = ?').get(req.params.id);
  if (!servicio) return res.status(404).json({ error: 'Servicio no encontrado' });
  const cards = db.prepare('SELECT * FROM servicio_cards WHERE servicio_id = ? ORDER BY orden ASC').all(servicio.id);
  res.json({ servicio, cards });
});

router.post('/', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const { nombre, slug, icono, portada, titulo, label, descripcion, active, orden } = req.body;
  if (!nombre || !slug || !titulo) return res.status(400).json({ error: 'Nombre, slug y título son requeridos' });

  const exists = db.prepare('SELECT id FROM servicios WHERE slug = ?').get(slug);
  if (exists) return res.status(409).json({ error: 'Ya existe un servicio con ese slug' });

  const result = db.prepare(`
    INSERT INTO servicios (nombre,slug,icono,portada,titulo,label,descripcion,active,orden)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).run(nombre, slug, icono||'', portada||'', titulo, label||'', descripcion||'', active !== undefined ? active : 1, orden||0);

  res.status(201).json({ servicio: db.prepare('SELECT * FROM servicios WHERE id = ?').get(result.lastInsertRowid) });
});

router.put('/:id', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const existing = db.prepare('SELECT id FROM servicios WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Servicio no encontrado' });

  const { nombre, slug, icono, portada, titulo, label, descripcion, active, orden } = req.body;

  db.prepare(`
    UPDATE servicios SET nombre=COALESCE(?,nombre), slug=COALESCE(?,slug), icono=COALESCE(?,icono),
    portada=COALESCE(?,portada), titulo=COALESCE(?,titulo), label=COALESCE(?,label),
    descripcion=COALESCE(?,descripcion), active=COALESCE(?,active), orden=COALESCE(?,orden),
    updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(nombre, slug, icono, portada, titulo, label, descripcion, active, orden, req.params.id);

  res.json({ servicio: db.prepare('SELECT * FROM servicios WHERE id = ?').get(req.params.id) });
});

router.delete('/:id', authenticateToken, requireRole('administrador'), (req, res) => {
  const existing = db.prepare('SELECT id FROM servicios WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Servicio no encontrado' });
  db.prepare('DELETE FROM servicios WHERE id = ?').run(req.params.id);
  res.json({ message: 'Servicio eliminado' });
});

// --- Cards CRUD ---
router.post('/:id/cards', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const servicio = db.prepare('SELECT id FROM servicios WHERE id = ?').get(req.params.id);
  if (!servicio) return res.status(404).json({ error: 'Servicio no encontrado' });

  const { imagen, label, tooltip, orden } = req.body;
  if (!label) return res.status(400).json({ error: 'El label es requerido' });

  const result = db.prepare('INSERT INTO servicio_cards (servicio_id,imagen,label,tooltip,orden) VALUES (?,?,?,?,?)').run(req.params.id, imagen||'', label, tooltip||'', orden||0);
  res.status(201).json({ card: db.prepare('SELECT * FROM servicio_cards WHERE id = ?').get(result.lastInsertRowid) });
});

router.put('/cards/:cardId', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const card = db.prepare('SELECT id FROM servicio_cards WHERE id = ?').get(req.params.cardId);
  if (!card) return res.status(404).json({ error: 'Card no encontrada' });

  const { imagen, label, tooltip, orden } = req.body;
  db.prepare('UPDATE servicio_cards SET imagen=COALESCE(?,imagen), label=COALESCE(?,label), tooltip=COALESCE(?,tooltip), orden=COALESCE(?,orden) WHERE id=?').run(imagen, label, tooltip, orden, req.params.cardId);
  res.json({ card: db.prepare('SELECT * FROM servicio_cards WHERE id = ?').get(req.params.cardId) });
});

router.delete('/cards/:cardId', authenticateToken, requireRole('administrador'), (req, res) => {
  db.prepare('DELETE FROM servicio_cards WHERE id = ?').run(req.params.cardId);
  res.json({ message: 'Card eliminada' });
});

module.exports = router;
