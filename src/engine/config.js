// ศูนย์รวมค่าสมดุลทั้งหมดของเกม (Object.freeze ทุกชั้น ห้ามกลายพันธุ์ตอนรัน)
// อ้างอิงจาก game-kit/js/rules.js, game-kit/design/FORT.md, game-kit/design/fort-sim.js,
// game-kit/design/OFFICERS.md, game-kit/design/betray-sim.js และ PLAN.md

function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

export const SAVE_KEY = 'lwl-save-v2';
export const CURRENT_VERSION = 2;

export const TURN_PHASES = deepFreeze([
  'play',
  'end-battles',
  'two-envoys',
  'close-battle',
  'report',
]);

export const SEASONS = deepFreeze(['ใบไม้ผลิ', 'ร้อน', 'ใบไม้ร่วง', 'หนาว']);
export const SEASON_KEYS = deepFreeze(['spring', 'summer', 'autumn', 'winter']);
export const SEASON_INDEX = deepFreeze({ spring: 0, summer: 1, autumn: 2, winter: 3 });

export const JOBS = deepFreeze({
  farm: 'ทำนา',
  forest: 'ป่าไม้',
  craft: 'ช่าง',
  haul: 'หาบขน',
  build: 'ก่อสร้าง',
});

export const LOAD = deepFreeze({
  rice: 1,
  wood: 1 / 8,
  iron: 1 / 50,
});

// ค่าเศรษฐกิจและกติกาพื้นฐานจาก game-kit/js/rules.js
export const C = deepFreeze({
  eat: 0.25,
  soldierEat: 0.375,
  mu: 15,
  tend: 20,
  seed: 0.1,
  taxes: [0, 0.1, 0.2, 0.3, 0.45],
  taxNames: ['งดเก็บ', 'เบา 10%', 'กลาง 20%', 'หนัก 30%', 'รีด 45%'],
  taxHeart: [10, 5, 0, -10, -24],
  rice: [0.8, 1, 0.5, 0.6],
  sell: 0.85,
  timber: 0.02,
  iron: 0.1,
  log: 40,
  craft: 0.5,
  haul: 4,
  setIron: 3,
  firewood: 2,
  dry: 0.8,
  orders: 3,
  spoil: 0.5,
  draft: 20,
  quota: 140,
  recruitCap: 0.15,
  refugeeYear1Base: 440,
  refugeeYear1Span: 80,
  refugeeStrongHands: 0.6,
  refugeeNormalHands: 0.45,
  refugeeStrongFoeRate: 0.08,
  refugeeNormalFoeRate: 0.18,
  campLootSilver: 40,
  minFightMen: 6,
});

// สิ่งก่อสร้างทั้งหมด (7 อาคารปี 1 + 4 อาคารขั้นป้อมปี 2)
export const BUILDINGS = deepFreeze({
  fence: {
    th: 'ล้อมรั้วไม้',
    wood: 1200,
    iron: 0,
    work: 25,
    gain: 'โจรตีเข้ายากขึ้นหนึ่งในสี่',
    minYear: 1,
  },
  tower: {
    th: 'หอสังเกตการณ์',
    wood: 250,
    iron: 0,
    work: 10,
    gain: 'เห็นจำนวนโจรและแนวที่มันเข้าก่อนรบ',
    minYear: 1,
  },
  canal: {
    th: 'ลอกคลองส่งน้ำ',
    wood: 150,
    iron: 0,
    work: 40,
    gain: 'กันแล้งได้ 4,200 หมู่',
    minYear: 1,
  },
  granary: {
    th: 'ยุ้งดินใหม่',
    wood: 500,
    iron: 0,
    work: 20,
    cap: 1000,
    gain: 'เก็บข้าวหลวงได้เพิ่ม 1,000 สือ',
    minYear: 1,
  },
  smith: {
    th: 'เตาตีเหล็ก',
    wood: 200,
    iron: 60,
    work: 12,
    gain: 'ช่างทำอาวุธให้อาสาได้',
    minYear: 1,
  },
  clear: {
    th: 'บุกเบิกนาใหม่',
    wood: 0,
    iron: 0,
    work: 40,
    land: 600,
    gain: 'ที่นาเพิ่ม 600 หมู่',
    again: true,
    minYear: 1,
  },
  huts: {
    th: 'ปลูกบ้านให้คนอพยพ',
    wood: 0,
    iron: 0,
    work: 0,
    gain: 'ไม่มีใครหนาวตายในเพิง',
    again: true,
    minYear: 1,
  },
  granary2: {
    th: 'ฉางใหญ่',
    wood: 1200,
    iron: 0,
    work: 90,
    cap: 3000,
    gain: 'ยุ้งหลวงจุเพิ่ม 3,000 สือ',
    minYear: 2,
  },
  earthwall: {
    th: 'กำแพงดิน',
    wood: 700,
    iron: 0,
    work: 200,
    gain: 'รบในป้อมใช้สนามกำแพงดิน',
    minYear: 2,
  },
  barracks: {
    th: 'โรงทหาร',
    wood: 800,
    iron: 0,
    work: 100,
    gain: 'ทหารใช้หอกกับธนูล่าสัตว์แทนไม้ไผ่กับสลิง',
    minYear: 2,
  },
  canal2: {
    th: 'คลองสายใหญ่',
    wood: 500,
    iron: 0,
    work: 160,
    gain: 'กันแล้งเพิ่ม 5,000 หมู่',
    minYear: 2,
  },
});

