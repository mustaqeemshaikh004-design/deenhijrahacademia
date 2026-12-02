/**
 * Global Timezone, American Schedule Anchor & Student Country Conversion Utilities
 * Uses the user's saved timezone preference (or country) when set, falling back to browser auto-detection.
 */

export const TIMEZONE_STORAGE_KEY = 'dha_saved_timezone';
export const TIMEZONE_CHANGED_EVENT = 'dha-timezone-changed';
export const DEFAULT_AMERICAN_TIMEZONE = 'America/New_York';

export interface AmericanTimezoneOption {
  id: string;
  label: string;
  shortLabel: string;
}

export const AMERICAN_TIMEZONE_OPTIONS: AmericanTimezoneOption[] = [
  { id: 'America/New_York', label: 'US Eastern Time (ET — New York)', shortLabel: 'US ET' },
  { id: 'America/Chicago', label: 'US Central Time (CT — Chicago)', shortLabel: 'US CT' },
  { id: 'America/Denver', label: 'US Mountain Time (MT — Denver)', shortLabel: 'US MT' },
  { id: 'America/Los_Angeles', label: 'US Pacific Time (PT — Los Angeles)', shortLabel: 'US PT' },
  { id: 'UTC', label: 'Universal Coordinated Time (UTC)', shortLabel: 'UTC' },
];

export interface CountryTimezonePreset {
  country: string;
  timezone: string;
  aliases?: string[];
  cities?: Record<string, string>;
}

export const COUNTRY_TIMEZONE_PRESETS: CountryTimezonePreset[] = [
  {
    country: 'United States',
    timezone: 'America/New_York',
    aliases: ['usa', 'us', 'u.s.', 'u.s.a.', 'america', 'united states of america'],
    cities: {
      chicago: 'America/Chicago',
      dallas: 'America/Chicago',
      houston: 'America/Chicago',
      austin: 'America/Chicago',
      denver: 'America/Denver',
      phoenix: 'America/Phoenix',
      'los angeles': 'America/Los_Angeles',
      la: 'America/Los_Angeles',
      sanfrancisco: 'America/Los_Angeles',
      'san francisco': 'America/Los_Angeles',
      seattle: 'America/Los_Angeles',
      miami: 'America/New_York',
      boston: 'America/New_York',
      'new york': 'America/New_York',
      nyc: 'America/New_York',
      atlanta: 'America/New_York',
      detroit: 'America/New_York',
    },
  },
  {
    country: 'Canada',
    timezone: 'America/Toronto',
    aliases: ['ca'],
    cities: {
      vancouver: 'America/Vancouver',
      calgary: 'America/Edmonton',
      edmonton: 'America/Edmonton',
      winnipeg: 'America/Winnipeg',
      ottawa: 'America/Toronto',
      montreal: 'America/Toronto',
      toronto: 'America/Toronto',
    },
  },
  { country: 'United Kingdom', timezone: 'Europe/London', aliases: ['uk', 'u.k.', 'britain', 'great britain', 'england', 'scotland', 'wales'] },
  { country: 'Pakistan', timezone: 'Asia/Karachi', aliases: ['pk', 'lahore', 'karachi', 'islamabad'] },
  { country: 'India', timezone: 'Asia/Kolkata', aliases: ['in', 'bharat', 'srinagar', 'kashmir', 'delhi', 'mumbai', 'hyderabad'] },
  { country: 'Saudi Arabia', timezone: 'Asia/Riyadh', aliases: ['ksa', 'saudi', 'riyadh', 'makkah', 'madinah', 'jeddah'] },
  { country: 'United Arab Emirates', timezone: 'Asia/Dubai', aliases: ['uae', 'dubai', 'abu dhabi', 'sharjah'] },
  { country: 'Qatar', timezone: 'Asia/Qatar', aliases: ['doha'] },
  { country: 'Kuwait', timezone: 'Asia/Kuwait' },
  { country: 'Bahrain', timezone: 'Asia/Bahrain' },
  { country: 'Oman', timezone: 'Asia/Muscat' },
  { country: 'Jordan', timezone: 'Asia/Amman' },
  { country: 'Egypt', timezone: 'Africa/Cairo', aliases: ['cairo'] },
  { country: 'Turkey', timezone: 'Europe/Istanbul', aliases: ['turkiye', 'türkiye', 'istanbul', 'ankara'] },
  { country: 'Bangladesh', timezone: 'Asia/Dhaka', aliases: ['dhaka'] },
  { country: 'Malaysia', timezone: 'Asia/Kuala_Lumpur', aliases: ['kuala lumpur'] },
  { country: 'Indonesia', timezone: 'Asia/Jakarta', aliases: ['jakarta'] },
  { country: 'Singapore', timezone: 'Asia/Singapore' },
  {
    country: 'Australia',
    timezone: 'Australia/Sydney',
    aliases: ['aus'],
    cities: {
      perth: 'Australia/Perth',
      adelaide: 'Australia/Adelaide',
      brisbane: 'Australia/Brisbane',
      melbourne: 'Australia/Melbourne',
      sydney: 'Australia/Sydney',
    },
  },
  { country: 'New Zealand', timezone: 'Pacific/Auckland', aliases: ['nz'] },
  { country: 'Germany', timezone: 'Europe/Berlin', aliases: ['berlin', 'munich', 'frankfurt'] },
  { country: 'France', timezone: 'Europe/Paris', aliases: ['paris'] },
  { country: 'Netherlands', timezone: 'Europe/Amsterdam', aliases: ['holland', 'amsterdam'] },
  { country: 'Belgium', timezone: 'Europe/Brussels' },
  { country: 'Spain', timezone: 'Europe/Madrid' },
  { country: 'Italy', timezone: 'Europe/Rome' },
  { country: 'Switzerland', timezone: 'Europe/Zurich' },
  { country: 'Sweden', timezone: 'Europe/Stockholm' },
  { country: 'Norway', timezone: 'Europe/Oslo' },
  { country: 'Ireland', timezone: 'Europe/Dublin' },
  { country: 'Morocco', timezone: 'Africa/Casablanca' },
  { country: 'Nigeria', timezone: 'Africa/Lagos' },
  { country: 'Kenya', timezone: 'Africa/Nairobi' },
  { country: 'South Africa', timezone: 'Africa/Johannesburg' },
  { country: 'Japan', timezone: 'Asia/Tokyo' },
  { country: 'South Korea', timezone: 'Asia/Seoul' },
  { country: 'China', timezone: 'Asia/Shanghai' },
  { country: 'Brazil', timezone: 'America/Sao_Paulo' },
  { country: 'Mexico', timezone: 'America/Mexico_City' },
];

