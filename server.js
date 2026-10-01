const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const postRoutes = require('./routes/posts');
const subscriberRoutes = require('./routes/subscribers');
const skolRoutes = require('./routes/skol');
const serviciosRoutes = require('./routes/servicios');
const contactRoutes = require('./routes/contact');

const app = express();
const PORT = process.env.PORT || 3000;

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/subscribers', subscriberRoutes);
app.use('/api/skol', skolRoutes);
app.use('/api/servicios', serviciosRoutes);
app.use('/api/contact', contactRoutes);

app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Solo se sirve la carpeta public/ — el código del servidor y la base de datos quedan privados
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir, {
  extensions: ['html'],
  index: 'index.html'
}));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Ruta no encontrada' });
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`LUSAN server running at http://localhost:${PORT}`);
});
