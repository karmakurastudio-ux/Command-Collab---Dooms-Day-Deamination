import React from 'react';

export interface RadarPoint {
  x: number; // -1 (left) to +1 (right) in fighter local frame
  y: number; // -1 (aft) to +1 (nose forward)
}

export interface RadarSamPoint extends RadarPoint {
  suppressed: boolean;
}

export interface RadarStarlinkPoint extends RadarPoint {
  locked: boolean;
}

export interface RadarPayload {
  target: RadarPoint;
  sams: RadarSamPoint[];
  aaa?: RadarSamPoint[];
  missiles: RadarPoint[];
  starlinks: RadarStarlinkPoint[];
  debris: RadarPoint[];
  squadmates?: RadarPoint[];
  naval?: RadarPoint[];
  rescues?: RadarPoint[];
  pickups?: RadarPoint[];
  airTraffic?: { x: number; y: number; rare: boolean }[];
}

interface RwrRadarProps {
  radar: RadarPayload | null | undefined;
  samLockActive: boolean;
}

function clampToScope(x: number, y: number): { cx: number; cy: number; clamped: boolean } {
  const r = Math.hypot(x, y);
  const scale = r > 0.92 ? 0.92 / r : 1;
  return {
    cx: 50 + x * scale * 44,
    cy: 50 - y * scale * 44,
    clamped: r > 0.92,
  };
}

