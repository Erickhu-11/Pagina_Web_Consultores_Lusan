import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { RolNombre } from '@/types/domain';

interface NavItem {
  to: string;
  label: string;
  roles?: RolNombre[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Inicio' },
  { to: '/empresas', label: 'M1 · Empresas' },
  { to: '/accidentes', label: 'M2 · Accidentes' },
  { to: '/planes-emergencia', label: 'M3 · Planes de Emergencia' },
  { to: '/auditorias', label: 'M4 · Auditorías' },
  { to: '/reportes', label: 'M5 · Reportes' },
  { to: '/usuarios', label: 'M6 · Usuarios' },
  { to: '/bitacora', label: 'Bitácora', roles: [RolNombre.ADMIN_LUSAN, RolNombre.USUARIO_CONTRATISTA] },
];

const ETIQUETA_ROL: Record<RolNombre, string> = {
  [RolNombre.ADMIN_LUSAN]: 'Administrador LUSAN',
  [RolNombre.USUARIO_CONTRATISTA]: 'Usuario Contratista',
  [RolNombre.SUBUSUARIO_CONTRATISTA]: 'Sub-usuario Contratista',
};

export function AppLayout() {
  const { usuario, logout } = useAuth();

  const itemsVisibles = NAV_ITEMS.filter((item) => !item.roles || (usuario && item.roles.includes(usuario.rol)));

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="w-64 shrink-0 bg-slate-900 text-slate-100 flex flex-col">
        <div className="px-5 py-6 border-b border-slate-800">
          <p className="text-xl font-semibold tracking-tight">SIBö</p>
          <p className="text-xs text-slate-400">Consultores LUSAN</p>
        </div>
        <nav className="flex-1 py-4 space-y-1 px-3">
          {itemsVisibles.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
              end={item.to === '/'}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-4 border-t border-slate-800 text-xs text-slate-400">
          Anteproyecto SIBö — Módulos M1-M6
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6">
          <div />
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-medium text-slate-800">{usuario?.nombreCompleto}</p>
              <p className="text-xs text-slate-500">{usuario ? ETIQUETA_ROL[usuario.rol] : ''}</p>
            </div>
            <button
              onClick={() => void logout()}
              className="text-sm font-medium text-slate-500 hover:text-slate-800 border border-slate-300 rounded-md px-3 py-1.5"
            >
              Cerrar sesión
            </button>
          </div>
        </header>
        <main className="flex-1 p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
