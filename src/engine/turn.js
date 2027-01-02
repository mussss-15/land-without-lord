// วงรอบ 12 ฤดูแบบพักต่อได้ (startSeason -> beginEndSeason -> ศึก -> resumeEndSeason -> two-envoys -> report)
// ตรงตามลำดับในส่วนที่ 3 ของ PLAN.md และ season() ของ game-kit/design/fort-sim.js

import { C, FORT } from './config.js';
import {
  need,
  people,
  R,
  resolvePostBattleMoodAndFort,
  resolvePostFoodEconomy,
  resolveSeasonEconomy,
  trimJobs,
} from './economy.js';
import {
  buildSeasonalBattles,
  createTwoEnvoysCrisis,
  resolveTwoEnvoys,
  resolveTwoEnvoysChoice,
  settleBattle,
  startBattleEngine,
} from './battle.js';
import { getDueRumors, triggerSeasonEvent } from './events.js';
import { enqueueSeasonIncidents } from './incidents.js';
import { enqueueSeasonChoices, resolveRemainingMandatoryChoices } from './choices.js';
import { claimCompletedMissions } from './missions.js';
import {
  checkFirstOfficer,
  recordArmyHungry,
  recordBattleWinForOfficers,
  stepOfficersSeason,
} from './officers.js';
import { recordMilestone, updatePlayerPath } from './player.js';
import { mulberry32, r01 } from './rng.js';
import { createDefaultDutyState, seasonIndex } from './state.js';
import { clampVillageGuards, stepVillageRevolts, stepVillageTrustAndJoin } from './villages.js';

function computeOrdersMax(S) {
  let base = S.year >= 1352 ? FORT.orders : C.orders;
  if (S.player?.rank === 'r3') {
    base = Math.max(base, FORT.countyOrders || 5);
  }
  // นายตำบล (r2) ได้รับคำสั่งเพิ่ม +1 ในฤดูหนาวสำหรับวางแผนก่อสร้างและเตรียมเสบียง
  if (S.player?.rank === 'r2' && S.q === 3) {
    base += 1;
  }
  return base;
}

