import { useCallback, useEffect, useState } from 'react';
import { AppProvider } from './lib/context.jsx';
import { api } from './lib/api.js';
import { useTheme } from './lib/hooks.js';
import { greeting } from './lib/format.js';
import { NAV_ITEMS, Notifications, Sidebar, ThemeToggle } from './components/Layout.jsx';
import WorkoutDialog from './components/WorkoutDialog.jsx';
import Dashboard from './views/Dashboard.jsx';
import Workouts from './views/Workouts.jsx';
import Progress from './views/Progress.jsx';
import Nutrition from './views/Nutrition.jsx';
import Goals from './views/Goals.jsx';
import Settings from './views/Settings.jsx';

const VIEWS = ['dashboard', 'workouts', 'progress', 'nutrition', 'goals', 'settings'];
const TITLES = {
  workouts: 'Your workouts',
  progress: 'Fitness progress',
  nutrition: 'Nutrition overview',
  goals: 'Your goals',
  settings: 'Settings',
};

const viewFromHash = () => {
  const name = window.location.hash.replace(/^#\/?/, '');
  return VIEWS.includes(name) ? name : 'dashboard';
};

const isTyping = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export default function App() {
  const theme = useTheme();
  const [view, setView] = useState(viewFromHash);
  const [workoutDraft, setWorkoutDraft] = useState(null);
  const [profile, setProfile] = useState(null);
  const [now, setNow] = useState(() => new Date());

  const navigate = useCallback((next) => {
    window.location.hash = `/${next}`;
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openWorkout = useCallback((draft = {}) => setWorkoutDraft(draft), []);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    api.profile().then(setProfile).catch(() => setProfile({ name: 'Jamie Smith', plan: 'Free plan' }));
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard shortcuts: N = log workout, T = theme, 1–5 = navigate, , = settings.
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement) || document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if (key === 'n') { e.preventDefault(); openWorkout({}); }
      else if (key === 't') theme.toggle();
      else if (key === ',') navigate('settings');
      else if (/^[1-5]$/.test(key)) navigate(NAV_ITEMS[Number(key) - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openWorkout, navigate, theme]);

  useEffect(() => {
    document.title = view === 'dashboard' ? 'FitTrack — Fitness Dashboard' : `${TITLES[view]} · FitTrack`;
  }, [view]);

  const firstName = profile?.name?.split(' ')[0] ?? '';
  const title = view === 'dashboard'
    ? <>{greeting(now)}{firstName && `, ${firstName}`} <span className="wave">👋</span></>
    : TITLES[view];

  return (
    <AppProvider openWorkout={openWorkout} profile={profile} setProfile={setProfile}>
      <Sidebar view={view} onNavigate={navigate} />

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">{now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <h1>{title}</h1>
          </div>
          <div className="top-actions">
            <ThemeToggle theme={theme.theme} onToggle={theme.toggle} />
            <Notifications />
            <button type="button" className="primary-button" onClick={() => openWorkout({})} title="Log workout (N)">
              <span>＋</span> Log workout
            </button>
          </div>
        </header>

        {view === 'dashboard' && <Dashboard key="dashboard" onNavigate={navigate} />}
        {view === 'workouts' && <Workouts key="workouts" />}
        {view === 'progress' && <Progress key="progress" />}
        {view === 'nutrition' && <Nutrition key="nutrition" />}
        {view === 'goals' && <Goals key="goals" onNavigate={navigate} />}
        {view === 'settings' && <Settings key={`settings-${profile?.name}`} theme={theme} />}
      </main>

      <WorkoutDialog workout={workoutDraft} onClose={() => setWorkoutDraft(null)} />
    </AppProvider>
  );
}
