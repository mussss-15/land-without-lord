// จำลองบอท 11 แบบ ผ่าน Public API ของ src/engine/ จริง 500 รอบ แบ่ง 2 รอบชัดเจน:
//   รอบที่ 1 (--no-gen): ปิดโบนัส gen เทียบตารางอ้างอิง game-kit/design/FORT.md (เกณฑ์ ±15 จุด)
//   รอบที่ 2 (--with-gen): เปิดโบนัส gen เมื่อ tier >= 2 พิมพ์ตารางเปรียบเทียบแยกไว้โดยไม่ปรับเลขกลบ
// โหมดเทียบรายฤดู: node src/sim/verify-fort.js --diff <botIndex> <seed>

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as E from '../engine/index.js';
import { loadContentNode } from '../content/loader.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

// โหลด War.Engine และ Faces จาก game-kit/ (ไม่แก้ไฟล์ใน game-kit/)
export function loadKitRuntime() {
  if (!globalThis.War) {
    globalThis.window = globalThis;
    require(path.join(REPO_ROOT, 'game-kit/js/war.js'));
  }
  if (!globalThis.Faces) {
    globalThis.self = globalThis;
    require(path.join(REPO_ROOT, 'game-kit/js/faces.js'));
  }
  return { WarEngine: globalThis.War.Engine, Faces: globalThis.Faces };
}

// ค่าอ้างอิงจาก game-kit/design/FORT.md และ PLAN.md ส่วนที่ 5
export const FORT_REFERENCE = [
  { name: 'ไม่ทำอะไร', fort: 0, closeWin: 0, exactZero: true },
  { name: 'ปิดหมู่บ้าน เก็บตัว', fort: 0, closeWin: 0, exactZero: true },
  { name: 'มือใหม่', fort: 28, closeWin: 0 },
  { name: 'คุ้มครองหมู่บ้านรอบๆ', fort: 92, closeWin: 76 },
  { name: 'เหมือนคุ้มครอง แต่กดตั้งรับตลอด', fort: 74, closeWin: 66 },
  { name: 'ภักดีส่งครบ', fort: 96, closeWin: 74 },
  { name: 'เข้าข้างกบฏ', fort: 85, closeWin: 76 },
  { name: 'ยึดหมู่บ้านด้วยกำลัง', fort: 86, closeWin: 70 },
  { name: 'รับคนอพยพหมด', fort: 96, closeWin: 2 }, // อ้างอิงเดิม 54% (S.wait=0); ผู้ใช้ยืนยันรับค่า ~96% หลังใช้ refusedFoes จริงคู่ FORT.raid=[0,65,205] (ยังแพ้ปิดองก์ ~90%)
  { name: 'ทหารล้น', fort: 100, closeWin: 6 },
  { name: 'รีดภาษี', fort: 99, closeWin: 11 },
];

const TRI = { charge: 'hold', hold: 'shoot', shoot: 'charge' };
const VO = ['mkt', 'bai', 'huang', 'ferry', 'meng'];
const LIST = ['granary', 'canal', 'granary2', 'earthwall', 'barracks', 'smith', 'canal2'];
const R = Math.round;

function resolveActiveBattle(S, reads, WarEngine, disableGen, eventsData) {
  while (S.activeBattle) {
    let eng = S.activeBattle.engine;
    while (!eng.over) {
      const p = WarEngine.intent(eng, 1);
      const ord = p.map(x =>
        !x
          ? 'charge'
          : reads
            ? TRI[Object.entries(x).sort((a, b) => b[1] - a[1])[0][0]]
            : 'hold',
      );
      eng = WarEngine.round(eng, ord, null);
    }
    S.activeBattle.engine = eng;
    E.finishActiveBattle(S, WarEngine.result(eng), {
      warEngine: WarEngine,
      disableGen,
      eventsData,
    });
  }
}

function setJobs(S, map) {
  for (const [k, v] of Object.entries(map)) {
    E.setJob(S, k, v);
  }
}

function queueWorkLeft(S) {
  return S.home.queue.reduce((a, x) => a + (x.need - x.did), 0);
}

