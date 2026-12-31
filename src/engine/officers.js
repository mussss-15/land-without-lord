// ระบบนายทัพและบัญชีใจ (ไม่แตะ DOM/window ใช้ได้ทั้ง Node และเบราว์เซอร์)
// อ้างอิงจาก game-kit/design/OFFICERS.md, betray-sim.js และ PLAN.md (ข้อตกลงที่ 4 และ 9)

import { FACTION_NAMES, LOY, OFFICER_ROLES, ROLE_BASE_STATS, SPECIALTIES, WANT } from './config.js';
import { cut, payOrder, R } from './economy.js';
import { mulberry32, pickNotSame, pickOne } from './rng.js';
import { seasonIndex } from './state.js';

const FALLBACK_SUR = ['หวัง', 'หลี่', 'จาง', 'หลิว', 'เฉิน', 'หยาง', 'จ้าว', 'หวง', 'โจว', 'อู๋', 'สวี', 'ซุน'];
const FALLBACK_GIVEN = ['หย่ง', 'จง', 'เฉียง', 'หมิง', 'หลง', 'อู่', 'เหวิน', 'กวง', 'ซิน', 'ชิง', 'เหว่ย', 'จวิน'];

export const OMEN_KEYS = Object.freeze([
  'late',
  'horses',
  'family',
  'silent',
  'visitor',
  'men',
  'rice',
  'gate',
  'ask',
]);

// คำอธิบายบัญชีใจเป็นประโยค (ห้ามโชว์ตัวเลขคะแนนบนหน้าจอตาม OFFICERS.md)
export const LEDGER_LABELS = Object.freeze({
  got: 'ได้รางวัลตรงใจ',
  other: 'ได้รางวัลแต่ไม่ตรงใจนัก',
  saved: 'เคยส่งทัพไปช่วยไว้ทัน',
  ignored: 'ชนะศึกแล้วไม่ได้รางวัล',
  envy: 'เห็นคนอื่นได้รางวัลดีกว่า',
  moved: 'ถูกย้ายที่ประจำการ',
  hungry: 'ข้าวทัพขาดตอนออกศึก',
  stripped: 'ถูกลดทหารหรือลดยศทั้งที่ไม่ผิด',
  'friend-dead': 'เพื่อนร่วมทัพถูกทิ้งหรือถูกฆ่า',
  'false-arrest': 'เห็นเพื่อนถูกจับทั้งที่ยังไม่ผิด',
});

function generateFallbackName(role, seed) {
  const r = mulberry32(seed * 73 + role.length * 19);
  const s = pickOne(r, FALLBACK_SUR);
  const a = pickOne(r, FALLBACK_GIVEN);
  const b = pickOne(r, FALLBACK_GIVEN);
  return r() < 0.55 && a !== b ? `${s}${a}${b}` : `${s}${a}`;
}

export function resolveOfficerName(role, seed) {
  if (globalThis.Faces?.gen) {
    try {
      const generated = globalThis.Faces.gen(role, seed);
      if (generated?.name) return generated.name;
    } catch {
      // fallback below
    }
  }
  return generateFallbackName(role, seed);
}

export function getOfficerBattleStats(officer) {
  if (!officer) return null;
  if (globalThis.Faces?.gen) {
    try {
      const generated = globalThis.Faces.gen(officer.role, officer.seed);
      return generated?.stats || null;
    } catch {
      // fallback below
    }
  }
  return ROLE_BASE_STATS[officer.role] || null;
}

export function getOfficer(S, id) {
  return S.officers.list.find(o => o.id === id) || null;
}

export function activeOfficers(S) {
  return S.officers.list.filter(o => o.status === 'active');
}

export function loyaltySum(officer) {
  const raw = officer.ledger.reduce((acc, entry) => acc + entry.pts, 0);
  return cut(raw, -LOY.cap, LOY.cap);
}

