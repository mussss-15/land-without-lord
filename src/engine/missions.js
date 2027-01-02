// ระบบภารกิจ 2 สายคู่ขนาน (Dual-Track Missions):
//   1. สายฐานที่มั่น (settlement) — แสดงเสมอ ไม่มีวันโดนยศ r1 บัง!
//   2. สายยศและบารมี (career) — แสดงคู่กันเป็นกล่องที่ 2
// รางวัล idempotent ผ่าน S.local.claimedMissions (Plain-Data-Only)

import { addLog, askList, cut, fortChecklist, isFortQualified, people, R } from './economy.js';
import { addPlayerXp } from './player.js';

const N = x => R(x).toLocaleString('en');

export const MISSION_DEFS = Object.freeze({
  'm-survive-1351': {
    id: 'm-survive-1351',
    track: 'settlement',
    title: 'ตั้งหลักปีแรกให้มั่นคง',
    desc: 'สร้างรั้วไม้หรือหอสังเกตการณ์ และประคองหมู่บ้านผ่านหน้าโจรถึงฤดูหนาว ค.ศ. 1351',
    rewardText: 'ชื่อเสียง +6 · ปกครอง +1 XP',
    isVisible: S => S.year === 1351 && S.tier === 1,
    checklist(S) {
      const hasDef = Boolean(S.home.built.fence || S.home.built.tower || S.home.built.earthwall);
      const reachedWinter = S.year > 1351 || S.q >= 3;
      return [
        ['สร้างรั้วไม้หรือหอสังเกตการณ์อย่างน้อย 1 แห่ง', hasDef],
        ['ประคองด่านเข้าสู่ฤดูหนาว ค.ศ. 1351', reachedWinter],
      ];
    },
    isComplete(S) {
      const hasDef = Boolean(S.home.built.fence || S.home.built.tower || S.home.built.earthwall);
      return hasDef && (S.year > 1351 || S.q >= 3);
    },
    grant(S) {
      S.home.fame = cut(S.home.fame + 6, 0, 100);
      addPlayerXp(S, 'admin', 1);
      addLog(S, 'choice', { text: 'สำเร็จภารกิจ "ตั้งหลักปีแรกให้มั่นคง" ได้ชื่อเสียง +6' });
    },
  },

  'm-build-fort': {
    id: 'm-build-fort',
    track: 'settlement',
    title: 'สถาปนาฐานที่มั่นเป็นขั้นป้อม',
    desc: 'ทำให้ครบทั้ง 5 ข้อเพื่อยกฐานะจากหมู่บ้านขึ้นเป็นป้อม (ไม่ต้องรอฎีกายศจากราชสำนัก)',
    rewardText: 'ชื่อเสียง +8 · ใจชาวบ้าน +6',
    isVisible: S => S.year >= 1352 && S.tier < 2,
    checklist: S => fortChecklist(S),
    isComplete: S => S.year >= 1352 && S.tier >= 2,
    grant(S) {
      S.home.fame = cut(S.home.fame + 8, 0, 100);
      S.home.heart = cut(S.home.heart + 6, 0, 100);
      addLog(S, 'choice', { text: 'สำเร็จภารกิจ "สถาปนาฐานที่มั่นเป็นขั้นป้อม" ได้ชื่อเสียง +8 และใจชาวบ้าน +6' });
    },
  },

  'm-hold-1353': {
    id: 'm-hold-1353',
    track: 'settlement',
    title: 'ยืนหยัดผ่านพายุปลายปี ค.ศ. 1353',
    desc: 'สั่งสมทหาร เสบียง และแนวป้องกันให้พร้อมรับศึกใหญ่ปลายฤดูหนาว ค.ศ. 1353',
    rewardText: 'ชื่อเสียง +10 · การศึก +2 XP',
    isVisible: S => S.tier >= 2 && S.year <= 1353,
    checklist(S) {
      return [
        ['สถาปนาเป็นขั้นป้อมแล้ว', S.tier >= 2],
        ['รักษาประชากรให้อยู่รอดเกิน 250 คน', people(S) >= 250],
        ['ต้านศึกตัดสินปลายปี ค.ศ. 1353 สำเร็จ', Boolean(S.stats.closeWin)],
      ];
    },
    isComplete: S => S.tier >= 2 && Boolean(S.stats.closeWin),
    grant(S) {
      S.home.fame = cut(S.home.fame + 10, 0, 100);
      addPlayerXp(S, 'war', 2);
      addLog(S, 'choice', { text: 'สำเร็จภารกิจ "ยืนหยัดผ่านพายุปลายปี ค.ศ. 1353" ได้ชื่อเสียง +10' });
    },
  },

  'm-clear-bandits': {
    id: 'm-clear-bandits',
    track: 'career',
    title: 'กวาดล้างรังโจรบนเขา',
    desc: 'ลาดตระเวนและนำกำลังขึ้นเขาตีรังโจรให้แตกก่อนพวกมันลงมาปล้นปลายฤดูใบไม้ร่วง',
    rewardText: 'ชื่อเสียง +5 · การศึก +1 XP',
    isVisible: S => S.year === 1351 && !S.local.campCleared,
    checklist(S) {
      return [
        ['สืบกำลังรังโจรบนเขา (ลาดตระเวนหรือมีหอ)', Boolean(S.local.campSeen || S.home.built.tower)],
        ['ตีรังโจรบนเขาแตก', Boolean(S.local.campCleared)],
      ];
    },
    isComplete: S => Boolean(S.local.campCleared),
    grant(S) {
      S.home.fame = cut(S.home.fame + 5, 0, 100);
      addPlayerXp(S, 'war', 1);
      addLog(S, 'choice', { text: 'สำเร็จภารกิจ "กวาดล้างรังโจรบนเขา" ได้ชื่อเสียง +5 และประสบการณ์การศึก' });
    },
  },

  'm-rank-r2': {
    id: 'm-rank-r2',
    track: 'career',
    title: 'ถวายฎีกาขอเป็นนายตำบล (ทางเลือกสายราชสำนัก)',
    desc: 'ทำเงื่อนไขครบแล้วถวายฎีกาในฤดูหนาว — หากเดินสายอิสระสามารถข้ามและตั้งขั้นป้อมได้ทันที',
    rewardText: 'คำสั่งฤดูหนาว +1 · ปกครอง +1 XP',
    isVisible: S => S.player?.rank === 'r1',
    checklist: S => askList(S),
    isComplete: S => S.player?.rank !== 'r1',
    grant(S) {
      addPlayerXp(S, 'admin', 1);
      addLog(S, 'choice', { text: 'สำเร็จภารกิจ "เลื่อนขั้นเป็นนายตำบล" เพิ่มคำสั่งฤดูหนาว +1' });
    },
  },

  'm-rally-villages': {
    id: 'm-rally-villages',
    track: 'career',
    title: 'รวมใจหมู่บ้านรอบลุ่มน้ำ (3/5 แห่ง)',
    desc: 'ส่งทหารคุ้มครอง แจกข้าว หรือเข้ายึดหมู่บ้านรอบข้างให้เข้าร่วมใต้ธงอย่างน้อย 3 แห่ง',
    rewardText: 'เงิน +35 ตำลึง · ชื่อเสียง +6',
    isVisible(S) {
      if (S.year < 1352) return false;
      const joined = (S.local?.villages || []).filter(v => v.in).length;
      const claimed = (S.local?.claimedMissions || []).includes('m-rally-villages');
      return joined < 3 || !claimed;
    },
    checklist(S) {
      const joined = (S.local?.villages || []).filter(v => v.in).length;
      return [[`มีหมู่บ้านเข้าร่วมใต้ธง (${N(joined)}/3 แห่ง)`, joined >= 3]];
    },
    isComplete(S) {
      return (S.local?.villages || []).filter(v => v.in).length >= 3;
    },
    grant(S) {
      S.home.silver += 35;
      S.home.fame = cut(S.home.fame + 6, 0, 100);
      addLog(S, 'choice', { text: 'สำเร็จภารกิจ "รวมใจหมู่บ้านรอบลุ่มน้ำ" ได้เงิน +35 ตำลึง และชื่อเสียง +6' });
    },
  },
});

