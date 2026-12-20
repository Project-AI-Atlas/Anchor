import React, { useEffect, useRef, useState } from 'react';
import type { AnchorProject } from '../types/anchorProject';

export interface Mdc3DStudioCanvasProps {
  deal: AnchorProject;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ProjectedPoly {
  pts: Array<[number, number]>;
  depth: number;
  fill: string;
  stroke?: string;
  lineWidth?: number;
  alpha?: number;
}

interface LineSeg3D {
  a: Vec3;
  b: Vec3;
  color: string;
  width: number;
  dashed?: boolean;
}

type CameraPresetId = 'iso' | 'front' | 'top' | 'yard';

const CAMERA_PRESETS: Record<CameraPresetId, { yaw: number; pitch: number; zoom: number; label: string }> = {
  iso: { yaw: -0.62, pitch: 0.46, zoom: 1.0, label: 'Isometric Cutaway' },
  front: { yaw: -0.18, pitch: 0.24, zoom: 1.12, label: 'Front Aisle Cutaway' },
  top: { yaw: -0.02, pitch: 1.28, zoom: 0.96, label: 'Top Site Plan' },
  yard: { yaw: 0.68, pitch: 0.44, zoom: 0.98, label: 'MEP & Cooling Yard' },
};

export const Mdc3DStudioCanvas: React.FC<Mdc3DStudioCanvasProps> = ({ deal }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState<number>(CAMERA_PRESETS.iso.yaw);
  const [pitch, setPitch] = useState<number>(CAMERA_PRESETS.iso.pitch);
  const [zoom, setZoom] = useState<number>(CAMERA_PRESETS.iso.zoom);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('iso');
  const [cutawayShell, setCutawayShell] = useState<boolean>(true);
  const [showHydronics, setShowHydronics] = useState<boolean>(true);

  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw0: number; pitch0: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw0: 0,
    pitch0: 0,
  });

  const env = deal.sizing.facilityEnvelope;
  const mdc = deal.sizing.mdcSummary;
  const cmp = deal.sizing.computeSummary;
  const mdcEnabled = deal.brief.activePillars.mdc;
  const integratedCdu = Boolean(cmp?.integratedInRackCdu);
  const hasDlc = env.dlcHeatKw > 0;
  const hasTrimChiller = deal.sizing.mdcItems.some((i) => i.skuId.includes('CHILLER'));
  const containersToRender = Math.min(3, Math.max(1, mdc?.containerCount ?? 1));
  const racksPerBay = Math.min(10, Math.max(2, Math.ceil(env.totalRacks / Math.max(1, mdc?.containerCount ?? 1))));

  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const width = 820;
    const height = 390;
    cvs.width = width * dpr;
    cvs.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#F4F6FA');
    bgGrad.addColorStop(1, '#E7ECF4');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(0, 40, 112, 0.05)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < width; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();
    }
    for (let gy = 0; gy < height; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const camDist = 30;
    const fov = 560 * zoom;
    const cx = width * 0.49;
    const cy = height * 0.56;

    const project = (v: Vec3): { x: number; y: number; depth: number } => {
      const rx = v.x * cosY - v.z * sinY;
      const rz = v.x * sinY + v.z * cosY;
      const ry = v.y * cosP - rz * sinP;
      const depth = v.y * sinP + rz * cosP + camDist;
      const scale = fov / Math.max(4, depth);
      return {
        x: cx + rx * scale,
        y: cy - ry * scale,
        depth,
      };
    };

    const polys: ProjectedPoly[] = [];
    const lines: LineSeg3D[] = [];

    const addBox = (
      x0: number,
      y0: number,
      z0: number,
      w: number,
      h: number,
      d: number,
      colors: {
        top: string;
        front: string;
        back?: string;
        left: string;
        right?: string;
        stroke?: string;
        alpha?: number;
      },
      skipFaces: Partial<Record<'top' | 'front' | 'back' | 'left' | 'right', boolean>> = {}
    ) => {
      const p: Vec3[] = [
        { x: x0, y: y0, z: z0 },
        { x: x0 + w, y: y0, z: z0 },
        { x: x0 + w, y: y0 + h, z: z0 },
        { x: x0, y: y0 + h, z: z0 },
        { x: x0, y: y0, z: z0 + d },
        { x: x0 + w, y: y0, z: z0 + d },
        { x: x0 + w, y: y0 + h, z: z0 + d },
        { x: x0, y: y0 + h, z: z0 + d },
      ];
      const proj = p.map(project);
      const pushFace = (indices: number[], fill: string) => {
        const pts: Array<[number, number]> = indices.map((idx) => [proj[idx].x, proj[idx].y]);
        const avgDepth = indices.reduce((acc, idx) => acc + proj[idx].depth, 0) / indices.length;
        polys.push({
          pts,
          depth: avgDepth,
          fill,
          stroke: colors.stroke ?? 'rgba(15, 23, 42, 0.25)',
          lineWidth: 0.9,
          alpha: colors.alpha ?? 1,
        });
      };

      if (!skipFaces.top) pushFace([3, 2, 6, 7], colors.top);
      if (!skipFaces.front) pushFace([4, 5, 6, 7], colors.front);
      if (!skipFaces.back) pushFace([1, 0, 3, 2], colors.back ?? colors.front);
      if (!skipFaces.left) pushFace([0, 4, 7, 3], colors.left);
      if (!skipFaces.right) pushFace([5, 1, 2, 6], colors.right ?? colors.left);
    };

    // 1. Concrete Compound Pad + Elevated IS 1893 Plinth
    const padW = 20.0;
    const padD = 12.6;
    addBox(-padW / 2, -0.55, -padD / 2, padW, 0.4, padD, {
      top: '#CBD5E1',
      front: '#94A3B8',
      left: '#64748B',
      stroke: '#475569',
    });
    addBox(-9.2, -0.15, -5.4, 12.4, 0.22, 10.6, {
      top: '#E2E8F0',
      front: '#94A3B8',
      left: '#78879B',
      stroke: '#64748B',
    });

    // 2. Modular Data Center Container Bays
    const bayLength = 11.4;
    const bayWidth = 3.1;
    const bayHeight = 2.9;
    const bayStartX = -8.7;
    const baySpacingZ = 3.55;
    const totalSpanZ = (containersToRender - 1) * baySpacingZ + bayWidth;
    const firstBayZ = -totalSpanZ / 2;

    for (let b = 0; b < containersToRender; b++) {
      const bz = firstBayZ + b * baySpacingZ;

      addBox(bayStartX, 0.08, bz, bayLength, 0.16, bayWidth, {
        top: '#334155',
        front: '#1E293B',
        left: '#0F172A',
        stroke: '#0F172A',
      });

      addBox(bayStartX + 0.35, 0.24, bz + 1.72, bayLength - 0.7, 0.03, 0.85, {
        top: '#93C5FD',
        front: '#60A5FA',
        left: '#60A5FA',
        stroke: 'rgba(30, 64, 175, 0.25)',
      });

      if (mdcEnabled) {
        addBox(bayStartX, 0.24, bz, bayLength, bayHeight, 0.12, {
          top: '#475569',
          front: '#334155',
          back: '#1E293B',
          left: '#1E293B',
          stroke: '#0F172A',
        });
        addBox(bayStartX, 0.24, bz, 0.14, bayHeight, bayWidth, {
          top: '#475569',
          front: '#334155',
          left: '#1E3A5F',
          right: '#334155',
          stroke: '#0F172A',
        });
        addBox(bayStartX + bayLength - 0.14, 0.24, bz, 0.14, bayHeight, bayWidth, {
          top: '#475569',
          front: '#334155',
          left: '#334155',
          right: '#1E3A5F',
          stroke: '#0F172A',
        });

        addBox(bayStartX, 0.24 + bayHeight - 0.22, bz + bayWidth - 0.14, bayLength, 0.22, 0.14, {
          top: '#002870',
          front: '#002870',
          left: '#001B4D',
          stroke: '#0F172A',
        });
        addBox(bayStartX, 0.24, bz + bayWidth - 0.16, 0.18, bayHeight, 0.16, {
          top: '#002870',
          front: '#002870',
          left: '#001B4D',
          stroke: '#0F172A',
        });
        addBox(bayStartX + bayLength - 0.18, 0.24, bz + bayWidth - 0.16, 0.18, bayHeight, 0.16, {
          top: '#002870',
          front: '#002870',
          left: '#001B4D',
          stroke: '#0F172A',
        });

        if (!cutawayShell) {
          addBox(bayStartX, 0.24, bz + bayWidth - 0.1, bayLength, bayHeight, 0.1, {
            top: '#334155',
            front: '#1E3A5F',
            left: '#0F172A',
            stroke: '#0F172A',
            alpha: 0.92,
          });
          addBox(bayStartX, 0.24 + bayHeight, bz, bayLength, 0.12, bayWidth, {
            top: '#E2E8F0',
            front: '#64748B',
            left: '#475569',
            stroke: '#334155',
            alpha: 0.96,
          });
        } else {
          addBox(bayStartX, 0.24 + bayHeight, bz, bayLength, 0.1, 0.65, {
            top: '#CBD5E1',
            front: '#64748B',
            left: '#475569',
            stroke: '#334155',
            alpha: 0.92,
          });
        }
      }

      // 3. Server Racks + Optional External CDU
      const bayHasExternalCdu = hasDlc && !integratedCdu;
      const slotCount = Math.min(9, racksPerBay + (bayHasExternalCdu ? 1 : 0));
      const rackGap = 0.09;
      const usableLen = bayLength - 1.0;
      const rackW = Math.min(0.92, (usableLen - (slotCount - 1) * rackGap) / Math.max(1, slotCount));
      const rackD = 1.15;
      const rackH = 2.15;
      const rackStartX = bayStartX + 0.5;
      const rackZ = bz + 0.32;

      for (let r = 0; r < slotCount; r++) {
        const rx = rackStartX + r * (rackW + rackGap);
        const isExtCdu = bayHasExternalCdu && r === 0;
        const isDlcRack = !isExtCdu && (hasDlc ? r < Math.max(1, slotCount - 1) : false);

        if (isExtCdu) {
          addBox(rx, 0.25, rackZ, rackW, rackH * 0.92, rackD, {
            top: '#0284C7',
            front: '#0369A1',
            left: '#075985',
            stroke: '#0C4A6E',
          });
          addBox(rx + 0.12, 1.35, rackZ + rackD, rackW - 0.24, 0.45, 0.04, {
            top: '#E0F2FE',
            front: '#BAE6FD',
            left: '#7DD3FC',
            stroke: '#0369A1',
          });
        } else {
          addBox(rx, 0.25, rackZ, rackW, rackH, rackD, {
            top: '#334155',
            front: '#1E293B',
            left: '#0F172A',
            right: '#0F172A',
            stroke: '#0F172A',
          });
          addBox(rx + 0.06, 0.58, rackZ + rackD, rackW - 0.12, rackH - 0.44, 0.03, {
            top: '#334155',
            front: isDlcRack ? '#16283B' : '#24342F',
            left: '#0F172A',
            stroke: isDlcRack ? '#38BDF8' : '#34D399',
          });
          if (isDlcRack && integratedCdu) {
            addBox(rx + 0.05, 0.28, rackZ + rackD, rackW - 0.1, 0.26, 0.05, {
              top: '#F59E0B',
              front: '#D97706',
              left: '#B45309',
              stroke: '#78350F',
            });
          }
          addBox(rx + 0.08, 0.25 + rackH - 0.08, rackZ + rackD + 0.02, rackW - 0.16, 0.05, 0.02, {
            top: isDlcRack ? '#0EA5E9' : '#10B981',
            front: isDlcRack ? '#38BDF8' : '#34D399',
            left: '#0284C7',
            stroke: 'transparent',
          });

          if (showHydronics && isDlcRack) {
            lines.push({
              a: { x: rx + rackW * 0.35, y: 0.25 + rackH, z: rackZ + 0.35 },
              b: { x: rx + rackW * 0.35, y: 0.25 + bayHeight - 0.22, z: rackZ + 0.35 },
              color: '#0284C7',
              width: 2.0,
            });
            lines.push({
              a: { x: rx + rackW * 0.65, y: 0.25 + rackH, z: rackZ + 0.55 },
              b: { x: rx + rackW * 0.65, y: 0.25 + bayHeight - 0.16, z: rackZ + 0.55 },
              color: '#D8522B',
              width: 2.0,
            });
          }
        }
      }

      if (showHydronics) {
        const pipeY = 0.25 + bayHeight - 0.2;
        lines.push({
          a: { x: bayStartX + 0.2, y: pipeY - 0.08, z: rackZ + 0.92 },
          b: { x: bayStartX + bayLength - 0.2, y: pipeY - 0.08, z: rackZ + 0.92 },
          color: '#D97706',
          width: 3.4,
        });
        if (hasDlc) {
          lines.push({
            a: { x: bayStartX + 0.4, y: pipeY, z: rackZ + 0.35 },
            b: { x: 4.5, y: pipeY, z: rackZ + 0.35 },
            color: '#0284C7',
            width: 3.0,
          });
          lines.push({
            a: { x: bayStartX + 0.4, y: pipeY + 0.08, z: rackZ + 0.55 },
            b: { x: 4.5, y: pipeY + 0.08, z: rackZ + 0.55 },
            color: '#D8522B',
            width: 2.6,
            dashed: true,
          });
        }
      }
    }

    // 5. Outdoor Cooling & Critical Power Yard
    const coolerCount = hasDlc ? 2 : 1;
    for (let c = 0; c < coolerCount; c++) {
      const cz = -4.6 + c * 2.55;
      addBox(4.3, -0.12, cz, 4.6, 1.85, 2.1, {
        top: '#CBD5E1',
        front: '#64748B',
        left: '#475569',
        right: '#94A3B8',
        stroke: '#334155',
      });
      addBox(4.8, 1.73, cz + 0.3, 1.5, 0.26, 1.5, {
        top: '#1E293B',
        front: '#334155',
        left: '#0F172A',
        stroke: '#0F172A',
      });
      addBox(6.8, 1.73, cz + 0.3, 1.5, 0.26, 1.5, {
        top: '#1E293B',
        front: '#334155',
        left: '#0F172A',
        stroke: '#0F172A',
      });
    }

    if (hasTrimChiller) {
      addBox(4.3, -0.12, 0.65, 4.6, 1.65, 1.75, {
        top: '#0EA5E9',
        front: '#0284C7',
        left: '#0369A1',
        stroke: '#0C4A6E',
      });
    }

    addBox(4.3, -0.12, 2.85, 4.6, 2.05, 2.25, {
      top: '#FDE68A',
      front: '#D97706',
      left: '#B45309',
      right: '#F59E0B',
      stroke: '#78350F',
    });

    polys.sort((a, b) => b.depth - a.depth);

    for (let i = 0; i < polys.length; i++) {
      const poly = polys[i];
      ctx.save();
      ctx.globalAlpha = poly.alpha ?? 1;
      ctx.beginPath();
      ctx.moveTo(poly.pts[0][0], poly.pts[0][1]);
      for (let j = 1; j < poly.pts.length; j++) {
        ctx.lineTo(poly.pts[j][0], poly.pts[j][1]);
      }
      ctx.closePath();
      ctx.fillStyle = poly.fill;
      ctx.fill();
      if (poly.stroke && poly.stroke !== 'transparent') {
        ctx.strokeStyle = poly.stroke;
        ctx.lineWidth = poly.lineWidth ?? 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = 0; i < lines.length; i++) {
      const seg = lines[i];
      const pa = project(seg.a);
      const pb = project(seg.b);
      ctx.save();
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = seg.width;
      ctx.lineCap = 'round';
      if (seg.dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.restore();
    }

    const drawCallout = (pos: Vec3, title: string, sub: string, badgeColor: string) => {
      const p = project(pos);
      ctx.save();
      ctx.fillStyle = badgeColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();

      const bx = Math.max(12, Math.min(width - 214, p.x - 10));
      const by = Math.max(12, Math.min(height - 50, p.y - 44));
      ctx.strokeStyle = badgeColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(bx + 14, by + 32);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = badgeColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.rect(bx, by, 202, 34);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(title, bx + 8, by + 14);
      ctx.fillStyle = '#475569';
      ctx.font = '9.5px monospace';
      ctx.fillText(sub, bx + 8, by + 27);
      ctx.restore();
    };

    drawCallout(
      { x: -3.2, y: 3.3, z: firstBayZ + 0.5 },
      mdcEnabled
        ? `${mdc?.containerCount ?? 1}× ${env.maxSingleRackWeightKg > 1800 || integratedCdu ? '13.5m Wide-Body Heavy Bay' : '40ft High-Cube MDC'}`
        : 'Existing Hall White-Space Row',
      `${env.totalRacks} Racks (${env.dlcRacks} DLC / ${env.airRacks} Air) · ${integratedCdu ? 'In-Rack CDU' : 'Row CDU'}`,
      '#002870'
    );

    drawCallout(
      { x: 6.6, y: 2.1, z: -3.5 },
      hasTrimChiller ? 'Adiabatic + Trim Chiller Yard' : 'Adiabatic Dry-Cooler Yard',
      `${mdc?.cityMatched} (${mdc?.designWetBulbC}°C WB) · PUE ${mdc?.estimatedPue ?? 1.18}`,
      '#0284C7'
    );

    drawCallout(
      { x: 6.6, y: 2.1, z: 3.9 },
      `Power & LFP UPS (${deal.brief.redundancyTier})`,
      `${mdc?.totalFacilityPowerKw ?? 0} kW Grid · ${mdc?.seismicZone ?? 'IS 1893'}`,
      '#D97706'
    );
  }, [
    yaw,
    pitch,
    zoom,
    cutawayShell,
    showHydronics,
    env.totalRacks,
    env.dlcRacks,
    env.airRacks,
    env.dlcHeatKw,
    env.maxSingleRackWeightKg,
    mdc?.containerCount,
    mdc?.cityMatched,
    mdc?.designWetBulbC,
    mdc?.estimatedPue,
    mdc?.totalFacilityPowerKw,
    mdc?.seismicZone,
    mdcEnabled,
    integratedCdu,
    hasDlc,
    hasTrimChiller,
    containersToRender,
    racksPerBay,
    deal.brief.redundancyTier,
  ]);

  function applyPreset(preset: CameraPresetId): void {
    const p = CAMERA_PRESETS[preset];
    setActivePreset(preset);
    setYaw(p.yaw);
    setPitch(p.pitch);
    setZoom(p.zoom);
  }

  function handleDownloadPng(): void {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const url = cvs.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deal.meta.dealId}-mdc-3d-cutaway.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
            <button
              key={id}
              type="button"
              className={'shell-btn ' + (activePreset === id ? 'primary' : '')}
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={() => applyPreset(id)}
            >
              {CAMERA_PRESETS[id].label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={'shell-btn ' + (cutawayShell ? 'accent' : '')}
            style={{ padding: '4px 8px', fontSize: 11 }}
            onClick={() => setCutawayShell((c) => !c)}
          >
            {cutawayShell ? 'Shell: Cutaway' : 'Shell: Closed'}
          </button>
          <button
            type="button"
            className={'shell-btn ' + (showHydronics ? 'primary' : '')}
            style={{ padding: '4px 8px', fontSize: 11 }}
            onClick={() => setShowHydronics((h) => !h)}
          >
            {showHydronics ? 'MEP Pipes: ON' : 'MEP Pipes: OFF'}
          </button>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 7px', fontSize: 11 }}
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.12).toFixed(2))))}
            title="Zoom Out"
          >
            −
          </button>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 7px', fontSize: 11 }}
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.12).toFixed(2))))}
            title="Zoom In"
          >
            +
          </button>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 8px', fontSize: 11 }}
            onClick={handleDownloadPng}
          >
            ⬇ PNG
          </button>
        </div>
      </div>

      <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--anvaya-border)' }}>
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              active: true,
              x: e.clientX,
              y: e.clientY,
              yaw0: yaw,
              pitch0: pitch,
            };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            setYaw(dragRef.current.yaw0 + dx * 0.009);
            setPitch(Math.max(0.12, Math.min(1.42, dragRef.current.pitch0 + dy * 0.007)));
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            cursor: 'grab',
            touchAction: 'none',
          }}
        />
        <div
          className="mono-tag"
          style={{
            position: 'absolute',
            bottom: 8,
            left: 10,
            background: 'rgba(15, 23, 42, 0.78)',
            color: '#F8FAFC',
            padding: '3px 8px',
            borderRadius: 6,
            fontSize: 10,
            pointerEvents: 'none',
          }}
        >
          Drag 360° to Orbit · {integratedCdu ? 'Gold Base = Integrated In-Rack CDU' : 'Blue Skid = External Row CDU'} · Blue/Coral = W40 Loop · Amber = Busway
        </div>
      </div>
    </div>
  );
};
