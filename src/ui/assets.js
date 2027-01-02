// ตัวเรียกภาพและธงโบก 4 เฟรมจาก game-kit (ห้ามวาดภาพใหม่ถ้ามีใน catalog.json)
import { ETHNICITIES, playerAgeStage, playerLookForContext } from '../engine/index.js';

export const RANK_LABELS = Object.freeze({
  r0: 'ก่อนรับตำแหน่ง',
  r1: 'นายด่าน',
  r2: 'นายตำบล',
  r3: 'นายอำเภอ',
  r4: 'เจ้าเมือง',
  l5: 'ข้าหลวง',
  l6: 'ผู้ว่ามณฑล',
  l7: 'อ๋องพระราชทาน',
  l8: 'อัครเสนาบดี',
  b5: 'จอมทัพ',
  b6: 'เจ้าก๊ก',
  b7: 'อ๋องตั้งตนเอง',
  b8: 'ฮ่องเต้',
  war1: 'ชุดศึก',
  war2: 'ชุดศึกขุนพล',
  prison: 'นักโทษ',
  hermit: 'ปลีกวิเวก',
});

export const ETHNICITY_OPTIONS = Object.freeze(Object.values(ETHNICITIES));

export const GENDER_OPTIONS = Object.freeze([
  { id: 'm', th: 'ชาย' },
  { id: 'f', th: 'หญิง' },
]);

export const PLAYER_PRESETS = Object.freeze([
  { id: 'hans-m', th: 'ฮั่นใต้ ชาย', ethnicity: 'hans', gender: 'm' },
  { id: 'hans-f', th: 'ฮั่นใต้ หญิง', ethnicity: 'hans', gender: 'f' },
  { id: 'hann-m', th: 'ฮั่นเหนือ ชาย', ethnicity: 'hann', gender: 'm' },
  { id: 'hann-f', th: 'ฮั่นเหนือ หญิง', ethnicity: 'hann', gender: 'f' },
  { id: 'semu-m', th: 'เซ่อมู่ ชาย', ethnicity: 'semu', gender: 'm' },
  { id: 'semu-f', th: 'เซ่อมู่ หญิง', ethnicity: 'semu', gender: 'f' },
  { id: 'mong-m', th: 'มองโกล ชาย', ethnicity: 'mong', gender: 'm' },
  { id: 'mong-f', th: 'มองโกล หญิง', ethnicity: 'mong', gender: 'f' },
]);

const NPC_JOB_OVERRIDES = Object.freeze({
  clerk: 'เสมียนประจำด่าน',
});

export function rankTitle(rankId) {
  return RANK_LABELS[rankId] || 'นายด่าน';
}