// ค่ากติกาขั้นป้อม (ปี 1352-53) จาก game-kit/design/FORT.md + fort-sim.js + PLAN.md
export const FORT = deepFreeze({
  orders: 4,
  wage: 0.25,
  wageFree: 60,
  hire: 3,
  hireMax: 40,
  hireMin: 5,
  quota: 0.23,
  draft: 0.03,
  rebelAsk: 0.20,
  guard: 15,
  guardHomeBuffer: 20,
  forceGuard: 20,
  revolt: 0.12,
  bySwordMax: 9,
  join: 3,
  aid: 40,
  aidFame: 3,
  vill: [
    { id: 'bai', th: 'ไป๋หลิ่ว', pop: 420, land: 2300, rice: 520, own: 25, silver: 0, proud: false },
    { id: 'huang', th: 'หวงถู่', pop: 380, land: 2100, rice: 430, own: 20, silver: 0, proud: false },
    { id: 'mkt', th: 'ตลาดสี่แยก', pop: 300, land: 700, rice: 420, own: 30, silver: 45, proud: false },
    { id: 'ferry', th: 'ท่าข้าม', pop: 340, land: 1500, rice: 380, own: 45, silver: 20, proud: false },
    { id: 'meng', th: 'ป้อมตระกูลเมิ่ง', pop: 640, land: 3600, rice: 900, own: 90, silver: 0, proud: true },
  ],
  wave: [0, 520, 640],
  waveSpread: 0.15,
  waveFoe: 0.18,
  raid: [0, 65, 205], // ปรับจาก [0, 115, 265] ตามมติผู้ใช้ เพื่อชดเชย refusedFoes ปี 2-3 ที่ fort-sim.js L53 ไม่เคยนับ
  raidRich: 0.018,
  forage: 0.55,
  forageRebelBelow: 30,
  forageYuanBelow: 25,
  openVillageTargetChance: 0.6,
  mood: 5,
  moodHeavy: 0.4,
  taxFlee: [0, 0, 0, 0.05, 0.11],
  bothCap: 55,
  moodTop: 60,
  lowHeartFleeThreshold: 12,
  lowHeartFleeRate: 0.08,
  recruitHeart: 110,
  draftHeart: 120,
  close: {
    rice: 0.30,
    men: 0.35,
    foe: 300,
    rich: 0.028,
    help: 40,
    helpAt: 65,
    paidThreshold: 0.95,
    bothPaidScale: 0.6,
    unpaidScale: 0.6,
  },
  dry: [0.65, 0.4, 0.5],
  canalLand: 4200,
  canal2: 5000,
  fort: {
    people: 2200,
    men: 150,
    months: 6,
  },
  collapsePeople: 250,
  easyEnemyScale: 0.8,
  act1Seasons: 12,
});

