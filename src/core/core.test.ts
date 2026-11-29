import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gregorianToSolarHijri,
  solarHijriToGregorian,
  isSolarHijriLeap,
  getSolarHijriMonthLength,
  isoToSolarHijri,
  solarHijriToIso,
  getWeekStartIso,
  formatDigits,
  formatDateLabel,
  formatDualDate,
} from './calendar';
import { generateOccurrencesForSeries, deterministicOccurrenceId } from './recurrence';
import {
  computeTaskGroupProgress,
  computePlanRollup,
  getEisenhowerQuadrant,
  detectTimeConflicts,
  isTaskOverdue,
  generateCoachInsights,
  computeBudgetSummary,
  formatCurrencyAmount,
  buildPlanTree,
  buildHourlyTimeline,
  buildAccentPalette,
  DEFAULT_BUDGET_CATEGORIES,
} from './planner';
import {
  mergeTaskVersions,
  mergeEntityRecord,
  computeDataChecksum,
  computeSha256Checksum,
  verifyDataChecksum,
  createHlcState,
  tickHlcClock,
  recvHlcClock,
  compareHlc,
} from './syncEngine';
import { toMinorUnits, fromMinorUnits } from './planner';
import { createInitialSeedStore } from '../data/seed';
import type { MoneyEntry, MoneySettings, Plan, RecurrenceSeries, Subtask, Task } from '../schema/dayline';

test('Solar Hijri <-> Gregorian conversion handles leap years and Nowruz accurately', () => {
  // 1403-12-30 (leap year in Iranian Solar Hijri) = 2025-03-20
  assert.equal(isSolarHijriLeap(1403), true);
  assert.equal(isSolarHijriLeap(1404), false);
  assert.equal(getSolarHijriMonthLength(1403, 12), 30);
  assert.equal(getSolarHijriMonthLength(1404, 12), 29);

  const nowruz1404 = solarHijriToGregorian(1404, 1, 1);
  assert.deepEqual(nowruz1404, { gy: 2025, gm: 3, gd: 21 });

  const leapDay1403 = solarHijriToGregorian(1403, 12, 30);
  assert.deepEqual(leapDay1403, { gy: 2025, gm: 3, gd: 20 });

  // Round-trip check for 2026-11-27
  const sh = isoToSolarHijri('2026-11-27');
  assert.deepEqual(sh, { jy: 1405, jm: 9, jd: 6 });
  assert.equal(solarHijriToIso(sh.jy, sh.jm, sh.jd), '2026-11-27');
});

test('Week start respects Saturday vs Monday preference', () => {
  // 2026-11-27 is Friday (day 5)
  assert.equal(getWeekStartIso('2026-11-27', 'saturday'), '2026-11-21');
  assert.equal(getWeekStartIso('2026-11-27', 'monday'), '2026-11-23');
  assert.equal(formatDigits('1405/09/06', 'persian'), '۱۴۰۵/۰۹/۰۶');
  assert.equal(formatDigits('1405/09/06', 'latin'), '1405/09/06');
});

test('Recurrence handles Solar Hijri day 31 clamping, inclusive until_date, and exceptions', () => {
  // Start 1405-06-31 (2026-09-22) -> next month Mehr (month 7) only has 30 days -> clamps to 1405-07-30 (2026-10-22)
  const startIso = solarHijriToIso(1405, 6, 31); // 2026-09-22
  const mehr30Iso = solarHijriToIso(1405, 7, 30); // 2026-10-22
  const aban30Iso = solarHijriToIso(1405, 8, 30); // 2026-11-21

  const series: RecurrenceSeries = {
    id: 'ser-1',
    title: 'بررسی بودجه ماهانه',
    type: 'monthly',
    interval: 1,
    daysOfWeek: [],
    dayOfMonth: 31,
    calendarSystem: 'solar_hijri',
    startDate: startIso,
    endCondition: 'until_date',
    endDate: aban30Iso, // inclusive!
    startTime: '10:00',
    endTime: '11:00',
    estimatedMinutes: 60,
    priority: 'high',
    isImportant: true,
    isUrgent: false,
    projectId: null,
    reminderTime: '09:30',
    version: 1,
    updatedAt: '2026-09-01T00:00:00Z',
    deletedAt: null,
  };

  const occs = generateOccurrencesForSeries(
    series,
    [
      {
        id: 'ex-1',
        seriesId: 'ser-1',
        occurrenceDate: mehr30Iso,
        action: 'skipped',
        version: 1,
        updatedAt: '2026-09-01T00:00:00Z',
        deletedAt: null,
      },
    ],
    '2026-09-01',
    '2026-12-30'
  );

  assert.equal(occs.length, 2);
  assert.equal(occs[0].occurrenceDate, startIso);
  assert.equal(occs[1].occurrenceDate, aban30Iso);
  assert.equal(occs[0].deterministicId, deterministicOccurrenceId('ser-1', startIso));
});

