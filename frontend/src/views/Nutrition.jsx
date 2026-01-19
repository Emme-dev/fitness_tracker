import { useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { useResource } from '../lib/hooks.js';
import { dayLabel, fmtNumber, isoDay, pct, shiftDay } from '../lib/format.js';
import { GoalRing, StatCard } from '../components/Charts.jsx';
import { RowMenu } from '../components/WorkoutRow.jsx';
import { ApiBanner } from '../components/Layout.jsx';
import Modal from '../components/Modal.jsx';

const MEAL_TYPES = [
  { type: 'Breakfast', icon: '☀', tone: 'orange' },
  { type: 'Lunch', icon: '◐', tone: 'green' },
  { type: 'Dinner', icon: '☾', tone: 'purple' },
  { type: 'Snack', icon: '♧', tone: 'blue' },
];
const MACRO_TARGETS = { protein: 140, carbs: 250, fat: 70 };
const PRESETS = [
  { name: 'Banana', calories: 105, protein: 1, carbs: 27, fat: 0 },
  { name: 'Protein shake', calories: 160, protein: 30, carbs: 5, fat: 2 },
  { name: 'Avocado toast', calories: 290, protein: 8, carbs: 30, fat: 16 },
  { name: 'Grilled chicken salad', calories: 420, protein: 38, carbs: 18, fat: 20 },
  { name: 'Pasta bolognese', calories: 650, protein: 32, carbs: 78, fat: 22 },
  { name: 'Handful of almonds', calories: 165, protein: 6, carbs: 6, fat: 14 },
];

export default function Nutrition() {
  const { version, refresh, toast, reportError } = useApp();
  const [day, setDay] = useState(isoDay());
  const [adding, setAdding] = useState(null);
  const { data, error } = useResource(() => api.meals(day), [day, version]);

  const meals = data?.meals ?? [];
  const totals = meals.reduce(
    (t, m) => ({ calories: t.calories + m.calories, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  const target = data?.target ?? 2200;
  const remaining = target - totals.calories;
  const isToday = day === isoDay();

  const removeMeal = async (meal) => {
    try {
      await api.deleteMeal(meal.id);
      refresh();
      toast(`Removed ${meal.name}`, {
        duration: 6000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const { name, meal_type, calories, protein, carbs, fat } = meal;
              await api.createMeal({ name, meal_type, calories, protein, carbs, fat, day: meal.day });
              refresh();
            } catch (err) { reportError(err); }
          },
        },
      });
    } catch (err) { reportError(err); }
  };

  return (
    <section className="view">
      <ApiBanner error={error} onRetry={refresh} />
      <div className="stats-grid">
        <StatCard icon="♧" tone="orange" label="Calories eaten" value={totals.calories} unit="kcal" status={`${pct(totals.calories, target)}% of goal`} />
        <StatCard icon="◎" tone="purple" label={remaining >= 0 ? 'Remaining' : 'Over goal'} value={Math.abs(remaining)} unit="kcal" status={`Goal ${fmtNumber(target)}`} />
        <StatCard icon="⌁" tone="blue" label="Burned" value={data?.burned ?? 0} unit="kcal" status="From workouts" />
        <StatCard icon="◉" tone="green" label="Protein" value={totals.protein} unit="g" status={`${pct(totals.protein, MACRO_TARGETS.protein)}% of ${MACRO_TARGETS.protein}g`} />
      </div>

      <div className="page-grid">
        <article className="panel">
          <div className="panel-header">
            <div><p className="panel-kicker">Food diary</p><h2>{isToday ? 'Today’s meals' : dayLabel(day, { long: true })}</h2></div>
            <div className="day-nav">
              <button type="button" className="icon-button small" onClick={() => setDay((d) => shiftDay(d, -1))} aria-label="Previous day">‹</button>
              <strong>{dayLabel(day)}</strong>
              <button type="button" className="icon-button small" onClick={() => setDay((d) => shiftDay(d, 1))} disabled={isToday} aria-label="Next day">›</button>
            </div>
          </div>

          {MEAL_TYPES.map(({ type, icon, tone }) => {
            const items = meals.filter((m) => m.meal_type === type);
            const kcal = items.reduce((s, m) => s + m.calories, 0);
            return (
              <div key={type} className="meal-group">
                <div className="meal-group-head">
                  <h3>{type}<span>{kcal ? `${fmtNumber(kcal)} kcal` : ''}</span></h3>
                  <button type="button" className="text-button" onClick={() => setAdding(type)}>＋ Add</button>
                </div>
                <div className="workout-list" style={{ marginTop: 0 }}>
                  {items.map((m) => (
                    <div key={m.id} className="workout-row meal-row entering">
                      <div className={`workout-type ${tone}-icon`} aria-hidden="true">{icon}</div>
                      <div className="workout-info"><strong>{m.name}</strong><span>P {fmtNumber(m.protein)}g · C {fmtNumber(m.carbs)}g · F {fmtNumber(m.fat)}g</span></div>
                      <div className="workout-meta"><strong>{fmtNumber(m.calories)} kcal</strong><span>{new Date(m.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span></div>
                      <RowMenu items={[{ label: 'Delete', icon: '×', danger: true, onClick: () => removeMeal(m) }]} />
                    </div>
                  ))}
                  {items.length === 0 && <div className="muted" style={{ fontSize: 11, padding: '8px 0 4px', color: 'var(--faint)' }}>Nothing logged yet.</div>}
                </div>
              </div>
            );
          })}
        </article>

        <article className="panel">
          <div className="panel-header"><div><p className="panel-kicker">Daily</p><h2>Intake</h2></div></div>
          <div className="intake-hero">
            <GoalRing percent={pct(totals.calories, target)} color={remaining < 0 ? 'orange' : 'green'} size="large">
              <strong>{fmtNumber(totals.calories)}</strong><span>of {fmtNumber(target)} kcal</span>
            </GoalRing>
            <div className="macro-list">
              {[['protein', 'Protein', 'purple'], ['carbs', 'Carbs', 'orange'], ['fat', 'Fat', 'blue']].map(([key, label, tone]) => (
                <div key={key} className="macro">
                  <div><strong>{label}</strong><span>{fmtNumber(totals[key])} / {MACRO_TARGETS[key]} g</span></div>
                  <div className={`track ${tone}`}><i style={{ width: `${pct(totals[key], MACRO_TARGETS[key])}%` }} /></div>
                </div>
              ))}
            </div>
            <div className="net-row"><span>Net calories (eaten − burned)</span><strong>{fmtNumber(totals.calories - (data?.burned ?? 0))} kcal</strong></div>
          </div>
        </article>
      </div>

      <MealDialog mealType={adding} day={day} onClose={() => setAdding(null)} />
    </section>
  );
}

function MealDialog({ mealType, day, onClose }) {
  return (
    <Modal open={Boolean(mealType)} onClose={onClose} kicker={dayLabel(day)} title={`Add to ${mealType?.toLowerCase() ?? ''}`}>
      {mealType && <MealForm mealType={mealType} day={day} onDone={onClose} />}
    </Modal>
  );
}

function MealForm({ mealType, day, onDone }) {
  const { refresh, toast, reportError } = useApp();
  const [form, setForm] = useState({ name: '', meal_type: mealType, calories: '', protein: '', carbs: '', fat: '' });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.createMeal({
        name: form.name.trim(),
        meal_type: form.meal_type,
        calories: Number(form.calories) || 0,
        protein: Number(form.protein) || 0,
        carbs: Number(form.carbs) || 0,
        fat: Number(form.fat) || 0,
        day,
      });
      toast(`${form.name.trim()} added · ${form.calories || 0} kcal`);
      refresh();
      onDone();
    } catch (err) { reportError(err); }
  };

  return (
    <form onSubmit={submit}>
      <div className="field">Quick add</div>
      <div className="presets">
        {PRESETS.map((p) => (
          <button key={p.name} type="button" className="chip" onClick={() => setForm((f) => ({ ...f, ...p }))}>{p.name} <em>{p.calories}</em></button>
        ))}
      </div>
      <div className="form-grid">
        <label className="field">Food<input autoFocus required maxLength={60} value={form.name} onChange={set('name')} placeholder="e.g. Turkey sandwich" /></label>
        <label className="field">Meal
          <select value={form.meal_type} onChange={set('meal_type')}>{MEAL_TYPES.map((m) => <option key={m.type}>{m.type}</option>)}</select>
        </label>
      </div>
      <div className="form-grid">
        <label className="field">Calories (kcal)<input type="number" min="0" max="5000" required value={form.calories} onChange={set('calories')} /></label>
        <label className="field">Protein (g)<input type="number" min="0" max="500" value={form.protein} onChange={set('protein')} /></label>
      </div>
      <div className="form-grid">
        <label className="field">Carbs (g)<input type="number" min="0" max="1000" value={form.carbs} onChange={set('carbs')} /></label>
        <label className="field">Fat (g)<input type="number" min="0" max="500" value={form.fat} onChange={set('fat')} /></label>
      </div>
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={onDone}>Cancel</button>
        <button className="primary-button">Add food</button>
      </div>
    </form>
  );
}
