export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ProjectedPoint {
  sx: number;
  sy: number;
  depth: number;
  visible: boolean;
  scale: number;
}

export interface OrbitCamera3D {
  /** Horizontal azimuth angle in radians */
  yaw: number;
  /** Vertical elevation angle in radians (clamped 0.08..1.48) */
  pitch: number;
  /** Distance from look-at target in world units */
  distance: number;
  /** Look-at target in 3D world space */
  target: Vec3;
  /** Focal scale factor (FOV proxy) */
  fovScale: number;
}

export interface Box3DSpec {
  id: string;
  center: Vec3;
  size: Vec3;
  baseColor: string;
  edgeColor: string;
  selected?: boolean;
  failed?: boolean;
  highlighted?: boolean;
  label?: string;
  sublabel?: string;
  ledColor?: string;
  opacity?: number;
}

export interface Link3DSpec {
  id: string;
  from: Vec3;
  to: Vec3;
  color: string;
  width: number;
  arcLift?: number;
  dashed?: boolean;
  opacity?: number;
  animatedPulse?: boolean;
  pulseColor?: string;
  parallelOffsetX?: number;
}

export interface ProjectedHitBox {
  id: string;
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  depth: number;
}

interface CameraBasis {
  eye: Vec3;
  right: Vec3;
  up: Vec3;
  forward: Vec3;
}

function sub3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function norm3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function buildCameraBasis(cam: OrbitCamera3D): CameraBasis {
  const cosP = Math.cos(cam.pitch);
  const eye: Vec3 = {
    x: cam.target.x + cam.distance * cosP * Math.sin(cam.yaw),
    y: cam.target.y + cam.distance * Math.sin(cam.pitch),
    z: cam.target.z + cam.distance * cosP * Math.cos(cam.yaw),
  };
  const forward = norm3(sub3(cam.target, eye));
  const worldUp: Vec3 = { x: 0, y: 1, z: 0 };
  const right = norm3(cross3(forward, worldUp));
  const up = cross3(right, forward);
  return { eye, right, up, forward };
}

export function projectPoint3D(
  p: Vec3,
  basis: CameraBasis,
  width: number,
  height: number,
  fovScale: number
): ProjectedPoint {
  const rel = sub3(p, basis.eye);
  const cz = dot3(rel, basis.forward);
  if (cz <= 0.4) {
    return { sx: 0, sy: 0, depth: cz, visible: false, scale: 0 };
  }
  const cx = dot3(rel, basis.right);
  const cy = dot3(rel, basis.up);
  const focal = Math.min(width, height) * fovScale;
  const scale = focal / cz;
  return {
    sx: width * 0.5 + cx * scale,
    sy: height * 0.5 - cy * scale,
    depth: cz,
    visible: true,
    scale,
  };
}

