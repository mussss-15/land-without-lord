import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG, C, BUILDINGS, FORT, LOY, WANT, CURRENT_VERSION } from '../src/engine/config.js';
import { mulberry32, r01, pickNotSame, pickUnique } from '../src/engine/rng.js';
import {
  createInitialState,
  migrateSave,
  validateSave,
  serializeSave,
  parseSave,
  seasonIndex,
} from '../src/engine/state.js';

test('Task 1: config constants are deeply frozen and match calibrated v5 balance', () => {
  assert.equal(CURRENT_VERSION, 5);
  assert.equal(FORT.close.bothPaidScale, 0.85);
  assert.equal(FORT.close.unpaidScale, 0.6);
  assert.equal(FORT.close.paidThreshold, 0.99);
  assert.equal(LOY.friendDead, -3);
  assert.equal(Object.keys(BUILDINGS).length, 11);
  assert.equal(Object.keys(CONFIG.ETHNICITIES).length, 4);
  assert.equal(Object.keys(CONFIG.PLAYER_STANCES).length, 3);
  assert.equal(Object.keys(CONFIG.UNIT_BRANCHES).length, 4);

  assert.throws(() => { C.quota = 999; }, TypeError);
  assert.throws(() => { FORT.close.bothPaidScale = 0.9; }, TypeError);
  assert.throws(() => { FORT.vill[0].pop = 1; }, TypeError);
  assert.throws(() => { LOY.friendDead = -2; }, TypeError);
  assert.throws(() => { BUILDINGS.canal.wood = 0; }, TypeError);
  assert.throws(() => { CONFIG.C.eat = 0; }, TypeError);
  assert.throws(() => { CONFIG.ETHNICITIES.hans.th = 'x'; }, TypeError);
  assert.throws(() => { CONFIG.UNIT_BRANCHES.cav.maxShare = 1; }, TypeError);
});

test('Task 1: mulberry32 PRNG is deterministic for the same seed', () => {
  const a = mulberry32(4821);
  const b = mulberry32(4821);
  const seqA = Array.from({ length: 10 }, () => a());
  const seqB = Array.from({ length: 10 }, () => b());
  assert.deepEqual(seqA, seqB);

  const c = mulberry32(4822);
  assert.notEqual(seqA[0], c());

  assert.equal(r01(42, 3, 9), r01(42, 3, 9));

  const picked = pickNotSame(mulberry32(7), ['late', 'horses', 'family'], 'late');
  assert.notEqual(picked, 'late');

  const uniq = pickUnique(mulberry32(11), [1, 2, 3, 4, 5], 3);
  assert.equal(uniq.length, 3);
  assert.equal(new Set(uniq).size, 3);
});

test('Task 1: initial state matches Save Schema v5 and survives JSON round-trip', () => {
  const S = createInitialState(4821);
  assert.equal(S.v, 5);
  assert.equal(S.seed, 4821);
  assert.equal(S.turnPhase, 'play');
  assert.equal(seasonIndex(S), 0);
  assert.equal(S.home.civ, 590);
  assert.equal(S.home.men, 30);
  assert.deepEqual(S.home.units, { spear: 20, sword: 0, ranged: 10, cav: 0 });
  assert.equal(S.home.hands, 265);
  assert.equal(S.player.name, 'เฉินอี้');
  assert.equal(S.home.name, 'บ้านหินขาว');
  assert.equal(S.player.ethnicity, 'hans');
  assert.equal(S.player.stance, 'independent');
  assert.equal(S.player.age, 24);
  assert.equal(S.local.villages.length, 5);
  assert.deepEqual(
    S.local.villages.map(v => v.id),
    ['bai', 'huang', 'mkt', 'ferry', 'meng'],
  );
  assert.deepEqual(
    Object.keys(S.factions),
    ['yuan', 'fang', 'tianwan', 'song', 'zhu', 'zhou', 'han', 'xia', 'li', 'chen'],
  );
  assert.equal(S.factions.yuan.born, true);
  assert.equal(S.factions.fang.born, true);
  assert.equal(S.factions.zhou.born, false);
  assert.equal(S.world.cities.jiqing.name, 'จี๋ชิ่ง');
  assert.equal(S.diplomacy.lord, null);

  const check = validateSave(S);
  assert.equal(check.ok, true, `validateSave failed: ${check.issues.join(', ')}`);

  const json = serializeSave(S);
  assert.equal(json.includes('<svg'), false);
  assert.equal(json.includes('undefined'), false);

  const parsed = parseSave(json);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.state, S);

  // Determinism of initial state for same seed
  assert.deepEqual(createInitialState(4821), S);
});

test('Task 1: activeBattle JSON round-trip and validation rejects SVG/corrupt/newer saves', () => {
  const S = createInitialState(101);
  S.turnPhase = 'end-battles';
  S.activeBattle = {
    where: 'raid',
    field: 'rampart',
    season: 'winter',
    know: true,
    ph: 2,
    men: [45, 45, 45],
    ord: ['hold', 'charge', 'shoot'],
    laneBranch: ['spear', 'sword', 'cav'],
    laneRanged: [15, 15, 15],
    trickUsed: false,
    p2Trick: null,
    targetVillageId: null,
    attacker: 'rebel',
    foeTotal: 360,
    engine: {
      seed: 101,
      round: 2,
      max: 6,
      field: 'rampart',
      season: 'winter',
      rain: false,
      tier: 2,
      gen: [null, null],
      sq: [[], []],
      used: {},
      log: [],
      over: null,
    },
  };
  const roundTrip = parseSave(serializeSave(S));
  assert.equal(roundTrip.ok, true);
  assert.deepEqual(roundTrip.state.activeBattle, S.activeBattle);

  // Reject SVG inside save
  const badSvg = createInitialState(5);
  badSvg.player.name = '<svg><rect/></svg>';
  assert.equal(validateSave(badSvg).ok, false);

  // Reject newer version without deleting
  const future = parseSave(JSON.stringify({ v: 99, seed: 1 }));
  assert.equal(future.ok, false);
  assert.equal(future.error, 'newer-version');
  assert.equal(future.version, 99);

  // Reject corrupt JSON
  const corrupt = parseSave('{not-json');
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.error, 'corrupt-json');

  // Migrate v1 save cleanly to v5 (converting legacy refugee crisis into choiceQueue)
  const v1 = {
    v: 1, seed: 7, year: 1351, q: 1, done: 1,
    civ: 570, hands: 245, men: 30, vet: 1, arms: 0, away: 20,
    house: 500, store: 300, cap: 500, silver: 140, wood: 500, iron: 120,
    land: 3300, sown: 3300, care: 1,
    jobs: { farm: 165, forest: 20, craft: 0, haul: 0, build: 60 },
    tax: 2, send: 140, draft: 20, orders: 3, hauled: 0,
    built: { tower: 1 }, queue: [], heart: 50, court: 58, fame: 20,
    dry: false, camp: 52, campSeen: 0, campGone: 0,
    crowd: 460, crisis: 'refugee', refused: 0, foes: 0, tents: 0,
    given: 0, trained: 1, asked: 0, rank: 1, sentQuota: 0, sentDraft: 20,
    lastRaid: null, log: [{ y: 1351, q: 0, k: 'draft', v: { n: 20 } }],
    dead: 0, fled: 0, hungry: 0, won: 0,
  };
  const migrated = migrateSave(v1);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.state.v, 5);
  assert.equal(migrated.state.factions.yuan.affinity, 58);
  assert.equal(migrated.state.crisis, null);
  assert.equal(migrated.state.local.choiceQueue.some(x => x.id === 'refugee-wave' && x.params.crowd === 460), true);
  assert.equal(migrated.state.local.villages.length, 5);

  // Migrate v2 save cleanly to v5
  const v2 = JSON.parse(serializeSave(createInitialState(8)));
  v2.v = 2;
  delete v2.home.name;
  delete v2.player.origin;
  delete v2.player.stats;
  delete v2.player.ethnicity;
  delete v2.player.stance;
  delete v2.sandbox;
  const migrated2 = migrateSave(v2);
  assert.equal(migrated2.ok, true);
  assert.equal(migrated2.state.v, 5);
  assert.ok(migrated2.state.home.name);
  assert.ok(migrated2.state.player.stats);
  assert.equal(migrated2.state.player.ethnicity, 'hans');
  assert.equal(migrated2.state.player.stance, 'independent');
  assert.ok(migrated2.state.sandbox);
});

// ==================== Task 2 Tests ====================
import { createRequire } from 'node:module';
import {
  people,
  need,
  idle,
  crop,
  months,
  calendar,
  runOut,
  output,
  forecast,
  setJob,
  setTax,
  setSendQuota,
  setDraft,
  canBuild,
  build,
  cancel,
  relief,
  price,
  tradeMax,
  trade,
  recruitMax,
  recruit,
  train,
  scout,
  admit,
  ask,
  askList,
  resolveSeasonEconomy,
  trimJobs,
  canalCoverage,
  uncoveredLand,
} from '../src/engine/economy.js';
import {
  army,
  foe,
  foeCount,
  raidDueYear1,
  createYear1BattleSpec,
  startBattleEngine,
  settleBattle,
  splitLanes,
} from '../src/engine/battle.js';
import { mulberry32 as prng } from '../src/engine/rng.js';

const require = createRequire(import.meta.url);
const LegacyRules = require('../game-kit/js/rules.js');

function advanceLegacyStyleYear1(S) {
  S.done++;
  S.q = (S.q + 1) % 4;
  if (!S.q) S.year++;
  S.home.orders = S.home.ordersMax;
  S.home.hauled = 0;
  trimJobs(S);
  S.home.jobs.farm = Math.min(need(S), S.home.hands);
  for (const k of ['craft', 'forest', 'build', 'haul']) S.home.jobs[k] = 0;
  if (S.q === 1 && !S.local.crowd) {
    S.local.crowd = 440 + Math.round(prng(S.seed * 17 + 3)() * 80);
    S.crisis = { on: 'refugee', n: S.local.crowd };
  }
}

test('Task 2: Year 1 per-season harvest (Spring/Summer/Autumn, Winter=0) runs in Node with exact forecast parity', () => {
  assert.equal(typeof globalThis.window, 'undefined');

  for (const seed of [1, 2, 3, 7, 15]) {
    for (const buildCanal of [true, false]) {
      const S = createInitialState(seed);
      let annualHarvest = 0;

      for (let q = 0; q < 4; q++) {
        if (q === 0) {
          assert.equal(build(S, 'tower'), '');
          assert.equal(build(S, buildCanal ? 'canal' : 'smith'), '');
          assert.equal(train(S), '');
          setJob(S, 'farm', 220);
          setJob(S, 'forest', 20);
          setJob(S, 'build', 25);
        } else if (q === 1) {
          assert.equal(admit(S, 150, false), '');
          assert.equal(build(S, 'granary'), '');
          setJob(S, 'farm', need(S));
          setJob(S, 'forest', 40);
          setJob(S, 'build', 50);
        } else if (q === 2) {
          setTax(S, 2);
          assert.equal(build(S, 'fence'), '');
          assert.equal(recruit(S, 20), '');
          assert.equal(train(S), '');
          setJob(S, 'farm', need(S));
          setJob(S, 'build', 30);
          setJob(S, 'forest', 10);
        } else if (q === 3) {
          assert.equal(need(S), 0, 'Winter must allow zero farming');
          assert.equal(build(S, 'huts'), '');
          assert.equal(ask(S), '');
          assert.equal(build(S, 'clear'), '');
          setJob(S, 'build', 60);
          setJob(S, 'forest', 60);
          setJob(S, 'craft', 80);
        }

        const f = forecast(S);
        const beforeStore = S.home.store;
        const beforeHouse = S.home.house;
        const beforeSilver = S.home.silver;
        const beforeWood = S.home.wood;
        const beforeIron = S.home.iron;
        const isUnprotectedSummerDrought = q === 1 && S.home.dry && !S.home.built.canal;

        const repNew = resolveSeasonEconomy(S);
        annualHarvest += repNew.harvest;

        if (q < 3) {
          assert.ok(repNew.harvest > 0, `seed=${seed} q=${q} must harvest rice`);
        } else {
          assert.equal(repNew.harvest, 0, `seed=${seed} q=3 winter must have 0 harvest`);
        }

        // forecast() must match actual post-economy deltas 100% (except hidden Summer drought without canal)
        if (!isUnprotectedSummerDrought) {
          assert.equal(Math.round(S.home.store - beforeStore), f.store, `seed=${seed} q=${q} store forecast`);
          assert.equal(Math.round(S.home.house - beforeHouse), f.house, `seed=${seed} q=${q} house forecast`);
          assert.equal(Math.round(f.short), repNew.short, `seed=${seed} q=${q} short forecast`);
        }
        assert.equal(Math.round(S.home.silver - beforeSilver), f.silver, `seed=${seed} q=${q} silver forecast`);
        assert.equal(Math.round(S.home.wood - beforeWood), f.wood, `seed=${seed} q=${q} wood forecast`);
        assert.equal(Math.round(S.home.iron - beforeIron), f.iron, `seed=${seed} q=${q} iron forecast`);
        assert.ok(S.home.store >= 0 && S.home.house >= 0 && S.home.wood >= 0 && S.home.silver >= 0);

        advanceLegacyStyleYear1(S);
      }

      if (!S.home.dry || buildCanal) {
        assert.equal(
          annualHarvest,
          Math.round(3300 * (1 - C.seed) * C.yieldScale),
          `seed=${seed} 3-season sum matches annual capacity`,
        );
      }
    }
  }
});

