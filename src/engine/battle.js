// เตรียมกองทัพเข้า War.Engine, คำนวณผลศึกทุกแบบ (ปี 1 และ ปี 2-3), และศึกปิดองก์ 1 (ไม่แตะ DOM/window)

import { C, FACTION_NAMES, FORT, ROLE_BASE_STATS, SEASON_KEYS } from './config.js';
import { addLog, cut, deductUnitsProportional, payOrder, people, R, syncUnitsToMen, trimJobs } from './economy.js';
import { addPlayerXp, maybeGainBattleScar, recordMilestone, setPlayerStance } from './player.js';
import { mulberry32, r01 } from './rng.js';
import {
  absorbVillage,
  canForceVillage,
  clampVillageGuards,
  getVillage,
  homeMen,
  recallAllVillageGuards,
  villageEffectiveGuard,
  villageName,
} from './villages.js';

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

// โบนัสแม่ทัพเข้า War.Engine: เปิดเมื่อ tier >= 2 (รองรับนายทัพที่ประจำฐาน หรือประจำหมู่บ้านที่กำลังโดนบุก)
export function getActiveGeneralBonus(S, opts = {}) {
  if (opts.disableGen) return null;
  if (S.tier < 2) return null;
  const list = S.officers?.list || [];
  const loc = opts.targetVillageId || 'home';
  const candidates = list.filter(
    o =>
      o.status === 'active' &&
      (o.location === loc || (loc !== 'home' && o.location === 'home')) &&
      o.id !== opts.excludeOfficerId,
  );
  if (candidates.length === 0) return null;
  const officer =
    candidates.find(o => o.location === loc && o.specialty === 'combat') ||
    candidates.find(o => o.location === loc) ||
    candidates.find(o => o.specialty === 'combat') ||
    candidates[0];
  if (globalThis.Faces?.gen) {
    try {
      const gen = globalThis.Faces.gen(officer.role, officer.seed);
      return gen?.stats || null;
    } catch {
      // Fallback below if role is unrecognized
    }
  }
  return ROLE_BASE_STATS[officer.role] || null;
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
  return {
    where,
    field: fieldForYear1(S, where),
    season: where === 'camp' ? SEASON_KEYS[S.q] : 'autumn',
    tier: S.tier,
    know: where === 'camp' ? Boolean(S.local.campSeen) : Boolean(S.home.built.tower),
    men: splitLanes(S.home.men),
    ord: ['hold', 'hold', 'hold'],
    foe: foeUnits,
    foeTotal,
    targetVillageId: null,
    attacker: 'bandit',
    seed: where === 'raid' ? S.seed * 3 + 3 : S.seed * 3 + S.done,
    maxRounds: 6,
  };
}

// เตรียมศึกยึดหมู่บ้านด้วยกำลัง (ใช้ 1 คำสั่ง ปี 2+)
export function createForceVillageBattleSpec(S, id, warEngine = globalThis.War?.Engine) {
  const err = canForceVillage(S, id);
  if (err) return { ok: false, error: err, spec: null };
  if (!warEngine) throw new Error('War.Engine is not loaded');

  const v = getVillage(S, id);
  payOrder(S);
  const units = v.proud ? ['militia', 'fork', 'hunter'] : ['fork', 'hoe', 'sling'];
  const foeCountScaled = Math.max(1, R(v.own * enemyScale(S)));
  const foeUnits = warEngine.muster(units, foeCountScaled, S.seed + S.done);
  const menSend = R(homeMen(S) * 0.85);
  const spec = {
    where: 'village',
    field: v.proud ? 'siege1' : 'village',
    season: SEASON_KEYS[S.q],
    tier: S.tier,
    know: Boolean(S.home.built.tower),
    men: splitLanes(menSend),
    ord: ['hold', 'hold', 'hold'],
    foe: foeUnits,
    foeTotal: foeUnits.reduce((a, u) => a + u[1], 0),
    targetVillageId: v.id,
    attacker: 'village',
    seed: S.seed * 13 + S.done * 7 + 5,
    maxRounds: 6,
  };
  return { ok: true, error: '', spec };
}

