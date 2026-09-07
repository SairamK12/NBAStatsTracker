import React from 'react';

// SVG half-court — baseline at top, mid-court going down.
// Scale: 8 px/ft  |  50 ft wide → 400 px
// PAD_TOP is minimal breathing room above the baseline.

const W = 400;
const PAD_TOP = 20;

const BY_RAW   = 42;  // basket: 5.25 ft × 8 = 42 px from baseline
const PAINT_H  = 152; // 19 ft key depth
const FT_R     = 48;  // free-throw circle radius (6 ft)
const RA_R     = 32;  // restricted area radius (4 ft)
const TP_R     = 190; // three-point radius (23.75 ft)
const CORNER_X = 24;  // 3 ft from sideline

const BY       = BY_RAW + PAD_TOP;                      // basket y = 62
const PAINT_Y  = PAD_TOP;                               // top of key = 20
const PAINT_Y2 = PAD_TOP + PAINT_H;                     // free-throw line y = 172
const TP_BOT   = BY + TP_R;                             // arc bottom y = 252
const CORNER_Y = Math.round(BY + Math.sqrt(TP_R ** 2 - (200 - CORNER_X) ** 2)); // ≈ 134

const H = TP_BOT + 110; // 362 — visible three-point zone below arc

const INSIDE_THREE =
  `M ${CORNER_X},${PAD_TOP} L ${CORNER_X},${CORNER_Y}` +
  ` A ${TP_R},${TP_R} 0 1 1 ${W - CORNER_X},${CORNER_Y}` +
  ` L ${W - CORNER_X},${PAD_TOP} Z`;

function zoneColor(pct, alpha = 0.72) {
  if (pct == null) return `rgba(100,116,139,${alpha})`;
  if (pct >= 0.60) return `rgba(34,197,94,${alpha})`;
  if (pct >= 0.48) return `rgba(132,204,22,${alpha})`;
  if (pct >= 0.40) return `rgba(234,179,8,${alpha})`;
  if (pct >= 0.30) return `rgba(249,115,22,${alpha})`;
  return `rgba(239,68,68,${alpha})`;
}

function fmtPct(pct) {
  return pct != null ? `${(pct * 100).toFixed(1)}%` : '—';
}

function ZoneStatCard({ label, zone, color }) {
  return (
    <div style={{
      flex: 1,
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
      padding: '14px 10px',
      background: 'var(--hi-panel)',
      border: `1px solid color-mix(in srgb, ${color} 45%, transparent)`,
      borderRadius: 12,
    }}>
      <div style={{
        width: 10, height: 10, borderRadius: '50%',
        background: color, flexShrink: 0,
        boxShadow: `0 0 8px ${color}`,
      }} />
      <p style={{
        margin: 0, fontSize: 10, fontWeight: 800,
        letterSpacing: '0.1em', textTransform: 'uppercase',
        color: 'var(--hi-ink-400)',
      }}>
        {label}
      </p>
      <p style={{
        margin: 0,
        fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 26,
        color: 'var(--hi-ink-900)', lineHeight: 1,
      }}>
        {fmtPct(zone?.pct)}
      </p>
      <p style={{ margin: 0, fontSize: 11, color: 'var(--hi-ink-500)' }}>
        {zone ? `${zone.fgm}/${zone.fga}` : '—'}
      </p>
    </div>
  );
}