test('Task 2: forecast() matches endSeason() even when store < quota or grain spoils', () => {
  const S = createInitialState(10);
  S.q = 2;
  S.home.sown = 3300;
  S.home.care = 1;
  S.home.jobs.farm = 220;
  S.home.store = 50;
  S.home.cap = 200;
  setTax(S, 4); // 45% tax -> forces spoil > 0
  setSendQuota(S, 140);

  const f = forecast(S);
  assert.ok(f.z.spoil > 0, 'expected grain spoilage');
  const beforeStore = S.home.store;
  const beforeHouse = S.home.house;
  resolveSeasonEconomy(S);
  assert.equal(Math.round(S.home.store - beforeStore), f.store);
  assert.equal(Math.round(S.home.house - beforeHouse), f.house);

  // Edge case: store too low to pay full quota
  const S2 = createInitialState(10);
  S2.q = 2;
  S2.home.sown = 100;
  S2.home.jobs.farm = 10;
  S2.home.store = 40;
  setTax(S2, 0);
  setSendQuota(S2, 140);
  const f2 = forecast(S2);
  const b2 = S2.home.store;
  resolveSeasonEconomy(S2);
  assert.equal(Math.round(S2.home.store - b2), f2.store);
});

test('Task 2: canal coverage formula, build/cancel, trade modifiers & wood/iron selling, and scout/askList', () => {
  const S = createInitialState(4);
  assert.equal(canalCoverage(S), 0);
  assert.equal(uncoveredLand(S), 3300);

  // Build and cancel refunds wood/iron/order
  const wood0 = S.home.wood;
  const orders0 = S.home.orders;
  assert.equal(build(S, 'tower'), '');
  assert.equal(S.home.wood, wood0 - 250);
  assert.equal(S.home.orders, orders0 - 1);
  assert.equal(cancel(S, 'tower'), '');
  assert.equal(S.home.wood, wood0);
  assert.equal(S.home.orders, orders0);

  // Year 2 buildings blocked in Year 1
  assert.notEqual(canBuild(S, 'earthwall'), '');

  // Partial canal coverage during Summer drought when worked land > 4200
  S.q = 1;
  S.home.dry = true;
  S.home.built.canal = 1;
  S.home.land = 6000;
  S.home.hands = 500;
  S.home.jobs.farm = 400; // 400 * 20 >= 6000 mu tended
  assert.equal(canalCoverage(S), 4200);
  assert.equal(uncoveredLand(S), 1800);
  const rep = resolveSeasonEconomy(S);
  const expectedCare = 1 - 0.2 * (1800 / 6000);
  const seasonalFactor = (1 - C.seed) * C.seasonHarvestShare[1] * C.yieldScale;
  assert.ok(Math.abs(S.home.care - expectedCare) < 1e-9);
  assert.equal(rep.drought, Math.round(1800 * seasonalFactor * 0.2));
  assert.equal(rep.saved, Math.round(4200 * seasonalFactor * 0.2));

  // Trade modifiers (red-turban rice x1.3, saltShortage +10%) + selling wood & iron
  const T = createInitialState(9);
  T.q = 1; // t = 1
  assert.equal(price(T, 'rice', false), 1);
  T.world.modifiers.ricePriceMult = 1.3;
  T.world.modifiers.ricePriceUntil = 2;
  assert.ok(Math.abs(price(T, 'rice', false) - 1.3) < 1e-9);
  assert.ok(Math.abs(price(T, 'rice', true) - 0.85) < 1e-9); // sell price unchanged
  T.world.modifiers.saltShortage = true;
  assert.ok(Math.abs(price(T, 'rice', false) - 1.43) < 1e-9);
  assert.ok(Math.abs(price(T, 'wood', false) - 0.02 * 1.1) < 1e-9);
  assert.ok(Math.abs(price(T, 'wood', true) - 0.02 * 0.85) < 1e-9);
  assert.ok(Math.abs(price(T, 'iron', true) - 0.1 * 0.85) < 1e-9);

  setJob(T, 'farm', 0);
  setJob(T, 'haul', 25);
  assert.ok(tradeMax(T, 'rice', false) > 0);
  assert.equal(trade(T, 'rice', 20, false), '');
  assert.equal(T.home.store, 360);

  const silverBeforeWood = T.home.silver;
  const woodBeforeSell = T.home.wood;
  assert.ok(tradeMax(T, 'wood', true) >= 200);
  assert.equal(trade(T, 'wood', 200, true), '');
  assert.equal(T.home.wood, woodBeforeSell - 200);
  assert.ok(Math.abs(T.home.silver - (silverBeforeWood + 200 * 0.02 * 0.85)) < 1e-9);

  const silverBeforeIron = T.home.silver;
  const ironBeforeSell = T.home.iron;
  assert.ok(tradeMax(T, 'iron', true) >= 50);
  assert.equal(trade(T, 'iron', 50, true), '');
  assert.equal(T.home.iron, ironBeforeSell - 50);
  assert.ok(Math.abs(T.home.silver - (silverBeforeIron + 50 * 0.1 * 0.85)) < 1e-9);

  T.home.orders = 2;
  assert.equal(scout(T), '');
  assert.equal(T.local.campSeen, true);
  assert.equal(askList(T).length, 4);
});

test('Task 2: Year 1 battles (army, foe, War.Engine, settleBattle camp & raid)', () => {
  // Load War.Engine in test sandbox only (src/engine/ never touches window)
  const prevWin = globalThis.window;
  globalThis.window = globalThis;
  require('../game-kit/js/war.js');
  const Engine = globalThis.War.Engine;
  globalThis.window = prevWin;

  const S = createInitialState(5);
  S.home.men = 60;
  S.home.arms = 50;
  S.home.vet = 2;
  S.local.campSeen = true;

  // Verify army() and foe() match LegacyRules
  const L = LegacyRules.start(5);
  L.men = 60; L.arms = 50; L.vet = 2;
  assert.deepEqual(army(S, [20, 20, 20]), LegacyRules.army(L, [20, 20, 20]));
  assert.deepEqual(foe(S, 'camp'), LegacyRules.foe(L, 'camp'));
  assert.deepEqual(foe(S, 'raid'), LegacyRules.foe(L, 'raid'));

  // Run camp battle to completion
  const spec = createYear1BattleSpec(S, 'camp');
  assert.equal(spec.field, 'forest');
  assert.equal(spec.know, true);
  const ab = startBattleEngine(S, spec, Engine);
  while (!ab.engine.over) {
    ab.engine = Engine.round(ab.engine, ['hold', 'hold', 'hold'], null);
  }
  const res = Engine.result(ab.engine);
  const out = settleBattle(S, spec, res);
  assert.equal(out.where, 'camp');
  assert.equal(S.log[S.log.length - 1].k, res.win ? 'camp-won' : 'camp-lost');
  if (res.win) {
    assert.equal(S.local.campGone, true);
    assert.equal(S.home.silver, 180);
  }

  // Test raid loss penalties
  const S2 = createInitialState(8);
  S2.q = 2;
  S2.local.foes = 40;
  assert.equal(raidDueYear1(S2), true);
  const house0 = S2.home.house;
  const store0 = S2.home.store;
  const raidSpec = createYear1BattleSpec(S2, 'raid');
  const lossRes = {
    win: false,
    us: [{ dead: 5 }],
    foe: [{ dead: 3 }],
    captured: 0,
  };
  const raidOut = settleBattle(S2, raidSpec, lossRes);
  assert.equal(raidOut.win, false);
  assert.equal(S2.local.raided, true);
  assert.equal(S2.home.house, house0 - Math.round(house0 * 0.14));
  assert.equal(S2.home.store, store0 - Math.round(store0 * 0.4));
  assert.equal(raidOut.loot, Math.round(house0 * 0.14) + Math.round(store0 * 0.4));
  assert.equal(S2.log[S2.log.length - 1].k, 'raid-lost');
  assert.equal(S2.log[S2.log.length - 1].q, 2);
});

// ==================== Task 3 Tests ====================
import {
  hire,
  hireMax,
  setSendRebel,
  fortChecklist,
  isFortQualified,
  resolvePostFoodEconomy,
  resolvePostBattleMoodAndFort,
} from '../src/engine/economy.js';
import {
  villageName,
  getVillage,
  totalVillageGuards,
  homeMen,
  protectVillage,
  setVillageGuard,
  aidVillage,
  absorbVillage,
  stepVillageTrustAndJoin,
  stepVillageRevolts,
  villageMapOwners,
} from '../src/engine/villages.js';
import {
  frontUnit,
  backUnit,
  getActiveGeneralBonus,
  createForceVillageBattleSpec,
  buildSeasonalBattles,
  createTwoEnvoysCrisis,
  evaluateTwoEnvoys,
  resolveTwoEnvoys,
} from '../src/engine/battle.js';

function getWarEngine() {
  const prevWin = globalThis.window;
  globalThis.window = globalThis;
  require('../game-kit/js/war.js');
  const Engine = globalThis.War.Engine;
  globalThis.window = prevWin;
  return Engine;
}

test('Task 3: Year 2 fort buildings, troop equipment upgrade, hire, and negative wage desertion', () => {
  const S = createInitialState(12);
  S.year = 1352;
  S.q = 0;
  S.home.orders = 4;
  S.home.ordersMax = 4;
  S.home.wood = 4000;
  S.home.silver = 150;
  S.home.men = 100;
  S.home.arms = 20;

  assert.equal(frontUnit(S), 'fork');
  assert.equal(backUnit(S), 'sling');

  // Hire mercenaries (come with arms)
  assert.equal(hireMax(S), 40);
  assert.equal(hire(S, 40), '');
  assert.equal(S.home.men, 140);
  assert.equal(S.home.arms, 60);
  assert.equal(S.home.silver, 30);
  assert.equal(S.log[S.log.length - 1].k, 'hired');

  // Build granary2 & barracks
  assert.equal(build(S, 'granary2'), '');
  assert.equal(build(S, 'barracks'), '');
  S.home.jobs.build = 200;
  S.home.jobs.craft = 0;
  S.home.silver = 5; // wage for 140 men = (140 - 60) * 0.25 = 20 -> silver will go -15!

  const rep = resolveSeasonEconomy(S);
  assert.equal(S.home.built.granary2, 1);
  assert.equal(S.home.built.barracks, 1);
  assert.equal(S.home.cap, 3500);

  // Post-food wage shortfall -> soldiers return to farming, keeping armory weapons intact
  const armsBeforeQuit = S.home.arms;
  resolvePostFoodEconomy(S, rep);
  assert.equal(S.home.silver, 0);
  const wageDue = Math.max(0, 140 - FORT.wageFree) * FORT.wage;
  const expectedQuit = Math.round(((wageDue - 5) / FORT.wage) * 0.5);
  assert.equal(rep.unpaid, expectedQuit);
  assert.equal(S.stats.unpaid, expectedQuit);
  assert.equal(S.home.men, 140 - expectedQuit);
  assert.equal(S.home.arms, armsBeforeQuit, 'quitting soldiers leave weapons in armory');
  assert.equal(S.log.some(l => l.k === 'unpaid' && l.v.n === expectedQuit), true);

  // Equipment upgrades with >=60% arms + barracks
  S.home.arms = S.home.men;
  assert.equal(frontUnit(S), 'spear');
  assert.equal(backUnit(S), 'hunter');

  // Without barracks -> bamboo + sling
  S.home.built.barracks = 0;
  assert.equal(frontUnit(S), 'bamboo');
  assert.equal(backUnit(S), 'sling');
});

