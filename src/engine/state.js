// สร้างเซฟเริ่มต้น, อัปเกรดเวอร์ชันเซฟ, และตรวจความถูกต้องของเซฟทั้งเกม
import { C, CURRENT_VERSION, DIFFICULTIES, FORT, PLAYER_ORIGINS, TURN_PHASES } from './config.js';
import { mulberry32 } from './rng.js';

export { CURRENT_VERSION };

export function seasonIndex(S) {
  return (S.year - 1351) * 4 + S.q;
}

export function createDefaultVillages() {
  return FORT.vill.map(v => ({
    id: v.id,
    pop: v.pop,
    land: v.land,
    rice: v.rice,
    own: v.own,
    silver: v.silver,
    proud: Boolean(v.proud),
    trust: 0,
    held: 0,
    in: false,
    guard: 0,
    bySword: 0,
  }));
}

export function createDefaultFactions() {
  return {
    yuan: { born: true, alive: true, affinity: 50, men: 260, tired: 1, centralArmy: true, northArmy: true, chaghanAlive: true },
    fang: { born: true, alive: true, affinity: 40, men: 20, tired: 1 },
    tianwan: { born: false, alive: false, affinity: 40, men: 0, tired: 1, xuAlive: true, chenAlive: true },
    song: { born: false, alive: false, affinity: 40, men: 0, tired: 1, liuAlive: true },
    zhu: { born: false, alive: false, affinity: 40, men: 0, tired: 1 },
    zhou: { born: false, alive: false, affinity: 40, men: 0, tired: 1, submittedYuan: false },
    han: { born: false, alive: false, affinity: 30, men: 0, tired: 1 },
    xia: { born: false, alive: false, affinity: 40, men: 0, tired: 1 },
    li: { born: false, alive: false, affinity: 40, men: 0, tired: 1 },
    chen: { born: false, alive: false, affinity: 40, men: 0, tired: 1 },
  };
}

export function createDefaultWorld() {
  return {
    cities: {
      home: { own: 'us', age: 9 },
      yingzhou: { own: 'yuan', age: 9 },
      haozhou: { own: 'yuan', age: 9 },
      gaoyou: { own: 'yuan', age: 9 },
      jiqing: { own: 'yuan', age: 9, name: 'จี๋ชิ่ง' },
      pingjiang: { own: 'yuan', age: 9, name: 'ผิงเจียง' },
      dadu: { own: 'yuan', age: 9 },
    },
    modifiers: {
      ricePriceMult: 1,
      ricePriceUntil: -1,
      saltShortage: false,
      yuanNoReinforce: false,
      yuanWeakUntil: -1,
      northOpen: false,
      loyalEndingBonus: false,
    },
  };
}

