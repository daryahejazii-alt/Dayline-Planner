import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeParentDateChange,
  buildGoalHierarchy,
  computeAnnualSummary,
  computeWeightedMasterPlanProgress,
  filterAndSortListItems,
  filterGoalRootsByYear,
  flattenHierarchiesForList,
  formatPlanBreadcrumbLabel,
  getMonthDetailData,
  getMonthSlotsForYear,
  proposeAutomaticSchedule,
  type MasterPlanDraftGoal,
} from './masterPlanner';
import type { Plan, Subtask, Task } from '../schema/dayline';

function makePlan(overrides: Partial<Plan> & { id: string; level: Plan['level']; title: string }): Plan {
  return {
    parentId: null,
    description: '',
    goalIds: [],
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    deadline: null,
    calendarSystem: 'gregorian',
    status: 'active',
    sortOrder: 1000,
    archivedAt: null,
    version: 1,
    updatedAt: '2027-01-01T00:00:00Z',
    deletedAt: null,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    scheduledDate: '2027-01-10',
    deadline: null,
    planId: null,
    startTime: null,
    endTime: null,
    estimatedMinutes: 30,
    actualMinutes: 0,
    priority: 'medium',
    isImportant: false,
    isUrgent: false,
    isMainThree: false,
    projectId: null,
    notes: '',
    status: 'pending',
    kind: 'task',
    bucket: 'active',
    isHardDeadline: false,
    blockedByIds: [],
    links: [],
    attachments: [],
    postponeCount: 0,
    scheduleHistory: [],
    calendarEventId: null,
    seriesId: null,
    occurrenceDate: null,
    reminderTime: null,
    protected: false,
    sortOrder: 1000,
    tagIds: [],
    archivedAt: null,
    version: 1,
    updatedAt: '2027-01-01T00:00:00Z',
    deletedAt: null,
    ...overrides,
  };
}

function makeDraftTask(tempId: string, title: string) {
  return {
    tempId,
    title,
    scheduledDate: null,
    dueDate: null,
    estimatedMinutes: 45,
    priority: 'medium' as const,
    accepted: true,
  };
}

test('Weighted progress rolls up Task -> Step -> Milestone -> Goal and prevents empty branches from distorting progress', () => {
  const goal = makePlan({ id: 'g-1', level: 'yearly', title: 'Learn Italian to B2' });
  const m1 = makePlan({ id: 'm-1', level: 'monthly', parentId: 'g-1', title: 'A1 Foundations', startDate: '2027-01-01', endDate: '2027-03-31' });
  const m2 = makePlan({ id: 'm-2', level: 'monthly', parentId: 'g-1', title: 'Grammar & Listening', startDate: '2027-04-01', endDate: '2027-07-31' });
  const m3Empty = makePlan({ id: 'm-3', level: 'monthly', parentId: 'g-1', title: 'Empty Future Milestone', startDate: '2027-08-01', endDate: '2027-12-31' });

  const s1 = makePlan({ id: 's-1', level: 'weekly', parentId: 'm-1', title: 'Week 1 Vocab', startDate: '2027-01-01', endDate: '2027-01-07' });
  const s2 = makePlan({ id: 's-2', level: 'weekly', parentId: 'm-1', title: 'Week 2 Grammar', startDate: '2027-01-08', endDate: '2027-01-14' });

  const tasks: Task[] = [
    makeTask({ id: 't-1', title: 'Flashcards', planId: 's-1', status: 'done' }),
    makeTask({ id: 't-2', title: 'Pronunciation drill', planId: 's-1', status: 'done' }),
    makeTask({ id: 't-3', title: 'Conjugation table', planId: 's-2', status: 'pending' }),
    makeTask({ id: 't-4', title: 'Audio shadow', planId: 's-2', status: 'pending' }),
    makeTask({ id: 't-ignored', title: 'Dropped task', planId: 's-2', status: 'wont_do' }),
    makeTask({ id: 't-5', title: 'Pass A2 mock exam', planId: 'm-2', status: 'done' }),
    makeTask({ id: 't-6', title: 'Book official B2 exam slot', planId: 'g-1', status: 'pending' }),
  ];

  const plans = [goal, m1, m2, m3Empty, s1, s2];
  const subtasks: Subtask[] = [];
  const hierarchy = buildGoalHierarchy(goal, plans, tasks, subtasks, '2027-02-01');

  assert.equal(hierarchy.milestones[0].percent, 50);
  assert.equal(hierarchy.milestones[1].percent, 100);
  assert.equal(hierarchy.milestones[2].hasWork, false);

  const rollup = computeWeightedMasterPlanProgress(goal, plans, tasks, subtasks, '2027-02-01');
  assert.equal(rollup.percent, 50);
  assert.equal(rollup.tasksDone, 3);
  assert.equal(rollup.tasksTotal, 6);
  assert.equal(rollup.milestonesCount, 3);
  assert.equal(rollup.activeMilestonesCount, 2);

  assert.equal(formatPlanBreadcrumbLabel('s-1', plans), 'Learn Italian to B2 → A1 Foundations → Week 1 Vocab');

  const archivedGoal = makePlan({ id: 'g-arch', level: 'yearly', title: 'Old Goal', status: 'archived', archivedAt: '2027-01-02T00:00:00Z' });
  const goals2027 = filterGoalRootsByYear([goal, archivedGoal], 2027, 'gregorian');
  assert.equal(goals2027.length, 1);
  const summary = computeAnnualSummary([hierarchy]);
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.overallPercent, 50);
});

