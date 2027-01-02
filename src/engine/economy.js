// แกนเศรษฐกิจและคำสั่งบริหารพื้นฐาน (ไม่แตะ DOM/window ใช้ได้ทั้ง Node และเบราว์เซอร์)
// ใช้ months() ตัวเดียวกับทั้งการคาดการณ์บนแถบบน ปฏิทิน 12 เดือน และคิดผลจริงตอนปิดฤดู

import { BUILDINGS, C, EVENT_MODIFIERS, FORT, LOAD, UNIT_BRANCHES, UNIT_BRANCH_IDS, WORDS } from './config.js';
import {
  addPlayerXp,
  playerBuildMultiplier,
  playerRecruitHeartScale,
  playerTradeModifier,
  playerTrainGain,
  recordMilestone,
} from './player.js';
import { normalizeUnitsObject, seasonIndex } from './state.js';

export const R = Math.round;
export const cut = (x, a, b) => Math.max(a, Math.min(b, x));

export function activeFirewoodMult(S) {
  const m = S?.world?.modifiers;
  if (!m || !Number.isFinite(m.firewoodMult) || m.firewoodMult <= 0) return 1;
  if (m.firewoodMultUntil >= 0 && seasonIndex(S) <= m.firewoodMultUntil) {
    return m.firewoodMult;
  }
  return 1;
}

export function activeLocustMult(S) {
  const m = S?.world?.modifiers;
  if (!m || !Number.isFinite(m.locustMult) || m.locustMult <= 0) return 1;
  if (m.locustMultUntil >= 0 && seasonIndex(S) <= m.locustMultUntil) {
    return m.locustMult;
  }
  return 1;
}

// คืนรหัสยูนิตใน game-kit/js/war.js ตามสายและขั้นฐานที่มั่น (INV-WAR-2: เดโม่ตัน t3 เท่านั้น)
export function branchTierUnit(S, branch = 'spear') {
  const b = UNIT_BRANCH_IDS.includes(branch) ? branch : 'spear';
  const hasArms = (S?.home?.arms || 0) >= (S?.home?.men || 0) * 0.6;
  const hasBarracks = Boolean(S?.home?.built?.barracks);
  const hasSmith = Boolean(S?.home?.built?.smith);
  const tier = S?.tier || 1;
  const year = S?.year || 1351;

  if (b === 'spear') {
    if (!hasArms) return 'fork';
    return hasBarracks ? 'spear' : 'bamboo';
  }
  if (b === 'sword') {
    // INV-WAR-2: ห้ามข้ามไปใช้ 'sword' (t4) — ใช้ 'rattan' (t3)
    if (!hasArms) return 'cleaver';
    return hasBarracks ? 'rattan' : 'militia';
  }
  if (b === 'ranged') {
    if (tier >= 3 && hasBarracks) return 'archer';
    return hasBarracks ? 'hunter' : 'sling';
  }
  // b === 'cav'
  if (tier >= 3 && hasBarracks) return 'light';
  if (year >= 1352 && hasSmith) return 'scout';
  return 'donkey';
}

export function branchTierName(S, branch = 'spear') {
  const b = UNIT_BRANCH_IDS.includes(branch) ? branch : 'spear';
  const unitId = branchTierUnit(S, b);
  return UNIT_BRANCHES[b]?.tierNames?.[unitId] || unitId;
}

export function branchExtraSilver(S, branch = 'spear') {
  if (branch !== 'cav') return 0;
  return (S?.year || 1351) === 1351 ? UNIT_BRANCHES.cav.extraSilverY1 : UNIT_BRANCHES.cav.extraSilver;
}

export function branchIronCost(S, branch = 'spear') {
  if (branch !== 'sword') return 0;
  return S?.home?.built?.smith ? UNIT_BRANCHES.sword.ironPerManWithSmith : 0;
}

// คำนวณจำนวนกองม้าสูงสุดที่เพิ่มได้โดยไม่เกิน 25% ของทหารทั้งหมด (curCav + k <= floor((curMen + k) * 0.25))
export function cavAddMax(S) {
  const units = S?.home?.units || { spear: S?.home?.men || 0, sword: 0, ranged: 0, cav: 0 };
  const curCav = Math.max(0, R(units.cav || 0));
  const curMen = Math.max(0, R(S?.home?.men || 0));
  let k = Math.max(0, Math.floor((curMen - 4 * curCav) / 3));
  while (k > 0 && curCav + k > Math.floor((curMen + k) * UNIT_BRANCHES.cav.maxShare)) {
    k--;
  }
  return k;
}

// รักษา invariant: sum(S.home.units) === Math.round(S.home.men) เสมอ
export function syncUnitsToMen(S) {
  if (!S?.home) return { spear: 0, sword: 0, ranged: 0, cav: 0 };
  S.home.men = Math.max(0, R(S.home.men || 0));
  S.home.units = normalizeUnitsObject(S.home.units, S.home.men);
  return S.home.units;
}

