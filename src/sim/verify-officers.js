// จำลองนายทัพ 6 แบบ ด้วย src/engine/officers.js จริง เทียบตารางใน game-kit/design/OFFICERS.md
// รัน: node src/sim/verify-officers.js [รอบต่อแบบ ค่าเริ่มต้น 1000]

import { LOY, WANT } from '../engine/config.js';
import { createInitialState } from '../engine/state.js';
import { mulberry32, pickOne } from '../engine/rng.js';
import {
  activeOfficers,
  addLedgerEntry,
  arrestOfficer,
  createOfficer,
  loyaltySum,
  moveOfficer,
  recordArmyHungry,
  recordFriendDead,
  recordOfficerSaved,
  rewardOfficer,
  stepOfficersSeason,
} from '../engine/officers.js';

export const STYLES = {
  'ดูแลคน รู้ใจ': { reward: 0.9, match: 0.85, move: 0.05, react: 'please' },
  'ให้เงินทุกคนเหมือนกัน': { reward: 0.9, match: 0, move: 0.08, react: 'please', money: 1 },
  'มือใหม่ จำได้บ้าง': { reward: 0.5, match: 0.4, move: 0.1, react: 'half' },
  'ไม่เคยสนใจ': { reward: 0.1, match: 0.3, move: 0.1, react: 'none' },
  'เห็นลางแล้วจับทันที': { reward: 0.5, match: 0.4, move: 0.1, react: 'arrest' },
  'สับเปลี่ยนที่บ่อย กันคนคุมทหารนาน': { reward: 0.6, match: 0.5, move: 0.45, react: 'half', spread: 1 },
};

function pickWrongWant(rng, want) {
  const others = WANT.filter(w => w !== want);
  return pickOne(rng, others);
}

export function simulateStyle(style, seed) {
  const r = mulberry32(seed * 7919 + 3);
  const S = createInitialState(seed);
  S.act = 2;
  S.year = 1354;
  S.q = 0;
  // ฝ่ายที่มีอยู่จริงบนแผนที่องก์ 2-3
  S.factions.yuan.born = S.factions.yuan.alive = true;
  S.factions.zhou.born = S.factions.zhou.alive = true;
  S.factions.zhu.born = S.factions.zhu.alive = true;
  S.factions.tianwan.born = S.factions.tianwan.alive = true;

  const out = {
    bet: 0,
    betNoOmen: 0,
    omen: 0,
    quit: 0,
    arrest: 0,
    saved: 0,
    first: 0,
    left: 0,
  };
  const seenOmen = new Set();

  const joinOne = () => {
    createOfficer(S, {
      want: WANT[Math.floor(r() * WANT.length)],
      pow: 0.1 + r() * 0.3,
      front: r() < 0.4,
      location: 'home',
      rank: 1,
    });
  };

  for (let i = 0; i < 4; i++) joinOne();

  for (let t = 1; t <= 36; t++) {
    S.year = 1354 + Math.floor((t - 1) / 4);
    S.q = (t - 1) % 4;
    S.done = 12 + t - 1;

    const current = activeOfficers(S);
    if (current.length < Math.min(9, 4 + Math.floor(t / 6)) && r() < 0.6) {
      joinOne();
    }

    // เหตุการณ์ศึกในฤดู
    const pool = activeOfficers(S);
    if (r() < 0.5 && pool.length > 0) {
      const n = 1 + Math.floor(r() * 2);
      const win = r() < 0.68;
      for (let i = 0; i < n; i++) {
        const m = pool[Math.floor(r() * pool.length)];
        if (win) {
          m.rewardDue.push(LOY.waitReward);
        } else if (r() < 0.25) {
          if (r() < (style.react === 'none' ? 0.2 : 0.6)) {
            recordOfficerSaved(S, m.id);
          } else {
            // ใช้ LOY.friendDead = -3 ตรงตาม OFFICERS.md (ข้อตกลงที่ 9)
            recordFriendDead(S, m.id, { chance: 0.3, rng: r });
          }
        }
      }
    }

    const hungry = r() < 0.12;
    for (const m of activeOfficers(S)) {
      if (hungry && r() < 0.6) {
        addLedgerEntry(S, m, 'hungry', LOY.hungry);
      }
      if (r() < style.move / 2) {
        const dest = m.location === 'home' ? 'front-' + t : 'home';
        moveOfficer(S, m.id, dest, { freeOrder: true, front: r() < 0.4 });
        if (style.spread) m.pow *= 0.7;
      }
      m.pow = Math.min(0.45, m.pow * 1.015);

      // ผู้เล่นตัดสินใจให้รางวัลหลังชนะศึก (ก่อนหมดเวลา 2 ฤดู)
      if (m.rewardDue.length > 0) {
        const remaining = [];
        for (const d of m.rewardDue) {
          if (r() < style.reward / 2 + (style.reward > 0.8 ? 0.3 : 0)) {
            const kind = style.money
              ? 'เงิน'
              : r() < style.match
                ? m.want
                : pickWrongWant(r, m.want);
            // ให้รางวัลทีละรายการโดยไม่แตะ rewardDue ที่เหลือ
            const savedDue = m.rewardDue;
            m.rewardDue = [];
            rewardOfficer(S, m.id, kind, { freeOrder: true, ignoreSilver: true, rng: r });
            m.rewardDue = savedDue;
          } else {
            remaining.push(d);
          }
        }
        m.rewardDue = remaining;
      }
    }

    // ผู้เล่นตอบสนองต่อนายทัพที่มีลางอยู่ก่อนสิ้นฤดู
    for (const m of [...activeOfficers(S)]) {
      if (!m.omen.active) continue;
      const s = loyaltySum(m);
      if (s >= LOY.calm) continue;

      if (style.react === 'please' || (style.react === 'half' && r() < 0.5)) {
        const kind = r() < style.match || r() < 0.5 ? m.want : pickWrongWant(r, m.want);
        rewardOfficer(S, m.id, kind, { freeOrder: true, ignoreSilver: true, rng: r });
      } else if (style.react === 'arrest') {
        out.arrest++;
        const res = arrestOfficer(S, m.id, { freeOrder: true, rng: r });
        if (res.resisted) {
          out.bet++;
          out.first ||= t;
          m.status = 'betrayed';
        }
        // จับนายทัพที่อาจยังไม่มีหลักฐานชัดเจนในสายตาคนอื่น + เพื่อนร่วมทัพแค้น
        if (r() < 0.35) {
          for (const x of activeOfficers(S)) {
            if (x.id !== m.id) addLedgerEntry(S, x, 'false-arrest', LOY.falseArrest);
          }
        }
        recordFriendDead(S, m.id, { chance: 0.15, rng: r });
      }
    }

    // เดินบัญชีใจนายทัพสิ้นฤดูด้วย src/engine/officers.js จริง
    const events = stepOfficersSeason(S, { act: 2, rng: r, preserveMen: true });
    for (const ev of events) {
      if (ev.type === 'omen' && !seenOmen.has(ev.officerId)) {
        seenOmen.add(ev.officerId);
        out.omen++;
      } else if (ev.type === 'saved-omen') {
        seenOmen.delete(ev.officerId);
        out.saved++;
      } else if (ev.type === 'betray') {
        if (!ev.hadOmen || !seenOmen.has(ev.officerId)) {
          out.betNoOmen++;
        }
        seenOmen.delete(ev.officerId);
        out.bet++;
        out.first ||= t;
        for (const x of activeOfficers(S)) {
          if (r() < 0.1) addLedgerEntry(S, x, 'moved', -1);
        }
      } else if (ev.type === 'leave') {
        out.quit++;
      }
    }
  }

  out.left = activeOfficers(S).length;
  return out;
}