test('Planner progress excludes wont_do from successes and detects time conflicts', () => {
  const baseTask = (overrides: Partial<Task>): Task => ({
    id: 't1',
    title: 'Task',
    scheduledDate: '2026-11-27',
    deadline: null,
    planId: 'plan-w1',
    startTime: null,
    endTime: null,
    estimatedMinutes: 30,
    priority: 'medium',
    isImportant: false,
    isUrgent: false,
    isMainThree: false,
    projectId: null,
    notes: '',
    status: 'pending',
    seriesId: null,
    occurrenceDate: null,
    reminderTime: null,
    protected: false,
    sortOrder: 1000,
    tagIds: [],
    archivedAt: null,
    version: 1,
    updatedAt: '2026-11-27T08:00:00Z',
    deletedAt: null,
    ...overrides,
  });

  const tasks: Task[] = [
    baseTask({ id: 't1', status: 'done', startTime: '09:00', endTime: '10:30' }),
    baseTask({ id: 't2', status: 'pending', startTime: '10:00', endTime: '11:00', isImportant: true, isUrgent: true }),
    baseTask({ id: 't3', status: 'wont_do' }),
    baseTask({ id: 't4', status: 'pending', scheduledDate: '2026-11-20' }),
  ];

  const subtasks: Subtask[] = [
    { id: 's1', taskId: 't2', title: 'Sub 1', done: true, sortOrder: 1, version: 1, updatedAt: '2026-11-27T08:00:00Z', deletedAt: null },
    { id: 's2', taskId: 't2', title: 'Sub 2', done: false, sortOrder: 2, version: 1, updatedAt: '2026-11-27T08:00:00Z', deletedAt: null },
  ];

  const stats = computeTaskGroupProgress(tasks, subtasks);
  // 1 done, 2 pending, 1 wont_do => wont_do is NOT counted as success, denominator is 3 => 33%
  assert.equal(stats.doneCount, 1);
  assert.equal(stats.wontDoCount, 1);
  assert.equal(stats.totalActive, 3);
  assert.equal(stats.percent, 33);
  assert.equal(stats.isPartiallyCompleted, true);

  const plans: Plan[] = [
    { id: 'plan-y1', level: 'yearly', parentId: null, title: '۱۴۰۵', startDate: '2026-03-21', endDate: '2027-03-20', deadline: null, calendarSystem: 'solar_hijri', version: 1, updatedAt: '2026-03-21T00:00:00Z', deletedAt: null },
    { id: 'plan-w1', level: 'weekly', parentId: 'plan-y1', title: 'هفته جاری', startDate: '2026-11-21', endDate: '2026-11-27', deadline: null, calendarSystem: 'solar_hijri', version: 1, updatedAt: '2026-11-21T00:00:00Z', deletedAt: null },
  ];
  const rollup = computePlanRollup(plans[0], plans, tasks, subtasks);
  assert.equal(rollup.doneCount, 1);
  assert.equal(rollup.totalActive, 3);

  assert.equal(getEisenhowerQuadrant(tasks[1]), 'Q1');
  assert.equal(isTaskOverdue(tasks[3], '2026-11-27'), true);
  assert.equal(isTaskOverdue(tasks[2], '2026-11-27'), false); // wont_do is not overdue

  const conflicts = detectTimeConflicts(tasks, '2026-11-27');
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].overlapMinutes, 30);
});