// หักกำลังพลตามสัดส่วน (ใช้เฉพาะการสูญเสียนอกศึก: อดข้าว / ขาดเบี้ยหวัด / ส่งทูต)
export function deductUnitsProportional(S, loss) {
  if (!S?.home) return { spear: 0, sword: 0, ranged: 0, cav: 0 };
  const units = syncUnitsToMen(S);
  const total = UNIT_BRANCH_IDS.reduce((acc, k) => acc + units[k], 0);
  const remove = cut(R(loss || 0), 0, total);
  const removed = { spear: 0, sword: 0, ranged: 0, cav: 0 };
  if (remove <= 0 || total <= 0) return removed;

  let taken = 0;
  for (const k of UNIT_BRANCH_IDS) {
    const share = Math.min(units[k], Math.floor((units[k] * remove) / total));
    units[k] -= share;
    removed[k] += share;
    taken += share;
  }
  let rem = remove - taken;
  while (rem > 0) {
    // หักเศษจากสายที่มีคนมากที่สุดก่อน
    let best = null;
    for (const k of UNIT_BRANCH_IDS) {
      if (units[k] > 0 && (!best || units[k] > units[best])) best = k;
    }
    if (!best) break;
    units[best] -= 1;
    removed[best] += 1;
    rem -= 1;
  }
  S.home.men = UNIT_BRANCH_IDS.reduce((acc, k) => acc + units[k], 0);
  S.home.arms = Math.min(S.home.arms, S.home.men);
  return removed;
}

export function sumJobs(jobs) {
  return (jobs.farm || 0) + (jobs.forest || 0) + (jobs.craft || 0) + (jobs.haul || 0) + (jobs.build || 0);
}

export function people(S) {
  return S.home.civ + S.home.men;
}

export function firstMonth(S) {
  return S.q * 3 + 1;
}

// ฤดูร้อนดูแลนาใช้แรงน้อยกว่า (C.tend = 20 หมู่/คน) เปิดทางให้แบ่งช่างไปสร้างคลอง/กำแพงได้ ส่วนหนาวทำนาไม่ได้
export function need(S) {
  if (S.q === 3) return 0;
  const perHand = S.q === 1 ? C.tend : C.mu;
  return Math.ceil(S.home.land / perHand);
}

export function idle(S) {
  return S.home.hands - sumJobs(S.home.jobs);
}

export function hutCost(S) {
  return {
    wood: S.home.tents * 3,
    work: Math.ceil(S.home.tents / 10),
  };
}

export function buildingInfo(S, k) {
  const base = BUILDINGS[k];
  if (!base) return null;
  if (k === 'huts') {
    const hc = hutCost(S);
    return { ...base, wood: hc.wood, work: hc.work };
  }
  return { ...base };
}

export function canalCoverage(S) {
  return (S.home.built.canal ? FORT.canalLand : 0) + (S.home.built.canal2 ? FORT.canal2 : 0);
}

export function uncoveredLand(S) {
  const area = S.home.land;
  return Math.max(0, area - canalCoverage(S));
}

export function care1(f, sown) {
  return 0.6 + 0.4 * Math.min(1, (f * C.tend) / Math.max(1, sown));
}

// ใจชาวบ้านส่งผลต่อกำลังใจทำนาจริง: สูง >= 75 ได้เพิ่ม 8%, ต่ำ < 20 ข้าวตก 8%
export function heartYieldMult(S) {
  const h = S.home.heart ?? 55;
  if (h >= 75) return 1.08;
  if (h < 20) return 0.92;
  return 1;
}

// เก็บเกี่ยว 3 ฤดูเพาะปลูก (ใบไม้ผลิ 23% / ร้อน 27% / ใบไม้ร่วง 50% ของผลผลิตปี) ส่วนฤดูหนาวทำนาไม่ได้ (= 0)
export function crop(S, rain = 1, qOverride = S.q) {
  if (qOverride === 3) return 0;
  const share = C.seasonHarvestShare[qOverride] || 0;
  if (share <= 0) return 0;
  const f = S.home.jobs.farm || 0;
  const perHand = qOverride === 1 ? C.tend : C.mu;
  const worked = Math.min(S.home.land, f * perHand);
  const locust = qOverride === S.q ? activeLocustMult(S) : 1;
  return R(worked * (1 - C.seed) * C.yieldScale * share * rain * locust * heartYieldMult(S));
}

// ประมาณการผลผลิตเมื่อทำนาเต็มที่ในฤดู q (ใช้พยากรณ์ปฏิทิน 12 เดือนข้างหน้า)
function fullCropForSeason(S, q) {
  if (q === 3) return 0;
  const share = C.seasonHarvestShare[q] || 0;
  return R(S.home.land * (1 - C.seed) * C.yieldScale * share * heartYieldMult(S));
}

// เดินข้าวทีละเดือน from ถึง to (เดือน 1-12, เกิน 12 คือปีหน้า)
// ข้าวเข้าปลายฤดูเพาะปลูก (เดือน 3, 6, 9) หลังหักข้าวกินระหว่างฤดู เพื่อให้ต้องวางแผนเสบียงถึงวันเกี่ยวจริง
export function months(S, from, to, harvest, o = {}) {
  let house = S.home.house;
  let store = S.home.store;
  const cap = o.cap ?? S.home.cap;
  const civ = S.home.civ + (o.civ || 0);
  const men = S.home.men + (o.men || 0);
  const out = [];
  const x = { short: 0, tax: 0, share: 0, spoil: 0 };
  const seasonHarvests = o.seasonHarvests || null;

  for (let m = from; m <= to; m++) {
    const calM = ((m - 1) % 12) + 1;

    // เก็บเกี่ยวเข้าคลังต้นเดือนสุดท้ายของฤดูเพาะปลูก (เดือน 3 ใบไม้ผลิ, เดือน 6 ร้อน, เดือน 9 ใบไม้ร่วง)
    if (calM === 3 || calM === 6 || calM === 9) {
      const qIdx = calM === 3 ? 0 : calM === 6 ? 1 : 2;
      const hThis = seasonHarvests ? (seasonHarvests[qIdx] || 0) : harvest;
      if (hThis > 0) {
        const t = R(hThis * C.taxes[S.home.tax]);
        x.tax += t;
        x.share += hThis - t;
        house += hThis - t;
        store += t;
        if (store > cap) {
          const sp = R((store - cap) * C.spoil);
          x.spoil += sp;
          store -= sp;
        }
      }
    }

    const want = civ * C.eat;
    const got = Math.min(house, want);
    const ration = men * C.soldierEat;
    const fed = Math.min(store, ration);
    house -= got;
    store -= fed;
    x.short += want - got;

    if (o.quota && calM === 9) {
      store = Math.max(0, store - o.quota);
    }
    out.push({
      m,
      house,
      store,
      short: want > 0 ? 1 - got / want : 0,
      thin: ration > 0 ? 1 - fed / ration : 0,
    });
  }
  return { out, house, store, ...x };
}

