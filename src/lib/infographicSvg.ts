import { getCellColorHex } from './scoring';
import {
  INDICATOR_MAP,
  type HeatmapMatrix,
  type HeatmapParams,
  type HeatmapThemeId,
  type TakeawaysBundle,
} from './types';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(str: string, maxChars: number): string {
  if (str.length <= maxChars) return str;
  return `${str.slice(0, maxChars - 1)}…`;
}

interface ThemeTokens {
  canvasBg: string;
  panelBg: string;
  gridLine: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  border: string;
  badgeBg: string;
}

function getThemeTokens(theme: HeatmapThemeId): ThemeTokens {
  if (theme === 'obsidian_slate') {
    return {
      canvasBg: '#0b1120',
      panelBg: '#111827',
      gridLine: '#1e293b',
      inkPrimary: '#f8fafc',
      inkSecondary: '#cbd5e1',
      inkMuted: '#94a3b8',
      accent: '#60a5fa',
      border: '#273549',
      badgeBg: '#1e293b',
    };
  }
  if (theme === 'cobalt_ledger') {
    return {
      canvasBg: '#f8fafc',
      panelBg: '#ffffff',
      gridLine: '#e2e8f0',
      inkPrimary: '#0f172a',
      inkSecondary: '#334155',
      inkMuted: '#64748b',
      accent: '#1d4ed8',
      border: '#cbd5e1',
      badgeBg: '#eff6ff',
    };
  }
  return {
    canvasBg: '#fcfcfd',
    panelBg: '#ffffff',
    gridLine: '#edf2f7',
    inkPrimary: '#0f172a',
    inkSecondary: '#334155',
    inkMuted: '#64748b',
    accent: '#0f4c81',
    border: '#dbe3ec',
    badgeBg: '#f1f5f9',
  };
}