export default function ShotZoneChart({ zones, season, theme }) {
  const { paint, midrange, three } = zones || {};
  const pop = theme?.pop || '#f97316';

  const paintColor = zoneColor(paint?.pct);
  const midColor   = zoneColor(midrange?.pct);
  const threeColor = zoneColor(three?.pct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>

      {/* ── Court SVG ── */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', maxWidth: 440, display: 'block', borderRadius: 14 }}
        aria-label="Shot zone chart"
      >
        {/* Court background */}
        <rect x="0" y="0" width={W} height={H} fill="#0f172a" rx="14" />

        {/* Zone fills — layered back-to-front */}
        {/* Three-point zone: fills the entire court area, clipped by layers above */}
        <rect x="0" y={PAD_TOP} width={W} height={H - PAD_TOP} fill={threeColor} />
        {/* Mid-range zone: inside the three-point line */}
        <path d={INSIDE_THREE} fill={midColor} />
        {/* Paint zone */}
        <rect x={136} y={PAINT_Y} width={128} height={PAINT_H} fill={paintColor} />

        {/* Cover top padding above baseline */}
        <rect x="0" y="0" width={W} height={PAD_TOP} fill="#0f172a" />

        {/* ── Court lines ── */}
        {/* Boundary */}
        <rect x="0" y="0" width={W} height={H} fill="none"
          stroke="rgba(255,255,255,0.15)" strokeWidth="2" rx="14" />

        {/* Baseline */}
        <line x1="0" y1={PAD_TOP} x2={W} y2={PAD_TOP}
          stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />

        {/* Key / lane */}
        <rect x={136} y={PAINT_Y} width={128} height={PAINT_H}
          fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" />

        {/* Free-throw circle — solid top half */}
        <path
          d={`M ${200 - FT_R},${PAINT_Y2} A ${FT_R},${FT_R} 0 0 0 ${200 + FT_R},${PAINT_Y2}`}
          fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" />
        {/* Free-throw circle — dashed bottom half */}
        <path
          d={`M ${200 - FT_R},${PAINT_Y2} A ${FT_R},${FT_R} 0 0 1 ${200 + FT_R},${PAINT_Y2}`}
          fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" strokeDasharray="5 4" />

        {/* Restricted area */}
        <path
          d={`M ${200 - RA_R},${PAD_TOP} A ${RA_R},${RA_R} 0 0 1 ${200 + RA_R},${PAD_TOP}`}
          fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />

        {/* Three-point line — brighter and slightly thicker for visibility */}
        <path
          d={`M ${CORNER_X},${PAD_TOP} L ${CORNER_X},${CORNER_Y}` +
             ` A ${TP_R},${TP_R} 0 1 1 ${W - CORNER_X},${CORNER_Y}` +
             ` L ${W - CORNER_X},${PAD_TOP}`}
          fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" />

        {/* Backboard */}
        <line x1={176} y1={PAD_TOP + 6} x2={224} y2={PAD_TOP + 6}
          stroke="rgba(255,255,255,0.9)" strokeWidth="3" strokeLinecap="round" />

        {/* Basket */}
        <circle cx={200} cy={BY} r="8" fill="none"
          stroke={pop} strokeWidth="2.2" opacity="0.9" />

        {/* ── Zone labels inside court ── */}
        <text x={200} y={BY + 80} textAnchor="middle"
          fill="rgba(255,255,255,0.45)" fontSize="11" fontWeight="800"
          fontFamily="system-ui, sans-serif" letterSpacing="0.12em">
          PAINT
        </text>
        <text x={200} y={PAINT_Y2 + 48} textAnchor="middle"
          fill="rgba(255,255,255,0.45)" fontSize="10" fontWeight="800"
          fontFamily="system-ui, sans-serif" letterSpacing="0.12em">
          MID-RANGE
        </text>
        <text x={200} y={TP_BOT + 58} textAnchor="middle"
          fill="rgba(255,255,255,0.55)" fontSize="12" fontWeight="800"
          fontFamily="system-ui, sans-serif" letterSpacing="0.14em">
          3-POINTER
        </text>
      </svg>

      {/* ── Zone stat cards (evenly spaced row) ── */}
      <div style={{ display: 'flex', gap: 10, width: '100%', maxWidth: 440 }}>
        <ZoneStatCard label="Paint"      zone={paint}    color={paintColor} />
        <ZoneStatCard label="Mid-Range"  zone={midrange} color={midColor}   />
        <ZoneStatCard label="3-Pointer"  zone={three}    color={threeColor} />
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex', gap: 12, flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 11, fontWeight: 700,
      }}>
        {[
          { color: 'rgba(34,197,94,0.85)',   label: '≥60%' },
          { color: 'rgba(132,204,22,0.85)',  label: '48–60%' },
          { color: 'rgba(234,179,8,0.85)',   label: '40–48%' },
          { color: 'rgba(249,115,22,0.85)',  label: '30–40%' },
          { color: 'rgba(239,68,68,0.85)',   label: '<30%' },
          { color: 'rgba(100,116,139,0.85)', label: 'No data' },
        ].map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--hi-ink-400)' }}>
            <div style={{ width: 11, height: 11, borderRadius: 3, background: color, flexShrink: 0 }} />
            {label}
          </div>
        ))}
      </div>

      {season && (
        <p style={{ margin: 0, fontSize: 11, color: 'var(--hi-ink-400)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          {season} Regular Season
        </p>
      )}
    </div>
  );
}