// ปฏิทินข้าว 12 เดือนข้างหน้า (ฤดูปัจจุบันใช้ผลผลิตจากคนทำนาจริง ฤดูถัดไปประมาณการตามที่นา)
export function calendar(S, o = {}) {
  const a = firstMonth(S);
  const seasonHarvests = [0, 1, 2, 3].map(q =>
    q === S.q ? crop(S) : fullCropForSeason(S, q),
  );
  const ds = S.local.dutyState || {};
  const qList = S.local.choiceQueue || [];
  const hasQuotaChoice = qList.some(
    x => x.id === 'yuan-tax-envoy' || x.id === 'yuan-tax-1351' || x.id === 'autumn-levy-1352' || x.id === 'pre-climax-offer',
  );
  const hasRebelChoice = qList.some(
    x => x.id === 'rebel-grain-ask' || x.id === 'autumn-levy-1352' || x.id === 'pre-climax-offer',
  );
  const legacyQuota = !ds.quotaDone && S.local.send > 0 && !hasQuotaChoice ? S.local.send : 0;
  const legacyRebel =
    S.year >= 1352 && !ds.rebelDone && !S.local.sentR && S.local.sendR > 0 && !hasRebelChoice
      ? S.local.sendR
      : 0;
  const plannedQuota = S.q < 3 && !S.local.sentQuota ? legacyQuota + legacyRebel : 0;
  return months(S, a, a + 11, seasonHarvests[S.q], {
    quota: plannedQuota,
    seasonHarvests,
    ...o,
  });
}

export function runOut(c) {
  const i = c.out.findIndex(x => x.short > 0.02);
  return i < 0 ? 0 : ((c.out[i].m - 1) % 12) + 1;
}

export function output(S) {
  const j = S.home.jobs;
  const left = Math.max(0, S.home.men - S.home.arms);
  const sets = S.home.built.smith ? Math.min(j.craft, left, Math.floor(S.home.iron / C.setIron)) : 0;
  const moraleCraft = (S.home.heart ?? 55) >= 75 ? 1.1 : 1;
  return {
    wood: j.forest * C.log,
    sets,
    iron: sets * C.setIron,
    silver: (j.craft - sets) * C.craft * moraleCraft,
  };
}

export function villageSilverIncome(S) {
  if (S.year < 1352) return 0;
  return S.local.villages.reduce((acc, v) => acc + (v.in && v.silver ? v.silver : 0), 0);
}

export function armyWage(S) {
  if (S.year < 1352) return 0;
  return Math.max(0, S.home.men - FORT.wageFree) * FORT.wage;
}

// ตัวเลข +/- บนแถบบน: คำนวณตรงกับลำดับจริงใน resolveSeasonEconomy()
export function forecast(S) {
  const a = firstMonth(S);
  const h = S.q < 3 ? crop(S) : 0;
  let b = R((S.home.jobs.build || 0) * playerBuildMultiplier(S));
  let capAfterBuild = S.home.cap;
  for (const x of S.home.queue) {
    const d = Math.min(b, x.need - x.did);
    b -= d;
    if (x.did + d >= x.need && BUILDINGS[x.k]?.cap) {
      capAfterBuild += BUILDINGS[x.k].cap;
    }
  }
  const z = months(S, a, a + 2, h, { cap: capAfterBuild });
  let storeAfter = z.store;
  const ds = S.local.dutyState || {};
  const qList = S.local.choiceQueue || [];
  const hasQuotaChoice = qList.some(
    x => x.id === 'yuan-tax-envoy' || x.id === 'yuan-tax-1351' || x.id === 'autumn-levy-1352' || x.id === 'pre-climax-offer',
  );
  const hasRebelChoice = qList.some(
    x => x.id === 'rebel-grain-ask' || x.id === 'autumn-levy-1352' || x.id === 'pre-climax-offer',
  );
  if (S.q === 2) {
    if (!ds.quotaDone && S.local.send > 0 && !hasQuotaChoice) {
      const sentQuota = R(Math.min(S.local.send, storeAfter));
      storeAfter -= sentQuota;
    }
    if (S.year >= 1352 && !ds.rebelDone && S.local.sendR > 0 && !hasRebelChoice) {
      const sentRebel = R(Math.min(S.local.sendR, storeAfter));
      storeAfter -= sentRebel;
    }
  }
  const w = output(S);
  const silverBefore = S.home.silver;
  const silverRaw = silverBefore + w.silver + villageSilverIncome(S) - armyWage(S);
  const silverAfter = Math.max(0, silverRaw);

  let fireUse = 0;
  if (S.q === 3) {
    let civAtFire = S.home.civ;
    if (S.home.away) {
      civAtFire += S.home.away - R(S.home.away * 0.2);
    }
    if (z.short > 1) {
      const ratio = z.short / Math.max(1, civAtFire * C.eat);
      const d = R(civAtFire * ratio * 0.02);
      const f = R(civAtFire * ratio * 0.04);
      civAtFire = Math.max(0, civAtFire - d - f);
    }
    const peopleAtFire = civAtFire + S.home.men;
    fireUse = Math.min(S.home.wood + w.wood, peopleAtFire * C.firewood * activeFirewoodMult(S));
  }
  const woodDelta = w.wood - fireUse;

  return {
    store: R(storeAfter - S.home.store),
    house: R(z.house - S.home.house),
    silver: R(silverAfter - silverBefore),
    wood: R(woodDelta),
    iron: 0 - R(w.iron),
    short: z.short,
    z,
  };
}

