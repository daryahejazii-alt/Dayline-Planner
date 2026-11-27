import { z } from 'zod';

export const LanguageSchema = z.enum(['en', 'fa']);
export type AppLanguage = z.infer<typeof LanguageSchema>;

export const CalendarSystemSchema = z.enum(['solar_hijri', 'gregorian']);
export type CalendarSystem = z.infer<typeof CalendarSystemSchema>;

export const TaskStatusSchema = z.enum(['pending', 'done', 'wont_do']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const PrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export type Priority = z.infer<typeof PrioritySchema>;

export const PlanLevelSchema = z.enum(['yearly', 'monthly', 'weekly']);
export type PlanLevel = z.infer<typeof PlanLevelSchema>;

export const PlanSchema = z.object({
  id: z.string(),
  level: PlanLevelSchema,
  parentId: z.string().nullable().default(null),
  title: z.string().min(1),
  startDate: z.string(),
  endDate: z.string(),
  deadline: z.string().nullable().default(null),
  calendarSystem: CalendarSystemSchema.default('solar_hijri'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Plan = z.infer<typeof PlanSchema>;

export const TaskSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  scheduledDate: z.string().nullable().default(null),
  deadline: z.string().nullable().default(null),
  planId: z.string().nullable().default(null),
  startTime: z.string().nullable().default(null), // HH:MM
  endTime: z.string().nullable().default(null), // HH:MM
  estimatedMinutes: z.number().int().min(0).default(30),
  priority: PrioritySchema.default('medium'),
  isImportant: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  isMainThree: z.boolean().default(false),
  projectId: z.string().nullable().default(null),
  notes: z.string().default(''),
  status: TaskStatusSchema.default('pending'),
  seriesId: z.string().nullable().default(null),
  occurrenceDate: z.string().nullable().default(null),
  reminderTime: z.string().nullable().default(null), // HH:MM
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
  sortOrder: z.number().default(1000),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Subtask = z.infer<typeof SubtaskSchema>;

export const LifeAreaSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  color: z.string().default('#6F4D8C'),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type LifeArea = z.infer<typeof LifeAreaSchema>;

export const ProjectSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  lifeAreaId: z.string().nullable().default(null),
  color: z.string().default('#6F4D8C'),
  status: z.enum(['active', 'completed', 'archived']).default('active'),
  deadline: z.string().nullable().default(null),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type Project = z.infer<typeof ProjectSchema>;

export const TagSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  parentId: z.string().nullable().default(null),
  color: z.string().default('#6F4D8C'),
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
  color: z.string().default('#3D7A5A'),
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
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type HabitLog = z.infer<typeof HabitLogSchema>;

export const RecurrenceEndConditionSchema = z.enum(['never', 'until_date', 'after_weeks', 'after_count']);
export type RecurrenceEndCondition = z.infer<typeof RecurrenceEndConditionSchema>;

export const RecurrenceSeriesSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  type: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(365).default(1),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  calendarSystem: CalendarSystemSchema.default('solar_hijri'),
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
  reminderTime: z.string().nullable().default(null),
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

export const TemplateSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string().default(''),
  items: z.array(
    z.object({
      title: z.string().min(1),
      estimatedMinutes: z.number().int().min(0).default(30),
      priority: PrioritySchema.default('medium'),
      isImportant: z.boolean().default(false),
      isUrgent: z.boolean().default(false),
      subtasks: z.array(z.string()).default([]),
    })
  ),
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
  color: z.string().default('#6F4D8C'),
});
export type BudgetCategory = z.infer<typeof BudgetCategorySchema>;

export const MoneySettingsSchema = z.object({
  currency: CurrencyCodeSchema.default('USD'),
  monthlyBudget: z.number().min(0).default(4500),
  budgetStart: z.string().optional(),
  budgetEnd: z.string().optional(),
  categories: z.array(BudgetCategorySchema).default([]),
});
export type MoneySettings = z.infer<typeof MoneySettingsSchema>;

export const MoneyEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(['income', 'fixed', 'variable']),
  title: z.string().min(1),
  amount: z.number().min(0),
  category: z.string().default('General'),
  date: z.string(),
  recurringMonthly: z.boolean().default(false),
  version: z.number().int().default(1),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});
export type MoneyEntry = z.infer<typeof MoneyEntrySchema>;

export const ThemeModeSchema = z.enum(['system', 'light', 'dark']).default('system');
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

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
  accentColor: z.string().default('#6F4D8C'),
  workStartHour: z.number().int().min(0).max(22).default(6),
  workEndHour: z.number().int().min(1).max(24).default(23),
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
  reflections: z.array(ReflectionSchema),
  seasons: z.array(SeasonSchema),
  seasonGoals: z.array(SeasonGoalSchema),
  moneySettings: MoneySettingsSchema,
  moneyEntries: z.array(MoneyEntrySchema),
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