export function runOfficerVerification(runs = 1000) {
  const rows = [];
  let totalBetNoOmen = 0;

  for (const [name, style] of Object.entries(STYLES)) {
    const acc = { bet: 0, omen: 0, quit: 0, arrest: 0, saved: 0, first: 0, left: 0 };
    let any = 0;
    let many = 0;
    for (let s = 1; s <= runs; s++) {
      const x = simulateStyle(style, s);
      totalBetNoOmen += x.betNoOmen;
      for (const k in acc) acc[k] += x[k];
      if (x.bet > 0) any++;
      if (x.bet > 4) many++;
    }
    const avg = (k, n = runs) => +(acc[k] / n).toFixed(2);
    rows.push({
      แบบ: name,
      หักหลัง: avg('bet'),
      'โดนอย่างน้อยครั้ง%': Math.round((any / runs) * 100),
      'เกิน4ครั้ง%': Math.round((many / runs) * 100),
      ฤดูแรกที่โดน: avg('first', any || 1),
      เห็นลาง: avg('omen'),
      กู้ทัน: avg('saved'),
      ลาออก: avg('quit'),
      ถูกจับ: avg('arrest'),
      เหลือคน: avg('left'),
    });
  }

  return { runs, rows, totalBetNoOmen };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = Number(process.argv[2]) || 1000;
  const res = runOfficerVerification(runs);
  console.log(`\n=== ผลจำลองนายทัพ ${res.runs} รอบ (ใช้ src/engine/officers.js, LOY.friendDead = ${LOY.friendDead}) ===`);
  console.table(res.rows);
  console.log(`หักหลังโดยไม่มีลาง: ${res.totalBetNoOmen} ครั้ง (${res.totalBetNoOmen === 0 ? '0% ผ่าน' : 'ไม่ผ่าน'})`);
  if (res.totalBetNoOmen > 0) process.exit(1);
}
