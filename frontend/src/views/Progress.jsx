import { useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { useResource } from '../lib/hooks.js';
import { dayLabel, fmtDuration, fmtNumber, isoDay, shiftDay, typeInfo } from '../lib/format.js';
import { BarChart, LineChart, StatCard } from '../components/Charts.jsx';
import { TypeIcon } from '../components/WorkoutRow.jsx';
import { ApiBanner } from '../components/Layout.jsx';

const pctChange = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null);

export default function Progress() {
  const { version, refresh, toast, reportError } = useApp();
  const progress = useResource(() => api.progress(), [version]);
  const weights = useResource(() => api.weights(), [version]);
  const [metric, setMetric] = useState('minutes');
  const [weightRange, setWeightRange] = useState(30);
  const [newWeight, setNewWeight] = useState('');

  const p = progress.data;
  const allWeights = weights.data ?? [];
  const latest = allWeights[allWeights.length - 1];
  const first30 = allWeights.find((w) => w.day >= shiftIso(-30)) ?? allWeights[0];
  const shownWeights = weightRange ? allWeights.filter((w) => w.day >= shiftIso(-weightRange)) : allWeights;
  const weightDelta = latest && first30 ? +(latest.kg - first30.kg).toFixed(1) : 0;

  const saveWeight = async (e) => {
    e.preventDefault();
    const kg = Number(newWeight);
    if (!kg) return;
    try {
      await api.logWeight({ kg });
      toast(`Weight logged: ${kg.toFixed(1)} kg`);
      setNewWeight('');
      refresh();
    } catch (err) { reportError(err); }
  };

  const maxTypeMinutes = Math.max(1, ...(p?.by_type ?? []).map((t) => t.minutes));
  const records = p ? [
    { key: 'longest', title: 'Longest session', w: p.records.longest, value: (w) => `${w.duration} min` },
    { key: 'calories', title: 'Most calories', w: p.records.calories, value: (w) => `${fmtNumber(w.calories)} kcal` },
    { key: 'distance', title: 'Longest distance', w: p.records.distance, value: (w) => `${fmtNumber(w.distance, 1)} km` },
  ].filter((r) => r.w) : [];

  return (
    <section className="view">
      <ApiBanner error={progress.error} onRetry={refresh} />
      <div className="stats-grid">
        <StatCard icon="🔥" tone="orange" label="Current streak" value={p?.streak} unit={p?.streak === 1 ? 'day' : 'days'} status={p?.streak >= 7 ? 'On fire' : 'Keep going'} />
        <StatCard icon="◷" tone="purple" label="Workouts · 30 days" value={p?.last_30_days.count} unit="sessions" trend={p && pctChange(p.last_30_days.count, p.previous_30_days.count)} />
        <StatCard icon="⌁" tone="blue" label="Active time · 30 days" value={(p?.last_30_days.minutes ?? 0) / 60} digits={1} unit="hours" trend={p && pctChange(p.last_30_days.minutes, p.previous_30_days.minutes)} />
        <StatCard icon="⚖" tone="green" label="Current weight" value={latest?.kg} digits={1} unit="kg" status={latest ? `${weightDelta > 0 ? '+' : ''}${weightDelta} kg / 30d` : '—'} />
      </div>

      <div className="page-grid">
        <div className="stack">
          <article className="panel">
            <div className="panel-header">
              <div><p className="panel-kicker">Last 8 weeks</p><h2>Weekly training</h2></div>
              <div className="segmented" role="tablist" aria-label="Metric">
                {[['minutes', 'Time'], ['calories', 'Calories']].map(([key, label]) => (
                  <button key={key} type="button" role="tab" aria-selected={metric === key} className={metric === key ? 'active' : ''} onClick={() => setMetric(key)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="chart-summary">
              <strong>{metric === 'minutes' ? fmtDuration(avg(p?.weekly, 'minutes')) : `${fmtNumber(avg(p?.weekly, 'calories'))} kcal`}</strong>
              <span>weekly average</span>
            </div>
            <BarChart
              key={metric}
              buckets={p?.weekly ?? []}
              unit={metric}
              series={[{ key: metric, label: metric === 'minutes' ? 'Time' : 'Calories', className: metric === 'minutes' ? 'purple-bar' : 'orange-bar' }]}
              formatValue={metric === 'minutes' ? fmtDuration : (v) => `${fmtNumber(v)} kcal`}
            />
          </article>

          <article className="panel">
            <div className="panel-header">
              <div><p className="panel-kicker">Body</p><h2>Weight trend</h2></div>
              <div className="segmented" role="tablist" aria-label="Weight range">
                {[[14, '2W'], [30, '1M'], [0, 'All']].map(([days, label]) => (
                  <button key={label} type="button" role="tab" aria-selected={weightRange === days} className={weightRange === days ? 'active' : ''} onClick={() => setWeightRange(days)}>{label}</button>
                ))}
              </div>
            </div>
            <LineChart key={`${weightRange}-${shownWeights.length}`} points={shownWeights} format={(pt) => `${pt.kg.toFixed(1)} kg · ${dayLabel(pt.day)}`} />
            <form className="inline-form" onSubmit={saveWeight}>
              <input className="input" type="number" step="0.1" min="20" max="400" placeholder={latest ? latest.kg.toFixed(1) : 'kg'} value={newWeight} onChange={(e) => setNewWeight(e.target.value)} aria-label="Today's weight in kg" />
              <button className="primary-button small" disabled={!newWeight}>Log today's weight</button>
            </form>
          </article>
        </div>

        <div className="stack">
          <article className="panel">
            <div className="panel-header"><div><p className="panel-kicker">All time</p><h2>Personal records</h2></div></div>
            <div className="workout-list">
              {records.map((r) => (
                <div key={r.key} className="workout-row" style={{ gridTemplateColumns: '38px 1fr auto' }}>
                  <TypeIcon type={r.w.type} />
                  <div className="workout-info"><strong>{r.title}</strong><span>{r.w.name} · {dayLabel(r.w.day)}</span></div>
                  <span className="record-badge">{r.value(r.w)}</span>
                </div>
              ))}
              {p && records.length === 0 && <div className="empty">Records appear once you log workouts.</div>}
            </div>
          </article>

          <article className="panel">
            <div className="panel-header"><div><p className="panel-kicker">Last 30 days</p><h2>Training mix</h2></div></div>
            {(p?.by_type ?? []).map((t) => (
              <div key={t.type} className="mix-row">
                <TypeIcon type={t.type} />
                <div className="mix-copy">
                  <div><strong>{t.type}</strong><span>{t.count} sessions · {fmtDuration(t.minutes)}</span></div>
                  <div className={`track ${typeInfo(t.type).tone}`}><i style={{ width: `${(t.minutes / maxTypeMinutes) * 100}%` }} /></div>
                </div>
              </div>
            ))}
          </article>
        </div>
      </div>
    </section>
  );
}

function avg(list, key) {
  if (!list?.length) return 0;
  const done = list.filter((w) => !w.current);
  return done.reduce((s, w) => s + w[key], 0) / (done.length || 1);
}

const shiftIso = (days) => shiftDay(isoDay(), days);
