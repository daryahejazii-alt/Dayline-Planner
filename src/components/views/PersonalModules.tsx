import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Edit3,
  GraduationCap,
  Info,
  ListChecks,
  Pill,
  Plus,
  RotateCcw,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import {
  formatDateLabel,
  formatDigits,
  getOrderedWeekdays,
  getWeekdayName,
  getWeekdayShortName,
  todayIso,
} from '../../core/calendar';
import { projectClassesForDateRange, projectMedicationDosesForDate } from '../../core/planner';
import type { ClassSessionSlot, Medication, ReusableList, TagSection } from '../../schema/dayline';
import { SwipeableActionRow } from '../shared/SwipeableActionRow';

const TAG_COLORS = ['#142D50', '#27466B', '#2F6F5E', '#A87022', '#A94429', '#4A6FA5', '#7D7496'];

const SECTION_OPTIONS: Array<{ id: TagSection; en: string; fa: string }> = [
  { id: 'all', en: 'All Sections', fa: 'همه بخش‌ها' },
  { id: 'tasks', en: 'Tasks', fa: 'تسک‌ها' },
  { id: 'projects', en: 'Projects', fa: 'پروژه‌ها' },
  { id: 'deadlines', en: 'Deadlines', fa: 'ددلاین‌ها' },
  { id: 'habits', en: 'Habits', fa: 'عادت‌ها' },
  { id: 'budget', en: 'Finance', fa: 'امور مالی' },
  { id: 'classes', en: 'Classes', fa: 'کلاس‌ها' },
  { id: 'health', en: 'Health', fa: 'سلامت' },
  { id: 'medicine', en: 'Medicine', fa: 'داروها' },
  { id: 'lists', en: 'Lists', fa: 'لیست‌ها' },
];