test('Sync conflict resolution preserves status vs text edits and verifies SHA-256 + FNV-1a checksums', async () => {
  const local: Task = {
    id: 'task-99',
    title: 'ویرایش محلی عنوان',
    scheduledDate: '2026-11-27',
    deadline: null,
    planId: null,
    startTime: null,
    endTime: null,
    estimatedMinutes: 30,
    priority: 'medium',
    isImportant: false,
    isUrgent: false,
    isMainThree: false,
    projectId: null,
    notes: '',
    status: 'pending',
    seriesId: null,
    occurrenceDate: null,
    reminderTime: null,
    protected: false,
    sortOrder: 1000,
    tagIds: [],
    archivedAt: null,
    version: 2,
    updatedAt: '2026-11-27T12:05:00Z',
    deletedAt: null,
  };
  const remote: Task = {
    ...local,
    title: 'عنوان قبلی',
    status: 'done',
    version: 2,
    updatedAt: '2026-11-27T12:04:00Z',
  };

  const { merged, conflicts } = mergeTaskVersions(local, remote, '2026-11-27T12:06:00Z');
  assert.equal(merged.title, 'ویرایش محلی عنوان'); // newer text edit preserved
  assert.equal(merged.status, 'done'); // done status from other device not lost!
  assert.ok(conflicts.length >= 1);

  const c1 = computeDataChecksum({ a: 1, b: 'test' });
  const c2 = computeDataChecksum({ a: 1, b: 'test' });
  assert.equal(c1, c2);
  assert.equal(await verifyDataChecksum({ a: 1, b: 'test' }, c1), true);

  const sha = await computeSha256Checksum({ a: 1, b: 'test' });
  assert.ok(sha.startsWith('sha256-'));
  assert.equal(await verifyDataChecksum({ a: 1, b: 'test' }, sha), true);
  assert.equal(await verifyDataChecksum({ a: 2, b: 'test' }, sha), false);
});

test('Monotonic HLC clock never regresses even on backward wall clock', () => {
  let state = createHlcState('dev-a', 1_700_000_000_000);
  const t1 = tickHlcClock(state, 1_700_000_000_000);
  state = t1.nextState;
  // Wall clock jumps backward by 5 seconds
  const t2 = tickHlcClock(state, 1_699_999_995_000);
  state = t2.nextState;
  assert.ok(compareHlc(t2.hlc, t1.hlc) > 0);

  // Remote clock is ahead by 10 seconds
  const remoteFuture = '001700000010000:0003-dev-b';
  const t3 = recvHlcClock(state, remoteFuture, 1_699_999_995_000);
  assert.ok(compareHlc(t3.hlc, remoteFuture) > 0);

  const entityMerge = mergeEntityRecord(
    'projects',
    { id: 'p1', title: 'Alpha', version: 1, updatedAt: '2026-11-27T10:00:00Z', deletedAt: null },
    { id: 'p1', title: 'Beta', version: 1, updatedAt: '2026-11-27T09:00:00Z', deletedAt: null },
    '2026-11-27T10:05:00Z',
    ['title'],
    t3.hlc,
    t1.hlc
  );
  assert.equal(entityMerge.merged.title, 'Alpha');
  assert.equal(entityMerge.conflicts.length, 1);
});