test('proposeAutomaticSchedule staggers milestones by complexity and avoids stacking tasks onto busy/rest dates', () => {
  const draft: MasterPlanDraftGoal = {
    title: 'Launch SaaS Beta',
    description: '',
    startDate: '2027-03-01',
    endDate: '2027-03-31',
    deadline: '2027-03-31',
    scheduleAutomatically: true,
    method: 'manual',
    milestones: [
      {
        tempId: 'm1',
        title: 'Quick Spec',
        startDate: '2027-03-01',
        endDate: '2027-03-31',
        dueDate: null,
        accepted: true,
        directTasks: [],
        steps: [
          {
            tempId: 's1',
            title: 'Write PRD',
            startDate: '2027-03-01',
            endDate: '2027-03-31',
            dueDate: null,
            accepted: true,
            tasks: [makeDraftTask('t1', 'Draft problem doc')],
          },
        ],
      },
      {
        tempId: 'm2',
        title: 'Core Engineering & QA',
        startDate: '2027-03-01',
        endDate: '2027-03-31',
        dueDate: null,
        accepted: true,
        directTasks: [],
        steps: [
          {
            tempId: 's2',
            title: 'Build API & Auth',
            startDate: '2027-03-01',
            endDate: '2027-03-31',
            dueDate: null,
            accepted: true,
            tasks: [
              makeDraftTask('t2', 'Implement auth'),
              makeDraftTask('t3', 'Implement billing'),
              makeDraftTask('t4', 'Write integration tests'),
            ],
          },
          {
            tempId: 's3',
            title: 'Beta Rollout',
            startDate: '2027-03-01',
            endDate: '2027-03-31',
            dueDate: null,
            accepted: true,
            tasks: [makeDraftTask('t5', 'Onboard first 10 users'), makeDraftTask('t6', 'Fix launch bugs')],
          },
        ],
      },
    ],
    directSteps: [],
    directTasks: [],
  };

  const busyTasks: Task[] = [
    makeTask({ id: 'busy-1', title: 'Busy 1', scheduledDate: '2027-03-01', estimatedMinutes: 120 }),
    makeTask({ id: 'busy-2', title: 'Busy 2', scheduledDate: '2027-03-01', estimatedMinutes: 120 }),
  ];

  const scheduled = proposeAutomaticSchedule(draft, {
    existingTasks: busyTasks,
    classes: [],
    dailyCapacityMinutes: 180,
    dailyCapacityTasks: 2,
    restDays: [5],
  });

  const ms1 = scheduled.milestones[0];
  const ms2 = scheduled.milestones[1];
  assert.ok(ms1.endDate <= ms2.startDate);
  const ms1Days = new Date(ms1.endDate).getTime() - new Date(ms1.startDate).getTime();
  const ms2Days = new Date(ms2.endDate).getTime() - new Date(ms2.startDate).getTime();
  assert.ok(ms2Days > ms1Days);

  const dates = [
    ms1.steps[0].tasks[0].scheduledDate,
    ...ms2.steps[0].tasks.map((t) => t.scheduledDate),
    ...ms2.steps[1].tasks.map((t) => t.scheduledDate),
  ];
  assert.ok(dates.every((d) => d && d >= '2027-03-01' && d <= '2027-03-31'));
  assert.notEqual(dates[0], '2027-03-01');
  assert.ok(new Set(dates).size >= 4);
});