// ---------- ช่วงต้นฤดู: startSeason(S) ----------
export function startSeason(S, opts = {}) {
  S.turnPhase = 'play';
  S.lastReport = null;
  S.pendingBattles = [];
  S.activeBattle = null;

  const t = seasonIndex(S);
  const legacySliders = Boolean(opts.legacySliders);
  if (legacySliders) S.local.legacySliders = true;

  // 1. ตั้งค่ารายปี (เฉพาะใบไม้ผลิ q === 0)
  if (S.q === 0) {
    if (S.done > 0 && S.player) {
      S.player.age = (S.player.age || 24) + 1;
    }
    S.local.dutyState = createDefaultDutyState();
    if (!legacySliders) {
      S.local.send = 0;
      S.local.draft = 0;
      S.local.sendR = 0;
    }
    if (S.year >= 1352) {
      const y = Math.min(FORT.dry.length - 1, S.year - 1351);
      S.home.dry = r01(S.seed, S.done, 9) < FORT.dry[y];
      S.local.quotaDue = R(people(S) * FORT.quota);
      S.local.draftDue = R(people(S) * FORT.draft);
      S.local.send = legacySliders ? S.local.quotaDue : 0;
      S.local.draft = legacySliders ? S.local.draftDue : 0;
      S.local.sentQuota = 0;
      S.local.sentDraft = 0;
      S.local.sentR = 0;
      S.local.asked = false;
      S.local.raided = false;
      S.local.foes = 0;
      S.local.camp = 0;
      S.local.campGone = true;
      S.local.crowd = 0;
      S.local.refused = 0;
    }
  }

  // 2. ตั้งค่าคำสั่งและจัดแรงงานต้นฤดู (คงการจัดงานเดิมไว้ ไม่ล้างเป็น 0 ทุกฤดู)
  S.home.ordersMax = computeOrdersMax(S);
  S.home.orders = S.home.ordersMax;
  S.home.hauled = 0;
  S.home.jobs.haul = 0;

  if (S.done === 0) {
    S.home.jobs.farm = Math.min(need(S), S.home.hands);
    for (const k of ['craft', 'forest', 'build', 'haul']) {
      S.home.jobs[k] = 0;
    }
  } else if (S.q === 3) {
    // ฤดูหนาวทำนาไม่ได้ ปลดคนทำนาเป็นแรงงานว่าง แต่คงงานป่าไม้/ช่าง/ก่อสร้างไว้
    S.home.jobs.farm = 0;
    trimJobs(S);
  } else {
    // ฤดูเพาะปลูก: เติมคนทำนาให้พอนา (หรือปรับลดลงในฤดูร้อน) พร้อมคงกองก่อสร้าง/ป่าไม้/ช่างเดิมไว้เท่าที่แรงงานพอ
    const farmNeed = Math.min(need(S), S.home.hands);
    S.home.jobs.farm = farmNeed;
    trimJobs(S);
  }

  // ล้างตัวคูณชั่วคราวที่หมดอายุ
  if (S.world.modifiers.ricePriceUntil >= 0 && t > S.world.modifiers.ricePriceUntil) {
    S.world.modifiers.ricePriceMult = 1;
  }
  if (S.world.modifiers.firewoodMultUntil >= 0 && t > S.world.modifiers.firewoodMultUntil) {
    S.world.modifiers.firewoodMult = 1;
  }
  if (S.world.modifiers.locustMultUntil >= 0 && t > S.world.modifiers.locustMultUntil) {
    S.world.modifiers.locustMult = 1;
  }

  // 3. อีเวนท์ใหญ่ จังหวะที่ 2 (เกิดจริง) — เกิดก่อน Incident และ Story Dilemma เสมอ
  const eventResult = triggerSeasonEvent(S, opts.eventsData || null);

  // 3.5 Local Incidents (เสาหลักที่ 1 ของ Total War Event System)
  const incidents = enqueueSeasonIncidents(S);

  // 4. วิกฤตและเรื่องประจำฤดู
  if (S.q === 1) {
    if (S.year === 1351) {
      if (!S.local.crowd) {
        S.local.crowd = C.refugeeYear1Base + R(mulberry32(S.seed * 17 + 3)() * C.refugeeYear1Span);
      }
    } else {
      const y = Math.min(FORT.wave.length - 1, S.year - 1351);
      S.local.crowd = R(
        FORT.wave[y] * (1 - FORT.waveSpread + r01(S.seed, S.done, 3) * (FORT.waveSpread * 2)),
      );
    }
    S.crisis = legacySliders ? { on: 'refugee', n: S.local.crowd } : null;
  }

  if (S.q === 2 && S.year >= 1352) {
    S.local.rebelDue = R(people(S) * FORT.rebelAsk);
    S.local.sendR = 0;
  }

  // 4.5 Story Dilemmas (เสาหลักที่ 2 — แทนที่สไลเดอร์เก่าทั้งหมดเมื่ออยู่ในโหมด Choice)
  if (!legacySliders) {
    enqueueSeasonChoices(S);
  }

  // 5. ตรวจนายทัพ (ปี 2+ และทหาร >= 100; ปี 1354+ ป้อมมีทหาร >= 180 มีคนที่สอง)
  const newOfficer = checkFirstOfficer(S);

  return {
    phase: S.turnPhase,
    eventModal: S.events.activeModal,
    eventResult,
    incidents,
    crisis: S.crisis,
    choiceQueue: S.local.choiceQueue || [],
    newOfficer,
  };
}

