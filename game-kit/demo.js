// หมู่บ้านหนึ่งปีที่เล่นได้จริง: จอทั้งหมดประกอบจากชุดภาพ ตัวเลขทั้งหมดมาจาก js/rules.js ข้อความมาจาก content/village.json
window.Demo = (() => {
const $ = (s, e = document) => e.querySelector(s), phone = $('#phone'), ic = (k, s = 24) => UI.icon(k, s), N = x => Math.round(x).toLocaleString('en'), X = Rules;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, SEA = ['spring', 'summer', 'autumn', 'winter'], KEY = 'yuan-village-1';
const slice = s => s.replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ');
let T = [], S = null, tab = '', sub = '', busy = false, stage = null, B = null, draft = {};
const say = (type, on, v = {}) => { const t = T.find(x => x.type === type && x.on === on) || {}; return { ...t, ...Object.fromEntries(['title', 'text', 'left', 'pin'].filter(k => t[k]).map(k => [k, t[k].replace(/\{(\w+)\}/g, (_, n) => typeof v[n] === 'number' ? N(v[n]) : v[n])])) }; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }, load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.v === 1 ? v : null; } catch { return null; } };
const face = (role, seed, expr) => Faces.gen(role, seed, { expr });
// ---------- แถบบนและตัวเลขสด ----------
const D = n => `<small class="${n > 0 ? 'up' : n < 0 ? 'dn' : ''}">${n > 0 ? '+' : ''}${N(n || 0)}</small>`;
const calHTML = (o) => { const c = X.calendar(S, o), n = X.C, row = (t, f, bad) => `<div class="calr"><b>${t}</b>${c.out.map(x => `<i class="${bad(x) ? 'bad' : f(x)}"></i>`).join('')}</div>`; const m = X.runOut(c), want = (S.civ + (o?.civ || 0)) * n.eat;
  return `<div class="cal"><div class="calr mo"><b>เดือน</b>${c.out.map(x => `<span>${(x.m - 1) % 12 + 1}</span>`).join('')}</div>${row('ชาวบ้าน', x => x.house > want * 3 ? 'full' : 'low', x => x.short > .02)}${row('ยุ้งหลวง', x => x.store > S.men * n.soldierEat * 6 ? 'full' : 'low', x => x.thin > .02)}</div><p class="${m ? 'warn' : 'ok'}">${m ? `ข้าวชาวบ้านหมดเดือน ${m}` : 'ข้าวพอกินครบ 12 เดือน'}</p>`; };
