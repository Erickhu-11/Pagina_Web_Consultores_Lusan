import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, extraerMensajeError } from '@/lib/api';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, Table, inputClass } from '@/components/ui';
import { EstadoAccidente, type Accidente } from '@/types/domain';

const TONO_ESTADO: Record<EstadoAccidente, 'amber' | 'blue' | 'green'> = {
  [EstadoAccidente.BORRADOR]: 'amber',
  [EstadoAccidente.EN_REVISION_LUSAN]: 'blue',
  [EstadoAccidente.CERRADO]: 'green',
};

export function AccidentesListPage() {
  const [accidentes, setAccidentes] = useState<Accidente[]>([]);
  const [filtro, setFiltro] = useState<EstadoAccidente | ''>('');
  const [cargando, setCargando] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(false);

  const cargar = async () => {
    setCargando(true);
    const { data } = await api.get<Accidente[]>('/accidentes', { params: filtro ? { estado: filtro } : {} });
    setAccidentes(data);
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, [filtro]);

  return (
    <div>
      <PageHeader
        title="Accidentes Laborales"
        subtitle="Módulo M2 — registro, revisión y cierre de accidentes (Flujo BORRADOR → EN_REVISION_LUSAN → CERRADO)."
        actions={<Button onClick={() => setModalAbierto(true)}>+ Registrar accidente</Button>}
      />

      <div className="flex gap-2 mb-4">
        {(['', EstadoAccidente.BORRADOR, EstadoAccidente.EN_REVISION_LUSAN, EstadoAccidente.CERRADO] as const).map((estado) => (
          <button
            key={estado}
            onClick={() => setFiltro(estado)}
            className={`text-xs font-medium px-3 py-1.5 rounded-full border ${
              filtro === estado ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            {estado === '' ? 'Todos' : estado}
          </button>
        ))}
      </div>

      <Card>
        {cargando ? (
          <p className="p-6 text-sm text-slate-500">Cargando...</p>
        ) : accidentes.length === 0 ? (
          <EmptyState message="No hay accidentes registrados con este filtro." />
        ) : (
          <Table>
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Trabajador</th>
                <th className="px-4 py-3">Fecha del evento</th>
                <th className="px-4 py-3">Gravedad</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accidentes.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-800">{a.trabajadorNombre}</td>
                  <td className="px-4 py-3 text-slate-600">{new Date(a.fechaHoraEvento).toLocaleString('es-CR')}</td>
                  <td className="px-4 py-3 text-slate-600">{a.gravedad ?? '—'}</td>
                  <td className="px-4 py-3">
                    <Badge tone={TONO_ESTADO[a.estado]}>{a.estado}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/accidentes/${a.id}`} className="text-sm font-medium text-slate-700 hover:text-slate-900">
                      Ver detalle →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {modalAbierto && (
        <NuevoAccidenteModal onClose={() => setModalAbierto(false)} onCreado={() => { setModalAbierto(false); void cargar(); }} />
      )}
    </div>
  );
}

function NuevoAccidenteModal({ onClose, onCreado }: { onClose: () => void; onCreado: () => void }) {
  const [form, setForm] = useState({
    fechaHoraEvento: '',
    descripcionEvento: '',
    lugarEvento: '',
    trabajadorNombre: '',
    trabajadorCedula: '',
    trabajadorPuesto: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post('/accidentes', { ...form, fechaHoraEvento: new Date(form.fechaHoraEvento).toISOString() });
      onCreado();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Registrar accidente laboral" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Fecha y hora del evento">
          <input
            type="datetime-local"
            required
            className={inputClass}
            value={form.fechaHoraEvento}
            onChange={(e) => setForm({ ...form, fechaHoraEvento: e.target.value })}
          />
        </Field>
        <Field label="Nombre del trabajador">
          <input required className={inputClass} value={form.trabajadorNombre} onChange={(e) => setForm({ ...form, trabajadorNombre: e.target.value })} />
        </Field>
        <Field label="Cédula del trabajador">
          <input className={inputClass} value={form.trabajadorCedula} onChange={(e) => setForm({ ...form, trabajadorCedula: e.target.value })} />
        </Field>
        <Field label="Puesto">
          <input className={inputClass} value={form.trabajadorPuesto} onChange={(e) => setForm({ ...form, trabajadorPuesto: e.target.value })} />
        </Field>
        <Field label="Lugar del evento">
          <input className={inputClass} value={form.lugarEvento} onChange={(e) => setForm({ ...form, lugarEvento: e.target.value })} />
        </Field>
        <Field label="Descripción del evento">
          <textarea
            required
            rows={3}
            className={inputClass}
            value={form.descripcionEvento}
            onChange={(e) => setForm({ ...form, descripcionEvento: e.target.value })}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Registrar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