// คืน 3 รายการล่าสุดของบัญชีใจเป็นประโยค (ไม่คืนแต้ม)
export function recentLedgerSentences(officer, limit = 3) {
  return officer.ledger
    .slice(-limit)
    .reverse()
    .map(entry => ({
      k: entry.k,
      y: entry.y,
      q: entry.q,
      text: LEDGER_LABELS[entry.k] || entry.k,
    }));
}

export function addLedgerEntry(S, officer, k, pts) {
  officer.ledger.push({
    k,
    y: S.year,
    q: S.q,
    pts,
    age: 0,
  });
  officer.lastSayKey = k;
}

// จางแต้มบัญชีใจทุก 8 ฤดู เข้าหา 0 ครั้งละ 1 แต้ม
export function fadeLedger(officer) {
  for (const entry of officer.ledger) {
    entry.age = (entry.age || 0) + 1;
    if (entry.age % LOY.fade === 0) {
      if (Math.abs(entry.pts) <= 1) {
        entry.pts = 0;
      } else {
        entry.pts -= Math.sign(entry.pts);
      }
    }
  }
  officer.ledger = officer.ledger.filter(entry => entry.pts !== 0);
}

export function officerPowerRatio(S, officer) {
  if (typeof officer.pow === 'number') return officer.pow;
  const total = Math.max(1, S.home.men);
  return (officer.men || 0) / total;
}

export function isOfficerStrong(S, officer) {
  return officerPowerRatio(S, officer) >= LOY.power || Boolean(officer.front);
}

export function getAvailableLurers(S) {
  return Object.entries(S.factions || {})
    .filter(([, f]) => f && f.born && f.alive)
    .map(([id]) => id);
}

export function rewardCost(officer, kind) {
  if (kind !== 'เงิน') return 0;
  const rank = Math.max(1, officer.rank || 1);
  return LOY.rewardBaseCost * Math.pow(2, rank - 1);
}

export function createOfficer(S, opts = {}) {
  const id = S.officers.nextId++;
  const role = opts.role && OFFICER_ROLES.includes(opts.role) ? opts.role : 'vanguard';
  const seed = Number.isFinite(opts.seed) ? Math.floor(opts.seed) : S.seed * 31 + id * 19421;
  const r = mulberry32(seed + 7);
  const want = opts.want && WANT.includes(opts.want) ? opts.want : pickOne(r, WANT);
  const specialty = opts.specialty && SPECIALTIES.includes(opts.specialty) ? opts.specialty : 'combat';
  const name = opts.name || resolveOfficerName(role, seed);

  const officer = {
    id,
    role,
    seed,
    name,
    specialty,
    want,
    wantKnown: Boolean(opts.wantKnown),
    joinedAt: opts.joinedAt ?? seasonIndex(S),
    location: opts.location || 'home',
    men: opts.men ?? 0,
    rank: opts.rank ?? 1,
    ledger: [],
    rewardDue: [],
    omen: { active: false, left: 0, lurer: null, lastKey: null },
    lastSayKey: null,
    status: 'active',
  };
  if (typeof opts.pow === 'number') officer.pow = opts.pow;
  if (opts.front !== undefined) officer.front = Boolean(opts.front);

  S.officers.list.push(officer);
  return officer;
}

// นายทัพคนแรกมาเมื่อเข้าปี 1352 และมีทหาร >= 100 คน; ตั้งแต่ปี 1354+ ถ้าถึงขั้นป้อมและมีทหาร >= 180 จะมีนายทัพคนที่สองมาสมทบ
export function checkFirstOfficer(S) {
  if (S.year < LOY.firstOfficerMinYear) return null;
  if (S.home.men < LOY.firstOfficerMinMen) return null;
  if (S.officers.list.length === 0) {
    return createOfficer(S, {
      role: 'vanguard',
      seed: S.seed * 31 + 19421,
      specialty: 'combat',
      location: 'home',
      men: S.home.men,
      rank: 1,
      wantKnown: false,
    });
  }
  if (S.year >= 1354 && S.tier >= 2 && S.home.men >= 180 && S.officers.list.length < 2) {
    return createOfficer(S, {
      role: 'crossbow',
      seed: S.seed * 47 + 31013,
      specialty: 'scout',
      location: 'home',
      men: Math.round(S.home.men * 0.4),
      rank: 1,
      wantKnown: false,
    });
  }
  return null;
}

