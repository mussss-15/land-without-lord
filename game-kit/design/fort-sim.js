// เครื่องทดสอบตัวเลข 12 ฤดู (1351-53) ไม่ใช่โค้ดเกม: node design/fort-sim.js [รอบต่อแบบ]
// ปีแรกใช้ js/rules.js ตัวจริง ปี 2-3 ต่อด้วยค่าใน FORT ด้านล่าง แก้เลขแล้วรันใหม่ดูผลได้ทันที
global.window = global; require('../js/war.js'); const X = require('../js/rules.js'), G = War.Engine, R = Math.round, cut = (x, a, b) => Math.max(a, Math.min(b, x));
const FORT = {
  orders: 4, wage: .25, wageFree: 60, hire: 3, hireMax: 40,            // คำสั่งต่อฤดู, ค่าจ้างตำลึงต่อทหารต่อฤดู ส่วนที่เกินอาสา 60 คนแรก
  quota: .23, draft: .03,                         // ส่วยหยวน สือต่อคนต่อปี, เกณฑ์คน ส่วนของประชากร
  rebelAsk: .20,                                  // ส่วยฝ่ายกบฏ สือต่อคนต่อปี ขอทุกใบไม้ร่วงตั้งแต่ 1352
  guard: 15, forceGuard: 20, revolt: .12, join: 3, aid: 40,                    // ทหารเฝ้าต่อหมู่บ้าน, แต้มไว้ใจที่ต้องครบ, สือที่แจกแล้วได้หนึ่งแต้ม
  vill: [ // หมู่บ้านรอบๆ จากแผนที่ขั้น 2: คน นา ข้าว กำลังป้องกันเอง
    { id: 'bai', th: 'ไป๋หลิ่ว', pop: 420, land: 2300, rice: 520, own: 25 }, { id: 'huang', th: 'หวงถู่', pop: 380, land: 2100, rice: 430, own: 20 },
    { id: 'mkt', th: 'ตลาดสี่แยก', pop: 300, land: 700, rice: 420, own: 30, silver: 45 }, { id: 'ferry', th: 'ท่าข้าม', pop: 340, land: 1500, rice: 380, own: 45, silver: 20 },
    { id: 'meng', th: 'ป้อมตระกูลเมิ่ง', pop: 640, land: 3600, rice: 900, own: 90, proud: 1 } ],
  wave: [0, 520, 640], waveFoe: .18,              // คนอพยพหน้าร้อนปี 2, 3 และส่วนที่กลายเป็นโจรถ้าไล่
  raid: [0, 115, 265], raidRich: .018,            // กำลังที่ลงมาใบไม้ร่วงปี 2, 3 และส่วนเพิ่มตามจำนวนคนของเรา
  forage: .55,                                    // กองเก็บเสบียงฤดูใบไม้ผลิของฝ่ายที่โกรธ เทียบกับกำลังโจรปีนั้น
  mood: 5, moodHeavy: .4, taxFlee: [0, 0, 0, .05, .11], bothCap: 55, moodTop: 60, recruitHeart: 110, draftHeart: 120, // ใจคนฟื้นต่อฤดูถ้าไม่มีใครอด (ไม่เกินค่านี้), ใจที่เสียต่อการเรียกทหาร/เกณฑ์ 100% ของคน
  close: { rice: .30, men: .35, foe: 300, rich: .028, help: 40, helpAt: 65 },     // ปิดองก์: ของที่แต่ละฝ่ายขอ และกำลังของฝ่ายที่ไม่ได้
  dry: [.65, .4, .5], canalLand: 4200, canal2: 5000,
  build: { granary2: { th: 'ฉางใหญ่', wood: 1200, work: 90, cap: 3000 }, earthwall: { th: 'กำแพงดิน', wood: 700, work: 200 }, barracks: { th: 'โรงทหาร', wood: 800, work: 100 }, canal2: { th: 'คลองสายใหญ่', wood: 500, work: 160 } },
  fort: { people: 2200, men: 150, months: 6 }     // เงื่อนไขเป็นขั้นป้อม: คน, ทหาร, เดือนที่ยุ้งหลวงเลี้ยงทหารได้ และมีกำแพงดินกับโรงทหาร
};
for (const k in FORT.build) X.BUILD[k] = { ...FORT.build[k], gain: '' };
const ppl = X.people, idle = X.idle, YEAR = S => S.year - 1351;
function begin(seed) { const S = X.start(seed); Object.assign(S, { vill: FORT.vill.map(v => ({ ...v, trust: 0, held: 0, in: 0, guard: 0 })), rebel: 40, sendR: 0, fort: 0, wonN: 0, lostN: 0, orders: 3 }); return S; }
const r01 = (S, k) => X.rng(S.seed * 101 + S.done * 17 + k)();
const guards = S => S.vill.reduce((a, v) => a + v.guard, 0), home = S => Math.max(0, S.men - guards(S));
function spend(S) { if (S.orders < 1) return 0; S.orders--; return 1; }
function recruit(S, n) { const h = S.heart, m = S.men; const e = X.recruit(S, n); if (!e) S.heart = cut(h - (S.men - m) / ppl(S) * FORT.recruitHeart, 0, 100); return e; }
function hire(S, n) { n = R(Math.min(n, FORT.hireMax, S.silver / FORT.hire)); if (n < 5 || !spend(S)) return 0; S.silver -= n * FORT.hire; S.men += n; S.arms += n; return n; } // ทหารแตกทัพ มาพร้อมอาวุธ
function protect(S, id) { const v = S.vill.find(v => v.id === id); if (!v || v.guard || home(S) < FORT.guard + 20 || !spend(S)) return 0; v.guard = FORT.guard; return 1; }
function aid(S, id) { const v = S.vill.find(v => v.id === id); if (!v || v.in || S.store < FORT.aid || !spend(S)) return 0; S.store -= FORT.aid; v.trust += v.proud ? .5 : 1; S.fame = cut(S.fame + 3, 0, 100); return 1; }
function absorb(S, v, force) { v.in = 1; v.bySword = force ? 1 : 0; S.civ += v.pop; S.hands += R(v.pop * .45); S.land += v.land; S.house += R(v.rice * (S.q === 0 ? .55 : S.q === 1 ? .3 : 1) * (force ? .6 : 1)); if (S.q === 1 || S.q === 2) S.sown += R(v.land * .92); S.heart = cut(S.heart * (1 - v.pop / S.civ) + (force ? 20 : 55) * v.pop / S.civ, 0, 100); if (force) S.fame = cut(S.fame - 8, 0, 100); }
function army(S, n) { const f = S.arms >= S.men * .6 ? (S.built.barracks ? 'spear' : 'bamboo') : 'fork', b = S.built.barracks ? 'hunter' : 'sling', L = [0, 1, 2].map(i => Math.floor(n / 3) + (i < n % 3 ? 1 : 0)), v = R(S.vet); return L.flatMap((m, i) => [[f, m - Math.floor(m / 3), i, 0, v], [b, Math.floor(m / 3), i, 1, v]].filter(x => x[1] > 0)); }
const tri = { charge: 'hold', hold: 'shoot', shoot: 'charge' };
function fight(S, n, foe, field, k) { if (n < 6) return { win: 0, dead: 0 }; let B = G.start({ army: army(S, n), foe, field, tier: 2, season: ['spring', 'summer', 'autumn', 'winter'][S.q], seed: S.seed * 13 + S.done * 7 + k, max: 6 }); while (!B.over) { const p = G.intent(B, 1); B = G.round(B, p.map(x => !x ? 'charge' : S.reads ? tri[Object.entries(x).sort((a, b) => b[1] - a[1])[0][0]] : 'hold'), null); } const r = G.result(B), d = r.us.reduce((a, x) => a + x.dead, 0); S.men = Math.max(0, S.men - d); S.arms = Math.min(S.arms, S.men); S.dead += d; S[r.win ? 'wonN' : 'lostN']++; return { win: r.win, dead: d, cap: r.captured || 0 }; }
function force(S, id) { const v = S.vill.find(v => v.id === id); if (!v || v.in || home(S) < v.own || !spend(S)) return 0; const r = fight(S, R(home(S) * .85), G.muster(v.proud ? ['militia', 'fork', 'hunter'] : ['fork', 'hoe', 'sling'], v.own, S.seed + S.done), v.proud ? 'siege1' : 'village', 5); if (r.win) { v.trust = 3; absorb(S, v, 1); } else v.trust = Math.max(-1, v.trust - 1); return r.win; }
function hit(S, n, list, k, why) { // บุกจุดที่เฝ้าน้อยที่สุดหรือตัวป้อม
  const open = S.vill.filter(v => v.in && !v.guard), t = open.length && r01(S, k) < .6 ? open[Math.floor(r01(S, k + 1) * open.length)] : null, foe = G.muster(list, R(n), S.seed * 3 + S.done + k);
  const m = t ? R(home(S) * .7) : home(S), r = fight(S, m, foe, t ? 'village' : S.built.earthwall ? 'rampart' : S.built.fence ? 'stockade' : 'village', k); (S.fights ||= []).push(why + (r.win ? '+' : '-') + r.dead);
  if (r.win) { S.fame = cut(S.fame + 8, 0, 100); S.heart = cut(S.heart + 5, 0, 100); S.civ += r.cap; S.hands += r.cap; return 1; }
  if (t) { const k2 = R(t.pop * .06), h = R(S.house * .1); S.civ -= k2; S.hands -= R(k2 * .45); S.dead += k2; S.house -= h; S.heart = cut(S.heart - 9, 0, 100); }
  else { const h = R(S.house * .14), s = R(S.store * .4), k2 = R(S.civ * .02); S.house -= h; S.store -= s; S.civ -= k2; S.hands -= R(k2 * .45); S.dead += k2; S.heart = cut(S.heart - 14, 0, 100); } return 0;
}
function yearOne(S, bot) { for (let i = 0; i < 4; i++) { bot(S); X.endSeason(S); if (X.raidDue(S)) { const n = S.men, L = [0, 1, 2].map(i => Math.floor(n / 3) + (i < n % 3 ? 1 : 0)); let B = G.start({ army: X.army(S, L), foe: X.foe(S, 'raid'), field: S.built.fence ? 'stockade' : 'village', tier: 1, season: 'autumn', seed: S.seed * 3 + S.q, max: 6 }); while (!B.over) { const p = G.intent(B, 1); B = G.round(B, p.map(x => !x ? 'charge' : S.reads ? tri[Object.entries(x).sort((a, b) => b[1] - a[1])[0][0]] : 'hold'), null); } X.settle(S, 'raid', G.result(B)); } } }
function season(S, bot) {
  const y = YEAR(S), q = S.q;
  if (q === 0) { Object.assign(S, { dry: r01(S, 9) < FORT.dry[y], asked: 0, sentQuota: 0, sentR: 0, raided: 1, foes: 0, camp: 0, campGone: 1, crowd: 1, refused: 0 }); X.C.quota = S.quotaDue = R(ppl(S) * FORT.quota); X.C.draft = R(ppl(S) * FORT.draft); S.draft = X.C.draft; S.send = S.quotaDue; }
  if (q === 1) { S.crowd = R(FORT.wave[y] * (.85 + r01(S, 3) * .3)); S.crisis = 'refugee'; }
  if (q === 2) { S.askR = R(ppl(S) * FORT.rebelAsk); S.sendR = 0; }
  S.orders = FORT.orders; bot(S);
  const wage = Math.max(0, S.men - FORT.wageFree) * FORT.wage; const cov = (S.built.canal ? FORT.canalLand : 0) + (S.built.canal2 ? FORT.canal2 : 0), canal = S.built.canal; S.built.canal = 0; const dry = S.dry; S.dry = false; const refusedFoe = S.foes;
  const sent = S.draft; if (q === 0) S.heart = cut(S.heart + sent / 4 - sent / ppl(S) * FORT.draftHeart, 0, 100);
  const cr = S.crisis; const rep = X.endSeason(S); S.built.canal = canal; S.dry = dry; if (cr && S.crisis === null && q === 1) S.wait = R((S.refused || 0) * FORT.waveFoe);
  if (q === 1 && dry) S.care *= 1 - .2 * Math.max(0, S.sown - cov) / Math.max(1, S.sown);
  if (rep.built.includes('granary2')) S.cap += FORT.build.granary2.cap; if (rep.built.includes('canal')) S.built.canal = 1;
  S.silver += S.vill.reduce((a, v) => a + (v.in && v.silver || 0), 0) - wage; if (S.silver < 0) { const d = Math.min(S.men, R(-S.silver / FORT.wage * .5)); S.men -= d; S.civ += d; S.hands += d; S.silver = 0; S.unpaid = (S.unpaid || 0) + d; }
  if (q === 2) { const n = R(Math.min(S.sendR, S.store)); S.store -= n; S.sentR = n; const f = n / Math.max(1, S.askR); S.rebel = cut(S.rebel + (f - .55) * 45, 0, 100); if (f > .5) S.court = cut(S.court - 14 * f, 0, 100); if (S.sentQuota > S.quotaDue * .5) S.rebel = cut(S.rebel - 6, 0, 100); }
  if (q === 2) { const f = R(S.civ * FORT.taxFlee[S.tax]); S.civ -= f; S.hands -= R(f * .45); S.fled += f; if (S.sentQuota > S.quotaDue * .5 && S.sentR > S.askR * .5) { S.court = Math.min(S.court, FORT.bothCap); S.rebel = Math.min(S.rebel, FORT.bothCap); } }
  for (const v of S.vill) { if (v.in) continue; if (v.guard) { v.held++; v.trust += v.proud ? .5 : 1; } else if (S.fame > 55) v.trust += .34; if (v.trust >= FORT.join) absorb(S, v, 0); }
  if (q === 2 && S.men + ppl(S) > 0) { const n = FORT.raid[y] + ppl(S) * FORT.raidRich + (S.wait || 0); hit(S, n, ['bandit', 'bandit', 'starve', 'banditbow', 'banditbow'], 21, 'raid' + (y + 1)); S.wait = 0; }
  if (q === 0) { const n = FORT.raid[y] * FORT.forage + ppl(S) * FORT.raidRich; if (S.rebel < 30) { const w = hit(S, n, ['militia', 'fork', 'militia', 'hunter'], 31, 'rebel' + (y + 1)); S.rebel = cut(S.rebel + (w ? 12 : 6), 0, 100); } if (S.court < 25) { hit(S, n, ['conscript', 'fork', 'conscript', 'hunter'], 41, 'yuan' + (y + 1)); S.court = cut(S.court + 8, 0, 100); } }
  for (const v of S.vill) if (v.in && v.bySword) { v.bySword++; if (v.bySword > 9) v.bySword = 0; else if (v.guard < FORT.forceGuard && r01(S, 60 + v.pop) < FORT.revolt) { const p = Math.min(v.pop, S.civ * .5); v.in = 0; v.trust = -1; v.guard = 0; v.bySword = 0; S.civ -= p; S.hands -= R(p * .45); S.land -= v.land; S.sown = Math.min(S.sown, S.land); S.house -= R(S.house * p / (S.civ + p)); S.revolts = (S.revolts || 0) + 1; } }
  if (rep.short < 1 && S.heart < FORT.moodTop) S.heart = Math.min(FORT.moodTop, S.heart + FORT.mood * (S.tax >= 3 ? FORT.moodHeavy : 1));
  if (S.heart < 12) { const f = R(S.civ * .08); S.civ -= f; S.hands -= R(f * .45); S.fled += f; }
  if (!S.fort && ppl(S) >= FORT.fort.people && S.men >= FORT.fort.men && S.built.earthwall && S.built.barracks && S.store >= S.men * X.C.soldierEat * FORT.fort.months) S.fort = S.done;
  if (y === 2 && q === 3 && S.fort && !S.over) { // สองฝ่ายมาขอพร้อมกัน: ให้ฝ่ายที่สนิทกว่า อีกฝ่ายยกมา
    const c = FORT.close; S.side = S.court >= S.rebel ? 'yuan' : 'rebel'; S.store -= S.store * c.rice; const m = R(S.men * c.men); S.men -= m; for (const v of S.vill) v.guard = 0;
    const L = S.side === 'yuan' ? ['militia', 'fork', 'militia', 'hunter'] : ['conscript', 'fork', 'conscript', 'hunter']; if (Math.max(S.court, S.rebel) >= c.helpAt) { S.men += c.help; S.arms += c.help; S.helped = 1; } S.closeWin = fight(S, home(S), G.muster(L, R(c.foe + ppl(S) * c.rich), S.seed * 5), 'rampart', 51).win ? 1 : 0; }
  if (ppl(S) < 250) S.over = 1; X.C.orders = FORT.orders;
}
// ---------- ผู้เล่นจำลอง ----------
const J = (S, o) => { for (const k in o) X.setJob(S, k, o[k]); };
const work = S => S.queue.reduce((a, x) => a + x.need - x.did, 0);
function labor(S, o = {}) { for (const k of ['forest', 'craft', 'haul', 'build']) X.setJob(S, k, 0); { const h = S.jobs.haul; X.setJob(S, 'farm', 0); X.setJob(S, 'haul', h); } X.setJob(S, 'farm', X.need(S)); if (idle(S) < 0) return; const H = S.hands; let f = X.need(S);
  if (o.squeeze) { f = R(f * (1 - o.squeeze)); X.setJob(S, 'farm', f); } X.setJob(S, 'build', Math.min(idle(S), work(S))); const wood = (S.q >= 2 ? ppl(S) * 2 : 0) + (o.wood || 0); X.setJob(S, 'forest', Math.min(idle(S), Math.ceil(Math.max(0, wood - S.wood) / X.C.log))); X.setJob(S, 'craft', idle(S)); }
