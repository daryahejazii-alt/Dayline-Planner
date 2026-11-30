import type { AppLanguage, CalendarSystem } from '../schema/dayline';

export interface SolarHijriDate {
  jy: number;
  jm: number; // 1..12
  jd: number; // 1..31
}

export interface GregorianDate {
  gy: number;
  gm: number; // 1..12
  gd: number; // 1..31
}

export const SOLAR_HIJRI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const SOLAR_HIJRI_MONTHS_EN = [
  'Farvardin',
  'Ordibehesht',
  'Khordad',
  'Tir',
  'Mordad',
  'Shahrivar',
  'Mehr',
  'Aban',
  'Azar',
  'Dey',
  'Bahman',
  'Esfand',
] as const;

export const GREGORIAN_MONTHS_FA = [
  'ژانویه',
  'فوریه',
  'مارس',
  'آوریل',
  'مه',
  'ژوئن',
  'ژوئیه',
  'اوت',
  'سپتامبر',
  'اکتبر',
  'نوامبر',
  'دسامبر',
] as const;

export const GREGORIAN_MONTHS_EN_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const GREGORIAN_MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

// 0 = Sunday .. 6 = Saturday (JS Date.getDay convention)
export const WEEKDAYS_FA = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
  'شنبه',
] as const;

export const WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const WEEKDAYS_SHORT_FA = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'] as const;
export const WEEKDAYS_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getWeekdayName(weekday: number, lang: AppLanguage = 'en'): string {
  return lang === 'fa' ? WEEKDAYS_FA[weekday] : WEEKDAYS_EN[weekday];
}

