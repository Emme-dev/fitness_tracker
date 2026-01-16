import { useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { useResource } from '../lib/hooks.js';
import { fmtDuration, fmtLitres, fmtNumber, pct } from '../lib/format.js';
import { BarChart, GoalRing, StatCard } from '../components/Charts.jsx';
import WorkoutRow from '../components/WorkoutRow.jsx';
import { ApiBanner } from '../components/Layout.jsx';
import Modal from '../components/Modal.jsx';

const RANGE_LABELS = { this_week: 'vs last week', last_week: 'vs week before', this_month: 'vs last month' };
const NEXT_STATUS = { planned: 'upcoming', upcoming: 'done', done: 'planned' };
const STATUS_LABEL = { planned: 'Planned', upcoming: 'Next', done: 'Done' };

export default function Dashboard({ onNavigate }) {
  const { version, refresh, toast, reportError, openWorkout } = useApp();
  const [range, setRange] = useState('this_week');
  const [planning, setPlanning] = useState(false);
  const dash = useResource(() => api.dashboard(), [version]);
  const activity = useResource(() => api.activity(range), [range, version]);

  const quickLog = async (body, message) => {
    try {
      await api.logToday(body);
      toast(message);
      refresh();
    } catch (err) { reportError(err); }
  };

  const cycleStatus = async (item) => {
    try {
      await api.updateSchedule(item.id, NEXT_STATUS[item.status]);
      refresh();
    } catch (err) { reportError(err); }
  };

  const d = dash.data;
  const stats = d?.stats;
  const goals = d?.goals;

  return (
    <section className="dashboard-view view">
      <ApiBanner error={dash.error} onRetry={refresh} />

      <div className="stats-grid">
        <StatCard icon="⌁" tone="orange" label="Calories burned" value={stats?.calories.value} unit="kcal" trend={stats?.calories.trend} />
        <StatCard icon="◷" tone="blue" label="Active minutes" value={stats?.minutes.value} unit="min" trend={stats?.minutes.trend} />
        <StatCard icon="◉" tone="purple" label="Distance" value={stats?.distance.value} digits={1} unit="km" trend={stats?.distance.trend} />
        <StatCard icon={<span className="heart">♡</span>} tone="green" label="Heart rate" value={stats?.heart_rate.value} unit="bpm" status={stats?.heart_rate.status ?? '—'} />
      </div>

      <div className="content-grid">
        <article className="panel activity-panel">
          <div className="panel-header">
            <div><p className="panel-kicker">Overview</p><h2>Activity</h2></div>
            <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Activity range">
              <option value="this_week">This week</option>
              <option value="last_week">Last week</option>
              <option value="this_month">This month</option>
            </select>
          </div>
          <div className="chart-summary">
            <strong>{fmtDuration(activity.data?.total_minutes ?? 0)}</strong>
            {activity.data?.change != null && (
              <span>
                <b className={activity.data.change < 0 ? 'negative' : ''}>{activity.data.change > 0 ? '+' : ''}{activity.data.change}%</b> {RANGE_LABELS[range]}
              </span>
            )}
          </div>
          <BarChart
            key={range}
            buckets={activity.data?.buckets ?? []}
            series={[
              { key: 'workout', label: 'Workout', className: 'purple-bar', color: 'var(--purple)' },
              { key: 'walking', label: 'Walking', className: 'orange-bar', color: 'var(--orange)' },
            ]}
            formatValue={fmtDuration}
          />
          <div className="chart-legend"><span><i className="legend-purple" />Workout</span><span><i className="legend-orange" />Walking</span></div>
        </article>

        <article className="panel goals-panel">
          <div className="panel-header">
            <div><p className="panel-kicker">Daily</p><h2>Goals</h2></div>
            <button type="button" className="text-button" onClick={() => onNavigate('goals')}>Manage</button>
          </div>
          {goals && (
            <div className="goal-list">
              <GoalItem
                percent={pct(goals.steps.value, goals.steps.target)}
                value={fmtNumber(goals.steps.value)} target={`of ${fmtNumber(goals.steps.target)}`} label="Steps"
                actionLabel="Add 1,000 steps" onAction={() => quickLog({ steps: 1000 }, '+1,000 steps added')}
              />
              <GoalItem
                color="blue"
                percent={pct(goals.water.value, goals.water.target)}
                value={fmtLitres(goals.water.value)} target={`of ${fmtLitres(goals.water.target)}`} label="Water"
                actionLabel="Add a glass of water (250 ml)" onAction={() => quickLog({ water_ml: 250 }, '+250 ml water 💧')}
              />
              <GoalItem
                color="green"
                percent={pct(goals.calories.value, goals.calories.target)}
                value={fmtNumber(goals.calories.value)} target={`of ${fmtNumber(goals.calories.target)}`} label="Calories"
                actionLabel="Log a workout" onAction={() => openWorkout({})}
              />
            </div>
          )}
        </article>

        <article className="panel recent-panel">
          <div className="panel-header">
            <div><p className="panel-kicker">Your training</p><h2>Recent workouts</h2></div>
            <button type="button" className="text-button" onClick={() => onNavigate('workouts')}>View all</button>
          </div>
          <div className="workout-list">
            {d?.recent.map((w) => <WorkoutRow key={w.id} workout={w} />)}
            {d && d.recent.length === 0 && (
              <div className="empty"><strong>No workouts yet</strong>Log your first session to get started.</div>
            )}
          </div>
        </article>

        <article className="panel schedule-panel">
          <div className="panel-header">
            <div>
              <p className="panel-kicker">{new Date().toLocaleDateString('en-US', { month: 'long' })}</p>
              <h2>Today’s schedule</h2>
            </div>
            <button type="button" className="icon-button small" onClick={() => setPlanning(true)} aria-label="Plan a session" title="Plan a session">▦</button>
          </div>
          <div className="schedule-list">
            {d?.schedule.map((item) => (
              <div key={item.id} className={`schedule-item${item.status === 'done' ? ' is-done' : ''}`}>
                <time>{item.time}</time>
                <div><strong>{item.title}</strong><span>{item.detail}</span></div>
                <button
                  type="button"
                  className={`status ${item.status}`}
                  onClick={() => cycleStatus(item)}
                  title="Click to change status"
                >
                  {STATUS_LABEL[item.status]}
                </button>
              </div>
            ))}
            {d && d.schedule.length === 0 && (
              <div className="empty"><strong>Nothing planned</strong>
                <button type="button" className="secondary-button small" onClick={() => setPlanning(true)}>Plan a session</button>
              </div>
            )}
          </div>
        </article>
      </div>

      <PlanDialog open={planning} onClose={() => setPlanning(false)} />
    </section>
  );
}

function GoalItem({ color, percent, value, target, label, actionLabel, onAction }) {
  return (
    <div className="goal-item">
      <GoalRing percent={percent} color={color}><strong>{value}</strong><span>{target}</span></GoalRing>
      <div className="goal-copy"><strong>{label}</strong><span>{percent >= 100 ? 'Goal reached 🎉' : `${percent}% completed`}</span></div>
      <button type="button" className="goal-add" onClick={onAction} aria-label={actionLabel} title={actionLabel}>+</button>
    </div>
  );
}

function PlanDialog({ open, onClose }) {
  const { refresh, toast, reportError } = useApp();
  const [form, setForm] = useState({ time: '18:00', title: '', duration: 30, category: 'Strength' });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.createSchedule({ time: form.time, title: form.title.trim(), detail: `${form.duration} min · ${form.category}` });
      toast(`${form.title.trim()} added to today`);
      refresh();
      setForm((f) => ({ ...f, title: '' }));
      onClose();
    } catch (err) { reportError(err); }
  };

  return (
    <Modal open={open} onClose={onClose} kicker="Today" title="Plan a session">
      <form onSubmit={submit}>
        <label className="field">Title<input autoFocus required maxLength={60} value={form.title} onChange={set('title')} placeholder="e.g. Leg day" /></label>
        <div className="form-grid three">
          <label className="field">Time<input type="time" required value={form.time} onChange={set('time')} /></label>
          <label className="field">Duration (min)<input type="number" min="5" max="300" required value={form.duration} onChange={set('duration')} /></label>
          <label className="field">Category
            <select value={form.category} onChange={set('category')}>
              {['Strength', 'Cardio', 'Recovery', 'Mobility', 'Medium intensity', 'Low intensity'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
          <button className="primary-button">Add to schedule</button>
        </div>
      </form>
    </Modal>
  );
}
