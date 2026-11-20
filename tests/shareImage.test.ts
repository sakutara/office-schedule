import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildShareSummary, isLightCell, shareCalendarImage, type ShareLabels } from '../src/domains/office/shareImage';
import type { CalendarDayCell, MonthlyProgressMetrics } from '../src/domains/office/types';

const labels: ShareLabels = {
  weekdays: { mon: 'T2', tue: 'T3', wed: 'T4', thu: 'T5', fri: 'T6', sat: 'T7', sun: 'CN' },
  attended: 'Đã lên VP',
  planned: 'Dự định lên VP',
  required: 'Tổng ngày cần lên VP',
  remaining: 'Còn cần lên VP',
  workingDays: 'Tổng ngày làm việc',
  legendGray: 'Xám: Nghỉ',
  legendYellow: 'Vàng: Làm ở nhà',
  legendGreen: 'Xanh lá: Lên VP',
};

const metrics: MonthlyProgressMetrics = {
  workingDaysInMonth: 22,
  leaveDaysCount: 0,
  effectiveWorkingDays: 22,
  requiredOfficeDays: 8,
  attendedOfficeDays: 3,
  plannedOfficeDays: 0,
  remainingRequiredDays: 5,
  remainingWorkingDaysInMonth: 10,
  buttonVariant: 'normal',
};

describe('buildShareSummary', () => {
  it('builds a month title and VP progress lines without touching the DOM', () => {
    const summary = buildShareSummary(2026, 10, metrics, labels);
    expect(summary.title).toBe('2026-10');
    expect(summary.lines).toEqual([
      'Đã lên VP: 3/8',
      'Dự định lên VP: 0',
      'Còn cần lên VP: 5',
      'Tổng ngày làm việc: 22',
    ]);
  });

  it('zero-pads single-digit months', () => {
    expect(buildShareSummary(2027, 3, metrics, labels).title).toBe('2027-03');
  });
});

describe('shareCalendarImage', () => {
  const blob = new Blob(['png'], { type: 'image/png' });
  const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');
  const originalCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    restoreNavigatorProp('share', originalShare);
    restoreNavigatorProp('canShare', originalCanShare);
    delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
  });

  it('opens the native share sheet with the PNG file when files are shareable', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });

    const outcome = await shareCalendarImage(blob, 'office-calendar-2026-10.png', 'hello');

    expect(outcome).toBe('shared');
    expect(share).toHaveBeenCalledTimes(1);
    const payload = share.mock.calls[0][0] as { files: File[]; text: string };
    expect(payload.files[0].name).toBe('office-calendar-2026-10.png');
    expect(payload.files[0].type).toBe('image/png');
    expect(payload.text).toBe('hello');
  });

  it('treats a user-cancelled share (AbortError) as cancelled instead of throwing', async () => {
    const abort = new DOMException('cancelled', 'AbortError');
    Object.defineProperty(navigator, 'share', { value: vi.fn().mockRejectedValue(abort), configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });

    await expect(shareCalendarImage(blob, 'a.png', '')).resolves.toBe('cancelled');
  });

  it('falls back to downloading the file when file sharing is not supported', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    const createObjectURL = vi.fn().mockReturnValue('blob:mock');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const outcome = await shareCalendarImage(blob, 'office-calendar-2026-10.png', '');

    expect(outcome).toBe('downloaded');
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');
  });
});

function restoreNavigatorProp(
  name: 'share' | 'canShare',
  descriptor: PropertyDescriptor | undefined
) {
  if (descriptor) {
    Object.defineProperty(navigator, name, descriptor);
  } else {
    delete (navigator as unknown as Record<string, unknown>)[name];
  }
}

describe('isLightCell', () => {
  const base: CalendarDayCell = {
    dateStr: '2026-10-22', dayOfMonth: 22, weekdayKey: 'thu', effectiveState: 'office',
    color: 'green', isEditable: true, isPlanned: false, isUpcoming: false, isPriorityDay: false,
  };
  it('draws past confirmed days solid and planned/upcoming days light', () => {
    expect(isLightCell(base)).toBe(false);
    expect(isLightCell({ ...base, isPlanned: true })).toBe(true);
    expect(isLightCell({ ...base, isUpcoming: true, color: 'yellow' })).toBe(true);
    expect(isLightCell({ ...base, isUpcoming: true, isRemoteConfirmed: true })).toBe(false);
    expect(isLightCell({ ...base, isUpcoming: true, isEditable: false, color: 'gray' })).toBe(false);
  });
});
