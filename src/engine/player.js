// ระบบตัวละครผู้เล่น: เชื้อสาย, พื้นเพ 4 สาย, จุดยืนอิสระ, ค่าความสามารถ 4 ด้าน, อายุ, แผลเป็นจากศึก, เส้นทางยศ 8 ขั้น และประวัติส่วนตัว
import { ETHNICITIES, FORT, PLAYER_ORIGINS, PLAYER_STANCES, RANK_LADDER } from './config.js';
import { r01 } from './rng.js';

const SCAR_POOL = ['scarEye', 'scarCheek', 'scarNose', 'scarBrow'];
const SCAR_NAMES = {
  scarEye: 'รอยดาบเฉียดตาซ้าย',
  scarCheek: 'รอยแผลยาวที่แก้ม',
  scarNose: 'รอยฟันพาดสันจมูก',
  scarBrow: 'รอยแผลเหนือคิ้ว',
};

export function getOriginMeta(originId) {
  return PLAYER_ORIGINS[originId] || PLAYER_ORIGINS.none;
}

export function getEthnicityMeta(ethnicityId) {
  return ETHNICITIES[ethnicityId] || ETHNICITIES.hans;
}

export function getStanceMeta(stanceId) {
  return PLAYER_STANCES[stanceId] || PLAYER_STANCES.independent;
}

export function getRankBranch(S) {
  const st = S?.player?.stance || 'independent';
  if (st === 'court_aligned') return 'loyal';
  if (st === 'defiant') return 'rebel';
  return 'neutral';
}

export function setPlayerStance(S, stance) {
  if (!S?.player) return 'independent';
  const next = PLAYER_STANCES[stance] ? stance : 'independent';
  S.player.stance = next;
  S.player.path = next === 'court_aligned' ? 'loyal' : next === 'defiant' ? 'rebel' : 'neutral';
  return next;
}

export function canDeclareIndependence(S) {
  if (!S?.diplomacy?.lord) return false;
  if (S.diplomacy.independenceUnlocked) return true;
  return Boolean(S.year >= 1354 && S.tier >= 2 && (S.home?.men || 0) >= 160);
}

export function playerAgeStage(age) {
  if (age >= 50) return 2;
  if (age >= 36) return 1;
  return 0;
}

export function playerLookForContext(S, inBattle = false) {
  if (S.player.lookOverride) return S.player.lookOverride;
  if (inBattle) return S.tier >= 3 || S.player.rank === 'r3' ? 'war2' : 'war1';
  return S.player.rank || 'r1';
}

export function playerBuildMultiplier(S) {
  const admin = S.player?.stats?.admin ?? 2;
  const originBonus = S.player?.origin === 'scholar' ? 0.15 : 0;
  return 1 + Math.max(0, admin - 2) * 0.04 + originBonus;
}

export function playerTradeModifier(S, sell = false) {
  const trade = S.player?.stats?.trade ?? 2;
  const extra = Math.max(0, trade - 2) * 0.02 + (S.player?.origin === 'merchant' ? 0.08 : 0);
  if (extra <= 0) return 1;
  return sell ? 1 + extra : Math.max(0.75, 1 - extra);
}

export function playerTrustMultiplier(S) {
  const diplo = S.player?.stats?.diplo ?? 2;
  const originBonus = S.player?.origin === 'headman' ? 0.2 : 0;
  return 1 + Math.max(0, diplo - 2) * 0.06 + originBonus;
}

export function playerTrainGain(S) {
  const war = S.player?.stats?.war ?? 2;
  const originBonus = S.player?.origin === 'guard' ? 0.2 : 0;
  return 1 + Math.max(0, war - 2) * 0.06 + originBonus;
}

export function playerRecruitHeartScale(S) {
  const diplo = S.player?.stats?.diplo ?? 2;
  const originBonus = S.player?.origin === 'headman' ? 0.15 : 0;
  return Math.max(0.65, 1 - Math.max(0, diplo - 2) * 0.04 - originBonus);
}

export function recordMilestone(S, text) {
  if (!S.player) return;
  S.player.milestones ||= [];
  const exists = S.player.milestones.some(m => m.y === S.year && m.q === S.q && m.text === text);
  if (!exists) {
    S.player.milestones.push({ y: S.year, q: S.q, text });
  }
}

