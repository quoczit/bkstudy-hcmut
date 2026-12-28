import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  MapPin,
  Palette,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import type { NamedCalendar, TimetableEntry } from '../types';
import { lookupCatalogCourse } from '../data/hcmutCurriculum';
import {
  DAY_LABELS,
  HCMUT_PERIOD_TIMES,
  computeEntryRecurrence,
  extractStructuredTextFromHtml,
  formatDateVn,
  formatDateYmd,
  formatSemesterLabel,
  generateIcsFromTimetable,
  getDateForIsoWeek,
  getSemesterStartDateLabel,
  getSemesterStartIsoWeek,
  parseMyBkTimetable,
} from '../utils/mybkTimetable';
import {
  connectGoogleCalendarOAuth,
  disconnectGoogleCalendarOAuth,
  getSavedGoogleClientId,
  saveGoogleClientId,
  syncTimetableToGoogleCalendar,
  type SyncCalendarResult,
} from '../utils/googleCalendarSync';

interface ScheduleViewProps {
  calendars: NamedCalendar[];
  defaultOwnerName: string;
  onSaveCalendars: (calendars: NamedCalendar[]) => void;
}

interface EventColor {
  bg: string;
  accent: string;
}

const EVENT_PALETTE: EventColor[] = [
  { bg: '#0B4EA2', accent: '#083978' }, // HCMUT Blue
  { bg: '#2EA871', accent: '#1F8054' }, // Sage / Emerald
  { bg: '#8E24AA', accent: '#6A1B9A' }, // Grape
  { bg: '#D50000', accent: '#A60000' }, // Tomato
  { bg: '#F4511E', accent: '#C63B10' }, // Tangerine
  { bg: '#039BE5', accent: '#0277BD' }, // Peacock
  { bg: '#E67C73', accent: '#C95E55' }, // Flamingo
  { bg: '#7986CB', accent: '#5563AE' }, // Lavender
  { bg: '#0B8043', accent: '#075E31' }, // Basil
  { bg: '#616161', accent: '#424242' }, // Graphite
];

const CALENDAR_COLOR_CHOICES = [
  '#0B4EA2',
  '#2EA871',
  '#8E24AA',
  '#F4511E',
  '#D50000',
  '#039BE5',
  '#E67C73',
  '#3F51B5',
];

function colorPairFromHex(hex: string): EventColor {
  const found = EVENT_PALETTE.find((p) => p.bg.toLowerCase() === hex.toLowerCase());
  if (found) return found;
  return { bg: hex, accent: hex };
}

interface EntryEditorState {
  mode: 'create' | 'edit';
  calendarId: string;
  originalCalendarId?: string;
  entryId?: string;
  semesterCode: string;
  courseCode: string;
  courseName: string;
  credits: number;
  group: string;
  dayOfWeek: number; // 2..8
  startPeriod: string; // '' or '1'..'16'
  endPeriod: string; // '' or '1'..'16'
  startTime: string;
  endTime: string;
  room: string;
  campus: string;
  weeks: number[];
  color: string;
  applyColorToCourse: boolean;
  note: string;
}

const PERIOD_NUMBERS = Array.from({ length: 16 }, (_, i) => i + 1);

function inferPeriodsFromTime(startTime: string, endTime: string): {
  startPeriod: string;
  endPeriod: string;
} {
  let sp = '';
  let ep = '';
  for (const p of PERIOD_NUMBERS) {
    if (HCMUT_PERIOD_TIMES[p].start === startTime) sp = String(p);
    if (HCMUT_PERIOD_TIMES[p].end === endTime) ep = String(p);
  }
  return { startPeriod: sp, endPeriod: ep };
}

function formatWeeksString(weeks: number[]): string {
  return [...weeks].sort((a, b) => a - b).join('|');
}

interface CalendarOccurrence {
  key: string;
  calendarId: string;
  calendarName: string;
  calendarColor: string;
  dateYmd: string;
  weekNumber: number;
  entry: TimetableEntry;
  color: EventColor;
  startMinutes: number;
  endMinutes: number;
}

interface PositionedOccurrence extends CalendarOccurrence {
  colIndex: number;
  colCount: number;
}

function layoutDayOccurrences(occs: CalendarOccurrence[]): PositionedOccurrence[] {
  const sorted = [...occs].sort(
    (a, b) => a.startMinutes - b.startMinutes || b.endMinutes - a.endMinutes
  );
  const clusters: CalendarOccurrence[][] = [];
  for (const occ of sorted) {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster && lastCluster.some((x) => occ.startMinutes < x.endMinutes)) {
      lastCluster.push(occ);
    } else {
      clusters.push([occ]);
    }
  }

  const result: PositionedOccurrence[] = [];
  for (const cluster of clusters) {
    const colEnds: number[] = [];
    const placed: { occ: CalendarOccurrence; col: number }[] = [];
    for (const occ of cluster) {
      let col = colEnds.findIndex((end) => end <= occ.startMinutes);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(occ.endMinutes);
      } else {
        colEnds[col] = occ.endMinutes;
      }
      placed.push({ occ, col });
    }
    const totalCols = Math.max(1, colEnds.length);
    for (const p of placed) {
      result.push({ ...p.occ, colIndex: p.col, colCount: totalCols });
    }
  }
  return result;
}

const START_HOUR = 6;
const END_HOUR = 21;
const HOUR_HEIGHT = 54;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
const WEEKDAY_HEADERS = ['CN', 'THỨ 2', 'THỨ 3', 'THỨ 4', 'THỨ 5', 'THỨ 6', 'THỨ 7'];

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatHourGutter(hour24: number): string {
  if (hour24 === 0) return '12 AM';
  if (hour24 < 12) return `${hour24} AM`;
  if (hour24 === 12) return '12 PM';
  return `${hour24 - 12} PM`;
}

function formatCompactTimeRange(start: string, end: string): string {
  const fmt = (hhmm: string, includeSuffix: boolean) => {
    const [h, m] = hhmm.split(':').map(Number);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const minStr = m === 0 ? '' : `:${String(m).padStart(2, '0')}`;
    return `${h12}${minStr}${includeSuffix ? suffix : ''}`;
  };
  const sH = Number(start.split(':')[0]);
  const eH = Number(end.split(':')[0]);
  const sameHalf = (sH < 12 && eH < 12) || (sH >= 12 && eH >= 12);
  return `${fmt(start, !sameHalf)} – ${fmt(end, true)}`;
}

function getSundayStart(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d;
}

function getTodayUtcDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function addUtcDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function getIsoWeekNumber(utcDate: Date): number {
  const d = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  calendars,
  defaultOwnerName,
  onSaveCalendars,
}) => {
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [selectedOccurrence, setSelectedOccurrence] = useState<CalendarOccurrence | null>(null);

  // Add / Edit Calendar Modal
  const [calendarModalMode, setCalendarModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingCalendarId, setEditingCalendarId] = useState<string | null>(null);
  const [modalCalName, setModalCalName] = useState('');
  const [modalCalColor, setModalCalColor] = useState(CALENDAR_COLOR_CHOICES[0]);
  const [semesterOverride, setSemesterOverride] = useState<string>('auto');
  const [rawPaste, setRawPaste] = useState('');

  // Manual Entry Add / Edit Modal
  const [entryModal, setEntryModal] = useState<EntryEditorState | null>(null);
  const [entryFormError, setEntryFormError] = useState<string | null>(null);
  const [quickColorApplyAll, setQuickColorApplyAll] = useState(true);

  // Inline Onboarding (when 0 calendars exist)
  const [initialCalName, setInitialCalName] = useState(() => `Lịch của ${defaultOwnerName}`);

  // Google Calendar Export / OAuth Modal
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [syncCalendarId, setSyncCalendarId] = useState<string>('');
  const [clientId, setClientId] = useState(() => getSavedGoogleClientId());
  const [accessToken, setAccessToken] = useState('');
  const [connectedEmail, setConnectedEmail] = useState('');
  const [useDedicatedCalendar, setUseDedicatedCalendar] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState('');
  const [syncResult, setSyncResult] = useState<SyncCalendarResult | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [icsNotice, setIcsNotice] = useState<string | null>(null);

  const todayUtc = useMemo(() => getTodayUtcDate(), []);
  const todayYmd = useMemo(() => formatDateYmd(todayUtc), [todayUtc]);

  const visibleCalendars = useMemo(() => calendars.filter((c) => c.visible), [calendars]);
  const isMultiCompareMode = visibleCalendars.length > 1;

  // Primary semester code for quick week jumping
  const primarySemesterCode = useMemo(() => {
    for (const cal of visibleCalendars) {
      if (cal.entries[0]?.semesterCode) return cal.entries[0].semesterCode;
    }
    return calendars[0]?.entries[0]?.semesterCode || '20262';
  }, [visibleCalendars, calendars]);

  // Expand all visible calendars into exact YYYY-MM-DD occurrences
  // ALWAYS assign every courseCode its own vibrant color (never collapse all courses into 1 monochrome color!)
  const { occurrencesByDate, sortedActiveWeekSundays, weekMetaBySunday, unscheduledItems } =
    useMemo(() => {
      const map = new Map<string, CalendarOccurrence[]>();
      const weekSundayMap = new Map<string, Date>();
      const metaMap = new Map<string, { semesterCode: string; isoWeek: number; monDate: Date }>();
      const unscheduled: {
        calendarId: string;
        calendarName: string;
        calendarColor: string;
        entry: TimetableEntry;
      }[] = [];

      const courseColors = new Map<string, EventColor>();
      let colorIdx = 0;

      for (const cal of visibleCalendars) {
        for (const entry of cal.entries) {
          if (entry.dayOfWeek === null || !entry.startTime || !entry.endTime) {
            unscheduled.push({
              calendarId: cal.id,
              calendarName: cal.name,
              calendarColor: cal.color,
              entry,
            });
            continue;
          }

          if (!courseColors.has(entry.courseCode)) {
            courseColors.set(entry.courseCode, EVENT_PALETTE[colorIdx % EVENT_PALETTE.length]);
            colorIdx++;
          }
          const color = entry.color
            ? colorPairFromHex(entry.color)
            : courseColors.get(entry.courseCode)!;

          const startMinutes = parseMinutes(entry.startTime);
          const endMinutes = parseMinutes(entry.endTime);

          for (const w of entry.weeks) {
            const date = getDateForIsoWeek(entry.semesterCode, w, entry.dayOfWeek);
            const dateYmd = formatDateYmd(date);
            const sun = getSundayStart(date);
            const sunYmd = formatDateYmd(sun);
            weekSundayMap.set(sunYmd, sun);
            if (!metaMap.has(sunYmd)) {
              metaMap.set(sunYmd, {
                semesterCode: entry.semesterCode,
                isoWeek: w,
                monDate: addUtcDays(sun, 1),
              });
            }

            const list = map.get(dateYmd) || [];
            list.push({
              key: `${cal.id}-${entry.id}-${dateYmd}`,
              calendarId: cal.id,
              calendarName: cal.name,
              calendarColor: cal.color,
              dateYmd,
              weekNumber: w,
              entry,
              color,
              startMinutes,
              endMinutes,
            });
            map.set(dateYmd, list);
          }
        }
      }

      for (const list of map.values()) {
        list.sort((a, b) => a.startMinutes - b.startMinutes);
      }

      const sortedSundays = Array.from(weekSundayMap.values()).sort(
        (a, b) => a.getTime() - b.getTime()
      );

      return {
        occurrencesByDate: map,
        sortedActiveWeekSundays: sortedSundays,
        weekMetaBySunday: metaMap,
        unscheduledItems: unscheduled,
      };
    }, [visibleCalendars]);

  const defaultWeekSunday = useMemo(() => {
    const todaySun = getSundayStart(todayUtc);
    if (sortedActiveWeekSundays.length === 0) return todaySun;

    const todaySunYmd = formatDateYmd(todaySun);
    const exactMatch = sortedActiveWeekSundays.find((d) => formatDateYmd(d) === todaySunYmd);
    if (exactMatch) return exactMatch;

    let best = sortedActiveWeekSundays[0];
    let bestDiff = Math.abs(best.getTime() - todaySun.getTime());
    for (const d of sortedActiveWeekSundays) {
      const diff = Math.abs(d.getTime() - todaySun.getTime());
      if (diff < bestDiff) {
        best = d;
        bestDiff = diff;
      }
    }
    return best;
  }, [todayUtc, sortedActiveWeekSundays]);

  const [anchorDate, setAnchorDate] = useState<Date>(() => defaultWeekSunday);

  // Sync / Export helpers — make sure we don't override user's manual jump after creating a new calendar
  const prevCalCountRef = React.useRef(calendars.length);
  useEffect(() => {
    if (prevCalCountRef.current === 0 && calendars.length > 0 && sortedActiveWeekSundays.length > 0) {
      setAnchorDate(defaultWeekSunday);
    }
    prevCalCountRef.current = calendars.length;
  }, [calendars.length, defaultWeekSunday, sortedActiveWeekSundays.length]);

  const weekStart = useMemo(() => getSundayStart(anchorDate), [anchorDate]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addUtcDays(weekStart, i)),
    [weekStart]
  );

  const monthGridDays = useMemo(() => {
    const y = anchorDate.getUTCFullYear();
    const m = anchorDate.getUTCMonth();
    const firstOfMonth = new Date(Date.UTC(y, m, 1));
    const gridStart = getSundayStart(firstOfMonth);
    return Array.from({ length: 42 }, (_, i) => addUtcDays(gridStart, i));
  }, [anchorDate]);

  const headerMonthLabel = useMemo(() => {
    if (viewMode === 'month') {
      return `Tháng ${anchorDate.getUTCMonth() + 1}, ${anchorDate.getUTCFullYear()}`;
    }
    const startM = weekDays[0].getUTCMonth() + 1;
    const endM = weekDays[6].getUTCMonth() + 1;
    const startY = weekDays[0].getUTCFullYear();
    const endY = weekDays[6].getUTCFullYear();
    if (startM === endM) return `Tháng ${startM}, ${startY}`;
    if (startY === endY) return `Tháng ${startM} – ${endM}, ${startY}`;
    return `Tháng ${startM}/${startY} – ${endM}/${endY}`;
  }, [viewMode, anchorDate, weekDays]);

  const currentIsoWeek = useMemo(() => getIsoWeekNumber(weekDays[1]), [weekDays]);
  const currentWeekSunYmd = useMemo(() => formatDateYmd(weekStart), [weekStart]);

  const currentWeekBadge = useMemo(() => {
    const meta = weekMetaBySunday.get(currentWeekSunYmd);
    if (!meta) return `Tuần ${currentIsoWeek}`;
    const startIso = getSemesterStartIsoWeek(meta.semesterCode);
    const semWeekNum = meta.isoWeek - startIso + 1;
    const term = meta.semesterCode[4] || '1';
    if (semWeekNum >= 1 && semWeekNum <= 25) {
      return `Tuần ${semWeekNum} HK${term} · ISO T${meta.isoWeek}`;
    }
    return `Tuần ${meta.isoWeek}`;
  }, [weekMetaBySunday, currentWeekSunYmd, currentIsoWeek]);

  const weekHasEvents = useMemo(
    () => weekDays.some((d) => (occurrencesByDate.get(formatDateYmd(d))?.length ?? 0) > 0),
    [weekDays, occurrencesByDate]
  );

  const livePreview = useMemo(() => {
    if (!rawPaste.trim()) return null;
    return parseMyBkTimetable(
      rawPaste,
      semesterOverride === 'auto' ? undefined : semesterOverride
    );
  }, [rawPaste, semesterOverride]);

  // Smart HTML-aware paste: if text/plain misses table structure, automatically extract clean table rows from text/html
  const handleSmartPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const plain = e.clipboardData?.getData('text/plain') || '';
    const html = e.clipboardData?.getData('text/html') || '';
    if (!html) return;

    const plainParsed = plain.trim() ? parseMyBkTimetable(plain) : null;
    if (plainParsed && plainParsed.entries.length > 0) return;

    const fromHtml = extractStructuredTextFromHtml(html);
    if (fromHtml) {
      const htmlParsed = parseMyBkTimetable(fromHtml);
      if (htmlParsed.entries.length > 0) {
        e.preventDefault();
        setRawPaste(fromHtml);
      }
    }
  };

  const jumpToEntriesFirstWeek = (list: TimetableEntry[]) => {
    let earliest: Date | null = null;
    for (const e of list) {
      if (e.dayOfWeek === null || !e.startTime || e.weeks.length === 0) continue;
      for (const w of e.weeks) {
        const d = getDateForIsoWeek(e.semesterCode, w, e.dayOfWeek);
        if (!earliest || d.getTime() < earliest.getTime()) earliest = d;
      }
    }
    if (earliest) {
      setAnchorDate(getSundayStart(earliest));
    }
  };

  // Calendar CRUD
  const handleCreateInitialCalendar = () => {
    if (!livePreview || livePreview.entries.length === 0) return;
    const newCal: NamedCalendar = {
      id: `cal-${Date.now()}`,
      name: initialCalName.trim() || `Lịch của ${defaultOwnerName}`,
      color: CALENDAR_COLOR_CHOICES[0],
      visible: true,
      entries: livePreview.entries,
      createdAt: Date.now(),
    };
    onSaveCalendars([newCal]);
    jumpToEntriesFirstWeek(livePreview.entries);
    setRawPaste('');
  };

  const handleCreateEmptyCalendar = () => {
    const newCal: NamedCalendar = {
      id: `cal-${Date.now()}`,
      name: initialCalName.trim() || `Lịch của ${defaultOwnerName}`,
      color: CALENDAR_COLOR_CHOICES[0],
      visible: true,
      entries: [],
      createdAt: Date.now(),
    };
    onSaveCalendars([newCal]);
    setRawPaste('');
  };

  const openCreateModal = () => {
    setCalendarModalMode('create');
    setEditingCalendarId(null);
    setModalCalName(`Lịch ${calendars.length + 1}`);
    setModalCalColor(
      CALENDAR_COLOR_CHOICES[calendars.length % CALENDAR_COLOR_CHOICES.length]
    );
    setSemesterOverride('auto');
    setRawPaste('');
  };

  const openEditModal = (cal: NamedCalendar) => {
    setCalendarModalMode('edit');
    setEditingCalendarId(cal.id);
    setModalCalName(cal.name);
    setModalCalColor(cal.color);
    setSemesterOverride('auto');
    setRawPaste('');
  };

  const handleSubmitCalendarModal = () => {
    const cleanName = modalCalName.trim();
    if (!cleanName) return;

    if (calendarModalMode === 'create') {
      if (!livePreview || livePreview.entries.length === 0) return;
      const newCal: NamedCalendar = {
        id: `cal-${Date.now()}`,
        name: cleanName,
        color: modalCalColor,
        visible: true,
        entries: livePreview.entries,
        createdAt: Date.now(),
      };
      onSaveCalendars([...calendars, newCal]);
      jumpToEntriesFirstWeek(livePreview.entries);
    } else if (calendarModalMode === 'edit' && editingCalendarId) {
      const updatedEntries =
        livePreview && livePreview.entries.length > 0 ? livePreview.entries : null;
      onSaveCalendars(
        calendars.map((c) => {
          if (c.id !== editingCalendarId) return c;
          return {
            ...c,
            name: cleanName,
            color: modalCalColor,
            entries: updatedEntries ?? c.entries,
          };
        })
      );
      if (updatedEntries) jumpToEntriesFirstWeek(updatedEntries);
    }

    setCalendarModalMode(null);
    setEditingCalendarId(null);
    setRawPaste('');
  };

  const handleToggleCalendarVisible = (calId: string) => {
    onSaveCalendars(
      calendars.map((c) => (c.id === calId ? { ...c, visible: !c.visible } : c))
    );
  };

  const handleDeleteCalendar = (cal: NamedCalendar) => {
    if (!window.confirm(`Xóa hoàn toàn lịch "${cal.name}"?`)) return;
    onSaveCalendars(calendars.filter((c) => c.id !== cal.id));
    if (editingCalendarId === cal.id) setCalendarModalMode(null);
  };

  const handleDeleteEntryFromCalendar = (calId: string, entryId: string) => {
    onSaveCalendars(
      calendars.map((c) =>
        c.id === calId ? { ...c, entries: c.entries.filter((e) => e.id !== entryId) } : c
      )
    );
    setSelectedOccurrence(null);
  };

  const handleDeleteCourseFromCalendar = (calId: string, courseCode: string) => {
    onSaveCalendars(
      calendars.map((c) =>
        c.id === calId
          ? { ...c, entries: c.entries.filter((e) => e.courseCode !== courseCode) }
          : c
      )
    );
    setSelectedOccurrence(null);
  };

  const handleQuickChangeColor = (
    calId: string,
    entry: TimetableEntry,
    newHex: string,
    applyToCourse: boolean
  ) => {
    onSaveCalendars(
      calendars.map((c) => {
        if (c.id !== calId) return c;
        return {
          ...c,
          entries: c.entries.map((e) => {
            if (applyToCourse && entry.courseCode && e.courseCode === entry.courseCode) {
              return { ...e, color: newHex };
            }
            if (e.id === entry.id) {
              return { ...e, color: newHex };
            }
            return e;
          }),
        };
      })
    );
    setSelectedOccurrence((prev) =>
      prev
        ? {
            ...prev,
            color: colorPairFromHex(newHex),
            entry: { ...prev.entry, color: newHex },
          }
        : null
    );
  };

  const openCreateEntryModal = (opts?: {
    dayOfWeek?: number;
    startHour?: number;
    isoWeek?: number;
  }) => {
    const targetCal = visibleCalendars[0] || calendars[0];
    if (!targetCal) return;

    const semCode = primarySemesterCode || '20262';
    const startH = Math.max(START_HOUR, Math.min(END_HOUR, opts?.startHour ?? 7));
    const endH = Math.min(21, startH + 1);
    const startTime = `${String(startH).padStart(2, '0')}:00`;
    const endTime = `${String(endH).padStart(2, '0')}:50`;
    const inferred = inferPeriodsFromTime(startTime, endTime);

    const activeWeek = opts?.isoWeek ?? currentIsoWeek;
    const defaultWeeks = [activeWeek];

    setEntryFormError(null);
    setEntryModal({
      mode: 'create',
      calendarId: targetCal.id,
      semesterCode: semCode,
      courseCode: '',
      courseName: '',
      credits: 0,
      group: '',
      dayOfWeek: opts?.dayOfWeek ?? 2,
      startPeriod: inferred.startPeriod,
      endPeriod: inferred.endPeriod,
      startTime,
      endTime,
      room: '',
      campus: '',
      weeks: defaultWeeks,
      color: EVENT_PALETTE[targetCal.entries.length % EVENT_PALETTE.length].bg,
      applyColorToCourse: false,
      note: '',
    });
  };

  const openEditEntryModal = (
    calId: string,
    entry: TimetableEntry,
    fallbackColorHex?: string
  ) => {
    const startTime = entry.startTime || '07:00';
    const endTime = entry.endTime || '08:50';
    const inferred = inferPeriodsFromTime(startTime, endTime);
    const semCode = entry.semesterCode || primarySemesterCode || '20262';
    const defaultWeeks =
      entry.weeks && entry.weeks.length > 0 ? [...entry.weeks] : [currentIsoWeek];

    setSelectedOccurrence(null);
    setEntryFormError(null);
    setEntryModal({
      mode: 'edit',
      calendarId: calId,
      originalCalendarId: calId,
      entryId: entry.id,
      semesterCode: semCode,
      courseCode: entry.courseCode,
      courseName: entry.courseName,
      credits: entry.credits ?? 0,
      group: entry.group || '',
      dayOfWeek: entry.dayOfWeek ?? 2,
      startPeriod: inferred.startPeriod,
      endPeriod: inferred.endPeriod,
      startTime,
      endTime,
      room: entry.room || '',
      campus: entry.campus || '',
      weeks: defaultWeeks,
      color: entry.color || fallbackColorHex || EVENT_PALETTE[0].bg,
      applyColorToCourse: false,
      note: entry.note || '',
    });
  };

  const handleEntryPeriodChange = (which: 'start' | 'end', val: string) => {
    setEntryModal((prev) => {
      if (!prev) return null;
      const nextStartP = which === 'start' ? val : prev.startPeriod;
      let nextEndP = which === 'end' ? val : prev.endPeriod;
      if (nextStartP && (!nextEndP || Number(nextEndP) < Number(nextStartP))) {
        nextEndP = nextStartP;
      }
      const spNum = Number(nextStartP);
      const epNum = Number(nextEndP);
      const nextStartTime =
        spNum >= 1 && spNum <= 16 ? HCMUT_PERIOD_TIMES[spNum].start : prev.startTime;
      const nextEndTime =
        epNum >= 1 && epNum <= 16 ? HCMUT_PERIOD_TIMES[epNum].end : prev.endTime;

      return {
        ...prev,
        startPeriod: nextStartP,
        endPeriod: nextEndP,
        startTime: nextStartTime,
        endTime: nextEndTime,
      };
    });
  };

  const handleEntryCourseCodeChange = (raw: string) => {
    const clean = raw.toUpperCase().replace(/\s+/g, '').slice(0, 12);
    const cat = lookupCatalogCourse(clean);
    setEntryModal((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        courseCode: clean,
        courseName: cat && (!prev.courseName.trim() || prev.mode === 'create') ? cat.name : prev.courseName,
        credits: cat ? cat.credits : prev.credits,
      };
    });
  };

  const handleToggleEntryWeek = (isoWeek: number) => {
    setEntryModal((prev) => {
      if (!prev) return null;
      const exists = prev.weeks.includes(isoWeek);
      const nextWeeks = exists
        ? prev.weeks.filter((w) => w !== isoWeek)
        : [...prev.weeks, isoWeek].sort((a, b) => a - b);
      return { ...prev, weeks: nextWeeks };
    });
  };

  const handleSubmitEntryModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryModal) return;

    const cleanName = entryModal.courseName.trim();
    if (!cleanName) {
      setEntryFormError('Vui lòng nhập tên môn học hoặc tên sự kiện.');
      return;
    }
    if (!entryModal.startTime || !entryModal.endTime) {
      setEntryFormError('Vui lòng chọn giờ bắt đầu và giờ kết thúc.');
      return;
    }
    if (parseMinutes(entryModal.endTime) <= parseMinutes(entryModal.startTime)) {
      setEntryFormError('Giờ kết thúc phải lớn hơn giờ bắt đầu.');
      return;
    }
    if (entryModal.weeks.length === 0) {
      setEntryFormError('Vui lòng chọn ít nhất 1 tuần học.');
      return;
    }

    const cleanCode = entryModal.courseCode.trim().toUpperCase() || 'CUSTOM';
    const periodsStr =
      entryModal.startPeriod && entryModal.endPeriod
        ? entryModal.startPeriod === entryModal.endPeriod
          ? entryModal.startPeriod
          : `${entryModal.startPeriod} - ${entryModal.endPeriod}`
        : '';

    const sortedWeeks = [...entryModal.weeks].sort((a, b) => a - b);
    const builtEntry: TimetableEntry = {
      id:
        entryModal.mode === 'edit' && entryModal.entryId
          ? entryModal.entryId
          : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      semesterCode: entryModal.semesterCode || '20262',
      courseCode: cleanCode,
      courseName: cleanName,
      credits: Number.isFinite(entryModal.credits) ? entryModal.credits : 0,
      group: entryModal.group.trim(),
      dayOfWeek: entryModal.dayOfWeek,
      periods: periodsStr,
      startTime: entryModal.startTime,
      endTime: entryModal.endTime,
      room: entryModal.room.trim(),
      campus: entryModal.campus.trim(),
      weeks: sortedWeeks,
      rawWeeks: formatWeeksString(sortedWeeks),
      color: entryModal.color,
      note: entryModal.note.trim() || undefined,
    };

    const nextCalendars = calendars.map((cal) => {
      // Remove from original calendar if user moved the entry to a different calendar
      if (
        entryModal.mode === 'edit' &&
        entryModal.originalCalendarId &&
        entryModal.originalCalendarId !== entryModal.calendarId &&
        cal.id === entryModal.originalCalendarId
      ) {
        return {
          ...cal,
          entries: cal.entries.filter((item) => item.id !== entryModal.entryId),
        };
      }

      if (cal.id !== entryModal.calendarId) return cal;

      if (entryModal.mode === 'create') {
        return {
          ...cal,
          visible: true,
          entries: [...cal.entries, builtEntry],
        };
      }

      // Edit mode in same calendar (or moved into this calendar)
      const existsInCal = cal.entries.some((item) => item.id === builtEntry.id);
      const updatedList = existsInCal
        ? cal.entries.map((item) => {
            if (item.id === builtEntry.id) return builtEntry;
            if (
              entryModal.applyColorToCourse &&
              cleanCode !== 'CUSTOM' &&
              item.courseCode === cleanCode
            ) {
              return { ...item, color: entryModal.color };
            }
            return item;
          })
        : [...cal.entries, builtEntry];

      return {
        ...cal,
        visible: true,
        entries: updatedList,
      };
    });

    onSaveCalendars(nextCalendars);

    // Jump to first selected week if the current week isn't among selected weeks
    if (!sortedWeeks.includes(currentIsoWeek)) {
      const firstDate = getDateForIsoWeek(
        builtEntry.semesterCode,
        sortedWeeks[0],
        builtEntry.dayOfWeek ?? 2
      );
      setAnchorDate(getSundayStart(firstDate));
    }

    setEntryModal(null);
    setEntryFormError(null);
  };

  // Navigation
  const handlePrev = () => {
    if (viewMode === 'week') setAnchorDate((d) => addUtcDays(d, -7));
    else setAnchorDate((d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)));
  };

  const handleNext = () => {
    if (viewMode === 'week') setAnchorDate((d) => addUtcDays(d, 7));
    else setAnchorDate((d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)));
  };

  const handleToday = () => setAnchorDate(getSundayStart(todayUtc));

  const handleJumpToSundayYmd = (sunYmd: string) => {
    const found = sortedActiveWeekSundays.find((d) => formatDateYmd(d) === sunYmd);
    if (found) {
      setAnchorDate(found);
      setViewMode('week');
    }
  };

  // Sync / Export helpers
  const activeSyncCalendar = useMemo(
    () => calendars.find((c) => c.id === syncCalendarId) || calendars[0] || null,
    [calendars, syncCalendarId]
  );

  const openSyncModal = () => {
    setSyncCalendarId(visibleCalendars[0]?.id || calendars[0]?.id || '');
    setSyncError(null);
    setSyncResult(null);
    setIcsNotice(null);
    setShowSyncModal(true);
  };

  const handleDownloadIcs = () => {
    if (!activeSyncCalendar) return;
    const sched = activeSyncCalendar.entries.filter((e) => computeEntryRecurrence(e) !== null);
    if (sched.length === 0) return;
    const sem = activeSyncCalendar.entries[0]?.semesterCode || '20262';
    const ics = generateIcsFromTimetable(activeSyncCalendar.entries);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = activeSyncCalendar.name.replace(/[^\p{L}\p{N}_-]+/gu, '_');
    a.href = url;
    a.download = `TKB_${safeName}_${sem}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIcsNotice(`Đã tải TKB_${safeName}_${sem}.ics (${sched.length} khung giờ học).`);
  };

  const handleConnectGoogle = async () => {
    setSyncError(null);
    setSyncResult(null);
    const trimmed = clientId.trim();
    if (!trimmed) {
      setSyncError('Hãy nhập Google OAuth Client ID của bạn trước khi bấm Kết nối.');
      return;
    }
    saveGoogleClientId(trimmed);
    setConnecting(true);
    try {
      const { accessToken: token, email } = await connectGoogleCalendarOAuth(trimmed);
      setAccessToken(token);
      setConnectedEmail(email);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Không thể kết nối Google Calendar.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectGoogle = () => {
    if (accessToken) disconnectGoogleCalendarOAuth(accessToken);
    setAccessToken('');
    setConnectedEmail('');
    setSyncResult(null);
  };

  const handleSyncToGoogle = async () => {
    if (!accessToken || !activeSyncCalendar) return;
    setSyncError(null);
    setSyncResult(null);
    setSyncing(true);
    try {
      const result = await syncTimetableToGoogleCalendar({
        accessToken,
        entries: activeSyncCalendar.entries,
        useDedicatedCalendar,
        onProgress: (cur, total, label) => setSyncProgress(`${cur}/${total} · ${label}`),
      });
      setSyncResult(result);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Đồng bộ thất bại.');
    } finally {
      setSyncing(false);
      setSyncProgress('');
    }
  };

  const nowLocal = new Date();
  const nowMinutes = nowLocal.getHours() * 60 + nowLocal.getMinutes();
  const showNowLine = nowMinutes >= START_HOUR * 60 && nowMinutes <= (END_HOUR + 1) * 60;
  const nowTopPx = ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5173';

  // Empty state: create first named calendar
  if (calendars.length === 0) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="pb-5 border-b border-neutral-200/80 dark:border-neutral-800">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white">
            Thời khóa biểu
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Dán bảng Thời khóa biểu MyBK hoặc trang Đăng ký môn học (ĐKMH) — lưu cố định kiểu Google Calendar và có thể thêm nhiều lịch của bạn bè để so sánh lịch rảnh.
          </p>
        </header>

        <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Tên lịch
            </label>
            <input
              type="text"
              value={initialCalName}
              onChange={(e) => setInitialCalName(e.target.value)}
              className="w-full sm:w-80 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
            />
          </div>

          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Dán dữ liệu từ MyBK hoặc trang ĐKMH
            </h2>
            <p className="text-xs text-neutral-500 leading-relaxed">
              Vào <strong>Thời khóa biểu học kỳ</strong> hoặc <strong>Đăng ký môn học (mybk.hcmut.edu.vn/dkmh)</strong>, bấm{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-[11px]">
                Ctrl+A
              </kbd>{' '}
              →{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-[11px]">
                Ctrl+C
              </kbd>{' '}
              rồi dán vào ô dưới đây.
            </p>
          </div>

          <textarea
            value={rawPaste}
            onChange={(e) => setRawPaste(e.target.value)}
            onPaste={handleSmartPaste}
            rows={8}
            className="w-full px-3.5 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#0B4EA2]"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs">
              {rawPaste.trim() ? (
                livePreview && livePreview.entries.length > 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    [{livePreview.sourceFormat === 'dkmh' ? 'ĐKMH' : 'TKB MyBK'}] Nhận diện{' '}
                    {new Set(livePreview.entries.map((e) => e.courseCode)).size} môn (
                    {livePreview.entries.filter((e) => e.dayOfWeek !== null).length} khung giờ) ·{' '}
                    {formatSemesterLabel(livePreview.detectedSemester)} (bắt đầu{' '}
                    {getSemesterStartDateLabel(livePreview.detectedSemester)})
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 inline-flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      {livePreview?.diagnostic ||
                        'Chưa nhận diện được dòng môn học nào. Hãy bấm Ctrl+A rồi Ctrl+C toàn trang MyBK hoặc ĐKMH.'}
                    </span>
                  </span>
                )
              ) : (
                <span className="text-neutral-400">
                  Hỗ trợ cả TKB chính thức lẫn trang ĐKMH (tự chuẩn hóa lịch học vụ HCMUT 2026–2027).
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCreateEmptyCalendar}
                className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-[#0B4EA2] text-neutral-700 dark:text-neutral-200 text-xs font-medium transition-colors cursor-pointer"
              >
                Tạo lịch trống (tự xếp)
              </button>
              <button
                type="button"
                disabled={!livePreview || livePreview.entries.length === 0}
                onClick={handleCreateInitialCalendar}
                className="px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Tạo lịch trên web
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Google Calendar-style Top Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleToday}
            className="px-3.5 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-100 transition-colors cursor-pointer"
          >
            Hôm nay
          </button>

          <div className="flex items-center">
            <button
              type="button"
              onClick={handlePrev}
              className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 transition-colors cursor-pointer"
              title={viewMode === 'week' ? 'Tuần trước' : 'Tháng trước'}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 transition-colors cursor-pointer"
              title={viewMode === 'week' ? 'Tuần sau' : 'Tháng sau'}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            {headerMonthLabel}
          </h1>

          {viewMode === 'week' && (
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
              {currentWeekBadge}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sortedActiveWeekSundays.length > 0 && (
            <select
              value={
                weekMetaBySunday.has(currentWeekSunYmd) && viewMode === 'week'
                  ? currentWeekSunYmd
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) handleJumpToSundayYmd(e.target.value);
              }}
              className="px-2.5 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer"
              title="Chuyển nhanh đến tuần học"
            >
              <option value="" disabled>
                Đi tới tuần...
              </option>
              {sortedActiveWeekSundays.map((sun) => {
                const sunYmd = formatDateYmd(sun);
                const meta = weekMetaBySunday.get(sunYmd);
                if (!meta) return null;
                const startIso = getSemesterStartIsoWeek(meta.semesterCode);
                const semWeekNum = meta.isoWeek - startIso + 1;
                const term = meta.semesterCode[4] || '1';
                const label =
                  semWeekNum >= 1 && semWeekNum <= 25
                    ? `HK${term} · Tuần ${semWeekNum} (${formatDateVn(meta.monDate)}/${meta.monDate.getUTCFullYear()})`
                    : `Tuần ${meta.isoWeek} (${formatDateVn(meta.monDate)}/${meta.monDate.getUTCFullYear()})`;
                return (
                  <option key={sunYmd} value={sunYmd}>
                    {label}
                  </option>
                );
              })}
            </select>
          )}

          <div className="inline-flex rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                viewMode === 'week'
                  ? 'bg-[#0B4EA2] text-white'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Tuần
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                viewMode === 'month'
                  ? 'bg-[#0B4EA2] text-white'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Tháng
            </button>
          </div>

          <button
            type="button"
            onClick={() => openCreateEntryModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm buổi
          </button>

          <button
            type="button"
            onClick={openSyncModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-xs font-medium text-neutral-700 dark:text-neutral-200 transition-colors cursor-pointer"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
            Google Calendar
          </button>
        </div>
      </header>

      {/* MULTI-CALENDAR STRIP (Toggle own & friends' schedules) */}
      <section className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-neutral-400 inline-flex items-center gap-1 mr-0.5">
            <Users className="w-3.5 h-3.5" />
            Lịch ({calendars.length}):
          </span>

          {calendars.map((cal) => {
            const uniqueCourses = new Set(cal.entries.map((e) => e.courseCode)).size;
            return (
              <div
                key={cal.id}
                className={`inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full border text-xs transition-colors ${
                  cal.visible
                    ? 'border-neutral-300 dark:border-neutral-700 bg-neutral-50/80 dark:bg-neutral-800/70 text-neutral-900 dark:text-white'
                    : 'border-neutral-200/70 dark:border-neutral-800 text-neutral-400 opacity-75'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleToggleCalendarVisible(cal.id)}
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                  title={cal.visible ? 'Ẩn lịch này' : 'Hiện lịch này'}
                >
                  <span
                    className="w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 transition-colors"
                    style={{
                      backgroundColor: cal.visible ? cal.color : 'transparent',
                      border: `1.5px solid ${cal.color}`,
                    }}
                  >
                    {cal.visible && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                  </span>
                  <span className="font-medium max-w-[160px] truncate">{cal.name}</span>
                  <span className="text-[10.5px] text-neutral-400 font-mono">
                    ({uniqueCourses})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditModal(cal)}
                  className="p-0.5 rounded hover:bg-neutral-200/70 dark:hover:bg-neutral-700 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                  title="Đổi tên / Cập nhật TKB lịch này"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCalendar(cal)}
                  className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-950/50 text-neutral-400 hover:text-rose-600 cursor-pointer"
                  title="Xóa lịch này"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm lịch
          </button>
        </div>

        {isMultiCompareMode && (
          <span className="text-[11px] text-neutral-400">
            Đang hiển thị {visibleCalendars.length} lịch (bỏ tick để ẩn bớt)
          </span>
        )}
      </section>

      {/* Empty week helper banner */}
      {viewMode === 'week' && !weekHasEvents && sortedActiveWeekSundays.length > 0 && (
        <div className="px-4 py-2 rounded-xl bg-neutral-100/80 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
          <span>
            Tuần {currentIsoWeek} không có lịch học (tuần nghỉ hoặc ngoài khung học kỳ{' '}
            {formatSemesterLabel(primarySemesterCode)}).
          </span>
          <button
            type="button"
            onClick={() => setAnchorDate(defaultWeekSunday)}
            className="font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
          >
            Về tuần có lịch gần nhất →
          </button>
        </div>
      )}

      {/* MAIN CALENDAR SURFACE */}
      {viewMode === 'week' ? (
        <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/90 dark:border-neutral-800 overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="overflow-x-auto">
            <div className="min-w-[720px]">
              {/* Day Headers */}
              <div className="grid grid-cols-[60px_repeat(7,minmax(0,1fr))] border-b border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 sticky top-0 z-20">
                <div className="flex items-end justify-center pb-2 text-[10px] font-medium text-neutral-400">
                  GMT+7
                </div>
                {weekDays.map((d, idx) => {
                  const ymd = formatDateYmd(d);
                  const isToday = ymd === todayYmd;
                  return (
                    <div
                      key={ymd}
                      className="py-2.5 text-center border-l border-neutral-100 dark:border-neutral-800/80"
                    >
                      <div
                        className={`text-[11px] font-medium tracking-wide ${
                          isToday
                            ? 'text-[#0B4EA2] dark:text-sky-400'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {WEEKDAY_HEADERS[idx]}
                      </div>
                      <div className="mt-1 flex justify-center">
                        <span
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-xl font-normal leading-none ${
                            isToday
                              ? 'bg-[#0B4EA2] text-white font-medium'
                              : 'text-neutral-800 dark:text-neutral-100'
                          }`}
                        >
                          {d.getUTCDate()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Scrollable Hourly Grid */}
              <div className="max-h-[680px] overflow-y-auto">
                <div
                  className="grid grid-cols-[60px_repeat(7,minmax(0,1fr))] relative"
                  style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                >
                  {/* Time Gutter */}
                  <div className="relative select-none">
                    {HOURS.map((h, idx) => (
                      <div
                        key={h}
                        className="absolute right-2.5 text-[10.5px] text-neutral-400 dark:text-neutral-500 -translate-y-1/2 font-medium"
                        style={{ top: `${idx * HOUR_HEIGHT}px` }}
                      >
                        {idx > 0 ? formatHourGutter(h) : ''}
                      </div>
                    ))}
                  </div>

                  {/* 7 Day Columns */}
                  {weekDays.map((d, dayIdx) => {
                    const ymd = formatDateYmd(d);
                    const isToday = ymd === todayYmd;
                    const dayOccs = layoutDayOccurrences(occurrencesByDate.get(ymd) || []);
                    const hcmutDow = dayIdx === 0 ? 8 : dayIdx + 1;
                    const slotIsoWeek = getIsoWeekNumber(d);

                    return (
                      <div
                        key={ymd}
                        className="relative border-l border-neutral-200/70 dark:border-neutral-800"
                      >
                        {HOURS.map((h, idx) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() =>
                              openCreateEntryModal({
                                dayOfWeek: hcmutDow,
                                startHour: h,
                                isoWeek: slotIsoWeek,
                              })
                            }
                            title={`Thêm buổi vào ${DAY_LABELS[hcmutDow]} lúc ${String(h).padStart(2, '0')}:00`}
                            className="group absolute inset-x-0 border-t border-neutral-200/60 dark:border-neutral-800/70 hover:bg-sky-50/55 dark:hover:bg-sky-950/25 transition-colors cursor-pointer flex items-start justify-end p-1"
                            style={{
                              top: `${idx * HOUR_HEIGHT}px`,
                              height: `${HOUR_HEIGHT}px`,
                            }}
                          >
                            <Plus className="w-3 h-3 text-[#0B4EA2]/60 dark:text-sky-400/70 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        ))}

                        {isToday && showNowLine && (
                          <div
                            className="absolute inset-x-0 z-20 pointer-events-none flex items-center"
                            style={{ top: `${nowTopPx}px` }}
                          >
                            <div className="w-2.5 h-2.5 rounded-full bg-red-500 -ml-1.5 shrink-0" />
                            <div className="h-[2px] flex-1 bg-red-500" />
                          </div>
                        )}

                        {dayOccs.map((occ) => {
                          const clampedStart = Math.max(occ.startMinutes, START_HOUR * 60);
                          const clampedEnd = Math.min(occ.endMinutes, (END_HOUR + 1) * 60);
                          const topPx = ((clampedStart - START_HOUR * 60) / 60) * HOUR_HEIGHT;
                          const heightPx = Math.max(
                            32,
                            ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT - 2
                          );
                          const widthPct = 100 / occ.colCount;
                          const leftPct = occ.colIndex * widthPct;

                          return (
                            <button
                              key={occ.key}
                              type="button"
                              onClick={() => setSelectedOccurrence(occ)}
                              style={{
                                top: `${topPx + 1}px`,
                                height: `${heightPx}px`,
                                left: `calc(${leftPct}% + 3px)`,
                                width: `calc(${widthPct}% - 6px)`,
                                backgroundColor: occ.color.bg,
                                borderLeft: `4px solid ${
                                  isMultiCompareMode ? occ.calendarColor : occ.color.accent
                                }`,
                              }}
                              className="absolute z-10 rounded-md px-2 py-1.5 text-left text-white shadow-xs hover:brightness-95 transition-[filter] overflow-hidden cursor-pointer flex flex-col"
                            >
                              {isMultiCompareMode && (
                                <div className="inline-flex items-center gap-1 text-[10px] font-medium text-white/90 leading-tight truncate">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0 ring-1 ring-white/70"
                                    style={{ backgroundColor: occ.calendarColor }}
                                  />
                                  <span className="truncate">{occ.calendarName}</span>
                                </div>
                              )}
                              <div className="text-[12px] font-semibold leading-tight line-clamp-2">
                                {occ.entry.courseName}
                              </div>
                              <div className="text-[11px] text-white/90 leading-tight mt-0.5">
                                {formatCompactTimeRange(occ.entry.startTime, occ.entry.endTime)}
                              </div>
                              {heightPx >= 64 && occ.entry.room && (
                                <div className="text-[11px] text-white/85 leading-tight mt-0.5 truncate">
                                  {occ.entry.room}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        /* MONTH VIEW */
        <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/90 dark:border-neutral-800 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-neutral-200/80 dark:border-neutral-800">
            {WEEKDAY_HEADERS.map((lbl) => (
              <div
                key={lbl}
                className="py-2 text-center text-[11px] font-medium text-neutral-500 dark:text-neutral-400"
              >
                {lbl}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-neutral-200/70 dark:divide-neutral-800">
            {monthGridDays.map((d) => {
              const ymd = formatDateYmd(d);
              const isToday = ymd === todayYmd;
              const isCurrentMonth = d.getUTCMonth() === anchorDate.getUTCMonth();
              const dayOccs = occurrencesByDate.get(ymd) || [];

              return (
                <div
                  key={ymd}
                  onClick={() => {
                    setAnchorDate(getSundayStart(d));
                    setViewMode('week');
                  }}
                  className={`min-h-[104px] p-1.5 space-y-1 cursor-pointer hover:bg-neutral-50/80 dark:hover:bg-neutral-800/30 transition-colors ${
                    !isCurrentMonth ? 'bg-neutral-50/40 dark:bg-neutral-950/40' : ''
                  }`}
                >
                  <div className="flex justify-center">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                        isToday
                          ? 'bg-[#0B4EA2] text-white font-semibold'
                          : isCurrentMonth
                          ? 'text-neutral-800 dark:text-neutral-200 font-medium'
                          : 'text-neutral-400 dark:text-neutral-600'
                      }`}
                    >
                      {d.getUTCDate()}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {dayOccs.slice(0, 3).map((occ) => (
                      <div
                        key={occ.key}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOccurrence(occ);
                        }}
                        style={{ backgroundColor: occ.color.bg }}
                        className="px-1.5 py-0.5 rounded text-[10.5px] font-medium text-white truncate hover:brightness-95"
                      >
                        {occ.entry.startTime} {occ.entry.courseName}
                      </div>
                    ))}
                    {dayOccs.length > 3 && (
                      <div className="text-[10px] text-neutral-400 pl-1">
                        +{dayOccs.length - 3} buổi nữa
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Unscheduled Items Footer */}
      {unscheduledItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 px-1">
          <span>Chưa xếp Thứ / Giờ học (nhấn để tự xếp):</span>
          {unscheduledItems.map((u, idx) => (
            <button
              key={`${u.entry.id}-${idx}`}
              type="button"
              onClick={() => openEditEntryModal(u.calendarId, u.entry, u.calendarColor)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-[#0B4EA2] cursor-pointer transition-colors"
            >
              {isMultiCompareMode && (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: u.calendarColor }}
                />
              )}
              <span className="font-mono text-[#0B4EA2] dark:text-sky-400 font-medium">
                {u.entry.courseCode}
              </span>
              <span>{u.entry.courseName}</span>
              {u.entry.group && <span className="text-neutral-400">({u.entry.group})</span>}
              <Pencil className="w-3 h-3 text-neutral-400" />
            </button>
          ))}
        </div>
      )}

      {/* EVENT DETAIL POPOVER MODAL */}
      {selectedOccurrence && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[1px]"
          onClick={() => setSelectedOccurrence(null)}
        >
          <div
            className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 max-w-md w-full p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-sm mt-1 shrink-0"
                  style={{ backgroundColor: selectedOccurrence.color.bg }}
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-neutral-400">
                    {selectedOccurrence.calendarName}
                  </div>
                  <h3 className="text-base font-semibold text-neutral-900 dark:text-white leading-snug">
                    {selectedOccurrence.entry.courseName}
                  </h3>
                  <div className="text-xs text-neutral-500 mt-0.5 font-mono">
                    {selectedOccurrence.entry.courseCode}
                    {selectedOccurrence.entry.group
                      ? ` · Nhóm ${selectedOccurrence.entry.group}`
                      : ''}
                    {selectedOccurrence.entry.credits > 0
                      ? ` · ${selectedOccurrence.entry.credits} TC`
                      : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOccurrence(null)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-neutral-600 dark:text-neutral-300">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-neutral-400 shrink-0" />
                <span>
                  {DAY_LABELS[selectedOccurrence.entry.dayOfWeek ?? 2]} ·{' '}
                  <strong>
                    {selectedOccurrence.entry.startTime} – {selectedOccurrence.entry.endTime}
                  </strong>
                  {selectedOccurrence.entry.periods
                    ? ` (Tiết ${selectedOccurrence.entry.periods})`
                    : ''}
                </span>
              </div>

              {(selectedOccurrence.entry.room || selectedOccurrence.entry.campus) && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-neutral-400 shrink-0" />
                  <span>
                    {[selectedOccurrence.entry.room, selectedOccurrence.entry.campus]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              )}

              {(() => {
                const rec = computeEntryRecurrence(selectedOccurrence.entry);
                if (!rec) return null;
                return (
                  <div className="flex items-start gap-2.5">
                    <CalendarIcon className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div>
                        {rec.activeDates.length} buổi học ({formatDateVn(rec.firstDate)} →{' '}
                        {formatDateVn(rec.lastDate)})
                      </div>
                      {rec.skippedDates.length > 0 && (
                        <div className="text-neutral-400">
                          Nghỉ {rec.skippedDates.length} tuần:{' '}
                          {rec.skippedDates.map(formatDateVn).join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
              {selectedOccurrence.entry.note && (
                <div className="flex items-start gap-2.5">
                  <StickyNote className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                  <span className="text-neutral-700 dark:text-neutral-200">
                    {selectedOccurrence.entry.note}
                  </span>
                </div>
              )}

              {/* Quick 1-click Color Picker */}
              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-500">
                    <Palette className="w-3.5 h-3.5" />
                    Đổi màu nhanh
                  </span>
                  {(calendars
                    .find((c) => c.id === selectedOccurrence.calendarId)
                    ?.entries.filter((e) => e.courseCode === selectedOccurrence.entry.courseCode)
                    .length ?? 0) > 1 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={quickColorApplyAll}
                        onChange={(e) => setQuickColorApplyAll(e.target.checked)}
                        className="rounded border-neutral-300 accent-[#0B4EA2]"
                      />
                      <span>Cả môn {selectedOccurrence.entry.courseCode}</span>
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {EVENT_PALETTE.map((swatch) => {
                    const isActive =
                      selectedOccurrence.color.bg.toLowerCase() === swatch.bg.toLowerCase();
                    return (
                      <button
                        key={swatch.bg}
                        type="button"
                        onClick={() =>
                          handleQuickChangeColor(
                            selectedOccurrence.calendarId,
                            selectedOccurrence.entry,
                            swatch.bg,
                            quickColorApplyAll
                          )
                        }
                        style={{ backgroundColor: swatch.bg }}
                        className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-transform ${
                          isActive
                            ? 'ring-2 ring-offset-2 ring-neutral-900 dark:ring-white scale-110'
                            : 'opacity-85 hover:opacity-100 hover:scale-105'
                        }`}
                        title={`Chọn màu ${swatch.bg}`}
                      >
                        {isActive && <Check className="w-3 h-3 text-white stroke-[3]" />}
                      </button>
                    );
                  })}
                  <label
                    className="w-5 h-5 rounded-full border border-dashed border-neutral-400 dark:border-neutral-600 flex items-center justify-center text-[10px] text-neutral-500 hover:border-[#0B4EA2] cursor-pointer overflow-hidden relative"
                    title="Chọn màu tùy ý"
                  >
                    +
                    <input
                      type="color"
                      value={selectedOccurrence.color.bg}
                      onChange={(e) =>
                        handleQuickChangeColor(
                          selectedOccurrence.calendarId,
                          selectedOccurrence.entry,
                          e.target.value,
                          quickColorApplyAll
                        )
                      }
                      className="opacity-0 absolute inset-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    handleDeleteEntryFromCalendar(
                      selectedOccurrence.calendarId,
                      selectedOccurrence.entry.id
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa buổi này
                </button>
                {(calendars
                  .find((c) => c.id === selectedOccurrence.calendarId)
                  ?.entries.filter((e) => e.courseCode === selectedOccurrence.entry.courseCode)
                  .length ?? 0) > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteCourseFromCalendar(
                        selectedOccurrence.calendarId,
                        selectedOccurrence.entry.courseCode
                      )
                    }
                    className="text-xs text-neutral-500 hover:text-rose-600 hover:underline cursor-pointer"
                  >
                    Xóa cả môn {selectedOccurrence.entry.courseCode}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openEditEntryModal(
                      selectedOccurrence.calendarId,
                      selectedOccurrence.entry,
                      selectedOccurrence.color.bg
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Chỉnh sửa
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOccurrence(null)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-medium cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL ADD / EDIT TIMETABLE ENTRY MODAL */}
      {entryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setEntryModal(null)}
        >
          <form
            onSubmit={handleSubmitEntryModal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 max-w-xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                  {entryModal.mode === 'create'
                    ? 'Thêm buổi học / sự kiện'
                    : 'Chỉnh sửa buổi học'}
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Tùy chỉnh giờ học, tiết, phòng, tuần áp dụng và màu hiển thị trực tiếp trên lịch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryModal(null)}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {entryFormError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{entryFormError}</span>
              </div>
            )}

            {/* Calendar selector when >1 calendar */}
            {calendars.length > 1 && (
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Thuộc lịch
                </label>
                <select
                  value={entryModal.calendarId}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, calendarId: e.target.value } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium text-neutral-900 dark:text-white"
                >
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Course Code + Course Name */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Mã môn / Nhãn
                </label>
                <input
                  type="text"
                  value={entryModal.courseCode}
                  onChange={(e) => handleEntryCourseCodeChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Tên môn học / Sự kiện
                </label>
                <input
                  type="text"
                  value={entryModal.courseName}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, courseName: e.target.value } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
            </div>

            {/* Day + Room + Campus + Group */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Thứ
                </label>
                <select
                  value={entryModal.dayOfWeek}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, dayOfWeek: Number(e.target.value) } : null
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                >
                  {[2, 3, 4, 5, 6, 7, 8].map((dow) => (
                    <option key={dow} value={dow}>
                      {DAY_LABELS[dow]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Phòng học
                </label>
                <input
                  type="text"
                  value={entryModal.room}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, room: e.target.value } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Cơ sở
                </label>
                <input
                  type="text"
                  value={entryModal.campus}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, campus: e.target.value } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Nhóm lớp
                </label>
                <input
                  type="text"
                  value={entryModal.group}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, group: e.target.value } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
            </div>

            {/* HCMUT Period quick-pick + Exact Start/End Time */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Từ tiết (HCMUT)
                </label>
                <select
                  value={entryModal.startPeriod}
                  onChange={(e) => handleEntryPeriodChange('start', e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                >
                  <option value="">Tùy chọn</option>
                  {PERIOD_NUMBERS.map((p) => (
                    <option key={p} value={String(p)}>
                      Tiết {p} ({HCMUT_PERIOD_TIMES[p].start})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Đến tiết
                </label>
                <select
                  value={entryModal.endPeriod}
                  onChange={(e) => handleEntryPeriodChange('end', e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                >
                  <option value="">Tùy chọn</option>
                  {PERIOD_NUMBERS.map((p) => (
                    <option key={p} value={String(p)}>
                      Tiết {p} ({HCMUT_PERIOD_TIMES[p].end})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Giờ bắt đầu
                </label>
                <input
                  type="time"
                  value={entryModal.startTime}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev
                        ? { ...prev, startTime: e.target.value, startPeriod: '' }
                        : null
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Giờ kết thúc
                </label>
                <input
                  type="time"
                  value={entryModal.endTime}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, endTime: e.target.value, endPeriod: '' } : null
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white"
                />
              </div>
            </div>

            {/* Active Weeks Picker */}
            {(() => {
              const startIso = getSemesterStartIsoWeek(entryModal.semesterCode);
              const semesterWeekList = Array.from({ length: 22 }, (_, i) => ({
                semWeek: i + 1,
                isoWeek: startIso + i,
              }));
              return (
                <div className="space-y-2 rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Tuần áp dụng ({entryModal.weeks.length} tuần)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <select
                        value={entryModal.semesterCode}
                        onChange={(e) =>
                          setEntryModal((prev) =>
                            prev ? { ...prev, semesterCode: e.target.value } : null
                          )
                        }
                        className="px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-200"
                      >
                        <option value="20261">HK1 (26-27)</option>
                        <option value="20262">HK2 (26-27)</option>
                        <option value="20263">HK3 (26-27)</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setEntryModal((prev) =>
                            prev ? { ...prev, weeks: [currentIsoWeek] } : null
                          )
                        }
                        className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 cursor-pointer"
                      >
                        Chỉ tuần này
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEntryModal((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  weeks: semesterWeekList
                                    .slice(0, 15)
                                    .map((w) => w.isoWeek),
                                }
                              : null
                          )
                        }
                        className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 cursor-pointer"
                      >
                        15 tuần đầu
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEntryModal((prev) => (prev ? { ...prev, weeks: [] } : null))
                        }
                        className="px-2 py-0.5 rounded text-neutral-400 hover:text-rose-600 cursor-pointer"
                      >
                        Xóa chọn
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-11 gap-1">
                    {semesterWeekList.map(({ semWeek, isoWeek }) => {
                      const active = entryModal.weeks.includes(isoWeek);
                      const mon = getDateForIsoWeek(entryModal.semesterCode, isoWeek, 2);
                      return (
                        <button
                          key={isoWeek}
                          type="button"
                          onClick={() => handleToggleEntryWeek(isoWeek)}
                          title={`Tuần ${semWeek} học kỳ (ISO T${isoWeek} · Thứ 2 ${formatDateVn(mon)})`}
                          className={`py-1 rounded text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B4EA2] text-white'
                              : 'bg-neutral-100 dark:bg-neutral-800/80 text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                          }`}
                        >
                          {semWeek}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Color Swatches + Custom Color + Note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Màu hiển thị
                </label>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {EVENT_PALETTE.map((swatch) => {
                    const active =
                      entryModal.color.toLowerCase() === swatch.bg.toLowerCase();
                    return (
                      <button
                        key={swatch.bg}
                        type="button"
                        onClick={() =>
                          setEntryModal((prev) =>
                            prev ? { ...prev, color: swatch.bg } : null
                          )
                        }
                        style={{ backgroundColor: swatch.bg }}
                        className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-transform ${
                          active
                            ? 'ring-2 ring-offset-2 ring-neutral-900 dark:ring-white scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                      </button>
                    );
                  })}
                  <label
                    className="w-6 h-6 rounded-full border border-dashed border-neutral-400 dark:border-neutral-600 flex items-center justify-center text-xs text-neutral-500 hover:border-[#0B4EA2] cursor-pointer overflow-hidden relative"
                    title="Chọn màu tùy ý"
                  >
                    +
                    <input
                      type="color"
                      value={entryModal.color}
                      onChange={(e) =>
                        setEntryModal((prev) =>
                          prev ? { ...prev, color: e.target.value } : null
                        )
                      }
                      className="opacity-0 absolute inset-0 cursor-pointer"
                    />
                  </label>
                </div>

                {entryModal.mode === 'edit' &&
                  entryModal.courseCode.trim() &&
                  (calendars
                    .find((c) => c.id === entryModal.calendarId)
                    ?.entries.filter((e) => e.courseCode === entryModal.courseCode.trim().toUpperCase())
                    .length ?? 0) > 1 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entryModal.applyColorToCourse}
                        onChange={(e) =>
                          setEntryModal((prev) =>
                            prev
                              ? { ...prev, applyColorToCourse: e.target.checked }
                              : null
                          )
                        }
                        className="rounded border-neutral-300 accent-[#0B4EA2]"
                      />
                      <span>Đổi màu cho tất cả buổi môn {entryModal.courseCode}</span>
                    </label>
                  )}
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Ghi chú (tùy chọn)
                </label>
                <input
                  type="text"
                  value={entryModal.note}
                  onChange={(e) =>
                    setEntryModal((prev) =>
                      prev ? { ...prev, note: e.target.value } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                {entryModal.mode === 'edit' && entryModal.entryId && (
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteEntryFromCalendar(
                        entryModal.originalCalendarId || entryModal.calendarId,
                        entryModal.entryId!
                      );
                      setEntryModal(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa buổi này
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEntryModal(null)}
                  className="px-3.5 py-2 rounded-lg text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer"
                >
                  {entryModal.mode === 'create' ? 'Thêm vào lịch' : 'Lưu thay đổi'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* CREATE / EDIT NAMED CALENDAR MODAL */}
      {calendarModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setCalendarModalMode(null)}
        >
          <div
            className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 max-w-2xl w-full p-6 shadow-xl space-y-4 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                  {calendarModalMode === 'create'
                    ? 'Thêm lịch học mới'
                    : 'Chỉnh sửa lịch học'}
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {calendarModalMode === 'create'
                    ? 'Đặt tên lịch (VD: Lịch của tôi, Lịch của bạn Minh...) rồi dán TKB MyBK hoặc trang ĐKMH.'
                    : 'Đổi tên, đổi màu, hoặc dán lại TKB mới (để trống ô dán nếu chỉ đổi tên/màu).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCalendarModalMode(null)}
                className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                  Tên lịch
                </label>
                <input
                  type="text"
                  value={modalCalName}
                  onChange={(e) => setModalCalName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                  Màu đại diện (khi xem chung nhiều lịch)
                </label>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {CALENDAR_COLOR_CHOICES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setModalCalColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-transform ${
                        modalCalColor === hex
                          ? 'ring-2 ring-offset-2 ring-neutral-900 dark:ring-white scale-110'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {modalCalColor === hex && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  {calendarModalMode === 'create'
                    ? 'Dán bảng TKB MyBK hoặc trang ĐKMH (Ctrl+A → Ctrl+C)'
                    : 'Dán lại TKB MyBK / ĐKMH mới (tùy chọn)'}
                </label>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-neutral-400">Học kỳ:</span>
                  <select
                    value={semesterOverride}
                    onChange={(e) => setSemesterOverride(e.target.value)}
                    className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-800 dark:text-neutral-200"
                  >
                    <option value="auto">Tự nhận diện</option>
                    <option value="20261">HK1 (2026–2027) · Từ 24/08/2026</option>
                    <option value="20262">HK2 (2026–2027) · Từ 11/01/2027</option>
                    <option value="20263">HK3 Hè (2026–2027) · Từ 14/06/2027</option>
                  </select>
                </div>
              </div>
              <textarea
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                onPaste={handleSmartPaste}
                rows={7}
                className="w-full px-3.5 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs flex-1 min-w-[200px]">
                {rawPaste.trim() && livePreview ? (
                  livePreview.entries.length > 0 ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      [{livePreview.sourceFormat === 'dkmh' ? 'ĐKMH' : 'TKB MyBK'}] Nhận diện{' '}
                      {new Set(livePreview.entries.map((e) => e.courseCode)).size} môn (
                      {livePreview.entries.filter((e) => e.dayOfWeek !== null).length} khung giờ) ·{' '}
                      {formatSemesterLabel(livePreview.detectedSemester)}
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400">
                      {livePreview.diagnostic ||
                        'Chưa nhận diện được dòng môn học nào. Hãy copy đầy đủ từ MyBK / ĐKMH.'}
                    </span>
                  )
                ) : (
                  <span className="text-neutral-400">
                    {calendarModalMode === 'edit'
                      ? 'Để trống ô dán nếu chỉ muốn đổi tên hoặc đổi màu.'
                      : 'Tự nhận diện cả TKB chính thức lẫn trang ĐKMH.'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalendarModalMode(null)}
                  className="px-3.5 py-2 rounded-lg text-xs text-neutral-500 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={
                    !modalCalName.trim() ||
                    (calendarModalMode === 'create' &&
                      (!livePreview || livePreview.entries.length === 0))
                  }
                  onClick={handleSubmitCalendarModal}
                  className="px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
                >
                  {calendarModalMode === 'create' ? 'Tạo lịch' : 'Lưu thay đổi'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GOOGLE CALENDAR EXPORT / OAUTH SYNC MODAL */}
      {showSyncModal && activeSyncCalendar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setShowSyncModal(false)}
        >
          <div
            className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 max-w-xl w-full p-6 shadow-xl space-y-5 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                  Chuyển lịch sang Google Calendar
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Chọn lịch muốn xuất, rồi tự nhập Google OAuth Client ID hoặc tải file <code className="font-mono">.ics</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSyncModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {calendars.length > 1 && (
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Chọn lịch cần xuất / đồng bộ
                </label>
                <select
                  value={activeSyncCalendar.id}
                  onChange={(e) => {
                    setSyncCalendarId(e.target.value);
                    setSyncResult(null);
                    setIcsNotice(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium text-neutral-900 dark:text-white"
                >
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({new Set(c.entries.map((e) => e.courseCode)).size} môn)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Method 1: User's own Google OAuth Client ID */}
            <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-4 space-y-3.5">
              <div className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                Cách 1: Đồng bộ trực tiếp bằng Google OAuth Client ID của bạn
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-neutral-500">
                  Google OAuth Client ID
                </label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    saveGoogleClientId(e.target.value);
                  }}
                  placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>

              <ol className="list-decimal list-inside space-y-1 text-[11px] text-neutral-500 leading-relaxed">
                <li>
                  Mở{' '}
                  <a
                    href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#0B4EA2] dark:text-sky-400 hover:underline"
                  >
                    Google Cloud Console
                  </a>{' '}
                  và bật <strong>Google Calendar API</strong>.
                </li>
                <li>
                  Vào <strong>Credentials → Create OAuth Client ID</strong> (loại <em>Web application</em>).
                </li>
                <li>
                  Thêm Authorized JavaScript origin:{' '}
                  <code className="font-mono text-neutral-700 dark:text-neutral-300">{currentOrigin}</code>
                </li>
                <li>Dán Client ID vào ô trên rồi bấm Kết nối & Đồng bộ.</li>
              </ol>

              {accessToken ? (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                    <span className="truncate">
                      Đã liên kết: <strong>{connectedEmail || 'Tài khoản Google'}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleDisconnectGoogle}
                      className="inline-flex items-center gap-1 text-neutral-500 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      Ngắt
                    </button>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useDedicatedCalendar}
                      onChange={(e) => setUseDedicatedCalendar(e.target.checked)}
                      className="rounded border-neutral-300 accent-[#0B4EA2]"
                    />
                    <span>Tạo lịch riêng trên Google Calendar (dễ bật/tắt màu)</span>
                  </label>

                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSyncToGoogle}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                  >
                    {syncing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {syncProgress || 'Đang đồng bộ...'}
                      </>
                    ) : (
                      <>
                        <CalendarCheck className="w-3.5 h-3.5" />
                        Đẩy "{activeSyncCalendar.name}" lên Google Calendar
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={connecting}
                  onClick={handleConnectGoogle}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  {connecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CalendarCheck className="w-3.5 h-3.5" />
                  )}
                  Kết nối Google Calendar
                </button>
              )}

              {syncError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{syncError}</span>
                </p>
              )}

              {syncResult && (
                <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 rounded-lg px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Đã tạo <strong>{syncResult.createdCount} chuỗi lịch</strong> trong{' '}
                    <strong>{syncResult.calendarName}</strong>!
                  </span>
                  <a
                    href="https://calendar.google.com/calendar/r"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#0B4EA2] dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                  >
                    Mở Google Calendar <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>

            {/* Method 2: Quick .ics Export */}
            <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-4 space-y-2.5">
              <div className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-neutral-500" />
                Cách 2: Tải file .ics (Không cần Client ID)
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-[#0B4EA2] text-xs font-medium text-neutral-800 dark:text-neutral-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải file .ics ({activeSyncCalendar.name})
                </button>
                <a
                  href="https://calendar.google.com/calendar/u/0/r/settings/export"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline px-2 py-1"
                >
                  Mở trang Nhập Google Calendar <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              {icsNotice && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">{icsNotice}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
