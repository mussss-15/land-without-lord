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
