import type {
  AppLanguage,
  CalendarSystem,
  CurrencyCode,
  Priority,
  Project,
  RecurrenceEndCondition,
  RecurrenceType,
  Tag,
} from '../schema/dayline';
import {
  addDaysIso,
  formatDateLabel,
  formatDigits,
  getSolarHijriMonthLength,
  getWeekday,
  isoToSolarHijri,
  solarHijriToIso,
  SOLAR_HIJRI_MONTHS,
  SOLAR_HIJRI_MONTHS_EN,
} from './calendar';
import { formatMinutesToHHMM, timeToMinutes } from './planner';

export interface QuickCaptureParseContext {
  projects?: Project[];
  tags?: Tag[];
  calendarSystem?: CalendarSystem;
  firstDayOfWeek?: 'saturday' | 'monday';
}

export interface DetectedRecurrenceRule {
  type: RecurrenceType;
  interval: number;
  daysOfWeek: number[];
  endCondition: RecurrenceEndCondition;
  endDate?: string | null;
  afterWeeks?: number | null;
  afterCount?: number | null;
  calendarSystem?: CalendarSystem;
}

export interface DetectedTokenChip {
  id: string;
  field:
    | 'type'
    | 'date'
    | 'time'
    | 'duration'
    | 'priority'
    | 'project'
    | 'tag'
    | 'amount'
    | 'water'
    | 'recurrence'
    | 'reminder';
  label: string;
  value: string;
}

export type QuickCaptureDetectedEntityType =
  | 'task'
  | 'appointment'
  | 'note'
  | 'expense'
  | 'income'
  | 'water'
  | 'habit';

export interface ParsedQuickCapture {
  raw: string;
  title: string;
  kind: 'task' | 'appointment' | 'note';
  entityType: QuickCaptureDetectedEntityType;
  scheduledDate: string | null;
  startTime: string | null;
  endTime: string | null;
  estimatedMinutes: number | null;
  priority: Priority | null;
  projectId: string | null;
  projectName: string | null;
  matchedTagIds: string[];
  tagNames: string[];
  amount: number | null;
  currency: CurrencyCode | null;
  categoryHint: string | null;
  waterMl: number | null;
  recurrence: DetectedRecurrenceRule | null;
  reminderMinutesBefore: number | null;
  confidence: number;
  detectedChips: DetectedTokenChip[];
}

export function normalizeDigitsToLatin(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/،/g, ',');
}

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  sundays: 0,
  sun: 0,
  monday: 1,
  mondays: 1,
  mon: 1,
  tuesday: 2,
  tuesdays: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wednesdays: 3,
  wed: 3,
  thursday: 4,
  thursdays: 4,
  thu: 4,
  thur: 4,
  friday: 5,
  fridays: 5,
  fri: 5,
  saturday: 6,
  saturdays: 6,
  sat: 6,
  یکشنبه: 0,
  'یک‌شنبه': 0,
  دوشنبه: 1,
  سهشنبه: 2,
  'سه‌شنبه': 2,
  چهارشنبه: 3,
  پنجشنبه: 4,
  'پنج‌شنبه': 4,
  جمعه: 5,
  شنبه: 6,
};

const SOLAR_MONTH_LOOKUP: Record<string, number> = {};
SOLAR_HIJRI_MONTHS.forEach((m, idx) => {
  SOLAR_MONTH_LOOKUP[m] = idx + 1;
});
SOLAR_HIJRI_MONTHS_EN.forEach((m, idx) => {
  SOLAR_MONTH_LOOKUP[m.toLowerCase()] = idx + 1;
});
SOLAR_MONTH_LOOKUP['امرداد'] = 5;