export function addPlayerXp(S, statKey, amount = 1) {
  if (!S.player?.stats || !(statKey in S.player.stats)) return false;
  S.player.xp ||= { war: 0, admin: 0, trade: 0, diplo: 0 };
  S.player.xp[statKey] = (S.player.xp[statKey] || 0) + amount;
  const cur = S.player.stats[statKey];
  if (cur >= 10) return false;
  const needXp = cur * 2;
  if (S.player.xp[statKey] >= needXp) {
    S.player.xp[statKey] -= needXp;
    S.player.stats[statKey] = Math.min(10, cur + 1);
    return true;
  }
  return false;
}

export function maybeGainBattleScar(S, dead, menBefore, won) {
  if (!S.player) return null;
  S.player.scars ||= [];
  const avail = SCAR_POOL.filter(sc => !S.player.scars.includes(sc));
  if (avail.length === 0) return null;
  const lossRatio = dead / Math.max(1, menBefore);
  const heavy = (!won && dead >= 10) || (dead >= 15 && lossRatio >= 0.22);
  if (!heavy) return null;
  const roll = r01(S.seed, S.done * 13 + S.stats.wonN + S.stats.lostN, 91);
  if (roll >= 0.28) return null;
  const pick = avail[Math.floor(r01(S.seed, S.done + dead, 97) * avail.length)];
  S.player.scars.push(pick);
  recordMilestone(S, `ได้${SCAR_NAMES[pick] || 'แผลเป็น'}จากศึกกลางสนาม`);
  return pick;
}

// คงฟังก์ชันชื่อเดิมไว้เพื่อ backward-compat โดยยึด S.player.stance เป็นแหล่งความจริงหลัก (INV-4)
export function updatePlayerPath(S) {
  if (!S.player) return 'neutral';
  if (S.diplomacy?.declaredIndependent) {
    setPlayerStance(S, 'defiant');
  } else if (!PLAYER_STANCES[S.player.stance]) {
    setPlayerStance(S, 'independent');
  } else {
    setPlayerStance(S, S.player.stance);
  }
  return S.player.path;
}

export function countyChecklist(S) {
  const joined = (S.local?.villages || []).filter(v => v.in).length;
  const ppl = (S.home?.civ || 0) + (S.home?.men || 0);
  return [
    ['เป็นขั้นป้อมแล้ว', S.tier >= 2],
    ['ประชากรอย่างน้อย 2,800 คน', ppl >= 2800],
    ['หมู่บ้านรอบข้างเข้าร่วมอย่างน้อย 3 แห่ง', joined >= 3],
    ['ชื่อเสียงดังทั่วตำบลขึ้นไป', (S.home?.fame || 0) >= 60],
  ];
}

export function canPromoteToCounty(S) {
  if (S.player?.rank !== 'r2' && S.player?.rank !== 'r1') return false;
  if (S.year < 1354 && S.tier < 2) return false;
  return countyChecklist(S).every(x => x[1]);
}

export function promoteToCounty(S) {
  if (S.player.rank === 'r3') return 'ดำรงตำแหน่งนายอำเภออยู่แล้ว';
  if (!canPromoteToCounty(S)) return 'เงื่อนไขเลื่อนเป็นนายอำเภอยังไม่ครบ';
  if (S.home.orders < 1) return 'คำสั่งฤดูนี้หมดแล้ว';
  S.home.orders--;
  S.player.rank = 'r3';
  S.tier = Math.max(S.tier, 3);
  S.home.ordersMax = Math.max(S.home.ordersMax, FORT.countyOrders || 5);
  S.home.fame = Math.min(100, S.home.fame + 12);
  recordMilestone(S, 'ได้รับแต่งตั้งเป็นนายอำเภอ คุมเขตปกครองเต็มขั้น');
  return '';
}

export function rankLadderInfo(S) {
  const curRank = S.player?.rank || 'r1';
  const branch = getRankBranch(S);
  return {
    current: curRank,
    stance: S.player?.stance || 'independent',
    path: branch,
    common: RANK_LADDER.common,
    loyal: RANK_LADDER.loyal,
    rebel: RANK_LADDER.rebel,
  };
}