test('Task 3: 5 villages trust/join (Meng half rate), force capture, and revolt when guard < 20', () => {
  const Engine = getWarEngine();
  const S = createInitialState(21);
  S.year = 1352;
  S.q = 0;
  S.home.orders = 4;
  S.home.men = 120;
  S.home.store = 500;

  // Map owners start all neutral (including ferry per Rule #8)
  const owners0 = villageMapOwners(S);
  assert.deepEqual(owners0, {
    bai: 'neutral',
    huang: 'neutral',
    mkt: 'neutral',
    ferry: 'neutral',
    meng: 'neutral',
  });

  // Protect bai (+1/season) and aid bai (+1) -> total +2 at end of season 1, joins at +3
  assert.equal(protectVillage(S, 'bai'), '');
  assert.equal(totalVillageGuards(S), 15);
  assert.equal(homeMen(S), 105);
  assert.equal(aidVillage(S, 'bai'), '');
  assert.equal(getVillage(S, 'bai').trust, 1);

  // Aid meng (proud -> +0.5 only!)
  assert.equal(aidVillage(S, 'meng'), '');
  assert.equal(getVillage(S, 'meng').trust, 0.5);

  // End season 1: bai guard (+1 -> 2), not yet joined
  stepVillageTrustAndJoin(S);
  assert.equal(getVillage(S, 'bai').trust, 2);
  assert.equal(getVillage(S, 'bai').in, false);

  // End season 2: bai guard (+1 -> 3), joins peacefully!
  const civBefore = S.home.civ;
  stepVillageTrustAndJoin(S);
  assert.equal(getVillage(S, 'bai').in, true);
  assert.equal(S.home.civ, civBefore + 420);
  assert.equal(S.stats.joinedPeaceful, 1);
  assert.equal(villageMapOwners(S).bai, 'us');

  // Free guard adjustment for joined village
  assert.equal(setVillageGuard(S, 'bai', 0), '');
  assert.equal(getVillage(S, 'bai').guard, 0);

  // Force capture meng uses siege1 field; huang uses village field
  S.home.orders = 4;
  S.home.men = 200;
  const mengAttempt = createForceVillageBattleSpec(S, 'meng', Engine);
  assert.equal(mengAttempt.ok, true);
  assert.equal(mengAttempt.spec.field, 'siege1');
  const huangAttempt = createForceVillageBattleSpec(S, 'huang', Engine);
  assert.equal(huangAttempt.ok, true);
  assert.equal(huangAttempt.spec.field, 'village');

  // Settle forced capture win
  settleBattle(S, huangAttempt.spec, { win: true, us: [{ dead: 4 }], foe: [{ dead: 15 }], captured: 0 });
  const huang = getVillage(S, 'huang');
  assert.equal(huang.in, true);
  assert.equal(huang.bySword, 1);
  assert.equal(S.log[S.log.length - 1].k, 'taken');

  // Safe from revolt when guard >= 20
  setVillageGuard(S, 'huang', 20);
  for (let i = 0; i < 9; i++) {
    S.done = i;
    stepVillageRevolts(S);
  }
  assert.equal(huang.in, true);
  assert.equal(huang.bySword, 0, 'bySword should clear after 8 seasons');

  // Revolt occurs across seeds when bySword active and guard < 20
  let revolted = false;
  for (let seed = 1; seed <= 50; seed++) {
    const RState = createInitialState(seed);
    RState.year = 1352;
    RState.done = 5;
    const v = getVillage(RState, 'huang');
    absorbVillage(RState, v, true);
    v.guard = 0;
    const res = stepVillageRevolts(RState);
    if (res.length > 0) {
      revolted = true;
      assert.equal(v.in, false);
      assert.equal(v.trust, -1);
      assert.equal(RState.stats.revolts, 1);
      assert.equal(RState.log[RState.log.length - 1].k, 'revolt');
      break;
    }
  }
  assert.equal(revolted, true, 'expected unguarded captured village to revolt on some seed');
});

test('Task 3: rebel tribute, bothCap 55, heavy tax flee, forage battles, and fort qualification', () => {
  const Engine = getWarEngine();
  const S = createInitialState(33);
  S.year = 1352;
  S.q = 2;
  S.home.civ = 2100;
  S.home.men = 160;
  S.home.store = 1500;
  S.home.silver = 500;
  S.home.built.earthwall = 1;
  S.home.built.barracks = 1;
  S.local.rebelUnlocked = true;
  S.local.quotaDue = 500;
  S.local.send = 500;
  S.local.rebelDue = 400;
  setSendRebel(S, 400);
  S.factions.yuan.affinity = 80;
  S.local.rebelAffinity = 80;
  S.home.tax = 4; // 45% -> 11% flee

  const rep = resolveSeasonEconomy(S);
  resolvePostFoodEconomy(S, rep);
  // Both paid > 50% -> both capped at 55!
  assert.equal(S.factions.yuan.affinity, 55);
  assert.equal(S.local.rebelAffinity, 55);
  assert.equal(S.stats.usedTwoBooks, true);
  assert.ok(rep.taxFled > 0);
  assert.equal(S.log.some(l => l.k === 'tax-fled'), true);

  // Fort qualification check
  S.home.civ = 2100;
  S.home.men = 160;
  S.home.store = 500;
  S.home.heart = 60;
  assert.equal(isFortQualified(S), true);
  assert.equal(fortChecklist(S).every(x => x[1]), true);
  resolvePostBattleMoodAndFort(S, rep);
  assert.equal(S.tier, 2);
  assert.equal(S.home.fortReachedAt, S.done + 1);

  // Spring forage battle when rebel < 30 and yuan < 25
  const S2 = createInitialState(33);
  S2.year = 1352;
  S2.q = 0;
  S2.local.rebelAffinity = 20;
  S2.factions.yuan.affinity = 15;
  const springBattles = buildSeasonalBattles(S2, Engine);
  assert.equal(springBattles.length, 2);
  assert.equal(springBattles[0].where, 'forage');
  assert.equal(springBattles[0].attacker, 'rebel');
  assert.equal(springBattles[1].where, 'forage');
  assert.equal(springBattles[1].attacker, 'yuan');
});

test('Task 3: two-envoys all modes (one 1x, both 0.6x, none 1.6x, half 1.3x), guard=0, loss penalties, and log keys', () => {
  const Engine = getWarEngine();

  function makeFortState(seed = 77) {
    const S = createInitialState(seed);
    S.year = 1353;
    S.q = 3;
    S.done = 11;
    S.tier = 2;
    S.home.civ = 2400;
    S.home.men = 200;
    S.home.arms = 200;
    S.home.store = 1000;
    S.home.built.earthwall = 1;
    S.home.built.barracks = 1;
    S.factions.yuan.affinity = 70;
    S.local.rebelAffinity = 40;
    // Join bai (pop 420) and mkt (pop 300) with guards posted
    const bai = getVillage(S, 'bai');
    const mkt = getVillage(S, 'mkt');
    bai.in = true; bai.guard = 15;
    mkt.in = true; mkt.guard = 20;
    S.crisis = createTwoEnvoysCrisis(S);
    return S;
  }

  // Case 1: One side paid full (yuan) -> 1.0x, +help (yuan affinity 70 >= helpAt), rebel attacks
  const S1 = makeFortState();
  assert.equal(S1.crisis.rice, 300);
  assert.equal(S1.crisis.men, 70);
  const evOne = evaluateTwoEnvoys(S1, { yuanRice: 300, yuanMen: 70, rebelRice: 0, rebelMen: 0 });
  assert.equal(evOne.mode, 'one');
  assert.equal(evOne.scale, 1);
  assert.equal(evOne.attacker, 'rebel');
  assert.equal(evOne.gaveTo, 'yuan');
  assert.equal(evOne.helpMen, FORT.close.help);

  const resOne = resolveTwoEnvoys(S1, { yuanRice: 300, yuanMen: 70, rebelRice: 0, rebelMen: 0 }, Engine);
  assert.equal(totalVillageGuards(S1), 0, 'all village guards must be recalled (guard=0)');
  assert.equal(S1.home.store, 700);
  assert.equal(S1.home.men, 200 - 70 + FORT.close.help);
  assert.equal(S1.stats.helped, true);
  assert.equal(resOne.spec.field, 'rampart');
  // Lose close battle -> loses half store, smallest pop village (mkt 300 < bai 420), sets lord='rebel', does NOT set over
  settleBattle(S1, resOne.spec, { win: false, us: [{ dead: 25 }], foe: [{ dead: 10 }], captured: 0 });
  assert.equal(S1.home.store, 350);
  assert.equal(getVillage(S1, 'mkt').in, false, 'smallest pop village mkt should be lost');
  assert.equal(getVillage(S1, 'bai').in, true, 'larger village bai should remain');
  assert.equal(S1.diplomacy.lord, 'rebel');
  assert.equal(S1.stats.over, null);
  assert.equal(S1.log[S1.log.length - 1].k, 'close-lost');
  assert.equal(S1.log[S1.log.length - 1].v.village, villageName('mkt'));

  // Case 1b: One side paid full, lost with NO joined villages -> close-lost-bare
  const S1b = makeFortState();
  for (const v of S1b.local.villages) { v.in = false; v.guard = 0; }
  const resOneBare = resolveTwoEnvoys(S1b, { yuanRice: 300, yuanMen: 70, rebelRice: 0, rebelMen: 0 }, Engine);
  settleBattle(S1b, resOneBare.spec, { win: false, us: [{ dead: 10 }], foe: [{ dead: 5 }], captured: 0 });
  assert.equal(S1b.home.store, 350);
  assert.equal(S1b.diplomacy.lord, 'rebel');
  assert.equal(S1b.log[S1b.log.length - 1].k, 'close-lost-bare');

  // Case 2: Both sides paid full -> bothPaidScale, no help, both affinities capped at 55, lower affinity (rebel 40 < yuan 70) attacks
  const S2 = makeFortState();
  const evBoth = evaluateTwoEnvoys(S2, { yuanRice: 300, yuanMen: 70, rebelRice: 300, rebelMen: 70 });
  assert.equal(evBoth.mode, 'both');
  assert.equal(evBoth.scale, FORT.close.bothPaidScale);
  assert.equal(evBoth.helpMen, 0);
  assert.equal(evBoth.attacker, 'rebel');
  const resBoth = resolveTwoEnvoys(S2, { yuanRice: 300, yuanMen: 70, rebelRice: 300, rebelMen: 70 }, Engine);
  assert.equal(S2.factions.yuan.affinity, 55);
  assert.equal(S2.local.rebelAffinity, 40);
  assert.equal(totalVillageGuards(S2), 0);
  // Test close-lost-both + lost-village
  settleBattle(S2, resBoth.spec, { win: false, us: [{ dead: 10 }], foe: [{ dead: 5 }], captured: 0 });
  const logs2 = S2.log.slice(-2).map(l => l.k);
  assert.deepEqual(logs2, ['close-lost-both', 'lost-village']);

  // Case 3: Neither paid (0/0) -> 1.6x, no help!
  const S3 = makeFortState();
  const evNone = evaluateTwoEnvoys(S3, { yuanRice: 0, yuanMen: 0, rebelRice: 0, rebelMen: 0 });
  assert.equal(evNone.mode, 'none');
  assert.ok(Math.abs(evNone.scale - 1.6) < 1e-9, `expected 1.6x, got ${evNone.scale}`);
  assert.equal(evNone.helpMen, 0);
  const expectedFoeNone = Math.round((FORT.close.foe + (2400 + 200) * FORT.close.rich) * 1.6);
  assert.equal(evNone.foeTotal, expectedFoeNone);
  const resNone = resolveTwoEnvoys(S3, { yuanRice: 0, yuanMen: 0, rebelRice: 0, rebelMen: 0 }, Engine);
  settleBattle(S3, resNone.spec, { win: true, us: [{ dead: 20 }], foe: [{ dead: 100 }], captured: 0 });
  assert.equal(S3.log[S3.log.length - 1].k, 'close-won-none');

  // Case 4: Half paid (50% to yuan, 0% to rebel) -> 1.3x, no help!
  const S4 = makeFortState();
  const evHalf = evaluateTwoEnvoys(S4, { yuanRice: 150, yuanMen: 35, rebelRice: 0, rebelMen: 0 });
  assert.equal(evHalf.mode, 'none');
  assert.ok(Math.abs(evHalf.scale - 1.3) < 1e-9, `expected 1.3x, got ${evHalf.scale}`);
  assert.equal(evHalf.helpMen, 0);
  assert.equal(evHalf.attacker, 'rebel');
  const resHalf = resolveTwoEnvoys(S4, { yuanRice: 150, yuanMen: 35, rebelRice: 0, rebelMen: 0 }, Engine);
  settleBattle(S4, resHalf.spec, { win: false, us: [{ dead: 20 }], foe: [{ dead: 10 }], captured: 0 });
  assert.deepEqual(S4.log.slice(-2).map(l => l.k), ['close-lost-none', 'lost-village']);
});