// ---------- ช่วงปิดฤดู ขั้นต้น (ข้อ 7-12) ----------
export function beginEndSeason(S, opts = {}) {
  // กันคำนวณซ้ำหากรีเฟรชกลางขั้นตอนปิดฤดู
  if (S.turnPhase !== 'play') {
    return {
      phase: S.turnPhase,
      report: S.lastReport,
      activeBattle: S.activeBattle,
      crisis: S.crisis,
    };
  }

  // ป้องกันบอท/เทสข้ามเรื่องบังคับในโหมด Choice
  if (!opts.legacySliders) {
    resolveRemainingMandatoryChoices(S);
  }

  // ข้อ 7-10: ก่อสร้าง นา/แล้ง ข้าว 3 เดือน ภาษี ส่วยหยวน เกณฑ์ ฟืน ฎีกา
  const rep = resolveSeasonEconomy(S);
  if (rep.armyHungry) {
    recordArmyHungry(S);
  }

  // ข้อ 11 (เฉพาะปี 2 ขึ้นไป): รายได้หมู่บ้าน ค่าจ้างทหารหลังกินข้าว ส่วยผ้าแดง หนีภาษี bothCap และหมู่บ้านเข้าร่วม
  if (S.year >= 1352) {
    resolvePostFoodEconomy(S, rep);
    clampVillageGuards(S);
    stepVillageTrustAndJoin(S, rep);
  }

  S.lastReport = rep;

  // ข้อ 12: คิวศึกเชิงรับประจำฤดู
  const battles = buildSeasonalBattles(S, opts.warEngine);
  if (battles.length > 0) {
    S.pendingBattles = battles;
    S.turnPhase = 'end-battles';
    if (opts.autoStartBattle !== false) {
      startNextPendingBattle(S, opts);
    }
    return {
      phase: S.turnPhase,
      report: S.lastReport,
      pendingBattles: S.pendingBattles,
      activeBattle: S.activeBattle,
    };
  }

  return resumeEndSeason(S, opts);
}

export function startNextPendingBattle(S, opts = {}) {
  if (S.activeBattle) return S.activeBattle;
  if (S.pendingBattles.length === 0) return null;
  const nextSpec = S.pendingBattles.shift();
  S.activeBattle = startBattleEngine(S, nextSpec, opts.warEngine, {
    disableGen: opts.disableGen,
  });
  return S.activeBattle;
}

// เริ่มศึกเชิงรุกระหว่างฤดู (camp / village / arrest) โดยไม่ข้ามฤดู
export function startInteractiveBattle(S, spec, opts = {}) {
  S.activeBattle = startBattleEngine(S, spec, opts.warEngine, {
    disableGen: opts.disableGen,
  });
  return S.activeBattle;
}

// จบศึกปัจจุบัน (ได้ผลจาก War.Engine.result) แล้วเดินขั้นต่อไปตาม turnPhase
export function finishActiveBattle(S, res, opts = {}) {
  if (!S.activeBattle) {
    return { outcome: null, phase: S.turnPhase };
  }
  const spec = S.activeBattle;
  const outcome = settleBattle(S, spec, res);
  if (res.win && spec.where !== 'arrest') {
    recordBattleWinForOfficers(S);
  }
  if (S.lastReport) {
    S.lastReport.battles.push(outcome);
  }
  S.activeBattle = null;

  if (S.turnPhase === 'end-battles') {
    if (S.pendingBattles.length > 0) {
      if (opts.autoStartBattle !== false) {
        startNextPendingBattle(S, opts);
      }
      return { outcome, phase: S.turnPhase, activeBattle: S.activeBattle };
    }
    const next = resumeEndSeason(S, opts);
    return { outcome, ...next };
  }

  if (S.turnPhase === 'close-battle') {
    const next = finishSeasonReport(S, opts);
    return { outcome, ...next };
  }

  // ศึกเชิงรุกกลางฤดู (play) -> กลับหน้าเมืองเดิม
  checkFirstOfficer(S);
  return { outcome, phase: S.turnPhase };
}