export function getWeekdayShortName(weekday: number, lang: AppLanguage = 'en'): string {
  return lang === 'fa' ? WEEKDAYS_SHORT_FA[weekday] : WEEKDAYS_SHORT_EN[weekday];
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function formatDigits(input: string | number, style: 'persian' | 'latin' = 'latin'): string {
  const str = String(input);
  if (style === 'latin') return str;
  return str.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatMinutesLabel(
  totalMinutes: number,
  digitStyle: 'persian' | 'latin' = 'latin',
  lang: AppLanguage = 'en'
): string {
  const safe = Math.max(0, Math.round(Number.isFinite(totalMinutes) ? totalMinutes : 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) {
    return `${formatDigits(m, digitStyle)}${lang === 'fa' ? ' دقیقه' : 'm'}`;
  }
  if (m === 0) {
    return `${formatDigits(h, digitStyle)}${lang === 'fa' ? ' ساعت' : 'h'}`;
  }
  return lang === 'fa'
    ? `${formatDigits(h, digitStyle)}س ${formatDigits(m, digitStyle)}د`
    : `${formatDigits(h, digitStyle)}h ${formatDigits(m, digitStyle)}m`;
}

export function isGregorianLeap(gy: number): boolean {
  return (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
}

export function getGregorianMonthLength(gy: number, gm: number): number {
  if (gm === 2) return isGregorianLeap(gy) ? 29 : 28;
  if ([4, 6, 9, 11].includes(gm)) return 30;
  return 31;
}

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - div(a, b) * b;
}

/**
 * Exact Jalaali algorithmic conversion verified against official Iranian Solar Hijri calendar
 * leap years (including 1399, 1403, 1408).
 */
function jalaliCal(jy: number) {
  const breaks = [
    -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192,
    2262, 2324, 2394, 2456, 3178,
  ];
  const gy = jy + 621;
  let leapJ = -14;
  let jp = breaks[0];
  let jump = 0;

  for (let i = 1; i < breaks.length; i++) {
    const jm = breaks[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

export function isSolarHijriLeap(jy: number): boolean {
  return jalaliCal(jy).leap === 0;
}

export function getSolarHijriMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isSolarHijriLeap(jy) ? 30 : 29;
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): GregorianDate {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalaliCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): SolarHijriDate {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalaliCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    } else {
      k -= 186;
    }
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function gregorianToSolarHijri(gy: number, gm: number, gd: number): SolarHijriDate {
  return d2j(g2d(gy, gm, gd));
}

export function solarHijriToGregorian(jy: number, jm: number, jd: number): GregorianDate {
  return d2g(j2d(jy, jm, jd));
}

export function parseIsoDate(isoDate: string): GregorianDate {
  const [y, m, d] = isoDate.split('-').map(Number);
  return { gy: y, gm: m, gd: d };
}

export function toIsoDate(gy: number, gm: number, gd: number): string {
  return `${String(gy).padStart(4, '0')}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function isoToSolarHijri(isoDate: string): SolarHijriDate {
  const { gy, gm, gd } = parseIsoDate(isoDate);
  return gregorianToSolarHijri(gy, gm, gd);
}

export function solarHijriToIso(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = solarHijriToGregorian(jy, jm, jd);
  return toIsoDate(gy, gm, gd);
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDaysIso(isoDate: string, days: number): string {
  const { gy, gm, gd } = parseIsoDate(isoDate);
  const dt = new Date(Date.UTC(gy, gm - 1, gd + days));
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const a = parseIsoDate(startIso);
  const b = parseIsoDate(endIso);
  const utcA = Date.UTC(a.gy, a.gm - 1, a.gd);
  const utcB = Date.UTC(b.gy, b.gm - 1, b.gd);
  return Math.round((utcB - utcA) / 86400000);
}

export function getWeekday(isoDate: string): number {
  const { gy, gm, gd } = parseIsoDate(isoDate);
  return new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay(); // 0=Sun..6=Sat
}

export function getWeekStartIso(isoDate: string, firstDayOfWeek: 'saturday' | 'monday'): string {
  const wd = getWeekday(isoDate); // 0=Sun..6=Sat
  const startWd = firstDayOfWeek === 'saturday' ? 6 : 1;
  const offset = (wd - startWd + 7) % 7;
  return addDaysIso(isoDate, -offset);
}

export function getOrderedWeekdays(firstDayOfWeek: 'saturday' | 'monday'): number[] {
  const start = firstDayOfWeek === 'saturday' ? 6 : 1;
  return Array.from({ length: 7 }, (_, i) => (start + i) % 7);
}

export interface CalendarCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  weekday: number;
}

export function getMonthGrid(
  anchorIso: string,
  calendarSystem: CalendarSystem,
  firstDayOfWeek: 'saturday' | 'monday',
  lang: AppLanguage = 'en'
): { title: string; cells: CalendarCell[]; firstDayIso: string; lastDayIso: string } {
  const startWd = firstDayOfWeek === 'saturday' ? 6 : 1;

  if (calendarSystem === 'solar_hijri') {
    const sh = isoToSolarHijri(anchorIso);
    const monthLen = getSolarHijriMonthLength(sh.jy, sh.jm);
    const firstDayIso = solarHijriToIso(sh.jy, sh.jm, 1);
    const lastDayIso = solarHijriToIso(sh.jy, sh.jm, monthLen);
    const firstWd = getWeekday(firstDayIso);
    const leading = (firstWd - startWd + 7) % 7;
    const totalCells = Math.ceil((leading + monthLen) / 7) * 7;

    const cells: CalendarCell[] = [];
    for (let i = 0; i < totalCells; i++) {
      const iso = addDaysIso(firstDayIso, i - leading);
      const cellSh = isoToSolarHijri(iso);
      cells.push({
        iso,
        dayNumber: cellSh.jd,
        inCurrentMonth: cellSh.jy === sh.jy && cellSh.jm === sh.jm,
        weekday: getWeekday(iso),
      });
    }
    const mName = lang === 'fa' ? SOLAR_HIJRI_MONTHS[sh.jm - 1] : SOLAR_HIJRI_MONTHS_EN[sh.jm - 1];
    return {
      title: `${mName} ${sh.jy}`,
      cells,
      firstDayIso,
      lastDayIso,
    };
  }

  const g = parseIsoDate(anchorIso);
  const monthLen = getGregorianMonthLength(g.gy, g.gm);
  const firstDayIso = toIsoDate(g.gy, g.gm, 1);
  const lastDayIso = toIsoDate(g.gy, g.gm, monthLen);
  const firstWd = getWeekday(firstDayIso);
  const leading = (firstWd - startWd + 7) % 7;
  const totalCells = Math.ceil((leading + monthLen) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const iso = addDaysIso(firstDayIso, i - leading);
    const cg = parseIsoDate(iso);
    cells.push({
      iso,
      dayNumber: cg.gd,
      inCurrentMonth: cg.gy === g.gy && cg.gm === g.gm,
      weekday: getWeekday(iso),
    });
  }
  const mName = lang === 'fa' ? GREGORIAN_MONTHS_FA[g.gm - 1] : GREGORIAN_MONTHS_EN_FULL[g.gm - 1];
  return {
    title: `${mName} ${g.gy}`,
    cells,
    firstDayIso,
    lastDayIso,
  };
}

export function stepMonthIso(anchorIso: string, calendarSystem: CalendarSystem, deltaMonths: number): string {
  if (calendarSystem === 'solar_hijri') {
    const sh = isoToSolarHijri(anchorIso);
    const totalMonths = sh.jy * 12 + (sh.jm - 1) + deltaMonths;
    const nextJy = Math.floor(totalMonths / 12);
    const nextJm = ((totalMonths % 12) + 12) % 12 + 1;
    const maxD = getSolarHijriMonthLength(nextJy, nextJm);
    return solarHijriToIso(nextJy, nextJm, Math.min(sh.jd, maxD));
  }
  const g = parseIsoDate(anchorIso);
  const totalMonths = g.gy * 12 + (g.gm - 1) + deltaMonths;
  const nextGy = Math.floor(totalMonths / 12);
  const nextGm = ((totalMonths % 12) + 12) % 12 + 1;
  const maxD = getGregorianMonthLength(nextGy, nextGm);
  return toIsoDate(nextGy, nextGm, Math.min(g.gd, maxD));
}

export function formatDateLabel(
  isoDate: string,
  calendarSystem: CalendarSystem,
  digitStyle: 'persian' | 'latin' = 'latin',
  includeYear = true,
  lang: AppLanguage = 'en'
): string {
  if (calendarSystem === 'solar_hijri') {
    const sh = isoToSolarHijri(isoDate);
    const mName = lang === 'fa' ? SOLAR_HIJRI_MONTHS[sh.jm - 1] : SOLAR_HIJRI_MONTHS_EN[sh.jm - 1];
    const base = lang === 'fa'
      ? (includeYear ? `${sh.jd} ${mName} ${sh.jy}` : `${sh.jd} ${mName}`)
      : (includeYear ? `${mName} ${sh.jd}, ${sh.jy}` : `${mName} ${sh.jd}`);
    return formatDigits(base, digitStyle);
  }
  const g = parseIsoDate(isoDate);
  const mName = lang === 'fa' ? GREGORIAN_MONTHS_FA[g.gm - 1] : GREGORIAN_MONTHS_EN_FULL[g.gm - 1];
  const base = lang === 'fa'
    ? (includeYear ? `${g.gd} ${mName} ${g.gy}` : `${g.gd} ${mName}`)
    : (includeYear ? `${mName} ${g.gd}, ${g.gy}` : `${mName} ${g.gd}`);
  return formatDigits(base, digitStyle);
}

export function formatDualDate(
  isoDate: string,
  primaryCalendar: CalendarSystem,
  digitStyle: 'persian' | 'latin' = 'latin',
  lang: AppLanguage = 'en'
): { primary: string; secondary: string; weekdayName: string } {
  const wd = getWeekdayName(getWeekday(isoDate), lang);
  const secondaryCalendar: CalendarSystem = primaryCalendar === 'solar_hijri' ? 'gregorian' : 'solar_hijri';
  return {
    weekdayName: wd,
    primary: formatDateLabel(isoDate, primaryCalendar, digitStyle, true, lang),
    secondary: formatDateLabel(isoDate, secondaryCalendar, digitStyle, true, lang),
  };
}

export type HolidayRegion = 'none' | 'iran' | 'us' | 'global';

export interface HolidayMarker {
  id: string;
  label: string;
}

export function getRegionalHolidaysForDate(
  isoDate: string,
  region: HolidayRegion,
  lang: AppLanguage = 'en'
): HolidayMarker[] {
  if (region === 'none') return [];
  const results: HolidayMarker[] = [];
  const g = parseIsoDate(isoDate);
  const gKey = `${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
  const sh = isoToSolarHijri(isoDate);
  const shKey = `${String(sh.jm).padStart(2, '0')}-${String(sh.jd).padStart(2, '0')}`;

  if (region === 'iran' || region === 'global') {
    const irHolidays: Record<string, { en: string; fa: string }> = {
      '01-01': { en: 'Nowruz Day 1', fa: 'عید نوروز (روز اول)' },
      '01-02': { en: 'Nowruz Day 2', fa: 'عید نوروز (روز دوم)' },
      '01-03': { en: 'Nowruz Day 3', fa: 'عید نوروز (روز سوم)' },
      '01-04': { en: 'Nowruz Day 4', fa: 'عید نوروز (روز چهارم)' },
      '01-12': { en: 'Islamic Republic Day', fa: 'روز جمهوری اسلامی' },
      '01-13': { en: 'Sizdah Bedar (Nature Day)', fa: 'روز طبیعت (سیزده‌بدر)' },
      '09-30': { en: 'Yalda Night', fa: 'شب یلدا' },
    };
    const match = irHolidays[shKey];
    if (match) {
      results.push({ id: `ir-${shKey}`, label: lang === 'fa' ? match.fa : match.en });
    }
  }

  if (region === 'us' || region === 'global') {
    const gHolidays: Record<string, { en: string; fa: string }> = {
      '01-01': { en: "New Year's Day", fa: 'سال نو میلادی' },
      '07-04': { en: 'Independence Day (US)', fa: 'روز استقلال آمریکا' },
      '12-25': { en: 'Christmas Day', fa: 'کریسمس' },
    };
    const match = gHolidays[gKey];
    if (match && (region === 'us' || gKey === '01-01' || gKey === '12-25')) {
      results.push({ id: `us-${gKey}`, label: lang === 'fa' ? match.fa : match.en });
    }
  }

  return results;
}

