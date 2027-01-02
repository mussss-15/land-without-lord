// การทดสอบครบวงจรข้อ 12: ตรวจเสียงครบ 10 เพลง 36 เอฟเฟกต์, สอนเล่น 6 หัวข้อ + hand.svg,
// และเล่นครบ 12 ฤดูจากหมู่บ้านถึงป้อมพร้อมเซฟ/โหลดทุกจังหวะ (รวมกลางศึกและท้าย t=11)

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import * as E from '../src/engine/index.js';
import { buildContentBundle, getSeasonNews } from '../src/content/loader.js';
import { pickTutorialKey, TUTORIAL_TIPS } from '../src/ui/tutorial.js';
import {
  AMBIENCE_CONFIG,
  computeAmbienceMix,
  crowdRatioForPop,
  CUSTOM_AMBIENCE_IDS,
  CUSTOM_MUSIC_IDS,
  resolveAmbienceUrl,
  resolveMusicUrl,
  TRACK_PROFILES,
} from '../src/ui/audio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadWarEngine() {
  const ctx = { window: {}, console };
  ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'game-kit/js/war.js'), 'utf8'), ctx);
  return ctx.window.War.Engine;
}

function loadBundle() {
  const readJson = rel => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  return buildContentBundle({
    village: readJson('game-kit/content/village.json'),
    fort: readJson('game-kit/content/fort.json'),
    events: readJson('game-kit/content/events.json'),
    extra: readJson('src/content/act1-extra.json'),
  });
}

function roundTripSave(S) {
  const raw = E.serializeSave(S);
  assert.ok(!/<svg/i.test(raw), 'Save JSON must never contain SVG');
  assert.ok(!/NaN/.test(raw), 'Save JSON must never contain NaN');
  const parsed = E.parseSave(raw);
  assert.equal(parsed.ok, true, `Save parse failed: ${parsed.error}`);
  const val = E.validateSave(parsed.state);
  assert.equal(val.ok, true, `Save validate failed: ${val.errors?.join(', ')}`);
  return parsed.state;
}

function assertCleanNumbers(S) {
  const nums = [
    S.home.civ,
    S.home.hands,
    S.home.men,
    S.home.arms,
    S.home.house,
    S.home.store,
    S.home.silver,
    S.home.wood,
    S.home.iron,
    S.home.heart,
    S.home.fame,
  ];
  for (const x of nums) {
    assert.ok(Number.isFinite(x), `Resource is not finite: ${x}`);
    assert.ok(x >= 0, `Resource went negative: ${x}`);
  }
}

test('Task 12: all 10 music tracks and 36 SFX files from catalog.json exist and are non-empty', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'game-kit/catalog.json'), 'utf8'));
  const musicKeys = Object.keys(catalog.music);
  const sfxKeys = Object.keys(catalog.sounds);

  assert.equal(musicKeys.length, 10, `Expected 10 music tracks, found ${musicKeys.length}`);
  assert.equal(sfxKeys.length, 36, `Expected 36 SFX files, found ${sfxKeys.length}`);

  const soundSrc = fs.readFileSync(path.join(ROOT, 'game-kit/js/sound.js'), 'utf8');
  for (const key of musicKeys) {
    const fp = path.join(ROOT, 'game-kit/audio/music', `${key}.mp3`);
    assert.ok(fs.existsSync(fp), `Missing music file: ${fp}`);
    const stat = fs.statSync(fp);
    assert.ok(stat.size > 1024, `Music file too small/empty: ${key}.mp3 (${stat.size} bytes)`);
    assert.ok(soundSrc.includes(`"${key}"`), `sound.js LOOP missing music key: ${key}`);
  }

  for (const key of sfxKeys) {
    const fp = path.join(ROOT, 'game-kit/audio/sfx', `${key}.mp3`);
    assert.ok(fs.existsSync(fp), `Missing SFX file: ${fp}`);
    const stat = fs.statSync(fp);
    assert.ok(stat.size > 512, `SFX file too small/empty: ${key}.mp3 (${stat.size} bytes)`);
  }
});

