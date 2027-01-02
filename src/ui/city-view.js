// ภาพเมืองขั้น 1-2 (Scenes.city), หมุดเรื่องค้างไม่เกิน 5 หมุดไม่ซ้อนกัน, และเพลงตามฤดู

import { FORT, getPrimaryMissionSummary, matters, SEASON_KEYS } from '../engine/index.js';
import { formatEntry } from '../content/loader.js';
import { icon, sliceSvg } from './assets.js';
import { AMBIENCE_CONFIG, computeAmbienceMix } from './audio.js';

// พิกัดหมุดบนผืน 390x480 และไอคอนจาก catalog.json (เว้นระยะขอบซ้าย/ขวาเพื่อไม่ให้ล้นที่ 360px)
export const PIN_MAP = Object.freeze({
  refugee: [195, 396, 'people'],
  'two-envoys': [195, 390, 'diplomacy'],
  gap: [78, 304, 'rice'],
  draft: [195, 224, 'edict'],
  quota: [195, 224, 'edict'],
  canal: [286, 414, 'drought'],
  uncovered: [286, 414, 'drought'],
  camp: [145, 146, 'war'],
  'raid-soon': [145, 146, 'war'],
  'wave-foe': [256, 152, 'angry'],
  cap: [298, 286, 'b_granary'],
  tents: [302, 224, 'worry'],
  cold: [82, 206, 'wood'],
  slow: [274, 348, 'build'],
  idle: [182, 342, 'person'],
  land: [92, 420, 'hungry'],
  wage: [195, 284, 'coin'],
  'army-rice': [288, 336, 'rice'],
  'no-wall': [132, 366, 'b_wall'],
  'bad-arms': [242, 356, 'weapon'],
  'tax-flee': [78, 362, 'tax'],
  'rebel-ask': [166, 220, 'letter'],
  'rebel-angry': [166, 180, 'fire'],
  'court-angry': [195, 224, 'angry'],
  'both-paid': [195, 260, 'book'],
  restless: [304, 340, 'alert'],
  unguarded: [304, 290, 'map'],
  'ask-guard': [304, 290, 'defend'],
  'ask-rice': [296, 384, 'rice'],
  proud: [298, 198, 'b_wall'],
  'fort-list': [195, 310, 'star'],
  'first-officer': [162, 318, 'army'],
});

export function renderCityScene(S) {
  const queued = k => S.home.queue.some(x => x.k === k);
  const b = S.home.built;
  const add = [];

  if (b.tower || queued('tower')) add.push([32, 384, b.tower ? 'lookout' : 'tower_site']);
  if (b.granary || queued('granary')) add.push([238, 312, b.granary ? 'granary' : 'site']);
  if (b.smith || queued('smith')) add.push([232, 366, b.smith ? 'smith' : 'site']);
  if (b.canal || queued('canal') || b.canal2) add.push([224, 404, b.canal || b.canal2 ? 'canal' : 'cart', 0.7]);

  // ขั้นป้อม (tier >= 2): ใช้ Scenes.city(2) และวาง rack, target, smith, lookout ผ่าน opt.add ตามคำเตือนใน PLAN.md
  if (S.tier >= 2 || b.barracks) {
    add.push([186, 360, 'rack'], [208, 372, 'target']);
  }

  const come = S.local.crowd && !S.crisis ? Math.max(0, S.local.crowd - S.local.refused) : 0;
  const hutCount = Math.min(5, Math.ceil((S.home.tents || come) / 60));
  [
    [272, 292],
    [250, 268],
    [216, 262],
    [276, 326],
    [30, 330],
  ]
    .slice(0, hutCount)
    .forEach(p => add.push([...p, S.home.tents > 0 ? 'shack' : 'hut']));

  if (S.local.lastRaid && !S.local.lastRaid.win && S.q === 3) {
    add.push([88, 318, 'smoke'], [190, 330, 'smoke']);
  }

  const cityTier = S.tier >= 3 || S.player?.rank === 'r3' ? 3 : S.tier >= 2 ? 2 : 1;
  const wallState =
    b.fence || b.earthwall
      ? 'done'
      : queued('fence') || queued('earthwall')
        ? 'site'
        : 'none';

  return globalThis.Scenes.city(cityTier, SEASON_KEYS[S.q], {
    state: { wall: wallState },
    add,
  }).svg;
}

