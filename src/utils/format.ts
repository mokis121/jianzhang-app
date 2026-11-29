export function formatCents(cents: number, symbol = '¥', showPlus = false): string {
  const abs = Math.abs(cents) / 100;
  const formatted = abs.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (cents < 0) return `-${symbol}${formatted}`;
  if (showPlus && cents > 0) return `+${symbol}${formatted}`;
  return `${symbol}${formatted}`;
}

export function formatAmountCompact(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getNowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function getYesterdayDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthStr(): string {
  return getTodayDateStr().slice(0, 7);
}

export function shiftMonth(monthStr: string, delta: number): string {
  const [yStr, mStr] = monthStr.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-');
  return `${y}年${Number(m)}月`;
}

export function formatDateGroupLabel(dateStr: string): string {
  const today = getTodayDateStr();
  const yesterday = getYesterdayDateStr();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const weekday = weekdays[dateObj.getDay()];

  if (dateStr === today) return `今天 · ${m}月${d}日 ${weekday}`;
  if (dateStr === yesterday) return `昨天 · ${m}月${d}日 ${weekday}`;
  return `${m}月${d}日 ${weekday}`;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getDaysInMonth(monthStr: string): number {
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
