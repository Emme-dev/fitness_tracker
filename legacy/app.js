const navItems = document.querySelectorAll('.nav-item[data-view]');
const views = document.querySelectorAll('[data-view-panel]');
const pageTitle = document.getElementById('pageTitle');
const dialog = document.getElementById('workoutDialog');
const workoutForm = document.getElementById('workoutForm');
const workoutList = document.getElementById('workoutList');

const pageNames = {
  dashboard: 'Good morning, Jamie <span>👋</span>',
  workouts: 'Your workouts',
  progress: 'Fitness progress',
  nutrition: 'Nutrition overview',
  goals: 'Your goals'
};

const today = new Date();
document.getElementById('todayLabel').textContent = today.toLocaleDateString('en-US', {
  weekday: 'long', month: 'long', day: 'numeric'
});

navItems.forEach((item) => {
  item.addEventListener('click', () => {
    navItems.forEach((nav) => nav.classList.remove('active'));
    item.classList.add('active');
    const view = item.dataset.view;
    views.forEach((panel) => panel.classList.toggle('active', panel.dataset.viewPanel === view));
    pageTitle.innerHTML = pageNames[view];
  });
});

function openWorkoutDialog() {
  if (typeof dialog.showModal === 'function') dialog.showModal();
}

document.getElementById('logWorkoutButton').addEventListener('click', openWorkoutDialog);
document.getElementById('viewAllWorkouts').addEventListener('click', () => {
  document.querySelector('.nav-item[data-view="workouts"]').click();
});
document.getElementById('manageGoals').addEventListener('click', () => {
  document.querySelector('.nav-item[data-view="goals"]').click();
});

document.getElementById('notificationButton').addEventListener('click', (event) => {
  event.currentTarget.querySelector('i')?.remove();
  event.currentTarget.animate([
    { transform: 'rotate(0)' }, { transform: 'rotate(-8deg)' }, { transform: 'rotate(8deg)' }, { transform: 'rotate(0)' }
  ], { duration: 280 });
});

workoutForm.addEventListener('submit', (event) => {
  const submitter = event.submitter;
  if (submitter?.value === 'cancel') return;

  event.preventDefault();
  const data = new FormData(workoutForm);
  const name = data.get('name').trim();
  const type = data.get('type');
  const duration = data.get('duration');
  const calories = data.get('calories');
  if (!name) return;

  const row = document.createElement('div');
  row.className = 'workout-row';
  row.innerHTML = `
    <div class="workout-type purple-icon">${type === 'Swimming' ? '≈' : type === 'Running' ? '♜' : '♢'}</div>
    <div class="workout-info"><strong></strong><span></span></div>
    <div class="workout-meta"><strong></strong><span></span></div>
    <button class="more-button">•••</button>`;
  row.querySelector('.workout-info strong').textContent = name;
  row.querySelector('.workout-info span').textContent = `${type} · Today`;
  row.querySelector('.workout-meta strong').textContent = `${duration} min`;
  row.querySelector('.workout-meta span').textContent = `${calories} kcal`;
  workoutList.prepend(row);

  document.getElementById('minutesValue').textContent = String(Number(document.getElementById('minutesValue').textContent) + Number(duration));
  document.getElementById('caloriesValue').textContent = String(Number(document.getElementById('caloriesValue').textContent) + Number(calories));

  workoutForm.reset();
  dialog.close();
});

document.getElementById('activityRange').addEventListener('change', (event) => {
  const bars = document.querySelectorAll('.bar');
  const offset = event.target.value === 'Last week' ? -12 : event.target.value === 'This month' ? 18 : 0;
  bars.forEach((bar, index) => {
    const height = parseInt(bar.style.height, 10);
    bar.style.height = `${Math.max(18, Math.min(88, height + offset + (index % 3 - 1) * 3))}%`;
  });
});
