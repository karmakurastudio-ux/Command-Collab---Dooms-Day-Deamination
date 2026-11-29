import React, { useState } from 'react';
import { History, Layers, Play, Shield, Ship, Sliders, X } from 'lucide-react';
import {
  CUSTOM_REGION_CENTERS,
  ERA_LIST,
  ERAS,
  RIVAL_MATCHUPS,
  type AircraftTier,
  type CustomMissionConfig,
  type CustomRegionId,
  type EraId,
  type RivalMatchupPreset,
} from '../geo/eras';
import { FACTION_LIST, FACTIONS, type FactionId } from '../geo/factions';
import { getFriendlyCities } from '../geo/worldData';
import { FactionFlag } from './FactionFlag';

export interface EraRosterDrawerProps {
  open: boolean;
  onClose: () => void;
  eraId: EraId;
  onEraChange: (era: EraId) => void;
  factionId: FactionId;
  onSelectFaction: (faction: FactionId) => void;
  allyFactions: FactionId[];
  onToggleAllyFaction: (ally: FactionId) => void;
  onApplyMatchup: (preset: RivalMatchupPreset) => void;
  customConfig: CustomMissionConfig;
  onCustomConfigChange: (next: CustomMissionConfig) => void;
  onLaunchCustomMission: () => void;
}