test('Task 3: general bonus (gen) is disabled at tier 1 and enabled at tier >= 2', () => {
  const Engine = getWarEngine();
  const S = createInitialState(50);
  S.home.men = 120;
  S.officers.list.push({
    id: 1,
    role: 'vanguard',
    seed: 19421,
    name: 'อู๋หย่งจง',
    specialty: 'combat',
    want: 'เกียรติ',
    wantKnown: false,
    joinedAt: 5,
    location: 'home',
    men: 100,
    rank: 1,
    ledger: [],
    rewardDue: [],
    omen: { active: false, left: 0, lurer: null, lastKey: null },
    lastSayKey: null,
    status: 'active',
  });

  // tier === 1 -> gen MUST be null
  S.tier = 1;
  assert.equal(getActiveGeneralBonus(S), null);
  const spec1 = createYear1BattleSpec(S, 'camp');
  const ab1 = startBattleEngine(S, spec1, Engine);
  assert.equal(ab1.engine.gen[0], null);

  // tier === 2 -> gen MUST be active
  S.tier = 2;
  const bonus = getActiveGeneralBonus(S);
  assert.ok(bonus && typeof bonus.บุก === 'number' && bonus.บุก > 0);
  const ab2 = startBattleEngine(S, spec1, Engine);
  assert.deepEqual(ab2.engine.gen[0], bonus);

  // Explicit disableGen override (for verify-fort.js Round 1)
  const abDisabled = startBattleEngine(S, spec1, Engine, { disableGen: true });
  assert.equal(abDisabled.engine.gen[0], null);
});

// ==================== Task 4 Tests ====================
import {
  checkFirstOfficer,
  createOfficer,
  loyaltySum,
  addLedgerEntry,
  fadeLedger,
  rewardCost,
  rewardOfficer,
  investigateOfficer,
  moveOfficer,
  stripOfficer,
  arrestOfficer,
  recordFriendDead,
  recordBattleWinForOfficers,
  recordArmyHungry,
  recentLedgerSentences,
  stepOfficersSeason,
} from '../src/engine/officers.js';
import { runOfficerVerification } from '../src/sim/verify-officers.js';

test('Task 4: first officer spawns only at year >= 1352 and men >= 100, and save stays SVG-free', () => {
  const S = createInitialState(42);
  S.year = 1351;
  S.home.men = 120;
  assert.equal(checkFirstOfficer(S), null, 'must not spawn in 1351');

  S.year = 1352;
  S.home.men = 99;
  assert.equal(checkFirstOfficer(S), null, 'must not spawn with < 100 men');

  S.home.men = 100;
  EngineAPI.syncUnitsToMen(S);
  const first = checkFirstOfficer(S);
  assert.ok(first);
  assert.equal(first.role, 'vanguard');
  assert.equal(first.wantKnown, false);
  assert.equal(first.location, 'home');
  assert.equal(first.status, 'active');
  assert.equal(checkFirstOfficer(S), null, 'must not spawn duplicate first officer');

  const check = validateSave(S);
  assert.equal(check.ok, true, `officer save invalid: ${check.issues.join(', ')}`);
});

test('Task 4: ledger cap +-8, 8-season fade toward 0, friendDead = -3, reward scaling & envy', () => {
  const S = createInitialState(99);
  S.year = 1352;
  S.home.orders = 10;
  S.home.silver = 1000;
  const a = createOfficer(S, { want: 'เงิน', rank: 1, men: 60 });
  const b = createOfficer(S, { want: 'ยศ', rank: 1, men: 40 });

  // Reward cost scales 40 * 2^(rank - 1)
  assert.equal(rewardCost(a, 'เงิน'), 40);
  a.rank = 2;
  assert.equal(rewardCost(a, 'เงิน'), 80);
  a.rank = 3;
  assert.equal(rewardCost(a, 'เงิน'), 160);
  a.rank = 1;

  // Matching want gives +2 and deducts 40 silver
  assert.equal(rewardOfficer(S, a.id, 'เงิน', { rng: () => 0.99 }), '');
  assert.equal(S.home.silver, 960);
  assert.equal(loyaltySum(a), 2);

  // Non-matching want gives +0.5; envy triggers when rng < 0.3
  assert.equal(rewardOfficer(S, a.id, 'เกียรติ', { rng: () => 0.1 }), '');
  assert.equal(loyaltySum(a), 2.5);
  assert.equal(loyaltySum(b), -1, 'other officer should get envy -1');

  // friendDead MUST be -3 (Rule #9)
  recordFriendDead(S, a.id, { chance: 1 });
  assert.equal(loyaltySum(b), -4, 'b had -1 + friendDead(-3) = -4');
  assert.equal(b.ledger[b.ledger.length - 1].pts, -3);

  // Cap at +-8
  for (let i = 0; i < 6; i++) addLedgerEntry(S, b, 'hungry', -1);
  assert.equal(loyaltySum(b), -8);

  // Fade after 8 seasons moves each entry 1 point toward 0 (including +0.5 -> 0)
  const c = createOfficer(S, { want: 'เกียรติ' });
  addLedgerEntry(S, c, 'got', 2);
  addLedgerEntry(S, c, 'other', 0.5);
  addLedgerEntry(S, c, 'friend-dead', -3);
  for (let i = 0; i < 8; i++) fadeLedger(c);
  assert.deepEqual(c.ledger.map(e => [e.k, e.pts]), [['got', 1], ['friend-dead', -2]]);

  // Recent ledger returns Thai sentences without numeric scores
  const lines = recentLedgerSentences(c, 3);
  assert.equal(lines.length, 2);
  assert.equal(typeof lines[0].text, 'string');
  assert.equal('pts' in lines[0], false);

  // Investigate reveals want immediately
  assert.equal(a.wantKnown, false);
  assert.equal(investigateOfficer(S, a.id), '');
  assert.equal(a.wantKnown, true);
});

test('Task 4: Act 1 disables omen/betrayal (resign only at <= -5), Act 2+ enforces omen before betrayal', () => {
  // Act 1: even at -8 loyalty and 100% men, MUST NEVER trigger omen or betrayal
  const S1 = createInitialState(13);
  S1.act = 1;
  S1.year = 1352;
  S1.home.men = 150;
  const o1 = createOfficer(S1, { want: 'เงิน', men: 150 });
  addLedgerEntry(S1, o1, 'friend-dead', -3);
  addLedgerEntry(S1, o1, 'stripped', -2);
  addLedgerEntry(S1, o1, 'ignored', -2);
  assert.equal(loyaltySum(o1), -7);

  let resigned = false;
  for (let step = 0; step < 30 && o1.status === 'active'; step++) {
    S1.done = 5 + step;
    const evs = stepOfficersSeason(S1, { act: 1 });
    assert.equal(evs.some(e => e.type === 'omen' || e.type === 'betray'), false, 'Act 1 must never omen/betray');
    if (evs.some(e => e.type === 'leave')) resigned = true;
  }
  assert.equal(resigned, true, 'Act 1 officer at <= -5 should eventually resign (25%/season)');
  assert.equal(o1.status, 'left');

  // Act 2+: must show omen first, never repeat consecutive omen key, and calm at >= -1
  const S2 = createInitialState(19);
  S2.act = 2;
  S2.year = 1354;
  S2.home.men = 200;
  S2.factions.yuan.born = S2.factions.yuan.alive = true;
  const o2 = createOfficer(S2, { want: 'ยศ', men: 100 }); // 50% power -> strong
  addLedgerEntry(S2, o2, 'friend-dead', -3);
  addLedgerEntry(S2, o2, 'moved', -1); // sum = -4

  // Force omen with duration 2 (left = 3) using deterministic rng = 0.01 then 0.9 for duration 2
  let call = 0;
  const seq = [0.1, 0.9, 0.2, 0.3, 0.3, 0.3];
  const ev1 = stepOfficersSeason(S2, { act: 2, rng: () => seq[call++] ?? 0.3 });
  assert.equal(ev1[0].type, 'omen');
  assert.equal(o2.omen.active, true);
  assert.equal(o2.status, 'active');
  const firstKey = o2.omen.lastKey;

  // Next season while still angry -> 2nd omen with DIFFERENT key (never repeats lastKey)
  const ev2 = stepOfficersSeason(S2, { act: 2, rng: () => 0.1 });
  assert.equal(ev2[0].type, 'omen');
  assert.notEqual(o2.omen.lastKey, firstKey, 'consecutive omen keys must not repeat');

  // Calm officer to >= -1 -> omen clears!
  addLedgerEntry(S2, o2, 'got', 2);
  addLedgerEntry(S2, o2, 'got', 2); // sum = 0 >= -1
  const ev3 = stepOfficersSeason(S2, { act: 2, rng: () => 0.1 });
  assert.equal(ev3[0].type, 'saved-omen');
  assert.equal(o2.omen.active, false);
  assert.equal(o2.status, 'active');

  // Arresting an innocent officer penalizes all other active officers with false-arrest (-1)
  const o3 = createOfficer(S2, { want: 'เงิน', men: 10 });
  const o4 = createOfficer(S2, { want: 'เกียรติ', men: 10 });
  S2.home.orders = 4;
  const arr = arrestOfficer(S2, o3.id, { rng: () => 0.9 });
  assert.equal(arr.ok, true);
  assert.equal(arr.resisted, false);
  assert.equal(o3.status, 'arrested');
  assert.equal(loyaltySum(o4), -1);
  assert.equal(o4.ledger[0].k, 'false-arrest');
});

test('Task 4: verify-officers simulation has 0% betrayal without omen and matches OFFICERS.md ordering', () => {
  const res = runOfficerVerification(200);
  assert.equal(res.totalBetNoOmen, 0, 'betrayal without omen MUST be 0%');
  const byName = Object.fromEntries(res.rows.map(r => [r.แบบ, r]));
  assert.ok(byName['ดูแลคน รู้ใจ'].หักหลัง < byName['มือใหม่ จำได้บ้าง'].หักหลัง);
  assert.ok(byName['มือใหม่ จำได้บ้าง'].หักหลัง < byName['ไม่เคยสนใจ'].หักหลัง);
  assert.ok(byName['ไม่เคยสนใจ']['โดนอย่างน้อยครั้ง%'] === 100);
});

// ==================== Task 5 Tests ====================
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as EngineAPI from '../src/engine/index.js';
import {
  loadContentNode,
  formatEntry,
  formatLogLine,
  getSeasonNews,
  newsQuarter,
} from '../src/content/loader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