export function addLog(S, k, v = {}, override = null) {
  S.log.push({
    y: override?.y ?? S.year,
    q: override?.q ?? S.q,
    k,
    v,
  });
}

export function trimJobs(S) {
  S.home.hands = Math.max(0, R(S.home.hands));
  let over = sumJobs(S.home.jobs) - S.home.hands;
  if (over <= 0) return;
  for (const k of ['craft', 'forest', 'build', 'haul', 'farm']) {
    const d = cut(over, 0, S.home.jobs[k]);
    S.home.jobs[k] -= d;
    over -= d;
  }
}

export function payOrder(S) {
  if (S.home.orders < 1) return 'คำสั่งฤดูนี้หมดแล้ว';
  S.home.orders--;
  return '';
}

// ---------- คำสั่งฟรี ----------
export function setJob(S, k, n) {
  if (!(k in S.home.jobs)) return;
  const min = k === 'haul' ? Math.ceil(S.home.hauled / C.haul) : 0;
  S.home.jobs[k] = cut(R(n), min, S.home.jobs[k] + idle(S));
}

export function setTax(S, level) {
  if (S.q === 3) return;
  S.home.tax = cut(R(level), 0, C.taxes.length - 1);
}

export function setSendQuota(S, n) {
  S.local.send = cut(R(n), 0, Math.max(0, S.local.quotaDue));
}

export function setDraft(S, n) {
  S.local.draft = cut(R(n), 0, Math.max(0, S.local.draftDue));
}

export function setSendRebel(S, n) {
  if (!S.local.rebelUnlocked) return;
  S.local.sendR = cut(R(n), 0, Math.max(0, S.local.rebelDue));
}

// ---------- คำสั่งที่ใช้คำสั่งประจำฤดู ----------
export function canBuild(S, k) {
  const b = buildingInfo(S, k);
  if (!b) return 'ไม่มีสิ่งก่อสร้างนี้';
  if (S.year < b.minYear) return 'ยังไม่ปลดล็อกในปีนี้';
  if (S.home.built[k] && !b.again) return 'สร้างแล้ว';
  if (S.home.queue.some(x => x.k === k)) return 'กำลังทำ';
  if (k === 'huts' && !S.home.tents) return 'ไม่มีคนอยู่เพิง';
  if (S.home.wood < b.wood) return `ไม้ขาด ${R(b.wood - S.home.wood).toLocaleString('en')} ท่อน`;
  if (S.home.iron < (b.iron || 0)) return 'เหล็กไม่พอ';
  return S.home.orders < 1 ? 'คำสั่งหมด' : '';
}

export function build(S, k) {
  const e = canBuild(S, k);
  if (e) return e;
  const b = buildingInfo(S, k);
  payOrder(S);
  S.home.wood -= b.wood;
  S.home.iron -= b.iron || 0;
  S.home.queue.push({
    k,
    need: b.work,
    did: 0,
    wood: b.wood,
    iron: b.iron || 0,
    at: seasonIndex(S),
  });
  return '';
}

export function cancel(S, k) {
  const curT = seasonIndex(S);
  const i = S.home.queue.findIndex(x => x.k === k && x.at === curT && !x.did);
  if (i < 0) return 'ลงมือไปแล้ว';
  const x = S.home.queue.splice(i, 1)[0];
  S.home.wood += x.wood;
  S.home.iron += x.iron;
  S.home.orders++;
  return '';
}

export function relief(S, n) {
  n = R(n);
  if (n < 1 || n > S.home.store) return 'ข้าวในยุ้งไม่พอ';
  const e = payOrder(S);
  if (e) return e;
  S.home.store -= n;
  S.home.house += n;
  S.stats.given += n;
  const monthlyEat = Math.max(1, S.home.civ * C.eat);
  S.home.heart = cut(S.home.heart + (n / monthlyEat) * 5, 0, 100);
  return '';
}

export function price(S, k, sell = false) {
  const base = ({ rice: C.rice[S.q], wood: C.timber, iron: C.iron })[k];
  if (base === undefined) return 0;
  const pMod = playerTradeModifier(S, sell);
  if (sell) return base * C.sell * pMod;
  let mult = 1;
  if (k === 'rice' && S.world.modifiers.ricePriceMult > 1 && seasonIndex(S) <= S.world.modifiers.ricePriceUntil) {
    mult *= S.world.modifiers.ricePriceMult;
  }
  if (S.world.modifiers.saltShortage) {
    mult *= EVENT_MODIFIERS.saltShortageBuyMult;
  }
  return base * mult * pMod;
}

export function tradeMax(S, k, sell = false) {
  const load = LOAD[k];
  if (!load) return 0;
  const room = (S.home.jobs.haul * C.haul - S.home.hauled) / load;
  const stock = sell
    ? ({ rice: S.home.store, wood: S.home.wood, iron: S.home.iron })[k]
    : S.home.silver / Math.max(1e-9, price(S, k, false));
  return Math.max(0, Math.floor(Math.min(room, stock)));
}