export const MISSION_IDS = Object.freeze(Object.keys(MISSION_DEFS));

function buildMissionView(S, def) {
  const claimed = (S.local?.claimedMissions || []).includes(def.id);
  const checklist = def.checklist(S);
  const doneCount = checklist.filter(x => x[1]).length;
  const totalCount = checklist.length;
  const completed = def.isComplete(S);
  return {
    id: def.id,
    track: def.track,
    title: def.title,
    desc: def.desc,
    rewardText: def.rewardText,
    checklist,
    doneCount,
    totalCount,
    completed,
    claimed,
    claimable: completed && !claimed,
  };
}

// คืนรายการภารกิจที่แอ็กทีฟแยกเป็น 2 สาย (settlement + career) พร้อมรายการรวม
export function getActiveMissions(S) {
  const claimedSet = new Set(S.local?.claimedMissions || []);
  const settlement = [];
  const career = [];

  for (const def of Object.values(MISSION_DEFS)) {
    const visible = def.isVisible(S);
    const completeUnclaimed = def.isComplete(S) && !claimedSet.has(def.id);
    if (!visible && !completeUnclaimed) continue;
    const view = buildMissionView(S, def);
    if (def.track === 'settlement') {
      settlement.push(view);
    } else {
      career.push(view);
    }
  }

  return {
    settlement,
    career,
    all: [...settlement, ...career],
  };
}