test('analyzeParentDateChange detects out-of-range children & pending tasks and NEVER reschedules completed tasks', () => {
  const goal = makePlan({ id: 'g-1', level: 'yearly', title: 'Goal', startDate: '2027-01-01', endDate: '2027-06-30' });
  const ms1 = makePlan({ id: 'm-1', level: 'monthly', parentId: 'g-1', title: 'M1', startDate: '2027-01-05', endDate: '2027-03-15' });
  const tasks: Task[] = [
    makeTask({ id: 'tk-done', title: 'Completed early', planId: 'm-1', scheduledDate: '2027-01-10', status: 'done' }),
    makeTask({ id: 'tk-pend', title: 'Pending task', planId: 'm-1', scheduledDate: '2027-01-20', status: 'pending' }),
    makeTask({ id: 'tk-inrange', title: 'Already inside', planId: 'm-1', scheduledDate: '2027-04-10', status: 'pending' }),
  ];

  const analysis = analyzeParentDateChange(goal, '2027-03-01', '2027-08-31', null, [goal, ms1], tasks);
  assert.equal(analysis.hasImpacts, true);
  assert.equal(analysis.affectedPlans.length, 1);
  assert.equal(analysis.affectedPlans[0].planId, 'm-1');
  assert.ok(analysis.affectedPlans[0].suggestedStartDate >= '2027-03-01');

  assert.equal(analysis.affectedPendingTasks.length, 1);
  assert.equal(analysis.affectedPendingTasks[0].taskId, 'tk-pend');
  assert.ok(analysis.affectedPendingTasks[0].suggestedScheduledDate! >= '2027-03-01');

  assert.equal(analysis.preservedDoneTasks.length, 1);
  assert.equal(analysis.preservedDoneTasks[0].id, 'tk-done');
});

test('Month slots, Week breakdown, and unified List filters stay synchronized', () => {
  const goal = makePlan({ id: 'g-1', level: 'yearly', title: '2027 Plan', startDate: '2027-01-01', endDate: '2027-12-31' });
  const msMay = makePlan({ id: 'm-may', level: 'monthly', parentId: 'g-1', title: 'May Milestone', startDate: '2027-05-01', endDate: '2027-05-31' });
  const stW1 = makePlan({ id: 's-may1', level: 'weekly', parentId: 'm-may', title: 'May Week 2 Step', startDate: '2027-05-03', endDate: '2027-05-09' });
  const tkMay = makeTask({ id: 'tk-may', title: 'Complete May Milestone Audit', planId: 's-may1', scheduledDate: '2027-05-05', priority: 'high' });

  const plans = [goal, msMay, stW1];
  const tasks = [tkMay];

  const slots = getMonthSlotsForYear(2027, 'gregorian', 'en', plans, tasks, goal.id);
  assert.equal(slots.length, 12);
  assert.equal(slots[4].monthIndex, 5);
  assert.equal(slots[4].milestonesCount, 1);
  assert.equal(slots[4].stepsCount, 1);
  assert.equal(slots[4].tasksCount, 1);

  const mayDetail = getMonthDetailData('2027-05-01', 'gregorian', 'monday', 'en', 'latin', plans, tasks, goal.id);
  assert.equal(mayDetail.activeMilestones.length, 1);
  assert.equal(mayDetail.weeklySteps.length, 1);
  assert.equal(mayDetail.scheduledTasks.length, 1);
  assert.ok(mayDetail.weeks.some((w) => w.tasks.some((t) => t.id === 'tk-may')));

  const hierarchy = buildGoalHierarchy(goal, plans, tasks, [], '2027-05-04');
  const flat = flattenHierarchiesForList([hierarchy], '2027-05-04');
  assert.equal(flat.length, 3);

  const highOnly = filterAndSortListItems(flat, {
    query: 'audit',
    kindFilter: 'task',
    todayIso: '2027-05-04',
    firstDayOfWeek: 'monday',
  });
  assert.equal(highOnly.length, 1);
  assert.equal(highOnly[0].title, 'Complete May Milestone Audit');
});