export const RwrRadar: React.FC<RwrRadarProps> = ({ radar, samLockActive }) => {
  const targetPt = radar ? clampToScope(radar.target.x, radar.target.y) : null;

  return (
    <div
      className={`pointer-events-none select-none rounded-xl border bg-[#080E1A]/94 p-2 shadow-lg ${
        samLockActive ? 'border-rose-500/80' : 'border-slate-700/80'
      }`}
      aria-label="Tactical RWR Radar Scope"
    >
      <div className="mb-1 flex items-center justify-between gap-2 px-0.5 text-[10px] font-mono text-slate-400">
        <span className={samLockActive ? 'text-rose-300 font-semibold' : 'text-cyan-300 font-semibold'}>
          RWR SCOPE
        </span>
        <span>HDG UP</span>
      </div>

      <svg viewBox="0 0 100 100" className="h-28 w-28 sm:h-32 sm:w-32">
        {/* Background & Range Rings */}
        <circle cx="50" cy="50" r="46" fill="#050B16" stroke="#1E293B" strokeWidth="1.2" />
        <circle cx="50" cy="50" r="30" fill="none" stroke="#1E293B" strokeWidth="0.8" strokeDasharray="2 2" />
        <circle cx="50" cy="50" r="15" fill="none" stroke="#1E293B" strokeWidth="0.8" />
        <line x1="50" y1="4" x2="50" y2="96" stroke="#1E293B" strokeWidth="0.7" />
        <line x1="4" y1="50" x2="96" y2="50" stroke="#1E293B" strokeWidth="0.7" />

        {/* Kessler Debris Hazard Zones (Orange X) */}
        {radar?.debris.map((d, i) => {
          const { cx, cy } = clampToScope(d.x, d.y);
          return (
            <g key={`deb-${i}`} stroke="#F97316" strokeWidth="1.4" opacity="0.9">
              <line x1={cx - 2.6} y1={cy - 2.6} x2={cx + 2.6} y2={cy + 2.6} />
              <line x1={cx + 2.6} y1={cy - 2.6} x2={cx - 2.6} y2={cy + 2.6} />
            </g>
          );
        })}

        {/* Hostile SAM Radar Sites */}
        {radar?.sams.map((s, i) => {
          const { cx, cy } = clampToScope(s.x, s.y);
          return (
            <g key={`sam-${i}`}>
              <circle
                cx={cx}
                cy={cy}
                r="5.5"
                fill="none"
                stroke={s.suppressed ? '#475569' : '#EF4444'}
                strokeWidth="0.9"
                strokeDasharray={s.suppressed ? '1.5 1.5' : undefined}
                opacity="0.75"
              />
              <circle cx={cx} cy={cy} r="1.7" fill={s.suppressed ? '#64748B' : '#EF4444'} />
            </g>
          );
        })}

        {/* Hostile AAA Flak Batteries (Amber Diamonds) */}
        {radar?.aaa?.map((a, i) => {
          const { cx, cy } = clampToScope(a.x, a.y);
          return (
            <polygon
              key={`aaa-${i}`}
              points={`${cx},${cy - 2.6} ${cx + 2.6},${cy} ${cx},${cy + 2.6} ${cx - 2.6},${cy}`}
              fill={a.suppressed ? '#64748B' : '#F97316'}
              opacity={a.suppressed ? 0.5 : 0.92}
            />
          );
        })}

        {/* Overhead Starlink Satellites */}
        {radar?.starlinks.map((sat, i) => {
          const { cx, cy } = clampToScope(sat.x, sat.y);
          return (
            <rect
              key={`sat-${i}`}
              x={cx - 1.8}
              y={cy - 1.8}
              width="3.6"
              height="3.6"
              transform={`rotate(45 ${cx} ${cy})`}
              fill={sat.locked ? '#FBBF24' : '#22D3EE'}
              opacity={sat.locked ? 1 : 0.72}
            />
          );
        })}

        {/* Incoming Homing Missiles */}
        {radar?.missiles.map((m, i) => {
          const { cx, cy } = clampToScope(m.x, m.y);
          return (
            <polygon
              key={`msl-${i}`}
              points={`${cx},${cy - 2.6} ${cx + 2.2},${cy + 2} ${cx - 2.2},${cy + 2}`}
              fill="#F43F5E"
            />
          );
        })}

        {/* Active Fuel / Objective Target */}
        {targetPt && (
          <g>
            <circle
              cx={targetPt.cx}
              cy={targetPt.cy}
              r={targetPt.clamped ? 3.8 : 3.2}
              fill="none"
              stroke="#10B981"
              strokeWidth="1.3"
            />
            <circle cx={targetPt.cx} cy={targetPt.cy} r="1.4" fill="#34D399" />
          </g>
        )}

        {/* Hostile Naval Patrol Contacts */}
        {radar?.naval?.map((nav, i) => {
          const { cx, cy } = clampToScope(nav.x, nav.y);
          return (
            <rect
              key={`nav-${i}`}
              x={cx - 2}
              y={cy - 1.4}
              width="4"
              height="2.8"
              rx="0.6"
              fill="#FB7185"
              opacity="0.92"
            />
          );
        })}

        {/* Allied Squadmates / AI Escort Wingmen */}
        {radar?.squadmates?.map((mate, i) => {
          const { cx, cy } = clampToScope(mate.x, mate.y);
          return (
            <polygon
              key={`mate-${i}`}
              points={`${cx},${cy - 2.8} ${cx + 2.5},${cy} ${cx},${cy + 2.8} ${cx - 2.5},${cy}`}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="1.2"
              opacity="0.95"
            />
          );
        })}

        {/* Rescue Distress Zones (Orange-Emerald Ring) */}
        {radar?.rescues?.map((res, i) => {
          const { cx, cy } = clampToScope(res.x, res.y);
          return (
            <circle
              key={`res-${i}`}
              cx={cx}
              cy={cy}
              r="3.2"
              fill="none"
              stroke="#FB923C"
              strokeWidth="1.2"
              opacity="0.95"
            />
          );
        })}

        {/* Supply / Ammo / Fuel Pickups */}
        {radar?.pickups?.map((pk, i) => {
          const { cx, cy } = clampToScope(pk.x, pk.y);
          return (
            <rect
              key={`pk-${i}`}
              x={cx - 1.3}
              y={cy - 1.3}
              width="2.6"
              height="2.6"
              fill="#34D399"
              opacity="0.88"
            />
          );
        })}

        {/* Commercial Airliners & Rare VIP Traffic (Air Force One / G700) */}
        {radar?.airTraffic?.map((tr, i) => {
          const { cx, cy } = clampToScope(tr.x, tr.y);
          return (
            <polygon
              key={`tr-${i}`}
              points={`${cx},${cy - 2.2} ${cx + 2.2},${cy} ${cx},${cy + 2.2} ${cx - 2.2},${cy}`}
              fill={tr.rare ? '#FBBF24' : '#38BDF8'}
              opacity={tr.rare ? 0.98 : 0.72}
            />
          );
        })}

        {/* Own Fighter Nose-Up Icon */}
        <polygon points="50,44 54,54 50,51.5 46,54" fill="#F8FAFC" />
      </svg>
    </div>
  );
};
