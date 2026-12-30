// กติกาเศรษฐกิจขั้นหมู่บ้าน ไม่ยุ่งกับภาพ ใช้ได้ทั้งในเบราว์เซอร์ (window.Rules) และ Node
// หลักสำคัญ: การคาดการณ์ที่โชว์ผู้เล่นกับการคิดผลจริงตอนจบฤดู ใช้ฟังก์ชัน months() ตัวเดียวกัน จึงไม่มีทางโกหกกัน
(root => {
const SEASONS = ['ใบไม้ผลิ', 'ร้อน', 'ใบไม้ร่วง', 'หนาว'];
// ตัวเลขออกแบบทั้งหมดอยู่ที่นี่ที่เดียว อยากให้เกมยากหรือง่ายแก้ตรงนี้
const C = {
  eat: .25, soldierEat: .375,            // สือ ต่อคน ต่อเดือน
  mu: 15, tend: 20, seed: .1,            // หมู่ที่หนึ่งคนไถหรือเกี่ยวไหว, หมู่ที่หนึ่งคนดูแลหน้าร้อนไหว, เมล็ดพันธุ์ที่ต้องเก็บ
  taxes: [0, .1, .2, .3, .45], taxNames: ['งดเก็บ', 'เบา 10%', 'กลาง 20%', 'หนัก 30%', 'รีด 45%'], taxHeart: [10, 5, 0, -10, -24],
  rice: [.8, 1, .5, .6], sell: .85, timber: .02, iron: .1,   // ตำลึงต่อสือ (ตามฤดู), ส่วนที่ได้ตอนขาย, ต่อท่อน, ต่อชั่ง
  log: 40, craft: .5, haul: 4, setIron: 3,                    // ผลงานหนึ่งคนต่อฤดู: ท่อน, ตำลึง, สือที่ขนได้, เหล็กต่ออาวุธหนึ่งชุด
  firewood: 2, dry: .8, orders: 3, spoil: .5,                 // ฟืนต่อคนต่อหน้าหนาว, ตัวคูณผลผลิตปีแล้ง, คำสั่งต่อฤดู, ส่วนที่เสียเมื่อล้นยุ้ง
  draft: 20, quota: 140
};
const JOBS = { farm: 'ทำนา', forest: 'ป่าไม้', craft: 'ช่าง', haul: 'หาบขน', build: 'ก่อสร้าง' };
// สิ่งก่อสร้าง: ไม้ เหล็ก แรงงาน(คน-ฤดู)
const BUILD = {
  fence: { th: 'ล้อมรั้วไม้', wood: 1200, work: 25, gain: 'โจรตีเข้ายากขึ้นหนึ่งในสี่' },
  tower: { th: 'หอสังเกตการณ์', wood: 250, work: 10, gain: 'เห็นจำนวนโจรและแนวที่มันเข้าก่อนรบ' },
  canal: { th: 'ลอกคลองส่งน้ำ', wood: 150, work: 40, gain: 'ฝนแล้งแล้วข้าวไม่เสีย' },
  granary: { th: 'ยุ้งดินใหม่', wood: 500, work: 20, gain: 'เก็บข้าวหลวงได้เพิ่ม 1,000 สือ' },
  smith: { th: 'เตาตีเหล็ก', wood: 200, iron: 60, work: 12, gain: 'ช่างทำอาวุธให้อาสาได้' },
  clear: { th: 'บุกเบิกนาใหม่', wood: 0, work: 40, gain: 'ที่นาเพิ่ม 600 หมู่', again: 1 },
  huts: { th: 'ปลูกบ้านให้คนอพยพ', wood: 0, work: 0, gain: 'ไม่มีใครหนาวตายในเพิง', again: 1 }
};
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const sum = o => Object.values(o).reduce((a, b) => a + b, 0), cut = (x, a, b) => Math.max(a, Math.min(b, x)), R = Math.round;

function start(seed = 1) {
  const r = rng(seed * 7919 + 13);
  return {
    v: 1, seed, year: 1351, q: 0, civ: 590, hands: 265, men: 30, vet: 0, arms: 0, away: 0,
    house: 800, store: 340, cap: 500, silver: 140, wood: 500, iron: 120, land: 3300, sown: 0, care: 1,
    jobs: { farm: 220, forest: 0, craft: 0, haul: 0, build: 0 }, tax: 2, send: C.quota, draft: C.draft,
    orders: C.orders, hauled: 0, built: {}, queue: [], heart: 55, court: 50, fame: 20,
    dry: r() < .65, camp: 48 + R(r() * 10), campSeen: 0, campGone: 0, hungry: 0,
    crowd: 0, crisis: null, refused: 0, foes: 0, tents: 0, given: 0, trained: 0, asked: 0, rank: 1,
    sentQuota: 0, sentDraft: 0, raid: null, log: [], done: 0, dead: 0, fled: 0
  };
}
const need = S => S.q === 3 ? 0 : Math.ceil(S.q === 0 ? S.land / C.mu : S.q === 1 ? S.sown / C.tend : S.sown / C.mu);
const idle = S => S.hands - sum(S.jobs);
const people = S => S.civ + S.men;
const hutCost = S => ({ wood: S.tents * 3, work: Math.ceil(S.tents / 10) });
const info = (S, k) => ({ ...BUILD[k], ...(k === 'huts' ? hutCost(S) : {}) });
// ผลผลิตที่คาดไว้ ถ้าคนทำนาเท่าที่ตั้งไว้ตอนนี้ และฤดูต่อไปใช้คนเท่าที่มี
function crop(S, rain = 1) {
  const f = S.jobs.farm, sown = S.q === 0 ? Math.min(S.land, f * C.mu) : S.sown;
  const care = S.q === 0 ? 1 : S.q === 1 ? care1(f, sown) : S.care, reap = S.q === 2 ? Math.min(1, f * C.mu / Math.max(1, sown)) : 1;
  return R(sown * care * reap * rain * (1 - C.seed));
}
const care1 = (f, sown) => .6 + .4 * Math.min(1, f * C.tend / Math.max(1, sown));
// เดินข้าวทีละเดือน from ถึง to (เดือน 1-12, เกิน 12 คือปีหน้า) เกี่ยวข้าวเข้าต้นเดือน 8
function months(S, from, to, harvest, o = {}) {
  let house = S.house, store = S.store; const civ = S.civ + (o.civ || 0), out = [];
  const x = { short: 0, tax: 0, share: 0, spoil: 0 };
  for (let m = from; m <= to; m++) {
    if ((m - 1) % 12 + 1 === 8) { const t = R(harvest * C.taxes[S.tax]); x.tax = t; x.share = harvest - t; house += harvest - t; store += t; if (store > S.cap) { x.spoil = R((store - S.cap) * C.spoil); store -= x.spoil; } if (o.quota) store = Math.max(0, store - o.quota); }
    const want = civ * C.eat, got = Math.min(house, want), ration = S.men * C.soldierEat, fed = Math.min(store, ration);
    house -= got; store -= fed; x.short += want - got;
    out.push({ m, house, store, short: 1 - got / want, thin: ration ? 1 - fed / ration : 0 });
  }
  return { out, house, store, ...x };
}
const firstMonth = S => S.q * 3 + 1;
// ปฏิทินข้าว 12 เดือนข้างหน้า
function calendar(S, o = {}) { const a = firstMonth(S); return months(S, a, a + 11, S.q === 3 ? R(S.land * (1 - C.seed)) : crop(S), { quota: S.q < 3 && !S.sentQuota ? S.send : 0, ...o }); }
const runOut = c => { const i = c.out.findIndex(x => x.short > .02); return i < 0 ? 0 : (c.out[i].m - 1) % 12 + 1; };
// ตัวเลข +/- บนแถบบน: ถ้าจบฤดูตอนนี้จะเหลือเท่าไร
function forecast(S) {
  const a = firstMonth(S), z = months(S, a, a + 2, crop(S), { quota: S.q === 2 ? S.send : 0 }), w = output(S);
  return { store: R(z.store - S.store), house: R(z.house - S.house), silver: R(w.silver), wood: R(w.wood - (S.q === 3 ? Math.min(S.wood + w.wood, people(S) * C.firewood) : 0)), iron: 0 - R(w.iron), short: z.short, z };
}
function output(S) {
  const j = S.jobs, left = Math.max(0, S.men - S.arms), sets = S.built.smith ? Math.min(j.craft, left, Math.floor(S.iron / C.setIron)) : 0;
  return { wood: j.forest * C.log, sets, iron: sets * C.setIron, silver: (j.craft - sets) * C.craft };
}
// ---------- สั่งการ ทุกฟังก์ชันคืนข้อความเมื่อทำไม่ได้ คืน '' เมื่อสำเร็จ ----------
const pay = S => { if (S.orders < 1) return 'คำสั่งฤดูนี้หมดแล้ว'; S.orders--; return ''; };
function setJob(S, k, n) { const min = k === 'haul' ? Math.ceil(S.hauled / C.haul) : 0; S.jobs[k] = cut(R(n), min, S.jobs[k] + idle(S)); }
function canBuild(S, k) {
  const b = info(S, k); if (S.built[k] && !b.again) return 'สร้างแล้ว'; if (S.queue.some(x => x.k === k)) return 'กำลังทำ';
  if (k === 'huts' && !S.tents) return 'ไม่มีคนอยู่เพิง'; if (S.wood < b.wood) return `ไม้ขาด ${R(b.wood - S.wood).toLocaleString('en')} ท่อน`; if (S.iron < (b.iron || 0)) return 'เหล็กไม่พอ';
  return S.orders < 1 ? 'คำสั่งหมด' : '';
}
function build(S, k) { const e = canBuild(S, k); if (e) return e; const b = info(S, k); pay(S); S.wood -= b.wood; S.iron -= b.iron || 0; S.queue.push({ k, need: b.work, did: 0, wood: b.wood, iron: b.iron || 0, at: S.q }); return ''; }
function cancel(S, k) { const i = S.queue.findIndex(x => x.k === k && x.at === S.q && !x.did); if (i < 0) return 'ลงมือไปแล้ว'; const x = S.queue.splice(i, 1)[0]; S.wood += x.wood; S.iron += x.iron; S.orders++; return ''; }
function relief(S, n) { n = R(n); if (n < 1 || n > S.store) return 'ข้าวในยุ้งไม่พอ'; const e = pay(S); if (e) return e; S.store -= n; S.house += n; S.given += n; S.heart = cut(S.heart + n / (S.civ * C.eat) * 5, 0, 100); return ''; }
const LOAD = { rice: 1, wood: 1 / 8, iron: 1 / 50 };
const price = (S, k, sell) => ({ rice: C.rice[S.q], wood: C.timber, iron: C.iron })[k] * (sell ? C.sell : 1);
function tradeMax(S, k, sell) { const room = (S.jobs.haul * C.haul - S.hauled) / LOAD[k]; return Math.max(0, Math.floor(Math.min(room, sell ? ({ rice: S.store, wood: S.wood, iron: S.iron })[k] : S.silver / price(S, k)))); }
function trade(S, k, n, sell) { n = R(n); if (n < 1) return 'ใส่จำนวนก่อน'; if (n > tradeMax(S, k, sell)) return 'คนหาบหรือเงินไม่พอ'; const e = pay(S); if (e) return e; const f = { rice: 'store', wood: 'wood', iron: 'iron' }[k], d = sell ? -1 : 1; S[f] += d * n; S.silver -= d * n * price(S, k, sell); S.hauled += n * LOAD[k]; return ''; }
const recruitMax = S => Math.max(0, Math.min(S.hands, Math.floor(people(S) * .15) - S.men));
function recruit(S, n) { n = R(n); if (n < 1 || n > recruitMax(S)) return 'เกณฑ์ได้ไม่เกิน 15% ของคนทั้งหมด'; const e = pay(S); if (e) return e; S.men += n; S.civ -= n; S.hands -= n; S.vet = S.vet * (S.men - n) / S.men; S.heart = cut(S.heart - n / 5, 0, 100); trim(S); return ''; }
function train(S) { if (S.vet > 1.5) return 'ฝึกเต็มที่แล้ว'; const e = pay(S); if (e) return e; S.vet = Math.min(2, S.vet + 1); S.trained++; return ''; }
function scout(S) { if (S.campSeen) return 'รู้แล้ว'; const e = pay(S); if (e) return e; S.campSeen = 1; return ''; }
function admit(S, n, strong) {
  if (!S.crisis) return 'ไม่มีเรื่องนี้'; n = cut(R(n), 0, S.crowd); const no = S.crowd - n;
  S.civ += n; S.hands += R(n * (strong ? .6 : .45)); S.tents = n; S.refused = no; S.foes = R(no * (strong ? .08 : .18)); S.strong = strong ? 1 : 0;
  S.heart = cut(S.heart + n / S.crowd * 14 - 5 - (strong && n ? 8 : 0), 0, 100); S.fame = cut(S.fame + n / S.crowd * 12, 0, 100); S.crisis = null; note(S, n ? 'admit' : 'refuse', { n, no, foes: S.foes }); return '';
}
const askList = S => [['ส่งข้าวส่วยครบ', S.sentQuota >= C.quota], ['ส่งคนขุดแม่น้ำครบ', S.sentDraft >= C.draft], ['ปราบโจรได้', !!(S.campGone || S.won)], ['มีรั้วและหอ', !!(S.built.fence && S.built.tower)]];
function ask(S) { if (S.rank > 1 || S.asked) return 'ถวายไปแล้ว'; if (S.q !== 3) return 'ราชสำนักรับพิจารณาหน้าหนาวเท่านั้น'; const e = pay(S); if (e) return e; S.asked = 1; return ''; }
// ---------- ศึก ----------
const front = (S, n) => S.arms >= S.men * .6 ? 'bamboo' : 'fork';
// lanes = [คนแนวซ้าย กลาง ขวา]
function army(S, lanes) { const v = R(S.vet); return lanes.flatMap((n, l) => { const b = Math.floor(n / 3); return [[front(S), n - b, l, 0, v], ['sling', b, l, 1, v]].filter(x => x[1] > 0); }); }
function foe(S, where) {
  const r = rng(S.seed * 31 + 5), bandits = S.campGone ? 0 : S.camp, main = R(bandits * .75), w = [r() + .7, r() + .7, r() + .7], s = w[0] + w[1] + w[2], out = [];
  const bow = Math.floor(r() * 3);
  if (bandits) { w.forEach((x, l) => out.push(['bandit', Math.max(1, R(main * x / s)), l, 0, 0])); out.push(['banditbow', bandits - main, bow, 1, 0]); }
  // คนอดอยากยืนแถวหลังแนวที่ไม่มีธนู ถ้าไม่มีโจรนำก็เดินมาเองทั้งสามแนว
  if (where !== 'camp' && S.foes > 5) { const ls = [0, 1, 2].filter(l => !bandits || l !== bow); ls.forEach(l => out.push(['starve', Math.max(1, R(S.foes / ls.length)), l, bandits ? 1 : 0, 0])); }
  return out;
}
const foeCount = S => (S.campGone ? 0 : S.camp) + (S.foes > 5 ? S.foes : 0);
// โจรลงมาหลังเกี่ยวข้าว: เรียก endSeason() ของใบไม้ร่วงก่อน แล้วถาม raidDue() ถ้าจริงให้เล่นศึกแล้วเรียก settle()
const raidDue = S => S.q === 3 && S.done === 3 && !S.raided && foeCount(S) >= 12;
function settle(S, where, res) { // res = War.Engine.result()
  const dead = res.us.reduce((a, x) => a + x.dead, 0), kill = res.foe.reduce((a, x) => a + x.dead, 0); S.men = Math.max(0, S.men - dead); S.arms = Math.min(S.arms, S.men); S.dead += dead;
  const o = { where, win: res.win, dead, kill, captured: res.captured || 0, loot: 0 };
  if (res.win) { S.fame = cut(S.fame + 15, 0, 100); S.heart = cut(S.heart + 8, 0, 100); S.won = 1; S.hands += o.captured; S.civ += o.captured; if (where === 'camp') { S.campGone = 1; S.silver += 40; o.silver = 40; } else S.foes = 0; }
  else if (where === 'raid') { const h = R(S.house * .14), t = R(S.store * .4); S.house -= h; S.store -= t; o.loot = h + t; o.killed = R(S.civ * .02); S.civ -= o.killed; S.hands -= R(o.killed * .45); S.dead += o.killed; S.heart = cut(S.heart - 14, 0, 100); }
  if (where === 'camp' && !res.win) S.camp = Math.max(12, S.camp - kill);
  if (where === 'raid') { S.raided = 1; S.lastRaid = o; } trim(S); note(S, where + (res.win ? '-won' : '-lost'), o); if (where === 'raid') S.log[S.log.length - 1].q = 2; return o;
}
// ---------- จบฤดู ----------
const note = (S, k, v = {}) => S.log.push({ y: S.year, q: S.q, k, v });
function trim(S) { S.hands = Math.max(0, R(S.hands)); let over = sum(S.jobs) - S.hands; for (const k of ['craft', 'forest', 'build', 'haul', 'farm']) { const d = cut(over, 0, S.jobs[k]); S.jobs[k] -= d; over -= d; } }
function endSeason(S) {
  const a = firstMonth(S), rep = { y: S.year, q: S.q, rows: [], built: [], before: { store: R(S.store), house: R(S.house), civ: people(S) } }, w = output(S), jobs = S.jobs;
  if (S.crisis) admit(S, 0, false);
  // 1 งาน
  S.wood += w.wood; S.silver += w.silver; S.iron -= w.iron; S.arms += w.sets; rep.wood = w.wood; rep.silver = R(w.silver); rep.sets = w.sets;
  let b = jobs.build; for (const x of S.queue) { const d = Math.min(b, x.need - x.did); x.did += d; b -= d; }
  S.queue = S.queue.filter(x => { if (x.did < x.need) return true; rep.built.push(x.k); if (x.k === 'clear') S.land += 600; else if (x.k === 'huts') S.tents = 0; else S.built[x.k] = 1; if (x.k === 'granary') S.cap += 1000; note(S, 'built', { what: BUILD[x.k].th }); return false; });
  // 2 นา
  let rain = 1; if (S.q === 0) S.sown = Math.min(S.land, jobs.farm * C.mu); if (S.q === 1) { S.care = care1(jobs.farm, S.sown); if (S.dry) { if (S.built.canal) rep.saved = R(S.sown * (1 - C.dry)); else { S.care *= C.dry; rep.drought = R(S.sown * (1 - C.dry)); } note(S, S.built.canal ? 'dry-safe' : 'dry', { lost: rep.drought || rep.saved }); } }
  const h = S.q === 2 ? crop(S) : 0;
  // 3 ปากท้อง
  const z = months(S, a, a + 2, h); S.house = z.house; S.store = z.store; rep.harvest = h; rep.tax = z.tax; rep.spoil = z.spoil; rep.short = R(z.short);
  if (h) note(S, 'harvest', { n: h, tax: z.tax });
  if (S.q === 2) { S.heart = cut(S.heart + C.taxHeart[S.tax], 0, 100); const n = R(Math.min(S.send, S.store)); S.store -= n; S.sentQuota = n; rep.sent = n; S.court = cut(S.court + (n / C.quota - .8) * 40, 0, 100); note(S, n >= C.quota ? 'quota-full' : 'quota-short', { n, miss: C.quota - n }); }
  if (S.q === 0) { const n = S.draft; S.sentDraft = n; S.civ -= n; S.hands -= n; S.away = n; S.court = cut(S.court + (n / C.draft - .6) * 20, 0, 100); S.heart = cut(S.heart - n / 4, 0, 100); if (n) note(S, 'draft', { n }); }
  if (S.q === 3 && S.away) { const d = R(S.away * .2); S.civ += S.away - d; S.hands += S.away - d; S.dead += d; rep.back = S.away - d; note(S, 'back', { n: S.away - d, d }); S.away = 0; }
  // 4 คนอด คนหนาว
  if (z.short > 1) { const r = z.short / (S.civ * C.eat), d = R(S.civ * r * .02), f = R(S.civ * r * .04); S.civ -= d + f; S.hands -= R((d + f) * .45); S.dead += d; S.fled += f; S.heart = cut(S.heart - r * 14, 0, 100); S.hungry += z.short; rep.starved = d; rep.fled = f; note(S, 'hunger', { d, f }); }
  const thin = z.out.reduce((x, m) => x + m.thin, 0); if (thin > .1) { const d = R(S.men * thin * .12); S.men -= d; S.civ += d; S.hands += d; rep.quit = d; }
  if (S.q === 3) { const want = people(S) * C.firewood, miss = Math.max(0, want - S.wood); S.wood = Math.max(0, S.wood - want); rep.fire = R(want); const d = R(S.civ * miss / want * .03 + S.tents * .06); if (d) { S.civ -= d; S.hands -= R(d * .45); S.dead += d; S.heart = cut(S.heart - 8, 0, 100); rep.cold = d; note(S, 'cold', { d }); } }
  if (S.asked && S.rank === 1) { const ok = askList(S).every(x => x[1]); if (ok) { S.rank = 2; S.fame = cut(S.fame + 15, 0, 100); } rep.asked = ok ? 1 : -1; note(S, ok ? 'promoted' : 'ignored'); }
  // 5 ขึ้นฤดูใหม่
  rep.after = { store: R(S.store), house: R(S.house), civ: people(S) }; S.done++; S.q = (S.q + 1) % 4; if (!S.q) S.year++;
  S.orders = C.orders; S.hauled = 0; trim(S); const n = need(S); S.jobs.farm = Math.min(n, S.hands); for (const k of ['craft', 'forest', 'build', 'haul']) S.jobs[k] = 0;
  if (S.q === 1 && !S.crowd) { S.crowd = 440 + R(rng(S.seed * 17 + 3)() * 80); S.crisis = 'refugee'; }
  return rep;
}
// ---------- เรื่องค้าง: คำนวณจากสถานะล้วนๆ แก้ต้นเหตุแล้วหายเอง ----------
// คืน [{on, hot 0-1, v:ตัวแปรในข้อความ, fix:[ทางไปเครื่องมือ]}]
function matters(S) {
  const o = [], c = calendar(S), gap = runOut(c), N = x => R(x).toLocaleString('en'), add = (on, hot, v, fix) => o.push({ on, hot, v, fix });
  if (S.crisis) add('refugee', 1, { n: S.crowd }, ['admit']);
  if (gap) { const h = (8 - firstMonth(S) + 12) % 12 || 12, early = c.out.findIndex(x => x.short > .02) < h; add('gap', early ? 1 : 0, { month: gap, lack: N(Math.max(c.short, 1)), store: N(S.store) }, S.q === 2 ? ['tax', 'relief', 'trade'] : ['relief', 'trade']); }
  if (S.q === 0) add('draft', S.draft < C.draft ? 1 : 0, { n: C.draft, set: S.draft }, ['draft']);
  if (S.q < 2 && !S.built.canal && !S.queue.some(x => x.k === 'canal')) add('canal', 0, { lost: N((S.sown || S.land) * (1 - C.dry)) }, ['b:canal']);
  if (foeCount(S) >= 12 && S.q < 3 && !S.raided) { const known = S.campSeen || S.built.tower; add('camp', S.q === 2 ? 1 : 0, { foes: known ? N(foeCount(S)) : '40 ถึง ' + N(foeCount(S) * 1.6), men: S.men }, ['b:fence', 'recruit', 'train', known ? 'attack' : 'scout']); }
  if (S.q < 3 && c.spoil > 20 && !S.queue.some(x => x.k === 'granary')) add('cap', S.q === 2 ? 1 : 0, { cap: N(S.cap), over: N(c.spoil / C.spoil) }, ['b:granary', 'tax', 'trade']);
  if (S.q === 2) add('quota', S.send < C.quota ? 1 : 0, { n: C.quota, set: S.send }, ['quota']);
  if (S.tents && S.q > 1 && !S.queue.some(x => x.k === 'huts')) add('tents', S.q === 3 ? 1 : 0, { n: N(S.tents), die: N(S.tents * .06), wood: N(S.tents * 3) }, ['b:huts']);
  const wood = people(S) * C.firewood, have = S.wood + output(S).wood; if (S.q >= 2 && have < wood) add('cold', S.q === 3 ? 1 : 0, { need: N(wood), have: N(have) }, ['jobs', 'trade']);
  if (S.queue.length && S.jobs.build < S.queue.reduce((a, x) => a + x.need - x.did, 0)) add('slow', 0, { n: S.queue.reduce((a, x) => a + x.need - x.did, 0), set: S.jobs.build }, ['jobs']);
  if (idle(S) > 15) add('idle', 0, { n: idle(S) }, ['jobs']);
  if (S.hands * C.mu > S.land + 900 && !S.queue.some(x => x.k === 'clear') && S.q !== 1) add('land', 0, { hands: N(S.hands), can: N(S.land / C.mu) }, ['b:clear']);
  return o.sort((a, b) => b.hot - a.hot);
}
function titles(S) { // ฉายา: ได้จากสิ่งที่ทำ ไม่ใช่จากการเลือก
  const t = []; if (S.given >= 250) t.push('granary-opener'); if (S.tax >= 3) t.push('bloodsucker'); if (S.campGone) t.push('bandit-hunter'); if (S.refused > S.crowd * .85) t.push('shut-gate'); if (S.crowd - S.refused > 250) t.push('open-gate'); if (S.sentQuota >= C.quota && S.sentDraft >= C.draft) t.push('loyal-post'); if (!S.sentQuota && !S.sentDraft) t.push('quiet-rebel'); return t.length ? t : ['nobody'];
}
const word = (k, v) => ({ heart: ['พร้อมลุกฮือ', 'เกลียดหน้า', 'บ่นลับหลัง', 'พออยู่ได้', 'ไว้ใจ', 'ยอมตายแทน'], court: ['ขึ้นบัญชีดำ', 'ระแวง', 'จับตา', 'ไม่รู้จักชื่อ', 'ใช้การได้', 'คนโปรด'], fame: ['ไม่มีใครรู้จัก', 'รู้จักในหมู่บ้าน', 'ลือถึงตำบลข้าง', 'โจรได้ยินชื่อแล้วคิดหนัก', 'ดังทั้งอำเภอ', 'ดังทั้งเมือง'] })[k][cut(Math.floor(v / 100 * 6), 0, 5)];
const api = { C, SEASONS, JOBS, BUILD, start, need, idle, people, info, crop, months, calendar, runOut, forecast, output, setJob, canBuild, build, cancel, relief, price, tradeMax, trade, recruitMax, recruit, train, scout, admit, ask, askList, army, foe, foeCount, raidDue, settle, endSeason, matters, titles, word, firstMonth, front, rng,
  MATTERS: { refugee: ['n'], gap: ['month', 'lack', 'store'], draft: ['n', 'set'], canal: ['lost'], camp: ['foes', 'men'], cap: ['cap', 'over'], quota: ['n', 'set'], tents: ['n', 'die', 'wood'], cold: ['need', 'have'], slow: ['n', 'set'], idle: ['n'], land: ['hands', 'can'] },
  LINES: { admit: ['n', 'no'], refuse: ['no', 'foes'], built: ['what'], dry: ['lost'], 'dry-safe': ['lost'], harvest: ['n', 'tax'], 'quota-full': ['n'], 'quota-short': ['n', 'miss'], draft: ['n'], back: ['n', 'd'], hunger: ['d', 'f'], cold: ['d'], promoted: [], ignored: [], 'raid-won': ['dead', 'kill'], 'raid-lost': ['dead', 'loot', 'killed'], 'camp-won': ['dead', 'kill'], 'camp-lost': ['dead'] },
  TITLES: ['granary-opener', 'bloodsucker', 'bandit-hunter', 'shut-gate', 'open-gate', 'loyal-post', 'quiet-rebel', 'nobody'] };
if (typeof module === 'object' && module.exports) module.exports = api; else root.Rules = api;
})(typeof window === 'object' ? window : globalThis);
