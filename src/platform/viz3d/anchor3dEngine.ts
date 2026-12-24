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
  yaw: number;
  pitch: number;
  distance: number;
  target: Vec3;
  fovScale: number;
}

export interface CameraBasis {
  eye: Vec3;
  right: Vec3;
  up: Vec3;
  forward: Vec3;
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
  ledColor?: string;
  opacity?: number;
  labelPriority?: number;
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

/**
 * First-person eye-level camera basis (for 6-ft human engineer eye-level 1.70m walkthrough).
 * Heading = 0 looks along +X; positive heading turns toward +Z.
 */
export function buildFirstPersonBasis(
  eye: Vec3,
  headingRad: number,
  pitchRad = -0.04
): CameraBasis {
  const cosP = Math.cos(pitchRad);
  const forward = norm3({
    x: Math.cos(headingRad) * cosP,
    y: Math.sin(pitchRad),
    z: Math.sin(headingRad) * cosP,
  });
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
  if (cz <= 0.25) {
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

/**
 * Unprojects a screen click `(sx, sy)` onto the horizontal `y = planeY` floor plane for Click-to-Walk!
 */
export function unprojectScreenToFloor(
  sx: number,
  sy: number,
  basis: CameraBasis,
  width: number,
  height: number,
  fovScale: number,
  planeY = 0
): { x: number; z: number } | null {
  const focal = Math.min(width, height) * fovScale;
  const nx = (sx - width * 0.5) / focal;
  const ny = -(sy - height * 0.5) / focal;
  const dir = norm3({
    x: basis.forward.x + basis.right.x * nx + basis.up.x * ny,
    y: basis.forward.y + basis.right.y * nx + basis.up.y * ny,
    z: basis.forward.z + basis.right.z * nx + basis.up.z * ny,
  });
  if (Math.abs(dir.y) < 1e-4) return null;
  const t = (planeY - basis.eye.y) / dir.y;
  if (t <= 0.2 || t > 250) return null;
  return {
    x: Number((basis.eye.x + dir.x * t).toFixed(2)),
    z: Number((basis.eye.z + dir.z * t).toFixed(2)),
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
  title?: string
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
  ctx.fillStyle = shadeHexColor(tintColor, 1.0, 0.06);
  ctx.fill();
  ctx.strokeStyle = shadeHexColor(tintColor, 0.85, 0.28);
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = shadeHexColor(tintColor, 0.75, 0.09);
  ctx.lineWidth = 0.65;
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

  if (title) {
    const lblPt = projectPoint3D(
      { x: -halfWidth - 0.5, y: yLevel, z: 0 },
      basis,
      w,
      h,
      fovScale
    );
    if (lblPt.visible) {
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = shadeHexColor(tintColor, 0.65, 0.92);
      ctx.textAlign = 'right';
      ctx.fillText(title, lblPt.sx, lblPt.sy);
    }
  }
  ctx.restore();
}

export function drawGroundRect3D(
  ctx: CanvasRenderingContext2D,
  basis: CameraBasis,
  w: number,
  h: number,
  fovScale: number,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  yLevel: number,
  fillColor: string,
  strokeColor: string,
  alpha = 0.85,
  dashed = false,
  label?: string
): void {
  const corners: Vec3[] = [
    { x: minX, y: yLevel, z: minZ },
    { x: maxX, y: yLevel, z: minZ },
    { x: maxX, y: yLevel, z: maxZ },
    { x: minX, y: yLevel, z: maxZ },
  ];
  const pts = corners.map((c) => projectPoint3D(c, basis, w, h, fovScale));
  if (pts.some((p) => !p.visible)) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath();
  ctx.fillStyle = shadeHexColor(fillColor, 1.0, alpha);
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.4;
  if (dashed) ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (label) {
    const center = projectPoint3D(
      { x: (minX + maxX) * 0.5, y: yLevel + 0.05, z: (minZ + maxZ) * 0.5 },
      basis,
      w,
      h,
      fovScale
    );
    if (center.visible) {
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = strokeColor;
      ctx.textAlign = 'center';
      ctx.fillText(label, center.sx, center.sy);
    }
  }
  ctx.restore();
}

export function drawLine3D(
  ctx: CanvasRenderingContext2D,
  basis: CameraBasis,
  w: number,
  h: number,
  fovScale: number,
  a: Vec3,
  b: Vec3,
  color: string,
  width = 1.8,
  dashed = false,
  alpha = 0.9
): void {
  const pa = projectPoint3D(a, basis, w, h, fovScale);
  const pb = projectPoint3D(b, basis, w, h, fovScale);
  if (!pa.visible || !pb.visible) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(pa.sx, pa.sy);
  ctx.lineTo(pb.sx, pb.sy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Draws a wireframe/cutaway 3D building hall or container shell with transparent sidewalls
 * so you can inspect racks inside from exterior orbit OR walk inside seamlessly!
 */
export function drawCutawayShell3D(
  ctx: CanvasRenderingContext2D,
  basis: CameraBasis,
  w: number,
  h: number,
  fovScale: number,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  baseY: number,
  heightM: number,
  wallColor: string,
  edgeColor: string,
  showRoof: boolean,
  dashedRoof = false,
  shellLabel?: string
): void {
  const topY = baseY + heightM;
  const b0: Vec3 = { x: minX, y: baseY, z: minZ };
  const b1: Vec3 = { x: maxX, y: baseY, z: minZ };
  const b2: Vec3 = { x: maxX, y: baseY, z: maxZ };
  const b3: Vec3 = { x: minX, y: baseY, z: maxZ };
  const t0: Vec3 = { x: minX, y: topY, z: minZ };
  const t1: Vec3 = { x: maxX, y: topY, z: minZ };
  const t2: Vec3 = { x: maxX, y: topY, z: maxZ };
  const t3: Vec3 = { x: minX, y: topY, z: maxZ };

  const drawQuad = (q: [Vec3, Vec3, Vec3, Vec3], alpha: number) => {
    const pts = q.map((p) => projectPoint3D(p, basis, w, h, fovScale));
    if (pts.some((p) => !p.visible)) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(wallColor, 1.0, alpha);
    ctx.fill();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1.3;
    if (dashedRoof) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };

  // Light translucent side panels + crisp structural frame posts
  drawQuad([b0, b1, t1, t0], 0.1);
  drawQuad([b1, b2, t2, t1], 0.08);
  drawQuad([b2, b3, t3, t2], 0.06);
  drawQuad([b3, b0, t0, t3], 0.08);
  if (showRoof) {
    drawQuad([t0, t1, t2, t3], 0.24);
  } else {
    // Draw crisp roof frame outline so container boundary stays unmistakable in cutaway mode
    drawLine3D(ctx, basis, w, h, fovScale, t0, t1, edgeColor, 1.6, dashedRoof, 0.72);
    drawLine3D(ctx, basis, w, h, fovScale, t1, t2, edgeColor, 1.6, dashedRoof, 0.72);
    drawLine3D(ctx, basis, w, h, fovScale, t2, t3, edgeColor, 1.8, dashedRoof, 0.8);
    drawLine3D(ctx, basis, w, h, fovScale, t3, t0, edgeColor, 1.8, dashedRoof, 0.8);
  }

  // Prominent structural steel corner posts (unmistakable ISO container / hall shell framing!)
  drawLine3D(ctx, basis, w, h, fovScale, b0, t0, edgeColor, 2.6, false, 0.9);
  drawLine3D(ctx, basis, w, h, fovScale, b1, t1, edgeColor, 2.6, false, 0.9);
  drawLine3D(ctx, basis, w, h, fovScale, b2, t2, edgeColor, 2.6, false, 0.9);
  drawLine3D(ctx, basis, w, h, fovScale, b3, t3, edgeColor, 2.6, false, 0.9);

  // Floating Container / Hall Shell Header Badge at front roofline!
  if (shellLabel) {
    const lblPt = projectPoint3D(
      { x: (minX + maxX) * 0.5, y: topY + 0.35, z: minZ },
      basis,
      w,
      h,
      fovScale
    );
    if (lblPt.visible && lblPt.sx > 30 && lblPt.sx < w - 30 && lblPt.sy > 16 && lblPt.sy < h - 16) {
      ctx.save();
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(shellLabel).width;
      ctx.fillStyle = shadeHexColor(edgeColor, 0.85, 0.9);
      ctx.fillRect(lblPt.sx - tw * 0.5 - 6, lblPt.sy - 8, tw + 12, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shellLabel, lblPt.sx, lblPt.sy);
      ctx.restore();
    }
  }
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
    y: (from.y + to.y) * 0.5 + (link.arcLift ?? 0.45),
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

  if (link.animatedPulse) {
    const t = animPhase % 1;
    const inv = 1 - t;
    const px = inv * inv * p0.sx + 2 * inv * t * pm.sx + t * t * p1.sx;
    const py = inv * inv * p0.sy + 2 * inv * t * pm.sy + t * t * p1.sy;
    ctx.globalAlpha = 1;
    ctx.fillStyle = link.pulseColor || '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.6, link.width + 1.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = link.color;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.restore();
}

const BOX_FACES: Array<{ idx: [number, number, number, number]; normal: Vec3 }> = [
  { idx: [4, 5, 6, 7], normal: { x: 0, y: 1, z: 0 } },
  { idx: [0, 3, 2, 1], normal: { x: 0, y: -1, z: 0 } },
  { idx: [0, 1, 5, 4], normal: { x: 0, y: 0, z: 1 } },
  { idx: [2, 3, 7, 6], normal: { x: 0, y: 0, z: -1 } },
  { idx: [1, 2, 6, 5], normal: { x: 1, y: 0, z: 0 } },
  { idx: [3, 0, 4, 7], normal: { x: -1, y: 0, z: 0 } },
];

const SUN_DIR = norm3({ x: 0.45, y: 0.85, z: 0.55 });

/**
 * Renders depth-sorted, directional-lit 3D boxes and draws screen-space labels
 * with a strict collision filter so NO TWO LABELS EVER OVERLAP!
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
  const labelQueue: Array<{
    text: string;
    sx: number;
    sy: number;
    fontSize: number;
    failed: boolean;
    selected: boolean;
    priority: number;
    depth: number;
  }> = [];

  for (let i = 0; i < sorted.length; i++) {
    const { box, pc, depth } = sorted[i];
    const hx = box.size.x * 0.5;
    const hy = box.size.y * 0.5;
    const hz = box.size.z * 0.5;
    const c = box.center;

    const verts: Vec3[] = [
      { x: c.x - hx, y: c.y - hy, z: c.z + hz },
      { x: c.x + hx, y: c.y - hy, z: c.z + hz },
      { x: c.x + hx, y: c.y - hy, z: c.z - hz },
      { x: c.x - hx, y: c.y - hy, z: c.z - hz },
      { x: c.x - hx, y: c.y + hy, z: c.z + hz },
      { x: c.x + hx, y: c.y + hy, z: c.z + hz },
      { x: c.x + hx, y: c.y + hy, z: c.z - hz },
      { x: c.x - hx, y: c.y + hy, z: c.z - hz },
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
      ctx.lineWidth = box.selected ? 2.2 : box.highlighted ? 1.8 : 0.9;
      ctx.stroke();
    });

    if (box.ledColor && !box.failed) {
      const pL = projectPoint3D({ x: c.x - hx * 0.7, y: c.y, z: c.z + hz + 0.01 }, basis, w, h, fovScale);
      const pR = projectPoint3D({ x: c.x + hx * 0.7, y: c.y, z: c.z + hz + 0.01 }, basis, w, h, fovScale);
      if (pL.visible && pR.visible) {
        ctx.strokeStyle = box.ledColor;
        ctx.lineWidth = Math.max(1.5, Math.min(3.0, pc.scale * 0.07));
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(pL.sx, pL.sy);
        ctx.lineTo(pR.sx, pR.sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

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
    ctx.restore();

    if (box.label) {
      const topPt = projectPoint3D({ x: c.x, y: c.y + hy + 0.22, z: c.z }, basis, w, h, fovScale);
      if (topPt.visible) {
        const fontSize = Math.max(8.5, Math.min(11.0, pc.scale * 0.22));
        const prio =
          (box.selected ? 100 : 0) +
          (box.failed ? 90 : 0) +
          (box.highlighted ? 40 : 0) +
          (box.labelPriority ?? 0);
        labelQueue.push({
          text: box.label,
          sx: topPt.sx,
          sy: topPt.sy,
          fontSize,
          failed: Boolean(box.failed),
          selected: Boolean(box.selected),
          priority: prio,
          depth,
        });
      }
    }

    hitBoxes.push({
      id: box.id,
      cx: pc.sx,
      cy: pc.sy,
      minX: minX - 4,
      maxX: maxX + 4,
      minY: minY - 10,
      maxY: maxY + 4,
      depth,
    });
  }

  // Draw non-overlapping labels in priority order (selected/failed/highlighted & nearest first!)
  labelQueue.sort((a, b) => (b.priority !== a.priority ? b.priority - a.priority : a.depth - b.depth));
  const placedRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  ctx.save();
  for (let i = 0; i < labelQueue.length; i++) {
    const lb = labelQueue[i];
    ctx.font = `700 ${lb.fontSize.toFixed(1)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const tw = ctx.measureText(lb.text).width;
    const padX = 4;
    const rw = tw + padX * 2;
    const rh = lb.fontSize + 4;
    const x1 = lb.sx - rw * 0.5;
    const y1 = lb.sy - rh * 0.65;
    const x2 = x1 + rw;
    const y2 = y1 + rh;

    if (x1 < 4 || x2 > w - 4 || y1 < 4 || y2 > h - 22) continue;

    // Strict screen-space collision rejection (unless selected/failed!)
    const collides =
      !lb.selected &&
      !lb.failed &&
      placedRects.some((r) => x1 < r.x2 + 3 && x2 > r.x1 - 3 && y1 < r.y2 + 2 && y2 > r.y1 - 2);
    if (collides) continue;

    placedRects.push({ x1, y1, x2, y2 });
    ctx.fillStyle = lb.failed
      ? 'rgba(185, 28, 28, 0.94)'
      : lb.selected
        ? 'rgba(15, 23, 42, 0.94)'
        : 'rgba(255, 255, 255, 0.92)';
    ctx.fillRect(x1, y1, rw, rh);
    ctx.strokeStyle = lb.selected ? '#F59E0B' : 'rgba(28,30,33,0.18)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x1, y1, rw, rh);
    ctx.fillStyle = lb.failed || lb.selected ? '#FFFFFF' : '#1C1E21';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lb.text, lb.sx, y1 + rh * 0.5);
  }
  ctx.restore();

  return hitBoxes;
}

/**
 * Renders a true-to-scale 6-ft (1.83m tall, 0.50m shoulder width) Human Engineer Avatar
 * with hard-hat, high-vis safety vest, facing arrow & optional 0.9x1.2m Rack-Dolly Cart!
 */
export function drawHumanAvatar3D(
  ctx: CanvasRenderingContext2D,
  basis: CameraBasis,
  w: number,
  h: number,
  fovScale: number,
  posX: number,
  posZ: number,
  headingRad: number,
  carryingDolly: boolean,
  pinchSeverity: 'clear' | 'amber' | 'red',
  baseY = 0,
  stridePhase = 0
): void {
  const ringColor =
    pinchSeverity === 'red' ? '#DC2626' : pinchSeverity === 'amber' ? '#D97706' : '#16A34A';

  // 1. Floor shoulder-clearance ring (0.45m radius) + heading indicator
  ctx.save();
  const ringPts: ProjectedPoint[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const p = projectPoint3D(
      { x: posX + Math.cos(a) * 0.45, y: baseY + 0.02, z: posZ + Math.sin(a) * 0.45 },
      basis,
      w,
      h,
      fovScale
    );
    if (p.visible) ringPts.push(p);
  }
  if (ringPts.length > 4) {
    ctx.beginPath();
    ctx.moveTo(ringPts[0].sx, ringPts[0].sy);
    for (let i = 1; i < ringPts.length; i++) ctx.lineTo(ringPts[i].sx, ringPts[i].sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(ringColor, 1.0, 0.14);
    ctx.fill();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();

  const fx = Math.cos(headingRad);
  const fz = Math.sin(headingRad);
  drawLine3D(
    ctx,
    basis,
    w,
    h,
    fovScale,
    { x: posX + fx * 0.35, y: baseY + 0.03, z: posZ + fz * 0.35 },
    { x: posX + fx * 1.15, y: baseY + 0.03, z: posZ + fz * 1.15 },
    ringColor,
    2.4,
    false,
    0.92
  );

  // Optional 0.9m x 1.2m Server-Lift / Rack-Dolly Cart pushed in front of engineer
  if (carryingDolly) {
    const dollyX = posX + fx * 1.15;
    const dollyZ = posZ + fz * 1.15;
    drawBoxes3D(ctx, basis, w, h, fovScale, [
      {
        id: 'avatar-dolly',
        center: { x: dollyX, y: baseY + 0.55, z: dollyZ },
        size: { x: 0.9, y: 1.1, z: 1.2 },
        baseColor: '#64748B',
        edgeColor: '#1E293B',
        opacity: 0.86,
        label: 'Rack Dolly (0.9×1.2m)',
        labelPriority: 115,
        failed: pinchSeverity === 'red',
      },
    ]);
  }

  // 2. Project exact 1.83m (6-ft) vertical height from boots (baseY) to top of helmet (baseY + 1.83m)!
  const pFeet = projectPoint3D({ x: posX, y: baseY, z: posZ }, basis, w, h, fovScale);
  const pHeadTop = projectPoint3D({ x: posX, y: baseY + 1.83, z: posZ }, basis, w, h, fovScale);
  if (!pFeet.visible || !pHeadTop.visible) return;

  const figH = Math.max(24, pFeet.sy - pHeadTop.sy);
  const u = figH / 183; // exact screen pixels per cm of the 183 cm (6-ft) engineer!
  const cx = pFeet.sx;
  const footY = pFeet.sy;

  // Determine whether camera sees engineer's Back, Front, or Side Profile
  const toCamX = basis.eye.x - posX;
  const toCamZ = basis.eye.z - posZ;
  const toCamLen = Math.hypot(toCamX, toCamZ) || 1;
  const facingDot = (fx * toCamX + fz * toCamZ) / toCamLen; // > 0.25 = Front view, < -0.25 = Back view
  const isFrontView = facingDot > 0.2;
  const isSideView = Math.abs(facingDot) <= 0.35;
  const bodyWidthScale = isSideView ? 0.62 : 1.0;
  const stride = Math.sin(stridePhase) * 3.5 * u;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Ground contact shadow beneath boots
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx, footY + 1 * u, 20 * u * bodyWidthScale, 5.5 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  // --- LEGS & SAFETY BOOTS (0 cm -> 86 cm) ---
  const hipY = footY - 88 * u;
  const kneeY = footY - 46 * u;
  const legSpread = 9 * u * bodyWidthScale;

  // Left & Right Navy Work Trousers
  const drawLeg = (side: -1 | 1, stepOffset: number) => {
    const hipX = cx + side * legSpread * 0.85;
    const kneeX = cx + side * legSpread + stepOffset * 0.4;
    const ankleX = cx + side * legSpread * 1.05 + stepOffset;
    const ankleY = footY - 7 * u - Math.max(0, -stepOffset * 0.25);

    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = Math.max(3, 11.5 * u * Math.max(0.75, bodyWidthScale));
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(ankleX, ankleY);
    ctx.stroke();

    // Subtle trouser crease highlight
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.2, 3.2 * u);
    ctx.beginPath();
    ctx.moveTo(hipX - side * 1.5 * u, hipY + 4 * u);
    ctx.lineTo(ankleX - side * 1.2 * u, ankleY - 4 * u);
    ctx.stroke();

    // Safety work boot
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(ankleX + (isSideView ? 4 * u : side * 2 * u), footY - 3.5 * u, 7.5 * u, 4.2 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  drawLeg(-1, -stride);
  drawLeg(1, stride);

  // --- TORSO: COLLARED SHIRT + HIGH-VISIBILITY ENGINEER SAFETY VEST (86 cm -> 148 cm) ---
  const shoulderY = footY - 146 * u;
  const waistY = footY - 90 * u;
  const halfShoulder = 22 * u * bodyWidthScale;
  const halfWaist = 16 * u * bodyWidthScale;

  // Base dark navy shirt / sleeves
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(cx - halfShoulder, shoulderY + 4 * u);
  ctx.quadraticCurveTo(cx, shoulderY - 3 * u, cx + halfShoulder, shoulderY + 4 * u);
  ctx.lineTo(cx + halfWaist, waistY + 4 * u);
  ctx.lineTo(cx - halfWaist, waistY + 4 * u);
  ctx.closePath();
  ctx.fill();

  // High-visibility safety vest body (warm safety amber/orange)
  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = Math.max(1, 1.4 * u);
  ctx.beginPath();
  ctx.moveTo(cx - halfShoulder * 0.86, shoulderY + 2 * u);
  ctx.lineTo(cx + halfShoulder * 0.86, shoulderY + 2 * u);
  ctx.lineTo(cx + halfWaist * 1.02, waistY + 2 * u);
  ctx.lineTo(cx - halfWaist * 1.02, waistY + 2 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Retro-reflective silver safety vest bands (dual horizontal + dual vertical stripes!)
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(cx - halfWaist * 0.98, waistY - 12 * u, halfWaist * 1.96, 4.5 * u);
  ctx.fillRect(cx - halfWaist * 0.96, waistY - 24 * u, halfWaist * 1.92, 4.5 * u);
  ctx.fillRect(cx - halfShoulder * 0.54, shoulderY + 4 * u, 4.2 * u * bodyWidthScale, 36 * u);
  ctx.fillRect(cx + halfShoulder * 0.54 - 4.2 * u * bodyWidthScale, shoulderY + 4 * u, 4.2 * u * bodyWidthScale, 36 * u);

  // Front zipper / collar detail if facing camera
  if (isFrontView) {
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = Math.max(1, 1.5 * u);
    ctx.beginPath();
    ctx.moveTo(cx, shoulderY + 7 * u);
    ctx.lineTo(cx, waistY + 2 * u);
    ctx.stroke();
  }

  // --- ARTICULATED ARMS & ENGINEERING TABLET ---
  const drawArm = (side: -1 | 1, holdingTablet: boolean) => {
    const shX = cx + side * (halfShoulder * 0.95);
    const shY = shoulderY + 7 * u;
    const elbX = shX + side * 6 * u * bodyWidthScale;
    const elbY = shY + 24 * u;
    const handX = holdingTablet ? cx + side * 9 * u * bodyWidthScale : elbX + side * 2 * u;
    const handY = holdingTablet ? elbY + 8 * u : elbY + 22 * u;

    // Shirt sleeve
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(2.4, 8.2 * u * Math.max(0.75, bodyWidthScale));
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elbX, elbY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Hand
    ctx.fillStyle = '#D99B72';
    ctx.beginPath();
    ctx.arc(handX, handY, Math.max(2, 4.2 * u), 0, Math.PI * 2);
    ctx.fill();

    // Site-survey tablet / clipboard in right hand!
    if (holdingTablet) {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(handX - 5 * u, handY - 7 * u, 13 * u, 10 * u);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(handX - 3.5 * u, handY - 5.5 * u, 10 * u, 7 * u);
    }
  };
  drawArm(-1, false);
  drawArm(1, true);

  // --- NECK, SCULPTED HEAD & ENGINEER HARD-HAT (148 cm -> 183 cm) ---
  const neckY = footY - 151 * u;
  ctx.fillStyle = '#D99B72';
  ctx.fillRect(cx - 4.5 * u, neckY - 4 * u, 9 * u, 9 * u);

  const headCy = footY - 165 * u;
  const headRx = 10.5 * u * Math.max(0.85, bodyWidthScale);
  const headRy = 12.2 * u;
  ctx.fillStyle = isFrontView ? '#D99B72' : '#27272A';
  ctx.beginPath();
  ctx.ellipse(cx, headCy, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle face details in front view / hair back contour in rear view
  if (isFrontView) {
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(cx - 3.5 * u, headCy - 1 * u, Math.max(1, 1.4 * u), 0, Math.PI * 2);
    ctx.arc(cx + 3.5 * u, headCy - 1 * u, Math.max(1, 1.4 * u), 0, Math.PI * 2);
    ctx.fill();
  }

  // Contoured White/Ivory Safety Hard-Hat (exact top at footY - 183*u = 6 ft!)
  const hatBaseY = footY - 170 * u;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = Math.max(1, 1.3 * u);
  ctx.beginPath();
  ctx.ellipse(cx, hatBaseY, headRx * 1.18, 12.8 * u, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hard-hat brim & safety stripe
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.ellipse(cx, hatBaseY + 0.5 * u, headRx * 1.42, 2.8 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#D8522B';
  ctx.fillRect(cx - 2.2 * u, footY - 182.5 * u, 4.4 * u, 11.5 * u);

  // Clean height callout tag floated slightly above hard-hat
  const lbl = '6ft (1.83m) Engineer';
  const fSize = Math.max(9, Math.min(11, 10));
  ctx.font = `700 ${fSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const tw = ctx.measureText(lbl).width;
  const tagY = footY - 196 * u;
  ctx.fillStyle = pinchSeverity === 'red' ? 'rgba(185, 28, 28, 0.94)' : 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(cx - tw * 0.5 - 5, tagY - 7, tw + 10, 15);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lbl, cx, tagY + 0.5);

  ctx.restore();
}

export function hitTestProjectedBoxes(
  hitBoxes: ProjectedHitBox[],
  x: number,
  y: number
): string | null {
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