// สร้างศึกเชิงรับปี 2+ (โจรใบไม้ร่วง / กองหาเสบียงใบไม้ผลิ) — เล็งหมู่บ้านโล่งก่อน 60%
function createHitBattleSpec(S, rawN, unitList, k, where, attacker, warEngine) {
  const doneNext = S.done + 1;
  const open = S.local.villages.filter(v => v.in && villageEffectiveGuard(S, v) < 1);
  const target =
    open.length > 0 && r01(S.seed, doneNext, k) < FORT.openVillageTargetChance
      ? open[Math.floor(r01(S.seed, doneNext, k + 1) * open.length)]
      : null;
  const scaled = Math.max(1, R(rawN * enemyScale(S)));
  const foeUnits = warEngine.muster(unitList, scaled, S.seed * 3 + doneNext + k);
  const menAvail = target ? R(homeMen(S) * 0.7) : homeMen(S);
  const field = target
    ? 'village'
    : S.home.built.earthwall
      ? 'rampart'
      : S.home.built.fence
        ? 'stockade'
        : 'village';

  return {
    where,
    field,
    season: SEASON_KEYS[S.q],
    tier: S.tier,
    know: Boolean(S.home.built.tower),
    men: splitLanes(menAvail),
    ord: ['hold', 'hold', 'hold'],
    foe: foeUnits,
    foeTotal: foeUnits.reduce((a, u) => a + u[1], 0),
    targetVillageId: target ? target.id : null,
    attacker,
    seed: S.seed * 13 + doneNext * 7 + k,
    maxRounds: 6,
  };
}

// สร้างคิวศึกเชิงรับประจำฤดู (ขั้นที่ 12 ใน PLAN.md)
export function buildSeasonalBattles(S, warEngine = globalThis.War?.Engine) {
  if (S.year === 1351) {
    if (raidDueYear1(S)) {
      return [createYear1BattleSpec(S, 'raid')];
    }
    return [];
  }

  if (!warEngine) throw new Error('War.Engine is not loaded');
  const y = Math.min(FORT.raid.length - 1, S.year - 1351);
  const list = [];

  if (S.q === 2 && people(S) > 0) {
    const n = FORT.raid[y] + people(S) * FORT.raidRich + S.local.foes;
    S.local.foes = 0;
    list.push(
      createHitBattleSpec(S, n, ['bandit', 'bandit', 'starve', 'banditbow', 'banditbow'], 21, 'raid', 'bandit', warEngine),
    );
  } else if (S.q === 0) {
    const n = FORT.raid[y] * FORT.forage + people(S) * FORT.raidRich;
    if (S.local.rebelAffinity < FORT.forageRebelBelow) {
      list.push(
        createHitBattleSpec(S, n, ['militia', 'fork', 'militia', 'hunter'], 31, 'forage', 'rebel', warEngine),
      );
    }
    if (S.factions.yuan.affinity < FORT.forageYuanBelow) {
      list.push(
        createHitBattleSpec(S, n, ['conscript', 'fork', 'conscript', 'hunter'], 41, 'forage', 'yuan', warEngine),
      );
    }
  }
  return list;
}

// ---------- ปิดองก์ 1: ใบสั่งสองทูต (ท้ายฤดูหนาว 1353 หลังเป็นป้อมแล้ว — ข้อตกลงที่ 7) ----------
export function createTwoEnvoysCrisis(S) {
  return {
    on: 'two-envoys',
    rice: R(S.home.store * FORT.close.rice),
    men: R(S.home.men * FORT.close.men),
  };
}

