export const getHour24 = (parts: Intl.DateTimeFormatPart[]): number => {
  let hour = parseInt(parts.find(p => p.type === 'hour')!.value);
  const dayPeriod = parts.find(p => p.type === 'dayPeriod')?.value;
  if (dayPeriod) {
    const dp = dayPeriod.toLowerCase();
    if ((dp.includes('pm') || dp === 'pm') && hour < 12) {
      hour += 12;
    } else if ((dp.includes('am') || dp === 'am') && hour === 12) {
      hour = 0;
    }
  }
  return hour;
};

export const getLocalDateInTimezone = (date: Date, timeZone: string): Date => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric'
  }).formatToParts(date);
  
  const y = parseInt(parts.find(p => p.type === 'year')!.value);
  const m = parseInt(parts.find(p => p.type === 'month')!.value);
  const d = parseInt(parts.find(p => p.type === 'day')!.value);
  
  return new Date(y, m - 1, d);
};

export const parseLocalTime = (timeStr: string): { hour: number; minute: number } => {
  const match = timeStr.match(/^(\d+):(\d+)(?:\s*(AM|PM))?$/i);
  if (!match) return { hour: 0, minute: 0 };
  let hour = parseInt(match[1]);
  const minute = parseInt(match[2]);
  const ampm = match[3];
  // Range validation — reject impossible values (e.g. "25:99") instead of
  // letting them through as nonsensical minute totals.
  if (minute < 0 || minute > 59) return { hour: 0, minute: 0 };
  if (ampm) {
    if (hour < 1 || hour > 12) return { hour: 0, minute: 0 };
    const ap = ampm.toUpperCase();
    if (ap === 'PM' && hour < 12) {
      hour += 12;
    } else if (ap === 'AM' && hour === 12) {
      hour = 0;
    }
  } else if (hour < 0 || hour > 23) {
    return { hour: 0, minute: 0 };
  }
  return { hour, minute };
};

export const getUtcForLocalDateTime = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date => {
  let utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute));

  // Fixed-point correction. Extra iterations give the offset room to settle
  // across DST transitions; it breaks early once converged.
  for (let i = 0; i < 5; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23'
    }).formatToParts(utcGuess);

    const tzYear = parseInt(parts.find(p => p.type === 'year')!.value);
    const tzMonth = parseInt(parts.find(p => p.type === 'month')!.value);
    const tzDay = parseInt(parts.find(p => p.type === 'day')!.value);
    const tzHour = getHour24(parts);
    const tzMinute = parseInt(parts.find(p => p.type === 'minute')!.value);

    const targetMinutes = hour * 60 + minute;
    const currentMinutes = tzHour * 60 + tzMinute;

    const targetDate = new Date(Date.UTC(year, month - 1, day, 0, 0));
    const currentDate = new Date(Date.UTC(tzYear, tzMonth - 1, tzDay, 0, 0));
    const dayDiff = (targetDate.getTime() - currentDate.getTime()) / (24 * 60 * 60 * 1000);

    const diffMinutes = dayDiff * 24 * 60 + (targetMinutes - currentMinutes);
    if (diffMinutes === 0) break;

    utcGuess = new Date(utcGuess.getTime() + diffMinutes * 60 * 1000);
  }
  return utcGuess;
};

// Convert a wall-clock hour on a given local date to the corresponding UTC
// instant. Thin wrapper over getUtcForLocalDateTime so this conversion lives in
// exactly one place (previously duplicated in CoachDashboard).
export const getUtcForSlot = (date: Date, hour: number, timeZone: string): Date => {
  return getUtcForLocalDateTime(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
    hour,
    0,
    timeZone
  );
};