// ---------- คำสั่งผู้เล่นต่อนายทัพ ----------
export function rewardOfficer(S, id, kind, opts = {}) {
  const officer = getOfficer(S, id);
  if (!officer || officer.status !== 'active') return 'ไม่พบนายทัพ';
  if (!WANT.includes(kind)) return 'ชนิดรางวัลไม่ถูกต้อง';

  const cost = rewardCost(officer, kind);
  if (!opts.ignoreSilver && cost > 0 && S.home.silver < cost) {
    return `เงินไม่พอ (ต้องใช้ ${cost} ตำลึง)`;
  }
  if (!opts.freeOrder) {
    const err = payOrder(S);
    if (err) return err;
  }
  if (!opts.ignoreSilver && cost > 0) {
    S.home.silver -= cost;
  }
  if (kind === 'ยศ') {
    officer.rank = (officer.rank || 1) + 1;
  }
  if (officer.rewardDue.length > 0) {
    officer.rewardDue.shift();
  }

  const matched = officer.want === kind;
  addLedgerEntry(S, officer, matched ? 'got' : 'other', matched ? LOY.got : LOY.gotOther);

  // อิจฉา: โอกาส 30% ต่อครั้ง กับนายทัพคนอื่น 1 คน (ถ้ามีหลายคน)
  const others = activeOfficers(S).filter(o => o.id !== officer.id);
  if (others.length > 0) {
    const rng = opts.rng || mulberry32(S.seed * 131 + seasonIndex(S) * 37 + officer.id * 11 + officer.ledger.length);
    if (rng() < LOY.envyP) {
      const target = pickOne(rng, others);
      if (target) addLedgerEntry(S, target, 'envy', LOY.envy);
    }
  }
  return '';
}

export function investigateOfficer(S, id, opts = {}) {
  const officer = getOfficer(S, id);
  if (!officer || officer.status !== 'active') return 'ไม่พบนายทัพ';
  if (officer.wantKnown) return 'รู้ความต้องการอยู่แล้ว';
  if (!opts.freeOrder) {
    const err = payOrder(S);
    if (err) return err;
  }
  officer.wantKnown = true;
  return '';
}

export function moveOfficer(S, id, dest, opts = {}) {
  const officer = getOfficer(S, id);
  if (!officer || officer.status !== 'active') return 'ไม่พบนายทัพ';
  if (!dest || officer.location === dest) return 'อยู่ตำแหน่งนี้อยู่แล้ว';
  if (!opts.freeOrder) {
    const err = payOrder(S);
    if (err) return err;
  }
  officer.location = dest;
  if (opts.front !== undefined) officer.front = Boolean(opts.front);
  addLedgerEntry(S, officer, 'moved', LOY.moved);
  return '';
}

export function stripOfficer(S, id, newMen, opts = {}) {
  const officer = getOfficer(S, id);
  if (!officer || officer.status !== 'active') return 'ไม่พบนายทัพ';
  if (!opts.freeOrder) {
    const err = payOrder(S);
    if (err) return err;
  }
  const targetMen = Math.max(0, R(newMen));
  const lowered = targetMen < officer.men || Boolean(opts.lowerRank);
  officer.men = targetMen;
  officer.menCap = targetMen;
  if (opts.lowerRank && officer.rank > 1) officer.rank--;
  if (lowered && !officer.omen.active) {
    addLedgerEntry(S, officer, 'stripped', LOY.humiliated);
  }
  return '';
}

