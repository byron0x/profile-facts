const NAME = /^[a-z0-9_]{3,20}$/;
const UTC_TIME = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isTime(text) {
  if (!UTC_TIME.test(text) || text < '1970') return false;
  const date = new Date(text);
  return Number.isFinite(date.getTime()) && date.toISOString() === text;
}

// Both agent keys and their display spellings use count, recency and code-unit order, in that order.
function compareUsage(a, b) {
  if (a.count !== b.count) return b.count - a.count;
  if (a.latest !== b.latest) return a.latest > b.latest ? -1 : 1;
  if (a.key === b.key) return 0;
  return a.key < b.key ? -1 : 1;
}

function countUse(map, key, at) {
  let usage = map.get(key);
  if (!usage) {
    usage = { key, count: 0, latest: at };
    map.set(key, usage);
  }
  usage.count++;
  if (at > usage.latest) usage.latest = at;
  return usage;
}

/** Combine spellings of an agent and report the two most-used models. */
export function agentOfChoice(tasks) {
  if (!Array.isArray(tasks)) throw new TypeError('tasks must be a list');
  if (tasks.length > 10000) throw new RangeError('too many tasks');
  for (const task of tasks) {
    if (!isRecord(task) || typeof task.status !== 'string' || typeof task.at !== 'string'
      || (task.model !== null && typeof task.model !== 'string')) throw new TypeError('invalid task fields');
  }

  let total = 0;
  const agents = new Map();
  for (const { status, model, at } of tasks) {
    if (!isTime(at)) throw new RangeError('invalid task time');
    if (status !== 'accepted' || model === null) continue;
    const name = model.replace(/[ \t]+/g, ' ').replace(/^ | $/g, '');
    if (name.length > 40 || /[^ -~]/.test(name)) continue;
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!key) continue;
    const agent = countUse(agents, key, at);
    agent.spellings ??= new Map();
    countUse(agent.spellings, name, at);
    total++;
  }

  const [first, second] = [...agents.values()].sort(compareUsage);
  function summarize(agent) {
    if (!agent) return null;
    const [spelling] = [...agent.spellings.values()].sort(compareUsage);
    return { key: agent.key, name: spelling.key, tasks: agent.count, percent: Math.floor(agent.count * 100 / total) };
  }
  return { total, agents: agents.size, first: summarize(first), second: summarize(second) };
}

/** Report a member's shared rank and the closest higher-scoring member on the board. */
export function standing(rows, who) {
  if (!Array.isArray(rows) || typeof who !== 'string') throw new TypeError('expected rows and a member name');
  if (rows.length > 10000 || !NAME.test(who)) throw new RangeError('invalid board size or member name');
  for (const row of rows) {
    if (!isRecord(row) || typeof row.who !== 'string' || typeof row.total !== 'number') {
      throw new TypeError('invalid row fields');
    }
  }
  for (const row of rows) {
    if (!NAME.test(row.who) || !Number.isSafeInteger(row.total) || row.total < 0) throw new RangeError('invalid row');
  }
  const totals = new Map();
  for (const row of rows) {
    if (totals.has(row.who)) throw new RangeError('duplicate member');
    totals.set(row.who, row.total);
  }
  if (!totals.has(who)) return null;

  const score = totals.get(who);
  let rank = 1;
  let tied = 0;
  let ahead = null;
  for (const [name, total] of totals) {
    if (total === score && name !== who) tied++;
    if (total <= score) continue;
    rank++;
    const gap = total - score;
    if (ahead === null || gap < ahead.gap || (gap === ahead.gap && name < ahead.who)) ahead = { who: name, gap };
  }
  const of = rows.length;
  return { rank, of, tied, top3: rank <= 3, percent: Math.ceil(rank * 100 / of), ahead };
}
