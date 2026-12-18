import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { STATUS, initials } from './api';

/* ---------- Icons (simple inline SVG, no extra library) ---------- */
const PATHS = {
  grid: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></>,
  search: <><circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  bell: <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></>,
  user: <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  check: <path d="M20 6L9 17l-5-5" />,
  x: <path d="M18 6L6 18M6 6l12 12" />,
  plus: <path d="M12 5v14M5 12h14" />,
  menu: <path d="M3 12h18M3 6h18M3 18h18" />,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></>,
  upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" /></>,
  pin: <><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></>,
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  activity: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  heart: <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>,
  briefcase: <><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
  printer: <><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></>,
  trash: <><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></>,
  eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>,
};

export const Icon = ({ name, size = 18, className = '' }) => (
  <svg className={`mc-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {PATHS[name] || null}
  </svg>
);

/* ---------- Toast ---------- */
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((tone, text) => {
    // session errors are handled by logging out; no need to show a scary toast as well
    if (/^(Token is not valid|Authorization header missing)$/.test(text)) return;
    const id = Math.random().toString(36).slice(2);
    setItems((s) => [...s, { id, tone, text }]);
    setTimeout(() => setItems((s) => s.filter((i) => i.id !== id)), 4000);
  }, []);
  const api = { success: (t) => push('ok', t), error: (t) => push('bad', t), info: (t) => push('info', t) };
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="mc-toasts">
        {items.map((i) => (
          <div key={i.id} className={`mc-toast mc-toast-${i.tone}`}>{i.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Basic components ---------- */
export const Button = ({ variant = 'primary', size = 'md', icon, loading, children, className = '', ...rest }) => (
  <button className={`mc-btn mc-btn-${variant} mc-btn-${size} ${className}`} disabled={loading || rest.disabled} {...rest}>
    {loading ? <span className="mc-spin" /> : icon ? <Icon name={icon} size={16} /> : null}
    {children}
  </button>
);

export const Badge = ({ tone = 'neutral', children }) => <span className={`mc-badge mc-badge-${tone}`}>{children}</span>;

export const StatusBadge = ({ status }) => {
  const s = STATUS[status] || { label: status || '-', tone: 'neutral' };
  return <Badge tone={s.tone}>{s.label}</Badge>;
};

export const Avatar = ({ name, size = 44 }) => (
  <div className="mc-avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials(name)}</div>
);

export const Spinner = ({ label = 'Loading...' }) => (
  <div className="mc-loading"><span className="mc-spin mc-spin-lg" />{label}</div>
);

export const Empty = ({ icon = 'file', title, text, action }) => (
  <div className="mc-empty">
    <div className="mc-empty-icon"><Icon name={icon} size={28} /></div>
    <h3>{title}</h3>
    {text && <p>{text}</p>}
    {action}
  </div>
);

export const StatCard = ({ icon, label, value, tone = 'primary' }) => (
  <div className="mc-card mc-stat">
    <div className={`mc-stat-icon tone-${tone}`}><Icon name={icon} size={22} /></div>
    <div>
      <div className="mc-stat-value">{value}</div>
      <div className="mc-stat-label">{label}</div>
    </div>
  </div>
);

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="mc-pagehead">
    <div>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {actions && <div className="mc-pagehead-actions">{actions}</div>}
  </div>
);

export const Field = ({ label, hint, children }) => (
  <label className="mc-field">
    <span className="mc-label">{label}</span>
    {children}
    {hint && <span className="mc-hint">{hint}</span>}
  </label>
);

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="mc-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mc-modal" role="dialog" aria-modal="true" style={wide ? { maxWidth: 700 } : undefined}>
        <div className="mc-modal-head">
          <h2>{title}</h2>
          <button className="mc-iconbtn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="mc-modal-body">{children}</div>
        {footer && <div className="mc-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export const Logo = ({ light, outline }) => (
  <div className={`mc-logo ${light ? 'light' : ''} ${outline ? 'outline' : ''}`}>
    <span className="mc-logo-mark"><Icon name="activity" size={outline ? 28 : 18} /></span>
    MediConnect
  </div>
);

/* ---------- Star rating ---------- */
const STAR = '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2';

export const Stars = ({ value = 0, size = 16 }) => (
  <span className="mc-stars" role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <svg key={i} width={size} height={size} viewBox="0 0 24 24" className={i <= Math.round(value) ? 'on' : ''}><polygon points={STAR} /></svg>
    ))}
  </span>
);

export function StarInput({ value, onChange }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="mc-starinput" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button type="button" key={i} aria-label={`${i} star${i > 1 ? 's' : ''}`} onMouseEnter={() => setHover(i)} onClick={() => onChange(i)}>
          <svg width="34" height="34" viewBox="0 0 24 24" className={i <= (hover || value) ? 'on' : ''}><polygon points={STAR} /></svg>
        </button>
      ))}
    </div>
  );
}
