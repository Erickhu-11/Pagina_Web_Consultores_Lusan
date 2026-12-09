// Tipos del dominio SIBö — deben mantenerse alineados con los enums y
// entidades del backend (backend/src/common/enums, backend/src/database/entities).
//
// Nota: se usan objetos "as const" en vez de `enum` porque el proyecto
// compila con `erasableSyntaxOnly` (TypeScript solo emite JS que puede
// "borrar" tipos sin generar código adicional), y las declaraciones `enum`
// de TypeScript no son erasables.

export const RolNombre = {
  ADMIN_LUSAN: 'ADMIN_LUSAN',
  USUARIO_CONTRATISTA: 'USUARIO_CONTRATISTA',
  SUBUSUARIO_CONTRATISTA: 'SUBUSUARIO_CONTRATISTA',
} as const;
export type RolNombre = (typeof RolNombre)[keyof typeof RolNombre];

export const ModuloSistema = {
  M1_EMPRESAS: 'M1_EMPRESAS',
  M2_ACCIDENTES: 'M2_ACCIDENTES',
  M3_PLANES_EMERGENCIA: 'M3_PLANES_EMERGENCIA',
  M4_AUDITORIAS: 'M4_AUDITORIAS',
  M5_REPORTES: 'M5_REPORTES',
  M6_USUARIOS: 'M6_USUARIOS',
} as const;
export type ModuloSistema = (typeof ModuloSistema)[keyof typeof ModuloSistema];

export const AccionPermiso = {
  CREAR: 'CREAR',
  LEER: 'LEER',
  ACTUALIZAR: 'ACTUALIZAR',
  ELIMINAR: 'ELIMINAR',
} as const;
export type AccionPermiso = (typeof AccionPermiso)[keyof typeof AccionPermiso];

export const EstadoAccidente = {
  BORRADOR: 'BORRADOR',
  EN_REVISION_LUSAN: 'EN_REVISION_LUSAN',
  CERRADO: 'CERRADO',
} as const;
export type EstadoAccidente = (typeof EstadoAccidente)[keyof typeof EstadoAccidente];

export const GravedadAccidente = {
  LEVE: 'LEVE',
  MODERADA: 'MODERADA',
  GRAVE: 'GRAVE',
  MORTAL: 'MORTAL',
} as const;
export type GravedadAccidente = (typeof GravedadAccidente)[keyof typeof GravedadAccidente];

export const EstadoPlanEmergencia = {
  VIGENTE: 'VIGENTE',
  POR_VENCER: 'POR_VENCER',
  VENCIDO: 'VENCIDO',
} as const;
export type EstadoPlanEmergencia = (typeof EstadoPlanEmergencia)[keyof typeof EstadoPlanEmergencia];

export const EstadoAuditoria = {
  PROGRAMADA: 'PROGRAMADA',
  EN_EJECUCION: 'EN_EJECUCION',
  FINALIZADA: 'FINALIZADA',
} as const;
export type EstadoAuditoria = (typeof EstadoAuditoria)[keyof typeof EstadoAuditoria];

export const CriticidadHallazgo = {
  BAJA: 'BAJA',
  MEDIA: 'MEDIA',
  ALTA: 'ALTA',
  CRITICA: 'CRITICA',
} as const;
export type CriticidadHallazgo = (typeof CriticidadHallazgo)[keyof typeof CriticidadHallazgo];

export const EstadoHallazgo = {
  ABIERTO: 'ABIERTO',
  EN_SUBSANACION: 'EN_SUBSANACION',
  CERRADO: 'CERRADO',
} as const;
export type EstadoHallazgo = (typeof EstadoHallazgo)[keyof typeof EstadoHallazgo];

export const EstadoDocumento = {
  VIGENTE: 'VIGENTE',
  POR_VENCER: 'POR_VENCER',
  VENCIDO: 'VENCIDO',
} as const;
export type EstadoDocumento = (typeof EstadoDocumento)[keyof typeof EstadoDocumento];

