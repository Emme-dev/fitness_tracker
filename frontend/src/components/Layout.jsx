import { useCallback, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { useDismiss, useResource } from '../lib/hooks.js';
import { initials, timeAgo } from '../lib/format.js';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: '⌂' },
  { id: 'workouts', label: 'Workouts', icon: '◷' },
  { id: 'progress', label: 'Progress', icon: '↗' },
  { id: 'nutrition', label: 'Nutrition', icon: '♧' },
  { id: 'goals', label: 'Goals', icon: '◎' },
];

export function Sidebar({ view, onNavigate }) {
  const { profile } = useApp();
  return (
    <aside className="sidebar">
      <a className="brand" href="#/dashboard" aria-label="FitTrack home" onClick={(e) => { e.preventDefault(); onNavigate('dashboard'); }}>
        <span className="brand-mark"><span /></span>
        <span>FitTrack</span>
      </a>

      <nav className="nav" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item${view === item.id ? ' active' : ''}`}
            aria-current={view === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button type="button" className={`nav-item${view === 'settings' ? ' active' : ''}`} onClick={() => onNavigate('settings')}>
          <span className="nav-icon">⚙</span><span>Settings</span>
        </button>
        <button type="button" className="profile" onClick={() => onNavigate('settings')}>
          <div className="avatar">{initials(profile?.name)}</div>
          <div className="profile-copy"><strong>{profile?.name ?? '…'}</strong><span>{profile?.plan ?? ''}</span></div>
          <span className="dots">•••</span>
        </button>
      </div>
    </aside>
  );
}

export function ThemeToggle({ theme, onToggle }) {
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      className="icon-button theme-toggle"
      onClick={onToggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Light theme (T)' : 'Dark theme (T)'}
    >
      <span key={theme}>{dark ? '☀' : '☾'}</span>
    </button>
  );
}

export function Notifications() {
  const { version } = useApp();
  const [open, setOpen] = useState(false);
  const [ringing, setRinging] = useState(false);
  const [localVersion, setLocalVersion] = useState(0);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  const { data } = useResource(() => api.notifications(), [version, localVersion]);
  const items = data ?? [];
  const unread = items.filter((n) => !n.read).length;

  const toggle = () => {
    setRinging(true);
    setTimeout(() => setRinging(false), 500);
    setOpen((o) => !o);
  };

  const markRead = async () => {
    try {
      await api.readNotifications();
      setLocalVersion((v) => v + 1);
    } catch { /* non-critical */ }
  };

  return (
    <div className="menu-anchor" ref={ref}>
      <button
        type="button"
        className={`icon-button bell${ringing ? ' ring' : ''}`}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        onClick={toggle}
      >
        <span>♧</span>{unread > 0 && <i />}
      </button>
      {open && (
        <div className="popover notif-panel">
          <div className="notif-head">
            <strong>Notifications</strong>
            {unread > 0 && <button type="button" className="text-button" onClick={markRead}>Mark all read</button>}
          </div>
          <div className="notif-list">
            {items.length === 0 && <div className="empty">You're all caught up.</div>}
            {items.map((n) => (
              <div key={n.id} className={`notif-item${n.read ? '' : ' unread'}`}>
                <b />
                <div><p>{n.message}</p><span>{timeAgo(n.created_at)}</span></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ApiBanner({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="api-banner" role="alert">
      <span>⚠</span>
      <span>
        {error.offline
          ? <>Can't reach the FitTrack API. Start it with <code>py -m uvicorn main:app --reload</code> in the <code>backend</code> folder.</>
          : error.message}
      </span>
      <button type="button" className="secondary-button small" onClick={onRetry}>Retry</button>
    </div>
  );
}