const TIMEZONE_LONG_TO_ABBR: Record<string, string> = {
  'India Standard Time': 'IST',
  'Greenwich Mean Time': 'GMT',
  'British Summer Time': 'BST',
  'Irish Standard Time': 'IST',
  'Central European Standard Time': 'CET',
  'Central European Summer Time': 'CEST',
  'Eastern European Standard Time': 'EET',
  'Eastern European Summer Time': 'EEST',
  'Western European Standard Time': 'WET',
  'Western European Summer Time': 'WEST',
  'Singapore Standard Time': 'SGT',
  'Hong Kong Standard Time': 'HKT',
  'Japan Standard Time': 'JST',
  'Korean Standard Time': 'KST',
  'China Standard Time': 'CST',
  'Taipei Standard Time': 'CST',
  'Philippine Standard Time': 'PHT',
  'Indochina Time': 'ICT',
  'Western Indonesia Time': 'WIB',
  'Central Indonesia Time': 'WITA',
  'Eastern Indonesia Time': 'WIT',
  'Nepal Time': 'NPT',
  'Pakistan Standard Time': 'PKT',
  'Bangladesh Standard Time': 'BST',
  'Gulf Standard Time': 'GST',
  'Arabian Standard Time': 'AST',
  'Israel Standard Time': 'IST',
  'Israel Daylight Time': 'IDT',
  'Iran Standard Time': 'IRST',
  'Iran Daylight Time': 'IRDT',
  'Moscow Standard Time': 'MSK',
  'Turkey Time': 'TRT',
  'Australian Eastern Standard Time': 'AEST',
  'Australian Eastern Daylight Time': 'AEDT',
  'Australian Central Standard Time': 'ACST',
  'Australian Central Daylight Time': 'ACDT',
  'Australian Western Standard Time': 'AWST',
  'New Zealand Standard Time': 'NZST',
  'New Zealand Daylight Time': 'NZDT',
  'South Africa Standard Time': 'SAST',
  'West Africa Standard Time': 'WAT',
  'West Africa Time': 'WAT',
  'East Africa Time': 'EAT',
  'Central Africa Time': 'CAT',
  'Brasilia Standard Time': 'BRT',
  'Brasilia Summer Time': 'BRST',
  'Argentina Standard Time': 'ART',
};

const OFFSET_TZ_PATTERN = /^(?:GMT|UTC)[+-]/;

export const getTimezoneCode = (date: Date, timeZone: string): string => {
  try {
    const shortName = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short'
    }).formatToParts(date).find(p => p.type === 'timeZoneName')?.value;

    if (shortName === 'GMT+0' || shortName === 'UTC+0') {
      return 'GMT';
    }

    if (shortName && !OFFSET_TZ_PATTERN.test(shortName)) {
      return shortName;
    }

    const longName = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'long'
    }).formatToParts(date).find(p => p.type === 'timeZoneName')?.value;

    if (longName) {
      if (TIMEZONE_LONG_TO_ABBR[longName]) {
        return TIMEZONE_LONG_TO_ABBR[longName];
      }
      if (!OFFSET_TZ_PATTERN.test(longName)) {
        const initials = longName
          .split(/\s+/)
          .filter(Boolean)
          .map(word => word[0].toUpperCase())
          .join('');
        if (initials.length >= 2 && initials.length <= 5) {
          return initials;
        }
      }
    }

    return shortName || timeZone;
  } catch {
    return timeZone;
  }
};

export const formatTimeWithTimezone = (date: Date, timeZone: string): string => {
  const timeStr = date.toLocaleTimeString([], {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${timeStr} ${getTimezoneCode(date, timeZone)}`;
};

export const formatTimeRangeWithTimezone = (
  start: Date,
  end: Date,
  timeZone: string
): string => {
  const timeOpts = { timeZone, hour: '2-digit', minute: '2-digit' } as const;
  const startStr = start.toLocaleTimeString([], timeOpts);
  const endStr = end.toLocaleTimeString([], timeOpts);
  return `${startStr} - ${endStr} ${getTimezoneCode(start, timeZone)}`;
};

/**
 * Checks if a dynamic query slot [slotStart, slotEnd] is fully covered by the available slots.
 * Each available slot represents a 30-minute availability window starting at the ISO date/time.
 */
export const isSlotAvailable = (availableSlots: string[], slotStart: Date, slotEnd: Date): boolean => {
  if (availableSlots.length === 0) return false;
  
  const slotStartMs = slotStart.getTime();
  const slotEndMs = slotEnd.getTime();
  const stepMs = 30 * 60 * 1000; // 30 minutes
  
  const intervals = availableSlots
    .map(s => {
      const start = new Date(s).getTime();
      return { start, end: start + stepMs };
    })
    .sort((a, b) => a.start - b.start);
    
  const merged: { start: number; end: number }[] = [];
  for (const interval of intervals) {
    if (merged.length === 0) {
      merged.push(interval);
    } else {
      const last = merged[merged.length - 1];
      if (interval.start <= last.end) {
        last.end = Math.max(last.end, interval.end);
      } else {
        merged.push(interval);
      }
    }
  }
  
  return merged.some(interval => interval.start <= slotStartMs && slotEndMs <= interval.end);
};

