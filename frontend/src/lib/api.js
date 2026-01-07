// Thin client for the FastAPI backend. All paths are proxied to /api in dev.
async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the FitTrack API', 0);
  }
  if (!res.ok) {
    let message = res.statusText || 'Request failed';
    try {
      const data = await res.json();
      if (typeof data.detail === 'string') message = data.detail;
      else if (Array.isArray(data.detail)) message = data.detail.map((d) => d.msg).join(', ');
    } catch { /* keep status text */ }
    throw new ApiError(message, res.status);
  }
  if (res.status === 204) return null;
  // A proxy with no backend behind it answers with an HTML error page.
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError('Cannot reach the FitTrack API', 0);
  }
  return res.json();
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
  get offline() {
    return this.status === 0 || this.status >= 500;
  }
}

const qs = (params) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const api = {
  dashboard: () => request('/dashboard'),
  activity: (range) => request(`/activity${qs({ range })}`),

  workouts: (params = {}) => request(`/workouts${qs(params)}`),
  createWorkout: (body) => request('/workouts', { method: 'POST', body }),
  updateWorkout: (id, body) => request(`/workouts/${id}`, { method: 'PUT', body }),
  deleteWorkout: (id) => request(`/workouts/${id}`, { method: 'DELETE' }),

  progress: () => request('/progress'),
  weights: () => request('/weights'),
  logWeight: (body) => request('/weights', { method: 'POST', body }),

  meals: (day) => request(`/meals${qs({ day })}`),
  createMeal: (body) => request('/meals', { method: 'POST', body }),
  deleteMeal: (id) => request(`/meals/${id}`, { method: 'DELETE' }),

  goals: () => request('/goals'),
  updateGoals: (targets) => request('/goals', { method: 'PUT', body: { targets } }),
  logToday: (body) => request('/today', { method: 'POST', body }),

  createSchedule: (body) => request('/schedule', { method: 'POST', body }),
  updateSchedule: (id, status) => request(`/schedule/${id}`, { method: 'PATCH', body: { status } }),
  deleteSchedule: (id) => request(`/schedule/${id}`, { method: 'DELETE' }),

  notifications: () => request('/notifications'),
  readNotifications: () => request('/notifications/read', { method: 'POST' }),

  profile: () => request('/profile'),
  updateProfile: (name) => request('/profile', { method: 'PUT', body: { name } }),
  reset: () => request('/reset', { method: 'POST' }),
};