function inferExpenseCategory(text: string): string {
  const lower = text.toLowerCase();
  if (
    /(coffee|cafe|café|espresso|latte|lunch|dinner|breakfast|brunch|food|restaurant|pizza|burger|tea|کافه|قهوه|ناهار|شام|صبحانه|رستوران|غذا|پیتزا|چای)/i.test(
      lower
    )
  ) {
    return 'Food & Dining';
  }
  if (/(grocery|groceries|supermarket|fruit|veg|سوپرمارکت|میوه|خواربار)/i.test(lower)) {
    return 'Groceries';
  }
  if (
    /(uber|lyft|taxi|bus|metro|train|flight|fuel|gas|parking|snapp|tapsi|اسنپ|تاکسی|مترو|اتوبوس|بنزین|پرواز)/i.test(
      lower
    )
  ) {
    return 'Transport';
  }
  if (/(rent|mortgage|utility|utilities|electric|water bill|internet|اجاره|قبض|شارژ)/i.test(lower)) {
    return 'Housing';
  }
  if (/(book|course|tuition|class|udemy|coursera|کتاب|دوره|شهریه|کلاس)/i.test(lower)) {
    return 'Education';
  }
  if (/(pharmacy|doctor|clinic|medicine|dentist|gym|دارو|دکتر|کلینیک|باشگاه)/i.test(lower)) {
    return 'Health';
  }
  if (/(subscription|spotify|netflix|icloud|chatgpt|اشتراک)/i.test(lower)) {
    return 'Subscriptions';
  }
  if (/(salary|payroll|freelance|invoice|bonus|حقوق|دستمزد|واریز|فریلنس)/i.test(lower)) {
    return 'Salary';
  }
  return 'General';
}