// คำนวณผลลัพธ์สดของใบสั่งสองทูต (ใช้ทั้งแสดงสดบนหน้าจอขณะเลื่อนแถบ และตอนยืนยันส่งจริง)
export function evaluateTwoEnvoys(S, offers = {}) {
  const askRice = S.crisis?.on === 'two-envoys' ? S.crisis.rice : R(S.home.store * FORT.close.rice);
  const askMen = S.crisis?.on === 'two-envoys' ? S.crisis.men : R(S.home.men * FORT.close.men);

  let yuanRice = cut(R(offers.yuanRice || 0), 0, Math.min(askRice, Math.floor(S.home.store)));
  let rebelRice = cut(R(offers.rebelRice || 0), 0, Math.min(askRice, Math.max(0, Math.floor(S.home.store) - yuanRice)));
  let yuanMen = cut(R(offers.yuanMen || 0), 0, Math.min(askMen, S.home.men));
  let rebelMen = cut(R(offers.rebelMen || 0), 0, Math.min(askMen, Math.max(0, S.home.men - yuanMen)));

  const scoreOf = (r, m) =>
    Math.min(1, 0.5 * (askRice > 0 ? r / askRice : 1) + 0.5 * (askMen > 0 ? m / askMen : 1));
  const scoreYuan = scoreOf(yuanRice, yuanMen);
  const scoreRebel = scoreOf(rebelRice, rebelMen);
  const best = Math.max(scoreYuan, scoreRebel);

  const thr = FORT.close.paidThreshold;
  const yuanAff = S.factions.yuan.affinity;
  const rebelAff = S.local.rebelAffinity;

  let mode;
  let attacker;
  let gaveTo = null;
  let scale;
  let helpMen = 0;
  let helpedBy = null;

  if (scoreYuan >= thr && scoreRebel >= thr) {
    // ครบทั้งคู่ (ข้อ ค): ความสนิททั้งคู่ตัน 55, ไม่มีคนช่วย, ฝ่ายสนิทน้อยกว่ายกมา 0.6x
    mode = 'both';
    scale = FORT.close.bothPaidScale;
    attacker = yuanAff < rebelAff ? 'yuan' : 'rebel';
  } else if (best >= thr) {
    // ฝ่ายเดียวได้ครบ: ฝ่ายที่ได้น้อยกว่ายกมา 1.0x, ฝ่ายที่ได้ครบและสนิท >= 65 ส่งช่วย 40 คน
    mode = 'one';
    scale = 1;
    gaveTo = scoreYuan >= thr ? 'yuan' : 'rebel';
    attacker = gaveTo === 'yuan' ? 'rebel' : 'yuan';
    const paidAff = gaveTo === 'yuan' ? yuanAff : rebelAff;
    if (paidAff >= FORT.close.helpAt) {
      helpMen = FORT.close.help;
      helpedBy = gaveTo;
    }
  } else {
    // ไม่มีฝ่ายไหนได้ครบ: ไม่มีคนช่วย, ฝ่ายที่ได้น้อยกว่ายกมา 1 + unpaidScale * (1 - best)
    mode = 'none';
    scale = 1 + FORT.close.unpaidScale * (1 - best);
    if (scoreYuan < scoreRebel) {
      attacker = 'yuan';
    } else if (scoreRebel < scoreYuan) {
      attacker = 'rebel';
    } else {
      attacker = yuanAff < rebelAff ? 'yuan' : 'rebel';
    }
  }

  const remainingStore = Math.max(0, S.home.store - yuanRice - rebelRice);
  const remainingMen = Math.max(0, S.home.men - yuanMen - rebelMen);
  const defenders = remainingMen + helpMen;
  const peopleAfter = S.home.civ + defenders;
  const baseFoe = FORT.close.foe + peopleAfter * FORT.close.rich;
  const foeTotal = Math.max(1, R(baseFoe * scale * enemyScale(S)));

  return {
    mode,
    askRice,
    askMen,
    offers: { yuanRice, yuanMen, rebelRice, rebelMen },
    scoreYuan,
    scoreRebel,
    best,
    attacker,
    gaveTo,
    scale,
    helpMen,
    helpedBy,
    remainingStore,
    remainingMen,
    defenders,
    foeTotal,
  };
}

export function resolveTwoEnvoys(S, offers = {}, warEngine = globalThis.War?.Engine) {
  if (!warEngine) throw new Error('War.Engine is not loaded');
  const ev = evaluateTwoEnvoys(S, offers);

  // 1. หักข้าวและทหาร
  S.home.store = Math.max(0, S.home.store - ev.offers.yuanRice - ev.offers.rebelRice);
  deductUnitsProportional(S, ev.offers.yuanMen + ev.offers.rebelMen);
  S.home.arms = Math.min(S.home.arms, S.home.men);

  // 2. เรียกทหารเฝ้าหมู่บ้านทั้งหมดกลับป้อมก่อนศึกปิดองก์ (ข้อ ข)
  recallAllVillageGuards(S);

  // 3. ปรับความสนิทและกำลังเสริมตามโหมด
  if (ev.mode === 'both') {
    S.factions.yuan.affinity = Math.min(S.factions.yuan.affinity, FORT.bothCap);
    S.local.rebelAffinity = Math.min(S.local.rebelAffinity, FORT.bothCap);
    S.stats.usedTwoBooks = true;
  }
  if (ev.helpMen > 0) {
    S.home.men += ev.helpMen;
    syncUnitsToMen(S);
    S.home.arms += ev.helpMen;
    S.stats.helped = true;
  }

  S.stats.closeSide = ev.gaveTo ?? ev.mode;
  S.crisis = null;

  const units =
    ev.attacker === 'rebel'
      ? ['militia', 'fork', 'militia', 'hunter']
      : ['conscript', 'fork', 'militia', 'hunter'];
  const foeUnits = warEngine.muster(units, ev.foeTotal, S.seed * 5);

  const spec = {
    where: 'close',
    field: 'rampart',
    season: 'winter',
    tier: S.tier,
    know: Boolean(S.home.built.tower),
    men: splitLanes(homeMen(S)),
    ord: ['hold', 'hold', 'hold'],
    foe: foeUnits,
    foeTotal: foeUnits.reduce((a, u) => a + u[1], 0),
    targetVillageId: null,
    attacker: ev.attacker,
    closeMode: ev.mode,
    closeGaveTo: ev.gaveTo,
    seed: S.seed * 13 + (S.done + 1) * 7 + 51,
    maxRounds: 6,
  };

  return { evaluation: ev, spec };
}