export function arrestOfficer(S, id, opts = {}) {
  const officer = getOfficer(S, id);
  if (!officer || officer.status !== 'active') {
    return { ok: false, error: 'ไม่พบนายทัพ', resisted: false };
  }
  if (!opts.freeOrder) {
    const err = payOrder(S);
    if (err) return { ok: false, error: err, resisted: false };
  }

  const wasInnocent = !officer.omen.active;
  const rng = opts.rng || mulberry32(S.seed * 197 + seasonIndex(S) * 43 + officer.id * 17);
  const strong = officerPowerRatio(S, officer) >= LOY.power;
  const resisted = strong && rng() < LOY.resist;

  if (resisted) {
    officer.lastSayKey = 'fight-arrest';
  } else {
    officer.status = 'arrested';
    officer.omen.active = false;
    officer.omen.left = 0;
  }

  // จับคนที่ยังไม่ได้ทำผิด (ไม่มีลาง) -> นายทัพคนอื่นทุกคนโดน false-arrest (-1)
  if (wasInnocent) {
    for (const other of activeOfficers(S)) {
      if (other.id !== officer.id) {
        addLedgerEntry(S, other, 'false-arrest', LOY.falseArrest);
      }
    }
  }

  return {
    ok: true,
    error: '',
    resisted,
    wasInnocent,
    officer,
    sayKey: resisted ? 'fight-arrest' : null,
  };
}

// ---------- เหตุการณ์จริงเชื่อมเข้าบัญชีใจ ----------
export function recordBattleWinForOfficers(S) {
  for (const o of activeOfficers(S)) {
    if (o.location === 'home') {
      o.rewardDue.push(LOY.waitReward);
    }
  }
}

export function recordArmyHungry(S) {
  for (const o of activeOfficers(S)) {
    addLedgerEntry(S, o, 'hungry', LOY.hungry);
  }
}

export function recordOfficerSaved(S, id) {
  const o = getOfficer(S, id);
  if (o && o.status === 'active') {
    addLedgerEntry(S, o, 'saved', LOY.saved);
  }
}

// ข้อตกลงที่ 9: friendDead ยึด -3 ตามตาราง OFFICERS.md (ไม่บวก 1)
export function recordFriendDead(S, deadOfficerId, opts = {}) {
  const chance = opts.chance ?? 1;
  const rng = opts.rng || mulberry32(S.seed * 211 + seasonIndex(S) * 29 + (deadOfficerId || 0));
  const affected = [];
  for (const o of activeOfficers(S)) {
    if (o.id === deadOfficerId) continue;
    if (chance >= 1 || rng() < chance) {
      addLedgerEntry(S, o, 'friend-dead', LOY.friendDead);
      affected.push(o.id);
    }
  }
  return affected;
}

function pickOmenKey(officer, rng) {
  return pickNotSame(rng, OMEN_KEYS, officer.omen.lastKey);
}

