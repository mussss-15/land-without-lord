// ตัวเรียกภาพและธงโบก 4 เฟรมจาก game-kit (ห้ามวาดภาพใหม่ถ้ามีใน catalog.json)

const RANK_LABELS = Object.freeze({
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

export function playerPortrait(S, expr = 'neutral') {
  const faceSpec = globalThis.Faces.player({
    face: S.player.face || 'hans-m',
    look: S.player.rank || 'r1',
    expr,
  });
  return globalThis.Faces.draw(faceSpec);
}

export function npcPortrait(role, seed, expr = 'neutral') {
  const generated = globalThis.Faces.gen(role, seed, { expr });
  return {
    ...generated,
    svg: globalThis.Faces.draw(generated.face),
  };
}

export function flagSvg(id, frame = 0, size = 40) {
  return globalThis.UI.flag(id, frame % 4, size);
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
