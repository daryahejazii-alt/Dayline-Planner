import { z } from 'zod';

export const LanguageSchema = z.enum(['en', 'fa']);
export type AppLanguage = z.infer<typeof LanguageSchema>;

export const CalendarSystemSchema = z.enum(['solar_hijri', 'gregorian']);
export type CalendarSystem = z.infer<typeof CalendarSystemSchema>;

export const TaskStatusSchema = z.enum(['pending', 'done', 'wont_do']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const PrioritySchema = z.enum(['none', 'low', 'medium', 'high', 'urgent']);
export type Priority = z.infer<typeof PrioritySchema>;

export const TaskSortModeSchema = z.enum([
  'priority',
  'manual',
  'due_date',
  'scheduled_time',
  'created',
  'alphabetical',
]);
export type TaskSortMode = z.infer<typeof TaskSortModeSchema>;

export const PlanLevelSchema = z.enum(['yearly', 'monthly', 'weekly']);
export type PlanLevel = z.infer<typeof PlanLevelSchema>;

export const LinkItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  url: z.string(),
});
export type LinkItem = z.infer<typeof LinkItemSchema>;

export const TaskAttachmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().nonnegative().default(0),
  mimeType: z.string().default('application/octet-stream'),
  urlOrData: z.string().optional(),
});
export type TaskAttachment = z.infer<typeof TaskAttachmentSchema>;

export const ScheduleHistoryEntrySchema = z.object({
  at: z.string(),
  fromDate: z.string().nullable().default(null),
  toDate: z.string().nullable().default(null),
  reason: z.string().optional(),
});
export type ScheduleHistoryEntry = z.infer<typeof ScheduleHistoryEntrySchema>;

