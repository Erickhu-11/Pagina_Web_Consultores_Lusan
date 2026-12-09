import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { api, extraerMensajeError } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Badge, Button, Card, ErrorBanner, Field, PageHeader, inputClass } from '@/components/ui';
import { EstadoAccidente, GravedadAccidente, RolNombre, type Accidente } from '@/types/domain';

export function AccidenteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useAuth();
  const [accidente, setAccidente] = useState<Accidente | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [formCierre, setFormCierre] = useState<{
    gravedad: GravedadAccidente;
    investigacionCausaRaiz: string;
    accionesInmediatas: string;
    numeroReporteIns: string;
  }>({
    gravedad: GravedadAccidente.LEVE,
    investigacionCausaRaiz: '',
    accionesInmediatas: '',
    numeroReporteIns: '',
  });

  const cargar = async () => {
    if (!id) return;
    setCargando(true);
    const { data } = await api.get<Accidente>(`/accidentes/${id}`);
    setAccidente(data);
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, [id]);

  const enviarARevision = async () => {
    setProcesando(true);
    setError(null);
    try {
      await api.patch(`/accidentes/${id}/enviar-revision`);
      await cargar();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setProcesando(false);
    }
  };

  const cerrar = async (e: FormEvent) => {
    e.preventDefault();
    setProcesando(true);
    setError(null);
    try {
      await api.patch(`/accidentes/${id}/cerrar`, formCierre);
      await cargar();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setProcesando(false);
    }
  };

  if (cargando || !accidente) {
    return <p className="text-sm text-slate-500">Cargando...</p>;
  }

  return (
    <div>
      <PageHeader
        title={`Accidente de ${accidente.trabajadorNombre}`}
        subtitle={new Date(accidente.fechaHoraEvento).toLocaleString('es-CR')}
        actions={<Badge tone={accidente.estado === 'CERRADO' ? 'green' : accidente.estado === 'EN_REVISION_LUSAN' ? 'blue' : 'amber'}>{accidente.estado}</Badge>}
      />

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-800 mb-3">Detalle del evento</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Item label="Lugar" value={accidente.lugarEvento ?? '—'} />
            <Item label="Puesto" value={accidente.trabajadorPuesto ?? '—'} />
            <Item label="Cédula" value={accidente.trabajadorCedula ?? '—'} />
            <Item label="Gravedad" value={accidente.gravedad ?? 'Pendiente de clasificar'} />
          </dl>
          <div className="mt-4">
            <p className="text-xs font-medium text-slate-500 uppercase mb-1">Descripción</p>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{accidente.descripcionEvento}</p>
          </div>
          {accidente.investigacionCausaRaiz && (
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-500 uppercase mb-1">Investigación de causa raíz</p>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{accidente.investigacionCausaRaiz}</p>
            </div>
          )}
          {accidente.accionesInmediatas && (
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-500 uppercase mb-1">Acciones inmediatas</p>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{accidente.accionesInmediatas}</p>
            </div>
          )}
          {accidente.numeroReporteIns && (
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-500 uppercase mb-1">Reporte INS</p>
              <p className="text-sm text-slate-700">{accidente.numeroReporteIns}</p>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-800 mb-3">Acciones</h2>

          {accidente.estado === EstadoAccidente.BORRADOR && usuario?.rol !== RolNombre.SUBUSUARIO_CONTRATISTA && (
            <Button className="w-full" disabled={procesando} onClick={() => void enviarARevision()}>
              Enviar a revisión de LUSAN
            </Button>
          )}

          {accidente.estado === EstadoAccidente.BORRADOR && usuario?.rol === RolNombre.SUBUSUARIO_CONTRATISTA && (
            <p className="text-sm text-slate-500">
              Un Usuario Contratista debe enviar este accidente a revisión de LUSAN.
            </p>
          )}

          {accidente.estado === EstadoAccidente.EN_REVISION_LUSAN && usuario?.rol === RolNombre.ADMIN_LUSAN && (
            <form onSubmit={cerrar} className="space-y-3">
              <p className="text-sm text-slate-600">Clasifique y cierre el accidente:</p>
              <Field label="Gravedad">
                <select
                  className={inputClass}
                  value={formCierre.gravedad}
                  onChange={(e) => setFormCierre({ ...formCierre, gravedad: e.target.value as GravedadAccidente })}
                >
                  {Object.values(GravedadAccidente).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Investigación de causa raíz">
                <textarea
                  required
                  rows={2}
                  className={inputClass}
                  value={formCierre.investigacionCausaRaiz}
                  onChange={(e) => setFormCierre({ ...formCierre, investigacionCausaRaiz: e.target.value })}
                />
              </Field>
              <Field label="Acciones inmediatas">
                <textarea
                  required
                  rows={2}
                  className={inputClass}
                  value={formCierre.accionesInmediatas}
                  onChange={(e) => setFormCierre({ ...formCierre, accionesInmediatas: e.target.value })}
                />
              </Field>
              <Field label="N° reporte INS (opcional)">
                <input
                  className={inputClass}
                  value={formCierre.numeroReporteIns}
                  onChange={(e) => setFormCierre({ ...formCierre, numeroReporteIns: e.target.value })}
                />
              </Field>
              <Button type="submit" className="w-full" disabled={procesando}>
                {procesando ? 'Cerrando...' : 'Clasificar y cerrar'}
              </Button>
            </form>
          )}

          {accidente.estado === EstadoAccidente.EN_REVISION_LUSAN && usuario?.rol !== RolNombre.ADMIN_LUSAN && (
            <p className="text-sm text-slate-500">En espera de que el Administrador LUSAN clasifique y cierre el accidente.</p>
          )}

          {accidente.estado === EstadoAccidente.CERRADO && (
            <p className="text-sm text-emerald-700">Este accidente fue clasificado y cerrado.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500 uppercase">{label}</dt>
      <dd className="text-slate-800">{value}</dd>
    </div>
  );
}