// ---------- หลังศึก: ขั้นที่ 13 (ปี 2+ เท่านั้น) และขั้นที่ 14 (two-envoys ท้ายฤดูหนาว 1353) ----------
export function resumeEndSeason(S, opts = {}) {
  const rep = S.lastReport || {
    y: S.year,
    q: S.q,
    short: 0,
    built: [],
    battles: [],
    events: [],
    joinedVillages: [],
    revolts: [],
  };
  S.lastReport = rep;

  // ขั้นที่ 13: เฉพาะปี 2 ขึ้นไป
  if (S.year >= 1352) {
    stepVillageRevolts(S, rep);
    resolvePostBattleMoodAndFort(S, rep);
  }

  // ตรวจล่มก่อนเปิดใบสั่งทูต
  if (people(S) < FORT.collapsePeople) {
    S.stats.over = 'collapsed';
  }

  // ขั้นที่ 14: เฉพาะท้ายฤดูหนาว 1353 (t === 11) เมื่อเป็นป้อมแล้วและยังไม่ล่ม
  if (seasonIndex(S) === FORT.act1Seasons - 1 && S.tier >= 2 && !S.stats.over) {
    S.crisis = createTwoEnvoysCrisis(S);
    S.turnPhase = 'two-envoys';
    return {
      phase: S.turnPhase,
      crisis: S.crisis,
      report: S.lastReport,
    };
  }

  return finishSeasonReport(S, opts);
}

// ลงตราใบสั่งทูตสองฝ่าย -> เรียกทหารเฝ้าหมู่บ้านกลับ -> เปิดศึกใหญ่ที่ rampart
// รองรับทั้งโหมด Choice (optionId string หรือ { optionId }) และโหมด Legacy Sliders สำหรับ parity bot
export function submitTwoEnvoys(S, offers = {}, opts = {}) {
  if (S.turnPhase !== 'two-envoys' || S.crisis?.on !== 'two-envoys') {
    throw new Error('Not currently in two-envoys phase');
  }
  const choiceId = typeof offers === 'string' ? offers : offers?.optionId || null;
  const { evaluation, spec } = choiceId
    ? resolveTwoEnvoysChoice(S, choiceId, opts.warEngine)
    : resolveTwoEnvoys(S, offers, opts.warEngine);
  S.turnPhase = 'close-battle';
  S.activeBattle = startBattleEngine(S, spec, opts.warEngine, {
    disableGen: opts.disableGen,
  });
  return {
    phase: S.turnPhase,
    evaluation,
    activeBattle: S.activeBattle,
  };
}

// ---------- ขั้นที่ 15: อัปเดตนายทัพ ภารกิจ แนวทางตัวละคร ตรวจล่ม และเตรียมม้วนสรุปสิ้นฤดู ----------
export function finishSeasonReport(S, opts = {}) {
  const rep = S.lastReport || { y: S.year, q: S.q, built: [], battles: [], events: [] };
  S.lastReport = rep;

  // ปี 1354+ เปิดระบบลางและหักหลังของนายทัพเต็มรูปแบบ
  const officerAct = S.year >= 1354 ? 2 : S.act;
  const officerEvents = stepOfficersSeason(S, { act: officerAct });
  rep.officerEvents = officerEvents;

  // มอบรางวัลภารกิจที่สำเร็จอัตโนมัติ (idempotent)
  rep.claimedMissions = claimCompletedMissions(S);

  // รวมข่าวแผ่นดินจากทางหลวง (World Dispatches ที่ถูกย่อลงจาก Modal ตาม minModalTier)
  rep.worldDispatches = Array.isArray(S.local.pendingWorldDispatches)
    ? [...S.local.pendingWorldDispatches]
    : [];
  S.local.pendingWorldDispatches = [];

  updatePlayerPath(S);

  // ตรวจล่ม (< 250 คน)
  if (people(S) < FORT.collapsePeople && !S.stats.over) {
    S.stats.over = 'collapsed';
  }

  // ข่าวลืออีเวนท์ใหญ่ จังหวะที่ 1
  const rumors = getDueRumors(S, opts.eventsData || null, seasonIndex(S));
  rep.rumors = rumors;
  rep.after = { store: R(S.home.store), house: R(S.home.house), civ: people(S) };

  S.turnPhase = 'report';
  return {
    phase: S.turnPhase,
    report: rep,
    over: S.stats.over,
  };
}