test('Audio mix: custom 7 Act 1 tracks exist in audio/music/ with locked gains, 6000 Hz low-pass, and 20-60s breathing pause', () => {
  assert.equal(CUSTOM_MUSIC_IDS.length, 7);
  for (const id of CUSTOM_MUSIC_IDS) {
    const url = resolveMusicUrl(id);
    assert.equal(url, `./audio/music/${id}.mp3`);
    const fp = path.join(ROOT, 'audio/music', `${id}.mp3`);
    assert.ok(fs.existsSync(fp), `Missing custom music file: ${fp}`);
    assert.ok(fs.statSync(fp).size > 100_000, `Custom music too small: ${id}.mp3`);
  }
  assert.equal(resolveMusicUrl('court'), './game-kit/audio/music/court.mp3');

  assert.equal(TRACK_PROFILES.city.gain, 0.2);
  assert.equal(TRACK_PROFILES.winter.gain, 0.4);
  assert.equal(TRACK_PROFILES.title.gain, 0.45);
  assert.equal(TRACK_PROFILES.battle.gain, 0.5);
  assert.equal(TRACK_PROFILES.boss.gain, 0.5);
  assert.equal(TRACK_PROFILES.glory.gain, 0.5);
  assert.equal(TRACK_PROFILES.sorrow.gain, 0.4);

  assert.equal(TRACK_PROFILES.city.lowpassHz, 6000);
  assert.equal(TRACK_PROFILES.winter.lowpassHz, 6000);
  assert.equal(TRACK_PROFILES.city.fadeIn, 3.0);
  assert.equal(TRACK_PROFILES.winter.fadeIn, 3.0);
  assert.equal(TRACK_PROFILES.city.gapMin, 20);
  assert.equal(TRACK_PROFILES.city.gapMax, 60);
  assert.equal(TRACK_PROFILES.winter.gapMin, 20);
  assert.equal(TRACK_PROFILES.winter.gapMax, 60);
  assert.equal(TRACK_PROFILES.battle.gapMax, 0);
  assert.equal(TRACK_PROFILES.boss.gapMax, 0);
});

test('Ambience mix: 9 upgraded files exist, seasonal + map water (35%) + rain (30%) + fire/wind + crowd disabled (<=40%) + max 3 layers', () => {
  assert.equal(CUSTOM_AMBIENCE_IDS.length, 9);
  for (const id of CUSTOM_AMBIENCE_IDS) {
    assert.equal(resolveAmbienceUrl(id), `./audio/ambience/${id}.mp3`);
    const fp = path.join(ROOT, 'audio/ambience', `${id}.mp3`);
    assert.ok(fs.existsSync(fp), `Missing ambience file: ${fp}`);
    assert.ok(fs.statSync(fp).size > 100_000, `Ambience file too small: ${id}.mp3`);
  }

  assert.equal(AMBIENCE_CONFIG.seasonCrossfadeSec, 3.0);
  assert.equal(AMBIENCE_CONFIG.loopCrossfadeSec, 1.5);
  assert.equal(AMBIENCE_CONFIG.mapWaterRatio, 0.35);
  assert.equal(AMBIENCE_CONFIG.rainSeasonRatio, 0.3);
  assert.equal(AMBIENCE_CONFIG.crowdMaxRatio, 0.4);
  assert.equal(AMBIENCE_CONFIG.enableCrowd, false);
  assert.equal(AMBIENCE_CONFIG.maxLayers, 3);

  const S = E.createInitialState(1, { name: 'ทดสอบ' });
  const base = AMBIENCE_CONFIG.baseGain;

  // 1. Seasonal ambience per quarter (no crowd played when enableCrowd === false)
  for (const [q, key] of [
    [0, 'spring'],
    [1, 'summer'],
    [2, 'autumn'],
    [3, 'winter'],
  ]) {
    S.q = q;
    const mix = computeAmbienceMix(S, { mapOpen: false });
    assert.deepEqual(Object.keys(mix), [key]);
    assert.equal(mix[key], base);
    assert.equal(mix.crowd, undefined);
  }

  // 2. Map view adds water at 35% of seasonal level
  S.q = 0;
  const mapMix = computeAmbienceMix(S, { mapOpen: true });
  assert.deepEqual(Object.keys(mapMix).sort(), ['spring', 'water']);
  assert.ok(Math.abs(mapMix.water - mapMix.spring * 0.35) < 0.001);

  // 3. Rain reduces seasonal to 30% and plays rain
  const rainMix = computeAmbienceMix(S, { rain: true, mapOpen: true });
  assert.equal(Object.keys(rainMix).length, 3);
  assert.ok(Math.abs(rainMix.spring - base * 0.3) < 0.001);
  assert.equal(rainMix.rain, base);
  assert.ok(Math.abs(rainMix.water - rainMix.spring * 0.35) < 0.001);

  // 4. Fire / raided uses fire + wind
  S.q = 3;
  S.local.lastRaid = { win: false };
  const fireMix = computeAmbienceMix(S, { mapOpen: false });
  assert.ok(fireMix.fire > 0 && fireMix.wind > 0);
  assert.ok(Object.keys(fireMix).length <= 3);
  S.local.lastRaid = null;

  // 5. Future crowd scaling caps at 40% and total active layers NEVER exceed 3 even with rain + map + crowd
  assert.equal(crowdRatioForPop(600), 0);
  assert.ok(crowdRatioForPop(1500) > 0 && crowdRatioForPop(1500) < 0.4);
  assert.equal(crowdRatioForPop(10000), 0.4);
  S.q = 1;
  S.home.civ = 3000;
  const stressMix = computeAmbienceMix(S, { rain: true, mapOpen: true, enableCrowd: true });
  assert.ok(Object.keys(stressMix).length <= 3, `Expected <= 3 layers, got ${Object.keys(stressMix).length}`);
});