function assignLabor(S, opts = {}) {
  for (const k of ['forest', 'craft', 'haul', 'build']) E.setJob(S, k, 0);
  const h = S.home.jobs.haul;
  E.setJob(S, 'farm', 0);
  E.setJob(S, 'haul', h);
  E.setJob(S, 'farm', E.need(S));
  if (E.idle(S) < 0) return;

  if (opts.squeeze) {
    E.setJob(S, 'farm', R(E.need(S) * (1 - opts.squeeze)));
  }
  E.setJob(S, 'build', Math.min(E.idle(S), queueWorkLeft(S)));
  const woodNeed = (S.q >= 2 ? E.people(S) * E.C.firewood : 0) + (opts.wood || 0);
  E.setJob(S, 'forest', Math.min(E.idle(S), Math.ceil(Math.max(0, woodNeed - S.home.wood) / E.C.log)));
  E.setJob(S, 'craft', E.idle(S));
}

function tryBuildList(S, list) {
  for (const k of list) {
    if (S.home.built[k] || S.home.queue.some(x => x.k === k)) continue;
    if (E.canBuild(S, k)) return E.BUILDINGS[k].wood || 500;
    E.build(S, k);
  }
  return 600;
}

function feedPeople(S) {
  const c = E.calendar(S);
  const h = (8 - E.firstMonth(S) + 12) % 12 || 12;
  const short = c.out.slice(0, h).reduce((a, x) => a + x.short * S.home.civ * E.C.eat, 0);
  if (short > 5) {
    const keep = S.home.men * E.C.soldierEat * 3;
    const amt = Math.min(short, Math.max(0, S.home.store - keep));
    if (amt >= 1) E.relief(S, amt);
  }
}

const makeY1Bot = (o = {}) => S => {
  if (S.q === 0) {
    E.build(S, 'tower');
    E.build(S, 'canal');
    E.train(S);
    setJobs(S, { farm: 220, forest: 20, build: 25 });
  } else if (S.q === 1) {
    E.admit(S, o.adm ?? 180, false);
    E.relief(S, Math.min(S.home.store - 20, 240));
    setJobs(S, { farm: E.need(S), forest: 45, build: 60 });
    E.build(S, 'granary');
  } else if (S.q === 2) {
    E.build(S, 'fence');
    E.recruit(S, o.rec ?? 25);
    E.train(S);
    setJobs(S, { build: 30, forest: 10 });
  } else if (S.q === 3) {
    E.build(S, 'huts');
    E.ask(S);
    E.build(S, 'clear');
    setJobs(S, { build: 60, forest: 60, craft: 80 });
  }
};

const makeLateBot = o => (S, ctx) => {
  E.setTax(S, o.tax ?? 2);
  const y = S.year - 1351;

  if (S.q === 1) E.admit(S, S.local.crowd * (o.adm ?? 0.4), false);
  if (S.q === 1 || S.q === 0) feedPeople(S);

  const target = o.men(S) * (y === 2 && S.q === 3 ? 1.4 : 1);
  if (!o.novice && (S.q === 0 || S.q === 1)) {
    const c = E.calendar(S);
    if (E.runOut(c) && S.home.silver > 60 && c.short > 150) {
      const h = Math.min(R(S.home.hands * 0.12), Math.ceil(S.home.silver / E.price(S, 'rice', false) / 4), 120);
      setJobs(S, { farm: E.need(S) - h, haul: h });
      const k = E.tradeMax(S, 'rice', false);
      if (k > 50) E.trade(S, 'rice', k, false);
    }
  }

  if (!o.novice && S.home.men < target && S.home.silver > 80 && S.q > 1) {
    E.hire(S, target - S.home.men);
  }
  if (S.home.men < target) {
    const wantRec = Math.min(target - S.home.men, E.recruitMax(S), o.step || 60);
    if (wantRec >= 1) E.recruit(S, wantRec);
  }
  if (S.q === 0) {
    E.setDraft(S, R(S.local.draftDue * (o.court ?? 1)));
  }
  if (S.q === 2) {
    E.setSendQuota(S, R(S.local.quotaDue * (o.court ?? 1)));
    E.setSendRebel(S, R(S.local.rebelDue * (o.rebel ?? 0)));
  }

  let n = 0;
  for (const id of VO) {
    const v = E.getVillage(S, id);
    if (v.in) {
      if (v.bySword && v.guard < E.FORT.forceGuard && E.homeMen(S) > 45) {
        E.setVillageGuard(S, id, E.FORT.forceGuard);
      } else if (o.release && !v.bySword && v.guard && E.homeMen(S) < o.release) {
        E.setVillageGuard(S, id, 0);
      }
      continue;
    }
    if (o.force) {
      if (E.homeMen(S) > v.own * 2.2 && n < 1 && S.q !== 2) {
        const res = E.createForceVillageBattleSpec(S, id, ctx.WarEngine);
        if (res.ok) {
          E.startInteractiveBattle(S, res.spec, { warEngine: ctx.WarEngine, disableGen: ctx.disableGen });
          resolveActiveBattle(S, ctx.reads, ctx.WarEngine, ctx.disableGen, ctx.eventsData);
          if (v.in) n++;
        }
      }
    } else if (o.guard !== 0 && n < (o.pace || 1)) {
      if (E.protectVillage(S, id) === '') n++;
    }
  }

  if (o.aid) {
    for (const id of VO) {
      if (S.home.store > S.home.men * 1.2 + 150) {
        const v = E.getVillage(S, id);
        if (!v.in && E.aidVillage(S, id) === '') break;
      }
    }
  }

  const w = tryBuildList(S, o.list || LIST);
  if (S.home.orders > 0 && S.home.vet < 1.5 && S.home.men > 40) E.train(S);
  if (S.home.tents > 0 && S.q > 1) E.build(S, 'huts');
  if (S.home.hands * E.C.mu > S.home.land + 900) E.build(S, 'clear');
  assignLabor(S, { wood: w });
};