// 4 ทางเลือกกลยุทธ์สำหรับ climax-two-envoys (ซ่อนยอดทหารศัตรู โชว์เฉพาะต้นทุน + ทิศทางผลกระทบ)
export function getTwoEnvoysClimaxOptions(S) {
  const askRice =
    S.crisis?.on === 'two-envoys' && Number.isFinite(S.crisis.rice)
      ? S.crisis.rice
      : R(S.home.store * FORT.close.rice);
  const askMen =
    S.crisis?.on === 'two-envoys' && Number.isFinite(S.crisis.men)
      ? S.crisis.men
      : R(S.home.men * FORT.close.men);
  const flags = S.local?.storyFlags || {};
  const yuanAff = S.factions?.yuan?.affinity ?? 50;
  const rebelAff = S.local?.rebelAffinity ?? 40;
  const yuanLikelyHelp = yuanAff >= FORT.close.helpAt || flags.courtPatronage === 'accept-patronage';
  const rebelLikelyHelp =
    rebelAff >= FORT.close.helpAt || flags.rebelContact === 'friendly' || flags.rebelShelter === 'shelter';
  const stallRice = Math.min(Math.floor(S.home.store), R(askRice * 1.4));
  const stallSilver = 60;
  const N = x => R(x).toLocaleString('en');

  const canPayOne = S.home.store >= askRice && S.home.men >= askMen + C.minFightMen;
  const canStall = S.home.store >= stallRice && S.home.silver >= stallSilver;

  return {
    askRice,
    askMen,
    options: [
      {
        id: 'side-yuan',
        label: 'เปิดประตูส่งเสบียงและทหารหนุนราชสำนักหยวน',
        tone: 'cautious',
        costText: `ส่งข้าว ${N(askRice)} สือ · ทหาร ${N(askMen)} คน`,
        hint: yuanLikelyHelp
          ? 'ฝ่ายหยวนจดจำผลงานของท่านและพร้อมส่งกองหนุนมาช่วยตั้งรับ แต่ฝ่ายผ้าแดงจะยกทัพบุกป้อมทันที'
          : 'ยืนข้างราชสำนักหยวนเต็มตัว แต่หากความสัมพันธ์ที่ผ่านมาไม่สูงพอ อาจต้องต้านทัพผ้าแดงด้วยกำลังตัวเอง',
        disabled: !canPayOne,
        disabledReason: !canPayOne ? 'ข้าวในยุ้งหรือทหารในป้อมไม่พอแบ่งส่ง' : '',
      },
      {
        id: 'pact-rebel',
        label: 'จับมือฝ่ายโพกผ้าแดง ส่งเสบียงและกำลังร่วมแนวรบ',
        tone: 'bold',
        costText: `ส่งข้าว ${N(askRice)} สือ · ทหาร ${N(askMen)} คน`,
        hint: rebelLikelyHelp
          ? 'กลุ่มผ้าแดงรับรู้ไมตรีที่ผ่านมาและพร้อมส่งกำลังมาหนุนป้อม แต่ทัพหลวงหยวนจะบุกประชิดกำแพงทันที'
          : 'ประกาศหันหลังให้ราชสำนักหยวนอย่างเปิดเผย เตรียมรับศึกหนักจากทัพหลวงหน้ากำแพงดิน',
        disabled: !canPayOne,
        disabledReason: !canPayOne ? 'ข้าวในยุ้งหรือทหารในป้อมไม่พอแบ่งส่ง' : '',
      },
      {
        id: 'stall-both',
        label: 'ถ่วงเวลาทั้งสองทูต ส่งบรรณาการและเงินประวิงศึก',
        tone: 'cautious',
        costText: `จ่ายข้าว ${N(stallRice)} สือ · เงิน ${N(stallSilver)} ตำลึง`,
        hint: 'ไม่แบ่งทหารออกจากป้อมและลดแรงกระแทกของทัพที่บุกมาได้บางส่วน แต่ทั้งสองฝ่ายจะระแวงและไม่มีใครส่งคนมาช่วย',
        disabled: !canStall,
        disabledReason: !canStall
          ? `ต้องใช้ข้าว ${N(stallRice)} สือ และเงิน ${N(stallSilver)} ตำลึง`
          : '',
      },
      {
        id: 'stand-alone',
        label: 'ปฏิเสธทั้งสองทูต ชักธงอิสระตั้งรับด้วยกำลังตนเอง',
        tone: 'risk',
        costText: 'ไม่ส่งข้าวและไม่แบ่งทหาร (รักษาทัพเต็มร้อย)',
        hint: 'เก็บข้าวและทหารไว้ในกำแพงครบทุกนายเพื่อประกาศศักดิ์ศรีป้อมอิสระ แต่ฝ่ายที่ขุ่นเคืองกว่าจะระดมพลใหญ่เข้าตีเต็มกำลัง',
        disabled: false,
        disabledReason: '',
      },
    ],
  };
}