function pinSpec(m) {
  if (m?.isChoice) {
    const pos = Array.isArray(m.pos) ? m.pos : [195, 290];
    return [pos[0], pos[1], m.icon || 'star'];
  }
  return PIN_MAP[m?.on] || null;
}

// คัดหมุดไม่เกิน 5 หมุดและตรวจกรอบสี่เหลี่ยมไม่ให้ทับซ้อนกันบนจอ 360px
export function visiblePins(S) {
  const list = matters(S);
  const picked = [];
  for (const m of list) {
    const p = pinSpec(m);
    if (!p) continue;
    const tooClose = picked.some(other => {
      const q = pinSpec(other);
      return q && Math.abs(p[0] - q[0]) < 88 && Math.abs(p[1] - q[1]) < 66;
    });
    if (tooClose) continue;
    picked.push(m);
    if (picked.length >= 5) break;
  }
  return picked;
}

export function renderCityView(S, bundle) {
  const pins = visiblePins(S);
  const pinsHtml = pins
    .map(m => {
      const p = pinSpec(m);
      if (m.isChoice) {
        return `<button type="button" class="pin choice-pin${m.hot ? ' now' : ''}" data-choice-open="${m.instanceId}" style="left:${(p[0] / 3.9).toFixed(2)}%;top:${(p[1] / 4.8).toFixed(2)}%"><i>${icon(p[2], 22)}</i><span>${m.pin || 'เรื่องรอตัดสิน'}</span></button>`;
      }
      const entry = formatEntry(bundle, m.isCrisis ? 'crisis' : 'matter', m.on, m.v, { year: S.year });
      const label = entry?.pin || m.on;
      return `<button type="button" class="pin${m.hot ? ' now' : ''}" data-matter="${m.on}" style="left:${(p[0] / 3.9).toFixed(2)}%;top:${(p[1] / 4.8).toFixed(2)}%"><i>${icon(p[2], 22)}</i><span>${label}</span></button>`;
    })
    .join('');

  const flagId = S.diplomacy.lord || 'us';
  const joinedCount = S.local.villages.filter(v => v.in).length;
  const openCount = S.local.villages.filter(v => v.in && v.guard < 1).length;
  const tierName = S.tier >= 3 || S.player?.rank === 'r3' ? 'เขตอำเภอ' : S.tier >= 2 ? 'ป้อม' : 'หมู่บ้าน';
  const stageBadge =
    S.year >= 1352
      ? `${tierName} · หมู่บ้าน ${joinedCount}/5${openCount ? ` · โล่ง ${openCount}` : ''}`
      : tierName;
  const mission = getPrimaryMissionSummary(S);
  const missionChipHtml = mission
    ? `<button type="button" class="mission-chip${mission.claimable ? ' ready' : ''}" id="btn-mission-chip" aria-label="เปิดดูภารกิจ">
         ${icon('star', 16)}
         <span>${mission.label}</span>
       </button>`
    : '';
  return `
    <div class="city-area">
      <div class="city-flag" aria-hidden="true">
        <span data-flag="${flagId}" data-flag-size="28"></span>
        <span>${stageBadge}</span>
      </div>
      ${missionChipHtml}
      <div class="city-fit">
        ${sliceSvg(renderCityScene(S))}
        ${pinsHtml}
      </div>
    </div>
  `;
}

export function syncSeasonMusic(S, opts = {}) {
  if (!globalThis.Sound) return;
  const ambMix = computeAmbienceMix(S, opts);
  globalThis.Sound.ambients?.(ambMix, { fadeSec: AMBIENCE_CONFIG.seasonCrossfadeSec });

  if (!S) {
    globalThis.Sound.music('title');
    return;
  }
  const atMilestoneStop = S.done >= FORT.act1Seasons && !S.sandbox?.continued;
  if (S.stats?.over || atMilestoneStop) {
    const won = !S.stats?.over && Boolean(S.stats?.closeWin);
    globalThis.Sound.music(won ? 'glory' : 'sorrow');
    return;
  }
  if (S.turnPhase === 'end-battles' || S.turnPhase === 'close-battle' || S.activeBattle) {
    globalThis.Sound.music(S.activeBattle?.where === 'close' ? 'boss' : 'battle');
    return;
  }
  globalThis.Sound.music(S.q === 3 ? 'winter' : 'city');
}
