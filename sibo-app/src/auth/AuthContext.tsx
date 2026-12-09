import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, clearTokens, getAccessToken, setTokens } from '@/lib/api';
import type { UsuarioAutenticado } from '@/types/domain';

interface AuthContextValue {
  usuario: UsuarioAutenticado | null;
  cargando: boolean;
  login: (correo: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const USUARIO_KEY = 'sibo:usuario';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(() => {
    const raw = localStorage.getItem(USUARIO_KEY);
    return raw ? (JSON.parse(raw) as UsuarioAutenticado) : null;
  });
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    // Si hay un access token guardado, confiamos en el usuario cacheado;
    // cualquier llamada protegida validará el token real contra la API.
    setCargando(false);
  }, []);

  const login = async (correo: string, password: string) => {
    const { data } = await api.post('/auth/login', { correo, password });
    setTokens(data.accessToken, data.refreshToken);
    localStorage.setItem(USUARIO_KEY, JSON.stringify(data.usuario));
    setUsuario(data.usuario);
  };

  const logout = async () => {
    try {
      if (getAccessToken()) {
        await api.post('/auth/logout');
      }
    } catch {
      // Si el logout en el servidor falla, igual limpiamos la sesión local.
    }
    clearTokens();
    localStorage.removeItem(USUARIO_KEY);
    setUsuario(null);
  };

  const value = useMemo(() => ({ usuario, cargando, login, logout }), [usuario, cargando]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de un <AuthProvider>.');
  }
  return ctx;
}
