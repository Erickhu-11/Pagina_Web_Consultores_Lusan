-- Esquema del portal SIBö (MySQL / MariaDB)
-- Se crea solo la primera vez que se llama a la API. También se puede importar en phpMyAdmin.
-- Las fechas que escribe el usuario se guardan como texto (VARCHAR) para devolverlas tal cual.

CREATE TABLE IF NOT EXISTS roles (
  id VARCHAR(64) PRIMARY KEY,
  nombre VARCHAR(64) NOT NULL UNIQUE,
  etiqueta VARCHAR(128) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS empresas_contratistas (
  id VARCHAR(64) PRIMARY KEY,
  razon_social VARCHAR(255) NOT NULL,
  nombre_comercial VARCHAR(255),
  cedula_juridica VARCHAR(64) NOT NULL UNIQUE,
  actividad_economica VARCHAR(255) NOT NULL,
  telefono VARCHAR(64),
  correo_contacto VARCHAR(255),
  direccion TEXT,
  activa TINYINT NOT NULL DEFAULT 1,
  fecha_incorporacion VARCHAR(40) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id VARCHAR(64) PRIMARY KEY,
  rol_id VARCHAR(64) NOT NULL,
  empresa_contratista_id VARCHAR(64),
  nombre_completo VARCHAR(255) NOT NULL,
  correo VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  telefono VARCHAR(64),
  activo TINYINT NOT NULL DEFAULT 1,
  debe_cambiar_password TINYINT NOT NULL DEFAULT 0,
  creado_por_usuario_id VARCHAR(64),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_usuarios_rol FOREIGN KEY (rol_id) REFERENCES roles(id),
  CONSTRAINT fk_usuarios_empresa FOREIGN KEY (empresa_contratista_id) REFERENCES empresas_contratistas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permisos_delegados (
  id VARCHAR(64) PRIMARY KEY,
  usuario_id VARCHAR(64) NOT NULL,
  modulo VARCHAR(64) NOT NULL,
  accion VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_permiso (usuario_id, modulo, accion),
  CONSTRAINT fk_permisos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id VARCHAR(64) PRIMARY KEY,
  usuario_id VARCHAR(64) NOT NULL,
  token VARCHAR(700) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refresh_token (token),
  CONSTRAINT fk_refresh_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS centros_trabajo (
  id VARCHAR(64) PRIMARY KEY,
  empresa_id VARCHAR(64) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  direccion TEXT NOT NULL,
  provincia VARCHAR(100),
  activo TINYINT NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_centros_empresa FOREIGN KEY (empresa_id) REFERENCES empresas_contratistas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS documentos_legales (
  id VARCHAR(64) PRIMARY KEY,
  empresa_contratista_id VARCHAR(64) NOT NULL,
  tipo_documento VARCHAR(255) NOT NULL,
  nombre_archivo VARCHAR(500) NOT NULL,
  url_archivo TEXT NOT NULL,
  fecha_emision VARCHAR(40),
  fecha_vencimiento VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_docs_empresa FOREIGN KEY (empresa_contratista_id) REFERENCES empresas_contratistas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accidentes (
  id VARCHAR(64) PRIMARY KEY,
  empresa_contratista_id VARCHAR(64) NOT NULL,
  centro_trabajo_id VARCHAR(64),
  estado VARCHAR(40) NOT NULL DEFAULT 'BORRADOR',
  gravedad VARCHAR(40),
  fecha_hora_evento VARCHAR(40) NOT NULL,
  descripcion_evento TEXT NOT NULL,
  lugar_evento VARCHAR(500),
  trabajador_nombre VARCHAR(255) NOT NULL,
  trabajador_cedula VARCHAR(64),
  trabajador_puesto VARCHAR(255),
  investigacion_causa_raiz TEXT,
  acciones_inmediatas TEXT,
  numero_reporte_ins VARCHAR(100),
  registrado_por_id VARCHAR(64) NOT NULL,
  enviado_revision_at VARCHAR(40),
  cerrado_at VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_acc_empresa FOREIGN KEY (empresa_contratista_id) REFERENCES empresas_contratistas(id),
  CONSTRAINT fk_acc_centro FOREIGN KEY (centro_trabajo_id) REFERENCES centros_trabajo(id),
  CONSTRAINT fk_acc_usuario FOREIGN KEY (registrado_por_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS planes_emergencia (
  id VARCHAR(64) PRIMARY KEY,
  empresa_contratista_id VARCHAR(64) NOT NULL,
  centro_trabajo_id VARCHAR(64) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  brigada_responsable VARCHAR(255),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_planes_empresa FOREIGN KEY (empresa_contratista_id) REFERENCES empresas_contratistas(id),
  CONSTRAINT fk_planes_centro FOREIGN KEY (centro_trabajo_id) REFERENCES centros_trabajo(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS versiones_plan (
  id VARCHAR(64) PRIMARY KEY,
  plan_emergencia_id VARCHAR(64) NOT NULL,
  numero_version INT NOT NULL,
  url_archivo TEXT NOT NULL,
  fecha_vigencia_desde VARCHAR(40) NOT NULL,
  fecha_vigencia_hasta VARCHAR(40) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_versiones_plan FOREIGN KEY (plan_emergencia_id) REFERENCES planes_emergencia(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plantillas_checklist (
  id VARCHAR(64) PRIMARY KEY,
  nombre VARCHAR(255) NOT NULL,
  descripcion TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS items_checklist (
  id VARCHAR(64) PRIMARY KEY,
  plantilla_id VARCHAR(64) NOT NULL,
  orden INT NOT NULL,
  criterio TEXT NOT NULL,
  CONSTRAINT fk_items_plantilla FOREIGN KEY (plantilla_id) REFERENCES plantillas_checklist(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auditorias (
  id VARCHAR(64) PRIMARY KEY,
  empresa_contratista_id VARCHAR(64) NOT NULL,
  plantilla_id VARCHAR(64) NOT NULL,
  estado VARCHAR(40) NOT NULL DEFAULT 'PROGRAMADA',
  fecha_programada VARCHAR(40) NOT NULL,
  fecha_ejecucion VARCHAR(40),
  observaciones_generales TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_aud_empresa FOREIGN KEY (empresa_contratista_id) REFERENCES empresas_contratistas(id),
  CONSTRAINT fk_aud_plantilla FOREIGN KEY (plantilla_id) REFERENCES plantillas_checklist(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS respuestas_checklist (
  id VARCHAR(64) PRIMARY KEY,
  auditoria_id VARCHAR(64) NOT NULL,
  item_id VARCHAR(64) NOT NULL,
  cumple TINYINT NOT NULL,
  observacion TEXT,
  UNIQUE KEY uq_respuesta (auditoria_id, item_id),
  CONSTRAINT fk_resp_auditoria FOREIGN KEY (auditoria_id) REFERENCES auditorias(id),
  CONSTRAINT fk_resp_item FOREIGN KEY (item_id) REFERENCES items_checklist(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hallazgos_auditoria (
  id VARCHAR(64) PRIMARY KEY,
  auditoria_id VARCHAR(64) NOT NULL,
  descripcion TEXT NOT NULL,
  criticidad VARCHAR(40) NOT NULL DEFAULT 'MEDIA',
  estado VARCHAR(40) NOT NULL DEFAULT 'ABIERTO',
  accion_correctiva TEXT,
  responsable_accion VARCHAR(255),
  url_evidencia_subsanacion TEXT,
  fecha_limite_accion VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_hallazgo_auditoria FOREIGN KEY (auditoria_id) REFERENCES auditorias(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS indicadores_periodo (
  id VARCHAR(64) PRIMARY KEY,
  empresa_contratista_id VARCHAR(64) NOT NULL,
  anio INT NOT NULL,
  mes INT NOT NULL,
  total_accidentes INT NOT NULL DEFAULT 0,
  total_horas_hombre_trabajadas INT NOT NULL DEFAULT 0,
  indice_frecuencia DOUBLE NOT NULL DEFAULT 0,
  indice_gravedad DOUBLE NOT NULL DEFAULT 0,
  porcentaje_cumplimiento_documental DOUBLE NOT NULL DEFAULT 0,
  calculado_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_indicador (empresa_contratista_id, anio, mes),
  CONSTRAINT fk_ind_empresa FOREIGN KEY (empresa_contratista_id) REFERENCES empresas_contratistas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bitacora_eventos (
  id VARCHAR(64) PRIMARY KEY,
  seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  usuario_id VARCHAR(64),
  accion VARCHAR(40) NOT NULL,
  entidad VARCHAR(64) NOT NULL,
  entidad_id VARCHAR(64),
  descripcion TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_bitacora_created (created_at),
  CONSTRAINT fk_bitacora_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
