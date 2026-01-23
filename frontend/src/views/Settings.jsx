import { useState } from 'react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/context.jsx';

export default function Settings({ theme }) {
  const { profile, setProfile, refresh, toast, reportError } = useApp();
  const [name, setName] = useState(profile?.name ?? '');

  const saveName = async (e) => {
    e.preventDefault();
    try {
      const updated = await api.updateProfile(name.trim());
      setProfile(updated);
      toast('Profile updated');
    } catch (err) { reportError(err); }
  };

  const reset = async () => {
    if (!window.confirm('Reset all data to the demo data? Your logged workouts, meals and goals will be replaced.')) return;
    try {
      await api.reset();
      setProfile(await api.profile());
      refresh();
      toast('Demo data restored');
    } catch (err) { reportError(err); }
  };

  return (
    <section className="view">
      <div className="page-grid even" style={{ marginTop: 0 }}>
        <article className="panel">
          <div className="panel-header"><div><p className="panel-kicker">Account</p><h2>Profile & appearance</h2></div></div>
          <form className="settings-row" onSubmit={saveName}>
            <div><strong>Display name</strong><span>Used in your greeting.</span></div>
            <div className="inline-form" style={{ marginTop: 0 }}>
              <input className="input" style={{ width: 160 }} value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} aria-label="Display name" />
              <button className="primary-button small" disabled={!name.trim() || name.trim() === profile?.name}>Save</button>
            </div>
          </form>
          <div className="settings-row">
            <div><strong>Theme</strong><span>Choose light, dark, or follow your system.</span></div>
            <div className="segmented" role="radiogroup" aria-label="Theme">
              {[['light', '☀ Light'], ['dark', '☾ Dark'], ['system', '◐ System']].map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={theme.preference === value} className={theme.preference === value ? 'active' : ''} onClick={() => theme.setPreference(value)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="settings-row">
            <div><strong>Demo data</strong><span>Restore the sample history, goals and meals.</span></div>
            <button type="button" className="secondary-button small danger-button" onClick={reset}>Reset data</button>
          </div>
        </article>

        <article className="panel">
          <div className="panel-header"><div><p className="panel-kicker">Productivity</p><h2>Keyboard shortcuts</h2></div></div>
          <div className="shortcut-list">
            <div><span>Log a workout</span><span className="kbd">N</span></div>
            <div><span>Toggle dark theme</span><span className="kbd">T</span></div>
            <div><span>Go to Dashboard … Goals</span><span><span className="kbd">1</span> – <span className="kbd">5</span></span></div>
            <div><span>Settings</span><span className="kbd">,</span></div>
            <div><span>Close dialog or menu</span><span className="kbd">Esc</span></div>
          </div>
        </article>
      </div>
    </section>
  );
}