export function trade(S, k, n, sell = false) {
  n = R(n);
  if (n < 1) return 'ใส่จำนวนก่อน';
  if (n > tradeMax(S, k, sell)) return 'คนหาบหรือเงินไม่พอ';
  const e = payOrder(S);
  if (e) return e;
  const field = ({ rice: 'store', wood: 'wood', iron: 'iron' })[k];
  const dir = sell ? -1 : 1;
  S.home[field] += dir * n;
  S.home.silver -= dir * n * price(S, k, sell);
  if (S.home.silver < 0 && S.home.silver > -1e-6) S.home.silver = 0;
  S.home.hauled += n * LOAD[k];
  addPlayerXp(S, 'trade', 1);
  return '';
}

export function recruitMax(S, branch = 'spear') {
  const b = UNIT_BRANCH_IDS.includes(branch) ? branch : 'spear';
  let cap = Math.max(0, Math.min(S.home.hands, Math.floor(people(S) * C.recruitCap) - S.home.men));
  const extraSilver = branchExtraSilver(S, b);
  if (extraSilver > 0) {
    cap = Math.min(cap, Math.floor(S.home.silver / extraSilver));
  }
  const ironCost = branchIronCost(S, b);
  if (ironCost > 0) {
    cap = Math.min(cap, Math.floor(S.home.iron / ironCost));
  }
  if (b === 'cav') {
    cap = Math.min(cap, cavAddMax(S));
  }
  return Math.max(0, cap);
}

export function recruit(S, n, branch = 'spear') {
  const b = UNIT_BRANCH_IDS.includes(branch) ? branch : 'spear';
  n = R(n);
  if (n < 1) return 'ใส่จำนวนก่อน';
  const baseCap = Math.max(0, Math.min(S.home.hands, Math.floor(people(S) * C.recruitCap) - S.home.men));
  if (n > baseCap) return 'เกณฑ์ได้ไม่เกิน 15% ของคนทั้งหมด';
  if (b === 'cav' && n > cavAddMax(S)) return 'กองม้าต้องไม่เกิน 25% ของทหารทั้งหมด';
  const extraSilver = branchExtraSilver(S, b) * n;
  if (extraSilver > S.home.silver) return 'เงินค่าม้าและอานไม่พอ';
  const ironCost = branchIronCost(S, b) * n;
  if (ironCost > S.home.iron) return 'เหล็กในคลังไม่พอตีดาบ';
  const e = payOrder(S);
  if (e) return e;
  syncUnitsToMen(S);
  S.home.silver -= extraSilver;
  S.home.iron -= ironCost;
  S.home.men += n;
  S.home.units[b] = (S.home.units[b] || 0) + n;
  syncUnitsToMen(S);
  S.home.civ -= n;
  S.home.hands -= n;
  S.home.vet = (S.home.vet * (S.home.men - n)) / S.home.men;
  const hScale = playerRecruitHeartScale(S);
  if (S.year === 1351) {
    S.home.heart = cut(S.home.heart - (n / 5) * hScale, 0, 100);
  } else {
    S.home.heart = cut(S.home.heart - (n / Math.max(1, people(S))) * FORT.recruitHeart * hScale, 0, 100);
  }
  trimJobs(S);
  return '';
}

export function train(S) {
  if (S.home.vet > 1.5) return 'ฝึกเต็มที่แล้ว';
  const e = payOrder(S);
  if (e) return e;
  S.home.vet = Math.min(2, S.home.vet + playerTrainGain(S));
  S.stats.trained++;
  addPlayerXp(S, 'war', 1);
  return '';
}

export function scout(S) {
  if (S.local.campSeen) return 'รู้แล้ว';
  const e = payOrder(S);
  if (e) return e;
  S.local.campSeen = true;
  return '';
}

export function admit(S, n, strong = false) {
  if (!S.crisis || S.crisis.on !== 'refugee') return 'ไม่มีเรื่องนี้';
  const crowd = S.local.crowd;
  n = cut(R(n), 0, crowd);
  const no = crowd - n;
  S.home.civ += n;
  S.home.hands += R(n * (strong ? C.refugeeStrongHands : C.refugeeNormalHands));
  S.home.tents += n;
  S.local.refused = no;
  S.local.foes = R(no * (strong ? C.refugeeStrongFoeRate : C.refugeeNormalFoeRate));
  S.local.strong = Boolean(strong);
  const ratio = crowd > 0 ? n / crowd : 0;
  S.home.heart = cut(S.home.heart + ratio * 14 - 5 - (strong && n ? 8 : 0), 0, 100);
  S.home.fame = cut(S.home.fame + ratio * 12, 0, 100);
  S.crisis = null;
  addLog(S, n ? 'admit' : 'refuse', { n, no, foes: S.local.foes });
  return '';
}

export function askList(S) {
  const ds = S.local.dutyState || {};
  const quotaOk =
    ds.quotaOutcome === 'full' ||
    ds.quotaOutcome === 'silver_comp' ||
    S.local.sentQuota >= S.local.quotaDue;
  const draftOk =
    ds.draftOutcome === 'full' ||
    ds.draftOutcome === 'bribe_half' ||
    S.local.sentDraft >= S.local.draftDue;
  return [
    ['ส่งข้าวส่วยครบ', quotaOk],
    ['ส่งคนขุดแม่น้ำครบ', draftOk],
    ['ปราบโจรได้', Boolean(S.local.campCleared || S.stats.won)],
    ['มีรั้วและหอ', Boolean((S.home.built.fence || S.home.built.earthwall) && S.home.built.tower)],
  ];
}

