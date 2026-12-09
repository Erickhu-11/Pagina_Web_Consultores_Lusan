import axios, { AxiosError } from 'axios';

declare global {
  interface Window {
    SIBO_CONFIG?: { apiUrl?: string };
  }
}

// La URL de la API se puede cambiar sin recompilar editando public/config.js
// (en producción: sibo/config.js).
const API_URL: string =
  window.SIBO_CONFIG?.apiUrl ?? import.meta.env.VITE_API_URL ?? 'http://localhost:3001/api';
const LOGIN_URL = `${import.meta.env.BASE_URL}login`;

export const api = axios.create({ baseURL: API_URL });

const ACCESS_TOKEN_KEY = 'sibo:accessToken';
const REFRESH_TOKEN_KEY = 'sibo:refreshToken';

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refrescando: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !(original as { _retried?: boolean })._retried) {
      const refreshToken = getRefreshToken();
      if (!refreshToken) {
        clearTokens();
        window.location.assign(LOGIN_URL);
        return Promise.reject(error);
      }

      (original as { _retried?: boolean })._retried = true;

      if (!refrescando) {
        refrescando = axios
          .post(`${API_URL}/auth/refresh`, { refreshToken })
          .then((res) => {
            setTokens(res.data.accessToken, res.data.refreshToken);
            return res.data.accessToken as string;
          })
          .catch(() => {
            clearTokens();
            window.location.assign(LOGIN_URL);
            return null;
          })
          .finally(() => {
            refrescando = null;
          });
      }

      const nuevoToken = await refrescando;
      if (nuevoToken && original.headers) {
        original.headers.Authorization = `Bearer ${nuevoToken}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  },
);

/** Extrae un mensaje de error legible de una respuesta de la API. */
export function extraerMensajeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const mensaje = error.response?.data?.message;
    if (Array.isArray(mensaje)) return mensaje.join(' ');
    if (typeof mensaje === 'string') return mensaje;
  }
  return 'Ocurrió un error inesperado. Intente nuevamente.';
}