// กด "ขึ้นฤดูถัดไป" จากหน้าม้วนสรุป
export function advanceToNextSeason(S, opts = {}) {
  S.done++;
  const hit1353Milestone = S.done === FORT.act1Seasons && !S.sandbox?.continued && !opts.continueSandbox;
  if (S.stats.over || hit1353Milestone || S.year >= 1375) {
    S.turnPhase = 'report';
    return {
      finished: true,
      milestone1353: hit1353Milestone && !S.stats.over,
      over: S.stats.over,
      tier: S.tier,
      lord: S.diplomacy.lord,
      titles: titles(S),
    };
  }

  S.q = (S.q + 1) % 4;
  if (S.q === 0) S.year++;
  const started = startSeason(S, opts);
  return {
    finished: false,
    ...started,
  };
}

// เดินหน้าจากหมุดหมายปลายปี ค.ศ. 1353 เข้าสู่ปี ค.ศ. 1354+ (เก็บไว้ใต้เอนจินสำหรับอัปเดตบทต่อไป)
export function continueIntoSandbox(S, opts = {}) {
  if (S.stats.over) return { ok: false, error: 'ฐานล่มสลายแล้ว' };
  S.sandbox ||= { milestone1353Shown: false, continued: false };
  S.sandbox.milestone1353Shown = true;
  S.sandbox.continued = true;
  S.act = Math.max(S.act || 1, 2);
  S.q = 0;
  S.year = S.year < 1354 ? 1354 : S.year;
  recordMilestone(S, `ก้าวข้ามปี ค.ศ. 1353 เข้าสู่ยุคขุนศึกแห่งปี ${S.year}`);
  const started = startSeason(S, opts);
  return { ok: true, ...started };
}

// ฉายาจากสิ่งที่ทำจริงตลอดรอบ (เช็กจากสถิติจริงทุกเงื่อนไข)
export function titles(S) {
  const t = [];

  if (S.done <= 4) {
    if (S.stats.given >= 250) t.push('granary-opener');
    if (S.stats.highTaxUsed || S.home.tax >= 3) t.push('bloodsucker');
    if (S.local.campCleared) t.push('bandit-hunter');
    if (S.local.crowd > 0 && S.local.refused > S.local.crowd * 0.85) t.push('shut-gate');
    if (S.local.crowd - S.local.refused > 250) t.push('open-gate');
    if (S.local.sentQuota >= S.local.quotaDue && S.local.sentDraft >= S.local.draftDue) t.push('loyal-post');
    if (!S.local.sentQuota && !S.local.sentDraft) t.push('quiet-rebel');
    return t.length ? t : ['nobody'];
  }

  // ฉายารอบ 3 ปีขึ้นไป
  if (S.stats.joinedPeaceful >= 3 && S.stats.tookByForce === 0) t.push('shield');
  if (S.stats.tookByForce >= 2) t.push('taker');
  if (S.stats.usedTwoBooks) t.push('two-books');
  if (S.tier >= 2 && S.stats.closeSide === 'yuan' && S.factions.yuan.affinity >= 60) {
    t.push('loyal-fort');
  } else if (S.tier >= 2 && S.stats.closeSide === 'rebel' && S.local.rebelAffinity >= 60) {
    t.push('red-fort');
  } else if (S.tier >= 2 && S.stats.closeWin && !S.diplomacy?.lord) {
    t.push('independent-fort');
  }
  if (S.stats.unpaid > 0) t.push('empty-barracks');
  if (S.stats.given >= 250) t.push('granary-opener');
  if (S.stats.highTaxUsed) t.push('bloodsucker');
  if (S.local.campCleared && S.stats.wonN > 0 && t.length === 0) t.push('bandit-hunter');
  return t.length ? t : ['survivor'];
}