test('Bilingual EN default and FA calendar formatting & coach insights', () => {
  const enGreg = formatDateLabel('2026-11-27', 'gregorian', 'latin', true, 'en');
  assert.ok(enGreg.includes('November') && enGreg.includes('2026'));

  const faJalali = formatDateLabel('2026-11-27', 'solar_hijri', 'persian', true, 'fa');
  assert.ok(faJalali.includes('آذر') && faJalali.includes('۱۴۰۵'));

  const dualEn = formatDualDate('2026-11-27', 'gregorian', 'latin', 'en');
  assert.ok(dualEn.primary.includes('November'));
  assert.ok(dualEn.secondary.includes('Azar'));

  const store = createInitialSeedStore('dev-test');
  assert.equal(store.preferences.language, 'en');

  const enCoach = generateCoachInsights(store, '2026-11-27', 'en');
  assert.ok(enCoach.length >= 1);
  assert.equal(/[\u0600-\u06FF]/.test(enCoach[0].title), false);

  const faCoach = generateCoachInsights(store, '2026-11-27', 'fa');
  assert.ok(faCoach.length >= 1);
  assert.equal(/[\u0600-\u06FF]/.test(faCoach[0].title), true);
});

test('Multi-currency budget summary, integer minor-unit precision, and formatting', () => {
  assert.equal(toMinorUnits(0.1, 'USD') + toMinorUnits(0.2, 'USD'), 30);
  assert.equal(fromMinorUnits(30, 'USD'), 0.3);

  const usdSettings: MoneySettings = {
    currency: 'USD',
    monthlyBudget: 1,
    budgetStart: '2026-11-01',
    budgetEnd: '2026-11-30',
    categories: DEFAULT_BUDGET_CATEGORIES,
  };
  const floatEntries: MoneyEntry[] = [
    { id: 'f1', kind: 'variable', title: 'Coffee', amount: 0.1, category: 'Food & Dining', date: '2026-11-05', recurringMonthly: false, version: 1, updatedAt: '2026-11-05T00:00:00Z', deletedAt: null },
    { id: 'f2', kind: 'variable', title: 'Snack', amount: 0.2, category: 'Food & Dining', date: '2026-11-06', recurringMonthly: false, version: 1, updatedAt: '2026-11-06T00:00:00Z', deletedAt: null },
  ];
  const floatSummary = computeBudgetSummary(usdSettings, floatEntries, '2026-11-10');
  assert.equal(floatSummary.totalOut, 0.3);
  assert.equal(floatSummary.remaining, 0.7);

  const settings: MoneySettings = {
    currency: 'TOMAN',
    monthlyBudget: 10_000_000,
    budgetStart: '2026-11-01',
    budgetEnd: '2026-11-30',
    categories: DEFAULT_BUDGET_CATEGORIES,
  };
  const entries: MoneyEntry[] = [
    { id: 'm1', kind: 'income', title: 'Bonus', amount: 2_000_000, category: 'Income', date: '2026-11-05', recurringMonthly: false, version: 1, updatedAt: '2026-11-05T00:00:00Z', deletedAt: null },
    { id: 'm2', kind: 'fixed', title: 'Rent', amount: 4_000_000, category: 'Housing', date: '2026-11-02', recurringMonthly: true, version: 1, updatedAt: '2026-11-02T00:00:00Z', deletedAt: null },
    { id: 'm3', kind: 'variable', title: 'Groceries', amount: 2_000_000, category: 'Groceries', date: '2026-11-10', recurringMonthly: false, version: 1, updatedAt: '2026-11-10T00:00:00Z', deletedAt: null },
    { id: 'm4', kind: 'variable', title: 'Out of period', amount: 999_999, category: 'Shopping', date: '2026-12-10', recurringMonthly: false, version: 1, updatedAt: '2026-12-10T00:00:00Z', deletedAt: null },
  ];

  const summary = computeBudgetSummary(settings, entries, '2026-11-21');
  assert.equal(summary.available, 12_000_000);
  assert.equal(summary.totalOut, 6_000_000);
  assert.equal(summary.remaining, 6_000_000);
  assert.equal(summary.remainingDays, 10);
  assert.equal(summary.safeDailySpend, 600_000);
  assert.equal(summary.status, 'healthy');
  assert.equal(summary.categoryBreakdown.length, 2);
  assert.equal(summary.categoryBreakdown[0].name, 'Housing');
  assert.equal(summary.categoryBreakdown[0].color, '#8E7AB5');
  assert.equal(summary.categoryBreakdown[0].percent, 67);

  const tomanFa = formatCurrencyAmount(6_000_000, 'TOMAN', 'persian', 'fa');
  assert.ok(tomanFa.includes('۶٬۰۰۰٬۰۰۰') || tomanFa.includes('۶,۰۰۰,۰۰۰'));
  assert.ok(tomanFa.includes('تومان'));
  assert.equal(formatCurrencyAmount(42.5, 'USD', 'latin', 'en'), '$42.50');
});