export function renderInfographicSvg(opts: {
  params: HeatmapParams;
  matrix: HeatmapMatrix;
  takeaways: TakeawaysBundle;
  slug: string;
}): string {
  const { params, matrix, takeaways, slug } = opts;
  const isPortrait = params.format === 'portrait';
  const width = isPortrait ? 1080 : 1200;
  const height = isPortrait ? 1350 : 627;
  const t = getThemeTokens(params.theme);

  const padX = isPortrait ? 56 : 48;
  const headerY = isPortrait ? 54 : 42;
  const indicators = matrix.indicators;
  const rows = matrix.rows.slice(0, isPortrait ? 6 : 5);

  const titleText = escapeXml(truncate(takeaways.headline || `${params.roleQuery} Hiring Signals`, isPortrait ? 50 : 62));
  const subtitleText = escapeXml(
    truncate(
      `${params.industry} · ${params.workMode === 'all' ? 'All Work Modes' : params.workMode.toUpperCase()} · n=${matrix.totalSampleSize} postings (${matrix.overallConfidence} confidence)`,
      isPortrait ? 72 : 90,
    ),
  );

  // Subtle architectural grid lines
  const gridLines: string[] = [];
  for (let gx = 0; gx <= width; gx += 60) {
    gridLines.push(`<line x1="${gx}" y1="0" x2="${gx}" y2="${height}" stroke="${t.gridLine}" stroke-width="1" opacity="0.55" />`);
  }
  for (let gy = 0; gy <= height; gy += 60) {
    gridLines.push(`<line x1="0" y1="${gy}" x2="${width}" y2="${gy}" stroke="${t.gridLine}" stroke-width="1" opacity="0.55" />`);
  }

  // Matrix bounding box
  const matrixTop = isPortrait ? 186 : 138;
  const labelColWidth = isPortrait ? 190 : 185;
  const matrixWidth = width - padX * 2;
  const colGap = 8;
  const colCount = Math.max(1, indicators.length);
  const colWidth = Math.floor((matrixWidth - labelColWidth - colGap * (colCount - 1)) / colCount);
  const colHeaderHeight = 44;
  const rowHeight = isPortrait ? 92 : 60;
  const rowGap = isPortrait ? 12 : 8;

  // Column Headers
  const colHeadersSvg = indicators
    .map((indId, idx) => {
      const meta = INDICATOR_MAP[indId];
      const x = padX + labelColWidth + idx * (colWidth + colGap);
      const polarityTag =
        meta.polarity === 'higher_worse' ? 'Lower better' : meta.polarity === 'higher_better' ? 'Higher better' : 'Distribution';
      return `
        <g>
          <text x="${x + colWidth / 2}" y="${matrixTop + 16}" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="${isPortrait ? 13 : 12}" font-weight="700" fill="${t.inkPrimary}">${escapeXml(truncate(meta.shortLabel, 14))}</text>
          <text x="${x + colWidth / 2}" y="${matrixTop + 34}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" fill="${t.inkMuted}">${escapeXml(polarityTag)}</text>
        </g>
      `;
    })
    .join('');

  // Rows + Cells
  const rowsSvg = rows
    .map((row, rIdx) => {
      const y = matrixTop + colHeaderHeight + rIdx * (rowHeight + rowGap);
      const lowWarn = row.sampleSize < 5 ? ' (! low n)' : '';
      const rowLabel = `
        <g>
          <rect x="${padX}" y="${y}" width="${labelColWidth - 12}" height="${rowHeight}" rx="8" fill="${t.panelBg}" stroke="${t.border}" stroke-width="1" />
          <text x="${padX + 14}" y="${y + (isPortrait ? 38 : 26)}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="${isPortrait ? 16 : 14}" font-weight="700" fill="${t.inkPrimary}">${escapeXml(truncate(row.label, 18))}</text>
          <text x="${padX + 14}" y="${y + (isPortrait ? 60 : 44)}" font-family="IBM Plex Mono, monospace" font-size="11" fill="${t.inkMuted}">n=${row.sampleSize}${escapeXml(lowWarn)}</text>
        </g>
      `;

      const cellsSvg = row.cells
        .map((cell, cIdx) => {
          const cx = padX + labelColWidth + cIdx * (colWidth + colGap);
          const color = getCellColorHex(cell.indicatorId, cell.intensity, params.theme);
          const warnBadge = cell.lowSampleWarning
            ? `<text x="${cx + colWidth - 8}" y="${y + 16}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10" font-weight="700" fill="${color.text}">!</text>`
            : '';
          return `
            <g>
              <rect x="${cx}" y="${y}" width="${colWidth}" height="${rowHeight}" rx="8" fill="${color.bg}" stroke="${color.border}" stroke-width="1" />
              <text x="${cx + colWidth / 2}" y="${y + (isPortrait ? 52 : 36)}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="${isPortrait ? 22 : 18}" font-weight="600" fill="${color.text}">${escapeXml(cell.displayValue)}</text>
              ${warnBadge}
            </g>
          `;
        })
        .join('');

      return rowLabel + cellsSvg;
    })
    .join('');

  const matrixBottom = matrixTop + colHeaderHeight + rows.length * (rowHeight + rowGap);

  // Takeaways section (extra prominent in Portrait, compact strip in Landscape)
  let takeawaysSvg = '';
  if (isPortrait) {
    const tTop = Math.max(matrixBottom + 28, 860);
    const items = takeaways.takeaways
      .map((line, i) => {
        const iy = tTop + 44 + i * 74;
        return `
          <g>
            <rect x="${padX}" y="${iy - 22}" width="${matrixWidth}" height="62" rx="10" fill="${t.panelBg}" stroke="${t.border}" stroke-width="1" />
            <text x="${padX + 18}" y="${iy + 14}" font-family="IBM Plex Mono, monospace" font-size="13" font-weight="600" fill="${t.accent}">0${i + 1}</text>
            <text x="${padX + 54}" y="${iy + 14}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="15" font-weight="500" fill="${t.inkPrimary}">${escapeXml(truncate(line, 92))}</text>
          </g>
        `;
      })
      .join('');
    takeawaysSvg = `
      <text x="${padX}" y="${tTop + 12}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="16" font-weight="700" fill="${t.inkPrimary}">Key Signal Takeaways</text>
      ${items}
    `;
  } else {
    const stripY = Math.min(height - 96, matrixBottom + 14);
    takeawaysSvg = `
      <rect x="${padX}" y="${stripY}" width="${matrixWidth}" height="42" rx="8" fill="${t.panelBg}" stroke="${t.border}" stroke-width="1" />
      <text x="${padX + 16}" y="${stripY + 25}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="13" font-weight="600" fill="${t.inkPrimary}">Takeaway: <tspan font-weight="400" fill="${t.inkSecondary}">${escapeXml(truncate(takeaways.takeaways[0] ?? '', 116))}</tspan></text>
    `;
  }

  // Legend & Footer
  const footerY = height - 26;
  const utmDisplay = `applyos.me/h/${truncate(slug, 28)}?utm_campaign=${truncate(params.utmCampaign || 'linkedin', 20)}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${t.canvasBg}" />
  <g>${gridLines.join('')}</g>

  <!-- Header Bar -->
  <text x="${padX}" y="${headerY + 24}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="${isPortrait ? 34 : 26}" font-weight="700" fill="${t.inkPrimary}">${titleText}</text>
  <text x="${padX}" y="${headerY + (isPortrait ? 58 : 48)}" font-family="IBM Plex Mono, monospace" font-size="${isPortrait ? 14 : 13}" fill="${t.inkSecondary}">${subtitleText}</text>

  <!-- ApplyOS Brand Mark -->
  <g transform="translate(${width - padX - 180}, ${headerY})">
    <rect x="0" y="0" width="180" height="44" rx="8" fill="${t.badgeBg}" stroke="${t.border}" stroke-width="1" />
    <text x="16" y="20" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="14" font-weight="700" fill="${t.accent}">ApplyOS</text>
    <text x="16" y="36" font-family="IBM Plex Mono, monospace" font-size="10" fill="${t.inkMuted}">applyos.me</text>
    <text x="164" y="27" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10" font-weight="600" fill="${t.inkSecondary}">SIGNALS</text>
  </g>

  <!-- Dimension Label + Legend -->
  <text x="${padX}" y="${matrixTop + 26}" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="600" fill="${t.inkMuted}">${escapeXml(matrix.rowDimensionLabel.toUpperCase())}</text>
  ${colHeadersSvg}

  <!-- Heatmap Grid -->
  ${rowsSvg}

  <!-- Takeaways -->
  ${takeawaysSvg}

  <!-- Methodology & UTM Footer -->
  <line x1="${padX}" y1="${footerY - 22}" x2="${width - padX}" y2="${footerY - 22}" stroke="${t.border}" stroke-width="1" />
  <text x="${padX}" y="${footerY}" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="${t.inkMuted}">Public Signal Estimates (! = n&lt;5 low-sample caution) · Not verified private ATS telemetry</text>
  <text x="${width - padX}" y="${footerY}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10.5" font-weight="600" fill="${t.accent}">${escapeXml(utmDisplay)}</text>
</svg>`;
}
