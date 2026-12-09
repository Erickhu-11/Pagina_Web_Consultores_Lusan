import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, extraerMensajeError } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, Table, inputClass } from '@/components/ui';
import { RolNombre, type Empresa } from '@/types/domain';

export function EmpresasListPage() {
  const { usuario } = useAuth();
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(false);

  const cargar = async () => {
    setCargando(true);
    const { data } = await api.get<Empresa[]>('/empresas');
    setEmpresas(data);
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, []);

  return (
    <div>
      <PageHeader
        title="Empresas Contratistas"
        subtitle="Módulo M1 — administración de empresas, centros de trabajo y documentación legal."
        actions={
          usuario?.rol === RolNombre.ADMIN_LUSAN ? (
            <Button onClick={() => setModalAbierto(true)}>+ Nueva empresa</Button>
          ) : undefined
        }
      />

      <Card>
        {cargando ? (
          <p className="p-6 text-sm text-slate-500">Cargando...</p>
        ) : empresas.length === 0 ? (
          <EmptyState message="No hay empresas registradas todavía." />
        ) : (
          <Table>
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Razón social</th>
                <th className="px-4 py-3">Cédula jurídica</th>
                <th className="px-4 py-3">Actividad</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {empresas.map((empresa) => (
                <tr key={empresa.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-800">{empresa.razonSocial}</td>
                  <td className="px-4 py-3 text-slate-600">{empresa.cedulaJuridica}</td>
                  <td className="px-4 py-3 text-slate-600">{empresa.actividadEconomica}</td>
                  <td className="px-4 py-3">
                    <Badge tone={empresa.activa ? 'green' : 'red'}>{empresa.activa ? 'Activa' : 'Inactiva'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/empresas/${empresa.id}`} className="text-sm font-medium text-slate-700 hover:text-slate-900">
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
        <NuevaEmpresaModal
          onClose={() => setModalAbierto(false)}
          onCreada={() => {
            setModalAbierto(false);
            void cargar();
          }}
        />
      )}
    </div>
  );
}

function NuevaEmpresaModal({ onClose, onCreada }: { onClose: () => void; onCreada: () => void }) {
  const [form, setForm] = useState({
    razonSocial: '',
    cedulaJuridica: '',
    actividadEconomica: '',
    correoContacto: '',
    telefono: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post('/empresas', form);
      onCreada();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Nueva empresa contratista" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Razón social">
          <input
            required
            className={inputClass}
            value={form.razonSocial}
            onChange={(e) => setForm({ ...form, razonSocial: e.target.value })}
          />
        </Field>
        <Field label="Cédula jurídica">
          <input
            required
            className={inputClass}
            value={form.cedulaJuridica}
            onChange={(e) => setForm({ ...form, cedulaJuridica: e.target.value })}
          />
        </Field>
        <Field label="Actividad económica">
          <input
            required
            className={inputClass}
            value={form.actividadEconomica}
            onChange={(e) => setForm({ ...form, actividadEconomica: e.target.value })}
          />
        </Field>
        <Field label="Correo de contacto">
          <input
            type="email"
            className={inputClass}
            value={form.correoContacto}
            onChange={(e) => setForm({ ...form, correoContacto: e.target.value })}
          />
        </Field>
        <Field label="Teléfono">
          <input className={inputClass} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={enviando}>
            {enviando ? 'Guardando...' : 'Crear empresa'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