const LIVE = {
  hud: () => { const f = X.forecast(S); return [['rice', S.store, f.store, 'ข้าวยุ้งหลวง'], ['gold', S.silver, f.silver, 'เงิน'], ['wood', S.wood, f.wood, 'ไม้'], ['iron', S.iron, f.iron, 'เหล็ก']].map(([k, v, d, t]) => `<span title="${t}">${ic(k)}<em>${N(v)}${D(d)}</em></span>`).join(''); },
  cal: () => calHTML(), calAdmit: () => calHTML({ civ: draft.n }),
  idle: () => { const n = X.idle(S); return n ? `ว่างอยู่ ${N(n)} คน` : 'ใช้ครบทุกคน'; },
  farm: () => { const n = X.need(S), c = X.crop(S); return S.q === 3 ? 'หน้าหนาวไม่มีงานนา' : `ต้องใช้ ${n} คน ได้ข้าวราว ${N(c)} สือ`; },
  forest: () => `ได้ไม้ ${N(S.jobs.forest * X.C.log)} ท่อน`,
  craft: () => { const w = X.output(S); return w.sets ? `อาวุธ ${w.sets} ชุด เงิน ${N(w.silver)} ตำลึง` : `ขายงานสาน ได้ ${N(w.silver)} ตำลึง`; },
  haul: () => `ขนได้ ${N(S.jobs.haul * X.C.haul - S.hauled)} สือ`,
  build: () => { const n = S.queue.reduce((a, x) => a + x.need - x.did, 0); return n ? `งานที่สั่งไว้ใช้ ${n} คน` : 'ยังไม่ได้สั่งสร้าง'; },
  relief: () => `แจก ${N(draft.relief)} สือ`, buy: () => { const [k, s] = draft.deal; return `${s ? 'ขาย' : 'ซื้อ'} ${N(draft.amt)} ${UNIT[k]} ${s ? 'ได้' : 'จ่าย'} ${N(draft.amt * X.price(S, k, s))} ตำลึง`; },
  rec: () => `เรียก ${N(draft.rec)} คน`, send: () => `ส่ง ${N(S.send)} สือ`, dr: () => `ส่ง ${N(S.draft)} คน`,
  admit: () => { const no = S.crowd - draft.n; return `<li>รับเข้า <b>${N(draft.n)}</b> คน ได้แรงงาน <b>${N(draft.n * (draft.strong ? .6 : .45))}</b> คน</li><li>ไล่ไป <b>${N(no)}</b> คน ราว <b>${N(no * (draft.strong ? .08 : .18))}</b> คนจะไปอยู่กับโจร</li>`; }
};
const UNIT = { rice: 'สือ', wood: 'ท่อน', iron: 'ชั่ง' };
const live = () => phone.querySelectorAll('[data-l]').forEach(e => { e.innerHTML = LIVE[e.dataset.l](); });
const L = (k, t = 'span', c = '') => `<${t} data-l="${k}" class="${c}"></${t}>`;
const top = () => `<div class="who"><div class="f">${Faces.draw(Faces.player({ face: 'hans-m', look: S.rank > 1 ? 'r2' : 'r1', expr: S.hungry ? 'sad' : 'neutral' }))}</div><div class="nm"><b>${S.rank > 1 ? 'นายตำบล' : 'นายด่าน'} บ้านหินขาว</b>ฤดู${X.SEASONS[S.q]} ค.ศ. ${S.year}</div><div class="ord" aria-label="คำสั่งเหลือ ${S.orders} จาก ${X.C.orders}"><b>คำสั่ง ${S.orders}/${X.C.orders}</b><i>${[0, 1, 2].map(i => `<u class="${i < S.orders ? 'on' : ''}"></u>`).join('')}</i></div></div><div class="hud" data-l="hud"></div>`;
// ---------- เมืองและหมุดเรื่องค้าง ----------
const PIN = { refugee: [128, 398, 'people'], gap: [76, 300, 'rice'], draft: [128, 262, 'edict'], quota: [128, 262, 'edict'], canal: [234, 424, 'drought'], camp: [150, 160, 'war'], cap: [240, 290, 'b_granary'], tents: [300, 262, 'worry'], cold: [82, 226, 'wood'], slow: [252, 360, 'build'], idle: [182, 346, 'person'], land: [84, 440, 'hungry'] };
function city() {
  const q = k => S.queue.some(x => x.k === k), b = S.built, add = [];
  if (b.tower || q('tower')) add.push([32, 384, b.tower ? 'lookout' : 'tower_site']); if (b.granary || q('granary')) add.push([238, 312, b.granary ? 'granary' : 'site']); if (b.smith || q('smith')) add.push([232, 366, b.smith ? 'smith' : 'site']); if (b.canal || q('canal')) add.push([224, 404, b.canal ? 'canal' : 'cart', .7]);
  const come = S.crowd && !S.crisis ? S.crowd - S.refused : 0, k = Math.min(5, Math.ceil(come / 50)); [[272, 292], [250, 268], [216, 262], [276, 326], [30, 330]].slice(0, k).forEach(p => add.push([...p, S.tents ? 'shack' : 'hut']));
  if (S.lastRaid && !S.lastRaid.win && S.q === 3) add.push([88, 318, 'smoke'], [190, 330, 'smoke']);
  return Scenes.city(1, SEA[S.q], { state: { wall: b.fence ? 'done' : q('fence') ? 'site' : 'none' }, add }).svg;
}
const shown = () => { const seen = new Set(); return X.matters(S).filter(m => { const k = PIN[m.on].slice(0, 2).join(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5); };
const TABS = [['eco', 'เศรษฐกิจ', 'rice'], ['dev', 'พัฒนา', 'build'], ['army', 'ทัพ', 'army'], ['pol', 'การเมือง', 'seal'], ['log', 'พงศาวดาร', 'book']];
function draw(keep) {
  const old = $('.work', phone), sc = keep && old ? old.scrollTop : 0, id = document.activeElement?.id; if (stage) { stage.stop(); stage = null; } save();
  const ms = X.matters(S), hot = ms.filter(m => m.hot).length;
  phone.innerHTML = `<div class="game">${top()}<div class="mid"><div class="view"><div class="fit">${slice(city())}${shown().map(m => { const p = PIN[m.on], t = say(m.on === 'refugee' ? 'crisis' : 'matter', m.on, m.v); return `<button class="pin${m.hot ? ' now' : ''}" data-m="${m.on}" style="left:${p[0] / 3.9}%;top:${p[1] / 4.8}%"><i>${ic(p[2])}</i><span>${t.pin}</span></button>`; }).join('')}</div></div><div class="foot"><button class="g-btn paper" id="g-all">เรื่องค้าง ${ms.length}</button><button class="g-btn${hot ? '' : ' gold'}" id="g-end">จบฤดู${X.SEASONS[S.q]}</button></div>${tab ? `<div class="work" id="g-work" role="region" aria-label="แผงงาน"><button class="x" id="g-x" aria-label="ปิดแผง">${ic('close')}</button>${WORK[tab]()}</div>` : ''}</div><div class="tabs" role="group" aria-label="หมวดงาน">${TABS.map(([k, t, i]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${ic(i)}<span>${t}</span></button>`).join('')}</div></div>`;
  live(); if (sc) $('.work', phone).scrollTop = sc; if (keep && id) document.getElementById(id)?.focus({ preventScroll: true });
}
const go = (t, s = '') => { tab = t; sub = s; draw(); if (s) { const e = document.getElementById('s-' + s); e?.scrollIntoView({ block: 'start' }); e?.classList.add('lit'); } };
// ---------- แผงงาน ----------
const sl = (id, max, v, lab, l) => `<label for="${id}"><b>${lab}</b>${L(l)}</label><input class="g-range" type="range" id="${id}" min="0" max="${Math.max(0, Math.floor(max))}" value="${Math.round(v)}"${max < 1 ? ' disabled' : ''}>`;
const cost = S0 => S.orders < 1 ? ' disabled' : '', one = t => `${t}<small>ใช้ 1 คำสั่ง</small>`;
const FIX = { relief: ['แจกข้าวจากยุ้ง', 'eco', 'relief'], trade: ['ซื้อขายที่ตลาดอำเภอ', 'eco', 'trade'], tax: ['ปรับภาษี', 'eco', 'tax'], jobs: ['แบ่งแรงงาน', 'eco', 'jobs'], recruit: ['เรียกอาสา', 'army', 'rec'], train: ['ฝึกอาสา', 'army', 'train'], scout: ['ส่งคนไปสืบ', 'army', 'scout'], attack: ['บุกรังโจร', 'army', 'camp'], draft: ['กำหนดจำนวนคน', 'pol', 'duty'], quota: ['กำหนดจำนวนข้าว', 'pol', 'duty'] };
const fixOf = k => k.startsWith('b:') ? [X.BUILD[k.slice(2)].th, 'dev', k.slice(2)] : FIX[k];
const WORK = {
  eco() {
    const h = Math.max(0, Math.floor(S.store)), [k, s] = draft.deal, mx = X.tradeMax(S, k, s); draft.relief = Math.min(draft.relief ?? 0, h); draft.amt = Math.min(draft.amt ?? 0, mx);
    return `<h2>เศรษฐกิจ</h2>${L('cal', 'div')}<h3 id="s-jobs">แรงงาน ${N(S.hands)} คน ${L('idle')}</h3>${Object.entries(X.JOBS).map(([j, t]) => sl('j-' + j, S.hands, S.jobs[j], `${t} <output>${S.jobs[j]}</output>`, j)).join('')}
    <h3 id="s-tax">ภาษีนา เก็บตอนเกี่ยวข้าว</h3><div class="seg">${X.C.taxNames.map((t, i) => `<button data-tax="${i}" id="x-${i}" aria-pressed="${S.tax === i}"${S.q === 3 ? ' disabled' : ''}>${t}</button>`).join('')}</div>
    <h3 id="s-relief">แจกข้าวจากยุ้งหลวง</h3>${sl('g-relief', h, draft.relief, 'จำนวน', 'relief')}<button class="g-btn" id="b-relief"${cost()}>${one('แจกข้าว')}</button>
    <h3 id="s-trade">ตลาดอำเภอ</h3><p>ข้าวฤดูนี้สือละ ${X.C.rice[S.q]} ตำลึง ต้องมีคนหาบขนถึงจะค้าได้</p><div class="seg">${[['rice', 0, 'ซื้อข้าว'], ['rice', 1, 'ขายข้าว'], ['wood', 0, 'ซื้อไม้'], ['iron', 0, 'ซื้อเหล็ก']].map(([a, b, t]) => `<button data-deal="${a},${b}" id="d-${a}${b}" aria-pressed="${k === a && s === b}">${t}</button>`).join('')}</div>${sl('g-amt', mx, draft.amt, 'จำนวน', 'buy')}${mx < 1 ? '<p class="warn">เพิ่มคนหาบขนก่อน หรือของในมือไม่พอ</p>' : ''}<button class="g-btn" id="b-trade"${mx < 1 ? ' disabled' : cost()}>${one('ส่งคนไปตลาด')}</button>`;
  },
  dev() { return `<h2>พัฒนาหมู่บ้าน</h2><p>จ่ายไม้ตอนสั่ง ใช้คนก่อสร้างจนเสร็จ คนไม่พอก็ลากไปฤดูหน้า</p>${sl('j-build', S.hands, S.jobs.build, `ก่อสร้าง <output>${S.jobs.build}</output>`, 'build')}${Object.keys(X.BUILD).map(k => { const b = X.info(S, k), q = S.queue.find(x => x.k === k), e = X.canBuild(S, k), dn = S.built[k] && !b.again; if (k === 'huts' && !S.tents && !q) return ''; return `<div class="job" id="s-${k}"><div><b>${b.th}</b><span>${b.gain}</span><span class="c">${ic('wood', 20)}${N(b.wood)} ท่อน ${b.iron ? ic('iron', 20) + b.iron + ' ชั่ง ' : ''}${ic('person', 20)}${b.work} คน</span></div>${dn ? '<em>เสร็จแล้ว</em>' : q ? `<div class="pr"><div class="g-bar green" style="--v:${Math.round(q.did / q.need * 100)}%"><i></i></div>${q.at === S.q && !q.did ? `<button class="g-btn paper" data-cancel="${k}" id="c-${k}">ยกเลิก</button>` : `เหลือ ${q.need - q.did} คน`}</div>` : `<button class="g-btn" data-build="${k}" id="k-${k}"${e ? ' disabled' : ''}>${e || 'สั่งสร้าง'}</button>`}</div>`; }).join('')}`; },
  army() {
    const mx = X.recruitMax(S), known = S.campSeen || S.built.tower, n = X.foeCount(S); draft.rec = Math.min(draft.rec ?? 0, mx);
    return `<h2>แผนที่และทัพ</h2><div class="map">${War.Map.svg(1, SEA[S.q], { own: {} }).replace(/width="390" height="560"/, '').replace(/viewBox="[^"]*"/, 'viewBox="0 30 390 340"')}</div><ul class="kv"><li>อาสา <b>${S.men} คน</b></li><li>อาวุธครบมือ <b>${S.arms} คน</b></li><li>การฝึก <b>${['ยังไม่เคยฝึก', 'พอยืนแถวได้', 'ฝึกเต็มที่'][Math.round(S.vet)]}</b></li><li>โจรที่รู้ <b>${S.raided || n < 12 ? 'ไม่มี' : known ? N(n) + ' คน' : 'ไม่รู้จำนวนแน่'}</b></li></ul>
    <h3 id="s-rec">เรียกอาสาเพิ่ม</h3>${sl('g-rec', mx, draft.rec, 'จำนวน', 'rec')}<p>คนที่เรียกมาจะไม่ได้ทำนา และกินข้าวหลวงมากกว่าชาวบ้านครึ่งเท่า</p><button class="g-btn" id="b-rec"${mx < 1 ? ' disabled' : cost()}>${one('เรียกอาสา')}</button>
    <h3 id="s-train">ฝึกอาสา</h3><button class="g-btn" id="b-train"${S.vet > 1.5 ? ' disabled' : cost()}>${one('ฝึกหนึ่งฤดู')}</button>
    ${!S.campGone && !S.raided && S.q < 3 ? `<h3 id="s-scout">รังโจรบนเขา</h3><div class="two" id="s-camp"><button class="g-btn paper" id="b-scout"${S.campSeen ? ' disabled' : cost()}>${one(S.campSeen ? 'สืบแล้ว' : 'ส่งคนไปสืบ')}</button><button class="g-btn danger" id="b-camp"${S.men < 6 ? ' disabled' : cost()}>${one('ยกไปบุกรัง')}</button></div>` : ''}`;
  },
  pol() {
    const ls = X.askList(S);
    return `<h2>การเมือง</h2><ul class="kv"><li>ชาวบ้าน <b>${X.word('heart', S.heart)}</b></li><li>ราชสำนัก <b>${X.word('court', S.court)}</b></li><li>ชื่อเสียง <b>${X.word('fame', S.fame)}</b></li></ul><h3 id="s-duty">ภาระหลวงปีนี้</h3>${S.q === 0 ? sl('g-draft', X.C.draft, S.draft, 'คนขุดแม่น้ำ', 'dr') : `<p>ส่งคนขุดแม่น้ำแล้ว ${S.sentDraft} จาก ${X.C.draft} คน</p>`}${S.q < 3 ? sl('g-send', X.C.quota, S.send, 'ส่วยข้าวปลายใบไม้ร่วง', 'send') : `<p>ส่งส่วยแล้ว ${N(S.sentQuota)} จาก ${X.C.quota} สือ</p>`}
    <h3 id="s-ask">ถวายฎีกาขอเป็นนายตำบล</h3><p>ฎีกาคือสิ่งที่คุณส่งขึ้นไป ไม่ใช่ชาวบ้านส่งมาหาคุณ ถวายได้หน้าหนาว ผ่านเมื่อครบทุกข้อ</p><ul class="ck">${ls.map(([t, ok]) => `<li class="${ok ? 'y' : ''}">${ic(ok ? 'approve' : 'lock', 22)}${t}</li>`).join('')}</ul><button class="g-btn gold" id="b-ask"${S.q !== 3 || S.asked ? ' disabled' : cost()}>${one(S.asked ? 'ถวายแล้ว รอผล' : 'ถวายฎีกา')}</button>`;
  },
  log() { return `<h2>พงศาวดาร</h2>${chron() || '<p>ยังไม่มีอะไรให้จด</p>'}`; },
  all() { return `<h2>เรื่องค้าง</h2><p>ไม่ต้องตอบทุกเรื่อง แก้ต้นเหตุแล้วหายเอง</p>${X.matters(S).map(m => { const t = say(m.on === 'refugee' ? 'crisis' : 'matter', m.on, m.v); return `<button class="row${m.hot ? ' now' : ''}" data-m="${m.on}">${ic(PIN[m.on][2], 30)}<span>${t.title}</span></button>`; }).join('') || '<p>ไม่มีเรื่องค้าง</p>'}`; },
  one() {
    const m = X.matters(S).find(x => x.on === sub); if (!m) return `<h2>เรื่องนี้จบแล้ว</h2><p>ต้นเหตุถูกแก้ เรื่องจึงหายไปเอง</p>`; const t = say('matter', m.on, m.v), p = face(t.who, S.seed * 7 + m.on.length, t.expr);
    return `<div class="by">${Faces.draw(p.face)}<span><b>${p.name}</b><br>${p.job}</span></div><h2>${t.title}</h2><p>${t.text}</p><p class="left"><b>ถ้าปล่อยไว้</b> ${t.left}</p><h3>แก้ได้ที่</h3><div class="fix">${m.fix.map(k => { const f = fixOf(k); return `<button class="g-btn paper" data-go="${f[1]},${f[2]}">${f[0]}</button>`; }).join('')}</div>`;
  },
  crisis() {
    const t = say('crisis', 'refugee', { n: S.crowd }); draft.n ??= 0;
    return `<div class="pic">${slice(Scenes.event('refugee'))}</div><h2>${t.title}</h2><p>${t.text}</p>${sl('g-n', S.crowd, draft.n, 'เปิดรับ', 'none')}<label class="ck1"><input type="checkbox" class="g-check" id="g-strong"${draft.strong ? ' checked' : ''}>เลือกคนมีแรงก่อน แยกคนแก่กับเด็กออก</label><ul class="kv2" data-l="admit"></ul>${L('calAdmit', 'div')}<button class="g-btn" id="b-admit">ลงตราสั่งการ</button>`;
  },
  end() {
    const w = [], f = X.forecast(S), n = X.idle(S); if (S.orders) w.push(`คำสั่งเหลือ ${S.orders} ครั้ง ไม่ยกไปฤดูหน้า`); if (f.short > 1) w.push(`ข้าวชาวบ้านขาด ${N(f.short)} สือในฤดูนี้`); else { const c = X.calendar(S), m = X.runOut(c); if (m && c.out.findIndex(x => x.short > .02) < 7) w.push(`ข้าวชาวบ้านจะหมดเดือน ${m}`); } if (n > 15) w.push(`${n} คนไม่มีงานทำ`); if (S.jobs.farm < X.need(S)) w.push(`คนทำนาขาด ${X.need(S) - S.jobs.farm} คน`); if (f.z.spoil > 20) w.push(`ข้าวล้นยุ้ง เสีย ${N(f.z.spoil)} สือ`); if (S.q === 2 && X.foeCount(S) >= 12) w.push('โจรจะลงมาหลังเกี่ยวข้าว');
    return `<h2>จบฤดู${X.SEASONS[S.q]}</h2>${w.length ? `<ul class="wl">${w.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p>ไม่มีอะไรน่าห่วง</p>'}<div class="two"><button class="g-btn paper" id="b-no">กลับไปแก้</button><button class="g-btn" id="b-yes">จบฤดู</button></div>`;
  }
};
LIVE.none = () => N(draft.n) + ' คน';
const chron = () => { const g = {}; for (const l of S.log) (g[l.y + ',' + l.q] ||= []).push(say('line', l.k, l.v).text); for (const n of T.filter(x => x.type === 'news')) { const q = Math.floor((n.m - 1) / 3); if (n.y * 4 + q < S.year * 4 + S.q) (g[n.y + ',' + q] ||= []).push(n.text); } return Object.keys(g).sort((a, b) => a.localeCompare(b)).map(k => { const [y, q] = k.split(','); return `<h3>${X.SEASONS[q]} ${y}</h3>${g[k].map(t => `<p class="ln">${t}</p>`).join('')}`; }).join(''); };
// ---------- รับการกด ----------
const act = (e, ok, snd) => { if (e) { Sound.sfx('error'); toast(e); return; } Sound.sfx(snd || 'stamp'); draw(1); toast(ok); };
let tt = 0; const toast = t => { let e = $('.told', phone); if (!e) { e = document.createElement('div'); e.className = 'told'; e.setAttribute('role', 'status'); phone.append(e); } e.textContent = t; clearTimeout(tt); tt = setTimeout(() => e.remove(), 1900); };
phone.addEventListener('input', e => { const i = e.target.id, v = +e.target.value; if (!S) return;
  if (i.startsWith('j-')) { const k = i.slice(2); X.setJob(S, k, v); e.target.value = S.jobs[k]; const o = e.target.previousElementSibling.querySelector('output'); if (o) o.textContent = S.jobs[k]; }
  else if (i === 'g-relief') draft.relief = v; else if (i === 'g-amt') draft.amt = v; else if (i === 'g-rec') draft.rec = v; else if (i === 'g-send') S.send = v; else if (i === 'g-draft') S.draft = v; else if (i === 'g-n') draft.n = v; else if (i === 'g-strong') draft.strong = e.target.checked; else return; live(); });
phone.addEventListener('change', e => { if (/^(j-|g-(send|draft))/.test(e.target.id)) draw(1); });
phone.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || busy || b.disabled) return; const d = b.dataset, i = b.id;
  if (d.tab) { Sound.sfx('page'); return tab === d.tab ? go('') : go(d.tab); } if (d.m) { Sound.sfx('page'); return d.m === 'refugee' ? go('crisis') : (tab = 'one', sub = d.m, draw()); } if (d.go) { Sound.sfx('page'); return go(...d.go.split(',')); }
  if (d.tax) { S.tax = +d.tax; Sound.sfx('click'); return draw(1); } if (d.deal) { draft.deal = [d.deal.split(',')[0], +d.deal.split(',')[1]]; draft.amt = 0; Sound.sfx('click'); return draw(1); }
  if (d.build) return act(X.build(S, d.build), 'สั่งแล้ว อย่าลืมส่งคนก่อสร้าง', 'build'); if (d.cancel) return act(X.cancel(S, d.cancel), 'ยกเลิกแล้ว ได้คำสั่งคืน', 'click');
  if (d.line || d.ord || d.ph) return war(d);
  const f = { 'g-x': () => go(''), 'g-all': () => go('all'), 'g-end': () => S.crisis ? (go('crisis'), toast('ต้องสั่งเรื่องคนอพยพก่อน')) : go('end'), 'b-no': () => go(''), 'b-yes': next,
    'b-relief': () => { const n = draft.relief; act(X.relief(S, n), `แจกข้าว ${N(n)} สือแล้ว`, 'rice'); }, 'b-trade': () => { const [k, s] = draft.deal; act(X.trade(S, k, draft.amt, s), 'ซื้อขายเรียบร้อย', s ? 'coin' : 'pay'); }, 'b-rec': () => act(X.recruit(S, draft.rec), 'มีอาสาเพิ่มแล้ว', 'march'), 'b-train': () => act(X.train(S), 'ฝึกแล้ว', 'clash'), 'b-scout': () => act(X.scout(S), `รังโจรมี ${S.camp} คน`, 'gallop'), 'b-ask': () => act(X.ask(S), 'ฎีกาขึ้นไปแล้ว รอผลปลายฤดู'),
    'b-camp': () => { if (S.orders < 1) return; S.orders--; startWar('camp'); }, 'b-admit': () => { const e = X.admit(S, draft.n, draft.strong); Sound.sfx('stamp'); if (!e) { tab = ''; draw(); toast('คำสั่งออกไปแล้ว'); } },
    'p-new': () => begin(X.start(1 + Math.floor(Math.random() * 9999))), 'p-load': () => { const v = load(); if (v) begin(v, 1); }, 'b-in': () => { Sound.sfx('page'); draw(); }, 'b-up': () => { rep = null; Sound.sfx('season'); if (S.done >= 4) return finish(); tab = ''; music(); draw(); }, 'b-res': warEnd, 'b-again': () => title(), 'b-log': () => { $('.scr', phone).scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); } }[i]; if (f) f(); });