export function createInitialState(seed = 1, opts = {}) {
  const numericSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 1;
  const r = mulberry32(numericSeed * 7919 + 13);
  const dry = r() < FORT.dry[0];
  const camp = 48 + Math.round(r() * 10);

  const difficulty = DIFFICULTIES.includes(opts.difficulty) ? opts.difficulty : 'normal';
  const rawFace = typeof opts.face === 'string' && opts.face ? opts.face : '';
  const gender =
    opts.gender === 'f' || opts.gender === 'm'
      ? opts.gender
      : rawFace.endsWith('-f')
        ? 'f'
        : 'm';
  const face = rawFace || (gender === 'f' ? 'hans-f' : 'hans-m');
  const originKey = opts.origin && PLAYER_ORIGINS[opts.origin] ? opts.origin : 'none';
  const origin = PLAYER_ORIGINS[originKey];
  const bonus = origin.initBonus || {};

  const playerName =
    typeof opts.playerName === 'string' && opts.playerName.trim()
      ? opts.playerName.trim()
      : 'เฉินอี้';
  const homeName =
    typeof opts.homeName === 'string' && opts.homeName.trim()
      ? opts.homeName.trim()
      : typeof opts.name === 'string' && opts.name.trim()
        ? opts.name.trim()
        : 'บ้านหินขาว';
  const startAge = Number.isFinite(Number(opts.age)) ? Math.max(18, Math.min(55, Math.floor(Number(opts.age)))) : 24;

  return {
    v: CURRENT_VERSION,
    seed: numericSeed,
    difficulty,
    act: 1,
    tier: 1,
    year: 1351,
    q: 0,
    done: 0,
    turnPhase: 'play',

    player: {
      name: playerName,
      gender,
      face,
      origin: originKey,
      age: startAge,
      scars: [],
      lookOverride: null,
      stats: { ...origin.baseStats },
      xp: { war: 0, admin: 0, trade: 0, diplo: 0 },
      rank: 'r1',
      path: 'neutral',
      milestones: [{ y: 1351, q: 0, text: `รับตำแหน่งนายด่านประจำ${homeName}` }],
      fledCount: 0,
      betrayedPact: 0,
      killedPrisoners: 0,
      tradedFang: false,
    },

    home: {
      name: homeName,
      civ: 590,
      hands: 265,
      men: 30,
      vet: 0,
      arms: bonus.arms || 0,
      away: 0,
      house: C.startHouse,
      store: 340,
      cap: 500,
      silver: 140 + (bonus.silver || 0),
      wood: 500,
      iron: 120,
      land: 3300,
      sown: 0,
      care: 1,
      tents: 0,
      jobs: { farm: 220, forest: 0, craft: 0, haul: 0, build: 0 },
      tax: 2,
      orders: C.orders,
      ordersMax: C.orders,
      hauled: 0,
      built: {},
      queue: [],
      heart: Math.min(100, 55 + (bonus.heart || 0)),
      fame: Math.min(100, 20 + (bonus.fame || 0)),
      dry,
      fortReachedAt: 0,
    },

    local: {
      quotaDue: C.quota,
      send: C.quota,
      sentQuota: 0,
      draftDue: C.draft,
      draft: C.draft,
      sentDraft: 0,
      rebelUnlocked: false,
      rebelDue: 0,
      sendR: 0,
      sentR: 0,
      rebelAffinity: 40,
      asked: false,
      camp,
      campSeen: false,
      campGone: false,
      campCleared: false,
      crowd: 0,
      refused: 0,
      foes: 0,
      strong: false,
      raided: false,
      lastRaid: null,
      villages: createDefaultVillages(),
    },

    officers: {
      nextId: 1,
      list: [],
    },

    factions: createDefaultFactions(),
    world: createDefaultWorld(),

    diplomacy: {
      lord: null,
      tributeStreak: {},
      truces: [],
      pacts: [],
      coalition: { active: false, target: null, seasons: 0, cooldownUntil: -1 },
      independenceUnlocked: false,
      declaredIndependent: false,
    },

    sandbox: {
      milestone1353Shown: false,
      continued: false,
    },

    events: {
      rumorsShown: [],
      fired: {},
      activeModal: null,
    },

    crisis: null,
    pendingBattles: [],
    activeBattle: null,
    lastReport: null,

    tutorial: {
      enabled: true,
      seen: [],
    },

    stats: {
      dead: 0,
      fled: 0,
      hungry: 0,
      given: 0,
      trained: 0,
      won: false,
      wonN: 0,
      lostN: 0,
      unpaid: 0,
      revolts: 0,
      usedTwoBooks: false,
      highTaxUsed: false,
      tookByForce: 0,
      joinedPeaceful: 0,
      closeWin: null,
      closeSide: null,
      helped: false,
      lostVillage: null,
      over: null,
    },

    log: [],
  };
}

function deepMergeDefaults(defaults, input) {
  if (input === undefined || input === null) return structuredClone(defaults);
  if (typeof defaults !== 'object' || Array.isArray(defaults)) return structuredClone(input);
  const out = structuredClone(defaults);
  for (const key of Object.keys(input)) {
    if (input[key] !== undefined) {
      if (
        defaults[key] !== null &&
        typeof defaults[key] === 'object' &&
        !Array.isArray(defaults[key]) &&
        input[key] !== null &&
        typeof input[key] === 'object' &&
        !Array.isArray(input[key])
      ) {
        out[key] = deepMergeDefaults(defaults[key], input[key]);
      } else {
        out[key] = structuredClone(input[key]);
      }
    }
  }
  return out;
}