export function isValidTimezone(tz: string): boolean {
  if (!tz || typeof tz !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimezoneForCountry(country?: string, city?: string): string | null {
  const cleanCountry = (country || '').trim().toLowerCase();
  const cleanCity = (city || '').trim().toLowerCase();

  for (const preset of COUNTRY_TIMEZONE_PRESETS) {
    if (preset.cities && cleanCity) {
      for (const [cityKey, cityTz] of Object.entries(preset.cities)) {
        if (cleanCity === cityKey || cleanCity.includes(cityKey)) {
          if (!cleanCountry || preset.country.toLowerCase() === cleanCountry || preset.aliases?.includes(cleanCountry)) {
            return cityTz;
          }
        }
      }
    }
  }

  if (!cleanCountry) return null;

  for (const preset of COUNTRY_TIMEZONE_PRESETS) {
    if (preset.country.toLowerCase() === cleanCountry) {
      return preset.timezone;
    }
    if (preset.aliases?.some((a) => a === cleanCountry)) {
      return preset.timezone;
    }
  }

  for (const preset of COUNTRY_TIMEZONE_PRESETS) {
    if (
      cleanCountry.includes(preset.country.toLowerCase()) ||
      preset.aliases?.some((a) => a.length > 2 && cleanCountry.includes(a))
    ) {
      return preset.timezone;
    }
  }

  return null;
}

export function getBrowserDetectedTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getSavedTimezonePreference(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(TIMEZONE_STORAGE_KEY);
    if (raw && isValidTimezone(raw)) {
      return raw.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export function setSavedTimezonePreference(tz: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clean = tz ? tz.trim() : '';
    if (clean && isValidTimezone(clean)) {
      window.localStorage.setItem(TIMEZONE_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(TIMEZONE_STORAGE_KEY);
    }
    window.dispatchEvent(
      new CustomEvent(TIMEZONE_CHANGED_EVENT, { detail: clean && isValidTimezone(clean) ? clean : null })
    );
  } catch {
    // Ignore storage unavailability
  }
}

export function getUserTimezone(): string {
  const saved = getSavedTimezonePreference();
  if (saved) return saved;
  return getBrowserDetectedTimezone();
}

export function getTimezoneShortOffset(tz: string, referenceDate: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short',
    });
    const parts = formatter.formatToParts(referenceDate);
    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    return tzPart ? tzPart.value : tz;
  } catch {
    return 'UTC';
  }
}

export function getUserTimezoneShort(): string {
  try {
    const tz = getUserTimezone();
    const short = getTimezoneShortOffset(tz);
    return `${short} (${tz})`;
  } catch {
    return 'UTC';
  }
}

const FEATURED_TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Istanbul',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Kuala_Lumpur',
  'Asia/Singapore',
  'Asia/Jakarta',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export interface TimezoneOption {
  id: string;
  label: string;
  offset: string;
}

export function getAvailableTimezones(): TimezoneOption[] {
  const seen = new Set<string>();
  const allIds: string[] = [];

  const detected = getBrowserDetectedTimezone();
  if (detected && isValidTimezone(detected)) {
    seen.add(detected);
    allIds.push(detected);
  }

  for (const tz of FEATURED_TIMEZONES) {
    if (!seen.has(tz) && isValidTimezone(tz)) {
      seen.add(tz);
      allIds.push(tz);
    }
  }

  try {
    const supportedValuesOf = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf;
    if (typeof supportedValuesOf === 'function') {
      for (const tz of supportedValuesOf('timeZone')) {
        if (!seen.has(tz) && isValidTimezone(tz)) {
          seen.add(tz);
          allIds.push(tz);
        }
      }
    }
  } catch {
    // Fallback to featured list if Intl.supportedValuesOf is unavailable
  }

  return allIds.map((id) => {
    const offset = getTimezoneShortOffset(id);
    const cityLabel = id.replace(/_/g, ' ').replace(/\//g, ' · ');
    return {
      id,
      offset,
      label: `${cityLabel} (${offset})`,
    };
  });
}

function getZonedDateTimeParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'long',
    hourCycle: 'h23',
  }).formatToParts(date);

  const lookup = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return {
    year: Number(lookup('year')) || date.getUTCFullYear(),
    month: Number(lookup('month')) || date.getUTCMonth() + 1,
    day: Number(lookup('day')) || date.getUTCDate(),
    hour: Number(lookup('hour')) % 24,
    minute: Number(lookup('minute')) || 0,
    second: Number(lookup('second')) || 0,
    weekday: lookup('weekday') || 'Sunday',
  };
}

