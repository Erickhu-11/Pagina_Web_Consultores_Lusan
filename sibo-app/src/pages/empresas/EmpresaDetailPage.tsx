import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { api, extraerMensajeError } from '@/lib/api';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, Table, inputClass } from '@/components/ui';
import type { CentroTrabajo, DocumentoLegal, Empresa } from '@/types/domain';

export function EmpresaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [centros, setCentros] = useState<CentroTrabajo[]>([]);
  const [documentos, setDocumentos] = useState<DocumentoLegal[]>([]);
  const [modal, setModal] = useState<'centro' | 'documento' | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargar = async () => {
    if (!id) return;
    setCargando(true);
    const [empresaRes, centrosRes, documentosRes] = await Promise.all([
      api.get<Empresa>(`/empresas/${id}`),
      api.get<CentroTrabajo[]>(`/empresas/${id}/centros-trabajo`),
      api.get<DocumentoLegal[]>(`/empresas/${id}/documentos-legales`),
    ]);
    setEmpresa(empresaRes.data);
    setCentros(centrosRes.data);
    setDocumentos(documentosRes.data);
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, [id]);

  if (cargando || !empresa) {
    return <p className="text-sm text-slate-500">Cargando...</p>;
  }

  return (
    <div>
      <PageHeader title={empresa.razonSocial} subtitle={`Cédula jurídica ${empresa.cedulaJuridica} — ${empresa.actividadEconomica}`} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-800">Centros de trabajo</h2>
            <Button variant="secondary" onClick={() => setModal('centro')}>
              + Agregar
            </Button>
          </div>
          {centros.length === 0 ? (
            <EmptyState message="Sin centros de trabajo registrados." />
          ) : (
            <ul className="space-y-2">
              {centros.map((c) => (
                <li key={c.id} className="text-sm border border-slate-100 rounded-md px-3 py-2">
                  <p className="font-medium text-slate-800">{c.nombre}</p>
                  <p className="text-slate-500">{c.direccion}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-800">Documentación legal</h2>
            <Button variant="secondary" onClick={() => setModal('documento')}>
              + Cargar documento
            </Button>
          </div>
          {documentos.length === 0 ? (
            <EmptyState message="Sin documentos cargados." />
          ) : (
            <Table>
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-2">Tipo</th>
                  <th className="py-2">Vence</th>
                  <th className="py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documentos.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 text-slate-700">{d.tipoDocumento}</td>
                    <td className="py-2 text-slate-500">{d.fechaVencimiento ?? '—'}</td>
                    <td className="py-2">
                      <Badge tone={d.estado === 'VIGENTE' ? 'green' : d.estado === 'POR_VENCER' ? 'amber' : 'red'}>
                        {d.estado}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      {modal === 'centro' && id && (
        <NuevoCentroModal empresaId={id} onClose={() => setModal(null)} onCreado={() => { setModal(null); void cargar(); }} />
      )}
      {modal === 'documento' && id && (
        <NuevoDocumentoModal empresaId={id} onClose={() => setModal(null)} onCreado={() => { setModal(null); void cargar(); }} />
      )}
    </div>
  );
}

function NuevoCentroModal({ empresaId, onClose, onCreado }: { empresaId: string; onClose: () => void; onCreado: () => void }) {
  const [form, setForm] = useState({ nombre: '', direccion: '', provincia: '' });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post(`/empresas/${empresaId}/centros-trabajo`, form);
      onCreado();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Nuevo centro de trabajo" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Nombre">
          <input required className={inputClass} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </Field>
        <Field label="Dirección">
          <input required className={inputClass} value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} />
        </Field>
        <Field label="Provincia">
          <input className={inputClass} value={form.provincia} onChange={(e) => setForm({ ...form, provincia: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Agregar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function NuevoDocumentoModal({ empresaId, onClose, onCreado }: { empresaId: string; onClose: () => void; onCreado: () => void }) {
  const [form, setForm] = useState({ tipoDocumento: '', nombreArchivo: '', urlArchivo: '', fechaVencimiento: '' });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post(`/empresas/${empresaId}/documentos-legales`, form);
      onCreado();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Cargar documento legal" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Tipo de documento">
          <input required className={inputClass} value={form.tipoDocumento} onChange={(e) => setForm({ ...form, tipoDocumento: e.target.value })} placeholder="Póliza de riesgos del trabajo" />
        </Field>
        <Field label="Nombre de archivo">
          <input required className={inputClass} value={form.nombreArchivo} onChange={(e) => setForm({ ...form, nombreArchivo: e.target.value })} />
        </Field>
        <Field label="URL del archivo">
          <input required className={inputClass} value={form.urlArchivo} onChange={(e) => setForm({ ...form, urlArchivo: e.target.value })} placeholder="https://..." />
        </Field>
        <Field label="Fecha de vencimiento">
          <input type="date" className={inputClass} value={form.fechaVencimiento} onChange={(e) => setForm({ ...form, fechaVencimiento: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Cargar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