export const PlanSchema = z.object({
  id: z.string(),
  level: PlanLevelSchema,
  parentId: z.string().nullable().default(null),
  title: z.string().min(1),
  description: z.string().default(''),
  goalIds: z.array(z.string()).default([]),
  startDate: z.string(),
  endDate: z.string(),
  deadline: z.string().nullable().default(null),
  calendarSystem: CalendarSystemSchema.default('gregorian'),
  status: z.enum(['active', 'paused', 'archived', 'completed']).default('active'),
  sortOrder: z.number().default(1000),
  archivedAt: z.string().nullable().default(null),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Plan = z.infer<typeof PlanSchema>;

export const TaskBucketSchema = z.enum(['active', 'inbox', 'someday', 'waiting']);
export type TaskBucket = z.infer<typeof TaskBucketSchema>;

export const TaskSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  scheduledDate: z.string().nullable().default(null),
  deadline: z.string().nullable().default(null),
  planId: z.string().nullable().default(null),
  startTime: z.string().nullable().default(null), // HH:MM
  endTime: z.string().nullable().default(null), // HH:MM
  estimatedMinutes: z.number().int().min(0).default(30),
  actualMinutes: z.number().int().min(0).default(0),
  priority: PrioritySchema.default('medium'),
  isImportant: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  isMainThree: z.boolean().default(false),
  projectId: z.string().nullable().default(null),
  notes: z.string().default(''),
  status: TaskStatusSchema.default('pending'),
  kind: z.enum(['task', 'appointment', 'note']).default('task'),
  bucket: TaskBucketSchema.default('active'),
  isHardDeadline: z.boolean().default(false),
  blockedByIds: z.array(z.string()).default([]),
  links: z.array(LinkItemSchema).default([]),
  attachments: z.array(TaskAttachmentSchema).default([]),
  postponeCount: z.number().int().min(0).default(0),
  scheduleHistory: z.array(ScheduleHistoryEntrySchema).default([]),
  calendarEventId: z.string().nullable().default(null),
  seriesId: z.string().nullable().default(null),
  occurrenceDate: z.string().nullable().default(null),
  reminderTime: z.string().nullable().default(null), // HH:MM
  reminders: z.array(z.string()).optional(),
  protected: z.boolean().default(false),
  sortOrder: z.number().default(1000),
  tagIds: z.array(z.string()).default([]),
  archivedAt: z.string().nullable().default(null),
  legacyId: z.string().optional(),
  migrationId: z.string().optional(),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Task = z.infer<typeof TaskSchema>;

export const SubtaskSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  title: z.string().min(1),
  done: z.boolean().default(false),
  estimatedMinutes: z.number().int().min(0).default(15),
  sortOrder: z.number().default(1000),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Subtask = z.infer<typeof SubtaskSchema>;

export const LifeAreaSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  color: z.string().default('#142D50'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type LifeArea = z.infer<typeof LifeAreaSchema>;

export const ProjectMilestoneSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  date: z.string().nullable().default(null),
  done: z.boolean().default(false),
});
export type ProjectMilestone = z.infer<typeof ProjectMilestoneSchema>;

export const ProjectSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string().default(''),
  lifeAreaId: z.string().nullable().default(null),
  color: z.string().default('#142D50'),
  icon: z.string().default('folder'),
  status: z.enum(['active', 'completed', 'archived']).default('active'),
  priority: PrioritySchema.default('medium'),
  startDate: z.string().nullable().default(null),
  deadline: z.string().nullable().default(null),
  milestones: z.array(ProjectMilestoneSchema).default([]),
  notes: z.string().default(''),
  links: z.array(LinkItemSchema).default([]),
  budgetLimit: z.number().min(0).nullable().default(null),
  tagIds: z.array(z.string()).default([]),
  archivedAt: z.string().nullable().default(null),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Project = z.infer<typeof ProjectSchema>;

export const TagSectionSchema = z.enum([
  'all',
  'tasks',
  'projects',
  'deadlines',
  'habits',
  'budget',
  'classes',
  'medicine',
  'health',
  'lists',
]);
export type TagSection = z.infer<typeof TagSectionSchema>;

export const TagSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  parentId: z.string().nullable().default(null),
  color: z.string().default('#27466B'),
  section: TagSectionSchema.default('all'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Tag = z.infer<typeof TagSchema>;

export const HabitSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  frequency: z.enum(['daily', 'weekdays', 'custom']).default('daily'),
  targetPerWeek: z.number().int().min(1).max(7).default(7),
  habitType: z.enum(['boolean', 'numeric', 'duration']).default('boolean'),
  targetValue: z.number().min(1).default(1),
  unit: z.string().default(''),
  restWeekdays: z.array(z.number().int().min(0).max(6)).default([]),
  tagIds: z.array(z.string()).default([]),
  color: z.string().default('#2F6F5E'),
  archivedAt: z.string().nullable().default(null),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Habit = z.infer<typeof HabitSchema>;

export const HabitLogSchema = z.object({
  id: z.string(),
  habitId: z.string(),
  date: z.string(),
  completed: z.boolean().default(true),
  value: z.number().min(0).default(1),
  isRestDay: z.boolean().default(false),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type HabitLog = z.infer<typeof HabitLogSchema>;

export const RecurrenceEndConditionSchema = z.enum(['never', 'until_date', 'after_weeks', 'after_count']);
export type RecurrenceEndCondition = z.infer<typeof RecurrenceEndConditionSchema>;

export const RecurrenceTypeSchema = z.enum(['daily', 'weekdays', 'weekly', 'monthly', 'yearly']);
export type RecurrenceType = z.infer<typeof RecurrenceTypeSchema>;

export const RecurrenceSeriesSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  type: RecurrenceTypeSchema,
  interval: z.number().int().min(1).max(365).default(1),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  calendarSystem: CalendarSystemSchema.default('gregorian'),
  startDate: z.string(),
  endCondition: RecurrenceEndConditionSchema.default('never'),
  endDate: z.string().optional(),
  afterWeeks: z.number().int().min(1).max(520).optional(),
  afterCount: z.number().int().min(1).max(1000).optional(),
  startTime: z.string().nullable().default(null),
  endTime: z.string().nullable().default(null),
  estimatedMinutes: z.number().int().min(0).default(30),
  priority: PrioritySchema.default('medium'),
  isImportant: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  projectId: z.string().nullable().default(null),
  kind: z.enum(['task', 'appointment', 'note']).default('task'),
  tagIds: z.array(z.string()).default([]),
  reminderTime: z.string().nullable().default(null),
  reminders: z.array(z.string()).optional(),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type RecurrenceSeries = z.infer<typeof RecurrenceSeriesSchema>;

export const RecurrenceExceptionSchema = z.object({
  id: z.string(),
  seriesId: z.string(),
  occurrenceDate: z.string(),
  action: z.enum(['skipped', 'moved', 'edited']),
  movedToDate: z.string().optional(),
  overrideTitle: z.string().optional(),
  overrideStartTime: z.string().nullable().optional(),
  overrideEndTime: z.string().nullable().optional(),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type RecurrenceException = z.infer<typeof RecurrenceExceptionSchema>;

export const TemplateCategorySchema = z.enum(['my', 'study', 'work', 'personal']);
export type TemplateCategory = z.infer<typeof TemplateCategorySchema>;

export const TemplateItemSchema = z.object({
  title: z.string().min(1),
  kind: z.enum(['task', 'appointment', 'note']).optional().default('task'),
  estimatedMinutes: z.number().int().min(0).default(30),
  priority: PrioritySchema.default('medium'),
  isImportant: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  subtasks: z.array(z.string()).default([]),
});
export type TemplateItem = z.infer<typeof TemplateItemSchema>;

export const TemplateSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string().default(''),
  category: TemplateCategorySchema.default('my'),
  pinned: z.boolean().default(false),
  defaultTime: z.string().nullable().default(null),
  defaultProjectId: z.string().nullable().default(null),
  items: z.array(TemplateItemSchema),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Template = z.infer<typeof TemplateSchema>;

export const FocusSessionSchema = z.object({
  id: z.string(),
  taskId: z.string().nullable().default(null),
  taskTitle: z.string().nullable().default(null),
  durationMinutes: z.number().int().min(1),
  startedAt: z.string(),
  endedAt: z.string(),
  completed: z.boolean().default(true),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type FocusSession = z.infer<typeof FocusSessionSchema>;

export const ActiveFocusTimerSchema = z.object({
  id: z.string().default('singleton'),
  mode: z.enum(['standard', 'custom', 'continuous']).default('standard'),
  status: z.enum(['idle', 'running', 'paused']).default('idle'),
  phase: z.enum(['work', 'short_break', 'long_break']).default('work'),
  taskId: z.string().nullable().default(null),
  taskTitle: z.string().nullable().default(null),
  workMinutes: z.number().int().min(1).default(25),
  breakMinutes: z.number().int().min(1).default(5),
  startedAt: z.string().nullable().default(null),
  accumulatedElapsedSeconds: z.number().int().min(0).default(0),
  targetEndAt: z.string().nullable().default(null),
  cycleCount: z.number().int().min(0).default(0),
  updatedAt: z.string(),
});
export type ActiveFocusTimer = z.infer<typeof ActiveFocusTimerSchema>;

export const ReflectionSchema = z.object({
  id: z.string(),
  date: z.string(),
  period: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
  energyLevel: z.number().int().min(1).max(5).default(3),
  mood: z.string().default('Focused'),
  wins: z.string().default(''),
  blockers: z.string().default(''),
  notes: z.string().default(''),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Reflection = z.infer<typeof ReflectionSchema>;

export const SeasonSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  startDate: z.string(),
  endDate: z.string(),
  theme: z.string().default(''),
  active: z.boolean().default(true),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Season = z.infer<typeof SeasonSchema>;

export const SeasonGoalSchema = z.object({
  id: z.string(),
  seasonId: z.string(),
  title: z.string().min(1),
  targetCount: z.number().min(1).default(1),
  currentCount: z.number().min(0).default(0),
  unit: z.string().default('items'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type SeasonGoal = z.infer<typeof SeasonGoalSchema>;

// Classes & University Schedule
export const ClassSessionSlotSchema = z.object({
  id: z.string(),
  dayOfWeek: z.number().int().min(0).max(6), // 0 = Sun .. 6 = Sat
  startTime: z.string(), // HH:MM
  endTime: z.string(),   // HH:MM
  location: z.string().default(''),
});
export type ClassSessionSlot = z.infer<typeof ClassSessionSlotSchema>;

export const ClassScheduleSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  instructor: z.string().default(''),
  color: z.string().default('#27466B'),
  startDate: z.string(),
  endDate: z.string(),
  sessions: z.array(ClassSessionSlotSchema).default([]),
  tagIds: z.array(z.string()).default([]),
  notes: z.string().default(''),
  protected: z.boolean().default(true),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type ClassSchedule = z.infer<typeof ClassScheduleSchema>;

export const ClassExceptionSchema = z.object({
  id: z.string(),
  classId: z.string(),
  date: z.string(), // YYYY-MM-DD
  action: z.enum(['cancelled', 'rescheduled', 'holiday']),
  overrideStartTime: z.string().nullable().default(null),
  overrideEndTime: z.string().nullable().default(null),
  overrideLocation: z.string().nullable().default(null),
  note: z.string().default(''),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type ClassException = z.infer<typeof ClassExceptionSchema>;

// Medicine Tracking (strictly non-diagnostic reminder & logging)
export const MedicationSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  dosage: z.string().default(''),
  scheduleTimes: z.array(z.string()).default(['08:00']), // HH:MM[]
  frequency: z.enum(['daily', 'specific_days', 'interval']).default('daily'),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  intervalDays: z.number().int().min(1).max(90).default(1),
  startDate: z.string().default('2026-01-01'),
  notes: z.string().default(''),
  active: z.boolean().default(true),
  protected: z.boolean().default(true),
  color: z.string().default('#2D7A67'),
  tagIds: z.array(z.string()).default([]),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Medication = z.infer<typeof MedicationSchema>;

export const MedicationLogSchema = z.object({
  id: z.string(),
  medicationId: z.string(),
  date: z.string(), // YYYY-MM-DD
  scheduledTime: z.string(), // HH:MM
  status: z.enum(['taken', 'not_taken', 'skipped']),
  loggedAt: z.string(),
  note: z.string().default(''),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type MedicationLog = z.infer<typeof MedicationLogSchema>;

// Reusable Lists (Packing, Shopping, Checklists)
export const ReusableListItemSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  section: z.string().default('General'),
  checked: z.boolean().default(false),
  quantity: z.string().optional(),
  promotedTaskId: z.string().nullable().default(null),
});
export type ReusableListItem = z.infer<typeof ReusableListItemSchema>;

export const ReusableListSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  kind: z.enum(['packing', 'shopping', 'checklist', 'templates', 'custom']).default('checklist'),
  icon: z.string().default('list'),
  color: z.string().default('#142D50'),
  items: z.array(ReusableListItemSchema).default([]),
  tagIds: z.array(z.string()).default([]),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type ReusableList = z.infer<typeof ReusableListSchema>;

// Health Module: Exercise Logs & Menstrual Cycle Logs (Non-Diagnostic Personal Tracking)
export const ExerciseLogSchema = z.object({
  id: z.string(),
  date: z.string(), // YYYY-MM-DD
  activityType: z.string().min(1),
  durationMinutes: z.number().int().min(1).max(1440),
  intensity: z.enum(['low', 'moderate', 'vigorous']).default('moderate'),
  distanceKm: z.number().min(0).nullable().default(null),
  calories: z.number().int().min(0).nullable().default(null),
  notes: z.string().default(''),
  source: z.enum(['manual', 'import', 'healthkit']).default('manual'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type ExerciseLog = z.infer<typeof ExerciseLogSchema>;

export const MenstrualCycleLogSchema = z.object({
  id: z.string(),
  startDate: z.string(), // YYYY-MM-DD
  endDate: z.string().nullable().default(null),
  flowLevel: z.enum(['spotting', 'light', 'medium', 'heavy']).default('medium'),
  symptoms: z.array(z.string()).default([]),
  notes: z.string().default(''),
  source: z.enum(['manual', 'import', 'healthkit']).default('manual'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type MenstrualCycleLog = z.infer<typeof MenstrualCycleLogSchema>;

export const WaterLogSchema = z.object({
  id: z.string(),
  date: z.string(), // YYYY-MM-DD
  amountMl: z.number().int().min(1).max(5000),
  loggedAt: z.string(),
  note: z.string().default(''),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type WaterLog = z.infer<typeof WaterLogSchema>;

// Finance & Multi-Currency Budget Overhaul
export const CurrencyCodeSchema = z.enum([
  'USD',
  'EUR',
  'GBP',
  'TOMAN',
  'IRT',
  'IRR',
  'CAD',
  'TRY',
  'AED',
]);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const BudgetCategorySchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  color: z.string().default('#142D50'),
  monthlyLimit: z.number().min(0).default(0),
  subcategories: z.array(z.string()).optional(),
  rolloverBalance: z.number().optional(),
});
export type BudgetCategory = z.infer<typeof BudgetCategorySchema>;

export const FinancialAccountSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  accountType: z.enum(['cash', 'bank', 'card', 'savings', 'investment']).default('bank'),
  currency: CurrencyCodeSchema.default('USD'),
  initialBalance: z.number().default(0),
  color: z.string().default('#142D50'),
  customTypeLabel: z.string().nullable().optional(),
  reservedAmount: z.number().min(0).optional(),
  archivedAt: z.string().nullable().optional(),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type FinancialAccount = z.infer<typeof FinancialAccountSchema>;

export const SubscriptionSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  amount: z.number().min(0),
  currency: CurrencyCodeSchema.default('USD'),
  billingCycle: z.enum(['weekly', 'monthly', 'yearly']).default('monthly'),
  nextBillingDate: z.string(),
  category: z.string().default('Subscriptions'),
  accountId: z.string().nullable().default(null),
  autoConfirm: z.boolean().default(false),
  active: z.boolean().default(true),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Subscription = z.infer<typeof SubscriptionSchema>;

export const SavingsGoalSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  targetAmount: z.number().min(1),
  currentAmount: z.number().min(0).default(0),
  currency: CurrencyCodeSchema.default('USD'),
  deadline: z.string().nullable().default(null),
  accountId: z.string().nullable().default(null),
  projectId: z.string().nullable().optional(),
  color: z.string().default('#2F6F5E'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type SavingsGoal = z.infer<typeof SavingsGoalSchema>;

export const MoneyOverviewWidgetIdSchema = z.enum([
  'summary',
  'quick_actions',
  'budget',
  'spending',
  'recent_transactions',
]);
export type MoneyOverviewWidgetId = z.infer<typeof MoneyOverviewWidgetIdSchema>;

export const MoneyOverviewWidgetConfigSchema = z.object({
  id: MoneyOverviewWidgetIdSchema,
  visible: z.boolean().default(true),
  order: z.number().int().default(0),
});
export type MoneyOverviewWidgetConfig = z.infer<typeof MoneyOverviewWidgetConfigSchema>;

export const MoneyWishlistItemSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  estimatedCost: z.number().min(0),
  currency: CurrencyCodeSchema.default('USD'),
  category: z.string().default('Shopping'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  targetDate: z.string().nullable().default(null),
  purchased: z.boolean().default(false),
  notes: z.string().default(''),
});
export type MoneyWishlistItem = z.infer<typeof MoneyWishlistItemSchema>;

export const MoneyDebtItemSchema = z.object({
  id: z.string(),
  person: z.string().min(1),
  direction: z.enum(['owed_to_me', 'i_owe']).default('owed_to_me'),
  amount: z.number().min(0),
  paidAmount: z.number().min(0).default(0),
  currency: CurrencyCodeSchema.default('USD'),
  dueDate: z.string().nullable().default(null),
  note: z.string().default(''),
  settled: z.boolean().default(false),
  isSharedExpense: z.boolean().default(false),
});
export type MoneyDebtItem = z.infer<typeof MoneyDebtItemSchema>;

export const MoneySettingsSchema = z.object({
  currency: CurrencyCodeSchema.default('USD'),
  reportingCurrency: CurrencyCodeSchema.optional(),
  exchangeRates: z.record(z.string(), z.number().positive()).default({
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    CAD: 1.38,
    AED: 3.67,
    TRY: 34.5,
    TOMAN: 70000,
    IRT: 70000,
    IRR: 700000,
  }),
  monthlyBudget: z.number().min(0).default(4500),
  budgetStart: z.string().optional(),
  budgetEnd: z.string().optional(),
  categories: z.array(BudgetCategorySchema).default([]),
  budgetMethod: z.enum(['simple', 'category', 'envelope']).optional(),
  periodType: z.enum(['monthly', 'weekly', 'custom']).optional(),
  rolloverEnabled: z.boolean().optional(),
  rolloverBalance: z.number().optional(),
  exchangeRateUpdatedAt: z.string().nullable().optional(),
  exchangeRateSource: z.string().nullable().optional(),
  overviewWidgets: z.array(MoneyOverviewWidgetConfigSchema).optional(),
  privacy: z
    .object({
      enabled: z.boolean().default(false),
      hideBalances: z.boolean().default(true),
      hideAmounts: z.boolean().default(true),
      hideChartValues: z.boolean().default(true),
    })
    .optional(),
  notifications: z
    .object({
      budgetAlertsEnabled: z.boolean().default(true),
      budgetAlertThresholdPct: z.number().min(50).max(100).default(80),
      upcomingBillsEnabled: z.boolean().default(true),
      reminderDaysBefore: z.number().int().min(0).max(14).default(3),
    })
    .optional(),
  planningItems: z
    .object({
      wishlist: z.array(MoneyWishlistItemSchema).default([]),
      debts: z.array(MoneyDebtItemSchema).default([]),
      noSpendDates: z.array(z.string()).default([]),
    })
    .optional(),
});
export type MoneySettings = z.infer<typeof MoneySettingsSchema>;

export const MoneyEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(['income', 'fixed', 'variable', 'transfer', 'scheduled', 'adjustment']),
  title: z.string().min(1),
  amount: z.number().min(0),
  currency: CurrencyCodeSchema.optional(),
  category: z.string().default('General'),
  subcategory: z.string().nullable().optional(),
  date: z.string(),
  dueDate: z.string().nullable().default(null),
  confirmed: z.boolean().default(true),
  accountId: z.string().nullable().default(null),
  toAccountId: z.string().nullable().default(null),
  projectId: z.string().nullable().default(null),
  savingsGoalId: z.string().nullable().optional(),
  refundOfId: z.string().nullable().optional(),
  adjustmentDirection: z.enum(['credit', 'debit']).optional(),
  note: z.string().optional(),
  tagIds: z.array(z.string()).default([]),
  receiptDataUrl: z.string().nullable().default(null),
  receiptName: z.string().nullable().default(null),
  recurringMonthly: z.boolean().default(false),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type MoneyEntry = z.infer<typeof MoneyEntrySchema>;

export const ThemeModeSchema = z.enum(['system', 'light', 'dark']).default('system');
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export const DensityModeSchema = z.enum(['compact', 'comfortable', 'spacious']).default('compact');
export type DensityMode = z.infer<typeof DensityModeSchema>;

export const SavedThemeSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  lightPrimary: z.string(),
  lightAccent: z.string(),
  darkPrimary: z.string(),
  darkAccent: z.string(),
});
export type SavedTheme = z.infer<typeof SavedThemeSchema>;

export const MoreModuleConfigSchema = z.object({
  id: z.string(),
  visible: z.boolean().default(true),
  order: z.number().int(),
});
export type MoreModuleConfig = z.infer<typeof MoreModuleConfigSchema>;

export const DEFAULT_MORE_MODULES: MoreModuleConfig[] = [
  { id: 'inbox', visible: true, order: 0 },
  { id: 'focus', visible: true, order: 1 },
  { id: 'finance', visible: true, order: 2 },
  { id: 'health', visible: true, order: 3 },
  { id: 'classes', visible: true, order: 4 },
  { id: 'analytics', visible: true, order: 5 },
  { id: 'seasons', visible: true, order: 6 },
  { id: 'notes', visible: true, order: 7 },
  { id: 'templates', visible: true, order: 8 },
  { id: 'projects', visible: true, order: 9 },
  { id: 'habits', visible: true, order: 10 },
  { id: 'lists', visible: true, order: 11 },
  { id: 'reviews', visible: true, order: 12 },
  { id: 'timeline', visible: true, order: 13 },
  { id: 'wontdo', visible: true, order: 14 },
];

export const SwipeActionSchema = z.enum(['actions', 'complete', 'tomorrow', 'archive', 'none']);
export type SwipeAction = z.infer<typeof SwipeActionSchema>;

export const CompletedVisibilitySchema = z.enum([
  'hide_completed',
  'show_all',
  'completed_only',
  'collapse_completed',
]);
export type CompletedVisibility = z.infer<typeof CompletedVisibilitySchema>;

export const PlannerModuleConfigSchema = z.object({
  id: z.string(),
  visible: z.boolean().default(true),
  order: z.number().int(),
});
export type PlannerModuleConfig = z.infer<typeof PlannerModuleConfigSchema>;

export const DEFAULT_PLANNER_MODULES: PlannerModuleConfig[] = [
  { id: 'master_planner', visible: true, order: 0 },
  { id: 'projects', visible: true, order: 1 },
  { id: 'finance', visible: true, order: 2 },
  { id: 'focus', visible: true, order: 3 },
  { id: 'health', visible: true, order: 4 },
  { id: 'habits', visible: true, order: 5 },
  { id: 'reviews', visible: true, order: 6 },
  { id: 'seasons', visible: true, order: 7 },
  { id: 'wontdo', visible: true, order: 8 },
  { id: 'deadlines', visible: true, order: 9 },
  { id: 'inbox', visible: true, order: 10 },
  { id: 'lists', visible: true, order: 11 },
  { id: 'templates', visible: true, order: 12 },
];

export const ViewPreferencesSchema = z.object({
  masterPlannerMode: z.enum(['tree', 'period', 'overview', 'structure', 'timeline', 'list']).default('tree'),
  masterPlannerPeriodLevel: z.enum(['yearly', 'monthly', 'weekly']).default('monthly'),
  expandedPlanIds: z.array(z.string()).default([]),
  focusedPlanId: z.string().nullable().default(null),
  calendarMode: z.enum(['day', 'threeDay', 'week', 'month', 'year', 'agenda', 'schedule']).default('month'),
  analyticsTab: z.enum(['overview', 'productivity', 'projects', 'time', 'habits', 'health', 'finance']).default('overview'),
  analyticsPreset: z.enum(['today', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year', 'custom']).default('this_month'),
  analyticsCustomStart: z.string().nullable().default(null),
  analyticsCustomEnd: z.string().nullable().default(null),
  completedVisibility: CompletedVisibilitySchema.default('collapse_completed'),
  todaySortMode: TaskSortModeSchema.default('priority'),
  inboxSortMode: TaskSortModeSchema.default('priority'),
  projectSortMode: TaskSortModeSchema.default('priority'),
});
export type ViewPreferences = z.infer<typeof ViewPreferencesSchema>;

export const HealthSettingsSchema = z.object({
  cycleTrackingEnabled: z.boolean().default(false),
  averageCycleLengthDays: z.number().int().min(18).max(60).default(28),
  averagePeriodLengthDays: z.number().int().min(1).max(14).default(5),
  showCycleOnCalendar: z.boolean().default(true),
  showCyclePredictions: z.boolean().default(true),
  hideCycleDetailsPrivacy: z.boolean().default(false),
  healthKitBridgeNoteSeen: z.boolean().default(false),
  hydrationGoalMl: z.number().int().min(0).max(10000).nullable().optional(),
});
export type HealthSettings = z.infer<typeof HealthSettingsSchema>;

export const AssistantDataAccessSchema = z.object({
  tasks: z.boolean().default(true),
  calendar: z.boolean().default(true),
  projects: z.boolean().default(true),
  goals: z.boolean().default(true),
  habits: z.boolean().default(true),
  focus: z.boolean().default(true),
  analytics: z.boolean().default(true),
  health: z.boolean().default(false),
  finance: z.boolean().default(false),
});
export type AssistantDataAccess = z.infer<typeof AssistantDataAccessSchema>;

export const AssistantBehaviorModeSchema = z.enum(['on_demand', 'proactive', 'adaptive']);
export type AssistantBehaviorMode = z.infer<typeof AssistantBehaviorModeSchema>;

export const AssistantResponseStyleSchema = z.enum(['concise', 'balanced', 'detailed']);
export type AssistantResponseStyle = z.infer<typeof AssistantResponseStyleSchema>;

export const AssistantSettingsSchema = z.object({
  behaviorMode: AssistantBehaviorModeSchema.default('on_demand'),
  responseStyle: AssistantResponseStyleSchema.default('balanced'),
  streamingEnabled: z.boolean().default(true),
  proactiveAlertsEnabled: z.boolean().default(true),
  autoSuggestMemoryUpdates: z.boolean().default(false),
});
export type AssistantSettings = z.infer<typeof AssistantSettingsSchema>;

export const AssistantMemoryNoteSchema = z.object({
  id: z.string(),
  label: z.string(),
  content: z.string(),
  enabled: z.boolean().default(true),
  updatedAt: z.string(),
});
export type AssistantMemoryNote = z.infer<typeof AssistantMemoryNoteSchema>;

export const AssistantMemorySchema = z.object({
  sleepTime: z.string().default('23:30'),
  wakeTime: z.string().default('07:30'),
  workHoursLabel: z.string().default('09:00–17:30'),
  peakFocusWindow: z.enum(['morning', 'midday', 'afternoon', 'evening']).default('morning'),
  restDays: z.array(z.number().int().min(0).max(6)).default([5]),
  shortTermGoals: z.array(z.string()).default([]),
  longTermGoals: z.array(z.string()).default([]),
  recurringConcerns: z.array(z.string()).default([]),
  notes: z.array(AssistantMemoryNoteSchema).default([]),
});
export type AssistantMemory = z.infer<typeof AssistantMemorySchema>;

export const AssistantAttachmentSchema = z.object({
  id: z.string(),
  kind: z.enum(['dayline_item', 'image', 'file']),
  entityKind: z.enum(['task', 'project', 'plan', 'habit', 'class']).optional(),
  entityId: z.string().optional(),
  title: z.string(),
  subtitle: z.string().optional(),
  mimeType: z.string().optional(),
  textPreview: z.string().optional(),
  dataUrl: z.string().optional(),
});
export type AssistantAttachment = z.infer<typeof AssistantAttachmentSchema>;

export const AssistantPlanBlockCategorySchema = z.enum([
  'deep_work',
  'study',
  'errand',
  'rest',
  'flexible',
  'protected',
]);
export type AssistantPlanBlockCategory = z.infer<typeof AssistantPlanBlockCategorySchema>;

export const AssistantAdjustedBlockSchema = z.object({
  id: z.string(),
  taskId: z.string().optional(),
  action: z.enum(['schedule_task', 'create_task', 'break', 'flexible', 'protected']).default('schedule_task'),
  title: z.string(),
  categoryLabel: z.string().default('Focus'),
  categoryKind: AssistantPlanBlockCategorySchema.default('deep_work'),
  scheduledDate: z.string().optional(),
  startTime: z.string(),
  endTime: z.string(),
  durationMinutes: z.number().int().min(5).max(480),
  priority: PrioritySchema.optional(),
  protected: z.boolean().default(false),
  included: z.boolean().default(true),
  reason: z.string().default(''),
});
export type AssistantAdjustedBlock = z.infer<typeof AssistantAdjustedBlockSchema>;

export const AssistantStructuredCardItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string().optional(),
  meta: z.string().optional(),
  priority: PrioritySchema.optional(),
  done: z.boolean().optional(),
  targetTab: z.enum(['today', 'timeline', 'calendar', 'plan', 'assistant', 'more', 'settings']).optional(),
  targetEntityKind: z.enum(['task', 'project', 'plan', 'habit', 'class']).optional(),
  targetEntityId: z.string().optional(),
});
export type AssistantStructuredCardItem = z.infer<typeof AssistantStructuredCardItemSchema>;

export const AssistantStructuredCardMetricSchema = z.object({
  label: z.string(),
  value: z.string(),
  percent: z.number().min(0).max(100).optional(),
  tone: z.enum(['primary', 'success', 'warning', 'neutral']).optional(),
});
export type AssistantStructuredCardMetric = z.infer<typeof AssistantStructuredCardMetricSchema>;

export const AssistantStructuredCardSchema = z.object({
  kind: z.enum([
    'adjusted_day',
    'weekly_preview',
    'task_proposals',
    'goal_breakdown',
    'priority_list',
    'workload_summary',
    'progress_chart',
    'before_after',
    'conflict_warning',
  ]),
  title: z.string(),
  subtitle: z.string().optional(),
  draftId: z.string().optional(),
  dateIso: z.string().optional(),
  focusedMinutes: z.number().optional(),
  breakFlexibleMinutes: z.number().optional(),
  appliedAt: z.string().optional(),
  adjustedBlocks: z.array(AssistantAdjustedBlockSchema).optional(),
  items: z.array(AssistantStructuredCardItemSchema).optional(),
  metrics: z.array(AssistantStructuredCardMetricSchema).optional(),
  comparison: z
    .object({
      beforeTitle: z.string(),
      beforeSummary: z.string(),
      afterTitle: z.string(),
      afterSummary: z.string(),
    })
    .optional(),
});
export type AssistantStructuredCard = z.infer<typeof AssistantStructuredCardSchema>;

export const AssistantMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  createdAt: z.string(),
  draftId: z.string().optional(),
  source: z.enum(['gemini', 'local_planner']).optional(),
  attachments: z.array(AssistantAttachmentSchema).optional(),
  structuredCard: AssistantStructuredCardSchema.optional(),
  status: z.enum(['streaming', 'done', 'error']).optional(),
  errorDetail: z.string().optional(),
});
export type AssistantMessage = z.infer<typeof AssistantMessageSchema>;

export const AssistantConversationSchema = z.object({
  id: z.string(),
  title: z.string(),
  updatedAt: z.string(),
  messages: z.array(AssistantMessageSchema).default([]),
});
export type AssistantConversation = z.infer<typeof AssistantConversationSchema>;

export const DashboardModuleConfigSchema = z.object({
  id: z.string(),
  visible: z.boolean().default(true),
  order: z.number().int(),
  collapsed: z.boolean().default(false),
});
export type DashboardModuleConfig = z.infer<typeof DashboardModuleConfigSchema>;

export const DEFAULT_DASHBOARD_MODULES: DashboardModuleConfig[] = [
  { id: 'up_next', visible: true, order: 0, collapsed: false },
  { id: 'overview', visible: true, order: 1, collapsed: false },
  { id: 'tasks', visible: true, order: 2, collapsed: false },
  { id: 'deadlines', visible: true, order: 3, collapsed: false },
  { id: 'hourly_preview', visible: true, order: 4, collapsed: false },
  { id: 'habits', visible: true, order: 5, collapsed: false },
  { id: 'classes', visible: true, order: 6, collapsed: false },
  { id: 'health_meds', visible: true, order: 7, collapsed: false },
  { id: 'money', visible: true, order: 8, collapsed: false },
];

export const QuickAddCaptureTypeSchema = z.enum([
  'task',
  'appointment',
  'note',
  'expense',
  'income',
  'water',
  'habit',
  'focus',
  'project',
  'goal',
  'class',
  'medication',
  'exercise',
  'cycle',
  'list',
]);
export type QuickAddCaptureType = z.infer<typeof QuickAddCaptureTypeSchema>;

export const QuickAddPreferencesSchema = z.object({
  defaultType: QuickAddCaptureTypeSchema.default('task'),
  contextAwareDefaults: z.boolean().default(true),
  defaultTaskDate: z.enum(['today', 'tomorrow', 'none']).default('today'),
  defaultPriority: PrioritySchema.default('medium'),
  defaultProjectId: z.string().nullable().default(null),
  pinnedShortcuts: z
    .array(QuickAddCaptureTypeSchema)
    .default(['task', 'appointment', 'expense', 'water', 'note']),
  recentShortcutTypes: z
    .array(QuickAddCaptureTypeSchema)
    .default(['task', 'appointment', 'expense', 'water']),
  favoriteTemplateIds: z.array(z.string()).default([]),
  nlpAutoDetect: z.boolean().default(true),
  aiSmartCaptureEnabled: z.boolean().default(true),
  continuousAddCarryOver: z
    .object({
      date: z.boolean().default(true),
      project: z.boolean().default(true),
      priority: z.boolean().default(false),
      tags: z.boolean().default(false),
    })
    .default({ date: true, project: true, priority: false, tags: false }),
  defaultHydrationMl: z.number().int().min(50).max(2000).default(250),
  hapticsEnabled: z.boolean().default(true),
});
export type QuickAddPreferences = z.infer<typeof QuickAddPreferencesSchema>;

export const DEFAULT_QUICK_ADD_PREFERENCES: QuickAddPreferences = {
  defaultType: 'task',
  contextAwareDefaults: true,
  defaultTaskDate: 'today',
  defaultPriority: 'medium',
  defaultProjectId: null,
  pinnedShortcuts: ['task', 'appointment', 'expense', 'water', 'note'],
  recentShortcutTypes: ['task', 'appointment', 'expense', 'water'],
  favoriteTemplateIds: [],
  nlpAutoDetect: true,
  aiSmartCaptureEnabled: true,
  continuousAddCarryOver: { date: true, project: true, priority: false, tags: false },
  defaultHydrationMl: 250,
  hapticsEnabled: true,
};

export const UserPreferencesSchema = z.object({
  language: LanguageSchema.default('en'),
  primaryCalendar: CalendarSystemSchema.default('gregorian'),
  showDualDates: z.boolean().default(true),
  digitStyle: z.enum(['persian', 'latin']).default('latin'),
  firstDayOfWeek: z.enum(['saturday', 'monday']).default('monday'),
  dailyCapacityMinutes: z.number().int().min(60).max(960).default(360),
  dailyCapacityTasks: z.number().int().min(1).max(30).default(7),
  displayName: z.string().default('Dayline Personal'),
  themeMode: ThemeModeSchema.default('system'),
  accentColor: z.string().default('#193B60'),
  primaryColor: z.string().default('#80B5EF'),
  lightAccentColor: z.string().default('#193B60'),
  darkPrimaryColor: z.string().default('#80B5EF'),
  darkAccentColor: z.string().default('#FFFFFF'),
  appearancePresetId: z.string().default('signature_blue'),
  savedThemes: z.array(SavedThemeSchema).default([]),
  showBrandCharacter: z.boolean().default(true),
  interfaceAnimations: z.boolean().default(true),
  favoriteModules: z.array(z.string()).default(['inbox', 'focus', 'finance']),
  moreModules: z.array(MoreModuleConfigSchema).default(DEFAULT_MORE_MODULES),
  densityMode: DensityModeSchema.default('compact'),
  reduceDecorativeMotion: z.boolean().default(false),
  onboardingCompleted: z.boolean().default(true),
  appLockEnabled: z.boolean().default(false),
  appLockPinHash: z.string().nullable().default(null),
  notificationsReadIds: z.array(z.string()).default([]),
  swipeActionsEnabled: z.boolean().default(true),
  swipeRightAction: SwipeActionSchema.default('complete'),
  swipeLeftAction: SwipeActionSchema.default('actions'),
  workStartHour: z.number().int().min(0).max(22).default(6),
  workEndHour: z.number().int().min(1).max(24).default(23),
  breakMinutesBetweenTasks: z.number().int().min(0).max(60).default(10),
  holidayRegion: z.enum(['none', 'iran', 'us', 'global']).default('global'),
  deadlineHorizonDays: z.number().int().min(1).max(30).default(7),
  defaultFocusWorkMinutes: z.number().int().min(5).max(180).default(25),
  defaultFocusBreakMinutes: z.number().int().min(1).max(60).default(5),
  reviewPromptEnabled: z.boolean().default(true),
  googleCalendarAutoSync: z.boolean().default(false),
  googleCalendarSelectedId: z.string().default('primary'),
  lastRolloverCheckedDate: z.string().nullable().default(null),
  dashboardModules: z.array(DashboardModuleConfigSchema).default(DEFAULT_DASHBOARD_MODULES),
  plannerModules: z.array(PlannerModuleConfigSchema).default(DEFAULT_PLANNER_MODULES),
  viewPreferences: ViewPreferencesSchema.default({
    masterPlannerMode: 'tree',
    masterPlannerPeriodLevel: 'monthly',
    expandedPlanIds: [],
    focusedPlanId: null,
    calendarMode: 'month',
    analyticsTab: 'overview',
    analyticsPreset: 'this_month',
    analyticsCustomStart: null,
    analyticsCustomEnd: null,
    completedVisibility: 'collapse_completed',
    todaySortMode: 'priority',
    inboxSortMode: 'priority',
    projectSortMode: 'priority',
  }),
  healthSettings: HealthSettingsSchema.default({
    cycleTrackingEnabled: false,
    averageCycleLengthDays: 28,
    averagePeriodLengthDays: 5,
    showCycleOnCalendar: true,
    showCyclePredictions: true,
    hideCycleDetailsPrivacy: false,
    healthKitBridgeNoteSeen: false,
    hydrationGoalMl: null,
  }),
  assistantDataAccess: AssistantDataAccessSchema.default({
    tasks: true,
    calendar: true,
    projects: true,
    goals: true,
    habits: true,
    focus: true,
    analytics: true,
    health: false,
    finance: false,
  }),
  assistantSettings: AssistantSettingsSchema.default({
    behaviorMode: 'on_demand',
    responseStyle: 'balanced',
    streamingEnabled: true,
    proactiveAlertsEnabled: true,
    autoSuggestMemoryUpdates: false,
  }),
  assistantMemory: AssistantMemorySchema.default({
    sleepTime: '23:30',
    wakeTime: '07:30',
    workHoursLabel: '09:00–17:30',
    peakFocusWindow: 'morning',
    restDays: [5],
    shortTermGoals: [],
    longTermGoals: [],
    recurringConcerns: [],
    notes: [],
  }),
  assistantConversations: z.array(AssistantConversationSchema).default([]),
  quickAddPreferences: QuickAddPreferencesSchema.default(DEFAULT_QUICK_ADD_PREFERENCES),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const AIDraftItemSchema = z.object({
  id: z.string(),
  action: z.enum(['create_task', 'schedule_task', 'create_subtask']),
  targetTaskId: z.string().optional(),
  title: z.string().min(1),
  scheduledDate: z.string().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  estimatedMinutes: z.number().int().min(5).max(480).optional(),
  priority: PrioritySchema.optional(),
  reason: z.string().default(''),
  itemStatus: z.enum(['pending', 'approved', 'rejected']).default('pending'),
});
export type AIDraftItem = z.infer<typeof AIDraftItemSchema>;

export const AIDraftSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  summary: z.string(),
  status: z.enum(['pending', 'partially_applied', 'applied', 'discarded']).default('pending'),
  items: z.array(AIDraftItemSchema),
});
export type AIDraft = z.infer<typeof AIDraftSchema>;

export const OutboxMutationSchema = z.object({
  clientMutationId: z.string(),
  entity: z.string(),
  entityId: z.string(),
  op: z.enum(['upsert', 'delete', 'restore']),
  payload: z.record(z.string(), z.unknown()),
  baseVersion: z.number().int(),
  hlc: z.string(),
  status: z.enum(['local', 'pending', 'synced', 'failed']).default('local'),
  errorMessage: z.string().optional(),
  createdAt: z.string(),
});
export type OutboxMutation = z.infer<typeof OutboxMutationSchema>;

export const SyncConflictSchema = z.object({
  id: z.string(),
  entity: z.string(),
  entityId: z.string(),
  entityTitle: z.string(),
  field: z.string(),
  localValue: z.string(),
  remoteValue: z.string(),
  resolvedWith: z.enum(['unresolved', 'local', 'remote']).default('unresolved'),
  detectedAt: z.string(),
});
export type SyncConflict = z.infer<typeof SyncConflictSchema>;

export const DeviceInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  platform: z.enum(['web', 'ios', 'desktop']).default('web'),
  lastSyncAt: z.string().nullable().default(null),
});
export type DeviceInfo = z.infer<typeof DeviceInfoSchema>;

export const DaylineStoreSchema = z.object({
  schemaVersion: z.literal(2).default(2),
  seq: z.number().int().default(0),
  deviceId: z.string(),
  lastSyncedAt: z.string().nullable().default(null),
  preferences: UserPreferencesSchema,
  plans: z.array(PlanSchema),
  tasks: z.array(TaskSchema),
  subtasks: z.array(SubtaskSchema),
  lifeAreas: z.array(LifeAreaSchema),
  projects: z.array(ProjectSchema),
  tags: z.array(TagSchema),
  habits: z.array(HabitSchema),
  habitLogs: z.array(HabitLogSchema),
  recurrenceSeries: z.array(RecurrenceSeriesSchema),
  recurrenceExceptions: z.array(RecurrenceExceptionSchema),
  templates: z.array(TemplateSchema),
  focusSessions: z.array(FocusSessionSchema),
  activeFocusTimer: ActiveFocusTimerSchema.nullable().default(null),
  reflections: z.array(ReflectionSchema),
  seasons: z.array(SeasonSchema),
  seasonGoals: z.array(SeasonGoalSchema),
  classes: z.array(ClassScheduleSchema).default([]),
  classExceptions: z.array(ClassExceptionSchema).default([]),
  medications: z.array(MedicationSchema).default([]),
  medicationLogs: z.array(MedicationLogSchema).default([]),
  exerciseLogs: z.array(ExerciseLogSchema).default([]),
  menstrualCycles: z.array(MenstrualCycleLogSchema).default([]),
  waterLogs: z.array(WaterLogSchema).default([]),
  reusableLists: z.array(ReusableListSchema).default([]),
  moneySettings: MoneySettingsSchema,
  moneyEntries: z.array(MoneyEntrySchema),
  financialAccounts: z.array(FinancialAccountSchema).default([]),
  subscriptions: z.array(SubscriptionSchema).default([]),
  savingsGoals: z.array(SavingsGoalSchema).default([]),
  aiDrafts: z.array(AIDraftSchema),
  outbox: z.array(OutboxMutationSchema),
  conflicts: z.array(SyncConflictSchema),
  devices: z.array(DeviceInfoSchema),
});
export type DaylineStore = z.infer<typeof DaylineStoreSchema>;

// Legacy Dayline v30 backup format for safe migration preview
export const LegacyV30BackupSchema = z.object({
  version: z.union([z.string(), z.number()]).optional(),
  tasks: z
    .array(
      z.object({
        id: z.union([z.string(), z.number()]).optional(),
        title: z.string(),
        date: z.string().nullable().optional(),
        deadline: z.string().nullable().optional(),
        done: z.boolean().optional(),
        wontDo: z.boolean().optional(),
        status: z.string().optional(),
        priority: z.string().optional(),
        notes: z.string().optional(),
        estimatedMinutes: z.number().optional(),
        subtasks: z
          .array(
            z.object({
              id: z.union([z.string(), z.number()]).optional(),
              title: z.string(),
              done: z.boolean().optional(),
            })
          )
          .optional(),
      })
    )
    .default([]),
  projects: z.array(z.object({ id: z.union([z.string(), z.number()]).optional(), title: z.string(), color: z.string().optional() })).default([]),
  habits: z.array(z.object({ id: z.union([z.string(), z.number()]).optional(), title: z.string() })).default([]),
  money: z
    .array(
      z.object({
        id: z.union([z.string(), z.number()]).optional(),
        title: z.string(),
        amount: z.number(),
        kind: z.enum(['income', 'fixed', 'variable']).optional(),
        date: z.string().optional(),
      })
    )
    .default([]),
});
export type LegacyV30Backup = z.infer<typeof LegacyV30BackupSchema>;
