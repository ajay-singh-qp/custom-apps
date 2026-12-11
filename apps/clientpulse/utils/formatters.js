'use client';

// Standardized canonical regions
export const REGION_OPTIONS = ['US', 'Canada', 'EU Region', 'AMEA'];

export function normalizeRegionLabel(region, hint = '') {
  const raw = String(region || '').trim();
  const h = String(hint || '').toLowerCase();
  const isCanadianHint = /\.ca\b|\b(?:canada|canadian|ontario|quebec|toronto|vancouver|calgary|edmonton|montreal|ottawa|alberta|manitoba|saskatchewan|nova scotia|new brunswick|british columbia)\b/i.test(h);

  if (!raw) {
    if (isCanadianHint) return 'Canada';
    return '';
  }
  if (/^canada$/i.test(raw)) return 'Canada';
  if (/^us\s*(&|and)\s*canada$/i.test(raw) || /north america/i.test(raw)) {
    return isCanadianHint ? 'Canada' : 'US';
  }
  if (/^(us|usa|united states)$/i.test(raw)) return 'US';
  if (/^(eu|eu region|europe|emea)$/i.test(raw)) return 'EU Region';
  if (/^(amea|apac)$/i.test(raw)) return 'AMEA';
  return raw;
}

// Region to IANA Time Zone mapping
export const REGION_TIMEZONE_MAP = {
  'US': 'America/New_York',
  'Canada': 'America/Toronto',
  'EU Region': 'Europe/London',
  'AMEA': 'Asia/Kolkata',
  'US and Canada': 'America/New_York',
  'North America': 'America/New_York',
  'EU': 'Europe/London',
  'Europe': 'Europe/London',
  'UK': 'Europe/London',
  'APAC': 'Asia/Singapore',
  'India': 'Asia/Kolkata',
  'LATAM': 'America/Sao_Paulo',
};

export const TIMEZONE_OPTIONS = [
  { label: 'Auto (System / Browser)', value: 'AUTO' },
  { label: 'US / Canada (ET - New York)', value: 'America/New_York' },
  { label: 'US / Central (CT - Chicago)', value: 'America/Chicago' },
  { label: 'US / Mountain (MT - Denver)', value: 'America/Denver' },
  { label: 'US / Pacific (PT - Los Angeles)', value: 'America/Los_Angeles' },
  { label: 'EU / UK (GMT/BST - London)', value: 'Europe/London' },
  { label: 'EU / Central (CET - Paris/Berlin)', value: 'Europe/Berlin' },
  { label: 'India / AMEA (IST - Kolkata)', value: 'Asia/Kolkata' },
  { label: 'APAC (SGT - Singapore)', value: 'Asia/Singapore' },
  { label: 'APAC (JST - Tokyo)', value: 'Asia/Tokyo' },
  { label: 'Australia (AEST - Sydney)', value: 'Australia/Sydney' },
];

export function getUserTimeZone() {
  if (typeof window === 'undefined') return 'UTC';
  
  // 1. Explicit user timezone stored in localStorage
  const storedTz = localStorage.getItem('user_timezone');
  if (storedTz && storedTz !== 'AUTO') return storedTz;

  // 2. Region preference stored in localStorage
  const storedRegion = localStorage.getItem('user_region');
  if (storedRegion && REGION_TIMEZONE_MAP[storedRegion]) {
    return REGION_TIMEZONE_MAP[storedRegion];
  }

  // 3. Fallback to browser resolved timezone
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
  } catch {
    return 'America/New_York';
  }
}

export function setUserTimeZone(tz) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('user_timezone', tz);
    window.dispatchEvent(new Event('timezonechange'));
  }
}

export function setUserRegion(region) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('user_region', region);
    if (region && REGION_TIMEZONE_MAP[region]) {
      localStorage.setItem('user_timezone', REGION_TIMEZONE_MAP[region]);
    }
    window.dispatchEvent(new Event('timezonechange'));
  }
}

function parseDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;
  
  let str = String(dateStr).trim();
  // If format is like '2026-08-31 18:17:42.455000', normalize to ISO
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)) {
    str = str.replace(' ', 'T');
    // If no timezone offset, append Z if it was UTC timestamp from server
    if (!str.endsWith('Z') && !/[+-]\d{2}:\d{2}$/.test(str)) {
      str += 'Z';
    }
  }
  
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Universal DD Month YYYY Formatter
 * Formats any date strictly into DD Month YYYY according to the user's active timezone.
 * Example: '2026-08-31' -> '31 Aug 2026'
 */
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(dateStr, timeZone) {
  if (!dateStr) return '—';
  const str = String(dateStr).trim();
  if (str.startsWith('0001') || str.startsWith('0000')) return '—';
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T]00:00:00(?:\.0+)?Z?)?$/);
  if (dateOnlyMatch) {
    if (parseInt(dateOnlyMatch[1], 10) < 1970) return '—';
    const monthName = MONTH_NAMES[parseInt(dateOnlyMatch[2], 10) - 1] || dateOnlyMatch[2];
    const day = dateOnlyMatch[3].padStart(2, '0');
    return `${day} ${monthName} ${dateOnlyMatch[1]}`;
  }

  const d = parseDate(dateStr);
  if (!d || d.getFullYear() < 1970) return '—';

  const tz = timeZone || getUserTimeZone();
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(d);
    const day = parts.find(p => p.type === 'day')?.value || '';
    const month = parts.find(p => p.type === 'month')?.value || '';
    const year = parts.find(p => p.type === 'year')?.value || '';
    return `${day} ${month} ${year}`;
  } catch {
    const day = String(d.getUTCDate()).padStart(2, '0');
    const month = MONTH_NAMES[d.getUTCMonth()] || String(d.getUTCMonth() + 1).padStart(2, '0');
    const year = d.getUTCFullYear();
    return `${day} ${month} ${year}`;
  }
}

export function formatDateShort(dateStr, timeZone) {
  return formatDate(dateStr, timeZone);
}

/**
 * Conversational "Last Seen" Formatter for Contacts & Users
 * Formats user activity timestamps into friendly natural strings.
 * Examples:
 * - '2026-11-03 14:00:00' -> 'Nov 3, 2026, at around 2PM'
 * - '2026-11-03 14:15:00' -> 'Nov 3, 2026, at around 2:15 PM'
 * - '2026-07-25 00:00:00' -> '25 Jul 2026'
 */
export function formatLastSeen(dateStr, timeZone) {
  if (!dateStr) return '—';
  let str = String(dateStr).trim();

  // 1. Check if date only (YYYY-MM-DD or ending in 00:00:00...)
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T]00:00:00(?:\.0+)?Z?)?$/);
  if (dateOnlyMatch) {
    const [_, y, m, d] = dateOnlyMatch;
    const monthName = MONTH_NAMES[parseInt(m, 10) - 1] || m;
    return `${d} ${monthName} ${y}`;
  }

  // 2. Check if local/wall-clock datetime without timezone (e.g. '2026-11-03 14:00:00' or '2026-11-03T14:00:00')
  const localMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  let month, day, year, hour, minute, dayPeriod;

  if (localMatch) {
    const [_, y, m, d, h, min] = localMatch;
    month = MONTH_NAMES[parseInt(m, 10) - 1];
    day = parseInt(d, 10);
    year = y;
    let hNum = parseInt(h, 10);
    minute = parseInt(min, 10);
    dayPeriod = hNum >= 12 ? 'PM' : 'AM';
    hour = hNum % 12 || 12;
  } else {
    // 3. Absolute timestamp with timezone (e.g. ending with Z or +HH:MM)
    let parsedIso = str;
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(parsedIso)) {
      parsedIso = parsedIso.replace(' ', 'T');
    }
    const dt = new Date(parsedIso);
    if (isNaN(dt.getTime())) return '—';

    const tz = timeZone || (typeof window !== 'undefined' ? getUserTimeZone() : 'UTC');
    const options = {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: true,
    };
    if (tz && tz !== 'UTC') {
      try {
        options.timeZone = tz;
        new Intl.DateTimeFormat('en-US', options).format(dt);
      } catch {
        delete options.timeZone;
      }
    }

    const parts = new Intl.DateTimeFormat('en-US', options).formatToParts(dt);
    month = parts.find(p => p.type === 'month')?.value || '';
    day = parts.find(p => p.type === 'day')?.value || '';
    year = parts.find(p => p.type === 'year')?.value || '';
    hour = parseInt(parts.find(p => p.type === 'hour')?.value || '12', 10);
    minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0', 10);
    dayPeriod = (parts.find(p => p.type === 'dayPeriod')?.value || 'PM').toUpperCase();
  }

  // Friendly conversational rounding (15-min intervals)
  let timeStr = '';
  if (minute <= 7) {
    timeStr = `${hour}${dayPeriod}`;
  } else if (minute <= 22) {
    timeStr = `${hour}:15 ${dayPeriod}`;
  } else if (minute <= 37) {
    timeStr = `${hour}:30 ${dayPeriod}`;
  } else if (minute <= 52) {
    timeStr = `${hour}:45 ${dayPeriod}`;
  } else {
    // Round up to next hour
    if (hour === 11) {
      hour = 12;
      dayPeriod = dayPeriod === 'AM' ? 'PM' : 'AM';
    } else if (hour === 12) {
      hour = 1;
    } else {
      hour += 1;
    }
    timeStr = `${hour}${dayPeriod}`;
  }

  return `${String(day).padStart(2, '0')} ${month} ${year}, at around ${timeStr}`;
}

