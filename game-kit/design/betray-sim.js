// เครื่องทดสอบการหักหลัง องก์ 2-3 รวม 36 ฤดู (1354-62) ไม่ใช่โค้ดเกม: node design/betray-sim.js [รอบ]
const LOY = {
  got: 2, gotOther: .5, envy: -1, envyP: .3, ignored: -2, waitReward: 2,   // ได้ของที่อยากได้, ได้อย่างอื่น, คนที่ร่วมรบ/อยู่ใกล้เห็นคนอื่นได้ของดี (โอกาส), ชนะแล้วไม่ได้อะไรภายใน 2 ฤดู
  moved: -1, hungry: -1, friendDead: -3, falseArrest: -1, resist: .4, humiliated: -2, saved: 2, // ย้ายที่, ข้าวทัพขาด, เพื่อนถูกฆ่าหรือทิ้ง, จับคนที่ยังไม่ผิด, คนถูกจับมีทหารแล้วสู้ (โอกาส), ลดทหาร/ลดยศทั้งที่ไม่ผิด, ส่งทัพไปช่วยทัน
  fade: 8,                                           // ทุก 8 ฤดู รายการจางลงหนึ่งแต้ม
  risk: -3, calm: -1, power: .25, omen: [1, 2], lure: .35,     // ผลรวมที่เริ่มเสี่ยง, ผลรวมที่ลางหาย, ส่วนทหารที่ถือว่าคุมมาก, ลางนำกี่ฤดู, โอกาสต่อฤดูที่มีคนมาชวนเมื่อครบเงื่อนไข
  quit: -5, quitP: .25, cap: 8                       // ผลรวมนี้แต่ไม่มีอำนาจ: ลาออก, บัญชีเก็บไม่เกินบวก/ลบเท่านี้
};
const WANT = ['เงิน', 'ยศ', 'เกียรติ', 'ความปลอดภัย'], rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const STY = { // reward = โอกาสให้รางวัลหลังชนะ, match = ให้ตรงใจแค่ไหน, move = สับเปลี่ยนที่ต่อฤดู, react = ทำอะไรเมื่อเห็นลาง
  'ดูแลคน รู้ใจ': { reward: .9, match: .85, move: .05, react: 'please' }, 'ให้เงินทุกคนเหมือนกัน': { reward: .9, match: 0, move: .08, react: 'please', money: 1 },
  'มือใหม่ จำได้บ้าง': { reward: .5, match: .4, move: .1, react: 'half' }, 'ไม่เคยสนใจ': { reward: .1, match: .3, move: .1, react: 'none' },
  'เห็นลางแล้วจับทันที': { reward: .5, match: .4, move: .1, react: 'arrest' }, 'สับเปลี่ยนที่บ่อย กันคนคุมทหารนาน': { reward: .6, match: .5, move: .45, react: 'half', spread: 1 }
};
function play(o, seed) {
  const r = rng(seed * 7919 + 3), L = LOY, men = [], out = { bet: 0, omen: 0, quit: 0, arrest: 0, wrong: 0, saved: 0, first: 0, late: 0 }; let id = 0;
  const join = () => men.push({ id: ++id, want: WANT[Math.floor(r() * 4)], led: [], due: [], pow: .1 + r() * .3, front: r() < .4, since: 0, sign: 0 });
  const add = (m, v) => m.led.push({ v, t: 0 }), sumv = m => Math.max(-L.cap, Math.min(L.cap, m.led.reduce((a, x) => a + x.v, 0)));
  for (let i = 0; i < 4; i++) join();
  for (let t = 1; t <= 36; t++) {
    if (men.length < Math.min(9, 4 + Math.floor(t / 6)) && r() < .6) join();
    if (r() < .5 && men.length) { const n = 1 + Math.floor(r() * 2), win = r() < .68; for (let i = 0; i < n; i++) { const m = men[Math.floor(r() * men.length)]; if (win) m.due.push(L.waitReward); else if (r() < .25) { if (r() < (o.react === 'none' ? .2 : .6)) add(m, L.saved); else men.forEach(x => x !== m && r() < .3 && add(x, L.friendDead + 1)); } } }
    const hungry = r() < .12;
    for (const m of men) {
      m.since++; if (hungry && r() < .6) add(m, L.hungry); if (r() < o.move / 2) { add(m, L.moved); m.front = r() < .4; if (o.spread) m.pow *= .7; } m.pow = Math.min(.45, m.pow * (1 + .015));
      m.due = m.due.map(d => { if (r() < o.reward / 2 + (o.reward > .8 ? .3 : 0)) { const y = men[Math.floor(r() * men.length)]; if (y !== m && r() < L.envyP) add(y, L.envy); add(m, o.money ? (m.want === 'เงิน' ? L.got : L.gotOther) : r() < o.match ? L.got : L.gotOther); return -9; } if (d <= 1) { add(m, L.ignored); return -9; } return d - 1; }).filter(d => d > -9);
      for (const x of m.led) if (++x.t % L.fade === 0) x.v -= Math.sign(x.v); m.led = m.led.filter(x => x.v);
    }
    for (const m of [...men]) { const s = sumv(m), strong = m.pow >= L.power || m.front;
      if (m.sign) { if (s >= L.calm) { m.sign = 0; out.saved++; continue; } if (o.react === 'please' || o.react === 'half' && r() < .5) { add(m, r() < o.match || r() < .5 ? L.got : L.gotOther); }
        if (o.react === 'arrest') { out.arrest++; if (m.pow >= L.power && r() < L.resist) { out.bet++; out.first ||= t; } men.splice(men.indexOf(m), 1); if (r() < .35) men.forEach(x => add(x, L.falseArrest)); men.forEach(x => r() < .15 && add(x, L.friendDead)); continue; }
        if (--m.sign === 0 && sumv(m) <= L.risk) { out.bet++; out.first ||= t; men.splice(men.indexOf(m), 1); men.forEach(x => r() < .1 && add(x, -1)); } else if (m.sign === 0) out.saved++; continue; }
      if (s <= L.risk && strong && r() < L.lure) { m.sign = L.omen[0] + Math.round(r() * (L.omen[1] - L.omen[0])) + 1; out.omen++; } else if (s <= L.quit && !strong && r() < L.quitP) { out.quit++; men.splice(men.indexOf(m), 1); } }
  }
  out.left = men.length; return out;
}
module.exports = { LOY, STY, play };
if (require.main === module) { const N = +process.argv[2] || 2000; console.table(Object.entries(STY).map(([k, o]) => { const a = { bet: 0, omen: 0, quit: 0, arrest: 0, saved: 0, first: 0, left: 0 }; let any = 0, many = 0; for (let s = 1; s <= N; s++) { const x = play(o, s); for (const z in a) a[z] += x[z]; if (x.bet) any++; if (x.bet > 4) many++; } const f = (z, n = N) => +(a[z] / n).toFixed(2); return { แบบ: k, หักหลัง: f('bet'), 'โดนอย่างน้อยครั้ง%': Math.round(any / N * 100), 'เกิน4ครั้ง%': Math.round(many / N * 100), ฤดูแรกที่โดน: f('first', any || 1), เห็นลาง: f('omen'), กู้ทัน: f('saved'), ลาออก: f('quit'), ถูกจับ: f('arrest'), เหลือคน: f('left') }; })); }
