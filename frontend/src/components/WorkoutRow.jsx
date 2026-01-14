import { useCallback, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';
import { useDismiss } from '../lib/hooks.js';
import { fmtNumber, typeInfo, workoutSubtitle } from '../lib/format.js';

export function TypeIcon({ type }) {
  const info = typeInfo(type);
  return <div className={`workout-type ${info.tone}-icon`} aria-hidden="true">{info.icon}</div>;
}

/** Row menu with edit / duplicate / delete (with undo). */
export function useWorkoutActions() {
  const { refresh, toast, reportError, openWorkout } = useApp();

  const remove = useCallback(async (w) => {
    try {
      await api.deleteWorkout(w.id);
      refresh();
      toast(`Deleted “${w.name}”`, {
        duration: 6000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const { name, type, duration, calories, distance, day } = w;
              await api.createWorkout({ name, type, duration, calories, distance, day });
              refresh();
            } catch (err) { reportError(err); }
          },
        },
      });
    } catch (err) { reportError(err); }
  }, [refresh, toast, reportError]);

  const duplicate = useCallback((w) => {
    const { name, type, duration, calories, distance } = w;
    openWorkout({ name, type, duration, calories, distance });
  }, [openWorkout]);

  return { remove, duplicate, edit: openWorkout };
}

export function RowMenu({ items, label = 'More options' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="more-button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>•••</button>
      {open && (
        <div className="popover" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`menu-item${item.danger ? ' danger' : ''}`}
              onClick={() => { close(); item.onClick(); }}
            >
              <span aria-hidden="true">{item.icon}</span>{item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function WorkoutRow({ workout, subtitle, badge }) {
  const { remove, duplicate, edit } = useWorkoutActions();
  return (
    <div className="workout-row entering">
      <TypeIcon type={workout.type} />
      <div className="workout-info">
        <strong>{workout.name}{badge && <> {badge}</>}</strong>
        <span>{subtitle ?? workoutSubtitle(workout)}</span>
      </div>
      <div className="workout-meta">
        <strong>{workout.duration} min</strong>
        <span>{fmtNumber(workout.calories)} kcal</span>
      </div>
      <RowMenu
        items={[
          { label: 'Edit', icon: '✎', onClick: () => edit(workout) },
          { label: 'Log again', icon: '↻', onClick: () => duplicate(workout) },
          { label: 'Delete', icon: '×', danger: true, onClick: () => remove(workout) },
        ]}
      />
    </div>
  );
}
