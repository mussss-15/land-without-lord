// กติกาเงื่อนไขและผลของอีเวนท์ใหญ่ทั้ง 12 ตัว (ส่วนที่ 4 ของ PLAN.md)
// ข้อความ ภาพ เสียง เก็บไว้ใน game-kit/content/events.json ตามเดิม

import { EVENT_MODIFIERS, SEASON_INDEX } from './config.js';
import { addLog } from './economy.js';
import { seasonIndex } from './state.js';

export function eventSeasonIndex(ev) {
  return (ev.y - 1351) * 4 + SEASON_INDEX[ev.season];
}

export function eventRumorSeasonIndex(ev) {
  const before = ev.rumor?.before ?? ev.rumorBefore ?? 1;
  return eventSeasonIndex(ev) - before;
}

export function countCities(S, owner) {
  return Object.values(S.world.cities).filter(c => c.own === owner).length;
}

export function regionShare(S, owner, region) {
  const cities = Object.values(S.world.cities).filter(c => !region || !c.region || c.region === region);
  if (cities.length === 0) return 0;
  return cities.filter(c => c.own === owner).length / cities.length;
}

export function areAdjacent(S, a, b) {
  // โครงสำหรับองก์ 2-4: ถ้าไม่มีกราฟเมืองถือว่าติดกันเมื่อทั้งสองฝ่ายยังถือเมืองอยู่
  if (S.world.adjacency) {
    for (const [c1, neighbors] of Object.entries(S.world.adjacency)) {
      const own1 = S.world.cities[c1]?.own;
      if (own1 !== a && own1 !== b) continue;
      for (const c2 of neighbors) {
        const own2 = S.world.cities[c2]?.own;
        if ((own1 === a && own2 === b) || (own1 === b && own2 === a)) return true;
      }
    }
    return false;
  }
  return Boolean(S.factions[a]?.alive && S.factions[b]?.alive);
}