/**
 * Compute an exact UTC ISO string for a wall-clock date & time in a specific IANA timezone
 * (e.g. "2026-11-22", "19:00", "America/New_York"), handling EST/EDT transitions accurately.
 */
export function zonedDateTimeToUtcIso(
  dateStr: string,
  timeHHmm: string,
  timeZone: string = DEFAULT_AMERICAN_TIMEZONE
): string {
  const safeTz = isValidTimezone(timeZone) ? timeZone.trim() : DEFAULT_AMERICAN_TIMEZONE;
  const dateParts = (dateStr || '').trim().split('-').map(Number);
  const now = new Date();
  const year = Number.isFinite(dateParts[0]) && dateParts[0] > 1970 ? dateParts[0] : now.getUTCFullYear();
  const month = Number.isFinite(dateParts[1]) && dateParts[1] >= 1 && dateParts[1] <= 12 ? dateParts[1] : now.getUTCMonth() + 1;
  const day = Number.isFinite(dateParts[2]) && dateParts[2] >= 1 && dateParts[2] <= 31 ? dateParts[2] : now.getUTCDate();

  const timeParts = (timeHHmm || '19:00').trim().split(':').map(Number);
  const hour = Number.isFinite(timeParts[0]) ? Math.min(23, Math.max(0, timeParts[0])) : 19;
  const minute = Number.isFinite(timeParts[1]) ? Math.min(59, Math.max(0, timeParts[1])) : 0;

  if (safeTz === 'UTC') {
    return new Date(Date.UTC(year, month - 1, day, hour, minute, 0)).toISOString();
  }

  const desiredWallMs = Date.UTC(year, month - 1, day, hour, minute, 0);

  // Two-pass fixed-point offset adjustment
  let guess = new Date(desiredWallMs);
  for (let pass = 0; pass < 2; pass++) {
    const zoned = getZonedDateTimeParts(guess, safeTz);
    const zonedWallMs = Date.UTC(zoned.year, zoned.month - 1, zoned.day, zoned.hour, zoned.minute, zoned.second);
    const diffMs = desiredWallMs - zonedWallMs;
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess.toISOString();
}

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function parseWeekdayIndex(dayOfWeek?: string): number | null {
  if (!dayOfWeek) return null;
  const normalized = dayOfWeek.trim().toLowerCase();
  const idx = WEEKDAY_NAMES.findIndex((d) => d === normalized || d.startsWith(normalized.slice(0, 3)));
  return idx >= 0 ? idx : null;
}

/**
 * Compute the next real UTC instant for either a concrete ISO/date+time or a weekly recurring slot
 * anchored in `sourceTimezone` (defaulting to UTC when timeUtc is HH:mm without sourceTimezone,
 * or America/New_York when sourceTimezone is provided).
 */
export function resolveNextRecurringUtcIso(params: {
  timeUtcOrIso: string;
  dayOfWeek?: string;
  dateStr?: string;
  sourceTimezone?: string;
  sourceTime?: string;
  referenceDate?: Date;
}): string {
  const ref = params.referenceDate || new Date();
  const rawTime = (params.timeUtcOrIso || '').trim();

  // If concrete ISO datetime string was supplied (e.g. calendarEvent.startUtc), preserve its exact instant
  if (rawTime.includes('T')) {
    const parsed = new Date(rawTime);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  // If explicit sourceTimezone & sourceTime are supplied for a recurring slot or dateStr,
  // convert directly from sourceTimezone so US DST changes apply automatically.
  if (params.sourceTimezone && params.sourceTime && isValidTimezone(params.sourceTimezone)) {
    const cleanSourceTime = params.sourceTime.trim().slice(0, 5);
    if (/^\d{1,2}:\d{2}$/.test(cleanSourceTime)) {
      if (params.dateStr && /^\d{4}-\d{2}-\d{2}$/.test(params.dateStr.trim())) {
        return zonedDateTimeToUtcIso(params.dateStr.trim(), cleanSourceTime, params.sourceTimezone);
      }
      const targetWeekday = parseWeekdayIndex(params.dayOfWeek);
      const sourceToday = getZonedDateTimeParts(ref, params.sourceTimezone);
      const sourceTodayWeekday = WEEKDAY_NAMES.indexOf(sourceToday.weekday.toLowerCase());
      let dayDelta = 0;
      if (targetWeekday !== null && sourceTodayWeekday >= 0) {
        dayDelta = (targetWeekday - sourceTodayWeekday + 7) % 7;
      }
      const candidateBase = new Date(Date.UTC(sourceToday.year, sourceToday.month - 1, sourceToday.day + dayDelta));
      const candidateDateStr = `${candidateBase.getUTCFullYear()}-${String(candidateBase.getUTCMonth() + 1).padStart(2, '0')}-${String(candidateBase.getUTCDate()).padStart(2, '0')}`;
      return zonedDateTimeToUtcIso(candidateDateStr, cleanSourceTime, params.sourceTimezone);
    }
  }

  // If explicit dateStr + HH:mm was supplied
  const [hRaw, mRaw] = rawTime.split(':').map(Number);
  const hours = Number.isFinite(hRaw) ? Math.min(23, Math.max(0, hRaw)) : 14;
  const minutes = Number.isFinite(mRaw) ? Math.min(59, Math.max(0, mRaw)) : 0;
  const hhmm = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

  if (params.dateStr && /^\d{4}-\d{2}-\d{2}$/.test(params.dateStr.trim())) {
    const anchorTz = params.sourceTimezone && isValidTimezone(params.sourceTimezone)
      ? params.sourceTimezone
      : 'UTC';
    return zonedDateTimeToUtcIso(params.dateStr.trim(), hhmm, anchorTz);
  }

  // Recurring weekly HH:mm (anchored in sourceTimezone or UTC)
  const anchorTz = params.sourceTimezone && isValidTimezone(params.sourceTimezone)
    ? params.sourceTimezone
    : 'UTC';
  const anchorToday = getZonedDateTimeParts(ref, anchorTz);
  const anchorWeekdayIdx = WEEKDAY_NAMES.indexOf(anchorToday.weekday.toLowerCase());
  const targetWeekday = parseWeekdayIndex(params.dayOfWeek);

  let dayDelta = 0;
  if (targetWeekday !== null && anchorWeekdayIdx >= 0) {
    dayDelta = (targetWeekday - anchorWeekdayIdx + 7) % 7;
  }

  const candidateBase = new Date(Date.UTC(anchorToday.year, anchorToday.month - 1, anchorToday.day + dayDelta));
  const candidateDateStr = `${candidateBase.getUTCFullYear()}-${String(candidateBase.getUTCMonth() + 1).padStart(2, '0')}-${String(candidateBase.getUTCDate()).padStart(2, '0')}`;
  return zonedDateTimeToUtcIso(candidateDateStr, hhmm, anchorTz);
}

/**
 * Format a class time or ISO timestamp for the user's saved or detected local timezone.
 * Correctly handles midnight ("00:00") and cross-midnight weekday shifts across timezones!
 */
export function formatToLocalTime(
  timeUtcOrIso: string,
  dayOfWeek?: string,
  options?: {
    targetTimezone?: string;
    dateStr?: string;
    sourceTimezone?: string;
    sourceTime?: string;
  }
): {
  localTimeStr: string;
  localDayStr: string;
  localDateStr: string;
  timezoneLabel: string;
  diffNote: string;
  utcIso: string;
} {
  const savedTz = getSavedTimezonePreference();
  const userTz =
    options?.targetTimezone && isValidTimezone(options.targetTimezone)
      ? options.targetTimezone.trim()
      : savedTz || getBrowserDetectedTimezone();

  const utcIso = resolveNextRecurringUtcIso({
    timeUtcOrIso,
    dayOfWeek,
    dateStr: options?.dateStr,
    sourceTimezone: options?.sourceTimezone,
    sourceTime: options?.sourceTime,
  });

  let date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) {
    date = new Date();
  }

  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: userTz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const dayFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: userTz,
    weekday: 'long',
  });

  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: userTz,
    month: 'short',
    day: 'numeric',
  });

  const localTimeStr = timeFormatter.format(date);
  const localDayStr = dayFormatter.format(date);
  const localDateStr = dateFormatter.format(date);
  const shortOffset = getTimezoneShortOffset(userTz, date);

  return {
    localTimeStr,
    localDayStr,
    localDateStr,
    timezoneLabel: `${shortOffset} (${userTz})`,
    diffNote: savedTz ? `Saved timezone: ${userTz}` : `Auto-clocked to ${userTz}`,
    utcIso: date.toISOString(),
  };
}

