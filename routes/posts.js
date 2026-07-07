const express = require('express');
const multer = require('multer');
const path = require('path');
const db = require('../database/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { notifySubscribers } = require('./subscribers');

const router = express.Router();

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E6);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.get('/', (req, res) => {
  const { search, year, page = 1, limit = 10 } = req.query;
  const safeLimit = Math.min(parseInt(limit) || 10, 100);
  const offset = (parseInt(page) - 1) * safeLimit;

  let where = 'WHERE p.published = 1';
  const params = [];

  if (search) {
    where += ' AND (p.titulo LIKE ? OR p.descripcion LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  if (year) {
    where += ' AND strftime(\'%Y\', p.created_at) = ?';
    params.push(year);
  }

  const countRow = db.prepare(`SELECT COUNT(*) as total FROM blog_posts p ${where}`).get(...params);
  const total = countRow.total;

  const posts = db.prepare(`
    SELECT p.id, p.titulo, p.descripcion, p.imagen_principal, p.created_at, p.updated_at,
           u.nombre as autor_nombre
    FROM blog_posts p
    LEFT JOIN users u ON p.autor_id = u.id
    ${where}
    ORDER BY p.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, safeLimit, offset);

  res.json({
    posts,
    pagination: {
      total,
      page: parseInt(page),
      limit: safeLimit,
      pages: Math.ceil(total / safeLimit)
    }
  });
});

router.get('/years', (req, res) => {
  const years = db.prepare(`
    SELECT DISTINCT strftime('%Y', created_at) as year
    FROM blog_posts WHERE published = 1
    ORDER BY year DESC
  `).all();
  res.json({ years: years.map(y => y.year) });
});

router.get('/all', authenticateToken, requireRole('administrador', 'trabajador'), (req, res) => {
  const posts = db.prepare(`
    SELECT p.*, u.nombre as autor_nombre
    FROM blog_posts p
    LEFT JOIN users u ON p.autor_id = u.id
    ORDER BY p.created_at DESC
  `).all();
  res.json({ posts });
});

router.get('/:id', (req, res) => {
  const post = db.prepare(`
    SELECT p.*, u.nombre as autor_nombre, u.email as autor_email
    FROM blog_posts p
    LEFT JOIN users u ON p.autor_id = u.id
    WHERE p.id = ?
  `).get(req.params.id);

  if (!post) return res.status(404).json({ error: 'Publicación no encontrada' });
  res.json({ post });
});

router.post('/', authenticateToken, requireRole('administrador', 'trabajador'), upload.single('imagen'), (req, res) => {
  const { titulo, descripcion, contenido, links, published } = req.body;

  if (!titulo) return res.status(400).json({ error: 'El título es requerido' });

  const imagen_principal = req.file ? '/uploads/' + req.file.filename : (req.body.imagen_principal || null);

  const result = db.prepare(`
    INSERT INTO blog_posts (titulo, descripcion, contenido, imagen_principal, links, autor_id, published)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(titulo, descripcion || '', contenido || '', imagen_principal, links || '[]', req.user.id, published === '1' || published === 'true' ? 1 : 0);

  const post = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(result.lastInsertRowid);

  if (post.published) {
    notifySubscribers(post);
  }

  res.status(201).json({ post });
});

router.put('/:id', authenticateToken, requireRole('administrador', 'trabajador'), upload.single('imagen'), (req, res) => {
  const existing = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Publicación no encontrada' });

  const { titulo, descripcion, contenido, links, published } = req.body;
  const imagen_principal = req.file ? '/uploads/' + req.file.filename : (req.body.imagen_principal || existing.imagen_principal);

  const wasPublished = existing.published;

  db.prepare(`
    UPDATE blog_posts SET
      titulo = COALESCE(?, titulo),
      descripcion = COALESCE(?, descripcion),
      contenido = COALESCE(?, contenido),
      imagen_principal = ?,
      links = COALESCE(?, links),
      published = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(titulo, descripcion, contenido, imagen_principal, links, published === '1' || published === 'true' ? 1 : 0, req.params.id);

  const post = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(req.params.id);

  if (!wasPublished && post.published) {
    notifySubscribers(post);
  }

  res.json({ post });
});

router.delete('/:id', authenticateToken, requireRole('administrador'), (req, res) => {
  const post = db.prepare('SELECT id FROM blog_posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Publicación no encontrada' });

  db.prepare('DELETE FROM blog_posts WHERE id = ?').run(req.params.id);
  res.json({ message: 'Publicación eliminada' });
});

module.exports = router;
