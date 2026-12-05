const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HEADINGS = ['Today', 'Yesterday', 'This week', 'Earlier'];
const VERBS = new Map([['build', 'Built'], ['attack', 'Attacked'], ['verify', 'Verified'], ['fix', 'Fixed']]);
const TIME = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function timeInMs(text) {
  if (!TIME.test(text) || text < '1970') throw new RangeError('invalid UTC timestamp');
  const ms = Date.parse(text);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== text) throw new RangeError('invalid UTC timestamp');
  return ms;
}

function cleanTitle(title) {
  if (typeof title !== 'string') return '';
  const clean = title.replace(/\s+/gu, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/ +/g, ' ').trim();
  const points = [...clean];
  return points.length > 60 ? points.slice(0, 59).join('') + '\u2026' : clean;
}

function itemWords(event) {
  const { source, kind } = event;
  if (source === 'factory' && (kind === 'passed' || kind === 'found')) {
    const { task } = event;
    if (typeof task !== 'string' || !/^[A-Z][A-Z0-9]{0,9}-[A-Z0-9]{1,8}$/.test(task)) return null;
    const title = cleanTitle(event.title);
    if (!title) return null;
    if (kind === 'found') return { area: 'Factory', line: 'Found a bug in ' + task + ' of ' + title, amount: null };
    const verb = VERBS.get(event.role);
    return verb ? { area: 'Factory', line: verb + ' ' + task + ' in ' + title, amount: null } : null;
  }
  const claim = source === 'factory' && kind === 'claimed';
  if (!claim && !(source === 'earn' && (kind === 'bounty' || kind === 'referral'))) return null;
  const { amount } = event;
  if (!Number.isSafeInteger(amount) || amount < 1) return null;
  const formatted = String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (kind === 'referral') return { area: 'Earn', line: 'Earned ' + formatted + ' UBAI as a referral bonus', amount };
  const title = cleanTitle(event.title);
  if (!title) return null;
  return claim ? { area: 'Factory', line: 'Claimed ' + formatted + ' UBAI from ' + title, amount }
    : { area: 'Earn', line: 'Earned ' + formatted + ' UBAI for ' + title, amount };
}

function timeAgo(elapsed, at, now) {
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return Math.floor(elapsed / MINUTE) + ' min ago';
  if (elapsed < DAY) return Math.floor(elapsed / HOUR) + ' h ago';
  if (elapsed < 7 * DAY) return Math.floor(elapsed / DAY) + ' d ago';
  const year = at.slice(0, 4);
  const date = Number(at.slice(8, 10)) + ' ' + MONTHS[Number(at.slice(5, 7)) - 1];
  return year === now.slice(0, 4) ? date : date + ' ' + year;
}

/** Latest contributions with display text, relative times, and the count beyond the display limit. */
export function activity(events, options) {
  if (!Array.isArray(events) || !isRecord(options)) throw new TypeError('expected events and options');
  const { now, limit = 20 } = options;
  if (typeof now !== 'string' || typeof limit !== 'number') throw new TypeError('invalid feed options');
  if (events.length > 10_000) throw new RangeError('too many events');
  const nowMs = timeInMs(now);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('invalid limit');
  for (const event of events) {
    if (!isRecord(event) || typeof event.id !== 'string' || typeof event.at !== 'string') {
      throw new TypeError('invalid event fields');
    }
  }

  const items = [];
  const seen = new Set();
  for (const event of events) {
    const { id, at } = event;
    if (!/^[A-Za-z0-9:._-]{1,80}$/.test(id)) throw new RangeError('invalid event id');
    const elapsed = nowMs - timeInMs(at);
    if (seen.has(id)) continue;
    seen.add(id);
    if (elapsed < -MINUTE) continue;
    const words = itemWords(event);
    if (words) items.push({ id, at, ...words, ago: timeAgo(elapsed, at, now) });
  }
  items.sort((a, b) => {
    if (a.at !== b.at) return a.at > b.at ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return { items: items.slice(0, limit), more: Math.max(0, items.length - limit) };
}

/** Group by UTC calendar days, keeping the original items in their input order. */
export function byDay(items, now) {
  if (!Array.isArray(items) || typeof now !== 'string') throw new TypeError('expected items and a time');
  for (const item of items) {
    if (!isRecord(item) || typeof item.at !== 'string') throw new TypeError('item must have a time string');
  }
  if (items.length > 10_000) throw new RangeError('too many items');
  const today = Math.floor(timeInMs(now) / DAY);
  const groups = HEADINGS.map(title => ({ title, items: [] }));
  for (const item of items) {
    const days = today - Math.floor(timeInMs(item.at) / DAY);
    const index = days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3;
    groups[index].items.push(item);
  }
  return groups.filter(group => group.items.length > 0);
}
