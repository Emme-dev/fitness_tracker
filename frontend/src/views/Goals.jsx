import { useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { useResource } from '../lib/hooks.js';
import { fmtLitres, fmtNumber, pct } from '../lib/format.js';
import { GoalRing } from '../components/Charts.jsx';
import { ApiBanner } from '../components/Layout.jsx';

const GOAL_META = {
  steps: { color: 'purple', kicker: 'Daily', format: fmtNumber, step: 500, quick: [{ label: '+500', body: { steps: 500 } }, { label: '+1,000', body: { steps: 1000 } }, { label: '−500', body: { steps: -500 } }] },
  water: { color: 'blue', kicker: 'Daily', format: fmtLitres, step: 250, quick: [{ label: '+250 ml', body: { water_ml: 250 } }, { label: '+500 ml', body: { water_ml: 500 } }, { label: '−250 ml', body: { water_ml: -250 } }] },
  calories: { color: 'green', kicker: 'Daily', format: fmtNumber, step: 50, action: 'workout' },
  active_minutes: { color: 'orange', kicker: 'Daily', format: (v) => `${fmtNumber(v)}m`, step: 5, action: 'workout' },
  intake: { color: 'green', kicker: 'Daily', format: fmtNumber, step: 50, action: 'nutrition', limit: true },
  weekly_workouts: { color: 'purple', kicker: 'This week', format: fmtNumber, step: 1, action: 'workout', week: true },
};

export default function Goals({ onNavigate }) {
  const { version, refresh, toast, reportError, openWorkout } = useApp();
  const { data, error } = useResource(() => api.goals(), [version]);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');

  const goals = data ?? [];
  const trackable = goals.filter((g) => !GOAL_META[g.key].limit);
  const completed = trackable.filter((g) => g.current >= g.target).length;

  const quickLog = async (body) => {
    try { await api.logToday(body); refresh(); } catch (err) { reportError(err); }
  };

  const saveTarget = async (goal) => {
    const value = Number(draft);
    if (!(value > 0)) return;
    try {
      await api.updateGoals({ [goal.key]: goal.key === 'water' ? value * 1000 : value });
      toast(`${goal.label} goal updated`);
      setEditing(null);
      refresh();
    } catch (err) { reportError(err); }
  };

  const startEdit = (goal) => {
    setEditing(goal.key);
    setDraft(String(goal.key === 'water' ? goal.target / 1000 : goal.target));
  };

  return (
    <section className="view">
      <ApiBanner error={error} onRetry={refresh} />
      <article className="panel">
        <div className="panel-header">
          <div>
            <p className="panel-kicker">Today</p>
            <h2>{completed} of {trackable.length} goals complete {trackable.length > 0 && completed === trackable.length ? '🏆' : ''}</h2>
          </div>
          <div className="track" style={{ width: 220, alignSelf: 'center' }}>
            <i style={{ width: `${trackable.length ? (completed / trackable.length) * 100 : 0}%` }} />
          </div>
        </div>
      </article>

      <div className="goal-cards">
        {goals.map((goal) => {
          const meta = GOAL_META[goal.key];
          const percent = pct(goal.current, goal.target);
          const done = goal.current >= goal.target;
          const over = meta.limit && goal.current > goal.target;
          return (
            <article key={goal.key} className="panel goal-card lift">
              <div className="panel-header">
                <div><p className="panel-kicker">{meta.kicker}</p><h2>{goal.label}</h2></div>
                <span className={`badge${done && !meta.limit ? ' done' : ''}`}>
                  {meta.limit ? (over ? 'Over limit' : `${fmtNumber(goal.target - goal.current)} left`) : done ? 'Complete ✓' : `${percent}%`}
                </span>
              </div>

              <GoalRing percent={percent} color={over ? 'orange' : meta.color} size="medium">
                <strong>{meta.format(goal.current)}</strong>
                <span>of {meta.format(goal.target)}</span>
              </GoalRing>

              {meta.week && (
                <div className="week-dots" aria-label={`${goal.current} of ${goal.target} workouts`}>
                  {Array.from({ length: Math.max(goal.target, goal.current) }, (_, i) => <i key={i} className={i < goal.current ? 'on' : ''}>{i + 1}</i>)}
                </div>
              )}

              {editing === goal.key ? (
                <form className="target-edit" onSubmit={(e) => { e.preventDefault(); saveTarget(goal); }}>
                  <input
                    className="input" type="number" autoFocus min="0" step={goal.key === 'water' ? 0.1 : meta.step}
                    value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={`New ${goal.label} target`}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                  />
                  <span className="muted" style={{ fontSize: 11 }}>{goal.key === 'water' ? 'L' : goal.unit}</span>
                  <button className="primary-button small">Save</button>
                </form>
              ) : (
                <div className="stepper">
                  {meta.quick?.map((q) => (
                    <button key={q.label} type="button" className="chip" onClick={() => quickLog(q.body)}>{q.label}</button>
                  ))}
                  {meta.action === 'workout' && <button type="button" className="chip" onClick={() => openWorkout({})}>＋ Log workout</button>}
                  {meta.action === 'nutrition' && <button type="button" className="chip" onClick={() => onNavigate('nutrition')}>Open diary →</button>}
                  <button type="button" className="chip" onClick={() => startEdit(goal)}>✎ Target</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