export function prefersReducedMotion() {
  return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

export function icon(id, size = 24) {
  return globalThis.UI.icon(id, size);
}

export function sliceSvg(svg, align = 'xMidYMid slice') {
  if (!svg) return '';
  return svg.replace('<svg ', `<svg preserveAspectRatio="${align}" `);
}

// แปลงรหัสภาพ story:<id> / big:<id> / room:<id> เป็น SVG จาก game-kit
export function picture(ref, gender = 'm') {
  if (!ref) return '';
  const [group, key] = String(ref).split(':');
  if (group === 'story') return globalThis.UI.event(key, gender);
  if (group === 'big') return globalThis.Scenes.event(key);
  if (group === 'room') return globalThis.Scenes.room(key);
  return '';
}

// จัดกรอบภาพในโมดัล: ภาพ big:* (390x480) ยึดขอบล่าง (xMidYMax slice) เพื่อไม่ให้โดนตัดเหลือแต่ท้องฟ้า
export function modalPictureSvg(ref, gender = 'm') {
  if (!ref) return '';
  const svg = picture(ref, gender);
  if (!svg) return '';
  const isTallBig = String(ref).startsWith('big:');
  return sliceSvg(svg, isTallBig ? 'xMidYMax slice' : 'xMidYMid slice');
}

export function playerPortrait(S, expr = 'neutral', opts = {}) {
  const faceSpec = globalThis.Faces.player({
    face: S.player.face || 'hans-m',
    look: opts.look || playerLookForContext(S, Boolean(opts.inBattle)),
    stage: playerAgeStage(S.player.age || 24),
    scars: S.player.scars || [],
    expr,
  });
  return globalThis.Faces.draw(faceSpec);
}

export function previewPlayerPortrait({ face = 'hans-m', look = 'r1', stage = 0, expr = 'neutral', scars = [] } = {}) {
  const faceSpec = globalThis.Faces.player({ face, look, stage, expr, scars });
  return globalThis.Faces.draw(faceSpec);
}

export function npcPortrait(role, seed, expr = 'neutral') {
  const generated = globalThis.Faces.gen(role, seed, { expr });
  return {
    ...generated,
    job: NPC_JOB_OVERRIDES[role] || generated.job,
    svg: globalThis.Faces.draw(generated.face),
  };
}

let silhouetteUid = 0;

// พอร์ตเทรตขุนศึกประวัติศาสตร์จาก Faces.HISTORY (ถ้ายังไม่พบตัว: วาดรูปจริงแล้วลงสีดำทึบทั้งตัวในกรอบเหล็กหม่น)
export function historicalPortrait(id, { undiscovered = false } = {}) {
  const F = globalThis.Faces;
  const entry = F?.HISTORY?.[id];
  if (!entry || !entry.f) return '';
  if (!undiscovered) {
    return F.draw(entry.f);
  }
  const bare = F.kit.portrait(entry.f, { bare: true });
  const clipId = `sil-niche-${++silhouetteUid}`;
  const inkSilhouette = bare
    .replace(/fill="(?!none")[^"]*"/g, 'fill="#14100d"')
    .replace(/stroke="(?!none")[^"]*"/g, 'stroke="#14100d"');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300" width="240" height="300" role="img" aria-label="ขุนศึกที่ยังไม่พบตัว">
    <rect x="3" y="3" width="234" height="294" fill="#59534b" stroke="#1c1612" stroke-width="5"/>
    <path d="M8 8H232L8 292z" fill="#70695f"/>
    <rect x="12" y="12" width="216" height="276" fill="none" stroke="#1c1612" stroke-width="2" opacity="0.45"/>
    <circle cx="24" cy="24" r="4" fill="#3a352f" stroke="#1c1612" stroke-width="1.8"/>
    <circle cx="216" cy="24" r="4" fill="#3a352f" stroke="#1c1612" stroke-width="1.8"/>
    <defs><clipPath id="${clipId}"><path d="M22 0H218V280H22z"/></clipPath></defs>
    <path d="M22 280V104Q22 28 120 28Q218 28 218 104V280z" fill="#2c2620" stroke="#1c1612" stroke-width="3.2"/>
    <path d="M34 274V112Q34 46 120 46Q206 46 206 112V274z" fill="#383028"/>
    <g clip-path="url(#${clipId})">${inkSilhouette}</g>
  </svg>`;
}

const FLAG_ALIASES = Object.freeze({
  rebel: 'song',
});

export function flagSvg(id, frame = 0, size = 40) {
  const key = FLAG_ALIASES[id] || id || 'us';
  try {
    return globalThis.UI.flag(key, frame % 4, size);
  } catch {
    return globalThis.UI.flag('us', frame % 4, size);
  }
}

// ธงโบก 4 เฟรม สลับทุก 190ms และหยุดนิ่งเมื่อผู้เล่นตั้งลดการเคลื่อนไหว (KIT.md ข้อ 5)
let flagTimer = null;
let flagFrame = 0;

export function startFlagLoop(rootEl) {
  stopFlagLoop();
  const renderFlags = () => {
    const nodes = rootEl.querySelectorAll('[data-flag]');
    nodes.forEach(node => {
      const id = node.dataset.flag;
      const size = Number(node.dataset.flagSize) || 40;
      node.innerHTML = flagSvg(id, flagFrame, size);
    });
  };
  renderFlags();
  if (prefersReducedMotion()) return;
  flagTimer = setInterval(() => {
    flagFrame = (flagFrame + 1) % 4;
    renderFlags();
  }, 190);
}

export function stopFlagLoop() {
  if (flagTimer) {
    clearInterval(flagTimer);
    flagTimer = null;
  }
}