function parseHexColor(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [120, 120, 120];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function shadeHexColor(hex: string, factor: number, alpha = 1): string {
  const [r, g, b] = parseHexColor(hex);
  const cr = Math.max(0, Math.min(255, Math.round(r * factor)));
  const cg = Math.max(0, Math.min(255, Math.round(g * factor)));
  const cb = Math.max(0, Math.min(255, Math.round(b * factor)));
  return alpha >= 0.999 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${alpha.toFixed(2)})`;
}

export function drawTierPlatform3D(
  ctx: CanvasRenderingContext2D,
  basis: CameraBasis,
  w: number,
  h: number,
  fovScale: number,
  yLevel: number,
  halfWidth: number,
  halfDepth: number,
  tintColor: string,
  title: string
): void {
  const corners: Vec3[] = [
    { x: -halfWidth, y: yLevel, z: -halfDepth },
    { x: halfWidth, y: yLevel, z: -halfDepth },
    { x: halfWidth, y: yLevel, z: halfDepth },
    { x: -halfWidth, y: yLevel, z: halfDepth },
  ];
  const pts = corners.map((c) => projectPoint3D(c, basis, w, h, fovScale));
  if (pts.some((p) => !p.visible)) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath();
  ctx.fillStyle = shadeHexColor(tintColor, 1.0, 0.08);
  ctx.fill();
  ctx.strokeStyle = shadeHexColor(tintColor, 0.85, 0.32);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle inner architectural grid lines on platform
  ctx.strokeStyle = shadeHexColor(tintColor, 0.75, 0.12);
  ctx.lineWidth = 0.7;
  const stepsX = 6;
  for (let i = 1; i < stepsX; i++) {
    const x = -halfWidth + ((2 * halfWidth) * i) / stepsX;
    const p0 = projectPoint3D({ x, y: yLevel, z: -halfDepth }, basis, w, h, fovScale);
    const p1 = projectPoint3D({ x, y: yLevel, z: halfDepth }, basis, w, h, fovScale);
    if (p0.visible && p1.visible) {
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
    }
  }

  // Left-front tier elevation label
  const lblPt = projectPoint3D(
    { x: -halfWidth + 0.4, y: yLevel, z: halfDepth + 0.6 },
    basis,
    w,
    h,
    fovScale
  );
  if (lblPt.visible) {
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = shadeHexColor(tintColor, 0.72, 0.92);
    ctx.textAlign = 'left';
    ctx.fillText(title, lblPt.sx, lblPt.sy);
  }
  ctx.restore();
}

export function drawCurvedLink3D(
  ctx: CanvasRenderingContext2D,
  basis: CameraBasis,
  w: number,
  h: number,
  fovScale: number,
  link: Link3DSpec,
  animPhase: number
): void {
  const off = link.parallelOffsetX ?? 0;
  const from: Vec3 = { x: link.from.x + off, y: link.from.y, z: link.from.z };
  const to: Vec3 = { x: link.to.x + off, y: link.to.y, z: link.to.z };
  const mid: Vec3 = {
    x: (from.x + to.x) * 0.5,
    y: (from.y + to.y) * 0.5 + (link.arcLift ?? 0.65),
    z: (from.z + to.z) * 0.5,
  };

  const p0 = projectPoint3D(from, basis, w, h, fovScale);
  const pm = projectPoint3D(mid, basis, w, h, fovScale);
  const p1 = projectPoint3D(to, basis, w, h, fovScale);
  if (!p0.visible || !pm.visible || !p1.visible) return;

  ctx.save();
  ctx.globalAlpha = link.opacity ?? 0.85;
  ctx.strokeStyle = link.color;
  ctx.lineWidth = link.width;
  if (link.dashed) ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(p0.sx, p0.sy);
  ctx.quadraticCurveTo(pm.sx, pm.sy, p1.sx, p1.sy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Smooth animated optical/copper data-packet pulse along active/traced links!
  if (link.animatedPulse) {
    const t = animPhase % 1;
    const inv = 1 - t;
    const px = inv * inv * p0.sx + 2 * inv * t * pm.sx + t * t * p1.sx;
    const py = inv * inv * p0.sy + 2 * inv * t * pm.sy + t * t * p1.sy;
    ctx.globalAlpha = 1;
    ctx.fillStyle = link.pulseColor || '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.6, link.width + 1.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = link.color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

const BOX_FACES: Array<{ idx: [number, number, number, number]; normal: Vec3 }> = [
  { idx: [4, 5, 6, 7], normal: { x: 0, y: 1, z: 0 } }, // Top
  { idx: [0, 3, 2, 1], normal: { x: 0, y: -1, z: 0 } }, // Bottom
  { idx: [0, 1, 5, 4], normal: { x: 0, y: 0, z: 1 } }, // Front (+Z)
  { idx: [2, 3, 7, 6], normal: { x: 0, y: 0, z: -1 } }, // Back (-Z)
  { idx: [1, 2, 6, 5], normal: { x: 1, y: 0, z: 0 } }, // Right (+X)
  { idx: [3, 0, 4, 7], normal: { x: -1, y: 0, z: 0 } }, // Left (-X)
];

const SUN_DIR = norm3({ x: 0.45, y: 0.85, z: 0.55 });

/**
 * Renders depth-sorted, directional-lit 3D beveled chassis boxes (switches, GPU rail pods, storage, MMR)
 * and returns exact screen-space hit-boxes for crisp click/tap raycast selection!
 */
export function drawBoxes3D(
  ctx: CanvasRenderingContext2D,
  basis: CameraBasis,
  w: number,
  h: number,
  fovScale: number,
  boxes: Box3DSpec[]
): ProjectedHitBox[] {
  const sorted = boxes
    .map((box) => {
      const pc = projectPoint3D(box.center, basis, w, h, fovScale);
      return { box, depth: pc.depth, visible: pc.visible, pc };
    })
    .filter((item) => item.visible)
    .sort((a, b) => b.depth - a.depth);

  const hitBoxes: ProjectedHitBox[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const { box, pc } = sorted[i];
    const hx = box.size.x * 0.5;
    const hy = box.size.y * 0.5;
    const hz = box.size.z * 0.5;
    const c = box.center;

    const verts: Vec3[] = [
      { x: c.x - hx, y: c.y - hy, z: c.z + hz }, // 0: front-bottom-left
      { x: c.x + hx, y: c.y - hy, z: c.z + hz }, // 1: front-bottom-right
      { x: c.x + hx, y: c.y - hy, z: c.z - hz }, // 2: back-bottom-right
      { x: c.x - hx, y: c.y - hy, z: c.z - hz }, // 3: back-bottom-left
      { x: c.x - hx, y: c.y + hy, z: c.z + hz }, // 4: front-top-left
      { x: c.x + hx, y: c.y + hy, z: c.z + hz }, // 5: front-top-right
      { x: c.x + hx, y: c.y + hy, z: c.z - hz }, // 6: back-top-right
      { x: c.x - hx, y: c.y + hy, z: c.z - hz }, // 7: back-top-left
    ];

    const proj = verts.map((v) => projectPoint3D(v, basis, w, h, fovScale));
    if (proj.some((p) => !p.visible)) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    proj.forEach((p) => {
      if (p.sx < minX) minX = p.sx;
      if (p.sx > maxX) maxX = p.sx;
      if (p.sy < minY) minY = p.sy;
      if (p.sy > maxY) maxY = p.sy;
    });

    const alpha = box.opacity ?? 0.96;
    const fillHex = box.failed ? '#EF4444' : box.baseColor;
    const strokeHex = box.failed
      ? '#7F1D1D'
      : box.selected
        ? '#0F172A'
        : box.highlighted
          ? '#F59E0B'
          : box.edgeColor;

    // Paint back-to-front visible faces using backface culling + Lambert directional shading
    const visibleFaces = BOX_FACES.map((f) => {
      const fCenter: Vec3 = {
        x: (verts[f.idx[0]].x + verts[f.idx[1]].x + verts[f.idx[2]].x + verts[f.idx[3]].x) * 0.25,
        y: (verts[f.idx[0]].y + verts[f.idx[1]].y + verts[f.idx[2]].y + verts[f.idx[3]].y) * 0.25,
        z: (verts[f.idx[0]].z + verts[f.idx[1]].z + verts[f.idx[2]].z + verts[f.idx[3]].z) * 0.25,
      };
      const toEye = sub3(basis.eye, fCenter);
      const facing = dot3(f.normal, toEye);
      const fDepth = dot3(sub3(fCenter, basis.eye), basis.forward);
      return { f, facing, fDepth };
    })
      .filter((x) => x.facing > 0)
      .sort((a, b) => b.fDepth - a.fDepth);

    ctx.save();
    visibleFaces.forEach(({ f }) => {
      const sunDot = Math.max(0, dot3(f.normal, SUN_DIR));
      const shade = 0.68 + sunDot * 0.36;
      ctx.beginPath();
      ctx.moveTo(proj[f.idx[0]].sx, proj[f.idx[0]].sy);
      ctx.lineTo(proj[f.idx[1]].sx, proj[f.idx[1]].sy);
      ctx.lineTo(proj[f.idx[2]].sx, proj[f.idx[2]].sy);
      ctx.lineTo(proj[f.idx[3]].sx, proj[f.idx[3]].sy);
      ctx.closePath();
      ctx.fillStyle = shadeHexColor(fillHex, shade, alpha);
      ctx.fill();
      ctx.strokeStyle = strokeHex;
      ctx.lineWidth = box.selected ? 2.2 : box.highlighted ? 1.8 : 1.0;
      ctx.stroke();
    });

    // Front switch LED port strip indicator on front (+Z) face when facing camera
    if (box.ledColor && !box.failed) {
      const pL = projectPoint3D({ x: c.x - hx * 0.72, y: c.y, z: c.z + hz + 0.01 }, basis, w, h, fovScale);
      const pR = projectPoint3D({ x: c.x + hx * 0.72, y: c.y, z: c.z + hz + 0.01 }, basis, w, h, fovScale);
      if (pL.visible && pR.visible) {
        ctx.strokeStyle = box.ledColor;
        ctx.lineWidth = Math.max(1.8, Math.min(3.4, pc.scale * 0.08));
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(pL.sx, pL.sy);
        ctx.lineTo(pR.sx, pR.sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Failed red X overlay badge
    if (box.failed) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pc.sx - 7, pc.sy - 7);
      ctx.lineTo(pc.sx + 7, pc.sy + 7);
      ctx.moveTo(pc.sx + 7, pc.sy - 7);
      ctx.lineTo(pc.sx - 7, pc.sy + 7);
      ctx.stroke();
    }

    // Crisp label pill floated cleanly above box
    if (box.label) {
      const topPt = projectPoint3D({ x: c.x, y: c.y + hy + 0.28, z: c.z }, basis, w, h, fovScale);
      if (topPt.visible) {
        const fontSize = Math.max(8.5, Math.min(11.5, pc.scale * 0.24));
        ctx.font = `700 ${fontSize.toFixed(1)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const tw = ctx.measureText(box.label).width;
        const padX = 4;
        ctx.fillStyle = box.failed
          ? 'rgba(185, 28, 28, 0.92)'
          : box.selected
            ? 'rgba(15, 23, 42, 0.94)'
            : 'rgba(255, 255, 255, 0.88)';
        ctx.fillRect(topPt.sx - tw * 0.5 - padX, topPt.sy - fontSize * 0.72, tw + padX * 2, fontSize + 4);
        ctx.fillStyle = box.failed || box.selected ? '#FFFFFF' : '#1C1E21';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(box.label, topPt.sx, topPt.sy - fontSize * 0.12);
      }
    }
    ctx.restore();

    hitBoxes.push({
      id: box.id,
      cx: pc.sx,
      cy: pc.sy,
      minX: minX - 4,
      maxX: maxX + 4,
      minY: minY - 12,
      maxY: maxY + 4,
      depth: pc.depth,
    });
  }

  return hitBoxes;
}

export function hitTestProjectedBoxes(
  hitBoxes: ProjectedHitBox[],
  x: number,
  y: number
): string | null {
  // Nearest (smallest depth) hit wins!
  let bestId: string | null = null;
  let bestDepth = Infinity;
  for (let i = 0; i < hitBoxes.length; i++) {
    const b = hitBoxes[i];
    if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && b.depth < bestDepth) {
      bestDepth = b.depth;
      bestId = b.id;
    }
  }
  return bestId;
}
