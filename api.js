import axios from 'axios';

// Backend address. Can be changed in frontend/.env:  REACT_APP_API_URL=http://localhost:8001
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8001';

export const api = axios.create({ baseURL: API_URL });

// Attach the login token to every request automatically
api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

// When the server says the login session is invalid (missing, expired or tampered token),
// tell the app so it can log the user out cleanly instead of showing empty pages.
export const SESSION_EXPIRED_EVENT = 'mc-session-expired';
api.interceptors.response.use(
  (res) => {
    // the original training routes answer 200 with success:false for a bad token
    if (res.data && res.data.success === false && res.data.message === 'Token is not valid') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    return res;
  },
  (err) => {
    const url = err.config?.url || '';
    if (err.response?.status === 401 && !url.includes('/api/user/login')) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    return Promise.reject(err);
  }
);

export const errMsg = (e) =>
  e?.response?.data?.message ||
  (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server (check that the backend is running on port 8001)' : e?.message) ||
  'Something went wrong';

// ---------- display helpers ----------
export const money = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(n) || 0);

export const STATUS = {
  pending: { label: 'Pending', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  rejected: { label: 'Rejected', tone: 'bad' },
  completed: { label: 'Completed', tone: 'info' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const formatDate = (s) => {
  if (!s) return '-';
  const d = new Date(String(s).replace(' ', 'T'));
  if (isNaN(d)) return s;
  return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// "2026-12-20" -> "20 Dec 2026"
export const formatDay = (s) => {
  const d = new Date(`${s}T00:00:00`);
  return isNaN(d) ? s : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

export const timingLabel = (timings) =>
  timings && timings[0] ? `${String(timings[0]).slice(0, 5)} - ${String(timings[1]).slice(0, 5)}` : '-';

// Detect the file type from its content (uploaded files are stored on the server without an extension)
export const sniffFile = async (blob) => {
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 4) === '%PDF') return { ext: 'pdf', mime: 'application/pdf' };
  if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return { ext: 'png', mime: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8) return { ext: 'jpg', mime: 'image/jpeg' };
  if (ascii(0, 3) === 'GIF') return { ext: 'gif', mime: 'image/gif' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (ascii(0, 2) === 'PK') return { ext: 'docx', mime: 'application/octet-stream' };
  return { ext: '', mime: 'application/octet-stream' };
};