// แปลงเซฟจาก v1 (ต้นแบบ rules.js/demo.js) หรือเติมค่ามาตรฐานให้เซฟ v2
export function migrateSave(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'invalid', state: null };
  }
  const version = raw.v;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: 'invalid', state: null };
  }
  if (version > CURRENT_VERSION) {
    return { ok: false, error: 'newer-version', version, state: null };
  }

  if (version === 1) {
    const base = createInitialState(raw.seed ?? 1);
    base.year = raw.year ?? 1351;
    base.q = raw.q ?? 0;
    base.done = raw.done ?? 0;
    base.player.rank = (raw.rank ?? 1) > 1 ? 'r2' : 'r1';

    base.home.civ = raw.civ ?? base.home.civ;
    base.home.hands = raw.hands ?? base.home.hands;
    base.home.men = raw.men ?? base.home.men;
    base.home.vet = raw.vet ?? 0;
    base.home.arms = raw.arms ?? 0;
    base.home.away = raw.away ?? 0;
    base.home.house = raw.house ?? base.home.house;
    base.home.store = raw.store ?? base.home.store;
    base.home.cap = raw.cap ?? base.home.cap;
    base.home.silver = raw.silver ?? base.home.silver;
    base.home.wood = raw.wood ?? base.home.wood;
    base.home.iron = raw.iron ?? base.home.iron;
    base.home.land = raw.land ?? base.home.land;
    base.home.sown = raw.sown ?? 0;
    base.home.care = raw.care ?? 1;
    base.home.tents = raw.tents ?? 0;
    if (raw.jobs) base.home.jobs = { ...base.home.jobs, ...raw.jobs };
    base.home.tax = raw.tax ?? 2;
    base.home.orders = raw.orders ?? C.orders;
    base.home.ordersMax = base.year >= 1352 ? FORT.orders : C.orders;
    base.home.hauled = raw.hauled ?? 0;
    base.home.built = raw.built ? { ...raw.built } : {};
    base.home.queue = Array.isArray(raw.queue) ? structuredClone(raw.queue) : [];
    base.home.heart = raw.heart ?? 55;
    base.home.fame = raw.fame ?? 20;
    base.home.dry = Boolean(raw.dry);

    base.factions.yuan.affinity = raw.court ?? 50;
    base.local.send = raw.send ?? C.quota;
    base.local.sentQuota = raw.sentQuota ?? 0;
    base.local.draft = raw.draft ?? C.draft;
    base.local.sentDraft = raw.sentDraft ?? 0;
    base.local.asked = Boolean(raw.asked);
    base.local.camp = raw.camp ?? base.local.camp;
    base.local.campSeen = Boolean(raw.campSeen);
    base.local.campGone = Boolean(raw.campGone);
    base.local.crowd = raw.crowd ?? 0;
    base.local.refused = raw.refused ?? 0;
    base.local.foes = raw.foes ?? 0;
    base.local.strong = Boolean(raw.strong);
    base.local.raided = Boolean(raw.raided);
    base.local.lastRaid = raw.lastRaid ? structuredClone(raw.lastRaid) : null;

    if (raw.crisis === 'refugee') {
      base.crisis = { on: 'refugee', n: base.local.crowd };
    }

    base.stats.dead = raw.dead ?? 0;
    base.stats.fled = raw.fled ?? 0;
    base.stats.hungry = raw.hungry ?? 0;
    base.stats.given = raw.given ?? 0;
    base.stats.trained = raw.trained ?? 0;
    base.stats.won = Boolean(raw.won);
    base.log = Array.isArray(raw.log) ? structuredClone(raw.log) : [];

    const check = validateSave(base);
    return check.ok
      ? { ok: true, migrated: true, fromVersion: 1, state: base }
      : { ok: false, error: 'validation-failed', issues: check.issues, state: null };
  }

  // version === 2 หรือ 3: เติมฟิลด์ที่อาจขาดโดยไม่ทับค่าเดิม
  const defaults = createInitialState(raw.seed ?? 1);
  const merged = deepMergeDefaults(defaults, raw);
  if (version === 2) {
    // เซฟ v2 เดิมเก็บชื่อหมู่บ้านไว้ใน player.name
    if (!raw.home?.name && raw.player?.name) {
      merged.home.name = raw.player.name;
      merged.player.name = 'เฉินอี้';
    }
    if (raw.local?.campGone && raw.year === 1351) {
      merged.local.campCleared = true;
    }
  }
  merged.v = CURRENT_VERSION;
  const check = validateSave(merged);
  return check.ok
    ? { ok: true, migrated: version < CURRENT_VERSION, fromVersion: version, state: merged }
    : { ok: false, error: 'validation-failed', issues: check.issues, state: null };
}