// แผนที่กติกาครบทั้ง 12 อีเวนท์ตามส่วนที่ 4 ของ PLAN.md
export const EVENT_RULES = Object.freeze({
  'red-turban': {
    id: 'red-turban',
    y: 1351,
    season: 'summer',
    m: 5,
    rumorBefore: 1,
    act: 1,
    minModalTier: 1,
    needs: () => true,
    apply(S) {
      if (S.world.cities.yingzhou) S.world.cities.yingzhou.own = 'rebel';
      S.world.modifiers.ricePriceMult = EVENT_MODIFIERS.redTurbanRiceMult;
      S.world.modifiers.ricePriceUntil = EVENT_MODIFIERS.redTurbanUntilT;
      return { branch: 'main' };
    },
    fallback() {
      return { branch: 'else', skipModal: true };
    },
  },

  haozhou: {
    id: 'haozhou',
    y: 1352,
    season: 'spring',
    m: 2,
    rumorBefore: 1,
    act: 1,
    minModalTier: 2,
    needs: () => true,
    apply(S) {
      if (S.world.cities.haozhou) S.world.cities.haozhou.own = 'rebel';
      S.local.rebelUnlocked = true;
      S.factions.tianwan.born = true;
      S.factions.tianwan.alive = true;
      return { branch: 'main' };
    },
    fallback() {
      return { branch: 'else', skipModal: true };
    },
  },

  'zhang-rise': {
    id: 'zhang-rise',
    y: 1353,
    season: 'summer',
    m: 5,
    rumorBefore: 1,
    act: 1,
    minModalTier: 2,
    needs: () => true,
    apply(S) {
      S.factions.zhou.born = true;
      S.factions.zhou.alive = true;
      if (S.world.cities.gaoyou) S.world.cities.gaoyou.own = 'zhou';
      S.world.modifiers.saltShortage = true;
      return { branch: 'main' };
    },
    fallback() {
      return { branch: 'else', skipModal: true };
    },
  },

  toqto: {
    id: 'toqto',
    y: 1354,
    season: 'winter',
    m: 12,
    rumorBefore: 2,
    act: 2,
    minModalTier: 3,
    needs: S => Boolean(S.factions.yuan.alive && S.factions.yuan.centralArmy),
    apply(S) {
      S.factions.yuan.centralArmy = false;
      S.world.modifiers.yuanNoReinforce = true;
      S.world.modifiers.yuanWeakUntil = EVENT_MODIFIERS.yuanWeakUntilT;
      S.diplomacy.independenceUnlocked = true;
      return { branch: 'main', desertersOpportunity: true };
    },
    fallback(S) {
      S.diplomacy.independenceUnlocked = true;
      S.world.modifiers.yuanWeakUntil = EVENT_MODIFIERS.yuanWeakUntilT;
      return { branch: 'else', skipModal: true };
    },
  },

  song: {
    id: 'song',
    y: 1355,
    season: 'spring',
    m: 2,
    rumorBefore: 1,
    act: 2,
    minModalTier: 3,
    needs: S => Boolean(S.factions.song.liuAlive),
    apply(S) {
      S.factions.song.born = true;
      S.factions.song.alive = true;
      S.factions.song.affinity = S.local.rebelAffinity;
      S.factions.zhu.affinity = S.local.rebelAffinity;
      if (S.world.cities.yingzhou?.own === 'rebel') {
        S.world.cities.yingzhou.own = 'song';
      }
      return { branch: 'main' };
    },
    fallback(S) {
      S.factions.song.alive = false;
      for (const c of Object.values(S.world.cities)) {
        if (c.own === 'rebel' || c.own === 'song') c.own = 'neutral';
      }
      return { branch: 'else' };
    },
  },

  nanjing: {
    id: 'nanjing',
    y: 1356,
    season: 'spring',
    m: 3,
    rumorBefore: 2,
    act: 2,
    minModalTier: 3,
    needs: S => Boolean(S.factions.zhu.alive && S.world.cities.jiqing?.own !== 'us'),
    apply(S) {
      if (S.world.cities.jiqing) {
        S.world.cities.jiqing.own = 'zhu';
        S.world.cities.jiqing.name = 'อิ้งเทียน';
      }
      S.factions.zhu.men += 20;
      S.factions.zhu.major = true;
      return { branch: 'main' };
    },
    fallback(S) {
      if (S.world.cities.jiqing?.own === 'us') {
        const attacker = S.factions.zhu.alive ? 'zhu' : 'zhou';
        return { branch: 'else', siegeCity: 'jiqing', attacker };
      }
      if (!S.factions.zhu.alive && S.world.cities.jiqing) {
        S.world.cities.jiqing.own = 'zhou';
      }
      return { branch: 'else' };
    },
  },

  'zhang-submit': {
    id: 'zhang-submit',
    y: 1357,
    season: 'autumn',
    m: 8,
    rumorBefore: 1,
    act: 3,
    minModalTier: 3,
    needs: S => Boolean(S.factions.zhou.alive && S.factions.yuan.alive),
    apply(S) {
      S.factions.zhou.submittedYuan = true;
      if (!S.diplomacy.pacts.includes('zhou|yuan')) {
        S.diplomacy.pacts.push('zhou|yuan');
      }
      S.factions.yuan.men += 35;
      return { branch: 'main' };
    },
    fallback(S) {
      S.factions.zhou.submittedYuan = false;
      return { branch: 'else' };
    },
  },

  chen: {
    id: 'chen',
    y: 1360,
    season: 'summer',
    m: 5,
    rumorBefore: 2,
    act: 3,
    minModalTier: 3,
    needs: S => Boolean(S.factions.tianwan.alive && S.factions.tianwan.xuAlive && S.factions.tianwan.chenAlive),
    apply(S) {
      for (const c of Object.values(S.world.cities)) {
        if (c.own === 'tianwan') c.own = 'han';
      }
      S.factions.han.born = true;
      S.factions.han.alive = true;
      S.factions.han.men = Math.round(S.factions.tianwan.men * 1.1);
      S.factions.tianwan.alive = false;
      S.diplomacy.pacts = S.diplomacy.pacts.filter(p => !p.split('|').includes('tianwan'));
      S.diplomacy.truces = S.diplomacy.truces.filter(tr => tr.with !== 'tianwan');
      S.factions.xia.born = true;
      S.factions.xia.alive = true;
      return { branch: 'main' };
    },
    fallback(S) {
      S.factions.tianwan.rot = 0.12;
      return { branch: 'else' };
    },
  },

  chaghan: {
    id: 'chaghan',
    y: 1362,
    season: 'summer',
    m: 6,
    rumorBefore: 1,
    act: 3,
    minModalTier: 3,
    needs: S => Boolean(S.factions.yuan.alive && S.factions.yuan.chaghanAlive),
    apply(S) {
      S.factions.yuan.chaghanAlive = false;
      S.factions.yuan.northArmy = false;
      S.factions.yuan.rot = 0.05;
      S.world.modifiers.northOpen = true;
      return { branch: 'main' };
    },
    fallback(S) {
      S.world.modifiers.loyalEndingBonus = true;
      return { branch: 'else' };
    },
  },

  poyang: {
    id: 'poyang',
    y: 1363,
    season: 'autumn',
    m: 8,
    rumorBefore: 2,
    act: 4,
    minModalTier: 3,
    needs: S => Boolean(S.factions.zhu.alive && S.factions.han.alive && areAdjacent(S, 'zhu', 'han')),
    apply() {
      return { branch: 'main', lakeWar: true, sides: ['zhu', 'han'] };
    },
    fallback(S) {
      const aliveOne = S.factions.zhu.alive ? 'zhu' : S.factions.han.alive ? 'han' : null;
      if (!aliveOne) return { branch: 'else', skipModal: true };
      return { branch: 'else', playerLakeWar: true, foe: aliveOne };
    },
  },

  'zhang-fall': {
    id: 'zhang-fall',
    y: 1367,
    season: 'autumn',
    m: 9,
    rumorBefore: 2,
    act: 4,
    minModalTier: 3,
    needs: S => Boolean(S.factions.zhou.alive && regionShare(S, 'zhu', 'jiangnan') > 0.5),
    apply(S) {
      for (const c of Object.values(S.world.cities)) {
        if (c.own === 'zhou') c.own = 'zhu';
      }
      S.factions.zhou.alive = false;
      return { branch: 'main', yieldCheck: true };
    },
    fallback() {
      return { branch: 'else', skipModal: true };
    },
  },

  dadu: {
    id: 'dadu',
    y: 1368,
    season: 'autumn',
    m: 8,
    rumorBefore: 2,
    act: 4,
    minModalTier: 3,
    needs: S => Boolean(S.world.modifiers.northOpen && S.factions.yuan.alive && countCities(S, 'yuan') <= 3),
    apply(S) {
      if (S.world.cities.dadu) S.world.cities.dadu.own = 'neutral';
      return { branch: 'main', endgame: true };
    },
    fallback() {
      return { branch: 'else', skipModal: true, loyalPathOpen: true };
    },
  },
});