const frac = (f, m = 40) => S => Math.max(m, R(E.people(S) * f));

export const BOTS = {
  'ไม่ทำอะไร': {
    reads: false,
    y1: () => {},
    late: S => {
      if (S.q === 1) E.admit(S, 0, false);
    },
  },
  'ปิดหมู่บ้าน เก็บตัว': {
    reads: true,
    y1: makeY1Bot({ adm: 60 }),
    late: makeLateBot({ adm: 0, men: frac(0.09), guard: 0 }),
  },
  'มือใหม่': {
    reads: false,
    y1: makeY1Bot({ adm: 120, rec: 15 }),
    late: makeLateBot({
      novice: true,
      men: frac(0.07, 60),
      pace: 1,
      rebel: 0.3,
      court: 1,
      list: ['granary', 'smith', 'barracks', 'canal', 'granary2', 'canal2', 'earthwall'],
    }),
  },
  'คุ้มครองหมู่บ้านรอบๆ': {
    reads: true,
    y1: makeY1Bot(),
    late: makeLateBot({ men: frac(0.1, 90), pace: 1, release: 60, aid: 1, rebel: 0.6, court: 0.6 }),
  },
  'เหมือนคุ้มครอง แต่กดตั้งรับตลอด': {
    reads: false,
    y1: makeY1Bot(),
    late: makeLateBot({ men: frac(0.1, 90), pace: 1, release: 60, aid: 1, rebel: 0.6, court: 0.6 }),
  },
  'ภักดีส่งครบ': {
    reads: true,
    y1: makeY1Bot(),
    late: makeLateBot({ men: frac(0.08, 80), pace: 1, release: 60, aid: 1, court: 1, rebel: 0 }),
  },
  'เข้าข้างกบฏ': {
    reads: true,
    y1: makeY1Bot(),
    late: makeLateBot({ men: frac(0.1, 80), pace: 1, release: 60, aid: 1, court: 0, rebel: 1 }),
  },
  'ยึดหมู่บ้านด้วยกำลัง': {
    reads: true,
    y1: makeY1Bot({ rec: 40 }),
    late: makeLateBot({ men: frac(0.12, 110), force: 1, rebel: 0.5, court: 0.5 }),
  },
  'รับคนอพยพหมด': {
    reads: true,
    y1: makeY1Bot({ adm: 400 }),
    late: makeLateBot({ adm: 1, men: frac(0.08, 70), pace: 1, release: 60, rebel: 0.6, court: 0.6 }),
  },
  'ทหารล้น': {
    reads: true,
    y1: makeY1Bot({ rec: 60 }),
    late: makeLateBot({ men: frac(0.15, 120), pace: 2, rebel: 0, court: 0 }),
  },
  'รีดภาษี': {
    reads: true,
    y1: makeY1Bot(),
    late: makeLateBot({ men: frac(0.1, 90), tax: 4, pace: 1, release: 60, rebel: 1, court: 1 }),
  },
};

