const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'lusan.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT CHECK(role IN ('usuario', 'administrador', 'trabajador')) NOT NULL DEFAULT 'usuario',
    active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS blog_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo TEXT NOT NULL,
    descripcion TEXT,
    contenido TEXT,
    imagen_principal TEXT,
    imagenes TEXT DEFAULT '[]',
    links TEXT DEFAULT '[]',
    autor_id INTEGER NOT NULL,
    published INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (autor_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    nombre TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS skol_courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    objetivos TEXT,
    alcance TEXT,
    temario TEXT DEFAULT '[]',
    inversion TEXT,
    video_url TEXT,
    imagen TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    orden INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS servicios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    icono TEXT,
    portada TEXT,
    titulo TEXT NOT NULL,
    label TEXT,
    descripcion TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    orden INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS servicio_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    servicio_id INTEGER NOT NULL,
    imagen TEXT,
    label TEXT NOT NULL,
    tooltip TEXT,
    orden INTEGER DEFAULT 0,
    FOREIGN KEY (servicio_id) REFERENCES servicios(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    email TEXT NOT NULL,
    mensaje TEXT NOT NULL,
    leido INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

try { db.exec('CREATE INDEX IF NOT EXISTS idx_posts_created ON blog_posts(created_at)'); } catch(e) {}
try { db.exec('CREATE INDEX IF NOT EXISTS idx_posts_titulo ON blog_posts(titulo)'); } catch(e) {}
try { db.exec('CREATE INDEX IF NOT EXISTS idx_subs_email ON subscribers(email)'); } catch(e) {}

// === SEED: Admin user ===
const adminExists = db.prepare('SELECT id FROM users WHERE role = ?').get('administrador');
if (!adminExists) {
  const hash = bcrypt.hashSync('Admin2024!', 12);
  db.prepare('INSERT INTO users (nombre, email, password_hash, role) VALUES (?, ?, ?, ?)').run('Administrador LUSAN', 'admin@lusan.com', hash, 'administrador');
  console.log('Admin seed: admin@lusan.com / Admin2024!');
}

const aid = (db.prepare('SELECT id FROM users WHERE role = ?').get('administrador') || {}).id || 1;

// === SEED: Blog posts ===
if (db.prepare('SELECT COUNT(*) as c FROM blog_posts').get().c === 0) {
  const posts = [
    { t: 'Identificación de riesgos invisibles: El Arte de Anticipar lo Imperceptible', d: 'Los riesgos invisibles son aquellos factores latentes que operan bajo la superficie de la operación diaria.', img: '/PNGS/BLOG_1.png', c: '<p>Los riesgos invisibles son aquellos factores latentes que operan bajo la superficie de la operación diaria. A diferencia de un riesgo evidente, estos son insidiosos, acumulativos y suelen estar ligados al comportamiento humano o a la obsolescencia sistémica.</p><h3>Tipos de riesgos invisibles</h3><ul><li><strong>Riesgos ergonómicos:</strong> Posturas inadecuadas y movimientos repetitivos.</li><li><strong>Riesgos psicosociales:</strong> Estrés laboral, acoso y burnout.</li><li><strong>Riesgos químicos latentes:</strong> Exposición prolongada a sustancias.</li><li><strong>Riesgos sistémicos:</strong> Fallas en procesos y procedimientos obsoletos.</li></ul>' },
    { t: 'Fisioterapia en el Entorno Laboral: Prevención y Productividad', d: 'La fisioterapia aplicada a la salud ocupacional es una herramienta estratégica para adaptar el entorno de trabajo.', img: '/PNGS/BLOG_FISIOTERAPIA.png', c: '<p><strong>La fisioterapia aplicada a la salud ocupacional no se limita al tratamiento</strong> de lesiones; es una herramienta estratégica que busca adaptar el entorno de trabajo a las capacidades del colaborador.</p><h3>Beneficios</h3><ul><li>Reducción del ausentismo por lesiones musculoesqueléticas</li><li>Mejora de la productividad y el rendimiento laboral</li><li>Prevención de lesiones crónicas y enfermedades ocupacionales</li></ul>' },
    { t: 'Brigadas de Emergencia: La Primera Respuesta Operativa', d: 'Las brigadas son grupos de trabajadores capacitados y organizados para actuar ante emergencias.', img: '/PNGS/BLOG_BRIGADAS.png', c: '<p><strong>En salud ocupacional, las brigadas son grupos de trabajadores capacitados,</strong> entrenados y organizados para prevenir o actuar ante situaciones de riesgo.</p><h3>Tipos de brigadas</h3><ul><li><strong>Brigada de evacuación</strong></li><li><strong>Brigada de primeros auxilios</strong></li><li><strong>Brigada de combate de incendios</strong></li><li><strong>Brigada de búsqueda y rescate</strong></li></ul>' },
    { t: 'Formación y Capacitación: El Pilar de la Prevención', d: 'La capacitación es un proceso continuo que eleva las competencias de los trabajadores.', img: '/PNGS/BLOG_CAPACITACIONES.png', c: '<p><strong>En salud ocupacional, la capacitación no es un evento aislado,</strong> sino un proceso continuo y planificado que busca modificar actitudes y elevar las competencias de los trabajadores.</p><h3>Elementos clave</h3><ul><li>Diagnóstico de necesidades formativas</li><li>Diseño de contenidos adaptados</li><li>Metodologías activas: talleres y simulaciones</li><li>Evaluación del impacto formativo</li></ul>' },
    { t: 'Gestión Ambiental en Salud Ocupacional: Sostenibilidad y Seguridad', d: 'La relación entre el entorno laboral y el medio ambiente es intrínseca en la gestión integral.', img: '/PNGS/BLOG_AMBIENTE.png', c: '<p>La relación entre el entorno laboral y el medio ambiente es intrínseca. <strong>Una gestión integral de salud ocupacional</strong> debe considerar el impacto ambiental de las operaciones.</p><h3>Aspectos clave</h3><ul><li>Gestión de residuos sólidos y líquidos</li><li>Control de emisiones y calidad del aire</li><li>Uso eficiente de recursos naturales</li><li>Cumplimiento de normativa ambiental</li></ul>' }
  ];
  const ins = db.prepare('INSERT INTO blog_posts (titulo,descripcion,contenido,imagen_principal,imagenes,links,autor_id,published,created_at) VALUES (?,?,?,?,\'[]\',\'[]\',?,1,datetime(\'now\',?))');
  posts.forEach((p, i) => ins.run(p.t, p.d, p.c, p.img, aid, `-${(posts.length - i) * 7} days`));
  console.log(`Seeded ${posts.length} blog posts`);
}

// === SEED: SKOL courses ===
if (db.prepare('SELECT COUNT(*) as c FROM skol_courses').get().c === 0) {
  const courses = [
    { n:'Seguridad Industrial', d:'Curso orientado a la prevención de riesgos en sectores industriales, cubriendo los procedimientos y lineamientos nacionales e internacionales más relevantes.', o:'Capacitar al participante en la identificación, evaluación y control de riesgos industriales, aplicando marcos normativos nacionales e internacionales vigentes.', a:'Dirigido a profesionales y técnicos en salud ocupacional, producción e ingeniería que buscan fortalecer competencias en gestión de seguridad industrial.', t:'["Fundamentos de Seguridad Industrial","Identificación de Peligros y Evaluación de Riesgos","Normativa Nacional e Internacional","Equipos de Protección Personal","Investigación de Incidentes"]' },
    { n:'Seguridad en el sector servicios', d:'Formación en prevención de riesgos para call centers, hotelería, oficentros y centros comerciales, adaptada a la dinámica de cada actividad.', o:'Desarrollar competencias en la identificación y control de riesgos propios del sector servicios, promoviendo ambientes de trabajo seguros y saludables.', a:'Profesionales y encargados de seguridad en empresas de servicios, turismo, comercio y oficinas.', t:'["Riesgos en el Sector Servicios","Ergonomía en Oficinas y Call Centers","Seguridad en Hotelería y Turismo","Gestión de Emergencias en Comercios","Normativa Aplicable al Sector"]' },
    { n:'Sistema Administrativo', d:'Capacitación para la integración e implementación de estructuras organizativas y sistemas de gestión en salud ocupacional, emergencias y ambiente.', o:'Formar al participante en el diseño y administración de sistemas de gestión integrados que cumplan con los marcos normativos aplicables.', a:'Encargados de salud ocupacional, coordinadores de seguridad y gerentes de operaciones.', t:'["Diseño de Sistemas de Gestión","Documentación y Registros","Indicadores de Gestión","Auditorías Internas","Mejora Continua"]' },
    { n:'Salud Preventiva', d:'Programas orientados a la promoción de la salud integral del trabajador y la prevención de enfermedades ocupacionales.', o:'Sensibilizar y capacitar en estrategias de promoción de la salud laboral, reduciendo el ausentismo y fortaleciendo el bienestar del equipo.', a:'Dirigido a equipos de recursos humanos, médicos de empresa y encargados de salud ocupacional.', t:'["Promoción de la Salud en el Trabajo","Enfermedades Ocupacionales Frecuentes","Vigilancia de la Salud","Programas de Bienestar Laboral","Normativa en Salud Ocupacional"]' },
    { n:'Ergonomía', d:'Capacitación en identificación y control de riesgos ergonómicos para reducir TME y optimizar el confort y rendimiento del trabajador.', o:'Aplicar metodologías de evaluación ergonómica para la prevención de trastornos musculoesqueléticos y mejora del diseño del puesto de trabajo.', a:'Profesionales de salud ocupacional, fisioterapeutas, ingenieros industriales y responsables de bienestar laboral.', t:'["Fundamentos de Ergonomía","Métodos de Evaluación Ergonómica","Diseño del Puesto de Trabajo","Trastornos Musculoesqueléticos","Intervenciones Ergonómicas"]' },
    { n:'Operaciones de alto riesgo', d:'Formación especializada para trabajos en altura, espacios confinados, LOTO, trabajos en caliente y otras actividades de alta peligrosidad.', o:'Capacitar en los procedimientos de seguridad para actividades críticas y de alto riesgo, aplicando normativa internacional y buenas prácticas.', a:'Trabajadores, supervisores y encargados de seguridad que ejecutan o supervisan tareas de alta peligrosidad.', t:'["Trabajo en Altura","Espacios Confinados","Control de Energías Peligrosas (LOTO)","Trabajos en Caliente","Permisos de Trabajo Seguro"]' },
    { n:'Gestión Ambiental', d:'Herramienta estratégica para mejorar la competitividad y la eficiencia institucional mediante la aplicación de normativas y políticas responsables.', o:'Capacitar en evaluación de impactos, diseñar estrategias alineadas con los ODS e implementar sistemas de gestión bajo estándares internacionales.', a:'Profesionales de los sectores público y privado para implementar soluciones sostenibles.', t:'["Fundamentos de la Gestión Ambiental","Identificación de Aspectos e Impactos","Economía Circular","Normativa Internacional","Indicadores de Desempeño"]' }
  ];
  const ins = db.prepare('INSERT INTO skol_courses (nombre,descripcion,objetivos,alcance,temario,inversion,active,orden) VALUES (?,?,?,?,?,?,1,?)');
  courses.forEach((c, i) => ins.run(c.n, c.d, c.o, c.a, c.t, '₡65,000 (I.V.I. incluido). Consulta por descuentos especiales para grupos corporativos o estudiantes.', i));
  console.log(`Seeded ${courses.length} SKOL courses`);
}

// === SEED: Servicios ===
if (db.prepare('SELECT COUNT(*) as c FROM servicios').get().c === 0) {
  const svcs = [
    { n:'Cursos y capacitaciones', s:'cursos-capacitaciones', ic:'/PNGS/Icono_CURSOS.png', p:'/PNGS/PORTADA_CURSOS.png', l:'Cursos y Capacitaciones', t:'Formación Técnica para la Prevención', d:'Diseñamos e impartimos programas de capacitación en salud ocupacional, seguridad industrial y ambiente, adaptados a las necesidades de cada organización, con metodologías prácticas y contenidos alineados con la normativa vigente.' },
    { n:'Gestión preventiva', s:'gestion-preventiva', ic:'/PNGS/Icono_GESTION.png', p:'/PNGS/PORTADA_GESTION.png', l:'Gestión Preventiva', t:'Seguridad y Bienestar Laboral', d:'<strong>Brindamos soluciones integrales</strong> en gestión de riesgos laborales, orientadas a la protección de la salud de los colaboradores, el cumplimiento normativo y la mejora continua de las condiciones de trabajo.' },
    { n:'Programa de emergencias', s:'programa-emergencias', ic:'/PNGS/Icono_EMERGECIAS.png', p:'/PNGS/PORTADA_EMERGENCIAS.png', l:'Programa de Emergencias', t:'Expertos en Proteger la Vida y su Empresa', d:'<strong>Desarrollamos e implementamos programas integrales de emergencias</strong> orientados a proteger la vida, las instalaciones y la continuidad operativa de las organizaciones.' },
    { n:'Gestión ambiental', s:'gestion-ambiental', ic:'/PNGS/Icono_AMBIENTAL.png', p:'/PNGS/PORTADA_AMBIENTE.png', l:'Gestión Ambiental', t:'Gestión Ambiental Empresarial', d:'Asesoramos a las organizaciones en el diseño, implementación y seguimiento de sistemas de gestión ambiental, promoviendo prácticas responsables que reducen el impacto ecológico.' },
    { n:'Ergonomía', s:'ergonomia', ic:'/PNGS/Icono_ERGONOMIA.png', p:'/PNGS/PORTADA_ERGONOMIA.png', l:'Ergonomía', t:'Optimización del Confort y Rendimiento Laboral', d:'Desarrollamos estudios y proyectos de ergonomía enfocados en la identificación, evaluación y control de riesgos ergonómicos, con el objetivo de reducir lesiones musculoesqueléticas.' },
    { n:'Operación de máquinas', s:'operacion-maquinas', ic:'/PNGS/Icono_MAQUINAS.png', p:'/PNGS/PORTADA_MAQUINAS.png', l:'Operación de Máquinas', t:'Ingeniería Especializada en Seguridad Industrial', d:'Ofrecemos una línea integral de servicios especializados orientados a garantizar la seguridad de máquinas, procesos y líneas de producción.' }
  ];
  const insS = db.prepare('INSERT INTO servicios (nombre,slug,icono,portada,titulo,label,descripcion,active,orden) VALUES (?,?,?,?,?,?,?,1,?)');
  svcs.forEach((s, i) => insS.run(s.n, s.s, s.ic, s.p, s.t, s.l, s.d, i));

  const cards = {
    'cursos-capacitaciones': [
      { img:'/PNGS/Foto_Curso_ergonomia.png', l:'Cursos especializados', tt:'Programas de formación técnica en salud ocupacional, seguridad industrial, ergonomía y gestión ambiental.' },
      { img:'/PNGS/Foto_Maquinas_capacitacion.png', l:'Capacitaciones In Company', tt:'Talleres y seminarios diseñados a medida para las necesidades específicas de cada empresa.' },
      { img:'/PNGS/Foto_Maquinas_certificacion.png', l:'Certificaciones profesionales', tt:'Preparación para certificaciones nacionales e internacionales en seguridad y salud ocupacional.' }
    ],
    'gestion-preventiva': [
      { img:'/PNGS/Foto_Maquinas_auditoria.png', l:'Auditoría Interna', tt:'Realización de auditorías internas en salud ocupacional y seguridad laboral para evaluar el cumplimiento normativo.' },
      { img:'/PNGS/Foto_Maquinas_programa.png', l:'Programa de salud ocupacional y gestión preventiva', tt:'Diseño, implementación y seguimiento de programas de salud ocupacional y gestión preventiva.' },
      { img:'/PNGS/Foto_Maquinas_estudios.png', l:'Estudios de higiene industrial', tt:'Elaboración de estudios técnicos especializados en higiene industrial: ruido, iluminación y agentes químicos.' }
    ],
    'programa-emergencias': [
      { img:'/PNGS/Foto_Maquinas_programa.png', l:'Programa de atención de emergencias', tt:'Diseño y elaboración del Programa de Atención de Emergencias conforme a la normativa del Ministerio de Salud.' },
      { img:'/PNGS/Foto_Maquinas_validacion.png', l:'Planes de emergencia', tt:'Elaboración de planes de emergencia para incendio, evacuación, primeros auxilios, sismos y otras amenazas.' },
      { img:'/PNGS/BLOG_BRIGADAS.png', l:'Brigadas de emergencia', tt:'Conformación y capacitación de brigadas de emergencia: evacuación, primeros auxilios, combate de incendios.' },
      { img:'/PNGS/Foto_Maquinas_capacitacion.png', l:'Acompañamiento a brigadas de emergencia', tt:'Acompañamiento técnico continuo a las brigadas de emergencia, incluyendo asesoría, simulacros y mejora continua.' }
    ],
    'gestion-ambiental': [
      { img:'/PNGS/PORTADA_AMBIENTE.png', l:'Bandera Azul', tt:'Acompañamiento integral para la obtención y mantenimiento del galardón Bandera Azul Ecológica.' },
      { img:'/PNGS/Foto_Maquinas_auditoria.png', l:'Auditoría en ISO 14001', tt:'Auditorías internas y preparación para certificación bajo el estándar ISO 14001.' },
      { img:'/PNGS/Foto_Curso_ambiental.png', l:'Programa de residuos', tt:'Diseño, implementación y seguimiento de programas de gestión de residuos adaptados a cada organización.' }
    ],
    'ergonomia': [
      { img:'/PNGS/Foto_Maquinas_evaluacion.png', l:'Mapa de riesgos ergonómicos', tt:'Elaboración de mapas de riesgos ergonómicos para identificar y priorizar puestos con mayor exposición.' },
      { img:'/PNGS/Foto_Curso_ergonomia.png', l:'Proyectos de rediseño ergonómico', tt:'Desarrollo de propuestas de rediseño de puestos de trabajo, equipos y métodos para controlar factores de riesgo.' },
      { img:'/PNGS/Foto_Maquinas_estudios.png', l:'Estudios ergonómicos especializados', tt:'Aplicación de metodologías RULA, REBA, NIOSH, OCRA para evaluación profunda de riesgos ergonómicos.' }
    ],
    'operacion-maquinas': [
      { img:'/PNGS/Foto_Maquinas_evaluacion.png', l:'Evaluación de riesgos de máquinas', tt:'' },
      { img:'/PNGS/Foto_Maquinas_estudios.png', l:'Estudios eléctricos y automatización industrial', tt:'' },
      { img:'/PNGS/Foto_Maquinas_auditoria.png', l:'Auditoría técnica de máquinas', tt:'' },
      { img:'/PNGS/Foto_Maquinas_validacion.png', l:'Validación de sistemas de seguridad', tt:'' },
      { img:'/PNGS/Foto_Maquinas_diseno.png', l:'Diseño e implementación industrial', tt:'' },
      { img:'/PNGS/Foto_Maquinas_programa.png', l:'Programa de seguridad de máquinas', tt:'' },
      { img:'/PNGS/Foto_Maquinas_certificacion.png', l:'Certificación de máquinas', tt:'' },
      { img:'/PNGS/Foto_Maquinas_capacitacion.png', l:'Capacitación técnica (In Company)', tt:'' },
      { img:'/PNGS/Foto_Maquinas_garantia.png', l:'Garantía de servicio', tt:'' }
    ]
  };

  const insC = db.prepare('INSERT INTO servicio_cards (servicio_id,imagen,label,tooltip,orden) VALUES (?,?,?,?,?)');
  for (const [slug, cardList] of Object.entries(cards)) {
    const svc = db.prepare('SELECT id FROM servicios WHERE slug = ?').get(slug);
    if (svc) cardList.forEach((c, i) => insC.run(svc.id, c.img, c.l, c.tt, i));
  }
  console.log('Seeded 6 servicios with cards');
}

module.exports = db;
