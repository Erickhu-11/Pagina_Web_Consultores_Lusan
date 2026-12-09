import { useEffect, useState, type FormEvent } from 'react';
import { api, extraerMensajeError } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, inputClass } from '@/components/ui';
import {
  CriticidadHallazgo,
  EstadoHallazgo,
  RolNombre,
  type Auditoria,
  type Empresa,
  type PlantillaChecklist,
} from '@/types/domain';

export function AuditoriasListPage() {
  const { usuario } = useAuth();
  const [auditorias, setAuditorias] = useState<Auditoria[]>([]);
  const [plantillas, setPlantillas] = useState<PlantillaChecklist[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modal, setModal] = useState<'programar' | { ejecutar: Auditoria } | { subsanar: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = async () => {
    setCargando(true);
    const [auditoriasRes, plantillasRes] = await Promise.all([
      api.get<Auditoria[]>('/auditorias'),
      api.get<PlantillaChecklist[]>('/auditorias/plantillas'),
    ]);
    setAuditorias(auditoriasRes.data);
    setPlantillas(plantillasRes.data);
    if (usuario?.rol === RolNombre.ADMIN_LUSAN) {
      const empresasRes = await api.get<Empresa[]>('/empresas');
      setEmpresas(empresasRes.data);
    }
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, []);

  const cerrarHallazgo = async (hallazgoId: string) => {
    try {
      await api.patch(`/auditorias/hallazgos/${hallazgoId}/cerrar`);
      await cargar();
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Auditorías de Contratistas"
        subtitle="Módulo M4 — checklist en sitio, hallazgos y acciones correctivas (Flujo 3)."
        actions={
          usuario?.rol === RolNombre.ADMIN_LUSAN ? <Button onClick={() => setModal('programar')}>+ Programar auditoría</Button> : undefined
        }
      />

      {error && <ErrorBanner message={error} />}

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando...</p>
      ) : auditorias.length === 0 ? (
        <Card>
          <EmptyState message="No hay auditorías programadas." />
        </Card>
      ) : (
        <div className="space-y-4">
          {auditorias.map((auditoria) => (
            <Card key={auditoria.id} className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-slate-800">Auditoría programada para el {auditoria.fechaProgramada}</p>
                  <p className="text-sm text-slate-500">{auditoria.hallazgos.length} hallazgo(s) registrado(s)</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={auditoria.estado === 'FINALIZADA' ? 'green' : auditoria.estado === 'EN_EJECUCION' ? 'blue' : 'amber'}>
                    {auditoria.estado}
                  </Badge>
                  {auditoria.estado !== 'FINALIZADA' && usuario?.rol === RolNombre.ADMIN_LUSAN && (
                    <Button variant="secondary" onClick={() => setModal({ ejecutar: auditoria })}>
                      Ejecutar
                    </Button>
                  )}
                </div>
              </div>

              {auditoria.hallazgos.length > 0 && (
                <div className="mt-4 space-y-2">
                  {auditoria.hallazgos.map((h) => (
                    <div key={h.id} className="flex items-center justify-between border border-slate-100 rounded-md px-3 py-2 text-sm">
                      <div>
                        <p className="text-slate-800">{h.descripcion}</p>
                        <p className="text-xs text-slate-500">Criticidad: {h.criticidad}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={h.estado === EstadoHallazgo.CERRADO ? 'green' : h.estado === EstadoHallazgo.EN_SUBSANACION ? 'blue' : 'red'}>
                          {h.estado}
                        </Badge>
                        {h.estado === EstadoHallazgo.ABIERTO && usuario?.rol !== RolNombre.ADMIN_LUSAN && (
                          <Button variant="secondary" onClick={() => setModal({ subsanar: h.id })}>
                            Subsanar
                          </Button>
                        )}
                        {h.estado === EstadoHallazgo.EN_SUBSANACION && usuario?.rol === RolNombre.ADMIN_LUSAN && (
                          <Button variant="secondary" onClick={() => void cerrarHallazgo(h.id)}>
                            Cerrar
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {modal === 'programar' && (
        <ProgramarAuditoriaModal
          empresas={empresas}
          plantillas={plantillas}
          onClose={() => setModal(null)}
          onCreada={() => { setModal(null); void cargar(); }}
        />
      )}
      {modal && typeof modal === 'object' && 'ejecutar' in modal && (
        <EjecutarAuditoriaModal auditoria={modal.ejecutar} onClose={() => setModal(null)} onEjecutada={() => { setModal(null); void cargar(); }} />
      )}
      {modal && typeof modal === 'object' && 'subsanar' in modal && (
        <SubsanarHallazgoModal hallazgoId={modal.subsanar} onClose={() => setModal(null)} onSubsanado={() => { setModal(null); void cargar(); }} />
      )}
    </div>
  );
}

function ProgramarAuditoriaModal({
  empresas,
  plantillas,
  onClose,
  onCreada,
}: {
  empresas: Empresa[];
  plantillas: PlantillaChecklist[];
  onClose: () => void;
  onCreada: () => void;
}) {
  const [form, setForm] = useState({ empresaId: empresas[0]?.id ?? '', plantillaId: plantillas[0]?.id ?? '', fechaProgramada: '' });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post('/auditorias', form);
      onCreada();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Programar auditoría" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Empresa contratista">
          <select className={inputClass} value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value })}>
            {empresas.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.razonSocial}</option>
            ))}
          </select>
        </Field>
        <Field label="Plantilla de checklist">
          <select className={inputClass} value={form.plantillaId} onChange={(e) => setForm({ ...form, plantillaId: e.target.value })}>
            {plantillas.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>
        </Field>
        <Field label="Fecha programada">
          <input type="date" required className={inputClass} value={form.fechaProgramada} onChange={(e) => setForm({ ...form, fechaProgramada: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Programar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function EjecutarAuditoriaModal({ auditoria, onClose, onEjecutada }: { auditoria: Auditoria; onClose: () => void; onEjecutada: () => void }) {
  const [items, setItems] = useState(auditoria.plantilla?.items ?? []);
  const [respuestas, setRespuestas] = useState<Record<string, { cumple: boolean; observacion: string }>>({});
  const [nuevoHallazgo, setNuevoHallazgo] = useState<{ descripcion: string; criticidad: CriticidadHallazgo }>({
    descripcion: '',
    criticidad: CriticidadHallazgo.MEDIA,
  });
  const [agregarHallazgo, setAgregarHallazgo] = useState(false);
  const [observacionesGenerales, setObservacionesGenerales] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [cargandoDetalle, setCargandoDetalle] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await api.get<Auditoria>(`/auditorias/${auditoria.id}`);
      const itemsCargados = data.plantilla?.items ?? [];
      setItems(itemsCargados);
      setRespuestas(Object.fromEntries(itemsCargados.map((i) => [i.id, { cumple: true, observacion: '' }])));
      setCargandoDetalle(false);
    })();
  }, [auditoria.id]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.patch(`/auditorias/${auditoria.id}/ejecutar`, {
        respuestas: items.map((i) => ({ itemId: i.id, ...respuestas[i.id] })),
        hallazgos: agregarHallazgo && nuevoHallazgo.descripcion ? [nuevoHallazgo] : [],
        observacionesGenerales,
      });
      onEjecutada();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  if (cargandoDetalle) {
    return (
      <Modal title="Ejecutar auditoría" onClose={onClose}>
        <p className="text-sm text-slate-500">Cargando checklist...</p>
      </Modal>
    );
  }

  return (
    <Modal title="Ejecutar auditoría" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="border border-slate-100 rounded-md px-3 py-2">
              <p className="text-sm text-slate-800 mb-2">{item.criterio}</p>
              <div className="flex items-center gap-4 text-sm">
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    checked={respuestas[item.id]?.cumple === true}
                    onChange={() => setRespuestas({ ...respuestas, [item.id]: { ...respuestas[item.id], cumple: true } })}
                  />
                  Cumple
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    checked={respuestas[item.id]?.cumple === false}
                    onChange={() => setRespuestas({ ...respuestas, [item.id]: { ...respuestas[item.id], cumple: false } })}
                  />
                  No cumple
                </label>
              </div>
              <input
                className={`${inputClass} mt-2`}
                placeholder="Observación (opcional)"
                value={respuestas[item.id]?.observacion ?? ''}
                onChange={(e) => setRespuestas({ ...respuestas, [item.id]: { ...respuestas[item.id], observacion: e.target.value } })}
              />
            </div>
          ))}
        </div>

        <Field label="Observaciones generales">
          <textarea rows={2} className={inputClass} value={observacionesGenerales} onChange={(e) => setObservacionesGenerales(e.target.value)} />
        </Field>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={agregarHallazgo} onChange={(e) => setAgregarHallazgo(e.target.checked)} />
          Registrar un hallazgo
        </label>
        {agregarHallazgo && (
          <div className="space-y-2 border border-slate-100 rounded-md p-3">
            <Field label="Descripción del hallazgo">
              <textarea rows={2} className={inputClass} value={nuevoHallazgo.descripcion} onChange={(e) => setNuevoHallazgo({ ...nuevoHallazgo, descripcion: e.target.value })} />
            </Field>
            <Field label="Criticidad">
              <select
                className={inputClass}
                value={nuevoHallazgo.criticidad}
                onChange={(e) => setNuevoHallazgo({ ...nuevoHallazgo, criticidad: e.target.value as CriticidadHallazgo })}
              >
                {Object.values(CriticidadHallazgo).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Finalizar auditoría'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function SubsanarHallazgoModal({ hallazgoId, onClose, onSubsanado }: { hallazgoId: string; onClose: () => void; onSubsanado: () => void }) {
  const [form, setForm] = useState({ accionCorrectiva: '', responsableAccion: '', urlEvidenciaSubsanacion: '' });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.patch(`/auditorias/hallazgos/${hallazgoId}/subsanar`, form);
      onSubsanado();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Subsanar hallazgo" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Acción correctiva">
          <textarea required rows={3} className={inputClass} value={form.accionCorrectiva} onChange={(e) => setForm({ ...form, accionCorrectiva: e.target.value })} />
        </Field>
        <Field label="Responsable">
          <input className={inputClass} value={form.responsableAccion} onChange={(e) => setForm({ ...form, responsableAccion: e.target.value })} />
        </Field>
        <Field label="URL de evidencia">
          <input className={inputClass} value={form.urlEvidenciaSubsanacion} onChange={(e) => setForm({ ...form, urlEvidenciaSubsanacion: e.target.value })} placeholder="https://..." />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Enviar subsanación'}</Button>
        </div>
      </form>
    </Modal>
  );
}
