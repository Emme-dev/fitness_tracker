import { useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { useResource } from '../lib/hooks.js';
import { WORKOUT_TYPES, dayLabel, fmtDuration, fmtNumber, isoDay } from '../lib/format.js';
import { StatCard } from '../components/Charts.jsx';
import WorkoutRow from '../components/WorkoutRow.jsx';
import { ApiBanner } from '../components/Layout.jsx';

const SORTS = {
  newest: { label: 'Newest first', fn: (a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at) },
  duration: { label: 'Longest', fn: (a, b) => b.duration - a.duration },
  calories: { label: 'Most calories', fn: (a, b) => b.calories - a.calories },
  distance: { label: 'Longest distance', fn: (a, b) => b.distance - a.distance },
};
const PERIODS = { 7: 'Last 7 days', 30: 'Last 30 days', 0: 'All time' };
const PAGE = 20;

export default function Workouts() {
  const { version, refresh, openWorkout } = useApp();
  const { data, error } = useResource(() => api.workouts(), [version]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('All');
  const [sort, setSort] = useState('newest');
  const [period, setPeriod] = useState('30');
  const [limit, setLimit] = useState(PAGE);

  const inPeriod = useMemo(() => {
    const all = data ?? [];
    if (period === '0') return all;
    const since = new Date();
    since.setDate(since.getDate() - Number(period) + 1);
    const cutoff = isoDay(since);
    return all.filter((w) => w.day >= cutoff);
  }, [data, period]);

  const counts = useMemo(() => {
    const c = { All: inPeriod.length };
    inPeriod.forEach((w) => { c[w.type] = (c[w.type] ?? 0) + 1; });
    return c;
  }, [inPeriod]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inPeriod
      .filter((w) => type === 'All' || w.type === type)
      .filter((w) => !q || w.name.toLowerCase().includes(q) || w.type.toLowerCase().includes(q))
      .sort(SORTS[sort].fn);
  }, [inPeriod, query, type, sort]);

  const totals = filtered.reduce(
    (t, w) => ({ minutes: t.minutes + w.duration, calories: t.calories + w.calories, distance: t.distance + w.distance }),
    { minutes: 0, calories: 0, distance: 0 },
  );

  const visible = filtered.slice(0, limit);
  const groups = sort === 'newest'
    ? visible.reduce((acc, w) => {
      const last = acc[acc.length - 1];
      if (last && last.day === w.day) last.items.push(w);
      else acc.push({ day: w.day, items: [w] });
      return acc;
    }, [])
    : [{ day: null, items: visible }];

  return (
    <section className="view">
      <ApiBanner error={error} onRetry={refresh} />
      <div className="stats-grid">
        <StatCard icon="◷" tone="purple" label="Sessions" value={filtered.length} unit="workouts" status={PERIODS[period]} />
        <StatCard icon="◴" tone="blue" label="Total time" value={totals.minutes / 60} digits={1} unit="hours" status={fmtDuration(totals.minutes)} />
        <StatCard icon="⌁" tone="orange" label="Calories burned" value={totals.calories} unit="kcal" status={filtered.length ? `${fmtNumber(totals.calories / filtered.length)} avg` : '—'} />
        <StatCard icon="◉" tone="green" label="Distance" value={totals.distance} digits={1} unit="km" status="Covered" />
      </div>

      <article className="panel" style={{ marginTop: 14 }}>
        <div className="panel-header">
          <div><p className="panel-kicker">History</p><h2>All workouts</h2></div>
          <div className="segmented" role="tablist" aria-label="Period">
            {Object.entries(PERIODS).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={period === value} className={period === value ? 'active' : ''} onClick={() => { setPeriod(value); setLimit(PAGE); }}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="toolbar">
          <label className="search">
            <span aria-hidden="true">⌕</span>
            <input className="input" type="search" placeholder="Search workouts…" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} aria-label="Search workouts" />
          </label>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort workouts">
            {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
          </select>
        </div>

        <div className="chips" role="tablist" aria-label="Filter by type">
          {['All', ...Object.keys(WORKOUT_TYPES)].map((t) => (
            <button key={t} type="button" role="tab" aria-selected={type === t} className={`chip${type === t ? ' active' : ''}`} onClick={() => { setType(t); setLimit(PAGE); }}>
              {t !== 'All' && <span aria-hidden="true">{WORKOUT_TYPES[t].icon}</span>}{t}<em>{counts[t] ?? 0}</em>
            </button>
          ))}
        </div>

        <div className="workout-list">
          {groups.map((g) => (
            <div key={g.day ?? 'all'}>
              {g.day && (
                <div className="day-label">
                  <span>{dayLabel(g.day)}</span>
                  <span>{fmtDuration(g.items.reduce((s, w) => s + w.duration, 0))}</span>
                </div>
              )}
              {g.items.map((w) => <WorkoutRow key={w.id} workout={w} subtitle={g.day ? undefined : `${w.type} · ${dayLabel(w.day)}`} />)}
            </div>
          ))}
          {data && filtered.length === 0 && (
            <div className="empty">
              <strong>No workouts found</strong>
              Try a different search or filter.
              <div><button type="button" className="primary-button" onClick={() => openWorkout({})}><span>＋</span>Log workout</button></div>
            </div>
          )}
        </div>
        {filtered.length > limit && (
          <div className="list-footer">
            <button type="button" className="secondary-button small" onClick={() => setLimit((l) => l + PAGE)}>
              Show more ({filtered.length - limit} left)
            </button>
          </div>
        )}
      </article>
    </section>
  );
}