export function resolveTwoEnvoysChoice(S, optionId, warEngine = globalThis.War?.Engine) {
  if (!warEngine) throw new Error('War.Engine is not loaded');
  const view = getTwoEnvoysClimaxOptions(S);
  const picked = view.options.find(o => o.id === optionId && !o.disabled) || view.options[view.options.length - 1];
  const askRice = view.askRice;
  const askMen = view.askMen;
  const flags = S.local?.storyFlags || {};
  const yuanAff = S.factions?.yuan?.affinity ?? 50;
  const rebelAff = S.local?.rebelAffinity ?? 40;

  let mode = 'none';
  let gaveTo = null;
  let attacker = yuanAff < rebelAff ? 'yuan' : 'rebel';
  let scale = 1.22;
  let helpMen = 0;
  let helpedBy = null;

  if (picked.id === 'side-yuan') {
    mode = 'one';
    gaveTo = 'yuan';
    attacker = 'rebel';
    scale = 1.0;
    S.home.store = Math.max(0, S.home.store - askRice);
    deductUnitsProportional(S, askMen);
    S.factions.yuan.affinity = cut(S.factions.yuan.affinity + 10, 0, 100);
    S.local.rebelAffinity = cut(S.local.rebelAffinity - 15, 0, 100);
    if (S.player.stance === 'independent') setPlayerStance(S, 'court_aligned');
    if (yuanAff >= FORT.close.helpAt || flags.courtPatronage === 'accept-patronage') {
      helpMen = FORT.close.help;
      helpedBy = 'yuan';
    }
  } else if (picked.id === 'pact-rebel') {
    mode = 'one';
    gaveTo = 'rebel';
    attacker = 'yuan';
    scale = 1.0;
    S.home.store = Math.max(0, S.home.store - askRice);
    deductUnitsProportional(S, askMen);
    S.local.rebelAffinity = cut(S.local.rebelAffinity + 10, 0, 100);
    S.factions.yuan.affinity = cut(S.factions.yuan.affinity - 15, 0, 100);
    if (S.player.stance === 'independent') setPlayerStance(S, 'defiant');
    if (rebelAff >= FORT.close.helpAt || flags.rebelContact === 'friendly' || flags.rebelShelter === 'shelter') {
      helpMen = FORT.close.help;
      helpedBy = 'rebel';
    }
  } else if (picked.id === 'stall-both') {
    mode = 'both';
    gaveTo = null;
    attacker = yuanAff < rebelAff ? 'yuan' : 'rebel';
    scale = FORT.close.bothPaidScale;
    const stallRice = Math.min(Math.floor(S.home.store), R(askRice * 1.4));
    S.home.store = Math.max(0, S.home.store - stallRice);
    S.home.silver = Math.max(0, S.home.silver - 60);
    S.factions.yuan.affinity = Math.min(S.factions.yuan.affinity, FORT.bothCap);
    S.local.rebelAffinity = Math.min(S.local.rebelAffinity, FORT.bothCap);
    S.stats.usedTwoBooks = true;
  } else {
    // stand-alone: ชักธงอิสระตั้งรับเต็มกำลัง
    mode = 'none';
    gaveTo = null;
    attacker = yuanAff < rebelAff ? 'yuan' : 'rebel';
    scale = 1.22;
    S.home.fame = cut(S.home.fame + 6, 0, 100);
    S.home.heart = cut(S.home.heart + 5, 0, 100);
  }

  S.local.storyFlags ||= {};
  S.local.storyFlags.climaxChoice = picked.id;

  // เรียกทหารเฝ้าหมู่บ้านทั้งหมดกลับป้อมก่อนศึกใหญ่
  recallAllVillageGuards(S);

  if (helpMen > 0) {
    S.home.men += helpMen;
    syncUnitsToMen(S);
    S.home.arms += helpMen;
    S.stats.helped = true;
  }

  S.stats.closeSide = gaveTo ?? (picked.id === 'stand-alone' ? 'stand-alone' : mode);
  S.crisis = null;

  const peopleAfter = S.home.civ + S.home.men;
  const baseFoe = FORT.close.foe + peopleAfter * FORT.close.rich;
  const foeTotal = Math.max(1, R(baseFoe * scale * enemyScale(S)));

  const units =
    attacker === 'rebel'
      ? ['militia', 'fork', 'militia', 'hunter']
      : ['conscript', 'fork', 'militia', 'hunter'];
  const foeUnits = warEngine.muster(units, foeTotal, S.seed * 5);

  const spec = {
    where: 'close',
    field: 'rampart',
    season: 'winter',
    tier: S.tier,
    know: Boolean(S.home.built.tower),
    men: splitLanes(homeMen(S)),
    ord: ['hold', 'hold', 'hold'],
    foe: foeUnits,
    foeTotal: foeUnits.reduce((a, u) => a + u[1], 0),
    targetVillageId: null,
    attacker,
    closeMode: mode,
    closeGaveTo: gaveTo,
    seed: S.seed * 13 + (S.done + 1) * 7 + 51,
    maxRounds: 6,
  };

  return {
    evaluation: {
      optionId: picked.id,
      mode,
      attacker,
      gaveTo,
      scale,
      helpMen,
      helpedBy,
      foeTotal,
    },
    spec,
  };
}

