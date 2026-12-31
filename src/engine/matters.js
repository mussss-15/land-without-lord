// คำนวณเรื่องค้าง (matters) และตัวแปรข้อความจาก S ล้วนๆ แก้ต้นเหตุแล้วหายเอง
// ครอบคลุมครบทุกคีย์ใน game-kit/content/village.json และ game-kit/content/fort-keys.json

import { C, FORT } from './config.js';
import {
  armyWage,
  calendar,
  firstMonth,
  fortChecklist,
  idle,
  output,
  people,
  R,
  runOut,
  uncoveredLand,
  villageSilverIncome,
} from './economy.js';
import { foeCount } from './battle.js';
import { activeOfficers } from './officers.js';
import { seasonIndex } from './state.js';
import { aidCost, homeMen, villageEffectiveGuard, villageName } from './villages.js';

const N = x => R(x).toLocaleString('en');

export function matters(S) {
  const o = [];
  const cal = calendar(S);
  const gap = runOut(cal);
  const queued = k => S.home.queue.some(x => x.k === k);
  const add = (on, hot, v, fix, extra = null) =>
    o.push({ on, hot, v, fix, ...(extra ? extra : {}) });

  // วิกฤตประจำฤดู (refugee หรือ two-envoys)
  if (S.crisis?.on === 'refugee') {
    add('refugee', 1, { n: S.local.crowd }, ['admit'], { isCrisis: true });
  } else if (S.crisis?.on === 'two-envoys') {
    add('two-envoys', 1, { rice: S.crisis.rice, men: S.crisis.men }, ['two-envoys'], { isCrisis: true });
  }

  // ข้าวชาวบ้านจะหมด
  if (gap) {
    const early = cal.out.findIndex(x => x.short > 0.02) < 3;
    add(
      'gap',
      early ? 1 : 0,
      { month: gap, lack: N(Math.max(cal.short, 1)), store: N(S.home.store) },
      ['tax', 'relief', 'trade'],
    );
  }

  // หมายเกณฑ์คนขุดแม่น้ำ (ใบไม้ผลิ)
  if (S.q === 0) {
    add('draft', S.local.draft < S.local.draftDue ? 1 : 0, { n: S.local.draftDue, set: S.local.draft }, ['draft']);
  }

  // ส่วยข้าวหลวง (ใบไม้ร่วง)
  if (S.q === 2) {
    add('quota', S.local.send < S.local.quotaDue ? 1 : 0, { n: S.local.quotaDue, set: S.local.send }, ['quota']);
  }

  // ข้าวล้นยุ้ง
  if (S.q < 3 && cal.spoil > 20 && !queued('granary') && !queued('granary2')) {
    const buildFix = S.year >= 1352 && S.home.built.granary ? 'b:granary2' : 'b:granary';
    add('cap', S.q === 2 ? 1 : 0, { cap: N(S.home.cap), over: N(cal.spoil / C.spoil) }, [buildFix, 'tax', 'trade']);
  }

  // คนในเพิงฟาง
  if (S.home.tents > 0 && S.q > 1 && !queued('huts')) {
    add(
      'tents',
      S.q === 3 ? 1 : 0,
      { n: N(S.home.tents), die: N(S.home.tents * 0.06), wood: N(S.home.tents * 3) },
      ['b:huts'],
    );
  }

  // ฟืนไม่พอหน้าหนาว
  const woodNeed = people(S) * C.firewood;
  const woodHave = S.home.wood + output(S).wood;
  if (S.q >= 2 && woodHave < woodNeed) {
    add('cold', S.q === 3 ? 1 : 0, { need: N(woodNeed), have: N(woodHave) }, ['jobs', 'trade']);
  }

  // งานก่อสร้างค้าง
  const workLeft = S.home.queue.reduce((a, x) => a + x.need - x.did, 0);
  if (S.home.queue.length > 0 && S.home.jobs.build < workLeft) {
    add('slow', 0, { n: workLeft, set: S.home.jobs.build }, ['jobs']);
  }

  // คนว่างงาน
  if (idle(S) > 15) {
    add('idle', 0, { n: idle(S) }, ['jobs']);
  }

  // นาไม่พอแรงงาน
  if (S.home.hands * C.mu > S.home.land + 900 && !queued('clear') && S.q !== 1) {
    add('land', 0, { hands: N(S.home.hands), can: N(S.home.land / C.mu) }, ['b:clear']);
  }

  // ---------- เรื่องเฉพาะปี 1 (หมู่บ้าน) ----------
  if (S.year === 1351) {
    if (S.q < 2 && !S.home.built.canal && !queued('canal')) {
      add('canal', 0, { lost: N(((S.home.land * (1 - C.seed)) / 3) * (1 - C.dry)) }, ['b:canal']);
    }
    if (foeCount(S) >= 12 && S.q < 3 && !S.local.raided) {
      const known = Boolean(S.local.campSeen || S.home.built.tower);
      add(
        'camp',
        S.q === 2 ? 1 : 0,
        { foes: known ? N(foeCount(S)) : `40 ถึง ${N(foeCount(S) * 1.6)}`, men: S.home.men },
        ['b:fence', 'recruit', 'train', known ? 'attack' : 'scout'],
      );
    }
    return o.sort((a, b) => b.hot - a.hot);
  }

  // ---------- เรื่องเฉพาะปี 2-3 (ขั้นป้อม) ----------
  const y = Math.min(FORT.raid.length - 1, S.year - 1351);
  const estRaid = R(FORT.raid[y] + people(S) * FORT.raidRich + S.local.foes);

  // ค่าจ้างทหารไม่พอ
  const wage = armyWage(S);
  const silverAvail = S.home.silver + output(S).silver + villageSilverIncome(S);
  if (wage > silverAvail) {
    add('wage', 1, { have: N(S.home.silver), need: N(Math.ceil(wage - silverAvail)) }, ['jobs', 'trade']);
  }

  // เสบียงยุ้งหลวงเลี้ยงทหารได้ไม่ถึง 6 เดือน
  if (S.home.men > 0) {
    const monthsFed = Math.floor(S.home.store / Math.max(1, S.home.men * C.soldierEat));
    if (monthsFed < FORT.fort.months) {
      add('army-rice', monthsFed < 3 ? 1 : 0, { n: monthsFed }, ['tax', 'trade']);
    }
  }

  // นานอกคลองส่งน้ำ
  const uncov = uncoveredLand(S);
  if (S.q < 2 && uncov > 0) {
    const nextCanal = !S.home.built.canal ? 'canal' : !S.home.built.canal2 ? 'canal2' : null;
    if (nextCanal && !queued(nextCanal)) {
      add('uncovered', 0, { n: N(uncov) }, [`b:${nextCanal}`]);
    }
  }

  // ยังไม่มีกำแพงดิน
  if (!S.home.built.earthwall && !queued('earthwall')) {
    add('no-wall', S.q === 2 ? 1 : 0, { foes: N(estRaid), men: N(homeMen(S)) }, ['b:earthwall']);
  }

  // ยังไม่มีโรงทหาร
  if (!S.home.built.barracks && !queued('barracks') && S.home.men >= 60) {
    add('bad-arms', 0, { n: N(S.home.men) }, ['b:barracks']);
  }

  // ภาษีหนักคนจะหนี
  if (S.q <= 2 && FORT.taxFlee[S.home.tax] > 0) {
    add('tax-flee', 1, { n: N((S.home.civ * FORT.taxFlee[S.home.tax]) / 3) }, ['tax']);
  }

  // คนที่ไล่ไปขึ้นเขาเป็นโจร
  if ((S.q === 1 || S.q === 2) && S.local.foes > 5) {
    add('wave-foe', S.q === 2 ? 1 : 0, { n: N(S.local.foes) }, ['recruit', 'b:earthwall']);
  }

  // โจรจะลงมาปลายใบไม้ร่วง
  if (S.q === 2 && !S.local.raided) {
    add('raid-soon', 1, { foes: N(estRaid) }, ['recruit', 'train', 'b:earthwall']);
  }

  // ฝ่ายผ้าแดงขอข้าว / สองฝ่ายโกรธ / จ่ายสองทาง
  if (S.q === 2 && S.local.rebelUnlocked && S.local.rebelDue > 0) {
    add(
      'rebel-ask',
      S.local.sendR < S.local.rebelDue ? 1 : 0,
      { n: S.local.rebelDue, set: S.local.sendR },
      ['rebel'],
    );
  }
  if (S.local.rebelAffinity < FORT.forageRebelBelow) {
    add('rebel-angry', S.q === 0 ? 1 : 0, {}, ['rebel', 'recruit']);
  }
  if (S.factions.yuan.affinity < FORT.forageYuanBelow) {
    add('court-angry', S.q === 0 ? 1 : 0, {}, ['quota', 'draft', 'recruit']);
  }
  if (
    S.q === 2 &&
    S.local.rebelDue > 0 &&
    S.local.send > S.local.quotaDue * 0.5 &&
    S.local.sendR > S.local.rebelDue * 0.5
  ) {
    add('both-paid', 0, {}, ['quota', 'rebel']);
  }

  // หมู่บ้านรอบข้าง: restless (ยึดมาแล้วเฝ้าไม่พอ), unguarded (เข้าร่วมแล้วโล่ง), ask-guard, ask-rice, proud
  const restlessV = S.local.villages.find(v => v.in && v.bySword > 0 && villageEffectiveGuard(S, v) < FORT.forceGuard);
  if (restlessV) {
    add(
      'restless',
      1,
      { village: villageName(restlessV.id), n: villageEffectiveGuard(S, restlessV), need: FORT.forceGuard },
      ['villages'],
      { villageId: restlessV.id },
    );
  }

  const unguardedV = S.local.villages.find(v => v.in && villageEffectiveGuard(S, v) < 1 && !v.bySword);
  if (unguardedV) {
    add('unguarded', S.q === 2 ? 1 : 0, { village: villageName(unguardedV.id) }, ['villages'], {
      villageId: unguardedV.id,
    });
  }

  const askGuardV = S.local.villages.find(v => !v.in && !v.proud && v.guard < 1);
  if (askGuardV) {
    add('ask-guard', 0, { village: villageName(askGuardV.id) }, ['villages'], { villageId: askGuardV.id });
  }

  const askRiceV = S.local.villages.find(v => !v.in && !v.proud && v.trust < FORT.join);
  if (askRiceV && S.home.store >= aidCost(S)) {
    add('ask-rice', 0, { village: villageName(askRiceV.id) }, ['villages'], { villageId: askRiceV.id });
  }

  const meng = S.local.villages.find(v => v.id === 'meng' && !v.in);
  if (meng) {
    add('proud', 0, { n: N(meng.pop) }, ['villages'], { villageId: 'meng' });
  }

  // รายการเช็กขั้นป้อม
  if (S.tier < 2) {
    const missing = fortChecklist(S).filter(x => !x[1]).length;
    if (missing > 0) {
      add('fort-list', 0, { n: missing }, ['fort']);
    }
  }

  // นายทัพคนแรกเพิ่งมาถึง
  const active = activeOfficers(S);
  if (active.length === 1 && active[0].joinedAt === seasonIndex(S)) {
    add('first-officer', 0, { name: active[0].name, n: N(S.home.men) }, ['officers']);
  }

  return o.sort((a, b) => b.hot - a.hot);
}
