import { useState } from 'react';
import Modal from './Modal.jsx';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { WORKOUT_TYPES, estimateCalories, isoDay, typeInfo } from '../lib/format.js';

const DEFAULT_NAMES = {
  Running: 'Run', Strength: 'Strength training', Swimming: 'Swim', Cardio: 'Cardio session',
  Cycling: 'Bike ride', Yoga: 'Yoga flow', Walking: 'Walk',
};

/** Log a new workout, or edit one when `workout` has an id. */
export default function WorkoutDialog({ workout, onClose }) {
  const open = Boolean(workout);
  const editing = Boolean(workout?.id);
  return (
    <Modal open={open} onClose={onClose} kicker={editing ? 'Edit session' : 'New session'} title={editing ? 'Edit workout' : 'Log workout'}>
      {open && <WorkoutForm initial={workout} editing={editing} onDone={onClose} />}
    </Modal>
  );
}

function WorkoutForm({ initial, editing, onDone }) {
  const { refresh, toast } = useApp();
  const [form, setForm] = useState(() => ({
    name: initial.name ?? '',
    type: initial.type ?? 'Running',
    duration: initial.duration ?? 30,
    calories: initial.calories ?? estimateCalories(initial.type ?? 'Running', initial.duration ?? 30),
    distance: initial.distance || '',
    day: initial.day ?? isoDay(),
  }));
  const [autoCalories, setAutoCalories] = useState(!editing && initial.calories == null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const update = (key, value) => setForm((f) => {
    const next = { ...f, [key]: value };
    if (autoCalories && (key === 'type' || key === 'duration')) next.calories = estimateCalories(next.type, next.duration);
    return next;
  });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const body = {
      name: form.name.trim() || DEFAULT_NAMES[form.type],
      type: form.type,
      duration: Number(form.duration),
      calories: Number(form.calories),
      distance: typeInfo(form.type).hasDistance ? Number(form.distance) || 0 : 0,
      day: form.day,
    };
    try {
      if (editing) await api.updateWorkout(initial.id, body);
      else await api.createWorkout(body);
      toast(editing ? 'Workout updated' : `${body.name} logged · ${body.duration} min, ${body.calories} kcal`);
      refresh();
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const showDistance = typeInfo(form.type).hasDistance;

  return (
    <form onSubmit={submit}>
      <label className="field">Workout name
        <input autoFocus value={form.name} onChange={(e) => update('name', e.target.value)} placeholder={`e.g. Evening ${form.type.toLowerCase()}`} maxLength={60} />
      </label>
      <div className="field">Type
        <div className="type-picker" role="radiogroup" aria-label="Workout type">
          {Object.entries(WORKOUT_TYPES).map(([type, info]) => (
            <button
              type="button"
              key={type}
              role="radio"
              aria-checked={form.type === type}
              className={`chip${form.type === type ? ' active' : ''}`}
              onClick={() => update('type', type)}
            >
              <span aria-hidden="true">{info.icon}</span>{type}
            </button>
          ))}
        </div>
      </div>
      <div className={`form-grid${showDistance ? ' three' : ''}`}>
        <label className="field">Duration (min)
          <input type="number" min="1" max="600" required value={form.duration} onChange={(e) => update('duration', e.target.value)} />
        </label>
        <label className="field">Calories (kcal)
          <input
            type="number" min="0" max="5000" required value={form.calories}
            onChange={(e) => { setAutoCalories(false); update('calories', e.target.value); }}
          />
        </label>
        {showDistance && (
          <label className="field">Distance (km)
            <input type="number" min="0" max="500" step="0.1" value={form.distance} placeholder="0.0" onChange={(e) => update('distance', e.target.value)} />
          </label>
        )}
      </div>
      <label className="field">Date
        <input type="date" max={isoDay()} value={form.day} onChange={(e) => update('day', e.target.value)} required />
        {autoCalories && <small>Calories are estimated from type and duration — edit to override.</small>}
      </label>
      {error && <p className="form-error">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={onDone}>Cancel</button>
        <button className="primary-button" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save workout'}</button>
      </div>
    </form>
  );
}
