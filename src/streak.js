const DAY_MS = 86_400_000;

function dayNumber(day) {
  const timestamp = day + 'T00:00:00.000Z';
  const milliseconds = Date.parse(timestamp);
  if (day.length !== 10 || !(milliseconds >= 0) || new Date(milliseconds).toISOString() !== timestamp) {
    throw new RangeError('Expected a UTC calendar day from 1970 through 9999');
  }
  return milliseconds / DAY_MS;
}

function dayString(number) {
  return new Date(number * DAY_MS).toISOString().slice(0, 10);
}

function contributions(days, today, weeks) {
  if (!Array.isArray(days) || typeof today !== 'string' || typeof weeks !== 'number') {
    throw new TypeError('Expected a list of days, a day string and a number of weeks');
  }
  for (const day of days) {
    if (typeof day !== 'string') throw new TypeError('Expected a day string');
  }
  if (days.length > 10_000 || !Number.isInteger(weeks) || weeks < 1 || weeks > 53) {
    throw new RangeError('Too many contributions or invalid number of weeks');
  }

  const end = dayNumber(today);
  const counts = new Map();
  for (const day of days) {
    const number = dayNumber(day);
    if (number <= end) counts.set(number, (counts.get(number) ?? 0) + 1);
  }
  return { end, counts };
}

/** Count consecutive distinct contribution days, retaining yesterday's streak for one day. */
export function streak(days, today) {
  const { end, counts } = contributions(days, today, 1);
  let last = null;
  let run = 0;
  let longest = 0;
  for (const day of [...counts.keys()].sort((a, b) => a - b)) {
    run = last !== null && day === last + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = day;
  }
  return {
    current: last !== null && last >= end - 1 ? run : 0,
    longest,
    active: last === end,
    last: last === null ? null : dayString(last),
  };
}

function heatLevel(count) {
  if (count < 2) return count;
  if (count < 4) return 2;
  if (count < 7) return 3;
  return 4;
}

/** Lay out contributions in UTC weeks, starting each column on Monday. */
export function heat(days, today, weeks = 12) {
  const { end, counts } = contributions(days, today, weeks);
  // Epoch day zero was Thursday, three days after Monday.
  const first = end - (end + 3) % 7 - (weeks - 1) * 7;
  let total = 0;
  let best = null;
  const columns = [];
  for (let week = 0; week < weeks; week += 1) {
    const column = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const number = first + week * 7 + weekday;
      if (number > end) {
        column.push(null);
        continue;
      }
      const day = dayString(number);
      const count = counts.get(number) ?? 0;
      column.push({ day, count, level: heatLevel(count) });
      total += count;
      if (count > (best?.count ?? 0)) best = { day, count };
    }
    columns.push(column);
  }
  return { columns, total, best };
}