export function ask(S) {
  if (S.player.rank !== 'r1' || S.local.asked) return 'ถวายไปแล้ว';
  if (S.q !== 3) return 'ราชสำนักรับพิจารณาหน้าหนาวเท่านั้น';
  const e = payOrder(S);
  if (e) return e;
  S.local.asked = true;
  return '';
}

export function hireMax(S, branch = 'sword') {
  if (S.year < 1352) return 0;
  const b = UNIT_BRANCH_IDS.includes(branch) ? branch : 'sword';
  const unitSilver = FORT.hire + branchExtraSilver(S, b);
  let cap = Math.max(0, Math.min(FORT.hireMax, Math.floor(S.home.silver / unitSilver)));
  if (b === 'cav') {
    cap = Math.min(cap, cavAddMax(S));
  }
  return Math.max(0, cap);
}

export function hire(S, n, branch = 'sword') {
  if (S.year < 1352) return 'ยังไม่มีทหารแตกทัพให้จ้าง';
  const b = UNIT_BRANCH_IDS.includes(branch) ? branch : 'sword';
  const unitSilver = FORT.hire + branchExtraSilver(S, b);
  const maxAllowed = hireMax(S, b);
  if (b === 'cav' && cavAddMax(S) < FORT.hireMin) return 'กองม้าต้องไม่เกิน 25% ของทหารทั้งหมด';
  const count = R(Math.min(n, maxAllowed));
  if (count < FORT.hireMin) return 'จ้างอย่างน้อย 5 คนหรือเงินไม่พอ';
  const e = payOrder(S);
  if (e) return e;
  syncUnitsToMen(S);
  const oldMen = S.home.men;
  S.home.silver -= count * unitSilver;
  S.home.men += count;
  S.home.units[b] = (S.home.units[b] || 0) + count;
  syncUnitsToMen(S);
  S.home.arms += count;
  // ทหารแตกทัพมีพื้นฐานการฝึก 0.5 เฉลี่ยรวมเข้าหน่วยเดิม (ไม่สืบทอด vet=2 ฟรี)
  S.home.vet = (S.home.vet * oldMen + 0.5 * count) / Math.max(1, S.home.men);
  addLog(S, 'hired', { n: count, branch: b });
  return '';
}

export function fortChecklist(S) {
  const needStore = Math.ceil(S.home.men * C.soldierEat * FORT.fort.months);
  return [
    [`ประชากรอย่างน้อย ${FORT.fort.people.toLocaleString('en')} คน`, people(S) >= FORT.fort.people],
    [`ทหารประจำอย่างน้อย ${FORT.fort.men} คน`, S.home.men >= FORT.fort.men],
    ['มีกำแพงดิน', Boolean(S.home.built.earthwall)],
    ['มีโรงทหาร', Boolean(S.home.built.barracks)],
    [`ยุ้งหลวงมีข้าวเลี้ยงทหารครบ 6 เดือน (${needStore.toLocaleString('en')} สือ)`, S.home.store >= S.home.men * C.soldierEat * FORT.fort.months],
  ];
}

export function isFortQualified(S) {
  return (
    people(S) >= FORT.fort.people &&
    S.home.men >= FORT.fort.men &&
    Boolean(S.home.built.earthwall) &&
    Boolean(S.home.built.barracks) &&
    S.home.store >= S.home.men * C.soldierEat * FORT.fort.months
  );
}

export function word(k, v) {
  const list = WORDS[k];
  if (!list) return '';
  return list[cut(Math.floor((v / 100) * list.length), 0, list.length - 1)];
}