function escapeRx(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Deterministic Quick Capture parser for natural task/event/note/expense/income/water strings.
 * Extracts dates (today/tomorrow/weekdays/ISO/Solar Hijri), times (HH:MM, 5 PM, ساعت ۵ عصر),
 * durations (30m, 1.5h, ۴۵ دقیقه), priorities (!high, فوری), #project / #tags,
 * water logs, currency amounts (EUR/USD/GBP/TOMAN/IRR), recurrence rules, and reminders.
 */
export function parseQuickCapture(
  rawInput: string,
  todayIsoStr: string,
  lang: AppLanguage = 'en',
  context?: QuickCaptureParseContext
): ParsedQuickCapture {
  const isFa = lang === 'fa';
  let working = normalizeDigitsToLatin(rawInput).trim();
  const chips: DetectedTokenChip[] = [];

  let kind: 'task' | 'appointment' | 'note' = 'task';
  let entityType: QuickCaptureDetectedEntityType = 'task';
  let scheduledDate: string | null = null;
  let startTime: string | null = null;
  let endTime: string | null = null;
  let estimatedMinutes: number | null = null;
  let priority: Priority | null = null;
  let projectId: string | null = null;
  let projectName: string | null = null;
  const matchedTagIds: string[] = [];
  const tagNames: string[] = [];
  let amount: number | null = null;
  let currency: CurrencyCode | null = null;
  let categoryHint: string | null = null;
  let waterMl: number | null = null;
  let recurrence: DetectedRecurrenceRule | null = null;
  let reminderMinutesBefore: number | null = null;

  // 1. Explicit prefix cues
  if (/^(note|یادداشت)\s*[:\-]\s*/i.test(working)) {
    kind = 'note';
    entityType = 'note';
    working = working.replace(/^(note|یادداشت)\s*[:\-]\s*/i, '');
    chips.push({
      id: 'chip-type-note',
      field: 'type',
      label: isFa ? 'یادداشت' : 'Note',
      value: 'note',
    });
  } else if (/^(event|meeting|appt|appointment|رویداد|جلسه)\s*[:\-]\s*/i.test(working)) {
    kind = 'appointment';
    entityType = 'appointment';
    working = working.replace(/^(event|meeting|appt|appointment|رویداد|جلسه)\s*[:\-]\s*/i, '');
    chips.push({
      id: 'chip-type-appt',
      field: 'type',
      label: isFa ? 'رویداد' : 'Event',
      value: 'appointment',
    });
  } else if (/^(habit|عادت)\s*[:\-]\s*/i.test(working)) {
    entityType = 'habit';
    working = working.replace(/^(habit|عادت)\s*[:\-]\s*/i, '');
    chips.push({
      id: 'chip-type-habit',
      field: 'type',
      label: isFa ? 'عادت' : 'Habit',
      value: 'habit',
    });
  }

  // 2. Water hydration detection (EN & FA)
  if (entityType === 'task') {
    const waterMlEn = working.match(
      /(?:^|\s)(?:drank|drink|water)?\s*(\d+(?:\.\d+)?)\s*(ml|milliliters?|cc|l|liters?|litres?)\s*(?:of\s*)?(?:water)?(?=\s|$)/i
    );
    const hasWaterWord = /\bwater\b|آب/i.test(working);
    const waterFaMl = working.match(/(\d+(?:\.\d+)?)\s*(میلی[‌\s]*لیتر|میل|سی[‌\s]*سی|لیتر)\s*(?:آب)?/);
    const waterGlassFa = working.match(/(\d+)\s*(لیوان|بطری)\s*آب/);
    const waterGlassEn = working.match(/(\d+)\s*(glasses?|cups?|bottles?)\s*(?:of\s*)?water/i);

    if (waterFaMl && (hasWaterWord || /میلی|لیتر|سی[‌\s]*سی/.test(waterFaMl[2]))) {
      const val = Number(waterFaMl[1]);
      const unit = waterFaMl[2];
      waterMl = Math.round(/لیتر/.test(unit) && !/میلی/.test(unit) ? val * 1000 : val);
    } else if (waterGlassFa) {
      const count = Number(waterGlassFa[1]);
      waterMl = Math.round(count * (/بطری/.test(waterGlassFa[2]) ? 500 : 250));
    } else if (waterGlassEn) {
      const count = Number(waterGlassEn[1]);
      waterMl = Math.round(count * (/bottle/i.test(waterGlassEn[2]) ? 500 : 250));
    } else if (waterMlEn && (hasWaterWord || /^ml$/i.test(waterMlEn[2]))) {
      const val = Number(waterMlEn[1]);
      const unit = waterMlEn[2].toLowerCase();
      waterMl = Math.round(unit === 'l' || unit.startsWith('liter') || unit.startsWith('litre') ? val * 1000 : val);
    }

    if (waterMl && waterMl > 0) {
      entityType = 'water';
      chips.push({
        id: 'chip-water',
        field: 'water',
        label: isFa ? `${formatDigits(waterMl, 'persian')} میلی‌لیتر آب` : `${waterMl} ml water`,
        value: String(waterMl),
      });
    }
  }

  // 3. Financial / Money detection (EUR, USD, GBP, TRY, AED, CAD, TOMAN, IRR)
  if (entityType === 'task') {
    const isIncomeCue = /\b(earned|received|income|salary|refund|paid me)\b|درآمد|واریز|حقوق|دریافت/i.test(working);
    const isExpenseCue =
      /\b(spent|paid|bought|cost|coffee|lunch|dinner|uber|taxi)\b|هزینه|خرید|پرداخت|کافه|ناهار|شام/i.test(working);

    const faTomanMatch = working.match(/(\d+(?:[.,]\d+)?)\s*(هزار|میلیون|م)?\s*(تومان|تومن|ریال)(?=\s|$)/);
    const symbolPrefixMatch = working.match(/(?:^|\s)(€|\$|£|₺|C\$)\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?(?=\s|$)/i);
    const codeMatch = working.match(
      /(?:^|\s)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?\s*(usd|eur|gbp|cad|try|aed|irr|irt|toman|درهم|لیر)(?=\s|$)/i
    );

    if (faTomanMatch) {
      const rawNum = Number(faTomanMatch[1].replace(/,/g, ''));
      const multWord = faTomanMatch[2];
      const unitWord = faTomanMatch[3];
      const mult = multWord === 'هزار' ? 1000 : multWord === 'میلیون' || multWord === 'م' ? 1_000_000 : 1;
      amount = Math.round(rawNum * mult);
      currency = unitWord === 'ریال' ? 'IRR' : 'TOMAN';
    } else if (symbolPrefixMatch) {
      const sym = symbolPrefixMatch[1].toUpperCase();
      const rawNum = Number(symbolPrefixMatch[2].replace(/,/g, ''));
      const mult = symbolPrefixMatch[3]?.toLowerCase() === 'k' ? 1000 : 1;
      amount = rawNum * mult;
      currency =
        sym === '€' ? 'EUR' : sym === '£' ? 'GBP' : sym === '₺' ? 'TRY' : sym === 'C$' ? 'CAD' : 'USD';
    } else if (codeMatch && (isExpenseCue || isIncomeCue || !/\bwater\b/i.test(working))) {
      const rawNum = Number(codeMatch[1].replace(/,/g, ''));
      const mult = codeMatch[2]?.toLowerCase() === 'k' ? 1000 : 1;
      const codeRaw = codeMatch[3].toLowerCase();
      amount = rawNum * mult;
      if (codeRaw === 'eur') currency = 'EUR';
      else if (codeRaw === 'gbp') currency = 'GBP';
      else if (codeRaw === 'cad') currency = 'CAD';
      else if (codeRaw === 'try' || codeRaw === 'لیر') currency = 'TRY';
      else if (codeRaw === 'aed' || codeRaw === 'درهم') currency = 'AED';
      else if (codeRaw === 'irr') currency = 'IRR';
      else if (codeRaw === 'irt' || codeRaw === 'toman') currency = 'TOMAN';
      else currency = 'USD';
    }

    if (amount && amount > 0 && currency) {
      entityType = isIncomeCue ? 'income' : 'expense';
      categoryHint = inferExpenseCategory(working);
      chips.push({
        id: 'chip-amount',
        field: 'amount',
        label: `${amount.toLocaleString('en-US')} ${currency}`,
        value: `${amount} ${currency}`,
      });
    }
  }

  // 4. Priority markers
  const prioRules: Array<[RegExp, Priority, string]> = [
    [/(?:^|\s)(!urgent|!critical|p0|فوری)(?=\s|$)/i, 'urgent', isFa ? 'فوری' : 'Urgent'],
    [/(?:^|\s)(!high|!red|p1|مهم)(?=\s|$)/i, 'high', isFa ? 'زیاد' : 'High'],
    [/(?:^|\s)(!medium|!yellow|!med|p2|متوسط)(?=\s|$)/i, 'medium', isFa ? 'متوسط' : 'Medium'],
    [/(?:^|\s)(!low|!blue|p3|کم)(?=\s|$)/i, 'low', isFa ? 'کم' : 'Low'],
    [/(?:^|\s)(!none|!clear|p00)(?=\s|$)/i, 'none', isFa ? 'عادی' : 'None'],
  ];
  for (const [rx, p, label] of prioRules) {
    const m = working.match(rx);
    if (m) {
      priority = p;
      working = working.replace(rx, ' ');
      chips.push({
        id: 'chip-priority',
        field: 'priority',
        label,
        value: p,
      });
      break;
    }
  }

  // 5. #Project & #Tag markers
  const hashRegex = /(?:^|\s)#([^\s!@#,.;:]+)/g;
  const matchedHashes: string[] = [];
  let hm: RegExpExecArray | null;
  while ((hm = hashRegex.exec(working)) !== null) {
    matchedHashes.push(hm[1]);
  }
  if (matchedHashes.length > 0) {
    working = working.replace(/(?:^|\s)#([^\s!@#,.;:]+)/g, ' ');
    const activeProjects = (context?.projects ?? []).filter((p) => !p.deletedAt);
    const activeTags = (context?.tags ?? []).filter((t) => !t.deletedAt);

    for (const token of matchedHashes) {
      const lowerTok = token.toLowerCase();
      // Match project first if not already assigned
      const exactProj = activeProjects.find((p) => p.title.trim().toLowerCase() === lowerTok);
      const wordProj =
        exactProj ??
        activeProjects.find((p) =>
          p.title
            .toLowerCase()
            .split(/[\s&/_-]+/)
            .some((w) => w === lowerTok)
        );
      if (wordProj && !projectId) {
        projectId = wordProj.id;
        projectName = wordProj.title;
        chips.push({
          id: `chip-project-${wordProj.id}`,
          field: 'project',
          label: wordProj.title,
          value: wordProj.id,
        });
        continue;
      }

      const matchedTag = activeTags.find((t) => t.name.trim().toLowerCase() === lowerTok);
      if (matchedTag) {
        if (!matchedTagIds.includes(matchedTag.id)) {
          matchedTagIds.push(matchedTag.id);
        }
        chips.push({
          id: `chip-tag-${matchedTag.id}`,
          field: 'tag',
          label: `#${matchedTag.name}`,
          value: matchedTag.name,
        });
      } else {
        if (!tagNames.includes(token)) {
          tagNames.push(token);
        }
        chips.push({
          id: `chip-tag-${token}`,
          field: 'tag',
          label: `#${token}`,
          value: token,
        });
      }
    }
  }

  // 6. Reminder markers: "remind 15m before", "remind me 1h before", "یادآوری 15 دقیقه قبل"
  const remEnMatch = working.match(
    /(?:^|\s)remind(?:\s+me)?\s+(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\s*(?:before|prior)?(?=\s|$)/i
  );
  const remFaMatch = working.match(
    /(?:^|\s)(?:یادآوری|یادآور)\s+(\d+)\s*(دقیقه|ساعت)\s*(?:قبل|پیش)?(?=\s|$)/
  );
  if (remEnMatch) {
    const val = Number(remEnMatch[1]);
    const isHour = remEnMatch[2].toLowerCase().startsWith('h');
    reminderMinutesBefore = isHour ? val * 60 : val;
    working = working.replace(remEnMatch[0], ' ');
  } else if (remFaMatch) {
    const val = Number(remFaMatch[1]);
    const isHour = remFaMatch[2] === 'ساعت';
    reminderMinutesBefore = isHour ? val * 60 : val;
    working = working.replace(remFaMatch[0], ' ');
  }
  if (reminderMinutesBefore !== null && reminderMinutesBefore >= 0) {
    chips.push({
      id: 'chip-reminder',
      field: 'reminder',
      label: isFa ? `${reminderMinutesBefore} دقیقه قبل` : `${reminderMinutesBefore}m before`,
      value: String(reminderMinutesBefore),
    });
  }

  // 7. Recurrence detection: "every Mon, Wed for 8 weeks", "every day", "weekdays", "هر روز", "هر دوشنبه و چهارشنبه"
  const recWeeksMatch = working.match(/(?:^|\s)(?:for|برای)\s+(\d+)\s*(weeks?|wks?|هفته)(?=\s|$)/i);
  const recCountMatch = working.match(/(?:^|\s)(?:for|برای)?\s*(\d+)\s*(times|occurrences|بار|مرتبه)(?=\s|$)/i);
  const recUntilMatch = working.match(/(?:^|\s)(?:until|تا)\s+(\d{4}-\d{2}-\d{2})(?=\s|$)/i);

  let endCondition: RecurrenceEndCondition = 'never';
  let afterWeeks: number | null = null;
  let afterCount: number | null = null;
  let endDate: string | null = null;

  const everyDayEn = working.match(/(?:^|\s)(?:every\s+day|daily)(?=\s|$)/i);
  const everyWeekdayEn = working.match(/(?:^|\s)(?:every\s+weekday|weekdays|mon-fri)(?=\s|$)/i);
  const everyDaysEn = working.match(
    /(?:^|\s)every\s+((?:(?:sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)(?:\s*(?:,|and|&)\s*)?)+)(?=\s|$)/i
  );
  const everyDayFa = working.match(/(?:^|\s)(?:هر\s+روز|روزانه)(?=\s|$)/);
  const everyDaysFa = working.match(
    /(?:^|\s)هر\s+((?:(?:یک‌?شنبه|دوشنبه|سه‌?شنبه|چهارشنبه|پنج‌?شنبه|جمعه|شنبه)(?:\s*(?:،|,|و)\s*)?)+)(?=\s|$)/
  );

  if (everyDaysEn) {
    const rawDays = everyDaysEn[1]
      .split(/[\s,&]+|\band\b/i)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const parsedDays = Array.from(
      new Set(rawDays.map((d) => WEEKDAY_MAP[d]).filter((n): n is number => typeof n === 'number'))
    );
    if (parsedDays.length > 0) {
      recurrence = {
        type: 'weekly',
        interval: 1,
        daysOfWeek: parsedDays,
        endCondition: 'never',
        calendarSystem: context?.calendarSystem ?? 'gregorian',
      };
      working = working.replace(everyDaysEn[0], ' ');
    }
  } else if (everyDaysFa) {
    const rawDays = everyDaysFa[1]
      .split(/[\s,،]+|\bو\b/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedDays = Array.from(
      new Set(rawDays.map((d) => WEEKDAY_MAP[d]).filter((n): n is number => typeof n === 'number'))
    );
    if (parsedDays.length > 0) {
      recurrence = {
        type: 'weekly',
        interval: 1,
        daysOfWeek: parsedDays,
        endCondition: 'never',
        calendarSystem: context?.calendarSystem ?? 'solar_hijri',
      };
      working = working.replace(everyDaysFa[0], ' ');
    }
  } else if (everyWeekdayEn) {
    recurrence = {
      type: 'weekdays',
      interval: 1,
      daysOfWeek: [1, 2, 3, 4, 5],
      endCondition: 'never',
      calendarSystem: context?.calendarSystem ?? 'gregorian',
    };
    working = working.replace(everyWeekdayEn[0], ' ');
  } else if (everyDayEn || everyDayFa) {
    recurrence = {
      type: 'daily',
      interval: 1,
      daysOfWeek: [],
      endCondition: 'never',
      calendarSystem: context?.calendarSystem ?? (everyDayFa ? 'solar_hijri' : 'gregorian'),
    };
    working = working.replace((everyDayEn ?? everyDayFa)![0], ' ');
  }

  if (recurrence) {
    if (recWeeksMatch) {
      endCondition = 'after_weeks';
      afterWeeks = Math.max(1, Number(recWeeksMatch[1]));
      working = working.replace(recWeeksMatch[0], ' ');
    } else if (recCountMatch) {
      endCondition = 'after_count';
      afterCount = Math.max(1, Number(recCountMatch[1]));
      working = working.replace(recCountMatch[0], ' ');
    } else if (recUntilMatch) {
      endCondition = 'until_date';
      endDate = recUntilMatch[1];
      working = working.replace(recUntilMatch[0], ' ');
    }
    recurrence = {
      ...recurrence,
      endCondition,
      afterWeeks,
      afterCount,
      endDate,
    };
    chips.push({
      id: 'chip-recurrence',
      field: 'recurrence',
      label:
        recurrence.type === 'daily'
          ? isFa
            ? 'هر روز'
            : 'Daily'
          : recurrence.type === 'weekdays'
            ? isFa
              ? 'روزهای کاری'
              : 'Weekdays'
            : isFa
              ? 'تکرار هفتگی'
              : 'Weekly',
      value: recurrence.type,
    });
  }

  // 8. Time markers BEFORE duration (so "ساعت ۵ عصر" parses as time 17:00, not duration!)
  const rangeMatch = working.match(
    /(?:^|\s)(?:at|@|ساعت)?\s*(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})(?=\s|$)/i
  );
  if (rangeMatch) {
    const h1 = Number(rangeMatch[1]);
    const m1 = Number(rangeMatch[2]);
    const h2 = Number(rangeMatch[3]);
    const m2 = Number(rangeMatch[4]);
    if (h1 <= 23 && m1 <= 59 && h2 <= 23 && m2 <= 59) {
      startTime = `${String(h1).padStart(2, '0')}:${String(m1).padStart(2, '0')}`;
      endTime = `${String(h2).padStart(2, '0')}:${String(m2).padStart(2, '0')}`;
      const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
      if (diff > 0) estimatedMinutes = diff;
      working = working.replace(rangeMatch[0], ' ');
    }
  } else {
    const time24Match = working.match(/(?:^|\s)(?:at|@|ساعت)?\s*(\d{1,2}):(\d{2})(?=\s|$)/i);
    const ampmMatch = working.match(/(?:^|\s)(?:at|@)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s|$)/i);
    const faClockMatch = working.match(
      /(?:^|\s)ساعت\s+(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|بعدازظهر|بعد از ظهر|عصر|شب)?(?=\s|$)/
    );

    if (time24Match) {
      const h = Number(time24Match[1]);
      const m = Number(time24Match[2]);
      if (h <= 23 && m <= 59) {
        startTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        working = working.replace(time24Match[0], ' ');
      }
    } else if (ampmMatch) {
      let h = Number(ampmMatch[1]);
      const m = Number(ampmMatch[2] ?? 0);
      const meridiem = ampmMatch[3].toLowerCase();
      if (meridiem === 'pm' && h < 12) h += 12;
      if (meridiem === 'am' && h === 12) h = 0;
      if (h <= 23 && m <= 59) {
        startTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        working = working.replace(ampmMatch[0], ' ');
      }
    } else if (faClockMatch) {
      let h = Number(faClockMatch[1]);
      const m = Number(faClockMatch[2] ?? 0);
      const period = faClockMatch[3] ?? '';
      if ((period === 'عصر' || period === 'بعدازظهر' || period === 'بعد از ظهر' || period === 'شب') && h < 12) {
        h += 12;
      } else if (period === 'ظهر' && h >= 1 && h <= 4) {
        h += 12;
      } else if (period === 'صبح' && h === 12) {
        h = 0;
      }
      if (h <= 23 && m <= 59) {
        startTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        working = working.replace(faClockMatch[0], ' ');
      }
    }
  }

  if (startTime) {
    chips.push({
      id: 'chip-time',
      field: 'time',
      label: startTime,
      value: startTime,
    });
  }

  // 9. Duration markers: e.g. 45m, 30min, 1.5h, 2h, ۴۵ دقیقه, ۲ ساعت
  const minMatch = working.match(/(?:^|\s)(\d{1,3})\s*(m|min|mins|minute|minutes|دقیقه)(?=\s|$)/i);
  if (minMatch) {
    estimatedMinutes = Math.max(5, Math.min(480, Number(minMatch[1])));
    working = working.replace(minMatch[0], ' ');
  } else {
    const hrMatch = working.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|ساعت)(?=\s|$)/i);
    if (hrMatch) {
      estimatedMinutes = Math.max(15, Math.min(480, Math.round(Number(hrMatch[1]) * 60)));
      working = working.replace(hrMatch[0], ' ');
    }
  }

  if (estimatedMinutes) {
    chips.push({
      id: 'chip-duration',
      field: 'duration',
      label: isFa ? `${estimatedMinutes} دقیقه` : `${estimatedMinutes}m`,
      value: String(estimatedMinutes),
    });
  }

  if (startTime && !endTime && estimatedMinutes) {
    const endMin = Math.min(24 * 60 - 1, timeToMinutes(startTime) + estimatedMinutes);
    endTime = formatMinutesToHHMM(endMin);
  }

  // 10. Date markers: ISO, Solar Hijri (numeric & month name), today/tomorrow/پس‌فردا, or weekday
  const solarMonthNamesPattern = [
    ...SOLAR_HIJRI_MONTHS,
    'امرداد',
    ...SOLAR_HIJRI_MONTHS_EN,
  ]
    .map(escapeRx)
    .join('|');
  const solarTextRx = new RegExp(
    `(?:^|\\s)(\\d{1,2})\\s+(${solarMonthNamesPattern})(?:\\s+(\\d{4}))?(?=\\s|$)`,
    'i'
  );
  const solarNumericRx = /(?:^|\s)(1[34]\d{2})\/(\d{1,2})\/(\d{1,2})(?=\s|$)/;

  const isoMatch = working.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/);
  const solarTextMatch = working.match(solarTextRx);
  const solarNumMatch = working.match(solarNumericRx);

  if (isoMatch) {
    scheduledDate = isoMatch[1];
    working = working.replace(isoMatch[0], ' ');
  } else if (solarTextMatch) {
    const day = Number(solarTextMatch[1]);
    const monthKey = solarTextMatch[2].toLowerCase();
    const jm = SOLAR_MONTH_LOOKUP[monthKey] ?? SOLAR_MONTH_LOOKUP[solarTextMatch[2]];
    const defaultShYear = isoToSolarHijri(todayIsoStr).jy;
    const jy = solarTextMatch[3] ? Number(solarTextMatch[3]) : defaultShYear;
    if (jm && day >= 1 && day <= getSolarHijriMonthLength(jy, jm)) {
      scheduledDate = solarHijriToIso(jy, jm, day);
      working = working.replace(solarTextMatch[0], ' ');
    }
  } else if (solarNumMatch) {
    const jy = Number(solarNumMatch[1]);
    const jm = Number(solarNumMatch[2]);
    const jd = Number(solarNumMatch[3]);
    if (jm >= 1 && jm <= 12 && jd >= 1 && jd <= getSolarHijriMonthLength(jy, jm)) {
      scheduledDate = solarHijriToIso(jy, jm, jd);
      working = working.replace(solarNumMatch[0], ' ');
    }
  } else if (/(?:^|\s)(today|امروز)(?=\s|$)/i.test(working)) {
    scheduledDate = todayIsoStr;
    working = working.replace(/(?:^|\s)(today|امروز)(?=\s|$)/i, ' ');
  } else if (/(?:^|\s)(tomorrow|tmr|فردا)(?=\s|$)/i.test(working)) {
    scheduledDate = addDaysIso(todayIsoStr, 1);
    working = working.replace(/(?:^|\s)(tomorrow|tmr|فردا)(?=\s|$)/i, ' ');
  } else if (/(?:^|\s)(پس‌فردا|پس فردا)(?=\s|$)/i.test(working)) {
    scheduledDate = addDaysIso(todayIsoStr, 2);
    working = working.replace(/(?:^|\s)(پس‌فردا|پس فردا)(?=\s|$)/i, ' ');
  } else if (!recurrence) {
    const tokens = working.split(/\s+/);
    const todayDow = getWeekday(todayIsoStr);
    for (const tok of tokens) {
      const cleanTok = tok.toLowerCase().replace(/^on\s*/i, '');
      if (cleanTok in WEEKDAY_MAP) {
        const targetDow = WEEKDAY_MAP[cleanTok];
        let delta = (targetDow - todayDow + 7) % 7;
        if (delta === 0) delta = 7;
        scheduledDate = addDaysIso(todayIsoStr, delta);
        working = working.replace(new RegExp(`(?:^|\\s)${escapeRx(tok)}(?=\\s|$)`), ' ');
        break;
      }
    }
  }

  if (scheduledDate) {
    const calSys = context?.calendarSystem ?? (isFa ? 'solar_hijri' : 'gregorian');
    chips.push({
      id: 'chip-date',
      field: 'date',
      label: formatDateLabel(scheduledDate, calSys, isFa ? 'persian' : 'latin', false, lang),
      value: scheduledDate,
    });
  }

  if ((startTime || recurrence) && !scheduledDate) {
    scheduledDate = todayIsoStr;
  }

  // Clean trailing connector prepositions left over from stripped time/date expressions (e.g. "Submit portfolio at")
  working = working
    .replace(/\s+\bat\s*$/i, '')
    .replace(/\s+\bon\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  const title = working || normalizeDigitsToLatin(rawInput).trim();
  const confidence = Math.min(1, 0.4 + chips.length * 0.15);

  return {
    raw: rawInput,
    title,
    kind,
    entityType,
    scheduledDate,
    startTime,
    endTime,
    estimatedMinutes,
    priority,
    projectId,
    projectName,
    matchedTagIds,
    tagNames,
    amount,
    currency,
    categoryHint,
    waterMl,
    recurrence,
    reminderMinutesBefore,
    confidence,
    detectedChips: chips,
  };
}

/**
 * Splits multi-line batch capture text (bulleted or numbered lines) into individual parsed captures.
 */
export function parseBatchLines(
  rawText: string,
  todayIsoStr: string,
  lang: AppLanguage = 'en',
  context?: QuickCaptureParseContext
): ParsedQuickCapture[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•▪▫◦]|\d+[.)])\s+/, '').trim())
    .filter((line) => line.length > 0)
    .map((line) => parseQuickCapture(line, todayIsoStr, lang, context));
}