export const EraRosterDrawer: React.FC<EraRosterDrawerProps> = ({
  open,
  onClose,
  eraId,
  onEraChange,
  factionId,
  onSelectFaction,
  allyFactions,
  onToggleAllyFaction,
  onApplyMatchup,
  customConfig,
  onCustomConfigChange,
  onLaunchCustomMission,
}) => {
  const [tab, setTab] = useState<'eras' | 'armies' | 'custom'>('eras');

  const friendlyHubCount = getFriendlyCities(factionId, allyFactions).length;
  const activeEra = ERAS[eraId];

  return (
    <aside
      aria-label="Era Drawer, Coalitions & Custom Skirmish"
      className={`fixed top-0 left-0 z-30 flex h-full w-full max-w-[390px] flex-col border-r border-slate-700/80 bg-[#080E1A]/97 shadow-2xl transition-transform duration-200 ${
        open ? 'translate-x-0' : '-translate-x-full pointer-events-none'
      }`}
    >
      {/* Drawer Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <History className="h-4 w-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold tracking-tight text-white truncate">
              Command Drawer · {activeEra.shortLabel}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {FACTIONS[factionId].name} · {friendlyHubCount} Allied Repair Bases
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Era Drawer"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Interactive Tabs */}
      <div className="border-b border-slate-800 px-4 py-2">
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#050912] p-0.5">
          <button
            type="button"
            onClick={() => setTab('eras')}
            className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'eras' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Era Drawer</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('armies')}
            className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'armies' ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Armies</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('custom')}
            className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'custom' ? 'bg-amber-500/20 text-amber-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Custom</span>
          </button>
        </div>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === 'eras' && (
          <>

            {(['Present', 'Past', 'Future'] as const).map((groupName) => {
              const groupEras = ERA_LIST.filter((e) => e.group === groupName);
              return (
                <div key={groupName} className="space-y-2">
                  <div className="text-[11px] font-mono font-semibold text-slate-400">
                    {groupName} Era Timeline
                  </div>
                  {groupEras.map((era) => {
                    const active = era.id === eraId;
                    return (
                      <button
                        key={era.id}
                        type="button"
                        onClick={() => onEraChange(era.id)}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-slate-800 bg-[#0D1526] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">{era.label}</span>
                          {era.isEasterEgg && (
                            <span className="font-mono text-[10px] font-semibold text-amber-300">
                              CHRONO-RIFT
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-300">
                          {era.subtitle}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono tabular-nums text-slate-400">
                          <span>Speed {Math.round(era.speedScale * 100)}%</span>
                          <span>·</span>
                          <span>SAM {Math.round(era.samDensityMult * 100)}%</span>
                          <span>·</span>
                          <span>{era.orbitalLabel}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {/* Active Era 4-Tier Dynamic Airframe Ladder */}
            <div className="rounded-xl border border-slate-800 bg-[#0D1526] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                <Layers className="h-3.5 w-3.5" />
                <span>Airframe Tier Ladder ({activeEra.shortLabel})</span>
              </div>
              <div className="space-y-1 text-[11px] font-mono">
                {([3, 2, 1, 0] as AircraftTier[]).map((t) => (
                  <div
                    key={t}
                    className="flex items-center justify-between gap-2 border-b border-slate-800/60 pb-1 last:border-b-0 last:pb-0"
                  >
                    <span className={t === 0 ? 'text-rose-300' : t === 3 ? 'text-amber-300' : 'text-slate-400'}>
                      Tier {t}
                    </span>
                    <span className="text-slate-200 truncate">{activeEra.tierNames[t]}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'armies' && (
          <>
            <div className="space-y-2">
              <div className="text-[11px] font-mono font-semibold text-slate-400">
                Iconic Rival Matchups
              </div>
              <div className="space-y-2">
                {RIVAL_MATCHUPS.map((preset) => {
                  const isActive =
                    preset.playerFaction === factionId &&
                    preset.allyFactions.length === allyFactions.length &&
                    preset.allyFactions.every((a) => allyFactions.includes(a));
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyMatchup(preset)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${
                        isActive
                          ? 'border-emerald-400 bg-emerald-500/15 text-white'
                          : 'border-slate-800 bg-[#0D1526] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FactionFlag faction={preset.playerFaction} className="w-5 h-3.5 border border-slate-600" />
                          <span className="text-xs font-bold text-white">{preset.label}</span>
                        </div>
                        <span className="font-mono text-[10px] text-cyan-300">
                          {ERAS[preset.recommendedEra].shortLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-300 leading-snug">
                        {preset.rivalSummary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-mono font-semibold text-slate-400">
                Primary Command Faction
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FACTION_LIST.map((f) => {
                  const active = f.id === factionId;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onSelectFaction(f.id)}
                      className={`flex flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/15 text-white'
                          : 'border-slate-800 bg-[#0D1526] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <FactionFlag faction={f.id} className="w-5 h-3.5 border border-slate-700 shrink-0" />
                        <span className="truncate">{f.name}</span>
                      </span>
                      <span className="text-[10px] font-normal text-slate-400 truncate">
                        {f.helicopterName} · {f.tankName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono font-semibold text-slate-400">Coalition Allies (Repair Bases)</span>
                <span className="font-mono tabular-nums text-emerald-300">
                  {friendlyHubCount} Bases
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FACTION_LIST.filter((f) => f.id !== factionId).map((f) => {
                  const allied = allyFactions.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onToggleAllyFaction(f.id)}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                        allied
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                          : 'border-slate-800 bg-[#0D1526] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <FactionFlag faction={f.id} className="w-4 h-3 border border-slate-700 shrink-0" />
                        <span className="truncate">{f.shortName}</span>
                      </span>
                      <span className="font-mono text-[10px]">
                        {allied ? 'ALLY' : 'HOSTILE'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {tab === 'custom' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
              <span>Operation Title</span>
              <input
                type="text"
                value={customConfig.title}
                maxLength={40}
                onChange={(e) =>
                  onCustomConfigChange({ ...customConfig, title: e.target.value })
                }
                className="rounded-lg border border-slate-700 bg-[#0D1526] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
              <span>Theater Sector</span>
              <select
                value={customConfig.regionId}
                onChange={(e) =>
                  onCustomConfigChange({
                    ...customConfig,
                    regionId: e.target.value as CustomRegionId,
                  })
                }
                className="rounded-lg border border-slate-700 bg-[#0D1526] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                {(Object.keys(CUSTOM_REGION_CENTERS) as CustomRegionId[]).map((rKey) => (
                  <option key={rKey} value={rKey}>
                    {CUSTOM_REGION_CENTERS[rKey].label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <div className="text-[11px] text-slate-400">SAM Threat Density</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['low', 'medium', 'high'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onCustomConfigChange({ ...customConfig, threatLevel: lvl })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold capitalize transition-colors ${
                      customConfig.threatLevel === lvl
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-[#0D1526] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-slate-400">Objective Hubs</div>
              <div className="grid grid-cols-4 gap-1.5 font-mono tabular-nums">
                {[4, 6, 8, 10].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => onCustomConfigChange({ ...customConfig, targetCount: cnt })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                      customConfig.targetCount === cnt
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-[#0D1526] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-slate-400">Starting Airframe Tier</div>
              <div className="grid grid-cols-4 gap-1.5 font-mono tabular-nums">
                {([0, 1, 2, 3] as AircraftTier[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onCustomConfigChange({ ...customConfig, startTier: t })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                      customConfig.startTier === t
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-800 bg-[#0D1526] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    T{t}
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {activeEra.tierNames[customConfig.startTier]}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onCustomConfigChange({
                    ...customConfig,
                    enableNaval: !customConfig.enableNaval,
                  })
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  customConfig.enableNaval
                    ? 'border-rose-400/70 bg-rose-500/15 text-rose-200'
                    : 'border-slate-800 bg-[#0D1526] text-slate-400'
                }`}
              >
                <Ship className="h-3.5 w-3.5" />
                <span>Naval {customConfig.enableNaval ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onCustomConfigChange({
                    ...customConfig,
                    enableOrbital: !customConfig.enableOrbital,
                  })
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  customConfig.enableOrbital
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-[#0D1526] text-slate-400'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Orbital {customConfig.enableOrbital ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onLaunchCustomMission}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Launch Custom Sortie</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