// ---------- คำนวณช่วงปิดฤดู ขั้นต้น (ข้อ 7-10 ใน PLAN.md) ----------
export function resolveSeasonEconomy(S) {
  const a = firstMonth(S);
  const wageDue = armyWage(S);
  const rep = {
    y: S.year,
    q: S.q,
    built: [],
    before: { store: R(S.home.store), house: R(S.home.house), civ: people(S) },
    wood: 0,
    silver: 0,
    sets: 0,
    harvest: 0,
    tax: 0,
    spoil: 0,
    short: 0,
    sent: 0,
    sentRebel: 0,
    drought: 0,
    saved: 0,
    starved: 0,
    fled: 0,
    quit: 0,
    wageDue,
    villageSilver: 0,
    unpaid: 0,
    taxFled: 0,
    cold: 0,
    fire: 0,
    back: 0,
    asked: 0,
    armyHungry: false,
    joinedVillages: [],
    revolts: [],
    reachedFort: false,
    battles: [],
    events: [],
    after: null,
  };

  // ข้อ 7: บังคับปิดวิกฤตคนอพยพที่ค้างอยู่
  if (S.crisis && S.crisis.on === 'refugee') {
    admit(S, 0, false);
  }

  // ข้อ 8: ผลิตผลและก่อสร้าง
  const w = output(S);
  const jobs = S.home.jobs;
  S.home.wood += w.wood;
  S.home.silver += w.silver;
  S.home.iron -= w.iron;
  S.home.arms += w.sets;
  rep.wood = w.wood;
  rep.silver = R(w.silver);
  rep.sets = w.sets;

  let b = R(jobs.build * playerBuildMultiplier(S));
  for (const x of S.home.queue) {
    const d = Math.min(b, x.need - x.did);
    x.did += d;
    b -= d;
  }
  S.home.queue = S.home.queue.filter(x => {
    if (x.did < x.need) return true;
    rep.built.push(x.k);
    if (x.k === 'clear') {
      S.home.land += BUILDINGS.clear.land;
    } else if (x.k === 'huts') {
      S.home.tents = 0;
    } else {
      S.home.built[x.k] = 1;
      if (BUILDINGS[x.k]?.cap) {
        S.home.cap += BUILDINGS[x.k].cap;
      }
    }
    addPlayerXp(S, 'admin', 1);
    addLog(S, 'built', { what: BUILDINGS[x.k].th });
    return false;
  });

  // ข้อ 9: งานนาและภัยแล้ง (เก็บเกี่ยว 3 ฤดูเพาะปลูก หนาวทำนาไม่ได้)
  let rain = 1;
  if (S.q < 3) {
    const perHand = S.q === 1 ? C.tend : C.mu;
    const worked = Math.min(S.home.land, jobs.farm * perHand);
    S.home.sown = worked;
    S.home.care = 1;
    if (S.q === 1 && S.home.dry && worked > 0) {
      const cov = canalCoverage(S);
      const uncovered = Math.max(0, worked - cov);
      const covered = Math.min(worked, cov);
      const seasonalFactor = (1 - C.seed) * C.yieldScale * C.seasonHarvestShare[1] * heartYieldMult(S) * activeLocustMult(S);
      if (uncovered <= 0) {
        rep.saved = R(worked * seasonalFactor * (1 - C.dry));
        addLog(S, 'dry-safe', { lost: rep.saved });
      } else {
        const lossRatio = (1 - C.dry) * (uncovered / Math.max(1, worked));
        rain = 1 - lossRatio;
        S.home.care = rain;
        rep.drought = R(uncovered * seasonalFactor * (1 - C.dry));
        rep.saved = R(covered * seasonalFactor * (1 - C.dry));
        addLog(S, 'dry', { lost: rep.drought });
      }
    }
  }
  const h = S.q < 3 ? crop(S, rain) : 0;

  // ข้อ 10: ปากท้อง 3 เดือน ภาษี ส่วยหยวน เกณฑ์คน อดอยาก ฟืน และฎีกา
  const z = months(S, a, a + 2, h);
  S.home.house = z.house;
  S.home.store = z.store;
  rep.harvest = h;
  rep.tax = z.tax;
  rep.spoil = z.spoil;
  rep.short = R(z.short);
  if (h) {
    addLog(S, 'harvest', { n: h, tax: z.tax });
    if (S.home.tax >= 3) S.stats.highTaxUsed = true;
    S.home.heart = cut(S.home.heart + C.taxHeart[S.home.tax] / 3, 0, 100);
  }

  if (S.q === 2) {
    if (S.local.dutyState?.quotaDone) {
      rep.sent = S.local.sentQuota || 0;
    } else {
      const n = R(Math.min(S.local.send, S.home.store));
      S.home.store -= n;
      S.local.sentQuota = n;
      rep.sent = n;
      S.factions.yuan.affinity = cut(
        S.factions.yuan.affinity + (n / Math.max(1, S.local.quotaDue) - 0.8) * 40,
        0,
        100,
      );
      addLog(S, n >= S.local.quotaDue ? 'quota-full' : 'quota-short', {
        n,
        miss: Math.max(0, S.local.quotaDue - n),
      });
    }
  }

  if (S.q === 0 && !S.local.dutyState?.draftDone) {
    const pplBefore = people(S);
    const n = cut(R(S.local.draft), 0, Math.max(0, S.home.civ));
    S.local.sentDraft = n;
    S.home.civ -= n;
    S.home.hands = Math.max(0, S.home.hands - n);
    S.home.away = n;
    S.factions.yuan.affinity = cut(
      S.factions.yuan.affinity + (n / Math.max(1, S.local.draftDue) - 0.6) * 20,
      0,
      100,
    );
    if (S.year === 1351) {
      S.home.heart = cut(S.home.heart - n / 4, 0, 100);
    } else {
      S.home.heart = cut(S.home.heart - (n / Math.max(1, pplBefore)) * FORT.draftHeart, 0, 100);
    }
    if (n) addLog(S, 'draft', { n });
  }

  if (S.q === 3 && S.home.away) {
    const d = R(S.home.away * 0.2);
    S.home.civ += S.home.away - d;
    S.home.hands += S.home.away - d;
    S.stats.dead += d;
    rep.back = S.home.away - d;
    addLog(S, 'back', { n: S.home.away - d, d });
    S.home.away = 0;
  }

  if (z.short > 1) {
    const ratio = z.short / Math.max(1, S.home.civ * C.eat);
    const d = R(S.home.civ * ratio * 0.02);
    const f = R(S.home.civ * ratio * 0.04);
    S.home.civ = Math.max(0, S.home.civ - d - f);
    S.home.hands = Math.max(0, S.home.hands - R((d + f) * 0.45));
    S.stats.dead += d;
    S.stats.fled += f;
    S.home.heart = cut(S.home.heart - ratio * 14, 0, 100);
    S.stats.hungry += z.short;
    rep.starved = d;
    rep.fled = f;
    addLog(S, 'hunger', { d, f });
  }

  const thin = z.out.reduce((acc, m) => acc + m.thin, 0);
  if (thin > 0.1) {
    const d = Math.min(S.home.men, R(S.home.men * thin * 0.12));
    deductUnitsProportional(S, d);
    // ทหารวางหอกกลับทำนา อาวุธยังคงเก็บอยู่ในคลัง (ไม่ทำลายทิ้ง)
    S.home.civ += d;
    S.home.hands += d;
    rep.quit = d;
    rep.armyHungry = true;
  }

  if (S.q === 3) {
    const want = people(S) * C.firewood * activeFirewoodMult(S);
    const miss = Math.max(0, want - S.home.wood);
    S.home.wood = Math.max(0, S.home.wood - want);
    rep.fire = R(want);
    const d = R((want > 0 ? S.home.civ * (miss / want) * 0.03 : 0) + S.home.tents * 0.06);
    if (d) {
      S.home.civ = Math.max(0, S.home.civ - d);
      S.home.hands = Math.max(0, S.home.hands - R(d * 0.45));
      S.stats.dead += d;
      S.home.heart = cut(S.home.heart - 8, 0, 100);
      rep.cold = d;
      addLog(S, 'cold', { d });
    }
  }

  if (S.local.asked && S.player.rank === 'r1') {
    const ok = askList(S).every(x => x[1]);
    if (ok) {
      S.player.rank = 'r2';
      S.home.fame = cut(S.home.fame + 15, 0, 100);
      addPlayerXp(S, 'diplo', 2);
      recordMilestone(S, 'ได้รับแต่งตั้งเป็นนายตำบล');
    }
    rep.asked = ok ? 1 : -1;
    addLog(S, ok ? 'promoted' : 'ignored');
  }

  rep.after = { store: R(S.home.store), house: R(S.home.house), civ: people(S) };
  return rep;
}