test('Plan tree hierarchy, hourly timeline overlap lanes, and deadline Eisenhower urgency', () => {
  const plans: Plan[] = [
    { id: 'py', level: 'yearly', parentId: null, title: '2026 Year', startDate: '2026-01-01', endDate: '2026-12-31', deadline: null, calendarSystem: 'gregorian', version: 1, updatedAt: '2026-01-01T00:00:00Z', deletedAt: null },
    { id: 'pm', level: 'monthly', parentId: 'py', title: 'November', startDate: '2026-11-01', endDate: '2026-11-30', deadline: null, calendarSystem: 'gregorian', version: 1, updatedAt: '2026-11-01T00:00:00Z', deletedAt: null },
    { id: 'pw', level: 'weekly', parentId: 'pm', title: 'Sprint 4', startDate: '2026-11-23', endDate: '2026-11-29', deadline: null, calendarSystem: 'gregorian', version: 1, updatedAt: '2026-11-23T00:00:00Z', deletedAt: null },
  ];
  const makeTask = (overrides: Partial<Task>): Task => ({
    id: 't-x',
    title: 'Sample',
    scheduledDate: '2026-11-27',
    deadline: null,
    planId: 'pw',
    startTime: null,
    endTime: null,
    estimatedMinutes: 30,
    priority: 'medium',
    isImportant: false,
    isUrgent: false,
    isMainThree: false,
    projectId: null,
    notes: '',
    status: 'pending',
    seriesId: null,
    occurrenceDate: null,
    reminderTime: null,
    protected: false,
    sortOrder: 1,
    tagIds: [],
    archivedAt: null,
    version: 1,
    updatedAt: '2026-11-27T00:00:00Z',
    deletedAt: null,
    ...overrides,
  });

  const tasks: Task[] = [
    makeTask({ id: 't1', status: 'done', startTime: '09:00', endTime: '10:30' }),
    makeTask({ id: 't2', status: 'pending', startTime: '10:00', endTime: '11:00', isImportant: true, deadline: '2026-11-28' }),
    makeTask({ id: 't3', status: 'pending', startTime: null, endTime: null }),
  ];

  const tree = buildPlanTree(plans, tasks, []);
  assert.equal(tree.roots.length, 1);
  assert.equal(tree.roots[0].children[0].children[0].directTasks.length, 3);
  assert.equal(tree.roots[0].rollup.percent, 33);

  const timeline = buildHourlyTimeline(tasks, '2026-11-27', 6, 22);
  assert.equal(timeline.blocks.length, 2);
  assert.equal(timeline.blocks[0].laneCount, 2);
  assert.equal(timeline.blocks[1].lane, 1);
  assert.equal(timeline.untimedTasks.length, 1);
  assert.ok(timeline.gaps.length >= 1);

  // Deadline within 2 days promotes important task to Q1 automatically
  assert.equal(getEisenhowerQuadrant(tasks[1], '2026-11-27'), 'Q1');
  assert.equal(getEisenhowerQuadrant(tasks[1], '2026-11-20'), 'Q2');

  const lightAcc = buildAccentPalette('#2F7A6D', false);
  const darkAcc = buildAccentPalette('#2F7A6D', true);
  assert.match(lightAcc.primary, /^#[0-9a-fA-F]{6}$/);
  assert.match(darkAcc.primarySoft, /^#[0-9a-fA-F]{6}$/);
  assert.notEqual(lightAcc.primarySoft, darkAcc.primarySoft);
});
