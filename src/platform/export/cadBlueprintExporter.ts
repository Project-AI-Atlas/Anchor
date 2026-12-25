import type { DealBrandingAndIdentity } from '../../workflow/dealBrandingAndRosterStore';

export interface CadLegendEntry {
  label: string;
  color: string;
  dashed?: boolean;
  shape?: 'box' | 'line' | 'frame';
}

export interface CadBlueprintMetadata {
  drawingNumber: string;
  drawingTitle: string;
  drawingSubtitle: string;
  wbsCode: string;
  clientName: string;
  siteLabel: string;
  modeLabel: string;
  scaleLabel: string;
  statusStamp: 'PROVISIONAL' | 'LOCKED';
  keyMetricsLine1: string;
  keyMetricsLine2: string;
  annotations?: string[];
  legendItems: CadLegendEntry[];
  branding?: DealBrandingAndIdentity;
  filenameSlug: string;
}

const SHEET_W = 3840;
const SHEET_H = 2160;
const OUTER_PAD = 64;
const INNER_PAD = 112;
const HEADER_H = 116;
const FOOTER_H = 310;

function escapeXml(str: string): string {
  return str
    .split('&').join('&amp;')
    .split('<').join('&lt;')
    .split('>').join('&gt;')
    .split('"').join('&quot;')
    .split("'").join('&apos;');
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function serializeSvgToDataUrl(svgEl: SVGSVGElement): {
  dataUrl: string;
  width: number;
  height: number;
  innerMarkup: string;
  viewBox: string;
} {
  const vbAttr = svgEl.getAttribute('viewBox');
  let w = Number(svgEl.getAttribute('width')) || svgEl.clientWidth || 1200;
  let h = Number(svgEl.getAttribute('height')) || svgEl.clientHeight || 720;
  if (vbAttr) {
    const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      w = parts[2];
      h = parts[3];
    }
  }
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  const xml = new XMLSerializer().serializeToString(clone);
  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  return {
    dataUrl: encoded,
    width: w,
    height: h,
    innerMarkup: clone.innerHTML,
    viewBox: clone.getAttribute('viewBox') || `0 0 ${w} ${h}`,
  };
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function formatDateIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildCadVectorSvgSheet(params: {
  sourceSvg: SVGSVGElement;
  meta: CadBlueprintMetadata;
}): string {
  const { sourceSvg, meta } = params;
  const ser = serializeSvgToDataUrl(sourceSvg);
  const b = meta.branding;
  const dateStr = formatDateIso();

  const contentX = INNER_PAD + 28;
  const contentY = INNER_PAD + HEADER_H + 22;
  const contentW = SHEET_W - (INNER_PAD + 28) * 2;
  const contentH = SHEET_H - contentY - (INNER_PAD + FOOTER_H + 26);

  const fitScale = Math.min(contentW / Math.max(1, ser.width), contentH / Math.max(1, ser.height));
  const drawW = ser.width * fitScale;
  const drawH = ser.height * fitScale;
  const drawX = contentX + (contentW - drawW) * 0.5;
  const drawY = contentY + (contentH - drawH) * 0.5;

  const colLabels = ['1', '2', '3', '4', '5', '6'];
  const rowLabels = ['A', 'B', 'C', 'D'];
  const colSpan = (SHEET_W - INNER_PAD * 2) / colLabels.length;
  const rowSpan = (SHEET_H - INNER_PAD * 2) / rowLabels.length;

  const zoneTicksSvg = [
    ...colLabels.map((lbl, idx) => {
      const tx = INNER_PAD + colSpan * (idx + 0.5);
      const sepX = INNER_PAD + colSpan * idx;
      return `
        ${idx > 0 ? `<line x1="${sepX}" y1="${OUTER_PAD}" x2="${sepX}" y2="${INNER_PAD}" stroke="#0F172A" stroke-width="2" />` : ''}
        ${idx > 0 ? `<line x1="${sepX}" y1="${SHEET_H - INNER_PAD}" x2="${sepX}" y2="${SHEET_H - OUTER_PAD}" stroke="#0F172A" stroke-width="2" />` : ''}
        <text x="${tx}" y="${OUTER_PAD + 32}" text-anchor="middle" font-family="monospace" font-size="24" font-weight="700" fill="#334155">${lbl}</text>
        <text x="${tx}" y="${SHEET_H - OUTER_PAD - 16}" text-anchor="middle" font-family="monospace" font-size="24" font-weight="700" fill="#334155">${lbl}</text>
      `;
    }),
    ...rowLabels.map((lbl, idx) => {
      const ty = INNER_PAD + rowSpan * (idx + 0.5) + 8;
      const sepY = INNER_PAD + rowSpan * idx;
      return `
        ${idx > 0 ? `<line x1="${OUTER_PAD}" y1="${sepY}" x2="${INNER_PAD}" y2="${sepY}" stroke="#0F172A" stroke-width="2" />` : ''}
        ${idx > 0 ? `<line x1="${SHEET_W - INNER_PAD}" y1="${sepY}" x2="${SHEET_W - OUTER_PAD}" y2="${sepY}" stroke="#0F172A" stroke-width="2" />` : ''}
        <text x="${OUTER_PAD + 24}" y="${ty}" text-anchor="middle" font-family="monospace" font-size="24" font-weight="700" fill="#334155">${lbl}</text>
        <text x="${SHEET_W - OUTER_PAD - 24}" y="${ty}" text-anchor="middle" font-family="monospace" font-size="24" font-weight="700" fill="#334155">${lbl}</text>
      `;
    }),
  ].join('\n');

  const footerTop = SHEET_H - INNER_PAD - FOOTER_H;
  const legendW = 1480;
  const titleX = INNER_PAD + legendW;
  const titleW = SHEET_W - INNER_PAD - titleX;

  const legendRowsSvg = meta.legendItems
    .slice(0, 10)
    .map((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const lx = INNER_PAD + 34 + col * 710;
      const ly = footerTop + 76 + row * 44;
      const swatch =
        item.shape === 'line'
          ? `<line x1="${lx}" y1="${ly}" x2="${lx + 42}" y2="${ly}" stroke="${item.color}" stroke-width="6" ${item.dashed ? 'stroke-dasharray="10 6"' : ''} />`
          : item.shape === 'frame'
            ? `<rect x="${lx}" y="${ly - 13}" width="42" height="24" rx="4" fill="none" stroke="${item.color}" stroke-width="4" stroke-dasharray="6 4" />`
            : `<rect x="${lx}" y="${ly - 13}" width="42" height="24" rx="4" fill="${item.color}" fill-opacity="0.22" stroke="${item.color}" stroke-width="3.5" />`;
      return `${swatch}<text x="${lx + 56}" y="${ly + 6}" font-family="monospace" font-size="22" font-weight="600" fill="#1E293B">${escapeXml(item.label)}</text>`;
    })
    .join('\n');

  const ourLogoSvg = b?.ourLogoDataUrl
    ? `<image href="${b.ourLogoDataUrl}" x="${titleX + 26}" y="${footerTop + 18}" width="210" height="72" preserveAspectRatio="xMinYMid meet" />`
    : `<text x="${titleX + 26}" y="${footerTop + 62}" font-family="sans-serif" font-size="28" font-weight="800" fill="#002870">${escapeXml(b?.ourCompanyName || 'ANCHOR ARCHITECTURE')}</text>`;

  const clientLogoSvg = b?.clientLogoDataUrl
    ? `<image href="${b.clientLogoDataUrl}" x="${titleX + titleW - 246}" y="${footerTop + 18}" width="220" height="72" preserveAspectRatio="xMaxYMid meet" />`
    : `<text x="${titleX + titleW - 26}" y="${footerTop + 62}" text-anchor="end" font-family="sans-serif" font-size="26" font-weight="700" fill="#D8522B">${escapeXml(b?.clientDisplayName || meta.clientName)}</text>`;

  const statusColor = meta.statusStamp === 'LOCKED' ? '#15803D' : '#D97706';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET_W}" height="${SHEET_H}" viewBox="0 0 ${SHEET_W} ${SHEET_H}">
  <rect width="${SHEET_W}" height="${SHEET_H}" fill="#FFFFFF" />
  <rect x="${OUTER_PAD}" y="${OUTER_PAD}" width="${SHEET_W - OUTER_PAD * 2}" height="${SHEET_H - OUTER_PAD * 2}" fill="none" stroke="#0F172A" stroke-width="4" />
  <rect x="${INNER_PAD}" y="${INNER_PAD}" width="${SHEET_W - INNER_PAD * 2}" height="${SHEET_H - INNER_PAD * 2}" fill="none" stroke="#0F172A" stroke-width="3" />
  ${zoneTicksSvg}

  <rect x="${INNER_PAD}" y="${INNER_PAD}" width="${SHEET_W - INNER_PAD * 2}" height="${HEADER_H}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2" />
  <rect x="${INNER_PAD}" y="${INNER_PAD}" width="16" height="${HEADER_H}" fill="#FF5539" />
  <text x="${INNER_PAD + 42}" y="${INNER_PAD + 50}" font-family="sans-serif" font-size="36" font-weight="800" fill="#002870">${escapeXml(meta.drawingNumber)} — ${escapeXml(meta.drawingTitle)}</text>
  <text x="${INNER_PAD + 42}" y="${INNER_PAD + 90}" font-family="monospace" font-size="22" fill="#334155">${escapeXml(meta.drawingSubtitle)} · ${escapeXml(meta.modeLabel)}</text>
  <rect x="${SHEET_W - INNER_PAD - 310}" y="${INNER_PAD + 26}" width="276" height="62" rx="8" fill="#FFFFFF" stroke="${statusColor}" stroke-width="4" />
  <text x="${SHEET_W - INNER_PAD - 172}" y="${INNER_PAD + 66}" text-anchor="middle" font-family="monospace" font-size="28" font-weight="800" fill="${statusColor}">${meta.statusStamp}</text>

  <svg x="${drawX.toFixed(1)}" y="${drawY.toFixed(1)}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" viewBox="${escapeXml(ser.viewBox)}" preserveAspectRatio="xMidYMid meet">
    ${ser.innerMarkup}
  </svg>

  <rect x="${INNER_PAD}" y="${footerTop}" width="${legendW}" height="${FOOTER_H}" fill="#FAF8F3" stroke="#0F172A" stroke-width="2.5" />
  <text x="${INNER_PAD + 34}" y="${footerTop + 38}" font-family="monospace" font-size="22" font-weight="800" fill="#002870">LEGEND &amp; VISUAL KEY (${escapeXml(meta.wbsCode)})</text>
  ${legendRowsSvg}

  <rect x="${titleX}" y="${footerTop}" width="${titleW}" height="${FOOTER_H}" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.5" />
  <line x1="${titleX}" y1="${footerTop + 104}" x2="${titleX + titleW}" y2="${footerTop + 104}" stroke="#CBD5E1" stroke-width="2" />
  <line x1="${titleX}" y1="${footerTop + 212}" x2="${titleX + titleW}" y2="${footerTop + 212}" stroke="#CBD5E1" stroke-width="2" />
  ${ourLogoSvg}
  ${clientLogoSvg}

  <text x="${titleX + 28}" y="${footerTop + 144}" font-family="sans-serif" font-size="26" font-weight="700" fill="#0F172A">PROJECT: ${escapeXml(b?.clientDisplayName || meta.clientName)}  ·  SITE: ${escapeXml(meta.siteLabel)}</text>
  <text x="${titleX + 28}" y="${footerTop + 186}" font-family="monospace" font-size="21" font-weight="600" fill="#334155">${escapeXml(meta.keyMetricsLine1)}  |  ${escapeXml(meta.keyMetricsLine2)}</text>

  <text x="${titleX + 28}" y="${footerTop + 252}" font-family="monospace" font-size="20" fill="#334155">REF: ${escapeXml(b?.rfpRefNumber || 'RFP-AI-2026-01')}  ·  SCALE: ${escapeXml(meta.scaleLabel)}  ·  VER: ${escapeXml(b?.documentVersion || 'v0.1')}  ·  DATE: ${dateStr}</text>
  <text x="${titleX + 28}" y="${footerTop + 288}" font-family="monospace" font-size="19" font-weight="700" fill="#64748B">PREPARED BY: ${escapeXml(b?.preparedByAuthor || 'Solutions Architecture')}  ·  ${escapeXml(b?.confidentialityStamp || 'CONFIDENTIAL')}</text>
</svg>`;
}

export async function composeCadSheetCanvas4K(params: {
  sourceSvg?: SVGSVGElement | null;
  sourceCanvas?: HTMLCanvasElement | null;
  meta: CadBlueprintMetadata;
}): Promise<HTMLCanvasElement> {
  const { sourceSvg, sourceCanvas, meta } = params;
  const out = document.createElement('canvas');
  out.width = SHEET_W;
  out.height = SHEET_H;
  const ctx = out.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 4K offscreen canvas.');
  }

  const b = meta.branding;
  const dateStr = formatDateIso();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, SHEET_W, SHEET_H);

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(OUTER_PAD, OUTER_PAD, SHEET_W - OUTER_PAD * 2, SHEET_H - OUTER_PAD * 2);
  ctx.lineWidth = 3;
  ctx.strokeRect(INNER_PAD, INNER_PAD, SHEET_W - INNER_PAD * 2, SHEET_H - INNER_PAD * 2);

  const colLabels = ['1', '2', '3', '4', '5', '6'];
  const rowLabels = ['A', 'B', 'C', 'D'];
  const colSpan = (SHEET_W - INNER_PAD * 2) / colLabels.length;
  const rowSpan = (SHEET_H - INNER_PAD * 2) / rowLabels.length;
  ctx.fillStyle = '#334155';
  ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2;

  colLabels.forEach((lbl, idx) => {
    const tx = INNER_PAD + colSpan * (idx + 0.5);
    const sx = INNER_PAD + colSpan * idx;
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(sx, OUTER_PAD);
      ctx.lineTo(sx, INNER_PAD);
      ctx.moveTo(sx, SHEET_H - INNER_PAD);
      ctx.lineTo(sx, SHEET_H - OUTER_PAD);
      ctx.stroke();
    }
    ctx.fillText(lbl, tx, (OUTER_PAD + INNER_PAD) * 0.5);
    ctx.fillText(lbl, tx, SHEET_H - (OUTER_PAD + INNER_PAD) * 0.5);
  });

  rowLabels.forEach((lbl, idx) => {
    const ty = INNER_PAD + rowSpan * (idx + 0.5);
    const sy = INNER_PAD + rowSpan * idx;
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(OUTER_PAD, sy);
      ctx.lineTo(INNER_PAD, sy);
      ctx.moveTo(SHEET_W - INNER_PAD, sy);
      ctx.lineTo(SHEET_W - OUTER_PAD, sy);
      ctx.stroke();
    }
    ctx.fillText(lbl, (OUTER_PAD + INNER_PAD) * 0.5, ty);
    ctx.fillText(lbl, SHEET_W - (OUTER_PAD + INNER_PAD) * 0.5, ty);
  });

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(INNER_PAD, INNER_PAD, SHEET_W - INNER_PAD * 2, HEADER_H);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(INNER_PAD, INNER_PAD, SHEET_W - INNER_PAD * 2, HEADER_H);
  ctx.fillStyle = '#FF5539';
  ctx.fillRect(INNER_PAD, INNER_PAD, 16, HEADER_H);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#002870';
  ctx.font = '800 36px system-ui, -apple-system, Roboto, sans-serif';
  ctx.fillText(`${meta.drawingNumber} — ${meta.drawingTitle}`, INNER_PAD + 42, INNER_PAD + 52);

  ctx.fillStyle = '#334155';
  ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${meta.drawingSubtitle} · ${meta.modeLabel}`, INNER_PAD + 42, INNER_PAD + 92);

  const statusColor = meta.statusStamp === 'LOCKED' ? '#15803D' : '#D97706';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(SHEET_W - INNER_PAD - 310, INNER_PAD + 24, 276, 64);
  ctx.strokeStyle = statusColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(SHEET_W - INNER_PAD - 310, INNER_PAD + 24, 276, 64);
  ctx.fillStyle = statusColor;
  ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.statusStamp, SHEET_W - INNER_PAD - 172, INNER_PAD + 56);

  const contentX = INNER_PAD + 28;
  const contentY = INNER_PAD + HEADER_H + 22;
  const contentW = SHEET_W - (INNER_PAD + 28) * 2;
  const contentH = SHEET_H - contentY - (INNER_PAD + FOOTER_H + 26);

  ctx.fillStyle = '#FAF8F3';
  ctx.fillRect(contentX, contentY, contentW, contentH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(contentX, contentY, contentW, contentH);

  if (sourceSvg) {
    const ser = serializeSvgToDataUrl(sourceSvg);
    const img = await loadImageElement(ser.dataUrl);
    const scale = Math.min((contentW - 36) / Math.max(1, ser.width), (contentH - 36) / Math.max(1, ser.height));
    const dw = ser.width * scale;
    const dh = ser.height * scale;
    const dx = contentX + (contentW - dw) * 0.5;
    const dy = contentY + (contentH - dh) * 0.5;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else if (sourceCanvas) {
    const sw = Math.max(1, sourceCanvas.width);
    const sh = Math.max(1, sourceCanvas.height);
    const scale = Math.min((contentW - 24) / sw, (contentH - 24) / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = contentX + (contentW - dw) * 0.5;
    const dy = contentY + (contentH - dh) * 0.5;
    ctx.drawImage(sourceCanvas, dx, dy, dw, dh);
  }

  if (meta.annotations && meta.annotations.length > 0) {
    const noteText = meta.annotations.join('   ·   ');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillRect(contentX + 12, contentY + contentH - 46, contentW - 24, 36);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(contentX + 12, contentY + contentH - 46, contentW - 24, 36);
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 19px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(noteText.slice(0, 190), contentX + 26, contentY + contentH - 28);
  }

  const footerTop = SHEET_H - INNER_PAD - FOOTER_H;
  const legendW = 1480;
  const titleX = INNER_PAD + legendW;
  const titleW = SHEET_W - INNER_PAD - titleX;

  ctx.fillStyle = '#FAF8F3';
  ctx.fillRect(INNER_PAD, footerTop, legendW, FOOTER_H);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(INNER_PAD, footerTop, legendW, FOOTER_H);

  ctx.fillStyle = '#002870';
  ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LEGEND & VISUAL KEY (${meta.wbsCode})`, INNER_PAD + 34, footerTop + 38);

  meta.legendItems.slice(0, 10).forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const lx = INNER_PAD + 34 + col * 710;
    const ly = footerTop + 78 + row * 44;

    ctx.save();
    if (item.shape === 'line') {
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 6;
      if (item.dashed) ctx.setLineDash([12, 6]);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 42, ly);
      ctx.stroke();
    } else if (item.shape === 'frame') {
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 4]);
      ctx.strokeRect(lx, ly - 13, 42, 24);
    } else {
      ctx.fillStyle = item.color;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(lx, ly - 13, 42, 24);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(lx, ly - 13, 42, 24);
    }
    ctx.restore();

    ctx.fillStyle = '#1E293B';
    ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, lx + 56, ly);
  });

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(titleX, footerTop, titleW, FOOTER_H);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(titleX, footerTop, titleW, FOOTER_H);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(titleX, footerTop + 104);
  ctx.lineTo(titleX + titleW, footerTop + 104);
  ctx.moveTo(titleX, footerTop + 212);
  ctx.lineTo(titleX + titleW, footerTop + 212);
  ctx.stroke();

  if (b?.ourLogoDataUrl) {
    try {
      const img = await loadImageElement(b.ourLogoDataUrl);
      const s = Math.min(220 / Math.max(1, img.width), 74 / Math.max(1, img.height));
      ctx.drawImage(img, titleX + 28, footerTop + 15 + (74 - img.height * s) * 0.5, img.width * s, img.height * s);
    } catch {
      ctx.fillStyle = '#002870';
      ctx.font = '800 28px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(b?.ourCompanyName || 'ANCHOR ARCHITECTURE', titleX + 28, footerTop + 52);
    }
  } else {
    ctx.fillStyle = '#002870';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(b?.ourCompanyName || 'ANCHOR ARCHITECTURE', titleX + 28, footerTop + 52);
  }

  if (b?.clientLogoDataUrl) {
    try {
      const img = await loadImageElement(b.clientLogoDataUrl);
      const s = Math.min(220 / Math.max(1, img.width), 74 / Math.max(1, img.height));
      const dw = img.width * s;
      const dh = img.height * s;
      ctx.drawImage(img, titleX + titleW - 28 - dw, footerTop + 15 + (74 - dh) * 0.5, dw, dh);
    } catch {
      ctx.fillStyle = '#D8522B';
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(b?.clientDisplayName || meta.clientName, titleX + titleW - 28, footerTop + 52);
    }
  } else {
    ctx.fillStyle = '#D8522B';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(b?.clientDisplayName || meta.clientName, titleX + titleW - 28, footerTop + 52);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 26px system-ui, -apple-system, Roboto, sans-serif';
  ctx.fillText(
    `PROJECT: ${b?.clientDisplayName || meta.clientName}   ·   SITE: ${meta.siteLabel}`,
    titleX + 28,
    footerTop + 146
  );
  ctx.fillStyle = '#334155';
  ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${meta.keyMetricsLine1}   |   ${meta.keyMetricsLine2}`, titleX + 28, footerTop + 188);

  ctx.fillStyle = '#334155';
  ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `REF: ${b?.rfpRefNumber || 'RFP-AI-2026-01'}   ·   SCALE: ${meta.scaleLabel}   ·   VER: ${b?.documentVersion || 'v0.1'}   ·   DATE: ${dateStr}`,
    titleX + 28,
    footerTop + 252
  );
  ctx.fillStyle = '#64748B';
  ctx.font = '700 19px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `PREPARED BY: ${b?.preparedByAuthor || 'Solutions Architecture'}   ·   ${b?.confidentialityStamp || 'CONFIDENTIAL'}`,
    titleX + 28,
    footerTop + 288
  );

  return out;
}

export async function downloadCadBlueprintPng4K(params: {
  sourceSvg?: SVGSVGElement | null;
  sourceCanvas?: HTMLCanvasElement | null;
  meta: CadBlueprintMetadata;
}): Promise<void> {
  const canvas = await composeCadSheetCanvas4K(params);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG encoding failed.');
  const safeSlug = params.meta.filenameSlug.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();
  triggerBrowserDownload(blob, `${safeSlug}_4k_cad.png`);
}

export function downloadCadBlueprintVectorSvg(params: {
  sourceSvg: SVGSVGElement;
  meta: CadBlueprintMetadata;
}): void {
  const svgStr = buildCadVectorSvgSheet(params);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const safeSlug = params.meta.filenameSlug.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();
  triggerBrowserDownload(blob, `${safeSlug}_cad_vector.svg`);
}
