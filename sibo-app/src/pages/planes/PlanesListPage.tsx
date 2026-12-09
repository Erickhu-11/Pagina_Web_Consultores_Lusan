import { useEffect, useState, type FormEvent } from 'react';
import { api, extraerMensajeError } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, inputClass } from '@/components/ui';
import { RolNombre, type CentroTrabajo, type PlanEmergencia } from '@/types/domain';

export function PlanesListPage() {
  const { usuario } = useAuth();
  const [planes, setPlanes] = useState<PlanEmergencia[]>([]);
  const [centros, setCentros] = useState<CentroTrabajo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modal, setModal] = useState<'plan' | { versionDe: string } | null>(null);

  const cargar = async () => {
    setCargando(true);
    const planesRes = await api.get<PlanEmergencia[]>('/planes-emergencia');
    setPlanes(planesRes.data);
    if (usuario?.empresaId) {
      const centrosRes = await api.get<CentroTrabajo[]>(`/empresas/${usuario.empresaId}/centros-trabajo`);
      setCentros(centrosRes.data);
    }
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, [usuario?.empresaId]);

  return (
    <div>
      <PageHeader
        title="Planes de Emergencia"
        subtitle="Módulo M3 — versionado de planes con control automático de vigencia (alertas a 60/30/15 días)."
        actions={
          usuario?.rol !== RolNombre.ADMIN_LUSAN ? <Button onClick={() => setModal('plan')}>+ Nuevo plan</Button> : undefined
        }
      />

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando...</p>
      ) : planes.length === 0 ? (
        <Card>
          <EmptyState message="No hay planes de emergencia registrados." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {planes.map((plan) => {
            const ultima = plan.versiones?.[plan.versiones.length - 1];
            return (
              <Card key={plan.id} className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-800">{plan.nombre}</h3>
                    <p className="text-sm text-slate-500">{plan.brigadaResponsable ?? 'Sin brigada asignada'}</p>
                  </div>
                  {ultima && (
                    <Badge tone={ultima.estado === 'VIGENTE' ? 'green' : ultima.estado === 'POR_VENCER' ? 'amber' : 'red'}>
                      {ultima.estado}
                    </Badge>
                  )}
                </div>
                <div className="mt-3 text-sm text-slate-600">
                  {ultima ? (
                    <>
                      <p>Versión {ultima.numeroVersion}</p>
                      <p>Vigente hasta {ultima.fechaVigenciaHasta}</p>
                    </>
                  ) : (
                    <p>Sin versiones cargadas.</p>
                  )}
                </div>
                {usuario?.rol !== RolNombre.ADMIN_LUSAN && (
                  <Button variant="secondary" className="mt-3" onClick={() => setModal({ versionDe: plan.id })}>
                    Subir nueva versión
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {modal === 'plan' && (
        <NuevoPlanModal centros={centros} onClose={() => setModal(null)} onCreado={() => { setModal(null); void cargar(); }} />
      )}
      {modal && typeof modal === 'object' && (
        <NuevaVersionModal planId={modal.versionDe} onClose={() => setModal(null)} onCreada={() => { setModal(null); void cargar(); }} />
      )}
    </div>
  );
}

function NuevoPlanModal({ centros, onClose, onCreado }: { centros: CentroTrabajo[]; onClose: () => void; onCreado: () => void }) {
  const [form, setForm] = useState({ nombre: '', centroTrabajoId: centros[0]?.id ?? '', brigadaResponsable: '' });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post('/planes-emergencia', form);
      onCreado();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Nuevo plan de emergencia" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      {centros.length === 0 ? (
        <p className="text-sm text-slate-600">Primero debe registrar un centro de trabajo en el módulo M1 - Empresas.</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Nombre del plan">
            <input required className={inputClass} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          </Field>
          <Field label="Centro de trabajo">
            <select
              className={inputClass}
              value={form.centroTrabajoId}
              onChange={(e) => setForm({ ...form, centroTrabajoId: e.target.value })}
            >
              {centros.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Brigada responsable">
            <input
              className={inputClass}
              value={form.brigadaResponsable}
              onChange={(e) => setForm({ ...form, brigadaResponsable: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Crear plan'}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function NuevaVersionModal({ planId, onClose, onCreada }: { planId: string; onClose: () => void; onCreada: () => void }) {
  const [form, setForm] = useState({ urlArchivo: '', fechaVigenciaDesde: '', fechaVigenciaHasta: '' });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post(`/planes-emergencia/${planId}/versiones`, form);
      onCreada();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Subir nueva versión del plan" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="URL del archivo">
          <input required className={inputClass} value={form.urlArchivo} onChange={(e) => setForm({ ...form, urlArchivo: e.target.value })} placeholder="https://..." />
        </Field>
        <Field label="Vigente desde">
          <input type="date" required className={inputClass} value={form.fechaVigenciaDesde} onChange={(e) => setForm({ ...form, fechaVigenciaDesde: e.target.value })} />
        </Field>
        <Field label="Vigente hasta">
          <input type="date" required className={inputClass} value={form.fechaVigenciaHasta} onChange={(e) => setForm({ ...form, fechaVigenciaHasta: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Subir versión'}</Button>
        </div>
      </form>
    </Modal>
  );
}