function scanValue(val, path, issues) {
  if (val === undefined) {
    issues.push(`${path}: undefined`);
    return;
  }
  if (typeof val === 'function') {
    issues.push(`${path}: function`);
    return;
  }
  if (typeof val === 'number' && !Number.isFinite(val)) {
    issues.push(`${path}: non-finite number (${val})`);
    return;
  }
  if (typeof val === 'string') {
    if (/<svg[\s>]/i.test(val)) {
      issues.push(`${path}: contains SVG markup`);
    }
    return;
  }
  if (val && typeof val === 'object') {
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        scanValue(val[i], `${path}[${i}]`, issues);
      }
    } else {
      for (const key of Object.keys(val)) {
        scanValue(val[key], `${path}.${key}`, issues);
      }
    }
  }
}

export function validateSave(S) {
  const issues = [];
  if (!S || typeof S !== 'object' || Array.isArray(S)) {
    return { ok: false, issues: ['root must be an object'] };
  }
  if (S.v !== CURRENT_VERSION) issues.push(`v must be ${CURRENT_VERSION}`);
  if (typeof S.seed !== 'number' || !Number.isFinite(S.seed)) issues.push('seed must be finite number');
  if (!DIFFICULTIES.includes(S.difficulty)) issues.push(`invalid difficulty: ${S.difficulty}`);
  if (!TURN_PHASES.includes(S.turnPhase)) issues.push(`invalid turnPhase: ${S.turnPhase}`);
  if (typeof S.year !== 'number' || S.year < 1351 || S.year > 1375) issues.push(`invalid year: ${S.year}`);
  if (typeof S.q !== 'number' || S.q < 0 || S.q > 3) issues.push(`invalid q: ${S.q}`);
  if (typeof S.done !== 'number' || S.done < 0) issues.push(`invalid done: ${S.done}`);

  const requiredSections = [
    'player',
    'home',
    'local',
    'officers',
    'factions',
    'world',
    'diplomacy',
    'events',
    'tutorial',
    'stats',
  ];
  for (const sec of requiredSections) {
    if (!S[sec] || typeof S[sec] !== 'object' || Array.isArray(S[sec])) {
      issues.push(`missing section: ${sec}`);
    }
  }
  if (!Array.isArray(S.pendingBattles)) issues.push('pendingBattles must be array');
  if (!Array.isArray(S.log)) issues.push('log must be array');

  if (S.local && !Array.isArray(S.local.villages)) {
    issues.push('local.villages must be array');
  }

  if (S.officers && Array.isArray(S.officers.list)) {
    for (let i = 0; i < S.officers.list.length; i++) {
      const o = S.officers.list[i];
      if (!o || typeof o.role !== 'string' || typeof o.seed !== 'number') {
        issues.push(`officers.list[${i}] must have string role and numeric seed`);
      }
      if ('svg' in o || 'face' in o) {
        issues.push(`officers.list[${i}] must not store svg or face spec`);
      }
    }
  }

  if (S.activeBattle !== null) {
    const ab = S.activeBattle;
    if (!ab || typeof ab !== 'object') {
      issues.push('activeBattle must be null or object');
    } else {
      if (typeof ab.where !== 'string') issues.push('activeBattle.where must be string');
      if (typeof ab.field !== 'string') issues.push('activeBattle.field must be string');
      if (!Array.isArray(ab.men) || ab.men.length !== 3) issues.push('activeBattle.men must be length-3 array');
      if (!Array.isArray(ab.ord) || ab.ord.length !== 3) issues.push('activeBattle.ord must be length-3 array');
      if (ab.engine !== null && (typeof ab.engine !== 'object' || !Array.isArray(ab.engine.sq))) {
        issues.push('activeBattle.engine must be null or valid War.Engine state');
      }
    }
  }

  scanValue(S, 'S', issues);
  return { ok: issues.length === 0, issues };
}

export function serializeSave(S) {
  const check = validateSave(S);
  if (!check.ok) {
    throw new Error(`Invalid save state: ${check.issues.join('; ')}`);
  }
  return JSON.stringify(S);
}

export function parseSave(jsonText) {
  let raw;
  try {
    raw = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, error: 'corrupt-json', message: err.message, state: null };
  }
  return migrateSave(raw);
}