/**
 * Formats date and time: DD Month YYYY hh:mm AM/PM (Timezone)
 */
export function formatDateTime(dateStr, timeZone) {
  if (!dateStr) return '—';
  const d = parseDate(dateStr);
  if (!d || d.getFullYear() < 1970) return '—';

  const tz = timeZone || getUserTimeZone();
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    const parts = formatter.formatToParts(d);
    const day = parts.find(p => p.type === 'day')?.value || '';
    const month = parts.find(p => p.type === 'month')?.value || '';
    const year = parts.find(p => p.type === 'year')?.value || '';
    const hour = parts.find(p => p.type === 'hour')?.value || '';
    const minute = parts.find(p => p.type === 'minute')?.value || '';
    const dayPeriod = parts.find(p => p.type === 'dayPeriod')?.value?.toUpperCase() || '';
    return `${day} ${month} ${year} ${hour}:${minute} ${dayPeriod}`.trim();
  } catch {
    return formatDate(dateStr, timeZone);
  }
}

/**
 * Formats relative time with DD Month YYYY fallback
 */
export function relativeTime(dateStr, timeZone) {
  if (!dateStr) return '';
  const d = parseDate(dateStr);
  if (!d) return '';

  const now = new Date();
  const diffMs = now - d;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  // If within the last 7 days, show friendly relative time
  if (diffSec < 0) return formatDate(dateStr, timeZone);
  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;

  // For anything older than 7 days, show explicit DD Month YYYY
  return formatDate(dateStr, timeZone);
}

export function formatCurrency(value) {
  if (value == null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const d = parseDate(dateStr);
  if (!d) return null;
  const now = new Date();
  return Math.ceil((d - now) / (1000 * 60 * 60 * 24));
}

export function daysAgo(dateStr) {
  if (!dateStr) return null;
  const d = parseDate(dateStr);
  if (!d) return null;
  const now = new Date();
  return Math.floor((now - d) / (1000 * 60 * 60 * 24));
}

/**
 * Returns past-expiry metadata when an active, non-renewed client still has a past renewal_date.
 */
export function getPastExpiryInfo(client) {
  if (!client?.renewal_date) return { isPastExpiry: false, daysPast: 0, formattedDate: '—' };
  const isTerminal =
    ['Churned', 'Inactive'].includes(client.status) ||
    ['Renewed', 'Upgraded', 'Cancelled', 'Churned'].includes(client.renewal_status);
  const parsed = parseDate(client.renewal_date);
  if (!parsed || isTerminal) return { isPastExpiry: false, daysPast: 0, formattedDate: formatDate(client.renewal_date) };

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const expiryDay = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const daysPast = Math.floor((todayStart.getTime() - expiryDay.getTime()) / 86400000);
  return {
    isPastExpiry: daysPast > 0,
    daysPast: Math.max(0, daysPast),
    formattedDate: formatDate(client.renewal_date),
  };
}
