// ระบบ 5 หมู่บ้านรอบข้าง (ใช้งานตั้งแต่ปี 1352): คุ้มครอง แจกข้าว ปรับทหารเฝ้า เข้าร่วม ยึด ลุกฮือ
import { FORT } from './config.js';
import { addLog, cut, payOrder, R, trimJobs } from './economy.js';
import { addPlayerXp, playerTrustMultiplier } from './player.js';
import { r01 } from './rng.js';

export function villageMeta(id) {
  return FORT.vill.find(v => v.id === id) || null;
}

export function villageName(id) {
  return villageMeta(id)?.th || id;
}

export function getVillage(S, id) {
  return S.local.villages.find(v => v.id === id) || null;
}

export function totalVillageGuards(S) {
  return S.local.villages.reduce((acc, v) => acc + (v.guard || 0), 0);
}

export function homeMen(S) {
  return Math.max(0, S.home.men - totalVillageGuards(S));
}

// นายทัพที่ประจำการ ณ หมู่บ้านช่วยเสริมกำลังเฝ้าเทียบเท่า 10 คน (กันลุกฮือและไม่นับว่าหมู่บ้านโล่ง)
export function villageOfficerBonus(S, villageId) {
  const list = S.officers?.list || [];
  const hasOff = list.some(o => o.status === 'active' && o.location === villageId);
  return hasOff ? 10 : 0;
}

export function villageEffectiveGuard(S, v) {
  if (!v) return 0;
  return (v.guard || 0) + villageOfficerBonus(S, v.id);
}

export function aidCost(S) {
  // นายตำบล (r2+) เจรจาแจกข้าวช่วยหมู่บ้านได้ประหยัดขึ้น 15%
  return S.player?.rank && S.player.rank !== 'r1' ? R(FORT.aid * 0.85) : FORT.aid;
}

export function clampVillageGuards(S) {
  let excess = totalVillageGuards(S) - S.home.men;
  if (excess <= 0) return;
  for (let i = S.local.villages.length - 1; i >= 0 && excess > 0; i--) {
    const v = S.local.villages[i];
    const take = Math.min(v.guard, excess);
    v.guard -= take;
    excess -= take;
  }
}

export function recallAllVillageGuards(S) {
  for (const v of S.local.villages) {
    v.guard = 0;
  }
}

export function canProtectVillage(S, id) {
  if (S.year < 1352) return 'ยังไม่เปิดห้าหมู่บ้านรอบข้าง';
  const v = getVillage(S, id);
  if (!v) return 'ไม่พบหมู่บ้าน';
  if (v.guard > 0) return 'ส่งทหารไปเฝ้าอยู่แล้ว';
  if (homeMen(S) < FORT.guard + FORT.guardHomeBuffer) return 'ทหารเฝ้าฐานไม่พอ';
  return S.home.orders < 1 ? 'คำสั่งหมด' : '';
}

export function protectVillage(S, id) {
  const err = canProtectVillage(S, id);
  if (err) return err;
  const v = getVillage(S, id);
  payOrder(S);
  v.guard = FORT.guard;
  return '';
}

// ปรับกำลังทหารเฝ้าหมู่บ้าน (ฟรีสำหรับหมู่บ้านที่เข้าร่วมแล้ว หรือเรียกกลับเป็น 0)
export function setVillageGuard(S, id, n) {
  const v = getVillage(S, id);
  if (!v) return 'ไม่พบหมู่บ้าน';
  const target = Math.max(0, R(n));
  if (!v.in) {
    if (target === 0) {
      v.guard = 0;
      return '';
    }
    return 'ใช้คำสั่งส่งทหารคุ้มครองก่อนหมู่บ้านเข้าร่วม';
  }
  const max = v.guard + homeMen(S);
  v.guard = cut(target, 0, max);
  return '';
}

export function canAidVillage(S, id) {
  if (S.year < 1352) return 'ยังไม่เปิดห้าหมู่บ้านรอบข้าง';
  const v = getVillage(S, id);
  if (!v) return 'ไม่พบหมู่บ้าน';
  if (v.in) return 'เข้าร่วมกับเราแล้ว';
  if (S.home.store < aidCost(S)) return 'ข้าวในยุ้งไม่พอ';
  return S.home.orders < 1 ? 'คำสั่งหมด' : '';
}

