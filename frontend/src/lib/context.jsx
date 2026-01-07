import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const AppContext = createContext(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

/**
 * Shared app state:
 *  - version/refresh: bump after any mutation so every view refetches
 *  - toast: transient messages with an optional action (e.g. Undo)
 *  - openWorkout: opens the log/edit workout dialog from anywhere
 */
export function AppProvider({ children, openWorkout, profile, setProfile }) {
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 200);
  }, []);

  const toast = useCallback((message, { action, error = false, duration = 4000 } = {}) => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-2), { id, message, action, error }]);
    setTimeout(() => dismiss(id), duration);
  }, [dismiss]);

  const reportError = useCallback((err) => toast(err?.message ?? 'Something went wrong', { error: true }), [toast]);

  const value = useMemo(
    () => ({ version, refresh, toast, reportError, openWorkout, profile, setProfile }),
    [version, refresh, toast, reportError, openWorkout, profile, setProfile],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.error ? ' error' : ''}${t.leaving ? ' leaving' : ''}`}>
            <span className="toast-icon">{t.error ? '!' : '✓'}</span>
            <p>{t.message}</p>
            {t.action && (
              <button type="button" onClick={() => { t.action.onClick(); dismiss(t.id); }}>{t.action.label}</button>
            )}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
