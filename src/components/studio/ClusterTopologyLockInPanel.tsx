import React, { useState } from 'react';
import type {
  ClusterTopologyConfig,
  ClusterTopologyMode,
  ClusterTopologyPlan,
} from '../../workflow/clusterTopologyEngine';
import type { SpecialistAgentId } from '../../workflow/pursuitTypes';

export interface ClusterTopologyLockInPanelProps {
  plan: ClusterTopologyPlan;
  onUpdateTopologyConfig: (patch: Partial<ClusterTopologyConfig>, changeReason?: string) => void;
  onApplyBreakout400g?: () => void;
  onHandoffToSpecialist?: (agentId: SpecialistAgentId) => void;
  onLaunch3dLogicalTwin?: () => void;
}

export const ClusterTopologyLockInPanel: React.FC<ClusterTopologyLockInPanelProps> = ({
  plan,
  onUpdateTopologyConfig,
  onApplyBreakout400g,
  onHandoffToSpecialist,
  onLaunch3dLogicalTwin,
}) => {
  const { config, siliconProfile, cliffAdvisory, comparisonRows, units, agentNegotiationNotes } = plan;
  const [expanded, setExpanded] = useState<boolean>(!config.locked);

  const selectMode = (mode: ClusterTopologyMode) => {
    const nextRacks =
      mode === 'silicon_reference_pod' &&
      (siliconProfile.supportsNvidiaSuperPodSu || siliconProfile.supportsAmdHeliosPod)
        ? siliconProfile.defaultRacksPerUnit
        : config.racksPerUnit;
    onUpdateTopologyConfig(
      {
        mode,
        racksPerUnit: nextRacks,
        qaStepCompleted: 3,
        locked: false,
      },
      `Switched cluster topology building block to ${mode}`
    );
  };

  return (
    <div
      className="visual-panel-card"
      style={{
        gap: 10,
        borderColor: config.locked ? '#15803D' : cliffAdvisory.triggered ? '#D97706' : 'var(--anvaya-accent)',
        background: '#FFFFFF',
      }}
    >
      {/* HEADER SUMMARY BAR (ALWAYS VISIBLE, COLLAPSIBLE ONCE LOCKED!) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 13.4 }}>
            🧩 Interactive Cluster Building Blocks &amp; Topology Lock-In (Arjun ↔ Vikram)
          </strong>
          <span
            className="mono-tag"
            style={{
              fontSize: 10,
              padding: '2px 8px',
              borderRadius: 99,
              fontWeight: 700,
              background: config.locked ? '#DCFCE7' : '#FEF3C7',
              color: config.locked ? '#166534' : '#92400E',
            }}
          >
            {config.locked ? '🔒 LOCKED' : '✎ OPEN Q&A'} · {plan.effectiveModeLabel}
          </span>
          <span
            className="mono-tag"
            style={{
              fontSize: 10,
              padding: '2px 7px',
              borderRadius: 99,
              background: '#F1F5F9',
              color: '#1E293B',
            }}
          >
            {plan.totalEwSwitches} EW Sw ({plan.ewLeafTotal} L1 · {plan.ewSpineTotal} L2
            {plan.isDragonflyPlus
              ? ` · 0 L3 · ${plan.dfGlobalOpticalTrunksTotal.toLocaleString()} Global Trunks`
              : plan.ewSuperSpineTotal > 0
                ? ` · ${plan.ewSuperSpineTotal} L3`
                : ' · 0 L3'})
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          {config.locked && (
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 9px', fontSize: 10.6 }}
              onClick={() => {
                onUpdateTopologyConfig({ locked: false }, 'Unlocked topology building block for mid-pursuit reiteration');
                setExpanded(true);
              }}
            >
              ✎ Edit / Reiterate
            </button>
          )}
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 9px', fontSize: 10.6 }}
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded ? '▴ Collapse Q&A' : '▾ Expand Q&A & Units'}
          </button>
        </div>
      </div>

      {/* COMPACT COLLAPSED STRIP */}
      {!expanded && (
        <div style={{ fontSize: 11.2, opacity: 0.86, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span>
            <strong>Scale-Up:</strong> {plan.scaleUpSummary} · <strong>Scale-Out:</strong> {units.length} ×{' '}
            {units[0]?.shortLabel.split('-')[0] || 'BLK'} (~{units[0]?.gpuCount.toLocaleString() ?? 0} GPUs /{' '}
            {units[0]?.rackCount ?? 0} racks / {units[0]?.l1LeafSwitches ?? 0} L1 each)
          </span>
          {onLaunch3dLogicalTwin && (
            <button type="button" className="shell-btn primary" style={{ padding: '2px 9px', fontSize: 10.4 }} onClick={onLaunch3dLogicalTwin}>
              🧊 Inspect in 3D Twin
            </button>
          )}
        </div>
      )}

      {/* FULL 4-STEP INTERACTIVE LOCK-IN Q&A */}
      {expanded && (
        <div style={{ display: 'grid', gap: 10 }}>
          {/* STEP 1: AUTO-DETECTED SCALE-UP DOMAIN & 265kW / NVL72 / AMD HELIOS GUARDRAIL */}
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              border: `1px solid ${siliconProfile.isHardRestricted265Kw ? '#F59E0B' : '#CBD5E1'}`,
              background: siliconProfile.isHardRestricted265Kw ? '#FFFBEB' : '#F8FAFC',
              display: 'grid',
              gap: 3,
              fontSize: 11.3,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>
                Step 1 · Scale-Up Domain Verified (Arjun WBS-2.1): {siliconProfile.scaleUpDomainLabel}
              </strong>
              <span className="mono-tag" style={{ fontSize: 9.8, fontWeight: 700, color: '#0F172A' }}>
                {plan.totalComputeRacks} Racks · {plan.totalGpus.toLocaleString()} GPUs ({plan.gpusPerRack}/rack · {plan.kwPerRack} kW)
              </span>
            </div>
            <div style={{ opacity: 0.86 }}>{siliconProfile.scaleUpDetail}</div>
            <div style={{ fontWeight: 600, color: siliconProfile.isHardRestricted265Kw ? '#B45309' : '#0369A1' }}>
              {siliconProfile.guardrailBanner}
            </div>
          </div>

          {/* STEP 2: 3-MODE INTERACTIVE BUILDING-BLOCK SELECTOR + LIVE SWITCH COMPARISON TABLE */}
          <div style={{ display: 'grid', gap: 7 }}>
            <div style={{ fontSize: 11.6, fontWeight: 700 }}>
              Step 2 · Select Scale-Out Building-Block Architecture (Live Topology &amp; Switch Comparison)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
              {comparisonRows.map((row) => {
                const isActive = config.mode === row.mode;
                const savingsTxt =
                  row.deltaSwitchesVsBaseline < 0
                    ? `${row.deltaSwitchesVsBaseline} sw vs Clos`
                    : row.deltaSwitchesVsBaseline > 0
                      ? `+${row.deltaSwitchesVsBaseline} sw`
                      : 'Baseline';
                return (
                  <button
                    key={row.mode}
                    type="button"
                    onClick={() => selectMode(row.mode)}
                    style={{
                      textAlign: 'left',
                      padding: '9px 10px',
                      borderRadius: 9,
                      border: `2px solid ${isActive ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'}`,
                      background: isActive ? '#FFF7ED' : '#FAF8F3',
                      cursor: 'pointer',
                      display: 'grid',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <strong style={{ fontSize: 12, color: '#1C1E21' }}>
                        {isActive ? '● ' : '○ '}
                        {row.label}
                      </strong>
                      <span
                        className="mono-tag"
                        style={{
                          fontSize: 9.5,
                          padding: '1px 6px',
                          borderRadius: 99,
                          background: row.mode === 'hpc_dragonfly_plus_cells' ? '#CCFBF1' : '#E2E8F0',
                          color: row.mode === 'hpc_dragonfly_plus_cells' ? '#115E59' : '#1E293B',
                          fontWeight: 700,
                        }}
                      >
                        {row.tierSummary}
                      </span>
                    </div>
                    <div className="mono-tag" style={{ fontSize: 10.6, fontWeight: 700, color: '#1C1E21' }}>
                      {row.totalEwSwitches} EW Switches ({row.l1Switches} L1 · {row.l2Switches} L2 · {row.l3OrGlobalLabel})
                    </div>
                    <div style={{ fontSize: 10.5, color: row.deltaSwitchesVsBaseline < 0 ? '#15803D' : '#475569', fontWeight: 600 }}>
                      {row.unitCount} units × ~{row.racksPerUnit} racks · {row.hopSummary} ({savingsTxt})
                    </div>
                    <div style={{ fontSize: 10.3, opacity: 0.78 }}>{row.note}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 3: CUSTOM BUILDING-BLOCK / CELL SIZING + LIVE 2-TIER CLOS CLIFF ADVISORY */}
          <div style={{ display: 'grid', gap: 8, padding: '8px 10px', borderRadius: 8, background: '#FAF8F3', border: '1px solid var(--anvaya-border)' }}>
            <div style={{ fontSize: 11.6, fontWeight: 700 }}>
              Step 3 · Tune Building-Block / Cell Size &amp; Review 2-Tier Clos Cliff (Vikram WBS-2.3)
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11.2 }}>
                <strong>
                  Racks per {plan.isDragonflyPlus ? 'DF+ Cell' : config.mode === 'silicon_reference_pod' ? 'Pod / SU' : 'Rail Block'}:
                </strong>
                <input
                  type="range"
                  min={2}
                  max={Math.max(4, Math.min(20, plan.totalComputeRacks))}
                  value={config.racksPerUnit}
                  onChange={(e) =>
                    onUpdateTopologyConfig(
                      { racksPerUnit: Number(e.target.value), qaStepCompleted: 3, locked: false },
                      `Adjusted racks per unit to ${e.target.value}`
                    )
                  }
                />
                <span className="mono-tag" style={{ fontWeight: 700, minWidth: 98 }}>
                  {config.racksPerUnit} racks ({(config.racksPerUnit * plan.gpusPerRack).toLocaleString()} GPUs)
                </span>
              </label>

              {plan.isDragonflyPlus && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11.2 }}>
                  <strong>DF+ Global Trunk Port Share:</strong>
                  <input
                    type="range"
                    min={30}
                    max={60}
                    step={5}
                    value={config.dfGlobalPortSharePct}
                    onChange={(e) =>
                      onUpdateTopologyConfig(
                        { dfGlobalPortSharePct: Number(e.target.value), locked: false },
                        `Adjusted DF+ global trunk share to ${e.target.value}%`
                      )
                    }
                  />
                  <span className="mono-tag" style={{ fontWeight: 700 }}>
                    {config.dfGlobalPortSharePct}% Global / {100 - config.dfGlobalPortSharePct}% Local
                  </span>
                </label>
              )}

              {siliconProfile.supportsAmdHeliosPod && config.mode === 'silicon_reference_pod' && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.2, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(config.amdVPodIsolation)}
                    onChange={(e) =>
                      onUpdateTopologyConfig(
                        { amdVPodIsolation: e.target.checked, locked: false },
                        `Toggled AMD Helios VPod isolation: ${e.target.checked}`
                      )
                    }
                  />
                  <span>Enable AMD Helios Virtual Pods (VPod Tenant Isolation)</span>
                </label>
              )}
            </div>

            {/* 2-Tier Clos Cliff Detector Banner */}
            <div
              style={{
                padding: '7px 9px',
                borderRadius: 7,
                background: cliffAdvisory.triggered ? '#FEF3C7' : '#F0FDF4',
                border: `1px solid ${cliffAdvisory.triggered ? '#F59E0B' : '#86EFAC'}`,
                fontSize: 11.1,
                display: 'grid',
                gap: 6,
              }}
            >
              <div>
                <strong>{cliffAdvisory.triggered ? '⚠ 2-Tier Clos Cliff Detected:' : '✓ Clean Radix Alignment:'}</strong>{' '}
                {cliffAdvisory.headline}
              </div>
              {cliffAdvisory.triggered && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {cliffAdvisory.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={'shell-btn ' + (opt.actionKind === 'switch_dragonfly' ? 'primary' : '')}
                      style={{ padding: '3px 9px', fontSize: 10.6 }}
                      title={opt.summary}
                      onClick={() => {
                        if (opt.actionKind === 'switch_dragonfly') {
                          selectMode('hpc_dragonfly_plus_cells');
                        } else if (opt.actionKind === 'breakout_400g' && onApplyBreakout400g) {
                          onApplyBreakout400g();
                        } else {
                          onUpdateTopologyConfig({ qaStepCompleted: 4 }, 'Confirmed 3-Tier Clos architecture');
                        }
                      }}
                    >
                      {opt.title} {opt.switchSavings > 0 ? `(Saves ~${opt.switchSavings} sw)` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* STEP 4: PER-UNIT ALLOCATION TABLE (GPUs / Racks / L1 / L2 / Storage RDMA / MDC Container) + 4-AGENT NEGOTIATION */}
          <div style={{ display: 'grid', gap: 7 }}>
            <div style={{ fontSize: 11.6, fontWeight: 700 }}>
              Step 4 · Per-Unit Breakdown &amp; Cross-Agent Waterfall (Arjun · Vikram · Meera · Siddharth)
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Unit</th>
                    <th>Racks</th>
                    <th>GPUs</th>
                    <th>L1 Leaf</th>
                    <th>{plan.isDragonflyPlus ? 'Local L2 Spine' : 'L2 Spine Share'}</th>
                    <th>{plan.isDragonflyPlus ? 'Global Optical Trunks' : 'Storage RDMA / Burst'}</th>
                    <th>Physical Row / MDC Mapping (Siddharth)</th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((u) => (
                    <tr key={u.unitId}>
                      <td>
                        <span
                          className="mono-tag"
                          style={{
                            padding: '1px 6px',
                            borderRadius: 5,
                            background: u.accentColor,
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: 10,
                          }}
                        >
                          {u.shortLabel}
                        </span>
                      </td>
                      <td className="mono-tag">
                        {u.rackCount} ({u.rackIds[0]}–{u.rackIds[u.rackIds.length - 1]})
                      </td>
                      <td className="mono-tag" style={{ fontWeight: 700 }}>
                        {u.gpuCount.toLocaleString()}
                      </td>
                      <td className="mono-tag">{u.l1LeafSwitches}×</td>
                      <td className="mono-tag">{u.l2LocalSpineSwitches}×</td>
                      <td className="mono-tag">
                        {plan.isDragonflyPlus
                          ? `${u.globalTrunkLinksOut}×/peer cell`
                          : `${u.storageRdmaPortsAllocated}p · ${u.storageScratchGbPerSec.toLocaleString()} GB/s`}
                      </td>
                      <td style={{ fontSize: 10.6 }}>{u.containerOrRowHint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 4-Agent Cross-Domain Alignment Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6, fontSize: 10.7 }}>
              {(
                [
                  { id: 'role_6a_compute' as SpecialistAgentId, name: 'Arjun (Compute)', text: agentNegotiationNotes.arjun },
                  { id: 'role_6b_network' as SpecialistAgentId, name: 'Vikram (Network)', text: agentNegotiationNotes.vikram },
                  { id: 'role_5_runtime_storage' as SpecialistAgentId, name: 'Meera (Storage)', text: agentNegotiationNotes.meera },
                  { id: 'role_7_mdc' as SpecialistAgentId, name: 'Siddharth (MDC/DC)', text: agentNegotiationNotes.siddharth },
                ]
              ).map((ag) => (
                <div key={ag.id} style={{ padding: '6px 8px', borderRadius: 7, background: '#FAF8F3', border: '1px solid var(--anvaya-border)', display: 'grid', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <strong>{ag.name}</strong>
                    {onHandoffToSpecialist && (
                      <button
                        type="button"
                        className="shell-btn"
                        style={{ padding: '1px 6px', fontSize: 9.8 }}
                        onClick={() => onHandoffToSpecialist(ag.id)}
                      >
                        🎙 Ask
                      </button>
                    )}
                  </div>
                  <div style={{ opacity: 0.84, lineHeight: 1.38 }}>{ag.text}</div>
                </div>
              ))}
            </div>

            {/* LOCK-IN ACTION FOOTER */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px dashed var(--anvaya-border)' }}>
              <span style={{ fontSize: 10.8, opacity: 0.8 }}>
                Locking propagates immediately into 2D Wired Network, 3D Logical Twin, 2D Hall/MDC &amp; 3D Walkthrough — editable anytime with full waterfall.
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {onLaunch3dLogicalTwin && (
                  <button type="button" className="shell-btn" style={{ padding: '4px 10px', fontSize: 10.8 }} onClick={onLaunch3dLogicalTwin}>
                    🧊 Preview in 3D Twin
                  </button>
                )}
                <button
                  type="button"
                  className="shell-btn primary"
                  style={{ padding: '4px 12px', fontSize: 11, fontWeight: 700 }}
                  onClick={() => {
                    onUpdateTopologyConfig(
                      {
                        locked: true,
                        lockedAtIso: new Date().toISOString(),
                        qaStepCompleted: 4,
                        lockNote: `Locked ${plan.effectiveModeLabel} (${plan.totalEwSwitches} EW switches)`,
                      },
                      `Locked cluster topology: ${plan.effectiveModeLabel}`
                    );
                    setExpanded(false);
                  }}
                >
                  🔒 Lock Topology Building Block
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
