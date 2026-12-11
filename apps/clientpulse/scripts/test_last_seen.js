import { db } from '../lib/db.js';

// Test formatting function
function formatLastSeen(dateStr, timeZone = 'America/New_York') {
  if (!dateStr) return '—';
  let str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)) {
    str = str.replace(' ', 'T');
  }
  const d = new Date(str);
  if (isNaN(d.getTime())) return '—';

  // Format month, day, year, hour, minute
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });

  const parts = formatter.formatToParts(d);
  const month = parts.find(p => p.type === 'month')?.value || '';
  const day = parts.find(p => p.type === 'day')?.value || '';
  const year = parts.find(p => p.type === 'year')?.value || '';
  const hour = parts.find(p => p.type === 'hour')?.value || '';
  const minute = parts.find(p => p.type === 'minute')?.value || '00';
  const dayPeriod = parts.find(p => p.type === 'dayPeriod')?.value?.toUpperCase() || '';

  // If time is 00:00 (pure date)
  if (str.endsWith('00:00:00') || str.endsWith('00:00:00.000000') || !str.includes('T') && !str.includes(':')) {
    return `${month} ${day}, ${year}`;
  }

  const timeStr = minute === '00' ? `${hour}${dayPeriod}` : `${hour}:${minute} ${dayPeriod}`;
  return `${month} ${day}, ${year}, at around ${timeStr}`;
}

console.log('Test 1 (Alisa target):', formatLastSeen('2026-11-03T14:00:00'));
console.log('Test 2 (Alisa with min):', formatLastSeen('2026-11-03T14:15:00'));
console.log('Test 3 (Remy Thim):', formatLastSeen('2026-09-30T02:44:26.000Z'));
console.log('Test 4 (Alisa Hamilton pure date):', formatLastSeen('2026-07-25 00:00:00.000000'));