export const EVENT_IDS = Object.freeze(Object.keys(EVENT_RULES));

// จังหวะที่ 1: ข่าวลืออีเวนท์ใหญ่ท้ายฤดู t
export function getDueRumors(S, eventsData = null, t = seasonIndex(S)) {
  const due = [];
  for (const rule of Object.values(EVENT_RULES)) {
    const data = eventsData?.find(e => e.id === rule.id) || null;
    const rumorAt = data ? eventRumorSeasonIndex(data) : eventRumorSeasonIndex(rule);
    if (rumorAt !== t) continue;
    if (S.events.fired[rule.id]) continue;
    due.push({
      id: rule.id,
      text: data?.rumor?.text || '',
      eventT: eventSeasonIndex(rule),
    });
    if (!S.events.rumorsShown.includes(rule.id)) {
      S.events.rumorsShown.push(rule.id);
    }
  }
  return due;
}

// จังหวะที่ 2: อีเวนท์ใหญ่เกิดจริงตอนต้นฤดู t (ก่อนวิกฤตเสมอ)
export function triggerSeasonEvent(S, eventsData = null) {
  const t = seasonIndex(S);
  for (const rule of Object.values(EVENT_RULES)) {
    if (eventSeasonIndex(rule) !== t) continue;
    if (S.events.fired[rule.id]) continue;

    const ok = Boolean(rule.needs(S));
    const outcome = ok ? rule.apply(S) : rule.fallback(S);
    const branch = outcome?.branch || (ok ? 'main' : 'else');
    S.events.fired[rule.id] = { t, branch };

    const data = eventsData?.find(e => e.id === rule.id) || null;
    addLog(S, 'event', { id: rule.id, title: data?.title || rule.id, branch });

    if (outcome?.skipModal) {
      return { fired: rule.id, branch, modal: null, outcome };
    }

    const title = data?.title || rule.id;
    const text = branch === 'main' ? (data?.text || '') : (data?.else || data?.text || '');
    const minModalTier = rule.minModalTier ?? 1;
    if ((S.tier || 1) < minModalTier) {
      S.local.pendingWorldDispatches ||= [];
      S.local.pendingWorldDispatches.push({
        id: rule.id,
        y: rule.y,
        m: rule.m,
        season: rule.season,
        title,
        text,
      });
      addLog(S, 'world-dispatch', { id: rule.id, title });
      return { fired: rule.id, branch, modal: null, dispatched: true, outcome };
    }

    const modal = {
      id: rule.id,
      branch,
      y: rule.y,
      m: rule.m,
      season: rule.season,
      title,
      text,
      picture: data?.picture || null,
      picture_first: data?.picture_first || null,
      sound: data?.sound || 'gong',
      changes: branch === 'main' ? (data?.changes || []) : (data?.else ? [data.else] : []),
    };
    S.events.activeModal = modal;
    return { fired: rule.id, branch, modal, outcome };
  }
  return null;
}

export function acknowledgeEventModal(S) {
  S.events.activeModal = null;
}

// ช่วยแผนที่ส่งเจ้าของเมืองทับ (ธงเทียนหวานก่อนปี 1360 ตาม START-HERE.md ข้อ 20)
export function worldCityOwners(S) {
  const out = {};
  const t = seasonIndex(S);
  for (const [id, city] of Object.entries(S.world.cities)) {
    if (city.own === 'han' && t < 37 && !S.events.fired.chen) {
      out[id] = 'tianwan';
    } else {
      out[id] = city.own;
    }
  }
  return out;
}