export function playBotRun(botName, seed, opts = {}) {
  const { WarEngine } = loadKitRuntime();
  const bot = BOTS[botName];
  if (!bot) throw new Error(`Unknown bot: ${botName}`);
  const disableGen = Boolean(opts.disableGen);
  const eventsData = opts.eventsData || null;

  const S = E.createInitialState(seed);
  E.startSeason(S, { eventsData, legacySliders: true });
  const trace = [];

  for (let turn = 0; turn < E.FORT.act1Seasons; turn++) {
    if (S.events.activeModal) {
      E.acknowledgeEventModal(S);
    }

    const ctx = { reads: bot.reads, WarEngine, disableGen, eventsData };
    if (S.year === 1351) {
      bot.y1(S, ctx);
    } else {
      bot.late(S, ctx);
    }

    // ปิดฤดู
    E.beginEndSeason(S, { warEngine: WarEngine, disableGen, eventsData, legacySliders: true });

    // เล่นศึกเชิงรับทุกกองในคิว
    if (S.turnPhase === 'end-battles') {
      resolveActiveBattle(S, bot.reads, WarEngine, disableGen, eventsData);
    }

    // ท้ายฤดูหนาว 1353 (t=11) ถ้าเป็นป้อมแล้ว -> ส่งให้ฝ่ายที่สนิทกว่าครบตาม fort-sim.js
    if (S.turnPhase === 'two-envoys' && S.crisis?.on === 'two-envoys') {
      const giveYuan = S.factions.yuan.affinity >= S.local.rebelAffinity;
      const offers = giveYuan
        ? { yuanRice: S.crisis.rice, yuanMen: S.crisis.men, rebelRice: 0, rebelMen: 0 }
        : { yuanRice: 0, yuanMen: 0, rebelRice: S.crisis.rice, rebelMen: S.crisis.men };
      E.submitTwoEnvoys(S, offers, { warEngine: WarEngine, disableGen });
      resolveActiveBattle(S, bot.reads, WarEngine, disableGen, eventsData);
    }

    // ตรวจความถูกต้องห้ามติดลบหรือ NaN
    for (const f of ['civ', 'hands', 'house', 'store', 'men', 'land', 'silver', 'wood', 'iron']) {
      if (!(S.home[f] >= -0.5) || !Number.isFinite(S.home[f])) {
        throw new Error(`Invalid resource ${botName} seed=${seed} t=${turn} ${f}=${S.home[f]}`);
      }
    }

    if (opts.trace) {
      trace.push({
        t: turn + 1,
        yq: `${S.year}q${S.q}`,
        people: E.people(S),
        men: S.home.men,
        house: R(S.home.house),
        store: R(S.home.store),
        silver: R(S.home.silver),
        heart: R(S.home.heart),
        court: R(S.factions.yuan.affinity),
        rebel: R(S.local.rebelAffinity),
        villagesIn: S.local.villages.filter(v => v.in).length,
        built: Object.keys(S.home.built).filter(k => S.home.built[k]).join(','),
      });
    }

    const adv = E.advanceToNextSeason(S, { eventsData, legacySliders: true });
    if (adv.finished) break;
  }

  return { S, trace };
}