const music = () => Sound.music(S.q === 3 ? 'winter' : 'city');
// ---------- เปิดเกม ----------
function title() { S = null; B = null; Sound.music('title'); const has = load(); phone.innerHTML = `<div class="title"><div class="fill">${UI.screen('title').replace('<svg ', '<svg preserveAspectRatio="xMidYMax slice" ')}</div><div class="lg">${UI.logo(100)}</div><div class="menu"><button class="g-btn" id="p-new">เริ่มปี 1351</button>${has ? '<button class="g-btn paper" id="p-load">เล่นต่อ</button>' : ''}</div></div>`; }
function begin(v, cont) { Sound.unlock(); Sound.sfx('drumroll'); S = v; tab = ''; sub = ''; draft = { deal: ['rice', 0] }; rep = null; music(); if (S.done >= 4) return finish(); if (S.pending) return startWar('raid'); if (cont) return draw();
  phone.innerHTML = `<div class="game intro"><div class="fill">${slice(Scenes.city(1, 'spring', { state: { wall: 'none' } }).svg)}</div><div class="g-scroll"><h2>บ้านหินขาว ใบไม้ผลิ 1351</h2><p>คุณเป็นนายด่านตกอับ ดูแลคน 620 คน ข้าวชาวบ้านไม่พอถึงวันเกี่ยว และบนเขามีคนรอปล้น</p><p>พาหมู่บ้านให้รอดครบหนึ่งปี สั่งงานได้ฤดูละ 3 ครั้ง</p><button class="g-btn" id="b-in">เข้าหมู่บ้าน</button></div></div>`; }
