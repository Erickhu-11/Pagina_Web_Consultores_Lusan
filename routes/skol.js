const express = require('express');
const db = require('../database/db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const courses = db.prepare('SELECT * FROM skol_courses WHERE active = 1 ORDER BY orden ASC').all();
  res.json({ courses });
});

router.get('/all', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const courses = db.prepare('SELECT * FROM skol_courses ORDER BY orden ASC').all();
  res.json({ courses });
});

router.get('/:id', (req, res) => {
  const course = db.prepare('SELECT * FROM skol_courses WHERE id = ?').get(req.params.id);
  if (!course) return res.status(404).json({ error: 'Curso no encontrado' });
  res.json({ course });
});

router.post('/', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const { nombre, descripcion, objetivos, alcance, temario, inversion, video_url, imagen, active, orden } = req.body;
  if (!nombre) return res.status(400).json({ error: 'El nombre es requerido' });

  const result = db.prepare(`
    INSERT INTO skol_courses (nombre,descripcion,objetivos,alcance,temario,inversion,video_url,imagen,active,orden)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(nombre, descripcion||'', objetivos||'', alcance||'', temario||'[]', inversion||'', video_url||'', imagen||'', active !== undefined ? active : 1, orden||0);

  res.status(201).json({ course: db.prepare('SELECT * FROM skol_courses WHERE id = ?').get(result.lastInsertRowid) });
});

router.put('/:id', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const existing = db.prepare('SELECT id FROM skol_courses WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Curso no encontrado' });

  const { nombre, descripcion, objetivos, alcance, temario, inversion, video_url, imagen, active, orden } = req.body;

  db.prepare(`
    UPDATE skol_courses SET nombre=COALESCE(?,nombre), descripcion=COALESCE(?,descripcion),
    objetivos=COALESCE(?,objetivos), alcance=COALESCE(?,alcance), temario=COALESCE(?,temario),
    inversion=COALESCE(?,inversion), video_url=COALESCE(?,video_url), imagen=COALESCE(?,imagen),
    active=COALESCE(?,active), orden=COALESCE(?,orden), updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(nombre, descripcion, objetivos, alcance, temario, inversion, video_url, imagen, active, orden, req.params.id);

  res.json({ course: db.prepare('SELECT * FROM skol_courses WHERE id = ?').get(req.params.id) });
});

router.delete('/:id', authenticateToken, requireRole('administrador'), (req, res) => {
  const existing = db.prepare('SELECT id FROM skol_courses WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Curso no encontrado' });
  db.prepare('DELETE FROM skol_courses WHERE id = ?').run(req.params.id);
  res.json({ message: 'Curso eliminado' });
});

module.exports = router;
