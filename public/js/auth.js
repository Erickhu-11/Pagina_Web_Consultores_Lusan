function getUser() {
  const raw = localStorage.getItem('lusan_user');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function getToken() {
  return localStorage.getItem('lusan_token');
}

function isLoggedIn() {
  return !!getToken() && !!getUser();
}

function requireAuth() {
  const user = getUser();
  if (!user || !getToken()) {
    window.location.href = '/auth/login.html';
    return null;
  }
  return user;
}

function logout() {
  localStorage.removeItem('lusan_token');
  localStorage.removeItem('lusan_user');
  window.location.href = '/auth/gateway.html';
}

function updateNavbarForAuth() {
  const user = getUser();
  const navbar = document.querySelector('.navbar__links');
  if (!navbar) return;

  const existing = document.getElementById('auth-nav-item');
  if (existing) existing.remove();

  const li = document.createElement('li');
  li.id = 'auth-nav-item';

  if (user) {
    const isAdmin = user.role === 'administrador' || user.role === 'trabajador';
    li.innerHTML = isAdmin
      ? '<a href="/admin/index.html" style="background:rgba(45,184,122,0.2);border-radius:6px;padding:8px 16px;">Panel Admin</a>'
      : '<a href="#" onclick="logout();return false;" style="opacity:0.8;">Cerrar Sesión</a>';
  } else {
    li.innerHTML = '<a href="/auth/gateway.html">Iniciar Sesión</a>';
  }

  navbar.appendChild(li);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', updateNavbarForAuth);
} else {
  updateNavbarForAuth();
}