export type SessionWindowStatus = 'live' | 'opening_soon' | 'upcoming' | 'ended';

export interface DualTimezoneScheduleFormat {
  utcIso: string;
  localTimeStr: string;
  localDayStr: string;
  localDateStr: string;
  studentTimezone: string;
  studentTzShort: string;
  studentFormatted: string;
  usTimeStr: string;
  usDayStr: string;
  usDateStr: string;
  usTimezone: string;
  usTzShort: string;
  usFormatted: string;
  windowStatus: SessionWindowStatus;
  isLiveOrOpening: boolean;
  countdownLabel: string;
}

/**
 * Format any class/event for BOTH the student's local country timezone and the American anchor time,
 * plus calculate whether the Zoom/Sanctuary Join window is LIVE, Opening Soon (within 20m), or Upcoming.
 */
export function formatScheduleWithUSReference(params: {
  timeUtcOrIso: string;
  dayOfWeek?: string;
  dateStr?: string;
  sourceTimezone?: string;
  sourceTime?: string;
  durationMinutes?: number;
  isLiveNow?: boolean;
  targetTimezone?: string;
  now?: Date;
}): DualTimezoneScheduleFormat {
  const now = params.now || new Date();
  const studentTz =
    params.targetTimezone && isValidTimezone(params.targetTimezone)
      ? params.targetTimezone.trim()
      : getUserTimezone();
  const usTz =
    params.sourceTimezone && isValidTimezone(params.sourceTimezone) && params.sourceTimezone !== 'UTC'
      ? params.sourceTimezone.trim()
      : DEFAULT_AMERICAN_TIMEZONE;

  const utcIso = resolveNextRecurringUtcIso({
    timeUtcOrIso: params.timeUtcOrIso,
    dayOfWeek: params.dayOfWeek,
    dateStr: params.dateStr,
    sourceTimezone: params.sourceTimezone,
    sourceTime: params.sourceTime,
    referenceDate: now,
  });

  const date = new Date(utcIso);
  const formatInZone = (tz: string) => {
    const timeStr = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
    const dayStr = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'long',
    }).format(date);
    const dateStr = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      month: 'short',
      day: 'numeric',
    }).format(date);
    const short = getTimezoneShortOffset(tz, date);
    return { timeStr, dayStr, dateStr, short };
  };

  const student = formatInZone(studentTz);
  const us = formatInZone(usTz);

  const durationMs = Math.max(15, Number(params.durationMinutes) || 60) * 60 * 1000;
  const startMs = date.getTime();
  const endMs = startMs + durationMs;
  const nowMs = now.getTime();
  const diffToStartMs = startMs - nowMs;

  let windowStatus: SessionWindowStatus = 'upcoming';
  let countdownLabel = '';

  if (params.isLiveNow) {
    windowStatus = 'live';
    countdownLabel = 'LIVE NOW';
  } else if (nowMs >= startMs && nowMs <= endMs) {
    windowStatus = 'live';
    const remMins = Math.max(1, Math.round((endMs - nowMs) / 60000));
    countdownLabel = `In session (${remMins}m left)`;
  } else if (diffToStartMs > 0 && diffToStartMs <= 20 * 60 * 1000) {
    windowStatus = 'opening_soon';
    const mins = Math.max(1, Math.round(diffToStartMs / 60000));
    countdownLabel = `Doors open in ${mins}m`;
  } else if (diffToStartMs > 0) {
    windowStatus = 'upcoming';
    const totalMins = Math.round(diffToStartMs / 60000);
    if (totalMins < 60) {
      countdownLabel = `Starts in ${totalMins}m`;
    } else if (totalMins < 24 * 60) {
      const hrs = Math.floor(totalMins / 60);
      const rem = totalMins % 60;
      countdownLabel = rem > 0 ? `Starts in ${hrs}h ${rem}m` : `Starts in ${hrs}h`;
    } else {
      const days = Math.round(totalMins / (60 * 24));
      countdownLabel = `Starts in ${days}d`;
    }
  } else {
    windowStatus = 'ended';
    countdownLabel = 'Session window passed';
  }

  return {
    utcIso: date.toISOString(),
    localTimeStr: student.timeStr,
    localDayStr: student.dayStr,
    localDateStr: student.dateStr,
    studentTimezone: studentTz,
    studentTzShort: student.short,
    studentFormatted: `${student.dayStr} ${student.timeStr} (${student.short})`,
    usTimeStr: us.timeStr,
    usDayStr: us.dayStr,
    usDateStr: us.dateStr,
    usTimezone: usTz,
    usTzShort: us.short,
    usFormatted: `${us.dayStr} ${us.timeStr} (${us.short})`,
    windowStatus,
    isLiveOrOpening: windowStatus === 'live' || windowStatus === 'opening_soon',
    countdownLabel,
  };
}