test('Task 12: tutorial keys match catalog.json (6 keys + hand.svg) and respect seen/enabled/context rules', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'game-kit/catalog.json'), 'utf8'));
  const expectedKeys = Object.keys(catalog.tutorial).sort();
  const actualKeys = Object.keys(TUTORIAL_TIPS).sort();
  assert.deepEqual(actualKeys, expectedKeys);
  assert.deepEqual(actualKeys, ['city', 'lanes', 'loyal', 'map', 'orders', 'season']);

  const handSvgPath = path.join(ROOT, 'game-kit/ui/hand.svg');
  assert.ok(fs.existsSync(handSvgPath) && fs.statSync(handSvgPath).size > 100);

  let S = E.createInitialState(7, { difficulty: 'easy', name: 'ทดสอบ' });
  E.startSeason(S, { eventsData: loadBundle().events });

  // Active choice modal suppresses tutorial card until deferred/resolved
  assert.ok(E.getActiveChoiceInstance(S), 'Spring 1351 starts with active yuan-corvee choice');
  assert.equal(pickTutorialKey({ S, tab: 'eco', mobilePanelOpen: false }), null);
  E.deferActiveChoice(S, E.getActiveChoiceInstance(S).instanceId);

  // First encounter in city -> city, then season
  assert.equal(pickTutorialKey({ S, tab: 'eco', mobilePanelOpen: false }), 'city');
  S.tutorial.seen.push('city');
  assert.equal(pickTutorialKey({ S, tab: 'eco', mobilePanelOpen: false }), 'season');
  S.tutorial.seen.push('season');
  assert.equal(pickTutorialKey({ S, tab: 'eco', mobilePanelOpen: false }), null);

  // Suppressed during modals/crises/report
  S.tutorial.seen = [];
  S.events.activeModal = { id: 'red-turban' };
  assert.equal(pickTutorialKey({ S, tab: 'eco', mobilePanelOpen: false }), null);
  S.events.activeModal = null;

  // Battle ph=0 -> orders then lanes; ph=2 -> null
  S.activeBattle = { ph: 0, engine: { round: 0 } };
  assert.equal(pickTutorialKey({ S, tab: 'army' }), 'orders');
  S.tutorial.seen.push('orders');
  assert.equal(pickTutorialKey({ S, tab: 'army' }), 'lanes');
  S.activeBattle.ph = 2;
  assert.equal(pickTutorialKey({ S, tab: 'army' }), null);
  S.activeBattle = null;

  // Year 2 map & officer tips
  S.year = 1352;
  assert.equal(pickTutorialKey({ S, tab: 'army' }), 'map');
  S.tutorial.seen.push('map');
  S.home.men = 120;
  E.checkFirstOfficer(S);
  assert.equal(pickTutorialKey({ S, tab: 'army' }), 'loyal');

  // Permanent disable survives save/reload
  S.tutorial.enabled = false;
  S = roundTripSave(S);
  assert.equal(S.tutorial.enabled, false);
  assert.equal(pickTutorialKey({ S, tab: 'army' }), null);
});

