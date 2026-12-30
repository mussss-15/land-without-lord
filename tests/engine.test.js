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

test('Task 1: config constants are deeply frozen and match PLAN.md', () => {
  assert.equal(CURRENT_VERSION, 2);
  assert.equal(FORT.close.bothPaidScale, 0.6);
  assert.equal(FORT.close.unpaidScale, 0.6);
  assert.equal(FORT.close.paidThreshold, 0.95);
  assert.equal(LOY.friendDead, -3);
  assert.equal(Object.keys(BUILDINGS).length, 11);

  assert.throws(() => { C.quota = 999; }, TypeError);
  assert.throws(() => { FORT.close.bothPaidScale = 0.9; }, TypeError);
  assert.throws(() => { FORT.vill[0].pop = 1; }, TypeError);
  assert.throws(() => { LOY.friendDead = -2; }, TypeError);
  assert.throws(() => { BUILDINGS.canal.wood = 0; }, TypeError);
  assert.throws(() => { CONFIG.C.eat = 0; }, TypeError);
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

test('Task 1: initial state matches Save Schema v2 and survives JSON round-trip', () => {
  const S = createInitialState(4821);
  assert.equal(S.v, 2);
  assert.equal(S.seed, 4821);
  assert.equal(S.turnPhase, 'play');
  assert.equal(seasonIndex(S), 0);
  assert.equal(S.home.civ, 590);
  assert.equal(S.home.men, 30);
  assert.equal(S.home.hands, 265);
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

  // Migrate v1 save cleanly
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
  assert.equal(migrated.state.v, 2);
  assert.equal(migrated.state.factions.yuan.affinity, 58);
  assert.deepEqual(migrated.state.crisis, { on: 'refugee', n: 460 });
  assert.equal(migrated.state.local.villages.length, 5);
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

test('Task 2: Year 1 economy runs in Node with window undefined and matches rules.js 100%', () => {
  assert.equal(typeof globalThis.window, 'undefined');

  // Test multiple seeds covering both dry and wet Year 1, and both with/without canal
  for (const seed of [1, 2, 3, 7, 15]) {
    for (const buildCanal of [true, false]) {
      const L = LegacyRules.start(seed);
      const S = createInitialState(seed);

      assert.equal(S.home.dry, L.dry);
      assert.equal(S.local.camp, L.camp);

      for (let q = 0; q < 4; q++) {
        // Apply identical actions to both LegacyRules and our engine
        if (q === 0) {
          assert.equal(build(S, 'tower'), LegacyRules.build(L, 'tower'));
          if (buildCanal) {
            assert.equal(build(S, 'canal'), LegacyRules.build(L, 'canal'));
          } else {
            assert.equal(build(S, 'smith'), LegacyRules.build(L, 'smith'));
          }
          assert.equal(train(S), LegacyRules.train(L));
          setJob(S, 'farm', 220); LegacyRules.setJob(L, 'farm', 220);
          setJob(S, 'forest', 20); LegacyRules.setJob(L, 'forest', 20);
          setJob(S, 'build', 25); LegacyRules.setJob(L, 'build', 25);
        } else if (q === 1) {
          assert.equal(admit(S, 150, false), LegacyRules.admit(L, 150, false));
          assert.equal(relief(S, 180), LegacyRules.relief(L, 180));
          assert.equal(build(S, 'granary'), LegacyRules.build(L, 'granary'));
          setJob(S, 'farm', need(S)); LegacyRules.setJob(L, 'farm', LegacyRules.need(L));
          setJob(S, 'forest', 40); LegacyRules.setJob(L, 'forest', 40);
          setJob(S, 'build', 50); LegacyRules.setJob(L, 'build', 50);
        } else if (q === 2) {
          setTax(S, 2); L.tax = 2;
          assert.equal(build(S, 'fence'), LegacyRules.build(L, 'fence'));
          assert.equal(recruit(S, 20), LegacyRules.recruit(L, 20));
          assert.equal(train(S), LegacyRules.train(L));
          setJob(S, 'build', 30); LegacyRules.setJob(L, 'build', 30);
          setJob(S, 'forest', 10); LegacyRules.setJob(L, 'forest', 10);
        } else if (q === 3) {
          assert.equal(build(S, 'huts'), LegacyRules.build(L, 'huts'));
          assert.equal(ask(S), LegacyRules.ask(L));
          assert.equal(build(S, 'clear'), LegacyRules.build(L, 'clear'));
          setJob(S, 'build', 60); LegacyRules.setJob(L, 'build', 60);
          setJob(S, 'forest', 60); LegacyRules.setJob(L, 'forest', 60);
          setJob(S, 'craft', 80); LegacyRules.setJob(L, 'craft', 80);
        }

        // Check forecast BEFORE resolving season
        const f = forecast(S);
        const beforeStore = S.home.store;
        const beforeHouse = S.home.house;
        const beforeSilver = S.home.silver;
        const beforeWood = S.home.wood;
        const beforeIron = S.home.iron;

        const repNew = resolveSeasonEconomy(S);
        const repOld = LegacyRules.endSeason(L);

        // forecast() must match actual post-economy deltas 100%
        assert.equal(Math.round(S.home.store - beforeStore), f.store, `seed=${seed} q=${q} store forecast`);
        assert.equal(Math.round(S.home.house - beforeHouse), f.house, `seed=${seed} q=${q} house forecast`);
        assert.equal(Math.round(S.home.silver - beforeSilver), f.silver, `seed=${seed} q=${q} silver forecast`);
        assert.equal(Math.round(S.home.wood - beforeWood), f.wood, `seed=${seed} q=${q} wood forecast`);
        assert.equal(Math.round(S.home.iron - beforeIron), f.iron, `seed=${seed} q=${q} iron forecast`);
        assert.equal(Math.round(f.short), repNew.short, `seed=${seed} q=${q} short forecast`);

        advanceLegacyStyleYear1(S);

        // Verify parity with LegacyRules
        assert.equal(repNew.harvest, repOld.harvest);
        assert.equal(repNew.tax, repOld.tax);
        assert.equal(repNew.spoil, repOld.spoil);
        assert.equal(repNew.short, repOld.short);
        assert.equal(repNew.fire, repOld.fire || 0);
        assert.equal(repNew.cold, repOld.cold || 0);
        assert.equal(repNew.back, repOld.back || 0);
        assert.equal(repNew.starved, repOld.starved || 0);
        assert.equal(repNew.fled, repOld.fled || 0);

        assert.equal(S.home.civ, L.civ, `seed=${seed} q=${q} civ`);
        assert.equal(S.home.hands, L.hands, `seed=${seed} q=${q} hands`);
        assert.equal(S.home.men, L.men, `seed=${seed} q=${q} men`);
        assert.ok(Math.abs(S.home.house - L.house) < 1e-9, `seed=${seed} q=${q} house`);
        assert.ok(Math.abs(S.home.store - L.store) < 1e-9, `seed=${seed} q=${q} store`);
        assert.equal(S.home.cap, L.cap, `seed=${seed} q=${q} cap`);
        assert.ok(Math.abs(S.home.silver - L.silver) < 1e-9, `seed=${seed} q=${q} silver`);
        assert.equal(S.home.wood, L.wood, `seed=${seed} q=${q} wood`);
        assert.equal(S.home.iron, L.iron, `seed=${seed} q=${q} iron`);
        assert.equal(S.home.land, L.land, `seed=${seed} q=${q} land`);
        assert.equal(S.home.sown, L.sown, `seed=${seed} q=${q} sown`);
        assert.ok(Math.abs(S.home.care - L.care) < 1e-9, `seed=${seed} q=${q} care`);
        assert.equal(S.home.tents, L.tents, `seed=${seed} q=${q} tents`);
        assert.ok(Math.abs(S.home.heart - L.heart) < 1e-9, `seed=${seed} q=${q} heart`);
        assert.ok(Math.abs(S.factions.yuan.affinity - L.court) < 1e-9, `seed=${seed} q=${q} court`);
        assert.ok(Math.abs(S.home.fame - L.fame) < 1e-9, `seed=${seed} q=${q} fame`);
        assert.equal(S.stats.dead, L.dead, `seed=${seed} q=${q} dead`);
        assert.equal(S.stats.fled, L.fled, `seed=${seed} q=${q} fled`);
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

test('Task 2: canal coverage formula, build/cancel, trade modifiers, and scout/askList', () => {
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

  // Partial canal coverage when sown > 4200
  S.q = 1;
  S.home.dry = true;
  S.home.built.canal = 1;
  S.home.land = 6000;
  S.home.sown = 6000;
  S.home.jobs.farm = 300;
  assert.equal(canalCoverage(S), 4200);
  assert.equal(uncoveredLand(S), 1800);
  const rep = resolveSeasonEconomy(S);
  const expectedCare = 1 - 0.2 * (1800 / 6000);
  assert.ok(Math.abs(S.home.care - expectedCare) < 1e-9);
  assert.equal(rep.drought, Math.round(1800 * 0.2));
  assert.equal(rep.saved, Math.round(4200 * 0.2));

  // Trade modifiers (red-turban rice x1.3, saltShortage +10%)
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

  setJob(T, 'farm', 0);
  setJob(T, 'haul', 25);
  assert.ok(tradeMax(T, 'rice', false) > 0);
  assert.equal(trade(T, 'rice', 20, false), '');
  assert.equal(T.home.store, 360);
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

