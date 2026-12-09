import { useEffect, useState, type FormEvent } from 'react';
import { api, extraerMensajeError } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, Table, inputClass } from '@/components/ui';
import { AccionPermiso, ModuloSistema, RolNombre, type Empresa, type Usuario } from '@/types/domain';

const TODOS_LOS_MODULOS = Object.values(ModuloSistema);
const TODAS_LAS_ACCIONES = Object.values(AccionPermiso);

export function UsuariosPage() {
  const { usuario } = useAuth();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modal, setModal] = useState<'contratista' | 'subusuario' | null>(null);

  const cargar = async () => {
    setCargando(true);
    if (usuario?.rol === RolNombre.USUARIO_CONTRATISTA) {
      const { data } = await api.get<Usuario[]>('/usuarios/mis-subusuarios');
      setUsuarios(data);
    } else {
      const { data } = await api.get<Usuario[]>('/usuarios');
      setUsuarios(data);
    }
    if (usuario?.rol === RolNombre.ADMIN_LUSAN) {
      const { data } = await api.get<Empresa[]>('/empresas');
      setEmpresas(data);
    }
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, [usuario?.rol]);

  return (
    <div>
      <PageHeader
        title="Usuarios y Roles"
        subtitle="Módulo M6 — jerarquía de cuentas y delegación granular de permisos."
        actions={
          usuario?.rol === RolNombre.ADMIN_LUSAN ? (
            <Button onClick={() => setModal('contratista')}>+ Nuevo Usuario Contratista</Button>
          ) : usuario?.rol === RolNombre.USUARIO_CONTRATISTA ? (
            <Button onClick={() => setModal('subusuario')}>+ Nuevo Sub-usuario</Button>
          ) : undefined
        }
      />

      <Card>
        {cargando ? (
          <p className="p-6 text-sm text-slate-500">Cargando...</p>
        ) : usuarios.length === 0 ? (
          <EmptyState message="No hay usuarios registrados todavía." />
        ) : (
          <Table>
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Correo</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{u.nombreCompleto}</td>
                  <td className="px-4 py-3 text-slate-600">{u.correo}</td>
                  <td className="px-4 py-3 text-slate-600">{u.rol?.etiqueta ?? u.rol?.nombre}</td>
                  <td className="px-4 py-3">
                    <Badge tone={u.activo ? 'green' : 'red'}>{u.activo ? 'Activo' : 'Inactivo'}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {modal === 'contratista' && (
        <NuevoUsuarioContratistaModal empresas={empresas} onClose={() => setModal(null)} onCreado={() => { setModal(null); void cargar(); }} />
      )}
      {modal === 'subusuario' && (
        <NuevoSubUsuarioModal onClose={() => setModal(null)} onCreado={() => { setModal(null); void cargar(); }} />
      )}
    </div>
  );
}

function NuevoUsuarioContratistaModal({ empresas, onClose, onCreado }: { empresas: Empresa[]; onClose: () => void; onCreado: () => void }) {
  const [form, setForm] = useState({
    empresaId: empresas[0]?.id ?? '',
    nombreCompleto: '',
    correo: '',
    passwordTemporal: '',
    telefono: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post('/usuarios/contratistas', form);
      onCreado();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Nuevo Usuario Contratista" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Empresa contratista">
          <select className={inputClass} value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value })}>
            {empresas.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.razonSocial}</option>
            ))}
          </select>
        </Field>
        <Field label="Nombre completo">
          <input required className={inputClass} value={form.nombreCompleto} onChange={(e) => setForm({ ...form, nombreCompleto: e.target.value })} />
        </Field>
        <Field label="Correo">
          <input type="email" required className={inputClass} value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} />
        </Field>
        <Field label="Contraseña temporal">
          <input required minLength={8} className={inputClass} value={form.passwordTemporal} onChange={(e) => setForm({ ...form, passwordTemporal: e.target.value })} />
        </Field>
        <Field label="Teléfono">
          <input className={inputClass} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Crear usuario'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function NuevoSubUsuarioModal({ onClose, onCreado }: { onClose: () => void; onCreado: () => void }) {
  const [form, setForm] = useState({ nombreCompleto: '', correo: '', passwordTemporal: '', telefono: '' });
  const [permisos, setPermisos] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const clave = (modulo: ModuloSistema, accion: AccionPermiso) => `${modulo}:${accion}`;
  const alternar = (modulo: ModuloSistema, accion: AccionPermiso) => {
    const k = clave(modulo, accion);
    const copia = new Set(permisos);
    if (copia.has(k)) copia.delete(k);
    else copia.add(k);
    setPermisos(copia);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const permisosArray = Array.from(permisos).map((k) => {
        const [modulo, accion] = k.split(':');
        return { modulo, accion };
      });
      await api.post('/usuarios/subusuarios', { ...form, permisos: permisosArray });
      onCreado();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title="Nuevo Sub-usuario" onClose={onClose}>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Nombre completo">
          <input required className={inputClass} value={form.nombreCompleto} onChange={(e) => setForm({ ...form, nombreCompleto: e.target.value })} />
        </Field>
        <Field label="Correo">
          <input type="email" required className={inputClass} value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} />
        </Field>
        <Field label="Contraseña temporal">
          <input required minLength={8} className={inputClass} value={form.passwordTemporal} onChange={(e) => setForm({ ...form, passwordTemporal: e.target.value })} />
        </Field>
        <Field label="Teléfono">
          <input className={inputClass} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
        </Field>

        <div>
          <p className="text-sm font-medium text-slate-700 mb-2">Permisos a delegar</p>
          <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-56 overflow-y-auto">
            {TODOS_LOS_MODULOS.map((modulo) => (
              <div key={modulo} className="px-3 py-2">
                <p className="text-xs font-semibold text-slate-600 mb-1">{modulo}</p>
                <div className="flex gap-3">
                  {TODAS_LAS_ACCIONES.map((accion) => (
                    <label key={accion} className="flex items-center gap-1 text-xs text-slate-600">
                      <input type="checkbox" checked={permisos.has(clave(modulo, accion))} onChange={() => alternar(modulo, accion)} />
                      {accion}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando...' : 'Crear Sub-usuario'}</Button>
        </div>
      </form>
    </Modal>
  );
}
