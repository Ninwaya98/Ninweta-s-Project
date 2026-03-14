function getToken()  { return localStorage.getItem('token'); }
function getUser()   { const u = localStorage.getItem('user'); return u ? JSON.parse(u) : null; }

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/';
}

async function apiFetch(url, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) { logout(); return; }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(err.error || 'Request failed');
  }
  // Handle non-JSON responses (CSV/PDF)
  const contentType = res.headers.get('Content-Type') || '';
  if (contentType.includes('application/json')) return res.json();
  return res;
}

function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = 'position:fixed;top:20px;right:20px;z-index:9999;min-width:280px;';
    document.body.appendChild(container);
  }
  const id = 'toast_' + Date.now();
  const colorMap = { success: '#1cc88a', error: '#e74a3b', warning: '#f6c23e', info: '#4e73df' };
  const toast = document.createElement('div');
  toast.id = id;
  toast.style.cssText = `background:#fff;border-left:4px solid ${colorMap[type]||colorMap.info};
    padding:12px 16px;margin-bottom:8px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.12);
    font-size:.875rem;display:flex;align-items:center;justify-content:space-between;gap:12px;`;
  toast.innerHTML = `<span>${message}</span>
    <button onclick="document.getElementById('${id}').remove()" style="background:none;border:none;font-size:1rem;cursor:pointer;color:#6c757d;">&times;</button>`;
  container.appendChild(toast);
  setTimeout(() => { const el = document.getElementById(id); if (el) el.remove(); }, 4000);
}

function requireAuth(expectedRole) {
  const token = getToken();
  const user = getUser();
  if (!token || !user) { window.location.href = '/'; return null; }
  if (expectedRole && user.role !== expectedRole && user.role !== 'admin') {
    window.location.href = '/';
    return null;
  }
  return user;
}

function rateClass(rate) {
  if (rate === null || rate === undefined) return 'rate-medium';
  return rate >= 75 ? 'rate-high' : rate >= 50 ? 'rate-medium' : 'rate-low';
}

function rateProgress(rate) {
  const r = rate || 0;
  const color = r >= 75 ? '#27ae60' : r >= 50 ? '#e67e22' : '#e74c3c';
  return `<div class="progress"><div class="progress-bar" style="width:${r}%;background:${color}"></div></div>`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str || ''));
  return div.innerHTML;
}