export function aidVillage(S, id) {
  const err = canAidVillage(S, id);
  if (err) return err;
  const v = getVillage(S, id);
  payOrder(S);
  S.home.store -= aidCost(S);
  v.trust += (v.proud ? 0.5 : 1) * playerTrustMultiplier(S);
  S.home.fame = cut(S.home.fame + FORT.aidFame, 0, 100);
  addPlayerXp(S, 'diplo', 1);
  return '';
}

export function canForceVillage(S, id) {
  if (S.year < 1352) return 'ยังไม่เปิดห้าหมู่บ้านรอบข้าง';
  const v = getVillage(S, id);
  if (!v) return 'ไม่พบหมู่บ้าน';
  if (v.in) return 'เข้าร่วมกับเราแล้ว';
  if (homeMen(S) < v.own) return 'ทหารในฐานไม่พอ';
  return S.home.orders < 1 ? 'คำสั่งหมด' : '';
}

export function absorbVillage(S, v, byForce = false, effectiveQ = S.q) {
  v.in = true;
  v.bySword = byForce ? 1 : 0;
  S.home.civ += v.pop;
  S.home.hands += R(v.pop * 0.45);
  S.home.land += v.land;
  const riceScale = effectiveQ === 0 ? 0.55 : effectiveQ === 1 ? 0.3 : 1;
  S.home.house += R(v.rice * riceScale * (byForce ? 0.6 : 1));
  if (effectiveQ === 1 || effectiveQ === 2) {
    S.home.sown += R(v.land * 0.92);
  }
  S.home.heart = cut(
    S.home.heart * (1 - v.pop / Math.max(1, S.home.civ)) + (byForce ? 20 : 55) * (v.pop / Math.max(1, S.home.civ)),
    0,
    100,
  );
  if (byForce) {
    S.home.fame = cut(S.home.fame - 8, 0, 100);
    S.stats.tookByForce++;
  } else {
    S.stats.joinedPeaceful++;
    addPlayerXp(S, 'diplo', 2);
    addLog(S, 'join', { village: villageName(v.id), n: v.pop });
  }
}

// ขั้นที่ 11: ความไว้ใจและหมู่บ้านเข้าร่วม (เฉพาะปี 2 ขึ้นไป)
export function stepVillageTrustAndJoin(S, rep = null) {
  if (S.year < 1352) return [];
  const joined = [];
  const nextQ = (S.q + 1) % 4;
  const trustMult = playerTrustMultiplier(S);
  for (const v of S.local.villages) {
    if (v.in) continue;
    if (v.guard > 0) {
      v.held++;
      v.trust += (v.proud ? 0.5 : 1) * trustMult;
    } else if (S.home.fame > 55) {
      v.trust += 0.34 * trustMult;
    }
    if (v.trust >= FORT.join) {
      absorbVillage(S, v, false, nextQ);
      joined.push(v.id);
    }
  }
  if (rep) rep.joinedVillages = joined;
  return joined;
}

// ขั้นที่ 13: หมู่บ้านที่ยึดด้วยกำลังลุกฮือถ้าเฝ้าไม่ถึง 20 คน (หลังศึก เฉพาะปี 2 ขึ้นไป)
export function stepVillageRevolts(S, rep = null) {
  if (S.year < 1352) return [];
  const revolts = [];
  for (const v of S.local.villages) {
    if (!v.in || !v.bySword) continue;
    v.bySword++;
    if (v.bySword > FORT.bySwordMax) {
      v.bySword = 0;
      continue;
    }
    if (villageEffectiveGuard(S, v) < FORT.forceGuard && r01(S.seed, S.done + 1, 60 + v.pop) < FORT.revolt) {
      const p = Math.min(v.pop, S.home.civ * 0.5);
      v.in = false;
      v.trust = -1;
      v.guard = 0;
      v.bySword = 0;
      S.home.civ = Math.max(0, S.home.civ - p);
      S.home.hands = Math.max(0, S.home.hands - R(p * 0.45));
      S.home.land = Math.max(0, S.home.land - v.land);
      S.home.sown = Math.min(S.home.sown, S.home.land);
      S.home.house = Math.max(0, S.home.house - R(S.home.house * (p / Math.max(1, S.home.civ + p))));
      S.stats.revolts++;
      const lostPop = R(p);
      addLog(S, 'revolt', { village: villageName(v.id), n: lostPop });
      revolts.push({ id: v.id, n: lostPop });
      trimJobs(S);
    }
  }
  if (rep) rep.revolts = revolts;
  return revolts;
}

export function villageMapOwners(S) {
  const own = {};
  for (const v of S.local.villages) {
    own[v.id] = v.in ? 'us' : 'neutral';
  }
  return own;
}
