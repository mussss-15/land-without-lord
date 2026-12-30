// เตรียมกองทัพเข้า War.Engine และคำนวณผลศึก (ไม่แตะ DOM/window)
// ส่วนที่ 1 (ข้อ 2): กองทัพปี 1, รังโจร, โจรบุกปี 1, และ settleBattle ขั้นหมู่บ้าน

import { C, FORT, SEASON_KEYS } from './config.js';
import { addLog, cut, R, trimJobs } from './economy.js';
import { mulberry32 } from './rng.js';

export function frontUnit(S) {
  if (S.home.arms >= S.home.men * 0.6) {
    return S.home.built.barracks ? 'spear' : 'bamboo';
  }
  return 'fork';
}

export function backUnit(S) {
  return S.home.built.barracks ? 'hunter' : 'sling';
}

export function splitLanes(total) {
  const n = Math.max(0, R(total));
  return [0, 1, 2].map(i => Math.floor(n / 3) + (i < n % 3 ? 1 : 0));
}

// lanes = [คนแนวซ้าย, กลาง, ขวา]
export function army(S, lanes) {
  const v = R(S.home.vet);
  const f = frontUnit(S);
  const bk = backUnit(S);
  return lanes.flatMap((n, l) => {
    const m = Math.max(0, R(n));
    const b = Math.floor(m / 3);
    return [
      [f, m - b, l, 0, v],
      [bk, b, l, 1, v],
    ].filter(x => x[1] > 0);
  });
}

export function enemyScale(S) {
  return S.difficulty === 'easy' ? FORT.easyEnemyScale : 1;
}

export function foeCount(S) {
  return (S.local.campGone ? 0 : S.local.camp) + (S.local.foes > 5 ? S.local.foes : 0);
}

// กองโจรปี 1 (ตรงกับ game-kit/js/rules.js)
export function foe(S, where) {
  const r = mulberry32(S.seed * 31 + 5);
  const scale = enemyScale(S);
  const bandits = S.local.campGone ? 0 : R(S.local.camp * scale);
  const main = R(bandits * 0.75);
  const w = [r() + 0.7, r() + 0.7, r() + 0.7];
  const s = w[0] + w[1] + w[2];
  const out = [];
  const bow = Math.floor(r() * 3);

  if (bandits) {
    w.forEach((x, l) => out.push(['bandit', Math.max(1, R((main * x) / s)), l, 0, 0]));
    if (bandits - main > 0) {
      out.push(['banditbow', bandits - main, bow, 1, 0]);
    }
  }
  const starveFoes = R(S.local.foes * scale);
  if (where !== 'camp' && starveFoes > 5) {
    const ls = [0, 1, 2].filter(l => !bandits || l !== bow);
    ls.forEach(l => out.push(['starve', Math.max(1, R(starveFoes / ls.length)), l, bandits ? 1 : 0, 0]));
  }
  return out;
}

export function raidDueYear1(S) {
  return S.year === 1351 && S.q === 2 && !S.local.raided && foeCount(S) >= 12;
}

export function fieldForYear1(S, where) {
  if (where === 'camp') return 'forest';
  if (S.home.built.earthwall) return 'rampart';
  return S.home.built.fence ? 'stockade' : 'village';
}

export function createYear1BattleSpec(S, where) {
  const foeUnits = foe(S, where);
  const foeTotal = foeUnits.reduce((acc, u) => acc + u[1], 0);
  const menTotal = S.home.men;
  return {
    where,
    field: fieldForYear1(S, where),
    season: where === 'camp' ? SEASON_KEYS[S.q] : 'autumn',
    tier: 1,
    know: where === 'camp' ? Boolean(S.local.campSeen) : Boolean(S.home.built.tower),
    men: splitLanes(menTotal),
    ord: ['hold', 'hold', 'hold'],
    foe: foeUnits,
    foeTotal,
    targetVillageId: null,
    attacker: 'bandit',
    seed: S.seed * 3 + S.done + (where === 'raid' ? 1 : 0),
    maxRounds: 6,
  };
}

export function startBattleEngine(S, spec, warEngine = globalThis.War?.Engine, opts = {}) {
  if (!warEngine) {
    throw new Error('War.Engine is not loaded');
  }
  const armyUnits = army(S, spec.men);
  const engine = warEngine.start({
    army: armyUnits,
    foe: spec.foe,
    field: spec.field,
    tier: spec.tier ?? S.tier,
    season: spec.season ?? SEASON_KEYS[S.q],
    seed: spec.seed,
    max: spec.maxRounds ?? 6,
    gen: opts.gen ?? null,
    foeGen: opts.foeGen ?? null,
  });
  return {
    where: spec.where,
    field: spec.field,
    season: spec.season ?? SEASON_KEYS[S.q],
    know: Boolean(spec.know),
    ph: 0,
    men: [...spec.men],
    ord: [...spec.ord],
    targetVillageId: spec.targetVillageId ?? null,
    attacker: spec.attacker ?? 'bandit',
    foeTotal: spec.foeTotal ?? spec.foe.reduce((a, u) => a + u[1], 0),
    closeMode: spec.closeMode ?? null,
    closeGaveTo: spec.closeGaveTo ?? null,
    engine,
  };
}

export function settleBattle(S, battleSpec, res) {
  const where = typeof battleSpec === 'string' ? battleSpec : battleSpec.where;
  const foeTotal =
    typeof battleSpec === 'object' && battleSpec.foeTotal != null
      ? battleSpec.foeTotal
      : res.foe.reduce((a, x) => a + (x.start ?? x.dead), 0);

  const dead = res.us.reduce((a, x) => a + x.dead, 0);
  const kill = res.foe.reduce((a, x) => a + x.dead, 0);
  S.home.men = Math.max(0, S.home.men - dead);
  S.home.arms = Math.min(S.home.arms, S.home.men);
  S.stats.dead += dead;
  S.stats[res.win ? 'wonN' : 'lostN']++;

  const o = {
    where,
    win: Boolean(res.win),
    n: foeTotal,
    dead,
    kill,
    captured: res.captured || 0,
    loot: 0,
    killed: 0,
  };

  if (where === 'camp' || (where === 'raid' && S.year === 1351)) {
    if (res.win) {
      S.home.fame = cut(S.home.fame + 15, 0, 100);
      S.home.heart = cut(S.home.heart + 8, 0, 100);
      S.stats.won = true;
      S.home.hands += o.captured;
      S.home.civ += o.captured;
      if (where === 'camp') {
        S.local.campGone = true;
        S.home.silver += C.campLootSilver;
        o.silver = C.campLootSilver;
      } else {
        S.local.foes = 0;
      }
    } else if (where === 'raid') {
      const h = R(S.home.house * 0.14);
      const t = R(S.home.store * 0.4);
      S.home.house -= h;
      S.home.store -= t;
      o.loot = h + t;
      o.killed = R(S.home.civ * 0.02);
      S.home.civ = Math.max(0, S.home.civ - o.killed);
      S.home.hands = Math.max(0, S.home.hands - R(o.killed * 0.45));
      S.stats.dead += o.killed;
      S.home.heart = cut(S.home.heart - 14, 0, 100);
    }
    if (where === 'camp' && !res.win) {
      S.local.camp = Math.max(12, S.local.camp - kill);
    }
    if (where === 'raid') {
      S.local.raided = true;
      S.local.lastRaid = o;
    }
    trimJobs(S);
    addLog(S, where + (res.win ? '-won' : '-lost'), o);
    return o;
  }

  trimJobs(S);
  return o;
}
