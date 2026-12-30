// PRNG แบบกำหนดผลจาก seed (Mulberry32 ตรงกับ game-kit/js/rules.js) และตัวช่วยสุ่มไม่ซ้ำ

export function mulberry32(seed) {
  let a = seed | 0;
  return function next() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ตรงกับ r01(S, k) ใน game-kit/design/fort-sim.js
export function r01(seed, done, k) {
  return mulberry32(seed * 101 + done * 17 + k)();
}

export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pickOne(rng, list) {
  if (!list || list.length === 0) return undefined;
  return list[Math.floor(rng() * list.length)];
}

// สุ่มจาก list โดยหลีกเลี่ยง lastKey ถ้ามีทางเลือกอื่น
export function pickNotSame(rng, list, lastKey, getKey = x => x) {
  if (!list || list.length === 0) return undefined;
  if (list.length === 1) return list[0];
  const filtered = lastKey == null ? list : list.filter(x => getKey(x) !== lastKey);
  const pool = filtered.length > 0 ? filtered : list;
  return pool[Math.floor(rng() * pool.length)];
}

export function pickUnique(rng, list, count) {
  const copy = [...list];
  const out = [];
  const limit = Math.min(count, copy.length);
  for (let i = 0; i < limit; i++) {
    const idx = Math.floor(rng() * copy.length);
    out.push(copy.splice(idx, 1)[0]);
  }
  return out;
}