// ขั้นที่ 11: รายได้หมู่บ้าน ค่าจ้างทหาร (หลังกินข้าวตามข้อ จ) ส่วยผ้าแดง หนีภาษี bothCap — เฉพาะปี 2 ขึ้นไป
export function resolvePostFoodEconomy(S, rep) {
  if (S.year < 1352) return;

  const vSilver = villageSilverIncome(S);
  const wage = rep.wageDue ?? armyWage(S);
  rep.villageSilver = vSilver;
  S.home.silver += vSilver - wage;
  if (S.home.silver < 0) {
    const d = Math.min(S.home.men, R((-S.home.silver / FORT.wage) * 0.5));
    deductUnitsProportional(S, d);
    // ทหารกลับทำนาเมื่อขาดค่าจ้าง อาวุธยังคงอยู่ในคลัง
    S.home.civ += d;
    S.home.hands += d;
    S.home.silver = 0;
    S.stats.unpaid += d;
    rep.unpaid = d;
    if (d > 0) addLog(S, 'unpaid', { n: d });
  }

  if (S.q < 3 && rep.harvest > 0) {
    const tf = R((S.home.civ * FORT.taxFlee[S.home.tax]) / 3);
    if (tf > 0) {
      S.home.civ = Math.max(0, S.home.civ - tf);
      S.home.hands = Math.max(0, S.home.hands - R(tf * 0.45));
      S.stats.fled += tf;
      rep.taxFled = tf;
      addLog(S, 'tax-fled', { n: tf });
    }
  }

  if (S.q === 2) {
    if (S.local.dutyState?.rebelDone) {
      rep.sentRebel = S.local.sentR || 0;
    } else {
      const n = R(Math.min(S.local.sendR, S.home.store));
      S.home.store -= n;
      S.local.sentR = n;
      rep.sentRebel = n;
      const f = n / Math.max(1, S.local.rebelDue);
      S.local.rebelAffinity = cut(S.local.rebelAffinity + (f - 0.55) * 45, 0, 100);
      if (f > 0.5) {
        S.factions.yuan.affinity = cut(S.factions.yuan.affinity - 14 * f, 0, 100);
      }
      if (S.local.sentQuota > S.local.quotaDue * 0.5) {
        S.local.rebelAffinity = cut(S.local.rebelAffinity - 6, 0, 100);
      }
      if (S.local.rebelDue > 0) {
        if (n >= S.local.rebelDue) {
          addLog(S, 'rebel-sent', { n });
        } else {
          addLog(S, 'rebel-short', { n: S.local.rebelDue, set: n });
        }
      }

      if (S.local.sentQuota > S.local.quotaDue * 0.5 && S.local.sentR > S.local.rebelDue * 0.5) {
        S.factions.yuan.affinity = Math.min(S.factions.yuan.affinity, FORT.bothCap);
        S.local.rebelAffinity = Math.min(S.local.rebelAffinity, FORT.bothCap);
        S.stats.usedTwoBooks = true;
      }
    }
  }

  rep.after = { store: R(S.home.store), house: R(S.home.house), civ: people(S) };
}

// ขั้นที่ 13 (หลังศึก): ใจคนฟื้น หนีเมื่อใจพัง และตรวจเกณฑ์ขั้นป้อม — เฉพาะปี 2 ขึ้นไป (ข้ามในปี 1 ตาม PLAN.md)
export function resolvePostBattleMoodAndFort(S, rep) {
  if (S.year < 1352) return;

  if (rep.short < 1 && S.home.heart < FORT.moodTop) {
    S.home.heart = Math.min(
      FORT.moodTop,
      S.home.heart + FORT.mood * (S.home.tax >= 3 ? FORT.moodHeavy : 1),
    );
  }
  if (S.home.heart < FORT.lowHeartFleeThreshold) {
    const f = R(S.home.civ * FORT.lowHeartFleeRate);
    if (f > 0) {
      S.home.civ = Math.max(0, S.home.civ - f);
      S.home.hands = Math.max(0, S.home.hands - R(f * 0.45));
      S.stats.fled += f;
      rep.fled += f;
    }
  }

  if (S.tier < 2 && isFortQualified(S)) {
    S.tier = 2;
    S.home.fortReachedAt = S.done + 1;
    rep.reachedFort = true;
    addPlayerXp(S, 'admin', 2);
    recordMilestone(S, `สถาปนา${S.home.name || 'ฐานที่มั่น'}ขึ้นเป็นขั้นป้อม`);
    addLog(S, 'fort');
  }

  rep.after = { store: R(S.home.store), house: R(S.home.house), civ: people(S) };
}