export const TagsManagerView: React.FC = () => {
  const {
    store,
    tagsSectionFilter,
    setTagsSectionFilter,
    createTag,
    updateTag,
    deleteTag,
  } = useDayline();

  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [color, setColor] = useState('#142D50');
  const [section, setSection] = useState<TagSection>(tagsSectionFilter || 'all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#142D50');
  const [editSection, setEditSection] = useState<TagSection>('all');

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;

  const activeTags = store.tags.filter((tg) => !tg.deletedAt);
  const filteredTags =
    tagsSectionFilter === 'all'
      ? activeTags
      : activeTags.filter((tg) => tg.section === tagsSectionFilter || tg.section === 'all');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createTag(name.trim(), parentId || null, color, section);
    setName('');
    setParentId('');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <TagIcon className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'مدیریت متمرکز برچسب‌ها' : 'Centralized Tag Manager'}</span>
            </h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'ایجاد و سازمان‌دهی برچسب‌های بخش‌های مختلف برنامه از یک جا.'
                : 'Create, color-code, and organize hierarchical tags across all Dayline sections.'}
            </p>
          </div>
          <span className="text-xs font-semibold text-[var(--dl-ink-muted)] tabular-nums">
            {formatDigits(filteredTags.length, digits)} {isFa ? 'برچسب' : 'tags'}
          </span>
        </div>

        {/* Section Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {SECTION_OPTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => {
                setTagsSectionFilter(sec.id);
                setSection(sec.id);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tagsSectionFilter === sec.id
                  ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                  : 'border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              {isFa ? sec.fa : sec.en}
            </button>
          ))}
        </div>

        {/* Add Tag Form */}
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-[var(--dl-border-soft)]">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isFa ? 'نام برچسب جدید...' : 'New tag name...'}
            className="sm:col-span-4 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
          />
          <select
            value={section}
            onChange={(e) => setSection(e.target.value as TagSection)}
            aria-label={isFa ? 'بخش مرتبط' : 'Target section'}
            className="sm:col-span-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[42px]"
          >
            {SECTION_OPTIONS.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {isFa ? sec.fa : sec.en}
              </option>
            ))}
          </select>
          <select
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            aria-label={isFa ? 'برچسب والد' : 'Parent tag'}
            className="sm:col-span-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[42px]"
          >
            <option value="">{isFa ? 'بدون والد (ریشه)' : 'No parent (Root)'}</option>
            {activeTags.map((tg) => (
              <option key={tg.id} value={tg.id}>
                {tg.name}
              </option>
            ))}
          </select>
          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-label={isFa ? 'رنگ برچسب' : 'Tag color'}
              className="h-[42px] w-11 rounded-xl border border-[var(--dl-border)] bg-transparent cursor-pointer shrink-0 p-1"
            />
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-3 py-2 text-xs font-semibold hover:bg-[var(--dl-accent-hover)] min-h-[42px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isFa ? 'افزودن' : 'Add'}</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {TAG_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setColor(hex)}
              aria-label={`Color ${hex}`}
              className={`h-6 w-6 rounded-full border-2 transition-transform ${
                color.toLowerCase() === hex.toLowerCase() ? 'border-[var(--dl-ink)] scale-110' : 'border-transparent'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      {/* Tags Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredTags.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-8 text-center text-xs text-[var(--dl-ink-muted)]">
            {isFa ? 'هنوز برچسبی برای این بخش ثبت نشده است.' : 'No tags created for this section yet.'}
          </div>
        ) : (
          filteredTags.map((tg) => {
            const parent = tg.parentId ? activeTags.find((p) => p.id === tg.parentId) : null;
            const secMeta = SECTION_OPTIONS.find((s) => s.id === tg.section);
            const isEditing = editingId === tg.id;

            return (
              <div
                key={tg.id}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 flex flex-col justify-between gap-2.5"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={editSection}
                        onChange={(e) => setEditSection(e.target.value as TagSection)}
                        className="flex-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs"
                      >
                        {SECTION_OPTIONS.map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {isFa ? sec.fa : sec.en}
                          </option>
                        ))}
                      </select>
                      <input
                        type="color"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        className="h-7 w-9 rounded border border-[var(--dl-border)] bg-transparent cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-[var(--dl-border)] px-2.5 py-1 text-xs text-[var(--dl-ink-muted)]"
                      >
                        {isFa ? 'لغو' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editName.trim()) {
                            updateTag(tg.id, { name: editName.trim(), color: editColor, section: editSection });
                          }
                          setEditingId(null);
                        }}
                        className="rounded-lg bg-[var(--dl-accent)] px-2.5 py-1 text-xs font-medium text-[var(--dl-accent-ink)]"
                      >
                        {isFa ? 'ذخیره' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: tg.color }} />
                        <span className="text-sm font-semibold text-[var(--dl-ink)] truncate">{tg.name}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--dl-ink-muted)] truncate">
                        <span>{isFa ? secMeta?.fa : secMeta?.en}</span>
                        {parent && (
                          <>
                            <span className="mx-1.5">·</span>
                            <span>{isFa ? `زیرمجموعه ${parent.name}` : `Child of ${parent.name}`}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(tg.id);
                          setEditName(tg.name);
                          setEditColor(tg.color);
                          setEditSection(tg.section);
                        }}
                        aria-label={isFa ? `ویرایش ${tg.name}` : `Edit ${tg.name}`}
                        className="p-1.5 rounded-lg text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTag(tg.id)}
                        aria-label={isFa ? `حذف ${tg.name}` : `Delete ${tg.name}`}
                        className="p-1.5 rounded-lg text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] hover:bg-[var(--dl-surface-muted)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const ClassesModuleView: React.FC = () => {
  const { store, openDetail, createClass, duplicateClass, deleteClass, upsertClassException } = useDayline();
  const today = todayIso();

  const [title, setTitle] = useState('');
  const [instructor, setInstructor] = useState('');
  const [color, setColor] = useState('#27466B');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(`${today.slice(0, 4)}-12-31`);
  const [notes, setNotes] = useState('');
  const [draftSessions, setDraftSessions] = useState<ClassSessionSlot[]>([
    { id: 'slot-1', dayOfWeek: 1, startTime: '09:00', endTime: '10:30', location: '' },
  ]);

  const [exClassId, setExClassId] = useState('');
  const [exDate, setExDate] = useState(today);
  const [exAction, setExAction] = useState<'cancelled' | 'holiday' | 'rescheduled'>('cancelled');
  const [exStart, setExStart] = useState('11:00');
  const [exEnd, setExEnd] = useState('12:30');
  const [exLocation, setExLocation] = useState('');
  const [exNote, setExNote] = useState('');

  const upcomingProjected = useMemo(
    () =>
      store
        ? projectClassesForDateRange(store.classes, store.classExceptions, today, `${today.slice(0, 4)}-12-31`).slice(0, 10)
        : [],
    [store, today]
  );

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const weekdays = getOrderedWeekdays(store.preferences.firstDayOfWeek);
  const activeClasses = store.classes.filter((c) => !c.deletedAt);

  const handleAddCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || draftSessions.length === 0) return;
    createClass({
      title: title.trim(),
      instructor: instructor.trim(),
      color,
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      sessions: draftSessions,
      tagIds: [],
      notes: notes.trim(),
      protected: true,
    });
    setTitle('');
    setInstructor('');
    setNotes('');
    setDraftSessions([{ id: `slot-${Date.now()}`, dayOfWeek: 1, startTime: '09:00', endTime: '10:30', location: '' }]);
  };

  return (
    <div className="space-y-5">
      {/* Course Builder */}
      <form onSubmit={handleAddCourse} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'برنامه کلاس‌ها و زمان‌بندی هفتگی' : 'Classes & Weekly Timetable'}</span>
            </h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'کلاس‌ها به‌طور خودکار در نمای ساعتی و تقویم نمایش داده می‌شوند و از تغییرات خودکار محافظت می‌شوند.'
                : 'Recurring course sessions appear cleanly on Hourly & Calendar views and stay protected from auto-scheduling.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isFa ? 'نام درس یا دوره...' : 'Course or class title...'}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
          />
          <input
            type="text"
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder={isFa ? 'استاد / مدرس (اختیاری)' : 'Instructor (optional)'}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
          />
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-[var(--dl-ink-muted)] shrink-0">{isFa ? 'شروع' : 'Start'}</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs tabular-nums min-h-[42px]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-[var(--dl-ink-muted)] shrink-0">{isFa ? 'پایان' : 'End'}</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs tabular-nums min-h-[42px]"
            />
          </div>
        </div>

        {/* Weekly Session Slots */}
        <div className="space-y-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--dl-ink)]">
              {isFa ? 'جلسات هفتگی' : 'Weekly Sessions'}
            </span>
            <button
              type="button"
              onClick={() =>
                setDraftSessions((prev) => [
                  ...prev,
                  { id: `slot-${Date.now()}-${prev.length}`, dayOfWeek: 3, startTime: '09:00', endTime: '10:30', location: '' },
                ])
              }
              className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
            >
              + {isFa ? 'افزودن جلسه' : 'Add Weekly Slot'}
            </button>
          </div>

          {draftSessions.map((slot, idx) => (
            <div key={slot.id} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
              <select
                value={slot.dayOfWeek}
                onChange={(e) =>
                  setDraftSessions((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, dayOfWeek: Number(e.target.value) } : s))
                  )
                }
                aria-label={isFa ? 'روز هفته' : 'Day of week'}
                className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2.5 py-2 text-xs min-h-[38px]"
              >
                {weekdays.map((wd) => (
                  <option key={wd} value={wd}>
                    {getWeekdayName(wd, lang)}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={slot.startTime}
                onChange={(e) =>
                  setDraftSessions((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, startTime: e.target.value } : s))
                  )
                }
                className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2 py-2 text-xs tabular-nums min-h-[38px]"
              />
              <input
                type="time"
                value={slot.endTime}
                onChange={(e) =>
                  setDraftSessions((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, endTime: e.target.value } : s))
                  )
                }
                className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2 py-2 text-xs tabular-nums min-h-[38px]"
              />
              <input
                type="text"
                value={slot.location}
                onChange={(e) =>
                  setDraftSessions((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, location: e.target.value } : s))
                  )
                }
                placeholder={isFa ? 'کلاس / لینک' : 'Room / link'}
                className="col-span-1 sm:col-span-4 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2.5 py-2 text-xs min-h-[38px]"
              />
              <button
                type="button"
                disabled={draftSessions.length <= 1}
                onClick={() => setDraftSessions((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove slot"
                className="sm:col-span-1 p-2 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] disabled:opacity-30 justify-self-end"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'رنگ درس' : 'Course color'}</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-10 rounded-lg border border-[var(--dl-border)] bg-transparent cursor-pointer"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-4 py-2.5 text-xs font-semibold hover:bg-[var(--dl-accent-hover)] min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>{isFa ? 'ثبت کلاس' : 'Save Class'}</span>
          </button>
        </div>
      </form>

      {/* Weekly Timetable Grid & Active Courses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--dl-ink)]">
            {isFa ? 'برنامه هفتگی کلاس‌ها' : 'Weekly Timetable'}
          </h3>
          {activeClasses.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'هنوز کلاسی اضافه نشده است.' : 'No classes added yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {activeClasses.map((cls) => (
                <SwipeableActionRow
                  key={cls.id}
                  testId={`class-card-${cls.id}`}
                  itemLabel={cls.title}
                  onEdit={() => openDetail({ kind: 'class', id: cls.id })}
                  onDelete={() => deleteClass(cls.id)}
                  moreActions={[
                    {
                      id: 'duplicate',
                      label: isFa ? 'کپی کلاس' : 'Duplicate',
                      icon: <Copy className="w-3.5 h-3.5" />,
                      onSelect: () => duplicateClass(cls.id),
                    },
                  ]}
                  surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openDetail({ kind: 'class', id: cls.id })}
                      className="flex items-center gap-2 min-w-0 flex-1 text-start hover:text-[var(--dl-primary-text)]"
                    >
                      <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: cls.color }} />
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-[var(--dl-ink)] truncate">{cls.title}</h4>
                        <p className="text-[11px] text-[var(--dl-ink-muted)]">
                          {cls.instructor ? `${cls.instructor} · ` : ''}
                          {formatDateLabel(cls.startDate, calSys, digits, false, lang)} →{' '}
                          {formatDateLabel(cls.endDate, calSys, digits, false, lang)}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteClass(cls.id)}
                      aria-label={isFa ? `حذف ${cls.title}` : `Delete ${cls.title}`}
                      className="p-1.5 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {cls.sessions.map((s) => (
                      <span
                        key={s.id}
                        className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-[11px] text-[var(--dl-ink)] tabular-nums"
                      >
                        {getWeekdayShortName(s.dayOfWeek, lang)} {formatDigits(s.startTime, digits)}–{formatDigits(s.endTime, digits)}
                        {s.location ? ` · ${s.location}` : ''}
                      </span>
                    ))}
                  </div>
                </SwipeableActionRow>
              ))}
            </div>
          )}
        </div>

        {/* Date Exceptions & Holiday Overrides */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--dl-ink)]">
            {isFa ? 'استثنائات و تغییر جلسه' : 'Session Exceptions & Holidays'}
          </h3>
          {activeClasses.length === 0 ? (
            <p className="text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'ابتدا یک کلاس ثبت کنید.' : 'Add a class first to record cancellations or room changes.'}
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cid = exClassId || activeClasses[0].id;
                upsertClassException({
                  classId: cid,
                  date: exDate,
                  action: exAction,
                  overrideStartTime: exAction === 'rescheduled' ? exStart : null,
                  overrideEndTime: exAction === 'rescheduled' ? exEnd : null,
                  overrideLocation: exAction === 'rescheduled' && exLocation.trim() ? exLocation.trim() : null,
                  note: exNote.trim(),
                });
                setExNote('');
              }}
              className="space-y-2.5"
            >
              <select
                value={exClassId || activeClasses[0].id}
                onChange={(e) => setExClassId(e.target.value)}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[40px]"
              >
                {activeClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
                />
                <select
                  value={exAction}
                  onChange={(e) => setExAction(e.target.value as typeof exAction)}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs min-h-[40px]"
                >
                  <option value="cancelled">{isFa ? 'لغو جلسه' : 'Cancelled'}</option>
                  <option value="holiday">{isFa ? 'تعطیل رسمی' : 'Holiday'}</option>
                  <option value="rescheduled">{isFa ? 'تغییر ساعت / مکان' : 'Rescheduled'}</option>
                </select>
              </div>
              {exAction === 'rescheduled' && (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="time"
                    value={exStart}
                    onChange={(e) => setExStart(e.target.value)}
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-xs tabular-nums"
                  />
                  <input
                    type="time"
                    value={exEnd}
                    onChange={(e) => setExEnd(e.target.value)}
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    value={exLocation}
                    onChange={(e) => setExLocation(e.target.value)}
                    placeholder={isFa ? 'مکان جدید' : 'New room'}
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-xs"
                  />
                </div>
              )}
              <input
                type="text"
                value={exNote}
                onChange={(e) => setExNote(e.target.value)}
                placeholder={isFa ? 'یادداشت کوتاه (اختیاری)' : 'Note (optional)'}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] py-2 text-xs font-semibold hover:opacity-90 min-h-[40px]"
              >
                {isFa ? 'ثبت استثناء' : 'Save Exception'}
              </button>
            </form>
          )}

          {upcomingProjected.length > 0 && (
            <div className="pt-3 border-t border-[var(--dl-border-soft)] space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--dl-ink-muted)]">
                {isFa ? 'جلسات پیش‌رو' : 'Upcoming Sessions'}
              </div>
              {upcomingProjected.slice(0, 5).map((occ) => (
                <div key={occ.occurrenceId} className="flex items-center justify-between text-xs py-1">
                  <span className={`truncate ${occ.cancelled ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'}`}>
                    {occ.title}
                  </span>
                  <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0 ms-2">
                    {formatDateLabel(occ.date, calSys, digits, false, lang)} · {formatDigits(occ.startTime, digits)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const MedicineModuleView: React.FC = () => {
  const { store, openDetail, createMedication, duplicateMedication, deleteMedication, logMedicationDose } = useDayline();
  const today = todayIso();

  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [timesStr, setTimesStr] = useState('08:00, 20:00');
  const [frequency, setFrequency] = useState<Medication['frequency']>('daily');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 3, 5]);
  const [intervalDays, setIntervalDays] = useState(2);
  const [notes, setNotes] = useState('');

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;

  const activeMeds = store.medications.filter((m) => !m.deletedAt);
  const todayDoses = projectMedicationDosesForDate(store.medications, store.medicationLogs, today, today, nowHHMM);
  const weekdays = getOrderedWeekdays(store.preferences.firstDayOfWeek);

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedTimes = timesStr
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{2}:\d{2}$/.test(s));
    createMedication({
      name: name.trim(),
      dosage: dosage.trim(),
      scheduleTimes: parsedTimes.length > 0 ? parsedTimes : ['08:00'],
      frequency,
      daysOfWeek: frequency === 'specific_days' ? selectedDays : [],
      intervalDays: frequency === 'interval' ? Math.max(1, intervalDays) : 1,
      startDate: today,
      notes: notes.trim(),
      active: true,
      protected: true,
      color: '#2F6F5E',
      tagIds: [],
    });
    setName('');
    setDosage('');
    setTimesStr('08:00, 20:00');
    setNotes('');
  };

  return (
    <div className="space-y-5">
      {/* Neutral Informational Disclaimer */}
      <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--dl-ink-muted)]">
        <Info className="w-4 h-4 text-[var(--dl-primary)] shrink-0 mt-0.5" />
        <p>
          {isFa
            ? 'این بخش صرفاً برای یادآوری زمان مصرف و ثبت پایبندی شخصی بر اساس برنامه واردشده توسط شما است و جایگزین مشاوره یا تجویز پزشکی نیست.'
            : 'Medication tracking is strictly a personal schedule reminder and adherence log based on your entries; it does not provide medical advice.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Today's Dose Check-ins */}
        <div className="lg:col-span-6 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
            <Pill className="w-4 h-4 text-[var(--dl-success)]" />
            <span>{isFa ? 'دوزهای امروز' : "Today's Scheduled Doses"}</span>
          </h2>
          {todayDoses.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'برای امروز یادآور دارویی ثبت نشده است.' : 'No medication reminders scheduled for today.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {todayDoses.map((dose) => (
                <SwipeableActionRow
                  key={dose.doseKey}
                  testId={`dose-row-${dose.doseKey}`}
                  itemLabel={dose.medication.name}
                  onEdit={() => openDetail({ kind: 'medication', id: dose.medication.id })}
                  onDelete={() => deleteMedication(dose.medication.id)}
                  moreActions={[
                    {
                      id: 'duplicate',
                      label: isFa ? 'کپی دارو' : 'Duplicate Medication',
                      icon: <Copy className="w-3.5 h-3.5" />,
                      onSelect: () => duplicateMedication(dose.medication.id),
                    },
                    {
                      id: 'taken',
                      label: isFa ? 'ثبت مصرف شد' : 'Mark Taken',
                      icon: <Check className="w-3.5 h-3.5" />,
                      onSelect: () => logMedicationDose(dose.medication.id, dose.date, dose.scheduledTime, 'taken'),
                    },
                  ]}
                  surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'medication', id: dose.medication.id })}
                    className="min-w-0 flex-1 text-start hover:text-[var(--dl-primary-text)]"
                  >
                    <div className="text-sm font-bold text-[var(--dl-ink)]">{dose.medication.name}</div>
                    <div className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                      {formatDigits(dose.scheduledTime, digits)}
                      {dose.medication.dosage ? ` · ${dose.medication.dosage}` : ''}
                      <span className="mx-1.5">·</span>
                      <span className="font-medium text-[var(--dl-primary-text)]">
                        {dose.state === 'taken'
                          ? isFa
                            ? 'مصرف شده'
                            : 'Taken'
                          : dose.state === 'not_taken'
                            ? isFa
                              ? 'مصرف نشده'
                              : 'Not taken'
                            : dose.state === 'skipped'
                              ? isFa
                                ? 'رد شده'
                                : 'Skipped'
                              : dose.state === 'missed'
                                ? isFa
                                  ? 'گذشته'
                                  : 'Past due'
                                : isFa
                                  ? 'پیش‌رو'
                                  : 'Upcoming'}
                      </span>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => logMedicationDose(dose.medication.id, dose.date, dose.scheduledTime, 'taken')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium min-h-[36px] ${
                        dose.state === 'taken'
                          ? 'bg-[var(--dl-success)] text-white'
                          : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)]'
                      }`}
                    >
                      {isFa ? 'مصرف شد' : 'Taken'}
                    </button>
                    <button
                      type="button"
                      onClick={() => logMedicationDose(dose.medication.id, dose.date, dose.scheduledTime, 'not_taken')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium min-h-[36px] ${
                        dose.state === 'not_taken'
                          ? 'bg-[var(--dl-danger)] text-white'
                          : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {isFa ? 'مصرف نشد' : 'Not taken'}
                    </button>
                    <button
                      type="button"
                      onClick={() => logMedicationDose(dose.medication.id, dose.date, dose.scheduledTime, 'skipped')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium min-h-[36px] ${
                        dose.state === 'skipped'
                          ? 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink)] font-semibold'
                          : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {isFa ? 'رد شد' : 'Skipped'}
                    </button>
                  </div>
                </SwipeableActionRow>
              ))}
            </div>
          )}
        </div>

        {/* Add Medication Schedule */}
        <form onSubmit={handleAddMedication} className="lg:col-span-6 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--dl-ink)]">
            {isFa ? 'افزودن یادآور دارو / مکمل' : 'Add Medication Schedule'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isFa ? 'نام دارو یا مکمل...' : 'Medication or supplement name...'}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
            />
            <input
              type="text"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder={isFa ? 'مقدار (مثلاً ۱ عدد یا ۵۰۰mg)' : 'Dosage (e.g. 1 tablet / 500mg)'}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'ساعات یادآوری (با ویرگول جدا کنید)' : 'Schedule times (HH:MM, comma separated)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={timesStr}
                onChange={(e) => setTimesStr(e.target.value)}
                placeholder="08:00, 20:00"
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs tabular-nums min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'تناوب' : 'Frequency'}
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as Medication['frequency'])}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[40px]"
              >
                <option value="daily">{isFa ? 'هر روز' : 'Daily'}</option>
                <option value="specific_days">{isFa ? 'روزهای مشخص هفته' : 'Specific weekdays'}</option>
                <option value="interval">{isFa ? 'هر چند روز یک‌بار' : 'Every N days'}</option>
              </select>
            </div>
          </div>

          {frequency === 'specific_days' && (
            <div className="flex flex-wrap gap-1.5">
              {weekdays.map((wd) => {
                const active = selectedDays.includes(wd);
                return (
                  <button
                    key={wd}
                    type="button"
                    onClick={() =>
                      setSelectedDays((prev) => (prev.includes(wd) ? prev.filter((x) => x !== wd) : [...prev, wd]))
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      active ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]' : 'border border-[var(--dl-border)] text-[var(--dl-ink-muted)]'
                    }`}
                  >
                    {getWeekdayShortName(wd, lang)}
                  </button>
                );
              })}
            </div>
          )}

          {frequency === 'interval' && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'فاصله (روز):' : 'Interval (days):'}</label>
              <input
                type="number"
                min={1}
                max={90}
                value={intervalDays}
                onChange={(e) => setIntervalDays(Number(e.target.value) || 2)}
                className="w-20 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
          )}

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isFa ? 'یادداشت شخصی (مثلاً همراه غذا)...' : 'Personal note (optional)...'}
            className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
          />

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-4 py-2.5 text-xs font-semibold hover:bg-[var(--dl-accent-hover)] min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>{isFa ? 'ذخیره یادآور' : 'Save Schedule'}</span>
          </button>

          {activeMeds.length > 0 && (
            <div className="pt-3 border-t border-[var(--dl-border-soft)] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--dl-ink-muted)]">
                {isFa ? 'لیست یادآورهای فعال' : 'Active Reminders'}
              </div>
              {activeMeds.map((m) => (
                <SwipeableActionRow
                  key={m.id}
                  testId={`med-row-${m.id}`}
                  itemLabel={m.name}
                  onEdit={() => openDetail({ kind: 'medication', id: m.id })}
                  onDelete={() => deleteMedication(m.id)}
                  moreActions={[
                    {
                      id: 'duplicate',
                      label: isFa ? 'کپی دارو' : 'Duplicate',
                      icon: <Copy className="w-3.5 h-3.5" />,
                      onSelect: () => duplicateMedication(m.id),
                    },
                  ]}
                  surfaceClassName="flex items-center justify-between border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'medication', id: m.id })}
                    className="min-w-0 flex-1 text-start hover:text-[var(--dl-primary-text)]"
                  >
                    <span className="font-semibold text-[var(--dl-ink)]">{m.name}</span>
                    {m.dosage && <span className="text-[var(--dl-ink-muted)] ms-2">{m.dosage}</span>}
                    <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                      {m.scheduleTimes.map((tm) => formatDigits(tm, digits)).join(' · ')}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMedication(m.id)}
                    aria-label={isFa ? `حذف ${m.name}` : `Delete ${m.name}`}
                    className="p-1.5 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </SwipeableActionRow>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

export const ListsModuleView: React.FC = () => {
  const {
    store,
    openDetail,
    createReusableList,
    updateReusableList,
    deleteReusableList,
    toggleReusableListItem,
    resetReusableListChecks,
    duplicateReusableList,
    promoteListItemToTask,
  } = useDayline();

  const [newListTitle, setNewListTitle] = useState('');
  const [newListKind, setNewListKind] = useState<ReusableList['kind']>('packing');
  const [kindFilter, setKindFilter] = useState<'all' | ReusableList['kind']>('all');
  const [itemTitleByList, setItemTitleByList] = useState<Record<string, string>>({});
  const [itemSectionByList, setItemSectionByList] = useState<Record<string, string>>({});

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const activeLists = store.reusableLists.filter(
    (l) => !l.deletedAt && (kindFilter === 'all' || l.kind === kindFilter)
  );

  const handleQuickPreset = (preset: 'travel' | 'grocery' | 'clean') => {
    if (preset === 'travel') {
      createReusableList({
        title: isFa ? 'چک‌لیست بستن چمدان سفر' : 'Travel Packing List',
        kind: 'packing',
        icon: 'list',
        color: '#142D50',
        tagIds: [],
        items: [
          { id: `li-${Date.now()}-1`, title: isFa ? 'مدارک و کارت شناسایی' : 'ID / Passport & tickets', section: isFa ? 'مدارک' : 'Documents', checked: false, promotedTaskId: null },
          { id: `li-${Date.now()}-2`, title: isFa ? 'شارژر و پاوربانک' : 'Chargers & power bank', section: isFa ? 'لوازم' : 'Tech', checked: false, promotedTaskId: null },
          { id: `li-${Date.now()}-3`, title: isFa ? 'لباس و لوازم بهداشتی' : 'Clothes & toiletries', section: isFa ? 'وسایل شخصی' : 'Essentials', checked: false, promotedTaskId: null },
        ],
      });
    } else if (preset === 'grocery') {
      createReusableList({
        title: isFa ? 'خرید هفتگی سوپرمارکت' : 'Weekly Grocery Basics',
        kind: 'shopping',
        icon: 'list',
        color: '#2F6F5E',
        tagIds: [],
        items: [
          { id: `li-${Date.now()}-1`, title: isFa ? 'میوه و سبزیجات تازه' : 'Fresh fruit & greens', section: isFa ? 'تازه‌ها' : 'Produce', checked: false, promotedTaskId: null },
          { id: `li-${Date.now()}-2`, title: isFa ? 'لبنیات و تخم‌مرغ' : 'Dairy & eggs', section: isFa ? 'پروتئین' : 'Staples', checked: false, promotedTaskId: null },
          { id: `li-${Date.now()}-3`, title: isFa ? 'نان و غلات' : 'Bread & grains', section: isFa ? 'خشکبار' : 'Pantry', checked: false, promotedTaskId: null },
        ],
      });
    } else {
      createReusableList({
        title: isFa ? 'روتین نظافت و مرتب‌سازی' : 'Deep Clean Checklist',
        kind: 'checklist',
        icon: 'list',
        color: '#27466B',
        tagIds: [],
        items: [
          { id: `li-${Date.now()}-1`, title: isFa ? 'مرتب‌کردن میز کار' : 'Clear & wipe desk', section: isFa ? 'اتاق کار' : 'Workspace', checked: false, promotedTaskId: null },
          { id: `li-${Date.now()}-2`, title: isFa ? 'تعویض ملافه‌ها' : 'Fresh linens & laundry', section: isFa ? 'اتاق خواب' : 'Home', checked: false, promotedTaskId: null },
        ],
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'لیست‌های تکرارپذیر و چک‌لیست‌ها' : 'Reusable Lists & Checklists'}</span>
            </h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'برای لیست‌های سفر، خرید یا روتین‌ها؛ با قابلیت ریست تیک‌ها و تبدیل هر مورد به تسک امروز.'
                : 'Packing, shopping, and routine templates you can check off, reset, duplicate, or promote into tasks.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleQuickPreset('travel')}
              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
            >
              + {isFa ? 'لیست سفر' : 'Travel Preset'}
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset('grocery')}
              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
            >
              + {isFa ? 'لیست خرید' : 'Grocery Preset'}
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset('clean')}
              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
            >
              + {isFa ? 'چک‌لیست نظافت' : 'Clean Preset'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', en: 'All', fa: 'همه' },
              { id: 'packing', en: 'Packing', fa: 'سفر' },
              { id: 'shopping', en: 'Shopping', fa: 'خرید' },
              { id: 'checklist', en: 'Checklists', fa: 'چک‌لیست' },
              { id: 'templates', en: 'Templates', fa: 'قالب‌ها' },
              { id: 'custom', en: 'Custom', fa: 'سفارشی' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setKindFilter(f.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                kindFilter === f.id
                  ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                  : 'border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              {isFa ? f.fa : f.en}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newListTitle.trim()) return;
            createReusableList({
              title: newListTitle.trim(),
              kind: newListKind,
              icon: 'list',
              color: '#142D50',
              items: [],
              tagIds: [],
            });
            setNewListTitle('');
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <select
            value={newListKind}
            onChange={(e) => setNewListKind(e.target.value as ReusableList['kind'])}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[42px]"
          >
            <option value="packing">{isFa ? 'سفر و بسته‌بندی' : 'Packing'}</option>
            <option value="shopping">{isFa ? 'خرید' : 'Shopping'}</option>
            <option value="checklist">{isFa ? 'چک‌لیست' : 'Checklist'}</option>
            <option value="templates">{isFa ? 'قالب‌های آماده' : 'Templates'}</option>
            <option value="custom">{isFa ? 'سفارشی' : 'Custom'}</option>
          </select>
          <input
            type="text"
            value={newListTitle}
            onChange={(e) => setNewListTitle(e.target.value)}
            placeholder={isFa ? 'عنوان لیست جدید...' : 'New reusable list title...'}
            className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-4 py-2 text-xs font-semibold hover:bg-[var(--dl-accent-hover)] min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>{isFa ? 'ساخت لیست' : 'Create List'}</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {activeLists.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-8 text-center text-xs text-[var(--dl-ink-muted)]">
            {isFa ? 'هنوز لیستی نساخته‌اید. از قالب‌های آماده بالا استفاده کنید یا لیست جدید بسازید.' : 'No reusable lists yet. Create one above or start from a preset.'}
          </div>
        ) : (
          activeLists.map((list) => {
            const doneCount = list.items.filter((i) => i.checked).length;
            const sections = Array.from(new Set(list.items.map((i) => i.section || (isFa ? 'عمومی' : 'General'))));
            const newItemVal = itemTitleByList[list.id] ?? '';
            const newSecVal = itemSectionByList[list.id] ?? '';

            return (
              <SwipeableActionRow
                key={list.id}
                testId={`list-card-${list.id}`}
                itemLabel={list.title}
                onEdit={() => openDetail({ kind: 'list', id: list.id })}
                onDelete={() => deleteReusableList(list.id)}
                moreActions={[
                  {
                    id: 'duplicate',
                    label: isFa ? 'کپی لیست' : 'Duplicate',
                    icon: <Copy className="w-3.5 h-3.5" />,
                    onSelect: () => duplicateReusableList(list.id),
                  },
                  {
                    id: 'reset_checks',
                    label: isFa ? 'بازنشانی تیک‌ها' : 'Reset Checks',
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    onSelect: () => resetReusableListChecks(list.id),
                  },
                ]}
                surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3 flex flex-col justify-between h-full"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-[var(--dl-border-soft)] pb-2.5">
                    <button
                      type="button"
                      onClick={() => openDetail({ kind: 'list', id: list.id })}
                      className="text-start min-w-0 flex-1 hover:text-[var(--dl-primary-text)]"
                    >
                      <h3 className="text-sm font-bold text-[var(--dl-ink)] truncate">{list.title}</h3>
                      <p className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                        {formatDigits(doneCount, digits)} / {formatDigits(list.items.length, digits)} {isFa ? 'تیک‌خورده' : 'checked'}
                      </p>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => resetReusableListChecks(list.id)}
                        title={isFa ? 'بازنشانی تیک‌ها' : 'Reset all checks'}
                        className="rounded-lg border border-[var(--dl-border)] p-1.5 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateReusableList(list.id)}
                        title={isFa ? 'کپی لیست' : 'Duplicate list'}
                        className="rounded-lg border border-[var(--dl-border)] p-1.5 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteReusableList(list.id)}
                        aria-label={isFa ? `حذف ${list.title}` : `Delete ${list.title}`}
                        className="rounded-lg border border-[var(--dl-border)] p-1.5 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {sections.length === 0 ? (
                    <p className="py-3 text-center text-xs text-[var(--dl-ink-muted)]">
                      {isFa ? 'آیتمی اضافه نشده است.' : 'No items yet.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {sections.map((secName) => {
                        const secItems = list.items.filter((i) => (i.section || (isFa ? 'عمومی' : 'General')) === secName);
                        return (
                          <div key={secName} className="space-y-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--dl-ink-subtle)]">
                              {secName}
                            </div>
                            {secItems.map((it) => (
                              <div
                                key={it.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleReusableListItem(list.id, it.id)}
                                  className="flex items-center gap-2 text-start flex-1 min-w-0"
                                >
                                  <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                      it.checked
                                        ? 'border-[var(--dl-success)] bg-[var(--dl-success)] text-white'
                                        : 'border-[var(--dl-border)] bg-[var(--dl-surface)]'
                                    }`}
                                  >
                                    {it.checked && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className={`truncate ${it.checked ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'}`}>
                                    {it.title}
                                  </span>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => promoteListItemToTask(list.id, it.id, todayIso())}
                                    className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90"
                                  >
                                    + {isFa ? 'تسک' : 'Task'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateReusableList(list.id, {
                                        items: list.items.filter((x) => x.id !== it.id),
                                      })
                                    }
                                    aria-label="Remove item"
                                    className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Add item inside list */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newItemVal.trim()) return;
                    updateReusableList(list.id, {
                      items: [
                        ...list.items,
                        {
                          id: `litem-${crypto.randomUUID().slice(0, 8)}`,
                          title: newItemVal.trim(),
                          section: newSecVal.trim() || (isFa ? 'عمومی' : 'General'),
                          checked: false,
                          promotedTaskId: null,
                        },
                      ],
                    });
                    setItemTitleByList((p) => ({ ...p, [list.id]: '' }));
                  }}
                  className="flex items-center gap-1.5 pt-2 border-t border-[var(--dl-border-soft)]"
                >
                  <input
                    type="text"
                    value={newItemVal}
                    onChange={(e) => setItemTitleByList((p) => ({ ...p, [list.id]: e.target.value }))}
                    placeholder={isFa ? 'مورد جدید...' : 'Add item...'}
                    className="flex-1 min-w-0 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={newSecVal}
                    onChange={(e) => setItemSectionByList((p) => ({ ...p, [list.id]: e.target.value }))}
                    placeholder={isFa ? 'بخش' : 'Section'}
                    className="w-24 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    aria-label="Add list item"
                    className="rounded-lg bg-[var(--dl-accent)] p-1.5 text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
                  >
                    <CheckSquare className="w-4 h-4" />
                  </button>
                </form>
              </SwipeableActionRow>
            );
          })
        )}
      </div>
    </div>
  );
};