test('Task 12: full 12-season Fort playthrough with Choice Events + save/reload across every turnPhase (including mid-outcome, mid-battle & t=11)', () => {
  const warEngine = loadWarEngine();
  const bundle = loadBundle();

  let S = E.createInitialState(4, { difficulty: 'normal', name: 'ป้อมหินขาว', ethnicity: 'semu', gender: 'f' });
  const eventsSeen = [];
  const rumorsSeen = [];
  let testedMidBattleReload = false;
  let testedCloseBattleReload = false;
  let testedMidOutcomeReload = false;
  let sawTwoEnvoys = false;

  const resolveSeasonChoices = () => {
    let guard = 0;
    while (guard++ < 6 && S.local.choiceQueue.length > 0) {
      const inst = S.local.choiceQueue[0];
      const v = E.getChoiceView(S, inst);
      let pick = null;
      if (inst.id === 'refugee-wave') {
        pick = v.options.find(o => o.id === 'admit-fit' && !o.disabled) || v.options.find(o => o.id === 'open-all' && !o.disabled);
      } else if (inst.id === 'yuan-corvee') {
        pick = v.options.find(o => o.id === 'full' && !o.disabled) || v.options.find(o => o.id === 'bribe_half' && !o.disabled);
      } else if (inst.id === 'yuan-tax-envoy') {
        pick = v.options.find(o => o.id === 'full' && !o.disabled) || v.options.find(o => o.id === 'silver_comp' && !o.disabled);
      } else if (inst.id === 'rebel-grain-ask') {
        pick = v.options.find(o => o.id === 'polite_no' && !o.disabled);
      } else if (inst.id === 'court-patronage') {
        pick = v.options.find(o => o.id === 'decline-independent' && !o.disabled);
      } else {
        pick = v.options.find(o => !o.disabled);
      }
      if (!pick) pick = v.options.find(o => !o.disabled);
      const res = E.resolveChoice(S, inst.instanceId, pick.id);
      assert.equal(res.ok, true, `resolveChoice failed for ${inst.id}/${pick.id}: ${res.error}`);
      assert.ok(S.local.lastChoiceOutcome, 'Outcome card must be set after resolveChoice');
      // Test save/reload persistence mid-outcome + idempotency guard
      if (!testedMidOutcomeReload) {
        const civAfter = S.home.civ;
        const storeAfter = S.home.store;
        S = roundTripSave(S);
        assert.equal(S.local.lastChoiceOutcome.instanceId, inst.instanceId);
        const dup = E.resolveChoice(S, inst.instanceId, pick.id);
        assert.equal(dup.ok, false);
        assert.equal(dup.idempotent, true);
        assert.equal(S.home.civ, civAfter);
        assert.equal(S.home.store, storeAfter);
        testedMidOutcomeReload = true;
      }
      E.acknowledgeChoiceOutcome(S);
    }
  };

  const fightActiveBattleWithMidReload = isClose => {
    while (S.activeBattle) {
      const ab = S.activeBattle;
      // Round 1 -> save & reload -> verify exact round, men, morale preserved
      ab.ph = 1;
      ab.engine = warEngine.round(ab.engine, ['hold', 'hold', 'hold']);
      const roundAfter1 = ab.engine.round;
      const menAfter1 = JSON.stringify(ab.engine.sq[0].map(q => q.men));
      const morAfter1 = JSON.stringify(ab.engine.sq[0].map(q => q.mor));

      S = roundTripSave(S);
      assert.equal(S.activeBattle.engine.round, roundAfter1);
      assert.equal(JSON.stringify(S.activeBattle.engine.sq[0].map(q => q.men)), menAfter1);
      assert.equal(JSON.stringify(S.activeBattle.engine.sq[0].map(q => q.mor)), morAfter1);

      if (isClose) testedCloseBattleReload = true;
      else testedMidBattleReload = true;

      // Finish remaining rounds
      while (!S.activeBattle.engine.over) {
        S.activeBattle.engine = warEngine.round(S.activeBattle.engine, ['hold', 'hold', 'hold']);
      }
      const res = warEngine.result(S.activeBattle.engine);
      E.finishActiveBattle(S, res, { warEngine, eventsData: bundle.events });
      S = roundTripSave(S);
    }
  };

  for (let step = 0; step < 12; step++) {
    E.startSeason(S, { eventsData: bundle.events });
    S = roundTripSave(S);

    // Beat 2: Historical event modal before choices
    if (S.events.activeModal) {
      eventsSeen.push(S.events.activeModal.id);
      E.acknowledgeEventModal(S);
    }

    // Resolve all Choice Events cleanly through Choice API (replaces refugee/draft/quota/rebel sliders)
    resolveSeasonChoices();

    // Strategy: build toward Fort (tier >= 2) cleanly using only Public APIs (loyal + protect villages)
    E.setTax(S, S.year >= 1352 && S.home.store < 700 ? 3 : 2);

    // Feed civilians if rice calendar shows shortage, while preserving Fort 6-month army reserve
    if (S.q === 0 || S.q === 1) {
      const cal = E.calendar(S);
      const keep = S.home.men * E.C.soldierEat * 6;
      const amt = Math.min(cal.short, Math.max(0, S.home.store - keep));
      if (amt >= 20 && S.home.orders > 0) E.relief(S, amt);
    }

    // Orders
    if (S.year === 1351) {
      if (S.q === 0) {
        E.build(S, 'tower');
        E.build(S, 'canal');
        E.train(S);
      } else if (S.q === 1) {
        E.build(S, 'granary');
        E.build(S, 'smith');
      } else if (S.q === 2) {
        E.build(S, 'fence');
        E.recruit(S, Math.min(35, E.recruitMax(S)));
        E.train(S);
      } else if (S.q === 3) {
        if (S.home.tents > 0) E.build(S, 'huts');
        E.ask(S);
        E.build(S, 'clear');
      }
    } else {
      if (S.home.tents > 0 && S.home.orders > 0 && !E.canBuild(S, 'huts')) {
        E.build(S, 'huts');
      }
      for (const bKey of ['granary2', 'earthwall', 'barracks', 'canal2']) {
        if (S.home.orders > 0 && !E.canBuild(S, bKey)) {
          E.build(S, bKey);
        }
      }
      if (S.home.orders > 0 && S.home.men < 175) {
        const canRec = E.recruitMax(S);
        if (canRec >= 15) E.recruit(S, Math.min(55, canRec));
      }
      if (S.home.orders > 0 && S.home.men < 175 && S.home.silver > 100 && E.hireMax(S) >= E.FORT.hireMin) {
        E.hire(S, Math.min(40, E.hireMax(S)));
      }
      // Protect & aid unjoined non-proud villages first to push people >= 2200
      const villOrder = [...S.local.villages].sort((a, b) => Number(a.proud) - Number(b.proud));
      for (const v of villOrder) {
        if (v.in || S.home.orders < 1) continue;
        if (v.guard === 0 && !E.canProtectVillage(S, v.id)) {
          E.protectVillage(S, v.id);
        }
        if (
          S.home.orders > 0 &&
          !v.in &&
          v.trust < E.FORT.join &&
          S.home.store > Math.max(680, S.home.men * 3 + (S.q === 2 ? S.local.quotaDue : 0)) &&
          !E.canAidVillage(S, v.id)
        ) {
          E.aidVillage(S, v.id);
        }
      }
      if (S.home.orders > 0 && S.home.vet < 2) {
        E.train(S);
      }
      E.checkFirstOfficer(S);
      for (const v of S.local.villages) {
        if (v.in && v.guard === 0 && E.homeMen(S) > 100) {
          E.setVillageGuard(S, v.id, 15);
        }
      }
    }

    // Labor allocation: max farm, then build queue, forest (for wood/firewood/earthwall), craft
    const farmNeed = E.need(S);
    E.setJob(S, 'farm', Math.min(farmNeed, S.home.hands));
    if (S.home.queue.length > 0 && E.idle(S) > 0) {
      const workNeeded = S.home.queue.reduce((a, q) => a + (q.need - q.did), 0);
      E.setJob(S, 'build', Math.min(E.idle(S), Math.max(120, workNeeded)));
    }
    if (E.idle(S) > 0) {
      const forestCap = S.home.wood < 8000 ? 260 : 80;
      E.setJob(S, 'forest', Math.min(E.idle(S), forestCap));
    }
    if (E.idle(S) > 0) {
      E.setJob(S, 'craft', E.idle(S));
    }

    // End season -> handle seasonal battles -> handle t=11 two-envoys -> report
    E.beginEndSeason(S, { warEngine, eventsData: bundle.events });
    S = roundTripSave(S);

    if (S.turnPhase === 'end-battles') {
      fightActiveBattleWithMidReload(false);
    }

    if (S.turnPhase === 'two-envoys') {
      sawTwoEnvoys = true;
      assert.equal(S.tier, 2, 'two-envoys must only trigger when tier >= 2');
      // Verify live 1.6x / 1.0x / 0.6x scaling at t=11 before submitting
      const evNone = E.evaluateTwoEnvoys(S, { yuanRice: 0, yuanMen: 0, rebelRice: 0, rebelMen: 0 });
      const evOne = E.evaluateTwoEnvoys(S, {
        yuanRice: S.crisis.rice,
        yuanMen: S.crisis.men,
        rebelRice: 0,
        rebelMen: 0,
      });
      const evBoth = E.evaluateTwoEnvoys(S, {
        yuanRice: S.crisis.rice,
        yuanMen: S.crisis.men,
        rebelRice: S.crisis.rice,
        rebelMen: S.crisis.men,
      });
      assert.equal(evNone.scale, 1.6);
      assert.equal(evOne.scale, 1.0);
      assert.equal(evBoth.scale, E.FORT.close.bothPaidScale);

      // Submit to Yuan cleanly, fight closing battle with mid-battle reload
      E.submitTwoEnvoys(
        S,
        { yuanRice: S.crisis.rice, yuanMen: S.crisis.men, rebelRice: 0, rebelMen: 0 },
        { warEngine },
      );
      assert.equal(E.totalVillageGuards(S), 0, 'All village guards must be recalled before closing battle');
      S = roundTripSave(S);
      fightActiveBattleWithMidReload(true);
    }

    assert.equal(S.turnPhase, 'report', `Expected report phase at season ${step + 1}, got ${S.turnPhase}`);
    for (const rm of S.lastReport.rumors || []) {
      rumorsSeen.push(rm.id);
    }
    // Check news dedup runs without throwing
    const seasonNews = getSeasonNews(bundle, S, S.lastReport.y, S.lastReport.q);
    assert.ok(Array.isArray(seasonNews));
    assertCleanNumbers(S);

    E.advanceToNextSeason(S, { eventsData: bundle.events });
    S = roundTripSave(S);
    if (S.stats.over) break;
  }

  // Assertions for full 1351-1353 Milestone completion
  assert.equal(S.done, 12, 'Must complete all 12 seasons');
  assert.equal(S.stats.over, null, 'Player should survive all 12 seasons');
  assert.equal(S.player.ethnicity, 'semu');
  assert.equal(S.player.gender, 'f');
  assert.deepEqual(eventsSeen, ['red-turban', 'haozhou', 'zhang-rise'], 'All 3 1351-1353 events must fire in order');
  assert.deepEqual(rumorsSeen, ['red-turban', 'haozhou', 'zhang-rise'], 'All 3 1351-1353 rumors must appear 1 season prior');
  assert.ok(
    S.tier >= 2,
    `Should reach Fort tier 2 (got tier=${S.tier}, checklist=${JSON.stringify(E.fortChecklist(S))})`,
  );
  assert.ok(S.officers.list.length >= 1, 'First officer should spawn in Year 2-3');
  assert.equal(sawTwoEnvoys, true, 'Two-envoys crisis must trigger at end of Winter 1353 when tier >= 2');
  assert.equal(testedMidOutcomeReload, true, 'Mid-outcome save/reload + idempotency must run');
  assert.equal(testedMidBattleReload, true, 'Mid-battle save/reload must run during seasonal battle');
  assert.equal(testedCloseBattleReload, true, 'Mid-battle save/reload must run during closing battle');

  // Continue seamlessly into 1354+ Sandbox!
  const ageAt1353 = S.player.age;
  E.continueIntoSandbox(S, { eventsData: bundle.events });
  assert.equal(S.sandbox.continued, true);
  assert.equal(S.year, 1354);
  assert.equal(S.q, 0);
  assert.equal(S.turnPhase, 'play');

  const sandboxEvents = [];
  for (let step = 0; step < 8; step++) {
    if (step > 0) E.startSeason(S, { eventsData: bundle.events });
    if (S.events.activeModal) {
      sandboxEvents.push(S.events.activeModal.id);
      E.acknowledgeEventModal(S);
    }
    resolveSeasonChoices();
    if (E.canPromoteToCounty(S) && S.home.orders > 0) {
      assert.equal(E.promoteToCounty(S), '');
    }
    E.setJob(S, 'farm', Math.min(E.need(S), S.home.hands));
    E.beginEndSeason(S, { warEngine, eventsData: bundle.events });
    if (S.turnPhase === 'end-battles') {
      fightActiveBattleWithMidReload(false);
    }
    assert.equal(S.turnPhase, 'report');
    assertCleanNumbers(S);
    E.advanceToNextSeason(S, { eventsData: bundle.events });
    S = roundTripSave(S);
    if (S.stats.over) break;
  }

  assert.ok(S.year >= 1355, `Expected sandbox to advance into 1355+, got ${S.year}`);
  assert.ok(S.player.age > ageAt1353, 'Player should continue aging in sandbox years');
  assert.ok(sandboxEvents.length >= 1, `Expected 1354+ historical events to fire, got ${JSON.stringify(sandboxEvents)}`);
});