export async function runFortSuite(runs = 500, opts = {}) {
  const bundle = opts.bundle || (await loadContentNode(REPO_ROOT));
  const disableGen = Boolean(opts.disableGen);
  const rows = [];

  for (const ref of FORT_REFERENCE) {
    const k = ref.name;
    let fort = 0;
    let fortAtSum = 0;
    let over = 0;
    let closeWin = 0;
    let peopleSum = 0;
    let menSum = 0;
    let deadSum = 0;
    let fledSum = 0;
    let storeSum = 0;
    let heartSum = 0;
    let villSum = 0;

    for (let s = 1; s <= runs; s++) {
      const { S } = playBotRun(k, s, { disableGen, eventsData: bundle.events });
      if (S.tier >= 2) {
        fort++;
        fortAtSum += S.home.fortReachedAt;
      }
      if (S.stats.over) over++;
      if (S.stats.closeWin) closeWin++;
      peopleSum += E.people(S);
      menSum += S.home.men;
      deadSum += S.stats.dead;
      fledSum += S.stats.fled;
      storeSum += S.home.store;
      heartSum += S.home.heart;
      villSum += S.local.villages.filter(v => v.in).length;
    }

    const fortPct = +(fort / runs * 100).toFixed(1);
    const closeWinPct = +(closeWin / runs * 100).toFixed(1);
    const diffFort = +(fortPct - ref.fort).toFixed(1);
    const diffClose = +(closeWinPct - ref.closeWin).toFixed(1);
    const pass = ref.exactZero
      ? fort === 0 && closeWin === 0
      : Math.abs(diffFort) <= 15 && Math.abs(diffClose) <= 15;

    rows.push({
      แบบ: k,
      อ้างอิงป้อม: ref.fort,
      ถึงป้อม: fortPct,
      'Δป้อม': diffFort,
      อ้างอิงชนะ: ref.closeWin,
      ชนะปิดองก์: closeWinPct,
      'Δชนะ': diffClose,
      คน: R(peopleSum / runs),
      ตาย: R(deadSum / runs),
      หนี: R(fledSum / runs),
      ทหาร: R(menSum / runs),
      หมู่บ้าน: +(villSum / runs).toFixed(1),
      ฤดูถึงป้อม: fort ? +(fortAtSum / fort).toFixed(1) : 0,
      ล่ม: +(over / runs * 100).toFixed(1),
      ผ่านเกณฑ์: pass ? 'PASS' : 'FAIL',
    });
  }

  return { runs, disableGen, rows, allPassed: rows.every(r => r.ผ่านเกณฑ์ === 'PASS') };
}

async function runDiff(botIndex, seed) {
  const bundle = await loadContentNode(REPO_ROOT);
  const botName = FORT_REFERENCE[botIndex]?.name;
  if (!botName) {
    console.error(`Invalid botIndex ${botIndex} (0..${FORT_REFERENCE.length - 1})`);
    process.exit(1);
  }
  const { trace } = playBotRun(botName, seed, { disableGen: true, eventsData: bundle.events, trace: true });
  console.log(`\n=== TRACE src/engine (${botName}, seed=${seed}, --no-gen) ===`);
  console.table(trace);

  const fortSim = require(path.join(REPO_ROOT, 'game-kit/design/fort-sim.js'));
  console.log(`\n=== TRACE fort-sim.js (${botName}, seed=${seed}) ===`);
  fortSim.play(botName, seed, true);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  if (args[0] === '--diff') {
    await runDiff(Number(args[1] || 0), Number(args[2] || 1));
    process.exit(0);
  }

  const onlyNoGen = args.includes('--no-gen');
  const onlyWithGen = args.includes('--with-gen');
  const numArg = args.find(a => /^\d+$/.test(a));
  const runs = numArg ? Number(numArg) : 500;
  const bundle = await loadContentNode(REPO_ROOT);

  let r1 = null;
  let r2 = null;

  if (!onlyWithGen) {
    r1 = await runFortSuite(runs, { disableGen: true, bundle });
    console.log(`\n=== รอบที่ 1: ปิดโบนัส gen (--no-gen) จำนวน ${runs} รอบต่อแบบ เทียบ design/FORT.md (±15 จุด) ===`);
    console.table(r1.rows);
    console.log(`สรุปรอบที่ 1: ${r1.allPassed ? 'ผ่านครบทั้ง 11 แบบ (±15 จุด)' : 'มีแบบที่ไม่ผ่านเกณฑ์ ±15 จุด'}`);
  }

  if (!onlyNoGen) {
    r2 = await runFortSuite(runs, { disableGen: false, bundle });
    const compareRows = r2.rows.map((row, i) => {
      const base = r1 ? r1.rows[i] : null;
      return {
        แบบ: row.แบบ,
        ถึงป้อม: row.ถึงป้อม,
        'Δป้อม(vsรอบ1)': base ? +(row.ถึงป้อม - base.ถึงป้อม).toFixed(1) : '-',
        ชนะปิดองก์: row.ชนะปิดองก์,
        'Δชนะ(vsรอบ1)': base ? +(row.ชนะปิดองก์ - base.ชนะปิดองก์).toFixed(1) : '-',
        คน: row.คน,
        ตาย: row.ตาย,
        หนี: row.หนี,
        ทหาร: row.ทหาร,
      };
    });
    console.log(`\n=== รอบที่ 2: เปิดโบนัส gen เมื่อ tier >= 2 (--with-gen) จำนวน ${runs} รอบต่อแบบ ===`);
    console.table(compareRows);
  }

  if (r1 && !r1.allPassed) {
    process.exit(1);
  }
}