export function startBattleEngine(S, spec, warEngine = globalThis.War?.Engine, opts = {}) {
  if (!warEngine) throw new Error('War.Engine is not loaded');
  const totalMen = spec.men.reduce((a, b) => a + b, 0);
  const gen =
    opts.gen !== undefined
      ? opts.gen
      : getActiveGeneralBonus(S, {
          disableGen: opts.disableGen,
          excludeOfficerId: spec.where === 'arrest' ? spec.officerId : null,
          targetVillageId: spec.targetVillageId || null,
        });

  const armyUnits = army(S, spec.men);
  const engine =
    totalMen >= C.minFightMen
      ? warEngine.start({
          army: armyUnits,
          foe: spec.foe,
          field: spec.field,
          tier: spec.tier ?? S.tier,
          season: spec.season ?? SEASON_KEYS[S.q],
          seed: spec.seed,
          max: spec.maxRounds ?? 6,
          gen,
          foeGen: opts.foeGen ?? null,
        })
      : {
          seed: spec.seed,
          round: 0,
          max: spec.maxRounds ?? 6,
          field: spec.field,
          season: spec.season ?? SEASON_KEYS[S.q],
          rain: false,
          tier: spec.tier ?? S.tier,
          gen: [gen, opts.foeGen ?? null],
          sq: [[], spec.foe.map((x, idx) => ({ id: 'f' + idx, u: x[0], men: x[1], max: x[1], start: x[1], lane: x[2], row: x[3], mor: 70, vet: x[4] || 0, out: 0 }))],
          used: {},
          log: [],
          over: { win: false, why: 'คนเฝ้าไม่พอตั้งแนว' },
        };

  return {
    where: spec.where,
    field: spec.field,
    season: spec.season ?? SEASON_KEYS[S.q],
    know: Boolean(spec.know),
    ph: engine.over ? 3 : 0,
    men: [...spec.men],
    ord: [...spec.ord],
    laneBranch: Array.isArray(spec.laneBranch) ? [...spec.laneBranch] : ['spear', 'spear', 'spear'],
    laneRanged: Array.isArray(spec.laneRanged)
      ? [...spec.laneRanged]
      : spec.men.map(n => Math.floor(Math.max(0, R(n)) / 3)),
    trickUsed: false,
    p2Trick: null,
    targetVillageId: spec.targetVillageId ?? null,
    attacker: spec.attacker ?? 'bandit',
    foeTotal: spec.foeTotal ?? spec.foe.reduce((a, u) => a + u[1], 0),
    closeMode: spec.closeMode ?? null,
    closeGaveTo: spec.closeGaveTo ?? null,
    officerId: spec.officerId ?? null,
    engine,
  };
}

