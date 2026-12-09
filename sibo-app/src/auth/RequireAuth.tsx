import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import type { RolNombre } from '@/types/domain';

interface Props {
  children: ReactNode;
  roles?: RolNombre[];
}

/** Protege una ruta: exige sesión activa y, opcionalmente, uno de los roles indicados. */
export function RequireAuth({ children, roles }: Props) {
  const { usuario, cargando } = useAuth();

  if (cargando) {
    return <div className="p-8 text-center text-slate-500">Cargando...</div>;
  }
  if (!usuario) {
    return <Navigate to="/login" replace />;
  }
  if (roles && !roles.includes(usuario.rol)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