const want = (S, l) => { for (const k of l) { if (S.built[k] || S.queue.some(x => x.k === k)) continue; if (X.canBuild(S, k)) return X.BUILD[k].wood || 500; X.build(S, k); } return 600; };
const feed = S => { const c = X.calendar(S), g = X.runOut(c), h = (8 - X.firstMonth(S) + 12) % 12 || 12, short = c.out.slice(0, h).reduce((a, x) => a + x.short * S.civ * .25, 0); if (short > 5) { const keep = S.men * .375 * 3; X.relief(S, Math.min(short, Math.max(0, S.store - keep))); } };
const VO = ['mkt', 'bai', 'huang', 'ferry', 'meng'], LIST = ['granary', 'canal', 'granary2', 'earthwall', 'barracks', 'smith', 'canal2'];
const y1 = (o = {}) => S => { S.reads = o.reads ?? 1; if (S.q === 0) { X.build(S, 'tower'); X.build(S, 'canal'); X.train(S); J(S, { farm: 220, forest: 20, build: 25 }); } if (S.q === 1) { X.admit(S, o.adm ?? 180, false); X.relief(S, Math.min(S.store - 20, 240)); J(S, { farm: X.need(S), forest: 45, build: 60 }); X.build(S, 'granary'); } if (S.q === 2) { X.build(S, 'fence'); X.recruit(S, o.rec ?? 25); X.train(S); J(S, { build: 30, forest: 10 }); } if (S.q === 3) { X.build(S, 'huts'); X.ask(S); X.build(S, 'clear'); J(S, { build: 60, forest: 60, craft: 80 }); } };
const late = o => S => { S.reads = o.reads ?? 1; S.tax = o.tax ?? 2; const y = YEAR(S), rich = S.store > S.men * 1.2;
  if (S.q === 1) X.admit(S, S.crowd * (o.adm ?? .4), false); if (S.q === 1 || S.q === 0) feed(S);
  const target = o.men(S) * (y === 2 && S.q === 3 ? 1.4 : 1); if (!o.novice && (S.q === 0 || S.q === 1)) { const c = X.calendar(S); if (X.runOut(c) && S.silver > 60 && c.short > 150) { const h = Math.min(R(S.hands * .12), Math.ceil(S.silver / X.price(S, 'rice') / 4), 120); J(S, { farm: X.need(S) - h, haul: h }); const k = X.tradeMax(S, 'rice'); if (k > 50) X.trade(S, 'rice', k); } }
  if (!o.novice && S.men < target && S.silver > 80 && S.q > 1) hire(S, target - S.men); if (S.men < target) recruit(S, Math.min(target - S.men, X.recruitMax(S), o.step || 60)); if (S.q === 0) S.draft = R(S.draft * (o.court ?? 1));
  if (S.q === 2) { S.send = R(S.quotaDue * (o.court ?? 1)); S.sendR = R(S.askR * (o.rebel ?? 0)); }
  let n = 0; for (const v of VO) { const V = S.vill.find(x => x.id === v); if (V.in) { if (V.bySword && V.guard < FORT.forceGuard && home(S) > 45) V.guard = FORT.forceGuard; else if (o.release && !V.bySword && V.guard && home(S) < o.release) V.guard = 0; continue; } if (o.force ? home(S) > V.own * 2.2 && n < 1 && S.q !== 2 && force(S, v) : o.guard !== 0 && n < (o.pace || 1) && protect(S, v)) n++; }
  if (o.aid) for (const v of VO) if (S.store > S.men * 1.2 + 150 + (S.q === 1 ? 0 : 0)) { const V = S.vill.find(x => x.id === v); if (!V.in && aid(S, v)) break; }
  const w = want(S, o.list || LIST); if (S.orders && S.vet < 1.5 && S.men > 40) X.train(S); if (S.tents && S.q > 1) X.build(S, 'huts'); if (S.hands * 15 > S.land + 900) X.build(S, 'clear'); labor(S, { wood: w }); };