test('Task 5: 3-beat events, Summer 1351 red-turban -> refugee order, news dedup & 1351 m4 shift', async () => {
  const bundle = await loadContentNode(REPO_ROOT);
  const WarEngine = getWarEngine();
  assert.equal(bundle.events.length, 12);
  assert.equal(Object.keys(EngineAPI.EVENT_RULES).length, 12);

  const S = EngineAPI.createInitialState(101);
  EngineAPI.startSeason(S, { eventsData: bundle.events });

  // End of Spring 1351 (t=0): rumor for red-turban AND shifted 1351 m4 news!
  const end0 = EngineAPI.beginEndSeason(S, { warEngine: WarEngine, eventsData: bundle.events });
  assert.equal(end0.phase, 'report');
  assert.equal(end0.report.rumors.length, 1);
  assert.equal(end0.report.rumors[0].id, 'red-turban');
  assert.ok(end0.report.rumors[0].text.includes('หินตาเดียว'));

  const spring1351News = getSeasonNews(bundle, S, 1351, 0);
  assert.equal(newsQuarter({ y: 1351, m: 4 }), 0);
  assert.ok(spring1351News.some(n => n.y === 1351 && n.m === 4), '1351 m4 must appear at end of Spring 1351');

  // Start of Summer 1351 (t=1): red-turban fires FIRST (modal with picture_first stoneman -> uprising) AND sets refugee crisis
  const adv1 = EngineAPI.advanceToNextSeason(S, { eventsData: bundle.events });
  assert.equal(adv1.finished, false);
  assert.equal(S.year, 1351);
  assert.equal(S.q, 1);
  assert.ok(S.events.activeModal, 'red-turban modal must be active');
  assert.equal(S.events.activeModal.id, 'red-turban');
  assert.equal(S.events.activeModal.picture_first, 'story:stoneman');
  assert.equal(S.events.activeModal.picture, 'story:uprising');
  assert.equal(S.world.cities.yingzhou.own, 'rebel');
  assert.equal(S.world.modifiers.ricePriceMult, 1.3);
  assert.equal(S.world.modifiers.ricePriceUntil, 2);
  assert.equal(S.crisis, null);
  assert.equal(S.local.choiceQueue.some(x => x.id === 'refugee-wave-1351'), true, 'Summer 1351 must enqueue refugee-wave-1351 Choice Event');
  // INV-PACING-1: Because red-turban World Event auto-opened, refugee-wave-1351 starts deferred (pinned in city)
  assert.equal(S.local.choiceQueue.find(x => x.id === 'refugee-wave-1351')?.deferred, true);

  // Duplicate news (1351 m5) must be filtered out because red-turban fired!
  const summer1351News = getSeasonNews(bundle, S, 1351, 1);
  assert.equal(summer1351News.some(n => n.y === 1351 && n.m === 5), false, '1351 m5 duplicate news must be filtered out');

  // Acknowledge modal -> player opens pinned refugee-wave-1351
  EngineAPI.acknowledgeEventModal(S);
  assert.equal(S.events.activeModal, null);
  const refInst = S.local.choiceQueue.find(x => x.id === 'refugee-wave-1351');
  EngineAPI.openDeferredChoice(S, refInst.instanceId);
  assert.equal(EngineAPI.getActiveChoiceInstance(S)?.id, 'refugee-wave-1351');
});

test('Task 5: Year 1 strictly skips Step 13 (no mood recovery, no heart<12 flee, no fort check)', () => {
  const WarEngine = getWarEngine();
  const S = EngineAPI.createInitialState(7);
  // Force low heart (< 12) and huge resources meeting fort criteria in Year 1
  S.year = 1351;
  S.q = 0;
  S.home.civ = 2500;
  S.home.men = 200;
  EngineAPI.syncUnitsToMen(S);
  S.home.house = 5000;
  S.home.store = 2000;
  S.home.built.earthwall = 1;
  S.home.built.barracks = 1;
  S.home.heart = 8; // < 12!
  S.local.draft = 0; // no draft heart penalty

  const civBefore = S.home.civ;
  const end = EngineAPI.beginEndSeason(S, { warEngine: WarEngine });
  assert.equal(end.phase, 'report');
  assert.equal(S.home.heart, 8, 'Year 1 must NOT apply +5/+2 mood recovery');
  assert.equal(S.stats.fled, 0, 'Year 1 must NOT apply heart < 12 fleeing');
  assert.equal(S.home.civ, civBefore);
  assert.equal(S.tier, 1, 'Year 1 must NOT promote to fort tier 2');
});

test('Task 5: Year 2-3 endSeason order, mid-battle save/reload, and t=11 fort vs non-fort', async () => {
  const bundle = await loadContentNode(REPO_ROOT);
  const WarEngine = getWarEngine();

  // Case A: Mid-battle save/reload in Year 2 autumn raid + guard against double economy calc
  const S = EngineAPI.createInitialState(25);
  S.year = 1352;
  S.q = 2;
  S.done = 6;
  S.home.orders = 4;
  S.home.ordersMax = 4;
  S.home.civ = 1200;
  S.home.men = 100;
  EngineAPI.syncUnitsToMen(S);
  S.home.house = 2000;
  S.home.store = 800;
  S.local.rebelUnlocked = true;
  S.local.quotaDue = 200;
  S.local.send = 200;
  S.local.rebelDue = 200;
  S.local.sendR = 0;

  const paused = EngineAPI.beginEndSeason(S, { warEngine: WarEngine, eventsData: bundle.events });
  assert.equal(paused.phase, 'end-battles');
  assert.ok(S.activeBattle && S.activeBattle.engine);

  // Play 1 round, serialize save, reload, verify exact round preserved and beginEndSeason is idempotent
  S.activeBattle.engine = WarEngine.round(S.activeBattle.engine, ['hold', 'hold', 'hold'], null);
  const savedJson = serializeSave(S);
  const reloaded = parseSave(savedJson);
  assert.equal(reloaded.ok, true);
  const RState = reloaded.state;
  assert.equal(RState.turnPhase, 'end-battles');
  assert.equal(RState.activeBattle.engine.round, 1);

  const storeSnap = RState.home.store;
  EngineAPI.beginEndSeason(RState, { warEngine: WarEngine }); // must NOT re-run economy!
  assert.equal(RState.home.store, storeSnap);

  // Finish remaining rounds and settle battle -> automatically enters report phase
  while (!RState.activeBattle.engine.over) {
    RState.activeBattle.engine = WarEngine.round(RState.activeBattle.engine, ['hold', 'hold', 'hold'], null);
  }
  const doneBattle = EngineAPI.finishActiveBattle(RState, WarEngine.result(RState.activeBattle.engine), {
    warEngine: WarEngine,
    eventsData: bundle.events,
  });
  assert.equal(doneBattle.phase, 'report');

  // Case B: End of t=11 (Winter 1353) WITH fort reached -> opens two-envoys -> close-battle -> report -> Act 1 finish
  const SFort = EngineAPI.createInitialState(30);
  SFort.year = 1353;
  SFort.q = 3;
  SFort.done = 11;
  SFort.tier = 1; // Not yet fort at start of t=11, qualifies during Step 13!
  SFort.home.civ = 2300;
  SFort.home.men = 200;
  SFort.home.arms = 200;
  SFort.home.house = 4000;
  SFort.home.store = 1200;
  SFort.home.wood = 8000;
  SFort.home.silver = 500;
  SFort.home.heart = 60;
  SFort.home.built.earthwall = 1;
  SFort.home.built.barracks = 1;
  SFort.factions.yuan.affinity = 70;
  SFort.local.rebelAffinity = 40;

  const atEnvoys = EngineAPI.beginEndSeason(SFort, { warEngine: WarEngine, eventsData: bundle.events });
  assert.equal(SFort.tier, 2, 'must reach fort in Step 13 BEFORE two-envoys check');
  assert.equal(atEnvoys.phase, 'two-envoys');
  assert.equal(SFort.crisis?.on, 'two-envoys');
  assert.equal(SFort.crisis.rice, Math.round(SFort.home.store * 0.3));
  assert.equal(SFort.crisis.men, Math.round(SFort.home.men * 0.35));

  const sub = EngineAPI.submitTwoEnvoys(
    SFort,
    { yuanRice: SFort.crisis.rice, yuanMen: SFort.crisis.men, rebelRice: 0, rebelMen: 0 },
    { warEngine: WarEngine },
  );
  assert.equal(sub.phase, 'close-battle');
  assert.equal(SFort.activeBattle.field, 'rampart');
  while (!SFort.activeBattle.engine.over) {
    SFort.activeBattle.engine = WarEngine.round(SFort.activeBattle.engine, ['hold', 'hold', 'hold'], null);
  }
  const afterClose = EngineAPI.finishActiveBattle(SFort, WarEngine.result(SFort.activeBattle.engine), {
    warEngine: WarEngine,
    eventsData: bundle.events,
  });
  assert.equal(afterClose.phase, 'report');
  const fin = EngineAPI.advanceToNextSeason(SFort, { eventsData: bundle.events });
  assert.equal(fin.finished, true);
  assert.equal(SFort.done, 12);
  assert.ok(fin.titles.length >= 1);

  // Case C: End of t=11 WITHOUT fort -> skips two-envoys and close-battle directly to report!
  const SNoFort = EngineAPI.createInitialState(30);
  SNoFort.year = 1353;
  SNoFort.q = 3;
  SNoFort.done = 11;
  SNoFort.tier = 1;
  SNoFort.home.civ = 900;
  SNoFort.home.men = 60;
  SNoFort.home.house = 2000;
  SNoFort.home.store = 500;
  SNoFort.home.wood = 4000;
  const endNoFort = EngineAPI.beginEndSeason(SNoFort, { warEngine: WarEngine, eventsData: bundle.events });
  assert.equal(endNoFort.phase, 'report', 'non-fort at t=11 must skip two-envoys');
  assert.equal(SNoFort.crisis, null);
  assert.equal(SNoFort.stats.closeWin, null);
});

test('Task 5: all 12 events needs/apply/fallback + matters + all content keys format with zero leftover {var} or undefined', async () => {
  const bundle = await loadContentNode(REPO_ROOT);

  // Test Act 2-4 event rules (toqto, song, nanjing, zhang-submit, chen, chaghan, poyang, zhang-fall, dadu)
  const W = EngineAPI.createInitialState(1);
  // haozhou -> zhang-rise -> toqto -> song -> nanjing -> zhang-submit -> chen -> chaghan -> poyang -> zhang-fall -> dadu
  W.year = 1352; W.q = 0; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.local.rebelUnlocked, true);
  assert.equal(W.factions.tianwan.alive, true);

  W.year = 1353; W.q = 1; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.factions.zhou.alive, true);
  assert.equal(W.world.modifiers.saltShortage, true);

  W.year = 1354; W.q = 3; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.factions.yuan.centralArmy, false);
  assert.equal(W.diplomacy.independenceUnlocked, true);

  W.year = 1355; W.q = 0; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.factions.song.alive, true);

  W.factions.zhu.born = W.factions.zhu.alive = true;
  W.year = 1356; W.q = 0; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.world.cities.jiqing.name, 'อิ้งเทียน');
  assert.equal(W.world.cities.jiqing.own, 'zhu');

  W.year = 1357; W.q = 2; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.factions.zhou.submittedYuan, true);
  assert.ok(W.diplomacy.pacts.includes('zhou|yuan'));

  W.world.cities.testTianwan = { own: 'tianwan', age: 2 };
  W.year = 1360; W.q = 1; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.factions.han.alive, true);
  assert.equal(W.factions.tianwan.alive, false);
  assert.equal(W.world.cities.testTianwan.own, 'han');
  assert.equal(W.factions.xia.alive, true);

  W.year = 1362; W.q = 1; EngineAPI.triggerSeasonEvent(W, bundle.events);
  assert.equal(W.world.modifiers.northOpen, true);
  assert.equal(W.factions.yuan.chaghanAlive, false);

  // Verify every single matter generated in Year 1 and Year 2 formats cleanly without {var} or undefined
  const M1 = EngineAPI.createInitialState(5);
  M1.q = 2;
  M1.home.tents = 50;
  M1.home.wood = 100;
  M1.home.queue.push({ k: 'fence', need: 25, did: 0, wood: 1200, iron: 0, at: 2 });
  for (const m of EngineAPI.matters(M1)) {
    const entry = formatEntry(bundle, m.isCrisis ? 'crisis' : 'matter', m.on, m.v, { year: M1.year });
    assert.ok(entry, `Missing Year 1 text entry for ${m.on}`);
    for (const f of ['title', 'text', 'left', 'pin']) {
      if (entry[f]) {
        assert.equal(/\{\w+\}|undefined/.test(entry[f]), false, `Unreplaced placeholder in Y1 ${m.on}.${f}: ${entry[f]}`);
      }
    }
  }

  const M2 = EngineAPI.createInitialState(5);
  M2.year = 1352;
  M2.q = 2;
  M2.home.men = 140;
  M2.home.silver = 1;
  M2.home.store = 200;
  M2.home.tax = 4;
  M2.local.rebelUnlocked = true;
  M2.local.rebelDue = 250;
  M2.local.send = 200;
  M2.local.sendR = 200;
  M2.local.quotaDue = 250;
  M2.local.foes = 30;
  M2.local.rebelAffinity = 20;
  M2.factions.yuan.affinity = 20;
  M2.local.villages[0].in = true; M2.local.villages[0].bySword = 2; M2.local.villages[0].guard = 5;
  M2.local.villages[1].in = true; M2.local.villages[1].guard = 0;
  EngineAPI.checkFirstOfficer(M2);
  for (const m of EngineAPI.matters(M2)) {
    const entry = formatEntry(bundle, m.isCrisis ? 'crisis' : 'matter', m.on, m.v, { year: M2.year });
    assert.ok(entry, `Missing Year 2 text entry for ${m.on}`);
    for (const f of ['title', 'text', 'left', 'pin']) {
      if (entry[f]) {
        assert.equal(/\{\w+\}|undefined/.test(entry[f]), false, `Unreplaced placeholder in Y2 ${m.on}.${f}: ${entry[f]}`);
      }
    }
  }

  // Verify all 6 keys in act1-extra.json format cleanly
  const extraSamples = [
    ['close-won-both', { dead: 12 }],
    ['close-lost-both', {}],
    ['close-won-none', { dead: 30 }],
    ['close-lost-none', {}],
    ['close-lost-bare', { faction: 'หยวน' }],
    ['lost-village', { village: 'ตลาดสี่แยก' }],
  ];
  for (const [k, v] of extraSamples) {
    const line = formatLogLine(bundle, { y: 1353, q: 3, k, v });
    assert.ok(line.length > 0, `Missing act1-extra key ${k}`);
    assert.equal(/\{\w+\}|undefined/.test(line), false, `Bad placeholder in ${k}: ${line}`);
  }
});