// สรุป 1 บรรทัดสำหรับชิปภารกิจบนหน้าเมือง
export function getPrimaryMissionSummary(S) {
  const { settlement, career } = getActiveMissions(S);
  const primary = settlement.find(m => !m.claimed) || career.find(m => !m.claimed) || settlement[0] || career[0] || null;
  if (!primary) return null;
  const shortTitle =
    primary.id === 'm-build-fort'
      ? 'ตั้งขั้นป้อม'
      : primary.id === 'm-survive-1351'
        ? 'ตั้งหลักปี 1351'
        : primary.id === 'm-hold-1353'
          ? 'รับศึกปลายปี 1353'
          : primary.id === 'm-rally-villages'
            ? 'รวมหมู่บ้าน'
            : primary.id === 'm-clear-bandits'
              ? 'ปราบรังโจร'
              : 'ขอเป็นนายตำบล';
  return {
    id: primary.id,
    track: primary.track,
    label: primary.claimable
      ? `ภารกิจสำเร็จ: ${shortTitle}`
      : `ภารกิจ: ${shortTitle} ${primary.doneCount}/${primary.totalCount}`,
    doneCount: primary.doneCount,
    totalCount: primary.totalCount,
    claimable: primary.claimable,
  };
}

// รับรางวัลภารกิจเดี่ยวแบบ idempotent
export function claimMission(S, id) {
  const def = MISSION_DEFS[id];
  if (!def) return { ok: false, error: 'ไม่พบภารกิจนี้' };
  S.local.claimedMissions ||= [];
  if (S.local.claimedMissions.includes(id)) {
    return { ok: false, error: 'รับรางวัลภารกิจนี้ไปแล้ว', idempotent: true };
  }
  if (!def.isComplete(S)) {
    return { ok: false, error: 'เงื่อนไขภารกิจยังไม่ครบ' };
  }
  S.local.claimedMissions.push(id);
  def.grant(S);
  return {
    ok: true,
    id: def.id,
    title: def.title,
    rewardText: def.rewardText,
  };
}

// ตรวจและมอบรางวัลภารกิจที่สำเร็จทั้งหมดอัตโนมัติ (idempotent)
export function claimCompletedMissions(S) {
  S.local.claimedMissions ||= [];
  const claimedNow = [];
  for (const def of Object.values(MISSION_DEFS)) {
    if (S.local.claimedMissions.includes(def.id)) continue;
    if (def.isComplete(S)) {
      const res = claimMission(S, def.id);
      if (res.ok) claimedNow.push(res);
    }
  }
  return claimedNow;
}