export interface UsuarioAutenticado {
  id: string;
  nombreCompleto: string;
  correo: string;
  rol: RolNombre;
  empresaId: string | null;
  debeCambiarPassword: boolean;
}

export interface Empresa {
  id: string;
  razonSocial: string;
  nombreComercial: string | null;
  cedulaJuridica: string;
  actividadEconomica: string;
  telefono: string | null;
  correoContacto: string | null;
  direccion: string | null;
  activa: boolean;
  fechaIncorporacion: string;
}

export interface CentroTrabajo {
  id: string;
  empresaId: string;
  nombre: string;
  direccion: string;
  provincia: string | null;
  activo: boolean;
}

export interface DocumentoLegal {
  id: string;
  empresaContratistaId: string;
  tipoDocumento: string;
  nombreArchivo: string;
  urlArchivo: string;
  fechaEmision: string | null;
  fechaVencimiento: string | null;
  estado: EstadoDocumento;
}

export interface Accidente {
  id: string;
  empresaContratistaId: string;
  centroTrabajoId: string | null;
  estado: EstadoAccidente;
  gravedad: GravedadAccidente | null;
  fechaHoraEvento: string;
  descripcionEvento: string;
  lugarEvento: string | null;
  trabajadorNombre: string;
  trabajadorCedula: string | null;
  trabajadorPuesto: string | null;
  investigacionCausaRaiz: string | null;
  accionesInmediatas: string | null;
  numeroReporteIns: string | null;
  registradoPorId: string;
  enviadoRevisionAt: string | null;
  cerradoAt: string | null;
  createdAt: string;
}

export interface VersionPlan {
  id: string;
  planEmergenciaId: string;
  numeroVersion: number;
  urlArchivo: string;
  fechaVigenciaDesde: string;
  fechaVigenciaHasta: string;
  estado: EstadoPlanEmergencia;
}

export interface PlanEmergencia {
  id: string;
  empresaContratistaId: string;
  centroTrabajoId: string;
  nombre: string;
  brigadaResponsable: string | null;
  versiones: VersionPlan[];
}

export interface ItemChecklist {
  id: string;
  plantillaId: string;
  orden: number;
  criterio: string;
}

export interface PlantillaChecklist {
  id: string;
  nombre: string;
  descripcion: string | null;
  items: ItemChecklist[];
}

export interface HallazgoAuditoria {
  id: string;
  auditoriaId: string;
  descripcion: string;
  criticidad: CriticidadHallazgo;
  estado: EstadoHallazgo;
  accionCorrectiva: string | null;
  responsableAccion: string | null;
  fechaLimiteAccion: string | null;
  createdAt: string;
}

export interface RespuestaChecklist {
  id: string;
  itemId: string;
  cumple: boolean;
  observacion: string | null;
}

export interface Auditoria {
  id: string;
  empresaContratistaId: string;
  plantillaId: string;
  estado: EstadoAuditoria;
  fechaProgramada: string;
  fechaEjecucion: string | null;
  observacionesGenerales: string | null;
  respuestas: RespuestaChecklist[];
  hallazgos: HallazgoAuditoria[];
  plantilla?: PlantillaChecklist;
}

export interface IndicadorPeriodo {
  id: string;
  empresaContratistaId: string;
  anio: number;
  mes: number;
  totalAccidentes: number;
  totalHorasHombreTrabajadas: number;
  indiceFrecuencia: number;
  indiceGravedad: number;
  porcentajeCumplimientoDocumental: number;
  calculadoAt: string;
}

export interface Rol {
  id: string;
  nombre: RolNombre;
  etiqueta: string;
}

export interface Usuario {
  id: string;
  empresaContratistaId: string | null;
  rol: Rol;
  nombreCompleto: string;
  correo: string;
  telefono: string | null;
  activo: boolean;
  creadoPorUsuarioId: string | null;
}

export interface PermisoDelegado {
  id: string;
  modulo: ModuloSistema;
  accion: AccionPermiso;
}

export interface BitacoraEvento {
  id: string;
  accion: string;
  entidad: string;
  entidadId: string | null;
  descripcion: string;
  createdAt: string;
}
