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
export const CURRENT_VERSION = 5;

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

// ค่าเศรษฐกิจและกติกาพื้นฐาน (เก็บเกี่ยว 3 ฤดู ใบไม้ผลิ/ร้อน/ใบไม้ร่วง หนาว=0 ปรับสมดุลให้ตึงมือจริง)
export const C = deepFreeze({
  eat: 0.272,
  soldierEat: 0.375,
  mu: 15,
  tend: 20,
  seed: 0.1,
  // สัดส่วนผลผลิตข้าวต่อหมู่ (ใบไม้ผลิ 23% / ร้อน 27% / ใบไม้ร่วง 50% รวม 3 ฤดู = 0.97× ของฐานปี) เข้าต้นเดือนสุดท้ายของฤดู
  yieldScale: 0.97,
  seasonHarvestShare: [0.23, 0.27, 0.50, 0],
  startHouse: 320,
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
  countyOrders: 5,
  wage: 0.45,
  wageFree: 70,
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
  raid: [0, 80, 220],
  raidRich: 0.018,
  forage: 0.80,
  forageRebelBelow: 30,
  forageYuanBelow: 25,
  openVillageTargetChance: 0.6,
  mood: 5,
  moodHeavy: 0.4,
  taxFlee: [0, 0, 0, 0.05, 0.11],
  bothCap: 55,
  moodTop: 65,
  lowHeartFleeThreshold: 15,
  lowHeartFleeRate: 0.08,
  recruitHeart: 110,
  draftHeart: 120,
  close: {
    rice: 0.30,
    men: 0.35,
    foe: 155,
    rich: 0.095,
    help: 34,
    helpAt: 58,
    paidThreshold: 0.99,
    bothPaidScale: 0.85,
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

// พื้นเพตัวละครผู้เล่น (none ใช้สำหรับจำลองสมดุลมาตรฐานโดยไม่มีโบนัสตั้งต้น)
export const PLAYER_ORIGINS = deepFreeze({
  none: {
    id: 'none',
    th: 'นายด่านชายแดน',
    desc: 'ผู้ดูแลด่านขนาดเล็กในลุ่มน้ำหวย',
    perk: 'สมดุลทุกด้าน',
    baseStats: { war: 2, admin: 2, trade: 2, diplo: 2 },
    initBonus: {},
  },
  guard: {
    id: 'guard',
    th: 'อดีตนายกองด่าน',
    desc: 'เคยคุมทหารชายแดน รู้วิธีฝึกแถวและรับศึกโจร',
    perk: 'เริ่มมีอาวุธ +12 ชุด · ฝึกทหารเร็วขึ้น +20%',
    baseStats: { war: 4, admin: 2, trade: 2, diplo: 2 },
    initBonus: { arms: 12 },
  },
  scholar: {
    id: 'scholar',
    th: 'บัณฑิตตกอับ',
    desc: 'สอบตกหน้าประตูเมืองหลวง แต่คล่องบัญชีและการวางผัง',
    perk: 'งานก่อสร้างเร็วขึ้น +15% · เริ่มมีชื่อเสียง +8',
    baseStats: { war: 2, admin: 4, trade: 2, diplo: 2 },
    initBonus: { fame: 8 },
  },
  merchant: {
    id: 'merchant',
    th: 'บุตรพ่อค้าคาราวาน',
    desc: 'เคยวิ่งเส้นข้าวกับเกลือ รู้จังหวะตลาดและเส้นทางขนส่ง',
    perk: 'เริ่มมีเงิน +60 ตำลึง · ซื้อถูกและขายแพงขึ้น 10%',
    baseStats: { war: 2, admin: 2, trade: 4, diplo: 2 },
    initBonus: { silver: 60 },
  },
  headman: {
    id: 'headman',
    th: 'ลูกผู้ใหญ่บ้าน',
    desc: 'เติบโตมากับผืนนา ชาวบ้านและตำบลใกล้เคียงคุ้นหน้า',
    perk: 'ใจชาวบ้านเริ่ม +10 · หมู่บ้านรอบข้างไว้ใจเร็วขึ้น 20%',
    baseStats: { war: 2, admin: 2, trade: 2, diplo: 4 },
    initBonus: { heart: 10 },
  },
});

// เชื้อสายตัวละคร (แยกจากเพศอย่างอิสระ; ช่อง traits เตรียมไว้สำหรับโบนัส/ข้อจำกัดตามชาติพันธุ์ในอัปเดตถัดไป)
export const ETHNICITIES = deepFreeze({
  hans: {
    id: 'hans',
    th: 'ฮั่นใต้',
    desc: 'ชาวลุ่มน้ำหวยและเจียงหนาน เชี่ยวชาญการทำนาและคุ้นเคยกับชาวบ้านท้องถิ่น',
    traits: {},
  },
  hann: {
    id: 'hann',
    th: 'ฮั่นเหนือ',
    desc: 'ชาวจงหยวนที่เคยผ่านสงครามชายแดนและระเบียบการปกครองสายเหนือ',
    traits: {},
  },
  semu: {
    id: 'semu',
    th: 'เซ่อมู่',
    desc: 'ตระกูลขุนนางและพ่อค้าจากตะวันตก เชี่ยวชาญการค้าและการคลัง',
    traits: {},
  },
  mong: {
    id: 'mong',
    th: 'มองโกล',
    desc: 'เชื้อสายชนชั้นปกครองแห่งราชวงศ์หยวน คุ้นเคยกับทัพม้าและระบบราชสำนัก',
    traits: {},
  },
});

// จุดยืนทางการเมืองของขุมกำลังผู้เล่น (Single Source of Truth)
export const PLAYER_STANCES = deepFreeze({
  independent: {
    id: 'independent',
    th: 'ขุมกำลังอิสระ',
    desc: 'ไม่ขึ้นต่อราชสำนักหรือก๊กใด ใช้กำลังตนเองเป็นหลัก',
  },
  court_aligned: {
    id: 'court_aligned',
    th: 'อิงราชสำนักหยวน',
    desc: 'อาศัยบารมีและตำแหน่งทางการของราชสำนักหยวน',
  },
  defiant: {
    id: 'defiant',
    th: 'แข็งข้อต่อราชสำนัก',
    desc: 'ไม่ยอมก้มหัวให้ราชสำนักหยวน ยืนหยัดใต้ธงตนเอง',
  },
});

// เส้นทางยศ 8 ขั้น (ขั้น 1-4 ทางเดียวกัน, ขั้น 5-8 แยกสายภักดีและสายตั้งตน)
export const RANK_LADDER = deepFreeze({
  common: [
    { id: 'r1', rank: 1, th: 'นายด่าน', playable: true, bonus: 'เริ่มปกครองหมู่บ้าน' },
    { id: 'r2', rank: 2, th: 'นายตำบล', playable: true, bonus: 'หน้าหนาวเพิ่ม +1 คำสั่ง · แจกข้าวหมู่บ้านลดต้นทุน' },
    { id: 'r3', rank: 3, th: 'นายอำเภอ', playable: true, bonus: 'คำสั่ง 5/ฤดู · ขยายผังเขตปกครองขั้นเมือง' },
    { id: 'r4', rank: 4, th: 'เจ้าเมือง', playable: false, bonus: 'ปลดล็อกในอัปเดตขั้นเมือง (ค.ศ. 1354+)' },
  ],
  loyal: [
    { id: 'l5', rank: 5, th: 'ข้าหลวง', playable: false },
    { id: 'l6', rank: 6, th: 'ผู้ว่ามณฑล', playable: false },
    { id: 'l7', rank: 7, th: 'อ๋องพระราชทาน', playable: false },
    { id: 'l8', rank: 8, th: 'อัครเสนาบดี', playable: false },
  ],
  rebel: [
    { id: 'b5', rank: 5, th: 'จอมทัพ', playable: false },
    { id: 'b6', rank: 6, th: 'เจ้าก๊ก', playable: false },
    { id: 'b7', rank: 7, th: 'อ๋องตั้งตนเอง', playable: false },
    { id: 'b8', rank: 8, th: 'ฮ่องเต้', playable: false },
  ],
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

// 4 สายยูนิตประจำเดโม่ (ล็อกเพดานขั้น t3 ตาม INV-WAR-2: ห้ามข้ามไปใช้ sword t4)
export const UNIT_BRANCH_IDS = deepFreeze(['spear', 'sword', 'ranged', 'cav']);

export const UNIT_BRANCHES = deepFreeze({
  spear: {
    id: 'spear',
    th: 'พลหอก',
    short: 'หอก',
    row: 0,
    role: 'กันม้า · ตั้งรับเหนียว',
    counter: 'ชนะกองม้า · แพ้พลดาบ',
    tiers: ['fork', 'bamboo', 'spear'],
    tierNames: {
      fork: 'ชาวบ้านถือสามง่าม',
      bamboo: 'อาสาหอกไผ่',
      spear: 'พลหอกอำเภอ',
    },
    extraSilverY1: 0,
    extraSilver: 0,
    ironPerManWithSmith: 0,
    maxShare: 1,
  },
  sword: {
    id: 'sword',
    th: 'พลดาบ',
    short: 'ดาบ',
    row: 0,
    role: 'บุกทะลวง · ชนะหอก',
    counter: 'ชนะพลหอก · แพ้ธนูไฟ',
    tiers: ['cleaver', 'militia', 'rattan'],
    tierNames: {
      cleaver: 'คนครัวถือปังตอ',
      militia: 'อาสาดาบ',
      rattan: 'พลดาบโล่หวาย',
    },
    extraSilverY1: 0,
    extraSilver: 0,
    ironPerManWithSmith: 1,
    maxShare: 1,
  },
  ranged: {
    id: 'ranged',
    th: 'พลยิง',
    short: 'ยิง',
    row: 1,
    role: 'ยิงหนุนแถวหลัง · ยิงไฟ',
    counter: 'ยิงฟรีแถวหลัง · แพ้กองม้า',
    tiers: ['sling', 'hunter', 'archer'],
    tierNames: {
      sling: 'คนปาหิน',
      hunter: 'พรานธนู',
      archer: 'พลธนู',
    },
    extraSilverY1: 0,
    extraSilver: 0,
    ironPerManWithSmith: 0,
    maxShare: 1,
  },
  cav: {
    id: 'cav',
    th: 'กองม้า',
    short: 'ม้า',
    row: 0,
    role: 'เร็ว · โอบหลัง · สอดแนม',
    counter: 'ชนะพลยิง · แพ้พลหอก',
    tiers: ['donkey', 'scout', 'light'],
    tierNames: {
      donkey: 'คนขี่ลา',
      scout: 'ม้าลาดตระเวน',
      light: 'ม้าเบา',
    },
    extraSilverY1: 2,
    extraSilver: 6,
    ironPerManWithSmith: 0,
    maxShare: 0.25,
  },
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
  PLAYER_ORIGINS,
  ETHNICITIES,
  PLAYER_STANCES,
  RANK_LADDER,
  LOY,
  WANT,
  SPECIALTIES,
  OFFICER_ROLES,
  ROLE_BASE_STATS,
  EVENT_MODIFIERS,
  WORDS,
  FACTION_NAMES,
  UNIT_BRANCH_IDS,
  UNIT_BRANCHES,
  DIFFICULTIES,
});

export default CONFIG;
