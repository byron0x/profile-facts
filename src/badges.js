const catalog = [
  { id: 'first-task', name: 'First task', field: 'tasks', levels: [1], progress: true },
  { id: 'first-bug', name: 'First bug', field: 'findings', levels: [1], progress: true },
  { id: 'top-marks', name: 'Top marks', field: 'bestGrade', levels: [97, 99, 100] },
  { id: 'builder', name: 'Builder', field: 'tasks', levels: [10, 50, 100], progress: true },
  { id: 'bug-hunter', name: 'Bug hunter', field: 'findings', levels: [5, 25, 100], progress: true },
  { id: 'all-rounder', name: 'All-rounder', field: 'roleCount', levels: [3], progress: true },
  { id: 'guardian', name: 'Guardian', field: 'reports', levels: [1, 5, 20], progress: true },
  { id: 'on-a-roll', name: 'On a roll', field: 'streak', levels: [7, 30, 100], progress: true },
  { id: 'pioneer', name: 'Pioneer', field: 'earlyMember', levels: [1] },
  { id: 'factory-top-3', name: 'Factory top 3', field: 'factoryPlace', levels: [1, 2, 3] },
  { id: 'society-top-3', name: 'Society top 3', field: 'societyPlace', levels: [1, 2, 3] },
  { id: 'hub-voice', name: 'Hub voice', field: 'hubPlace', levels: [1, 2, 3] },
];

const priority = [
  'society-top-3', 'factory-top-3', 'hub-voice', 'top-marks', 'guardian', 'bug-hunter',
  'builder', 'on-a-roll', 'all-rounder', 'pioneer', 'first-bug', 'first-task',
];

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value) => typeof value === 'number';
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function measurements(facts) {
  if (!isRecord(facts)) throw new TypeError('Expected member facts');
  const counts = [facts.tasks, facts.findings, facts.reports, facts.streak];
  if (!counts.every(isNumber)) throw new TypeError('Expected numeric counts');
  if (!isRecord(facts.roles)) throw new TypeError('Expected roles');
  const { build, attack, verify, fix } = facts.roles;
  const roles = [build, attack, verify, fix];
  if (!roles.every(isNumber)) throw new TypeError('Expected numeric role counts');
  const { grades, factoryRank, societyRank, hubRank, pioneer } = facts;
  if (!Array.isArray(grades) || !grades.every(isNumber)) throw new TypeError('Expected numeric grades');
  const places = [factoryRank, societyRank, hubRank, pioneer];
  if (!places.every((p) => p === null || isNumber(p))) throw new TypeError('Expected numeric or null places');

  if (!counts.every(isCount) || !roles.every(isCount)) throw new RangeError('Invalid contribution count');
  if (grades.length > 10_000 || !grades.every((g) => Number.isInteger(g) && g >= 0 && g <= 100)) {
    throw new RangeError('Invalid grade list');
  }
  if (!places.every((p) => p === null || (Number.isSafeInteger(p) && p > 0))) throw new RangeError('Invalid place');

  const podium = (place) => place !== null && place <= 3 ? 4 - place : 0;
  return {
    tasks: facts.tasks, findings: facts.findings, reports: facts.reports, streak: facts.streak,
    bestGrade: Math.max(0, ...grades),
    roleCount: [build, attack, verify].filter((count) => count > 0).length,
    earlyMember: Number(pioneer !== null && pioneer <= 100),
    factoryPlace: podium(factoryRank), societyPlace: podium(societyRank), hubPlace: podium(hubRank),
  };
}

/** Return earned badges in catalog order, with progress toward the next count tier. */
export function earned(facts) {
  const values = measurements(facts);
  const result = [];
  for (const { id, name, field, levels, progress } of catalog) {
    const have = values[field];
    const reached = levels.filter((target) => have >= target).length;
    if (reached === 0) continue;
    const tier = levels.length === 1 ? 0 : reached;
    const next = progress && reached < levels.length ? { tier: tier + 1, need: levels[reached], have } : null;
    result.push({ id, name, tier, next });
  }
  return result;
}

/** Return the first threshold for each count-based badge the member has yet to earn. */
export function ahead(facts) {
  const values = measurements(facts);
  return catalog.filter(({ progress, levels, field }) => progress && values[field] < levels[0])
    .map(({ id, name, levels, field }) => ({ id, name, tier: levels.length === 1 ? 0 : 1,
      need: levels[0], have: values[field] }));
}

/** Select a passport card's badges by tier and then display priority. */
export function shown(badges, n = 2) {
  if (!Array.isArray(badges) || !isNumber(n)) throw new TypeError('Expected a badge list and numeric limit');
  for (const badge of badges) {
    if (!isRecord(badge) || typeof badge.id !== 'string' || !isNumber(badge.tier)) {
      throw new TypeError('Expected a badge id and numeric tier');
    }
  }
  if (badges.length > catalog.length) throw new RangeError('Too many badges');
  for (const { id, tier } of badges) {
    const definition = catalog.find((badge) => badge.id === id);
    if (!definition) throw new RangeError('Unknown badge');
    const tiered = definition.levels.length > 1;
    if (!Number.isInteger(tier) || (tiered ? tier < 1 || tier > 3 : tier !== 0)) {
      throw new RangeError('Invalid badge tier');
    }
  }
  const ids = new Set(badges.map(({ id }) => id));
  if (ids.size !== badges.length) throw new RangeError('Repeated badge');
  if (!Number.isInteger(n) || n < 0 || n > catalog.length) throw new RangeError('Invalid display limit');
  return badges.map(({ id, tier }) => ({ id, tier }))
    .sort((a, b) => Math.max(1, b.tier) - Math.max(1, a.tier) || priority.indexOf(a.id) - priority.indexOf(b.id))
    .slice(0, n);
}