test('v3: player character origins, stat XP leveling, aging, battle scars, and r2/r3 rank perks', () => {
  const Sguard = createInitialState(11, { origin: 'guard', playerName: 'จ้าวเฟิง', homeName: 'ด่านหงษ์' });
  assert.equal(Sguard.player.name, 'จ้าวเฟิง');
  assert.equal(Sguard.home.name, 'ด่านหงษ์');
  assert.equal(Sguard.player.origin, 'guard');
  assert.equal(Sguard.player.stats.war, 4);
  assert.equal(Sguard.home.arms, 12);

  const Smerch = createInitialState(11, { origin: 'merchant' });
  assert.equal(Smerch.home.silver, 140 + 60);
  assert.ok(EngineAPI.price(Smerch, 'rice', true) > EngineAPI.price(createInitialState(11), 'rice', true));
  assert.ok(EngineAPI.price(Smerch, 'rice', false) < EngineAPI.price(createInitialState(11), 'rice', false));

  // XP leveling
  const leveled = EngineAPI.addPlayerXp(Sguard, 'admin', 4);
  assert.equal(leveled, true);
  assert.equal(Sguard.player.stats.admin, 3);

  // r2 Winter +1 order & 15% village aid discount
  Sguard.player.rank = 'r2';
  Sguard.year = 1352;
  Sguard.q = 3;
  Sguard.done = 7;
  EngineAPI.startSeason(Sguard);
  assert.equal(Sguard.home.ordersMax, 5, 'r2 gets +1 order in Winter');
  assert.equal(EngineAPI.aidCost(Sguard), Math.round(FORT.aid * 0.85));

  // r3 County promotion
  Sguard.tier = 2;
  Sguard.year = 1354;
  Sguard.q = 0;
  Sguard.home.orders = 4;
  Sguard.home.civ = 2700;
  Sguard.home.men = 200;
  Sguard.home.fame = 70;
  for (let i = 0; i < 3; i++) Sguard.local.villages[i].in = true;
  assert.equal(EngineAPI.canPromoteToCounty(Sguard), true);
  assert.equal(EngineAPI.promoteToCounty(Sguard), '');
  assert.equal(Sguard.player.rank, 'r3');
  assert.equal(Sguard.tier, 3);
  assert.equal(Sguard.home.ordersMax, FORT.countyOrders);
  assert.equal(EngineAPI.playerLookForContext(Sguard, true), 'war2');
});

test('v3: stripOfficer cap persists, moveOfficer gives +10 village guard, labor persists across seasons, and campCleared gates bandit-hunter', () => {
  const S = createInitialState(33);
  S.year = 1352;
  S.q = 0;
  S.home.men = 140;
  S.home.orders = 4;
  S.home.ordersMax = 4;

  // Officer spawns & stripOfficer sets persistent menCap
  const off = EngineAPI.checkFirstOfficer(S);
  assert.ok(off);
  assert.equal(EngineAPI.stripOfficer(S, off.id, 30), '');
  assert.equal(off.men, 30);
  assert.equal(off.menCap, 30);
  EngineAPI.stepOfficersSeason(S);
  assert.equal(off.men, 30, 'menCap must persist across stepOfficersSeason');

  // Move officer to joined village gives +10 effective guard
  const bai = getVillage(S, 'bai');
  bai.in = true;
  bai.guard = 0;
  assert.equal(EngineAPI.villageEffectiveGuard(S, bai), 0);
  assert.equal(EngineAPI.moveOfficer(S, off.id, 'bai'), '');
  assert.equal(EngineAPI.villageOfficerBonus(S, 'bai'), 10);
  assert.equal(EngineAPI.villageEffectiveGuard(S, bai), 10);

  // Labor allocation persists across startSeason (not wiped to 0!)
  const L = createInitialState(44);
  L.done = 1;
  L.q = 1;
  L.home.jobs.farm = 165;
  EngineAPI.setJob(L, 'forest', 40);
  EngineAPI.setJob(L, 'craft', 20);
  EngineAPI.startSeason(L);
  assert.equal(L.home.jobs.forest, 40, 'forest allocation should persist into new season');
  assert.equal(L.home.jobs.craft, 20, 'craft allocation should persist into new season');

  // bandit-hunter requires campCleared, not just any defensive battle win
  const B = createInitialState(55);
  B.stats.won = 1;
  B.local.campCleared = false;
  assert.equal(EngineAPI.titles(B).includes('bandit-hunter'), false);
  B.local.campCleared = true;
  assert.equal(EngineAPI.titles(B).includes('bandit-hunter'), true);
});

// ==================== Milestone A (v4) Tests ====================

test('Milestone A: Save Schema v3 -> v5 migration preserves semu-f ethnicity, maps path -> stance, splits units, converts refugee crisis, and validates mid-choice/mid-outcome', () => {
  const v3 = JSON.parse(serializeSave(createInitialState(99, { face: 'semu-f', gender: 'f', ethnicity: 'semu' })));
  v3.v = 3;
  v3.q = 1;
  v3.home.men = 100;
  delete v3.home.units;
  v3.player.path = 'loyal';
  delete v3.player.ethnicity;
  delete v3.player.stance;
  delete v3.local.choiceQueue;
  delete v3.local.lastChoiceOutcome;
  delete v3.local.choiceHistory;
  delete v3.local.dutyState;
  delete v3.local.claimedMissions;
  delete v3.local.storyFlags;
  delete v3.local.incidentQueue;
  delete v3.local.firedIncidents;
  delete v3.local.pendingWorldDispatches;
  v3.crisis = { on: 'refugee', n: 380 };

  const res = migrateSave(v3);
  assert.equal(res.ok, true);
  assert.equal(res.state.v, 5);
  assert.deepEqual(res.state.home.units, { spear: 55, sword: 15, ranged: 30, cav: 0 });
  assert.equal(res.state.player.ethnicity, 'semu', 'must parse ethnicity from face=semu-f');
  assert.equal(res.state.player.gender, 'f');
  assert.equal(res.state.player.stance, 'court_aligned', 'must map legacy path=loyal -> court_aligned');
  assert.equal(res.state.crisis, null, 'legacy refugee crisis must migrate into choiceQueue');
  assert.equal(res.state.local.choiceQueue.length, 1);
  assert.equal(res.state.local.choiceQueue[0].id, 'refugee-wave');
  assert.equal(res.state.local.choiceQueue[0].params.crowd, 380);
  assert.equal(validateSave(res.state).ok, true);

  // Path rebel -> defiant
  const v3Rebel = JSON.parse(serializeSave(createInitialState(100)));
  v3Rebel.v = 3;
  v3Rebel.player.path = 'rebel';
  delete v3Rebel.player.stance;
  const resRebel = migrateSave(v3Rebel);
  assert.equal(resRebel.ok, true);
  assert.equal(resRebel.state.player.stance, 'defiant');

  // Validate mid-outcome save passes validateSave & JSON round-trip with no SVG
  const S = res.state;
  const inst = EngineAPI.getActiveChoiceInstance(S);
  assert.ok(inst);
  const resolved = EngineAPI.resolveChoice(S, inst.instanceId, 'open-all');
  assert.equal(resolved.ok, true);
  assert.ok(S.local.lastChoiceOutcome);
  const check = validateSave(S);
  assert.equal(check.ok, true, `Mid-outcome validateSave failed: ${check.issues.join(', ')}`);
  const rt = parseSave(serializeSave(S));
  assert.equal(rt.ok, true);
  assert.deepEqual(rt.state.local.lastChoiceOutcome, S.local.lastChoiceOutcome);
});

test('Milestone A & Sprint 1: validateChoiceRegistry and validateIncidentRegistry pass 100% against real catalog.json and zero-resource state', async () => {
  const { readFileSync } = await import('node:fs');
  const catalog = JSON.parse(readFileSync(path.join(REPO_ROOT, 'game-kit/catalog.json'), 'utf8'));

  const zeroState = createInitialState(7);
  zeroState.home.civ = 0;
  zeroState.home.hands = 0;
  zeroState.home.men = 0;
  EngineAPI.syncUnitsToMen(zeroState);
  zeroState.home.arms = 0;
  zeroState.home.house = 0;
  zeroState.home.store = 0;
  zeroState.home.silver = 0;
  zeroState.home.wood = 0;
  zeroState.home.iron = 0;
  zeroState.local.crowd = 300;
  zeroState.local.draftDue = 40;
  zeroState.local.quotaDue = 180;
  zeroState.local.rebelDue = 140;

  const check = EngineAPI.validateChoiceRegistry(catalog, zeroState);
  assert.equal(check.ok, true, `Choice registry invalid:\n${check.issues.join('\n')}`);
  assert.ok(Object.keys(EngineAPI.CHOICE_DEFS).length >= 18);

  const incCheck = EngineAPI.validateIncidentRegistry(catalog);
  assert.equal(incCheck.ok, true, `Incident registry invalid:\n${incCheck.issues.join('\n')}`);
  assert.equal(Object.keys(EngineAPI.INCIDENT_DEFS).length, 6);
});