// ---------- จบฤดู ----------
let rep = null;
function next() { rep = X.endSeason(S); tab = ''; if (X.raidDue(S)) { S.pending = 1; save(); return startWar('raid'); } scroll(); }
function scroll(w) {
  const r = rep || { q: 2, y: S.year, built: [], before: {}, after: {} }; draft = { deal: ['rice', 0] }; save(); Sound.sfx('gong'); const row = (t, v, c) => v ? `<li class="${c || ''}">${t}<b>${v}</b></li>` : '', nw = T.filter(x => x.type === 'news' && x.y === r.y && Math.floor((x.m - 1) / 3) === r.q);
  phone.innerHTML = `<div class="game sum"><div class="g-scroll"><h2>สิ้นฤดู${X.SEASONS[r.q]} ${r.y}</h2><ul class="kv">${row('เกี่ยวข้าวได้', r.harvest && N(r.harvest) + ' สือ')}${row('ภาษีเข้ายุ้ง', r.tax && N(r.tax) + ' สือ')}${row('ล้นยุ้ง เสียไป', r.spoil && N(r.spoil) + ' สือ', 'bad')}${row('ส่งส่วย', r.sent && N(r.sent) + ' สือ')}${row('ได้ไม้', r.wood && N(r.wood) + ' ท่อน')}${row('ได้เงิน', r.silver && N(r.silver) + ' ตำลึง')}${row('อาวุธใหม่', r.sets && r.sets + ' ชุด')}${row('ใช้ฟืน', r.fire && N(r.fire) + ' ท่อน')}${row('แล้งกินข้าวไป', r.drought && N(r.drought) + ' สือ', 'bad')}${row('คลองช่วยข้าวไว้', r.saved && N(r.saved) + ' สือ')}${row('อดตาย', r.starved && r.starved + ' คน', 'bad')}${row('หนีไป', r.fled && r.fled + ' คน', 'bad')}${row('หนาวตาย', r.cold && r.cold + ' คน', 'bad')}${row('อาสาเลิกเพราะไม่มีข้าว', r.quit && r.quit + ' คน', 'bad')}${row('คนขุดแม่น้ำกลับมา', r.back && r.back + ' คน')}${row('สร้างเสร็จ', r.built.map(k => X.BUILD[k].th).join(' '))}${w ? row(w.win ? 'ไล่โจรได้ เสียอาสา' : 'โจรปล้นข้าวไป', w.win ? w.dead + ' คน' : N(w.loot) + ' สือ', w.win ? '' : 'bad') : ''}${row('เหลือคน', N(X.people(S)) + ' คน')}${row('ข้าวชาวบ้านเหลือ', N(S.house) + ' สือ')}${row('ยุ้งหลวงเหลือ', N(S.store) + ' สือ')}</ul>${r.asked ? `<div class="mk">${UI.stamp(r.asked > 0 ? 'approve' : 'reject', 84)}<p>${r.asked > 0 ? 'ฎีกาผ่าน คุณเป็นนายตำบลแล้ว' : 'ฎีกาตก เงื่อนไขไม่ครบ'}</p></div>` : ''}${nw.length ? `<h3>ข่าวจากข้างนอก</h3>${nw.map(n => `<p class="ln">${n.when || 'เดือน ' + n.m} ${n.text}</p>`).join('')}` : ''}<button class="g-btn" id="b-up">${S.done >= 4 ? 'ดูผลทั้งปี' : 'ขึ้นฤดู' + X.SEASONS[S.q]}</button></div></div>`;
}
function finish() {
  const m = X.runOut(X.calendar(S)), pt = [X.people(S) >= 620, !m, !!(S.campGone || S.won || (S.lastRaid && S.lastRaid.win)), S.rank > 1], g = 'DCBAS'[pt.filter(Boolean).length], win = pt.filter(Boolean).length > 1, ts = X.titles(S).map(k => T.find(x => x.type === 'title' && x.on === k)); Sound.music(win ? 'glory' : 'sorrow');
  phone.innerHTML = `<div class="game sum fin"><div class="pic">${slice(win ? UI.event('harvest') : Scenes.event('graves'))}</div><div class="g-scroll scr"><h2>ครบหนึ่งปี ผล ${g}</h2>${ts.map(t => `<p><b class="g-plate">${t.name}</b><br>${t.text}</p>`).join('')}<ul class="kv"><li>คน <b>${N(X.people(S))} จาก 620</b></li><li>ข้าวปีหน้า <b>${m ? 'หมดเดือน ' + m : 'พอทั้งปี'}</b></li><li>โจร <b>${pt[2] ? 'ถูกไล่ไปแล้ว' : 'ยังอยู่'}</b></li><li>ยศ <b>${S.rank > 1 ? 'นายตำบล' : 'นายด่าน'}</b></li></ul>${chron()}<button class="g-btn" id="b-again">เล่นใหม่</button></div></div>`;
}
// ---------- ศึกสามแนว ----------
const LN = ['ซ้าย', 'กลาง', 'ขวา'], OR = { charge: ['บุก', 'atk'], hold: ['ตั้งรับ', 'def'], shoot: ['ยิง', 'shot'] }, wait = ms => new Promise(r => setTimeout(r, ms));
const fieldOf = w => w === 'camp' ? 'forest' : S.built.fence ? 'stockade' : 'village';
function build3() { return War.Engine.start({ army: X.army(S, B.men), foe: X.foe(S, B.where), field: B.field, tier: 1, season: 'autumn', seed: S.seed * 3 + S.done, max: 6 }); }
function startWar(where) {
  const n = S.men, know = where === 'camp' ? S.campSeen : S.built.tower; B = { where, know, men: [0, 1, 2].map(i => Math.floor(n / 3) + (i < n % 3 ? 1 : 0)), ord: ['hold', 'hold', 'hold'], ph: 0, field: fieldOf(where) }; Sound.music('battle'); Sound.sfx('horn');
  if (n < 3) { const r = X.settle(S, where, { win: false, us: [], foe: [] }); S.pending = 0; B = null; return where === 'raid' ? scroll(r) : draw(); }
  phone.innerHTML = `<div class="game war"><div class="wt"><b>${where === 'camp' ? 'บุกรังโจร' : 'โจรลงมาปล้น'}</b><span>${War.Engine.FIELD[B.field].th}</span></div><div class="cv"><canvas aria-label="สนามรบ"></canvas><div class="in"></div></div><div class="wc"></div></div>`;
  stage = new War.Stage($('canvas', phone)); stage.run(); B.S = build3(); warUI(); place();
}
let pt = 0; async function place() { const t = ++pt, st = stage; B.S = build3(); await st.set(B.S, Scenes.battle(B.field, SEA[B.where === 'camp' ? S.q : 2], { clean: true }), ['us', 'bandit']); if (t !== pt || stage !== st) return; if (!B.know && !B.ph) st.sq.forEach(q => { if (q.side) q.gone = 1; }); }
function warUI() {
  const p = War.Engine.intent(B.S, 1), w = $('.wc', phone), en = l => B.S.sq[1].filter(q => q.lane === l && !q.out).reduce((a, q) => a + q.men, 0);
  $('.in', phone).innerHTML = B.ph ? '' : [0, 1, 2].map(l => { if (!B.know) return '<span>ไม่รู้</span>'; if (!p[l]) return '<span>ว่าง</span>'; const [k, v] = Object.entries(p[l]).sort((a, b) => b[1] - a[1])[0]; return `<span>${en(l)} คน<br>น่าจะ${OR[k][0]} ${Math.round(v * 100)}%</span>`; }).join('');
  if (B.ph === 0) w.innerHTML = `<div class="ln3">${LN.map((t, l) => `<div><b>แนว${t}</b><div class="pm"><button data-line="${l},-3" aria-label="ลดคนแนว${t}">−</button><output>${B.men[l]}</output><button data-line="${l},3" aria-label="เพิ่มคนแนว${t}">+</button></div>${Object.entries(OR).map(([k, v]) => `<button class="od" data-ord="${l},${k}" aria-pressed="${B.ord[l] === k}">${ic(v[1], 20)}${v[0]}</button>`).join('')}</div>`).join('')}</div><button class="g-btn danger" data-ph="1">ลั่นกลอง</button><p>บุกชนะยิง ยิงชนะตั้งรับ ตั้งรับชนะบุก</p>`;
  else if (B.ph === 2) w.innerHTML = `<p><b>แนวปะทะกันแล้ว จะปิดศึกยังไง</b></p><div class="four"><button class="g-btn danger" data-ph="crush">ขยี้<small>บุกทุกแนว</small></button><button class="g-btn" data-ph="keep">คุมแนว<small>ตั้งรับทุกแนว</small></button><button class="g-btn gold" data-ph="feint">ล่อเข้ากลาง<small>ถ้ามันบุกเจ็บหนัก ไม่บุกเราเสียขวัญ</small></button><button class="g-btn paper" data-ph="flee">ถอย<small>รักษาคนไว้</small></button></div>`;
  else w.innerHTML = '<p class="mid2">กำลังรบ</p>';
}
async function rounds(n, ord, trick) { const st = stage; for (let i = 0; i < n && !B.S.over; i++) { Sound.sfx(i ? 'melee' : 'drumroll'); B.S = War.Engine.round(B.S, ord, i ? null : trick); st.speed = calm ? 6 : 1.5; await st.play(B.S); if (stage !== st) return false; } return true; }
async function war(d) {
  if (d.line) { const [l, k] = d.line.split(',').map(Number), o = [0, 1, 2].filter(x => x !== l).sort((a, b) => k > 0 ? B.men[b] - B.men[a] : B.men[a] - B.men[b])[0], n = Math.min(3, B.men[k > 0 ? o : l]); if (!n) return; B.men[l] += k > 0 ? n : -n; B.men[o] -= k > 0 ? n : -n; Sound.sfx('click'); phone.querySelectorAll('.pm output').forEach((e, i) => { e.textContent = B.men[i]; }); return place(); }
  if (d.ord) { const [l, k] = d.ord.split(','); B.ord[l] = k; Sound.sfx('click'); phone.querySelectorAll(`[data-ord^="${l},"]`).forEach(e => e.setAttribute('aria-pressed', e.dataset.ord === d.ord)); return; }
  busy = true; try {
    if (B.ph === 0) { B.ph = 1; warUI(); await place(); if (!await rounds(2, B.ord)) return; if (!B.S.over) { B.ph = 2; warUI(); return; } }
    else { const k = d.ph; B.ph = 3; warUI(); if (k === 'flee') { Sound.sfx('rout'); B.S = War.Engine.flee(B.S); } else if (!await rounds(6, k === 'crush' ? ['charge', 'charge', 'charge'] : ['hold', 'hold', 'hold'], k === 'feint' ? { k: 'feint', lane: 1 } : null)) return; }
    const r = B.r = X.settle(S, B.where, War.Engine.result(B.S)); S.pending = 0; save(); Sound.sfx(r.win ? 'win' : 'lose');
    $('.wc', phone).innerHTML = `<div class="rs">${UI.stamp(r.win ? 'victory' : 'defeat', 84)}<ul class="kv"><li>ฝ่ายเราตาย <b>${r.dead} คน</b></li><li>โจรตาย <b>${r.kill} คน</b></li>${r.captured ? `<li>ยอมแพ้ มาทำนา <b>${r.captured} คน</b></li>` : ''}${r.loot ? `<li class="bad">ข้าวถูกปล้น <b>${N(r.loot)} สือ</b></li>` : ''}${r.silver ? `<li>เงินในรังโจร <b>${r.silver} ตำลึง</b></li>` : ''}</ul></div><button class="g-btn" id="b-res">กลับหมู่บ้าน</button>`;
  } finally { busy = false; }
}
function warEnd() { const { where, r } = B; B = null; stage?.stop(); stage = null; music(); if (where === 'raid') scroll(r); else { tab = ''; draw(); } }
return { async start(hot) { T = await fetch('content/village.json').then(r => r.json()); if (hot?.S) { S = hot.S; draft = { deal: ['rice', 0] }; if (S.done >= 4) finish(); else if (S.pending) startWar('raid'); else draw(); } else title(); }, state: () => S && ({ S }), title };
})();