// ตัดสินผลศึกทุกประเภทในที่เดียว (camp, raid, village, forage, close, arrest)
export function settleBattle(S, battleSpec, res) {
  const spec = typeof battleSpec === 'string' ? { where: battleSpec } : battleSpec;
  const where = spec.where;
  const foeTotal =
    spec.foeTotal != null
      ? spec.foeTotal
      : (res.foe || []).reduce((a, x) => a + (x.start ?? x.dead), 0);

  const menBefore = Math.max(1, S.home.men);
  const dead = (res.us || []).reduce((a, x) => a + x.dead, 0);
  const kill = (res.foe || []).reduce((a, x) => a + x.dead, 0);
  deductUnitsProportional(S, dead);
  S.home.arms = Math.min(S.home.arms, S.home.men);
  S.stats.dead += dead;
  S.stats[res.win ? 'wonN' : 'lostN']++;
  clampVillageGuards(S);
  if (res.win) addPlayerXp(S, 'war', 1);
  maybeGainBattleScar(S, dead, menBefore, Boolean(res.win));

  const o = {
    where,
    win: Boolean(res.win),
    n: foeTotal,
    dead,
    kill,
    captured: res.captured || 0,
    loot: 0,
    killed: 0,
    village: spec.targetVillageId ? villageName(spec.targetVillageId) : null,
    attacker: spec.attacker || 'bandit',
    faction: FACTION_NAMES[spec.attacker] || spec.attacker || '',
  };

  // ปี 1: camp หรือ raid ปี 1351
  if (where === 'camp' || (where === 'raid' && S.year === 1351)) {
    if (res.win) {
      S.home.fame = cut(S.home.fame + 15, 0, 100);
      S.home.heart = cut(S.home.heart + 8, 0, 100);
      S.stats.won = true;
      S.home.hands += o.captured;
      S.home.civ += o.captured;
      if (where === 'camp') {
        S.local.campGone = true;
        S.local.campCleared = true;
        S.home.silver += C.campLootSilver;
        o.silver = C.campLootSilver;
        recordMilestone(S, 'นำกำลังขึ้นเขากวาดล้างรังโจรสำเร็จ');
      } else {
        S.local.foes = 0;
      }
    } else if (where === 'raid') {
      const h = R(S.home.house * 0.14);
      const t = R(S.home.store * 0.4);
      S.home.house = Math.max(0, S.home.house - h);
      S.home.store = Math.max(0, S.home.store - t);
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

  // ยึดหมู่บ้านด้วยกำลัง
  if (where === 'village') {
    const v = getVillage(S, spec.targetVillageId);
    if (v) {
      if (res.win) {
        v.trust = FORT.join;
        absorbVillage(S, v, true);
        addLog(S, 'taken', { village: villageName(v.id), dead });
      } else {
        v.trust = Math.max(-1, v.trust - 1);
        addLog(S, 'take-failed', { village: villageName(v.id), dead });
      }
    }
    trimJobs(S);
    return o;
  }

  // โจรปล้นปี 2+ หรือกองหาเสบียงของฝ่ายที่โกรธ
  if (where === 'raid' || where === 'forage') {
    const target = spec.targetVillageId ? getVillage(S, spec.targetVillageId) : null;
    if (res.win) {
      S.home.fame = cut(S.home.fame + 8, 0, 100);
      S.home.heart = cut(S.home.heart + 5, 0, 100);
      S.stats.won = true;
      S.home.civ += o.captured;
      S.home.hands += o.captured;
    } else if (target) {
      const k2 = R(target.pop * 0.06);
      const h = R(S.home.house * 0.1);
      S.home.civ = Math.max(0, S.home.civ - k2);
      S.home.hands = Math.max(0, S.home.hands - R(k2 * 0.45));
      S.stats.dead += k2;
      S.home.house = Math.max(0, S.home.house - h);
      S.home.heart = cut(S.home.heart - 9, 0, 100);
      o.killed = k2;
      o.loot = h;
    } else {
      const h = R(S.home.house * 0.14);
      const s = R(S.home.store * 0.4);
      const k2 = R(S.home.civ * 0.02);
      S.home.house = Math.max(0, S.home.house - h);
      S.home.store = Math.max(0, S.home.store - s);
      S.home.civ = Math.max(0, S.home.civ - k2);
      S.home.hands = Math.max(0, S.home.hands - R(k2 * 0.45));
      S.stats.dead += k2;
      S.home.heart = cut(S.home.heart - 14, 0, 100);
      o.killed = k2;
      o.loot = h + s;
    }

    if (where === 'forage') {
      if (spec.attacker === 'rebel') {
        S.local.rebelAffinity = cut(S.local.rebelAffinity + (res.win ? 12 : 6), 0, 100);
      } else if (spec.attacker === 'yuan') {
        S.factions.yuan.affinity = cut(S.factions.yuan.affinity + 8, 0, 100);
      }
      if (!res.win && target) {
        addLog(S, 'village-hit', { village: villageName(target.id), killed: o.killed });
      }
      addLog(S, res.win ? 'forage-won' : 'forage-lost', { faction: o.faction });
    } else {
      S.local.raided = true;
      S.local.lastRaid = o;
      if (res.win) {
        addLog(S, 'raid-won', { n: o.n, dead: o.dead, kill: o.kill });
      } else if (target) {
        addLog(S, 'village-hit', { village: villageName(target.id), killed: o.killed });
      } else {
        addLog(S, 'raid-lost', { loot: o.loot, killed: o.killed, dead: o.dead });
      }
    }

    trimJobs(S);
    return o;
  }

  // ศึกใหญ่ปลายปี 1353 (สองทูต)
  if (where === 'close') {
    const mode = spec.closeMode || 'one';
    const gaveToKey = spec.closeGaveTo || (spec.attacker === 'yuan' ? 'rebel' : 'yuan');
    const gaveFaction = FACTION_NAMES[gaveToKey] || gaveToKey;
    S.stats.closeWin = Boolean(res.win);

    if (res.win) {
      S.home.fame = cut(S.home.fame + 15, 0, 100);
      S.home.heart = cut(S.home.heart + 8, 0, 100);
      S.home.civ += o.captured;
      S.home.hands += o.captured;
      recordMilestone(S, `ยืนหยัดต้านทัพฝ่าย${o.faction}ไว้ได้ในพายุปี 1353`);
      if (mode === 'both') {
        addLog(S, 'close-won-both', { dead });
      } else if (mode === 'none') {
        addLog(S, 'close-won-none', { dead });
      } else {
        addLog(S, 'close-won', { faction: gaveFaction, dead });
      }
    } else {
      // แพ้ศึกปลายปี 1353: ไม่จบเกม — เสียครึ่งยุ้ง, เสียหมู่บ้านเข้าร่วมที่คนน้อยที่สุด 1 แห่ง (ถ้ามี), ตั้ง lord
      S.home.store = R(S.home.store * 0.5);
      const joined = S.local.villages.filter(v => v.in).sort((a, b) => a.pop - b.pop);
      const lostV = joined[0] || null;
      if (lostV) {
        lostV.in = false;
        lostV.guard = 0;
        lostV.bySword = 0;
        lostV.trust = 0;
        const p = Math.min(lostV.pop, S.home.civ * 0.5);
        S.home.civ = Math.max(0, S.home.civ - p);
        S.home.hands = Math.max(0, S.home.hands - R(p * 0.45));
        S.home.land = Math.max(0, S.home.land - lostV.land);
        S.home.sown = Math.min(S.home.sown, S.home.land);
        S.stats.lostVillage = lostV.id;
        o.lostVillage = villageName(lostV.id);
      }
      S.diplomacy.lord = spec.attacker;
      recordMilestone(S, `พ่ายศึกปลายปี 1353 ต้องยอมอ่อนน้อมต่อฝ่าย${o.faction}`);

      if (mode === 'one') {
        if (lostV) {
          addLog(S, 'close-lost', { faction: gaveFaction, village: villageName(lostV.id) });
        } else {
          addLog(S, 'close-lost-bare', { faction: gaveFaction });
        }
      } else if (mode === 'both') {
        addLog(S, 'close-lost-both', {});
        if (lostV) addLog(S, 'lost-village', { village: villageName(lostV.id) });
      } else {
        addLog(S, 'close-lost-none', {});
        if (lostV) addLog(S, 'lost-village', { village: villageName(lostV.id) });
      }
    }

    trimJobs(S);
    return o;
  }

  // จับนายทัพแล้วสู้
  if (where === 'arrest') {
    o.officerId = spec.officerId ?? null;
    const off = (S.officers?.list || []).find(x => x.id === spec.officerId);
    if (off) {
      if (res.win) {
        off.status = 'arrested';
        off.omen.active = false;
        off.omen.left = 0;
      } else {
        off.status = 'left';
        off.lastSayKey = 'leave';
      }
    }
    trimJobs(S);
    return o;
  }

  trimJobs(S);
  return o;
}

// เตรียมศึกจับกุมนายทัพที่ขัดขืน (เรียกหลัง arrestOfficer คืน resisted: true)
export function createArrestBattleSpec(S, officer, warEngine = globalThis.War?.Engine) {
  if (!warEngine) throw new Error('War.Engine is not loaded');
  const rebels = Math.max(12, R(Math.min(officer.men || 30, S.home.men * 0.45) * enemyScale(S)));
  const loyalMen = Math.max(C.minFightMen, homeMen(S) - Math.min(R(rebels * 0.5), Math.max(0, homeMen(S) - C.minFightMen)));
  const foeUnits = warEngine.muster(
    S.home.built.barracks ? ['spear', 'militia', 'hunter'] : ['bamboo', 'fork', 'sling'],
    rebels,
    S.seed * 7 + officer.id * 19 + S.done,
  );
  return {
    where: 'arrest',
    field: S.home.built.earthwall ? 'rampart' : 'village',
    season: SEASON_KEYS[S.q],
    tier: S.tier,
    know: true,
    men: splitLanes(loyalMen),
    ord: ['hold', 'hold', 'hold'],
    foe: foeUnits,
    foeTotal: foeUnits.reduce((a, u) => a + u[1], 0),
    targetVillageId: null,
    attacker: 'bandit',
    officerId: officer.id,
    seed: S.seed * 19 + S.done * 11 + officer.id,
    maxRounds: 6,
  };
}