test('Milestone A: Choice Engine determinism, idempotency, defer/reopen, and zero spoiler view model', () => {
  const S1 = createInitialState(77);
  const S2 = createInitialState(77);
  S1.q = 1; S1.done = 1;
  S2.q = 1; S2.done = 1;
  EngineAPI.startSeason(S1);
  EngineAPI.startSeason(S2);

  // Summer 1351 has red-turban modal open, so refugee-wave-1351 starts deferred per INV-PACING-1
  const inst1 = S1.local.choiceQueue.find(x => x.id === 'refugee-wave-1351');
  const inst2 = S2.local.choiceQueue.find(x => x.id === 'refugee-wave-1351');
  assert.ok(inst1 && inst2);
  assert.equal(inst1.deferred, true);
  assert.deepEqual(inst1, inst2);

  EngineAPI.acknowledgeEventModal(S1);
  EngineAPI.acknowledgeEventModal(S2);
  assert.equal(EngineAPI.openDeferredChoice(S1, inst1.instanceId), true);
  assert.equal(EngineAPI.openDeferredChoice(S2, inst2.instanceId), true);

  const view = EngineAPI.getChoiceView(S1, inst1);
  assert.equal(view.canDefer, true);
  assert.ok(view.options.length >= 3);
  for (const opt of view.options) {
    assert.equal(typeof opt.resolve, 'undefined');
    assert.ok(opt.costText.length > 0);
    assert.ok(opt.hint.length > 0);
  }

  assert.equal(EngineAPI.deferActiveChoice(S1, inst1.instanceId), true);
  assert.equal(EngineAPI.getActiveChoiceInstance(S1), null);
  assert.equal(EngineAPI.getDeferredChoices(S1).length, 1);
  assert.equal(EngineAPI.matters(S1).some(m => m.isChoice && m.instanceId === inst1.instanceId), true);
  assert.equal(EngineAPI.openDeferredChoice(S1, inst1.instanceId), true);
  assert.equal(EngineAPI.getActiveChoiceInstance(S1)?.instanceId, inst1.instanceId);

  const r1 = EngineAPI.resolveChoice(S1, inst1.instanceId, 'admit-fit');
  const r2 = EngineAPI.resolveChoice(S2, inst2.instanceId, 'admit-fit');
  assert.equal(r1.ok, true);
  assert.deepEqual(r1.outcome, r2.outcome);
  assert.equal(S1.home.civ, S2.home.civ);
  assert.equal(S1.home.hands, S2.home.hands);
  assert.equal(S1.local.foes, S2.local.foes);

  const civSnap = S1.home.civ;
  const dup = EngineAPI.resolveChoice(S1, inst1.instanceId, 'admit-fit');
  assert.equal(dup.ok, false);
  assert.equal(dup.idempotent, true);
  assert.equal(S1.home.civ, civSnap);
});

test('Milestone A: Legacy slider clean-cut prevents double deductions and supports Choice outcomes in askList & forecast', () => {
  const S = createInitialState(19);
  EngineAPI.startSeason(S);
  const corvee = EngineAPI.getActiveChoiceInstance(S);
  assert.equal(corvee.id, 'yuan-corvee-1351');
  const rCorvee = EngineAPI.resolveChoice(S, corvee.instanceId, 'bribe_half');
  assert.equal(rCorvee.ok, true);
  assert.equal(S.local.dutyState.draftDone, true);
  assert.equal(S.local.dutyState.draftOutcome, 'bribe_half');
  assert.equal(S.local.storyFlags.corvee1351, 'bribe_half');
  const civAfterChoice = S.home.civ;
  const awayAfterChoice = S.home.away;
  assert.equal(EngineAPI.idle(S) >= 0, true, 'trimJobs must prevent negative idle hands after corvee');
  resolveSeasonEconomy(S);
  assert.equal(S.home.civ, civAfterChoice, 'resolveSeasonEconomy must not double-deduct corvee civ');
  assert.equal(S.home.away, awayAfterChoice, 'resolveSeasonEconomy must not double-count corvee away');

  // Autumn 1352 consolidated levy resolved via Choice -> no double store deduction, forecast accurate
  const A = createInitialState(23);
  A.year = 1352;
  A.q = 2;
  A.done = 6;
  A.home.store = 1200;
  A.home.silver = 400;
  A.local.rebelUnlocked = true;
  A.local.quotaDue = 200;
  A.local.rebelDue = 150;
  EngineAPI.startSeason(A);

  const inc = EngineAPI.getPendingIncident(A);
  assert.equal(inc?.id, 'inc-camp-fever');
  EngineAPI.acknowledgeIncident(A, inc.instanceId);

  const levy = A.local.choiceQueue.find(x => x.id === 'autumn-levy-1352');
  assert.ok(levy, 't=6 must enqueue consolidated autumn-levy-1352');
  assert.equal(levy.deferred, true, 'INV-PACING-1: deferred because inc-camp-fever opened first');
  assert.equal(EngineAPI.resolveChoice(A, levy.instanceId, 'pay-yuan').ok, true);
  EngineAPI.acknowledgeChoiceOutcome(A);

  const f = forecast(A);
  const storeBefore = A.home.store;
  const rep = resolveSeasonEconomy(A);
  resolvePostFoodEconomy(A, rep);
  assert.equal(Math.round(A.home.store - storeBefore), f.store, 'forecast must match actual store delta with zero double deduction');

  A.local.dutyState.draftOutcome = 'bribe_half';
  A.local.dutyState.quotaOutcome = 'silver_comp';
  const checklist = askList(A);
  assert.equal(checklist[0][1], true, 'silver_comp must satisfy quota check in askList');
  assert.equal(checklist[1][1], true, 'bribe_half must satisfy draft check in askList');

  const mKeys = EngineAPI.matters(A).map(m => m.on);
  for (const legacyKey of ['draft', 'quota', 'rebel-ask', 'both-paid', 'ask-guard', 'ask-rice', 'proud']) {
    assert.equal(mKeys.includes(legacyKey), false, `matters(S) must not emit removed key "${legacyKey}"`);
  }
});

test('Milestone A: Political stance gating skips Yuan demands when defiant/rebel-vassal, and break-vassalage clears lord cleanly', () => {
  const D = createInitialState(41);
  D.year = 1354;
  D.q = 0;
  D.done = 12;
  EngineAPI.setPlayerStance(D, 'defiant');
  EngineAPI.startSeason(D);
  assert.equal(D.local.choiceQueue.some(x => x.id === 'yuan-corvee'), false);
  assert.equal(D.local.dutyState.draftOutcome, 'skipped');

  D.q = 2;
  D.done = 14;
  EngineAPI.startSeason(D);
  assert.equal(D.local.choiceQueue.some(x => x.id === 'yuan-tax-envoy'), false);
  assert.equal(D.local.dutyState.quotaOutcome, 'skipped');

  const V = createInitialState(42);
  V.year = 1355;
  V.tier = 2;
  V.home.men = 160;
  EngineAPI.syncUnitsToMen(V);
  V.diplomacy.lord = 'rebel';
  assert.equal(EngineAPI.canDeclareIndependence(V), true);
  const inst = EngineAPI.enqueueManualChoice(V, 'break-vassalage');
  assert.ok(inst);
  const res = EngineAPI.resolveChoice(V, inst.instanceId, 'declare-now');
  assert.equal(res.ok, true);
  assert.equal(V.diplomacy.lord, null);
  assert.equal(V.diplomacy.declaredIndependent, true);
  assert.equal(V.player.stance, 'defiant');
  assert.equal(V.player.path, 'rebel');
  assert.equal(EngineAPI.canDeclareIndependence(V), false);
});

// ==================== Sprint 1 (Demo Ship v3) Tests ====================

test('Sprint 1: Dual-Track Missions show m-build-fort in Year 1352 even when rank === r1 and rewards are idempotent', () => {
  const S = createInitialState(12);
  S.year = 1352;
  S.q = 0;
  S.done = 4;
  S.tier = 1;
  S.player.rank = 'r1';

  const ms = EngineAPI.getActiveMissions(S);
  assert.equal(ms.settlement.some(m => m.id === 'm-build-fort'), true, 'Year 1352 r1 MUST see m-build-fort');
  assert.equal(ms.career.some(m => m.id === 'm-rank-r2'), true, 'Year 1352 r1 MUST also see m-rank-r2');

  const summary = EngineAPI.getPrimaryMissionSummary(S);
  assert.ok(summary && summary.id === 'm-build-fort');

  for (let i = 0; i < 3; i++) S.local.villages[i].in = true;
  const silverBefore = S.home.silver;
  const c1 = EngineAPI.claimMission(S, 'm-rally-villages');
  assert.equal(c1.ok, true);
  assert.equal(S.home.silver, silverBefore + 20);
  const c2 = EngineAPI.claimMission(S, 'm-rally-villages');
  assert.equal(c2.ok, false);
  assert.equal(c2.idempotent, true);
  assert.equal(S.home.silver, silverBefore + 20);
});

test('Sprint 1: Incident modifiers firewoodMult (t=7) and locustMult (t=9) match forecast() vs resolveSeasonEconomy() and expire next season', () => {
  const W = createInitialState(44);
  W.year = 1352;
  W.q = 3;
  W.done = 7;
  W.home.wood = 4000;
  W.home.store = 800;
  W.home.house = 1200;
  W.local.foes = 100;
  EngineAPI.startSeason(W);

  assert.equal(W.world.modifiers.firewoodMult, 1.07);
  assert.equal(W.world.modifiers.firewoodMultUntil, 7);
  assert.equal(W.local.foes, 70, 'Blizzard reduces foes by 30%');
  assert.equal(EngineAPI.getPendingIncident(W)?.id, 'inc-bitter-blizzard');

  const fW = forecast(W);
  const woodBefore = W.home.wood;
  const repW = resolveSeasonEconomy(W);
  assert.equal(Math.round(W.home.wood - woodBefore), fW.wood, 'forecast wood delta must match actual blizzard firewood consumption');
  assert.equal(repW.fire, Math.round(EngineAPI.people(W) * C.firewood * 1.07));

  W.year = 1353; W.q = 0; W.done = 8;
  EngineAPI.startSeason(W);
  assert.equal(W.world.modifiers.firewoodMult, 1);

  const L = createInitialState(45);
  L.year = 1353;
  L.q = 1;
  L.done = 9;
  L.home.dry = false;
  L.home.built.canal = 1;
  EngineAPI.startSeason(L);
  assert.equal(L.world.modifiers.locustMult, 0.96);
  const expectedCrop = EngineAPI.crop(L, 1);
  const repL = resolveSeasonEconomy(L);
  assert.equal(repL.harvest, expectedCrop);
});

test('Sprint 1: minModalTier scales World Events to World Dispatches when S.tier < minModalTier, and climax-two-envoys hides enemy counts', async () => {
  const bundle = await loadContentNode(REPO_ROOT);
  const WarEngine = getWarEngine();
  const S = createInitialState(52);
  S.year = 1352;
  S.q = 0;
  S.done = 4;
  S.tier = 1;
  EngineAPI.startSeason(S, { eventsData: bundle.events });

  assert.equal(S.events.activeModal, null, 'haozhou must NOT pop full-screen modal at tier 1');
  assert.ok(S.events.fired.haozhou, 'haozhou world effects must still fire');
  assert.equal(S.local.rebelUnlocked, true);
  assert.equal(S.local.pendingWorldDispatches.some(d => d.id === 'haozhou'), true);

  S.year = 1353; S.q = 3; S.done = 11; S.tier = 2;
  S.home.civ = 2200; S.home.men = 200; EngineAPI.syncUnitsToMen(S);
  S.home.store = 1000; S.home.silver = 300; S.home.built.earthwall = 1; S.home.built.barracks = 1;
  S.crisis = EngineAPI.createTwoEnvoysCrisis(S);
  S.turnPhase = 'two-envoys';

  const climaxView = EngineAPI.getTwoEnvoysClimaxOptions(S);
  assert.equal(climaxView.options.length, 4);
  assert.equal(climaxView.options.find(o => o.id === 'stand-alone')?.disabled, false);
  for (const o of climaxView.options) {
    assert.equal('foeTotal' in o, false, 'climax option must not leak enemy count');
  }

  const submitted = EngineAPI.submitTwoEnvoys(S, { optionId: 'stand-alone' }, { warEngine: WarEngine });
  assert.equal(submitted.phase, 'close-battle');
  assert.equal(S.local.storyFlags.climaxChoice, 'stand-alone');
  EngineAPI.finishActiveBattle(S, { win: true, us: [], foe: [], captured: 10 }, { warEngine: WarEngine });
  assert.equal(EngineAPI.titles(S).includes('independent-fort'), true, 'Winning stand-alone fort must grant independent-fort title');
});