// ค่ากติกานายทัพและบัญชีใจจาก game-kit/design/OFFICERS.md + betray-sim.js + PLAN.md
export const LOY = deepFreeze({
  got: 2,
  gotOther: 0.5,
  envy: -1,
  envyP: 0.3,
  ignored: -2,
  waitReward: 2,
  moved: -1,
  hungry: -1,
  friendDead: -3, // ยึด -3 ตาม OFFICERS.md (ข้อตกลงที่ 9 ใน PLAN.md)
  falseArrest: -1,
  resist: 0.4,
  humiliated: -2,
  saved: 2,
  fade: 8,
  risk: -3,
  calm: -1,
  power: 0.25,
  omen: [1, 2],
  lure: 0.35,
  quit: -5,
  quitP: 0.25,
  cap: 8,
  rewardBaseCost: 40,
  firstOfficerMinYear: 1352,
  firstOfficerMinMen: 100,
  wantRevealSeasons: 4,
});

export const WANT = deepFreeze(['เงิน', 'ยศ', 'เกียรติ', 'ความปลอดภัย']);
export const SPECIALTIES = deepFreeze(['combat', 'admin', 'supply', 'scout']);
export const OFFICER_ROLES = deepFreeze(['vanguard', 'veteran', 'crossbow', 'amazon', 'noyan', 'strategist']);

// ค่าพลังพื้นฐานกรณีไม่มี Faces โหลดอยู่ (ตรงกับ ROLES[].st ใน game-kit/js/faces.js)
export const ROLE_BASE_STATS = deepFreeze({
  vanguard: { บุก: 55, ตั้ง: 20, ยิง: 25 },
  veteran: { บุก: 20, ตั้ง: 55, ยิง: 25 },
  crossbow: { บุก: 20, ตั้ง: 25, ยิง: 55 },
  amazon: { บุก: 45, ตั้ง: 20, ยิง: 35 },
  noyan: { บุก: 60, ตั้ง: 10, ยิง: 30 },
  strategist: null,
});

export const EVENT_MODIFIERS = deepFreeze({
  redTurbanRiceMult: 1.3,
  redTurbanUntilT: 2,
  saltShortageBuyMult: 1.1,
  yuanWeakUntilT: 32,
});

export const WORDS = deepFreeze({
  heart: ['พร้อมลุกฮือ', 'เกลียดหน้า', 'บ่นลับหลัง', 'พออยู่ได้', 'ไว้ใจ', 'ยอมตายแทน'],
  court: ['ขึ้นบัญชีดำ', 'ระแวง', 'จับตา', 'ไม่รู้จักชื่อ', 'ใช้การได้', 'คนโปรด'],
  rebel: ['ถือเป็นศัตรู', 'ระแวง', 'จับตา', 'ยังไม่รู้จัก', 'พอคุยกันได้', 'นับเป็นพวก'],
  fame: ['ไม่มีใครรู้จัก', 'รู้จักในหมู่บ้าน', 'ลือถึงตำบลข้าง', 'โจรได้ยินชื่อแล้วคิดหนัก', 'ดังทั้งอำเภอ', 'ดังทั้งเมือง'],
});

export const FACTION_NAMES = deepFreeze({
  yuan: 'หยวน',
  rebel: 'ผ้าแดง',
  song: 'ซ่ง',
  zhu: 'จูหยวนจาง',
  zhou: 'จางซื่อเฉิง',
  tianwan: 'เทียนหวาน',
  han: 'ฮั่น',
  fang: 'ฟางกั๋วเจิน',
  xia: 'เซี่ย',
  li: 'หลี่ซือฉี',
  chen: 'เฉินโหย่วติ้ง',
  bandit: 'โจร',
});

export const DIFFICULTIES = deepFreeze(['normal', 'easy']);

export const CONFIG = deepFreeze({
  SAVE_KEY,
  CURRENT_VERSION,
  TURN_PHASES,
  SEASONS,
  SEASON_KEYS,
  SEASON_INDEX,
  JOBS,
  LOAD,
  C,
  BUILDINGS,
  FORT,
  LOY,
  WANT,
  SPECIALTIES,
  OFFICER_ROLES,
  ROLE_BASE_STATS,
  EVENT_MODIFIERS,
  WORDS,
  FACTION_NAMES,
  DIFFICULTIES,
});

export default CONFIG;
