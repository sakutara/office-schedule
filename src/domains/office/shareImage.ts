import type { CalendarDayCell, MonthlyProgressMetrics, WeekdayKey } from './types';
import { WEEKDAY_ORDER } from './types';
import { formatMonthKey } from './officeEngine';

export interface ShareLabels {
  weekdays: Record<WeekdayKey, string>;
  attended: string;
  required: string;
  remaining: string;
  workingDays: string;
}

export interface ShareSummary {
  title: string;
  lines: string[];
}

/** Pure text summary of the month shown in the share image (no DOM). */
export function buildShareSummary(
  year: number,
  month: number,
  metrics: MonthlyProgressMetrics,
  labels: ShareLabels
): ShareSummary {
  const title = formatMonthKey(year, month);
  return {
    title,
    lines: [
      `${labels.attended}: ${metrics.attendedOfficeDays}/${metrics.requiredOfficeDays}`,
      `${labels.remaining}: ${metrics.remainingRequiredDays}`,
      `${labels.workingDays}: ${metrics.workingDaysInMonth}`,
    ],
  };
}

const CANVAS_WIDTH = 1080;
const GRID_TOP = 270;
const SUMMARY_HEIGHT = 260;
const PADDING = 60;
const GAP = 12;

const COLORS = {
  background: '#020617',
  card: '#0f172a',
  text: '#f1f5f9',
  muted: '#94a3b8',
  gray: { fill: '#334155', text: '#cbd5e1' },
  yellow: { fill: '#fde68a', text: '#0f172a' },
  green: { fill: '#34d399', text: '#020617' },
  today: '#b91c1c',
};

export interface RenderCalendarImageOptions {
  year: number;
  month: number;
  cells: CalendarDayCell[];
  metrics: MonthlyProgressMetrics;
  todayStr: string;
  labels: ShareLabels;
}

/** Draws the month grid and VP summary onto a canvas and returns it as a PNG blob. */
export function renderCalendarImage(opts: RenderCalendarImageOptions): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const gridColWidth = (CANVAS_WIDTH - PADDING * 2 - GAP * 6) / 7;
  const leading = Math.max(0, WEEKDAY_ORDER.indexOf(opts.cells[0]?.weekdayKey ?? 'mon'));
  const rows = Math.ceil((leading + opts.cells.length) / 7);
  const summaryTop = GRID_TOP + rows * (gridColWidth + GAP) + 30;
  const canvasHeight = Math.ceil(summaryTop + SUMMARY_HEIGHT + PADDING);
  canvas.width = CANVAS_WIDTH;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Promise.reject(new Error('Canvas 2D context is not available'));
  }

  const { cells, metrics, labels, todayStr } = opts;

  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvasHeight);

  // Title
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatMonthKey(opts.year, opts.month), CANVAS_WIDTH / 2, 110);

  // Weekday header
  const colWidth = (CANVAS_WIDTH - PADDING * 2 - GAP * 6) / 7;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillStyle = COLORS.muted;
  WEEKDAY_ORDER.forEach((key, col) => {
    const x = PADDING + col * (colWidth + GAP) + colWidth / 2;
    ctx.fillText(labels.weekdays[key], x, 220);
  });

  // Day grid
  const gridTop = GRID_TOP;
  const cellHeight = colWidth;
  const firstWeekdayIndex = Math.max(0, WEEKDAY_ORDER.indexOf(cells[0]?.weekdayKey ?? 'mon'));
  const offset = firstWeekdayIndex;
  cells.forEach((cell, index) => {
    const slot = offset + index;
    const col = slot % 7;
    const row = Math.floor(slot / 7);
    const x = PADDING + col * (colWidth + GAP);
    const y = gridTop + row * (cellHeight + GAP);
    const palette = COLORS[cell.color];

    ctx.fillStyle = palette.fill;
    roundRect(ctx, x, y, colWidth, cellHeight, 16);
    ctx.fill();

    if (cell.dateStr === todayStr) {
      ctx.strokeStyle = COLORS.today;
      ctx.lineWidth = 8;
      roundRect(ctx, x + 4, y + 4, colWidth - 8, cellHeight - 8, 14);
      ctx.stroke();
    }

    ctx.fillStyle = palette.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(String(cell.dayOfMonth), x + colWidth / 2, y + cellHeight / 2);
  });

  // Summary block
  const summary = buildShareSummary(opts.year, opts.month, metrics, labels);
  ctx.fillStyle = COLORS.card;
  roundRect(ctx, PADDING, summaryTop, CANVAS_WIDTH - PADDING * 2, SUMMARY_HEIGHT, 24);
  ctx.fill();

  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 44px system-ui, sans-serif';
  summary.lines.forEach((line, i) => {
    ctx.fillText(line, CANVAS_WIDTH / 2, summaryTop + 60 + i * 80);
  });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode calendar image'));
    }, 'image/png');
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

/**
 * Opens the native share sheet with the PNG when files can be shared,
 * otherwise falls back to downloading the file. A user-cancelled share resolves to 'cancelled'.
 */
export async function shareCalendarImage(
  blob: Blob,
  filename: string,
  text: string
): Promise<ShareOutcome> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };

  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename, text });
      return 'shared';
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
      throw err;
    }
  }

  downloadBlob(blob, filename);
  return 'downloaded';
}
