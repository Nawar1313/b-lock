/**
 * Centralised formatters for currency, dates, numbers and relative time.
 * Every consumer should use these instead of toLocaleString() at the call
 * site so the app speaks one language about how a number/date should look.
 */

const numFmtAR = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 0 });
const numFmtAR2 = new Intl.NumberFormat('ar-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyFmt = new Intl.NumberFormat('ar-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dateFmtFull = new Intl.DateTimeFormat('ar-SA', {
  day: 'numeric', month: 'long', year: 'numeric',
});
const dateFmtShort = new Intl.DateTimeFormat('ar-SA', {
  day: '2-digit', month: '2-digit', year: 'numeric',
});
const timeFmt = new Intl.DateTimeFormat('ar-SA', {
  hour: 'numeric', minute: '2-digit', hour12: true,
});

const ZERO = '٠١٢٣٤٥٦٧٨٩';
/** Convert Arabic-Indic digits back to Latin so they line up nicely
 *  with our font-en (Space Grotesk) numbers. */
const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(ZERO.indexOf(d)));

export const formatNumber = (n: number, fractional = false) =>
  toLatin((fractional ? numFmtAR2 : numFmtAR).format(n));

export const formatMoney = (n: number, currency = 'ر.س') =>
  `${toLatin(moneyFmt.format(n))} ${currency}`;

export const formatMoneyShort = (n: number) => {
  if (n >= 1_000_000) return `${toLatin((n / 1_000_000).toFixed(1))}م`;
  if (n >= 1_000)     return `${toLatin((n / 1_000).toFixed(1))}ك`;
  return toLatin(numFmtAR.format(n));
};

const safeDate = (d: string | Date | undefined | null): Date | null => {
  if (!d) return null;
  const dt = typeof d === 'string' ? new Date(d) : d;
  return isNaN(dt.getTime()) ? null : dt;
};

export const formatDate = (d: string | Date | undefined | null) => {
  const dt = safeDate(d);
  return dt ? dateFmtFull.format(dt) : '—';
};

export const formatDateShort = (d: string | Date | undefined | null) => {
  const dt = safeDate(d);
  return dt ? toLatin(dateFmtShort.format(dt)) : '—';
};

export const formatTime = (d: string | Date | undefined | null) => {
  const dt = safeDate(d);
  return dt ? toLatin(timeFmt.format(dt)) : '—';
};

export const formatDateTime = (d: string | Date | undefined | null) => {
  const dt = safeDate(d);
  if (!dt) return '—';
  return `${toLatin(dateFmtShort.format(dt))} · ${toLatin(timeFmt.format(dt))}`;
};

/** "منذ 3 ساعات" / "قبل 2 يوم". Falls back to a short date for old items. */
export function formatRelative(d: string | Date | undefined | null) {
  const dt = safeDate(d);
  if (!dt) return '—';
  const diff = (Date.now() - dt.getTime()) / 1000;
  if (diff < 60)        return 'الآن';
  if (diff < 3_600)     return `قبل ${toLatin(String(Math.floor(diff / 60)))} د`;
  if (diff < 86_400)    return `قبل ${toLatin(String(Math.floor(diff / 3_600)))} س`;
  if (diff < 86_400 * 7) return `قبل ${toLatin(String(Math.floor(diff / 86_400)))} يوم`;
  return formatDateShort(dt);
}