// ---------- เดินบัญชีใจนายทัพประจำสิ้นฤดู (ขั้นที่ 15 ใน PLAN.md) ----------
export function stepOfficersSeason(S, opts = {}) {
  const rng = opts.rng || mulberry32(S.seed * 257 + (S.done + 1) * 53 + 11);
  const act = opts.act ?? S.act ?? 1;
  const tNow = seasonIndex(S) + 1;
  const events = [];
  const lurers = getAvailableLurers(S);

  // 1. เดินเวลาความรู้จัก รางวัลค้าง และจางแต้มบัญชีใจ
  for (const o of activeOfficers(S)) {
    if (!o.wantKnown && tNow - o.joinedAt >= LOY.wantRevealSeasons) {
      o.wantKnown = true;
    }

    const nextDue = [];
    for (const d of o.rewardDue) {
      if (d <= 1) {
        addLedgerEntry(S, o, 'ignored', LOY.ignored);
        events.push({ type: 'ignored', officerId: o.id, name: o.name });
      } else {
        nextDue.push(d - 1);
      }
    }
    o.rewardDue = nextDue;

    fadeLedger(o);

    // นายทัพคนแรกประจำฐานจะถือยอดทหารประจำของฐาน ยกเว้นถูกผู้เล่นจำกัดเพดานผ่าน stripOfficer
    if (act === 1 && S.officers.list.length === 1 && o.location === 'home' && !opts.preserveMen) {
      o.men = typeof o.menCap === 'number' ? Math.min(S.home.men, o.menCap) : S.home.men;
    }
  }

  // 2. ตรวจลาง หักหลัง และลาออก
  for (const o of activeOfficers(S)) {
    const sum = loyaltySum(o);
    const strong = isOfficerStrong(S, o);

    // องก์ 1: ปิดขั้นลางและหักหลัง บ่นได้และลาออกได้ที่บัญชีใจ <= -5 (25%/ฤดู) ตามข้อตกลงที่ 4
    if (act === 1) {
      o.omen.active = false;
      o.omen.left = 0;
      o.omen.lurer = null;
      if (sum <= LOY.quit && rng() < LOY.quitP) {
        o.status = 'left';
        o.lastSayKey = 'leave';
        events.push({ type: 'leave', officerId: o.id, name: o.name });
      }
      continue;
    }

    // องก์ 2+: ต้องผ่านขั้นลาง (omen 1-2 ฤดู) ก่อนหักหลังเสมอ ห้ามข้ามเด็ดขาด
    if (o.omen.active) {
      if (sum >= LOY.calm) {
        o.omen.active = false;
        o.omen.left = 0;
        o.omen.lurer = null;
        events.push({ type: 'saved-omen', officerId: o.id, name: o.name });
        continue;
      }
      o.omen.left -= 1;
      if (o.omen.left <= 0) {
        if (sum <= LOY.risk) {
          const lurer = o.omen.lurer;
          o.status = 'betrayed';
          o.lastSayKey = 'betray';
          o.omen.active = false;
          events.push({
            type: 'betray',
            officerId: o.id,
            name: o.name,
            lurer,
            faction: FACTION_NAMES[lurer] || lurer || '',
            hadOmen: true,
          });
        } else {
          o.omen.active = false;
          o.omen.lurer = null;
          events.push({ type: 'saved-omen', officerId: o.id, name: o.name });
        }
      } else {
        const key = pickOmenKey(o, rng);
        o.omen.lastKey = key;
        events.push({
          type: 'omen',
          officerId: o.id,
          name: o.name,
          key,
          want: o.want,
          lurer: o.omen.lurer,
          faction: FACTION_NAMES[o.omen.lurer] || o.omen.lurer || '',
        });
      }
      continue;
    }

    // ยังไม่มีลาง -> ตรวจเริ่มเสี่ยง (sum <= -3 && strong) กับมีฝ่ายชวนจริงบนแผนที่
    if (sum <= LOY.risk && strong && lurers.length > 0 && rng() < LOY.lure) {
      const duration = LOY.omen[0] + Math.round(rng() * (LOY.omen[1] - LOY.omen[0]));
      const lurer = pickOne(rng, lurers);
      const key = pickOmenKey(o, rng);
      o.omen = {
        active: true,
        left: duration + 1,
        lurer,
        lastKey: key,
      };
      events.push({
        type: 'omen',
        officerId: o.id,
        name: o.name,
        key,
        want: o.want,
        lurer,
        faction: FACTION_NAMES[lurer] || lurer || '',
        duration,
      });
    } else if (sum <= LOY.quit && !strong && rng() < LOY.quitP) {
      o.status = 'left';
      o.lastSayKey = 'leave';
      events.push({ type: 'leave', officerId: o.id, name: o.name });
    }
  }

  return events;
}
