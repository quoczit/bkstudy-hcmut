import type { TimetableEntry } from '../types';
import { computeEntryRecurrence, formatSemesterLabel } from './mybkTimetable';

const STORAGE_CLIENT_ID_KEY = 'bkstudy_google_oauth_client_id';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/userinfo.email';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: GoogleTokenResponse) => void;
          }) => GoogleTokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function getSavedGoogleClientId(): string {
  const envId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim();
  if (envId) return envId;
  try {
    return localStorage.getItem(STORAGE_CLIENT_ID_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function saveGoogleClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (!trimmed) {
      localStorage.removeItem(STORAGE_CLIENT_ID_KEY);
    } else {
      localStorage.setItem(STORAGE_CLIENT_ID_KEY, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () =>
        reject(new Error('Không thể tải Google Identity Services.'))
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Không thể tải Google Identity Services. Kiểm tra kết nối mạng.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function connectGoogleCalendarOAuth(clientId: string): Promise<{
  accessToken: string;
  email: string;
}> {
  const cleanId = clientId.trim();
  if (!cleanId) {
    throw new Error('Vui lòng nhập Google OAuth Client ID trước khi kết nối.');
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Trình duyệt chưa khởi tạo được Google OAuth.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: cleanId,
      scope: CALENDAR_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(resp.error_description || resp.error || 'Người dùng đã hủy đăng nhập Google.')
          );
          return;
        }
        resolve(resp.access_token);
      },
    });
    tokenClient.requestAccessToken({ prompt: 'consent' });
  });

  let email = '';
  try {
    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (userRes.ok) {
      const info = (await userRes.json()) as { email?: string };
      email = info.email || '';
    }
  } catch {
    // non-fatal
  }

  return { accessToken, email };
}

export function disconnectGoogleCalendarOAuth(accessToken: string): void {
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken);
  } catch {
    // ignore
  }
}

export interface SyncCalendarResult {
  calendarId: string;
  calendarName: string;
  createdCount: number;
  skippedCount: number;
}

/**
 * Syncs parsed MyBK timetable directly to the user's Google Calendar using Google Calendar API v3.
 */
export async function syncTimetableToGoogleCalendar(params: {
  accessToken: string;
  entries: TimetableEntry[];
  useDedicatedCalendar: boolean;
  onProgress?: (current: number, total: number, label: string) => void;
}): Promise<SyncCalendarResult> {
  const { accessToken, entries, useDedicatedCalendar, onProgress } = params;

  const schedulable = entries.filter((e) => computeEntryRecurrence(e) !== null);
  if (schedulable.length === 0) {
    throw new Error('Không có môn học nào có thứ/giờ học hợp lệ để đồng bộ.');
  }

  const semCode = schedulable[0].semesterCode;
  let calendarId = 'primary';
  let calendarName = 'Lịch chính (Primary)';

  if (useDedicatedCalendar) {
    calendarName = `TKB HCMUT ${formatSemesterLabel(semCode)}`;
    onProgress?.(0, schedulable.length, `Đang tạo lịch "${calendarName}"...`);

    const calRes = await fetch('https://www.googleapis.com/calendar/v3/calendars', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: calendarName,
        description: `Thời khóa biểu học kỳ ${semCode} được đồng bộ từ BKStudy HCMUT.`,
        timeZone: 'Asia/Ho_Chi_Minh',
      }),
    });

    if (!calRes.ok) {
      const errText = await calRes.text();
      throw new Error(`Không thể tạo lịch mới (${calRes.status}): ${errText.slice(0, 140)}`);
    }

    const calData = (await calRes.json()) as { id: string };
    calendarId = calData.id;
  }

  let createdCount = 0;
  for (let i = 0; i < schedulable.length; i++) {
    const entry = schedulable[i];
    const rec = computeEntryRecurrence(entry);
    if (!rec) continue;

    onProgress?.(i + 1, schedulable.length, `Đang tạo ${entry.courseCode} — ${entry.courseName}`);

    const summary = `[${entry.courseCode}] ${entry.courseName}${entry.group ? ` (${entry.group})` : ''}`;
    const location = [entry.room, entry.campus].filter(Boolean).join(' · ');
    const description = [
      `Mã môn học: ${entry.courseCode}`,
      entry.group ? `Nhóm - Tổ: ${entry.group}` : '',
      entry.periods ? `Tiết: ${entry.periods}` : '',
      entry.room ? `Phòng: ${entry.room}` : '',
      entry.campus ? `Cơ sở: ${entry.campus}` : '',
      `Học kỳ: ${entry.semesterCode}`,
      entry.rawWeeks ? `Tuần học: ${entry.rawWeeks}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const body: Record<string, unknown> = {
      summary,
      location,
      description,
      start: {
        dateTime: rec.startDateTimeIso,
        timeZone: 'Asia/Ho_Chi_Minh',
      },
      end: {
        dateTime: rec.endDateTimeIso,
        timeZone: 'Asia/Ho_Chi_Minh',
      },
      reminders: {
        useDefault: false,
        overrides: [{ method: 'popup', minutes: 15 }],
      },
    };

    if (rec.recurrenceRules.length > 0) {
      body.recurrence = rec.recurrenceRules;
    }

    const evRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }
    );

    if (!evRes.ok) {
      const errText = await evRes.text();
      throw new Error(
        `Lỗi khi tạo môn ${entry.courseCode} (${evRes.status}): ${errText.slice(0, 140)}`
      );
    }

    createdCount++;
  }

  return {
    calendarId,
    calendarName,
    createdCount,
    skippedCount: entries.length - createdCount,
  };
}