test('Sprint 2: INV-WAR-2 4-branch tiers, cav 25% cap, extra silver, sword smith iron, and scout intel', () => {
  const S = createInitialState(61);
  // Year 1351 without arms/smith/barracks -> t1 units
  assert.equal(EngineAPI.branchTierUnit(S, 'spear'), 'fork');
  assert.equal(EngineAPI.branchTierUnit(S, 'sword'), 'cleaver');
  assert.equal(EngineAPI.branchTierUnit(S, 'ranged'), 'sling');
  assert.equal(EngineAPI.branchTierUnit(S, 'cav'), 'donkey');
  assert.equal(EngineAPI.hasScoutIntel(S), false);

  // Recruit cav in Y1 -> +2 silver/man & <= 25% cap
  S.home.silver = 200;
  const cavMaxY1 = EngineAPI.cavAddMax(S);
  assert.equal(cavMaxY1, 10, 'With 30 men and 0 cav, adding 10 cav hits exact 10/40 = 25%');
  assert.notEqual(EngineAPI.recruit(S, 11, 'cav'), '', 'Exceeding 25% cav cap must fail');
  const silverBefore = S.home.silver;
  assert.equal(EngineAPI.recruit(S, 6, 'cav'), '');
  assert.equal(S.home.units.cav, 6);
  assert.equal(S.home.silver, silverBefore - 12);
  assert.equal(S.home.units.spear + S.home.units.sword + S.home.units.ranged + S.home.units.cav, S.home.men);

  // Year 1352 + smith + arms -> bamboo / militia / sling / scout (and scout intel active!)
  S.year = 1352;
  S.home.built.smith = 1;
  S.home.arms = S.home.men;
  assert.equal(EngineAPI.branchTierUnit(S, 'spear'), 'bamboo');
  assert.equal(EngineAPI.branchTierUnit(S, 'sword'), 'militia');
  assert.equal(EngineAPI.branchTierUnit(S, 'cav'), 'scout');
  assert.equal(EngineAPI.hasScoutIntel(S), true, 'cav >= 5 at scout tier must activate scout intel');

  // Recruiting sword with smith deducts 1 iron/man
  S.home.orders = 3;
  const ironBefore = S.home.iron;
  assert.equal(EngineAPI.recruit(S, 8, 'sword'), '');
  assert.equal(S.home.iron, ironBefore - 8);
  assert.equal(S.home.units.sword, 8);

  // Barracks at tier 2 -> spear / rattan (NEVER sword t4!) / hunter / scout
  S.home.built.barracks = 1;
  S.tier = 2;
  S.home.arms = S.home.men;
  assert.equal(EngineAPI.branchTierUnit(S, 'spear'), 'spear');
  assert.equal(EngineAPI.branchTierUnit(S, 'sword'), 'rattan', 'INV-WAR-2: sword branch t3 MUST be rattan, never sword t4');
  assert.equal(EngineAPI.branchTierUnit(S, 'ranged'), 'hunter');
  assert.equal(EngineAPI.branchTierUnit(S, 'cav'), 'scout');

  // Tier 3 + barracks -> archer & light unlocked
  S.tier = 3;
  assert.equal(EngineAPI.branchTierUnit(S, 'ranged'), 'archer');
  assert.equal(EngineAPI.branchTierUnit(S, 'cav'), 'light');
});

test('Sprint 2: INV-WAR-1 (<=1 melee squad/lane across all presets) & INV-WAR-3 (sliceUnitsForBattle + exact branch casualty deduction)', () => {
  const S = createInitialState(62);
  S.year = 1352;
  S.tier = 2;
  S.home.built.smith = 1;
  S.home.built.barracks = 1;
  S.home.men = 120;
  S.home.arms = 120;
  S.home.units = { spear: 45, sword: 30, ranged: 25, cav: 20 };

  // INV-WAR-3: sliceUnitsForBattle for 70 men (excluding 50 village guards) must sum to 70 and never exceed pool
  const sliced = EngineAPI.sliceUnitsForBattle(S.home.units, 70);
  const sumSliced = sliced.spear + sliced.sword + sliced.ranged + sliced.cav;
  assert.equal(sumSliced, 70);
  assert.ok(sliced.spear <= S.home.units.spear);
  assert.ok(sliced.sword <= S.home.units.sword);
  assert.ok(sliced.ranged <= S.home.units.ranged);
  assert.ok(sliced.cav <= S.home.units.cav);

  // INV-WAR-1: every preset produces <= 1 row:0 squad and <= 1 row:1 squad per lane
  for (const preset of ['balanced', 'right-hammer', 'center-hold']) {
    const form = EngineAPI.buildBattleFormation(S, 70, preset);
    const squads = EngineAPI.army(S, form);
    for (let l = 0; l < 3; l++) {
      const frontCount = squads.filter(q => q[2] === l && q[3] === 0).length;
      const backCount = squads.filter(q => q[2] === l && q[3] === 1).length;
      assert.ok(frontCount <= 1, `INV-WAR-1 violated in preset ${preset} lane ${l}: ${frontCount} front squads`);
      assert.ok(backCount <= 1, `Duplicate back squad in preset ${preset} lane ${l}: ${backCount}`);
    }
    const deployedTotal = squads.reduce((a, q) => a + q[1], 0);
    assert.equal(deployedTotal, 70, `Preset ${preset} must deploy exact menAvail`);
  }

  // INV-WAR-3: deductUnitsFromBattleResult deducts exact deaths per branch from res.us
  EngineAPI.deductUnitsFromBattleResult(S, [
    { u: 'spear', dead: 5 },
    { u: 'rattan', dead: 7 },
    { u: 'hunter', dead: 3 },
    { u: 'scout', dead: 4 },
  ]);
  assert.deepEqual(S.home.units, { spear: 40, sword: 23, ranged: 22, cav: 16 });
  assert.equal(S.home.men, 101);
});

test('Sprint 2: Action 2 availableTricks and War.Engine.round execute rally/fire/feint/wrap/ambush cleanly to 6 rounds', () => {
  const WarEngine = getWarEngine();
  const S = createInitialState(63);
  S.year = 1352;
  S.q = 1; // summer (not winter/rain)
  S.tier = 2;
  S.home.built.smith = 1;
  S.home.built.barracks = 1;
  S.home.men = 100;
  S.home.arms = 100;
  S.home.units = { spear: 35, sword: 25, ranged: 20, cav: 20 };

  for (const trickK of ['rally', 'fire', 'feint', 'wrap', 'ambush']) {
    const spec = EngineAPI.createYear1BattleSpec(S, 'camp'); // forest has hide: 1 -> ambush available!
    assert.equal(spec.know, true, 'scout cav >= 5 must grant spec.know = true even without campSeen');
    const ab = EngineAPI.startBattleEngine(S, spec, WarEngine);
    assert.equal(ab.engine.sq[0].filter(q => q.row === 0 && q.lane === 0).length <= 1, true);

    // Run 2 rounds (Action 1)
    ab.engine = WarEngine.round(ab.engine, ['hold', 'charge', 'charge'], null);
    ab.engine = WarEngine.round(ab.engine, ['hold', 'charge', 'charge'], null);
    if (ab.engine.over) continue;

    const tricks = EngineAPI.availableTricks(S, ab);
    const meta = tricks.list.find(t => t.k === trickK);
    assert.ok(meta, `Trick ${trickK} must exist on forest battlefield with mixed army`);
    assert.equal(meta.available, true, `Trick ${trickK} must be available`);

    // Run Action 2 with trick + target lane through remaining rounds
    ab.engine = WarEngine.round(ab.engine, ['charge', 'hold', 'shoot'], { k: trickK, lane: tricks.defaultLane });
    assert.equal(ab.engine.used[trickK], 1, `Trick ${trickK} must be marked used in War.Engine`);
    while (!ab.engine.over) {
      ab.engine = WarEngine.round(ab.engine, ['hold', 'hold', 'hold'], null);
    }
    const res = WarEngine.result(ab.engine);
    assert.ok(res && Array.isArray(res.us) && res.rounds <= 6);
  }
});

test('Hall of Records: catalog validates against Faces.HISTORY and has balanced 12/6/6/6 achievements', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const ctx = vm.createContext({ globalThis: {} });
  ctx.globalThis = ctx;
  ctx.window = ctx;
  ctx.self = ctx;
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'game-kit/js/faces.js'), 'utf8'), ctx);

  const check = EngineAPI.validateCompendiumCatalog(ctx.Faces.HISTORY);
  assert.equal(check.ok, true, `Compendium catalog errors: ${check.issues.join('; ')}`);
  assert.equal(EngineAPI.WARLORD_CATALOG.length, 16);
  assert.equal(EngineAPI.ACHIEVEMENT_DEFS.length, 30);

  const byAct = [1, 2, 3, 4].map(a => EngineAPI.ACHIEVEMENT_DEFS.filter(x => x.act === a).length);
  assert.deepEqual(byAct, [12, 6, 6, 6]);
  assert.equal(EngineAPI.WARLORD_CATALOG.filter(w => w.act === 1).length, 4);

  // Every warlord in catalog can render a bare portrait for dark silhouette mode
  for (const w of EngineAPI.WARLORD_CATALOG) {
    const entry = ctx.Faces.HISTORY[w.id];
    assert.ok(entry && entry.f, `Missing Faces.HISTORY entry for ${w.id}`);
    const bare = ctx.Faces.kit.portrait(entry.f, { bare: true });
    assert.equal(typeof bare, 'string');
    assert.ok(bare.length > 50, `Expected non-empty bare SVG for ${w.id}`);
  }
});

test('Hall of Records: syncProfileFromState unlocks Act 1 achievements/warlords idempotently and recovers corrupt JSON', () => {
  // Corrupt JSON recovery
  const recovered = EngineAPI.parseProfile('{broken-json');
  assert.equal(recovered.v, EngineAPI.PROFILE_VERSION);
  assert.deepEqual(recovered.achievements, {});
  assert.deepEqual(recovered.warlords, {});

  const profile = EngineAPI.createDefaultProfile();
  const S = createInitialState(77);
  S.year = 1353;
  S.q = 3;
  S.done = 12;
  S.tier = 2;
  S.player.rank = 'r2';
  S.player.stance = 'independent';
  S.home.civ = 2300;
  S.home.men = 180;
  S.home.units = { spear: 60, sword: 45, ranged: 40, cav: 35 };
  S.home.built.smith = 1;
  S.home.built.barracks = 1;
  S.home.built.earthwall = 1;
  S.local.campCleared = true;
  S.local.rebelUnlocked = true;
  S.local.villages.forEach(v => { v.in = true; });
  S.stats.wonN = 4;
  S.stats.tricksWon = 1;
  S.stats.hungry = 0;
  S.stats.tookByForce = 0;
  S.stats.closeWin = true;
  S.stats.closeSide = 'stand-alone';
  S.events.fired = {
    'red-turban': { t: 1, branch: 'a' },
    haozhou: { t: 4, branch: 'a' },
    'zhang-rise': { t: 8, branch: 'a' },
  };

  const first = EngineAPI.syncProfileFromState(profile, S, { runFinished: true });
  assert.equal(first.changed, true);
  assert.equal(first.newlyDiscoveredWarlords.length, 4);
  assert.deepEqual(
    first.newlyDiscoveredWarlords.map(w => w.id).sort(),
    ['guozx', 'liuft', 'toghto', 'zhangsc'],
  );

  // Should unlock Act 1 achievements matching state, and NEVER unlock Act 2-4 sealed achievements
  const gotIds = Object.keys(first.profile.achievements);
  for (const expected of [
    'ach-bandit-hunter',
    'ach-bailiff',
    'ach-fort-builder',
    'ach-peaceful-five',
    'ach-four-branches',
    'ach-tactician',
    'ach-zero-starve',
    'ach-independent-fort',
  ]) {
    assert.ok(gotIds.includes(expected), `Expected ${expected} to unlock`);
  }
  const sealedUnlocked = gotIds.filter(id => {
    const def = EngineAPI.ACHIEVEMENT_DEFS.find(a => a.id === id);
    return def && def.act > 1;
  });
  assert.deepEqual(sealedUnlocked, [], 'Future chapter achievements must not unlock during Act 1');

  // Repeat sync is idempotent (no duplicate notifications or double-counted runsCompleted)
  const runsBefore = first.profile.stats.runsCompleted;
  const second = EngineAPI.syncProfileFromState(first.profile, S, { runFinished: false });
  assert.equal(second.newlyUnlockedAchievements.length, 0);
  assert.equal(second.newlyDiscoveredWarlords.length, 0);
  assert.equal(second.profile.stats.runsCompleted, runsBefore);

  // Round-trip serialization preserves all records
  const serialized = EngineAPI.serializeProfile(second.profile);
  const parsed = EngineAPI.parseProfile(serialized);
  const sum = EngineAPI.getCompendiumSummary(parsed);
  assert.equal(sum.warlordDiscovered, 4);
  assert.equal(sum.warlordTotal, 16);
  assert.equal(sum.achUnlocked, gotIds.length);
  assert.equal(sum.achTotal, 30);
  assert.equal(sum.stats.bestTier, 2);
});







