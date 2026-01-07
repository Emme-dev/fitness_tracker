export const WORKOUT_TYPES = {
  Running: { icon: '♜', tone: 'purple', kcalPerMin: 12.5, hasDistance: true },
  Strength: { icon: '♢', tone: 'orange', kcalPerMin: 5.4, hasDistance: false },
  Swimming: { icon: '≈', tone: 'blue', kcalPerMin: 10.6, hasDistance: true },
  Cardio: { icon: '♡', tone: 'green', kcalPerMin: 12, hasDistance: false },
  Cycling: { icon: '◉', tone: 'blue', kcalPerMin: 8.6, hasDistance: true },
  Yoga: { icon: '◎', tone: 'purple', kcalPerMin: 3.4, hasDistance: false },
  Walking: { icon: '⌁', tone: 'orange', kcalPerMin: 4.2, hasDistance: true },
};

export const typeInfo = (type) => WORKOUT_TYPES[type] ?? WORKOUT_TYPES.Cardio;

export const estimateCalories = (type, minutes) => Math.round(typeInfo(type).kcalPerMin * (Number(minutes) || 0));

export const fmtNumber = (n, digits = 0) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function fmtDuration(minutes) {
  const total = Math.round(minutes || 0);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}m`;
  return `${h}h ${m}m`;
}

export const fmtLitres = (ml) => `${Number((ml / 1000).toFixed(2))}L`;

export function isoDay(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const parseDay = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function shiftDay(iso, days) {
  const date = parseDay(iso);
  date.setDate(date.getDate() + days);
  return isoDay(date);
}

export function dayLabel(iso, { long = false } = {}) {
  const today = isoDay();
  if (iso === today) return 'Today';
  if (iso === shiftDay(today, -1)) return 'Yesterday';
  if (iso === shiftDay(today, 1)) return 'Tomorrow';
  return parseDay(iso).toLocaleDateString('en-US', long
    ? { weekday: 'long', month: 'long', day: 'numeric' }
    : { weekday: 'short', day: 'numeric', month: 'short' });
}

export function timeAgo(isoDateTime) {
  const seconds = (Date.now() - new Date(isoDateTime).getTime()) / 1000;
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  const days = Math.floor(seconds / 86400);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'FT';

export const pct = (value, target) => (target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0);

/** Workout subtitle like "Running · 5.2 km" or "Strength · Today". */
export function workoutSubtitle(w) {
  return `${w.type} · ${w.distance > 0 ? `${fmtNumber(w.distance, 1)} km` : dayLabel(w.day)}`;
}
