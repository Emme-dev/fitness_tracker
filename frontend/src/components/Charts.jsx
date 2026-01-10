import { useEffect, useMemo, useRef, useState } from 'react';
import { useCountUp } from '../lib/hooks.js';
import { fmtNumber } from '../lib/format.js';

/** Stat card from the original design, with an animated value. */
export function StatCard({ icon, tone, label, value, unit, digits = 0, trend, status }) {
  const shown = useCountUp(value);
  let trendEl = <div className="stat-trend neutral">{status ?? '—'}</div>;
  if (trend != null) {
    const dir = trend > 0 ? 'up' : trend < 0 ? 'down' : 'neutral';
    trendEl = (
      <div className={`stat-trend ${dir}`} title="Compared with yesterday">
        {trend > 0 ? '↗' : trend < 0 ? '↘' : '→'} {Math.abs(trend)}%
      </div>
    );
  }
  return (
    <article className="stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div>
        <p>{label}</p>
        <div className="stat-value"><strong>{fmtNumber(shown, digits)}</strong><span> {unit}</span></div>
      </div>
      {trendEl}
    </article>
  );
}

/** Conic progress ring that animates from 0 on mount and between values. */
export function GoalRing({ percent, color = 'purple', size, children }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(percent));
    return () => cancelAnimationFrame(frame);
  }, [percent]);
  const cls = ['goal-ring', color !== 'purple' && `${color}-ring`, size, percent >= 100 && 'complete'].filter(Boolean).join(' ');
  return (
    <div className={cls} style={{ '--progress': shown }} role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div>{children}</div>
    </div>
  );
}

/** Pick an axis maximum and 4 tick labels (top → 0). */
export function niceScale(max, unit) {
  if (unit === 'minutes') {
    const hours = Math.max(3, Math.ceil(max / 60 / 3) * 3);
    return { top: hours * 60, ticks: [hours, (hours * 2) / 3, hours / 3, 0].map((h) => (h ? `${h}h` : '0')) };
  }
  const steps = [50, 100, 200, 250, 500, 1000, 1500, 2000, 2500, 5000, 10000];
  const step = steps.find((s) => s * 3 >= max) ?? Math.ceil(max / 3);
  const fmt = (n) => (n >= 1000 ? `${n / 1000}k` : String(n));
  return { top: step * 3, ticks: [step * 3, step * 2, step, 0].map(fmt) };
}

/**
 * Stacked bar chart in the original visual style.
 * buckets: [{ label, current, [key]: number }]
 * series:  [{ key, label, className, color }]
 */
export function BarChart({ buckets, series, unit = 'minutes', formatValue }) {
  const [hovered, setHovered] = useState(null);
  const [mounted, setMounted] = useState(false);
  const hasData = buckets.length > 0;
  // Render bars at 0 first, then grow them (two frames so the 0 height is painted).
  useEffect(() => {
    if (!hasData) return undefined;
    let inner;
    const outer = requestAnimationFrame(() => { inner = requestAnimationFrame(() => setMounted(true)); });
    return () => { cancelAnimationFrame(outer); cancelAnimationFrame(inner); };
  }, [hasData]);

  const totals = buckets.map((b) => series.reduce((sum, s) => sum + (b[s.key] || 0), 0));
  const { top, ticks } = useMemo(() => niceScale(Math.max(1, ...totals), unit), [totals.join(), unit]); // eslint-disable-line react-hooks/exhaustive-deps
  const height = (v) => (mounted ? Math.min(100, (v / top) * 100) : 0);

  return (
    <div className="bar-chart">
      <div className="y-axis">{ticks.map((t, i) => <span key={i}>{t}</span>)}</div>
      <div className="chart-area">
        <div className="grid-lines"><i /><i /><i /><i /></div>
        <div className={`bars${hovered != null ? ' hovering' : ''}`} onMouseLeave={() => setHovered(null)}>
          {buckets.map((b, i) => (
            <div
              key={b.label}
              className={`bar-group${hovered === i ? ' hovered' : ''}${b.current ? ' current' : ''}`}
              onMouseEnter={() => setHovered(i)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              tabIndex={0}
              aria-label={`${b.label}: ${series.map((s) => `${s.label} ${formatValue(b[s.key] || 0)}`).join(', ')}`}
            >
              {hovered === i && (
                <div className="chart-tooltip" style={{ bottom: `${20 + (Math.min(top, totals[i]) / top) * 125 + 8}px` }}>
                  <strong>{b.label} · {formatValue(totals[i])}</strong>
                  {series.length > 1 && series.map((s) => (
                    <span key={s.key}><i style={{ background: s.color }} />{s.label} {formatValue(b[s.key] || 0)}</span>
                  ))}
                </div>
              )}
              <div className="bar-stack">
                {series.map((s) => (
                  <i key={s.key} className={`bar ${s.className}${b[s.key] ? '' : ' empty'}`} style={{ height: `${height(b[s.key] || 0)}%` }} />
                ))}
              </div>
              <span>{b.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Line chart for weight with hover read-out. points: [{ day, kg }] */
export function LineChart({ points, format }) {
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);
  const W = 640, H = 200, L = 34, R = 12, T = 14, B = 24;

  if (points.length < 2) return <div className="empty">Log at least two weigh-ins to see a trend.</div>;

  const values = points.map((p) => p.kg);
  const min = Math.floor(Math.min(...values) - 0.5);
  const max = Math.ceil(Math.max(...values) + 0.5);
  const x = (i) => L + (i / (points.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ');
  const area = `${path} L${x(points.length - 1)},${H - B} L${x(0)},${H - B} Z`;
  const ticks = [max, (max + min) / 2, min];
  const labelEvery = Math.ceil(points.length / 6);

  const onMove = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - L) / (W - L - R)) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };

  return (
    <svg ref={svgRef} className="line-chart" viewBox={`0 0 ${W} ${H}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="Weight trend">
      <defs>
        <linearGradient id="weightFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--purple)" stopOpacity=".22" />
          <stop offset="100%" stopColor="var(--purple)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line className="gridline" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text className="axis" x={L - 8} y={y(t) + 3} textAnchor="end">{t.toFixed(t % 1 ? 1 : 0)}</text>
        </g>
      ))}
      {points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1) && (
        <text key={p.day} className="axis" x={x(i)} y={H - 6} textAnchor="middle">
          {new Date(`${p.day}T00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
        </text>
      ))}
      <path d={area} fill="url(#weightFill)" />
      <path className="line" d={path} />
      {hover != null && (
        <g>
          <line className="guide" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />
          <circle className="dot" cx={x(hover)} cy={y(points[hover].kg)} r="5" />
          <g transform={`translate(${Math.min(Math.max(x(hover), L + 46), W - R - 46)}, ${Math.max(y(points[hover].kg) - 34, 2)})`}>
            <rect x="-46" y="0" width="92" height="24" rx="7" fill="var(--toast-bg)" />
            <text x="0" y="16" textAnchor="middle" fill="var(--toast-ink)" fontSize="10" fontWeight="700">
              {format(points[hover])}
            </text>
          </g>
        </g>
      )}
      {hover == null && <circle className="dot" cx={x(points.length - 1)} cy={y(points[points.length - 1].kg)} r="4" />}
    </svg>
  );
}