const frac = (f, m = 40) => S => Math.max(m, R(ppl(S) * f));
const BOTS = {
  'ไม่ทำอะไร': [S => { S.reads = 0; }, S => { S.reads = 0; if (S.q === 1) X.admit(S, 0, false); }],
  'ปิดหมู่บ้าน เก็บตัว': [y1({ adm: 60 }), late({ adm: 0, men: frac(.09), guard: 0 })],
  'คุ้มครองหมู่บ้านรอบๆ': [y1(), late({ men: frac(.10, 90), pace: 1, release: 60, aid: 1, rebel: .6, court: .6 })],
  'ยึดหมู่บ้านด้วยกำลัง': [y1({ rec: 40 }), late({ men: frac(.12, 110), force: 1, rebel: .5, court: .5 })],
  'ภักดีส่งครบ': [y1(), late({ men: frac(.08, 80), pace: 1, release: 60, aid: 1, court: 1, rebel: 0 })],
  'เข้าข้างกบฏ': [y1(), late({ men: frac(.10, 80), pace: 1, release: 60, aid: 1, court: 0, rebel: 1 })],
  'รับคนอพยพหมด': [y1({ adm: 400 }), late({ adm: 1, men: frac(.08, 70), pace: 1, release: 60, rebel: .6, court: .6 })],
  'ทหารล้น': [y1({ rec: 60 }), late({ men: frac(.15, 120), pace: 2, rebel: 0, court: 0 })],
  'รีดภาษี': [y1(), late({ men: frac(.10, 90), tax: 4, pace: 1, release: 60, rebel: 1, court: 1 })],
  'มือใหม่': [y1({ reads: 0, adm: 120, rec: 15 }), late({ reads: 0, novice: 1, men: frac(.07, 60), pace: 1, rebel: .3, court: 1, list: ['granary', 'smith', 'barracks', 'canal', 'granary2', 'canal2', 'earthwall'] })],
  'เหมือนคุ้มครอง แต่กดตั้งรับตลอด': [y1({ reads: 0 }), late({ reads: 0, men: frac(.10, 90), pace: 1, release: 60, aid: 1, rebel: .6, court: .6 })]
};
function play(name, seed, trace) { X.C.quota = 140; X.C.draft = 20; X.C.orders = 3; const S = begin(seed), [a, b] = BOTS[name]; yearOne(S, a); S.wait = 0; const T = []; for (let i = 0; i < 8 && !S.over; i++) { season(S, b); for (const f of ['civ', 'hands', 'house', 'store', 'men', 'land']) if (!(S[f] >= -.5)) throw Error(name + ' ' + seed + ' ' + f + ' ' + S[f]); T.push([S.year + 'q' + S.q, 'คน' + ppl(S), 'ทหาร' + S.men, 'บ้าน' + R(S.house), 'ยุ้ง' + R(S.store), 'เงิน' + R(S.silver), 'ใจ' + R(S.heart), 'ศาล' + R(S.court), 'กบฏ' + R(S.rebel), 'ม.' + S.vill.filter(v => v.in).length, Object.keys(S.built).filter(k => S.built[k]).join(',')].join(' ')); } if (trace) console.log(T.join('\n'), S.fights); return S; }
module.exports = { FORT, BOTS, play, X };
if (require.main === module) { const N = +process.argv[2] || 60; if (process.argv[3]) { play(Object.keys(BOTS)[process.argv[3]], +process.argv[4] || 3, 1); process.exit(); }
  const out = []; for (const k in BOTS) { let a = { ถึงป้อม: 0, ฤดูที่ถึง: 0, ล่ม: 0, คน: 0, ทหาร: 0, ชนะ: 0, แพ้: 0, อดหนี: 0, ตาย: 0, ยุ้ง: 0, ใจ: 0, หมู่บ้าน: 0, รอดปิดองก์: 0 }; for (let s = 1; s <= N; s++) { const S = play(k, s); if (S.fort) { a.ถึงป้อม++; a.ฤดูที่ถึง += S.fort; } if (S.over) a.ล่ม++; a.รอดปิดองก์ += S.closeWin || 0; a.คน += ppl(S); a.ทหาร += S.men; a.ชนะ += S.wonN; a.แพ้ += S.lostN; a.อดหนี += S.fled; a.ตาย += S.dead; a.ยุ้ง += S.store; a.ใจ += S.heart; a.หมู่บ้าน += S.vill.filter(v => v.in).length; }
    const f = a.ถึงป้อม; for (const z in a) a[z] = +(a[z] / (z === 'ฤดูที่ถึง' ? f || 1 : N)).toFixed(z === 'ถึงป้อม' || z === 'รอดปิดองก์' || z === 'ล่ม' ? 2 : 1); out.push({ แบบ: k, ...a }); } console.table(out); }
