// ระบบเสียงเพลง + เสียงบรรยากาศหลายชั้น (Web Audio API) — แยกนอก game-kit/ โดยไม่แก้ไฟล์เดิม
// - เพลงใหม่ 7 แทร็กใน ./audio/music/ + บาลานซ์เริ่มต้นต่อเพลง + Low-Pass 6000 Hz (city/winter) + Soft Compressor + พัก 20–60 วิ
// - เสียงบรรยากาศ 9 ไฟล์ใน ./audio/ambience/ (spring, summer, autumn, winter, water, wind, fire, rain, crowd[เก็บไว้ยังไม่เปิด])
// - เล่นพร้อมกันไม่เกิน 3 ชั้น, วนลูปแบบซ้อน 2 ตัว crossfade 1.5 วิ, เปลี่ยนฤดู crossfade 3 วิ, โหลดเฉพาะไฟล์ที่ใช้หลังแตะจอครั้งแรก

import { FORT, people, SEASON_KEYS } from '../engine/index.js';

export const AUDIO_STORAGE_KEY = 'lwl-audio-v1';

export const CUSTOM_MUSIC_IDS = Object.freeze([
  'city',
  'winter',
  'title',
  'battle',
  'boss',
  'glory',
  'sorrow',
]);

export const CUSTOM_AMBIENCE_IDS = Object.freeze([
  'spring',
  'summer',
  'autumn',
  'winter',
  'water',
  'wind',
  'fire',
  'rain',
  'crowd',
]);

export const AMBIENCE_CONFIG = Object.freeze({
  baseGain: 0.28,
  seasonCrossfadeSec: 3.0,
  loopCrossfadeSec: 1.5,
  mapWaterRatio: 0.35, // หน้าแผนที่เปิด water คลอที่ 35% ของเสียงฤดู
  rainSeasonRatio: 0.3, // ฝนตกลดเสียงฤดูเหลือ 30%
  crowdMaxRatio: 0.4, // สเกล crowd สูงสุดไม่เกิน 40% (พร้อมใช้ในอนาคต)
  enableCrowd: false, // ปิด crowd ชั่วคราวตามที่ขอ (เก็บไฟล์ crowd.mp3 ไว้ไม่ลบ)
  maxLayers: 3, // เล่นพร้อมกันไม่เกิน 3 เสียง
});

// ค่าสมดุลเริ่มต้นของแต่ละเพลง (gain), ความถี่ low-pass (Hz), fade (วินาที), และช่วงพักสุ่มหลังจบเพลง (วินาที)
export const TRACK_PROFILES = Object.freeze({
  city: Object.freeze({ gain: 0.2, lowpassHz: 6000, fadeIn: 3.0, fadeOut: 2.5, gapMin: 20, gapMax: 60 }),
  winter: Object.freeze({ gain: 0.4, lowpassHz: 6000, fadeIn: 3.0, fadeOut: 2.5, gapMin: 20, gapMax: 60 }),
  title: Object.freeze({ gain: 0.45, lowpassHz: 14000, fadeIn: 2.4, fadeOut: 2.5, gapMin: 20, gapMax: 45 }),
  battle: Object.freeze({ gain: 0.5, lowpassHz: 18000, fadeIn: 1.2, fadeOut: 1.5, gapMin: 0, gapMax: 0 }),
  boss: Object.freeze({ gain: 0.5, lowpassHz: 18000, fadeIn: 1.2, fadeOut: 1.5, gapMin: 0, gapMax: 0 }),
  glory: Object.freeze({ gain: 0.5, lowpassHz: 16000, fadeIn: 2.0, fadeOut: 2.5, gapMin: 15, gapMax: 30 }),
  sorrow: Object.freeze({ gain: 0.4, lowpassHz: 8000, fadeIn: 2.5, fadeOut: 2.5, gapMin: 20, gapMax: 45 }),
  court: Object.freeze({ gain: 0.35, lowpassHz: 10000, fadeIn: 2.5, fadeOut: 2.5, gapMin: 20, gapMax: 50 }),
  map: Object.freeze({ gain: 0.35, lowpassHz: 10000, fadeIn: 2.5, fadeOut: 2.5, gapMin: 20, gapMax: 50 }),
  feast: Object.freeze({ gain: 0.4, lowpassHz: 14000, fadeIn: 2.0, fadeOut: 2.5, gapMin: 15, gapMax: 35 }),
});

const DEFAULT_PROFILE = Object.freeze({
  gain: 0.35,
  lowpassHz: 12000,
  fadeIn: 2.5,
  fadeOut: 2.0,
  gapMin: 20,
  gapMax: 45,
});

export function getTrackProfile(id) {
  return TRACK_PROFILES[id] || DEFAULT_PROFILE;
}

export function resolveMusicUrl(id) {
  return CUSTOM_MUSIC_IDS.includes(id)
    ? `./audio/music/${id}.mp3`
    : `./game-kit/audio/music/${id}.mp3`;
}

export function resolveAmbienceUrl(id) {
  return CUSTOM_AMBIENCE_IDS.includes(id)
    ? `./audio/ambience/${id}.mp3`
    : `./game-kit/audio/sfx/${id}.mp3`;
}

export function resolveSfxUrl(id) {
  return `./game-kit/audio/sfx/${id}.mp3`;
}

// คำนวณสัดส่วน crowd ตามจำนวนคนในหมู่บ้าน (สูงสุดไม่เกิน 40% — เก็บไว้พร้อมเปิดเมื่อมีแอนิเมชันชาวบ้าน)
export function crowdRatioForPop(pop) {
  const ratio = Math.max(0, (Number(pop || 0) - 600) / 1900) * AMBIENCE_CONFIG.crowdMaxRatio;
  return Math.min(AMBIENCE_CONFIG.crowdMaxRatio, ratio);
}

// คำนวณชั้นเสียงบรรยากาศที่ควรเปิดในแต่ละจังหวะ (คืนเป็น object { [id]: volume } ไม่เกิน 3 ชั้น)
export function computeAmbienceMix(S, opts = {}) {
  const base = AMBIENCE_CONFIG.baseGain;
  const enableCrowd = opts.enableCrowd ?? AMBIENCE_CONFIG.enableCrowd;
  const layers = {};

  // หน้าล็อบบี้ / เปิดเกม
  if (!S) {
    return { wind: Number((base * 0.65).toFixed(4)) };
  }

  // หน้าจบองก์ 1
  if (S.stats?.over || S.done >= FORT.act1Seasons) {
    const won = !S.stats?.over && Boolean(S.stats?.closeWin);
    return won
      ? { spring: Number((base * 0.85).toFixed(4)) }
      : { wind: Number((base * 0.9).toFixed(4)) };
  }

  const seasonKey = SEASON_KEYS[S.q] || 'spring';
  const ab = S.activeBattle;
  const isRaining = Boolean(opts.rain || ab?.engine?.rain || S.world?.weather === 'rain');
  const isBurned = Boolean(
    opts.fire ||
      (!ab && S.q === 3 && S.local?.lastRaid && !S.local.lastRaid.win) ||
      (ab && ['village', 'rampart', 'siege1', 'stockade'].includes(ab.field)),
  );
  const isWaterField = Boolean(ab && ['river', 'lake', 'marsh'].includes(ab.field));

  // กรณีไฟไหม้หรือเพิ่งโดนปล้น (หรือศึกในหมู่บ้าน/กำแพง): ใช้ fire + wind
  if (isBurned) {
    layers.fire = Number((base * 0.95).toFixed(4));
    layers.wind = Number((base * 0.75).toFixed(4));
    if (isRaining) {
      layers.rain = Number((base * 0.9).toFixed(4));
    } else if (opts.mapOpen && !ab) {
      layers.water = Number((base * AMBIENCE_CONFIG.mapWaterRatio).toFixed(4));
    }
    return capLayers(layers, AMBIENCE_CONFIG.maxLayers);
  }

  // ศึกนอกเมือง (ป่า/ทุ่ง/แม่น้ำ)
  if (ab) {
    if (isRaining) {
      layers.rain = Number((base * 0.95).toFixed(4));
      layers[seasonKey] = Number((base * AMBIENCE_CONFIG.rainSeasonRatio).toFixed(4));
    } else {
      layers.wind = Number((base * 0.7).toFixed(4));
      layers[seasonKey] = Number((base * 0.65).toFixed(4));
    }
    if (isWaterField) {
      layers.water = Number((base * 0.6).toFixed(4));
    }
    return capLayers(layers, AMBIENCE_CONFIG.maxLayers);
  }

  // หน้าเมืองปกติ: เสียงประจำฤดูปัจจุบัน (spring / summer / autumn / winter)
  const seasonVol = isRaining ? base * AMBIENCE_CONFIG.rainSeasonRatio : base;
  layers[seasonKey] = Number(seasonVol.toFixed(4));

  // ฝนตก: เปิด rain และลดเสียงฤดูเหลือ 30%
  if (isRaining) {
    layers.rain = Number(base.toFixed(4));
  }

  // หน้าแผนที่: เปิด water คลอที่ 35% ของเสียงฤดู
  if (opts.mapOpen) {
    layers.water = Number((seasonVol * AMBIENCE_CONFIG.mapWaterRatio).toFixed(4));
  }

  // crowd: เก็บตรรกะสเกลไม่เกิน 40% ไว้พร้อมใช้ (ปิดอยู่ตาม AMBIENCE_CONFIG.enableCrowd = false)
  if (enableCrowd) {
    const cr = crowdRatioForPop(people(S));
    if (cr > 0.01) {
      layers.crowd = Number((base * cr).toFixed(4));
    }
  }

  return capLayers(layers, AMBIENCE_CONFIG.maxLayers);
}

// จำกัดชั้นเสียงบรรยากาศพร้อมกันไม่เกิน maxLayers (3 เสียง) โดยเก็บชั้นที่สำคัญ/ดังสุดไว้
export function capLayers(layers, maxLayers = AMBIENCE_CONFIG.maxLayers) {
  const entries = Object.entries(layers).filter(([, v]) => Number.isFinite(v) && v > 0.0005);
  if (entries.length <= maxLayers) return Object.fromEntries(entries);
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, maxLayers));
}

export function installAudioEngine() {
  if (typeof window === 'undefined') return null;

  // หยุดตัวเล่นเดิมจาก game-kit (ถ้ามี) โดยไม่แก้ไฟล์ใน game-kit/
  try {
    window.Sound?.stop?.();
  } catch {
    // ignore
  }

  let ctx = null;
  let gMusicMaster = null;
  let gSfxMaster = null;
  let gAmbMaster = null;
  let musicFilter = null;
  let musicComp = null;
  let ambFilter = null;

  let curMusic = null;
  let wantMusic = null;

  // แผนที่ชั้นเสียงบรรยากาศที่กำลังเล่นอยู่: { [id]: AmbLayerSession }
  const activeAmb = new Map();
  let wantAmbMap = null;
  let wantAmbFade = AMBIENCE_CONFIG.seasonCrossfadeSec;

  const bufCache = {};
  const lastSfxAt = {};
  const vol = { music: 1.0, sfx: 0.9, mute: false };

  try {
    const saved = JSON.parse(localStorage.getItem(AUDIO_STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (Number.isFinite(saved.music)) vol.music = Math.max(0, Math.min(1, saved.music));
      if (Number.isFinite(saved.sfx)) vol.sfx = Math.max(0, Math.min(1, saved.sfx));
      if (typeof saved.mute === 'boolean') vol.mute = saved.mute;
    }
  } catch {
    // ignore storage errors
  }

  function persistVol() {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(vol));
    } catch {
      // ignore storage errors
    }
  }

  function applyMasterGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const mGain = vol.mute ? 0 : Math.pow(Math.max(0, Math.min(1, vol.music)), 1.4);
    const sGain = vol.mute ? 0 : Math.max(0, Math.min(1, vol.sfx));
    gMusicMaster.gain.setTargetAtTime(mGain, now, 0.06);
    gSfxMaster.gain.setTargetAtTime(sGain, now, 0.03);
    gAmbMaster.gain.setTargetAtTime(sGain, now, 0.12);
  }

  function ensureContext() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();

    // Music bus: trackGain -> Low-Pass Filter -> Soft Compressor -> Master Music Gain -> Destination
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 6000;
    musicFilter.Q.value = 0.7;

    musicComp = ctx.createDynamicsCompressor();
    musicComp.threshold.value = -14;
    musicComp.knee.value = 18;
    musicComp.ratio.value = 3;
    musicComp.attack.value = 0.015;
    musicComp.release.value = 0.22;

    gMusicMaster = ctx.createGain();
    gMusicMaster.gain.value = 0;

    musicFilter.connect(musicComp).connect(gMusicMaster).connect(ctx.destination);

    // Ambience bus: layerMasterGain -> Gentle Low-Pass (10000 Hz) -> Master Ambience Gain -> Destination
    ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = 10000;
    ambFilter.Q.value = 0.6;

    gAmbMaster = ctx.createGain();
    gAmbMaster.gain.value = 0;

    ambFilter.connect(gAmbMaster).connect(ctx.destination);

    // SFX bus
    gSfxMaster = ctx.createGain();
    gSfxMaster.gain.value = 0;
    gSfxMaster.connect(ctx.destination);

    applyMasterGains();
    return true;
  }

  // โหลดเฉพาะไฟล์ที่ถูกเรียกใช้จริงเท่านั้น (lazy load + cache)
  function loadBuffer(url) {
    if (!bufCache[url]) {
      bufCache[url] = fetch(url)
        .then(r => {
          if (!r.ok) throw new Error(`โหลดเสียงไม่ได้: ${url} (${r.status})`);
          return r.arrayBuffer();
        })
        .then(ab => ctx.decodeAudioData(ab))
        .catch(err => {
          delete bufCache[url];
          throw err;
        });
    }
    return bufCache[url];
  }

  function fadeOutMusicSession(session, sec = 1.0) {
    if (!session) return;
    session.off = true;
    clearTimeout(session.tm);
    session.tm = null;
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.15, sec);
    for (const node of session.nodes) {
      try {
        node.g.gain.cancelScheduledValues(now);
        node.g.gain.setValueAtTime(Math.max(0.0001, node.g.gain.value), now);
        node.g.gain.linearRampToValueAtTime(0.0001, now + dur);
        node.s.stop(now + dur + 0.08);
      } catch {
        // already stopped
      }
    }
    session.nodes = [];
  }

  function playMusicPass(session, buffer, profile) {
    if (session.off || !ctx) return;
    if (ctx.state !== 'running') {
      session.tm = setTimeout(() => playMusicPass(session, buffer, profile), 1000);
      return;
    }

    const now = ctx.currentTime + 0.05;
    const dur = Math.max(4, buffer.duration);
    const fadeIn = Math.min(profile.fadeIn, dur * 0.3);
    const fadeOut = Math.min(profile.fadeOut, dur * 0.3);
    const targetGain = Math.max(0.001, profile.gain);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(targetGain, now + fadeIn);

    const fadeOutStart = now + Math.max(fadeIn + 0.2, dur - fadeOut);
    g.gain.setValueAtTime(targetGain, fadeOutStart);
    g.gain.linearRampToValueAtTime(0.0001, now + dur);

    src.connect(g).connect(musicFilter);
    src.start(now);
    src.stop(now + dur + 0.06);

    const entry = { s: src, g };
    session.nodes.push(entry);

    src.onended = () => {
      session.nodes = session.nodes.filter(x => x !== entry);
    };

    if (profile.gapMax > 0) {
      // พักเงียบสุ่ม 20–60 วิ ให้เหลือแต่เสียงบรรยากาศ แล้วค่อย fade in กลับ 3 วิ
      const gapSec = profile.gapMin + Math.random() * Math.max(0, profile.gapMax - profile.gapMin);
      session.tm = setTimeout(() => {
        playMusicPass(session, buffer, profile);
      }, Math.round((dur + gapSec) * 1000));
    } else {
      // โหมดรบต่อเนื่อง (battle / boss): ครอสเฟดก่อนจบไม่ขาดช่วง
      const nextDelaySec = Math.max(2, dur - Math.min(1.6, fadeOut));
      session.tm = setTimeout(() => {
        playMusicPass(session, buffer, profile);
      }, Math.round(nextDelaySec * 1000));
    }
  }

  // ---------- วนลูปเสียงบรรยากาศแบบซ้อน 2 ตัว crossfade 1.5 วินาที ----------
  function stopAmbLayer(layer, fadeSec = AMBIENCE_CONFIG.seasonCrossfadeSec) {
    if (!layer || layer.off) return;
    layer.off = true;
    clearTimeout(layer.tm);
    layer.tm = null;
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.2, fadeSec);
    try {
      layer.master.gain.cancelScheduledValues(now);
      layer.master.gain.setValueAtTime(Math.max(0.0001, layer.master.gain.value), now);
      layer.master.gain.linearRampToValueAtTime(0.0001, now + dur);
    } catch {
      // ignore
    }

    const voices = layer.voices.slice();
    layer.voices = [];
    setTimeout(() => {
      for (const v of voices) {
        try {
          v.s.stop();
        } catch {
          // ignore
        }
      }
      try {
        layer.master.disconnect();
      } catch {
        // ignore
      }
    }, Math.round((dur + 0.15) * 1000));
  }

  function scheduleAmbVoice(layer, buffer, isFirst = false) {
    if (layer.off || !ctx) return;
    if (ctx.state !== 'running') {
      layer.tm = setTimeout(() => scheduleAmbVoice(layer, buffer, isFirst), 600);
      return;
    }

    const dur = Math.max(2, buffer.duration);
    const xfade = Math.min(AMBIENCE_CONFIG.loopCrossfadeSec, dur * 0.35);
    const now = ctx.currentTime + 0.04;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const vg = ctx.createGain();
    if (isFirst) {
      // รอบแรกให้ layer.master เป็นตัวคุม fade-in 3 วิ ส่วน voice เต็ม 1.0 แล้วค่อย fade-out 1.5 วิท้ายไฟล์
      vg.gain.setValueAtTime(1.0, now);
    } else {
      // รอบถัดไป: ซ้อนทับกับตัวเก่าด้วยการ crossfade 1.5 วินาที
      vg.gain.setValueAtTime(0.0001, now);
      vg.gain.linearRampToValueAtTime(1.0, now + xfade);
    }

    const outStart = now + Math.max(xfade, dur - xfade);
    vg.gain.setValueAtTime(1.0, outStart);
    vg.gain.linearRampToValueAtTime(0.0001, now + dur);

    src.connect(vg).connect(layer.master);
    src.start(now);
    src.stop(now + dur + 0.06);

    const voice = { s: src, g: vg };
    layer.voices.push(voice);
    src.onended = () => {
      layer.voices = layer.voices.filter(x => x !== voice);
    };

    // ปล่อยตัวถัดไปก่อนจบ xfade (1.5 วิ) เพื่อซ้อน 2 ตัวแบบไร้รอยต่อ
    const nextMs = Math.max(500, Math.round((dur - xfade) * 1000));
    layer.tm = setTimeout(() => {
      scheduleAmbVoice(layer, buffer, false);
    }, nextMs);
  }

  async function startAmbLayer(id, targetVol, fadeSec) {
    const master = ctx.createGain();
    const now = ctx.currentTime;
    master.gain.setValueAtTime(0.0001, now);

    const layer = {
      id,
      targetVol,
      master,
      voices: [],
      tm: null,
      off: false,
    };
    master.connect(ambFilter);
    activeAmb.set(id, layer);

    let buffer;
    try {
      buffer = await loadBuffer(resolveAmbienceUrl(id));
    } catch (err) {
      console.warn(err.message);
      if (activeAmb.get(id) === layer) activeAmb.delete(id);
      try {
        master.disconnect();
      } catch {
        // ignore
      }
      return;
    }

    if (layer.off || activeAmb.get(id) !== layer) return;

    const startNow = ctx.currentTime;
    const dur = Math.max(0.25, fadeSec);
    layer.master.gain.cancelScheduledValues(startNow);
    layer.master.gain.setValueAtTime(0.0001, startNow);
    layer.master.gain.linearRampToValueAtTime(Math.max(0.0001, layer.targetVol), startNow + dur);

    scheduleAmbVoice(layer, buffer, true);
  }

  const Sound = {
    vol,
    TRACK_PROFILES,
    AMBIENCE_CONFIG,

    unlock() {
      if (!ensureContext()) return false;
      if (ctx.state !== 'running') {
        ctx.resume().catch(() => {});
      }
      if (wantMusic && (!curMusic || curMusic.id !== wantMusic)) {
        Sound.music(wantMusic);
      }
      if (wantAmbMap) {
        Sound.ambients(wantAmbMap, { fadeSec: wantAmbFade });
      }
      return true;
    },

    async sfx(id, { volume = 1 } = {}) {
      if (!ctx || vol.mute) return;
      const nowMs = performance.now();
      if (nowMs - (lastSfxAt[id] || 0) < 45) return;
      lastSfxAt[id] = nowMs;
      try {
        const buffer = await loadBuffer(resolveSfxUrl(id));
        const src = ctx.createBufferSource();
        const g = ctx.createGain();
        src.buffer = buffer;
        g.gain.value = volume;
        src.connect(g).connect(gSfxMaster);
        src.start(0);
      } catch (err) {
        console.warn(err.message);
      }
    },

    async music(id, { fadeSec = 1.2 } = {}) {
      wantMusic = id || null;
      if (!ctx) return;
      if (curMusic && curMusic.id === wantMusic && !curMusic.off) return;

      fadeOutMusicSession(curMusic, fadeSec);
      curMusic = null;
      if (!wantMusic) return;

      const profile = getTrackProfile(wantMusic);
      const session = { id: wantMusic, nodes: [], tm: null, off: false, profile };
      curMusic = session;

      // ปรับ low-pass filter อย่างนุ่มนวลตามฉาก (city/winter 6000 Hz)
      musicFilter.frequency.setTargetAtTime(profile.lowpassHz, ctx.currentTime, 0.25);

      let buffer;
      try {
        buffer = await loadBuffer(resolveMusicUrl(wantMusic));
      } catch (err) {
        console.warn(err.message);
        if (curMusic === session) curMusic = null;
        return;
      }
      if (session.off || curMusic !== session) return;
      playMusicPass(session, buffer, profile);
    },

    // ตั้งชั้นเสียงบรรยากาศหลายชั้นพร้อมกัน (สูงสุดไม่เกิน 3 เสียง, crossfade 3 วิ, วนลูปซ้อน 2 ตัว crossfade 1.5 วิ)
    ambients(layersMap = {}, { fadeSec = AMBIENCE_CONFIG.seasonCrossfadeSec } = {}) {
      const capped = capLayers(layersMap || {}, AMBIENCE_CONFIG.maxLayers);
      wantAmbMap = capped;
      wantAmbFade = fadeSec;
      if (!ctx) return;

      const now = ctx.currentTime;
      const dur = Math.max(0.25, fadeSec);

      // 1. ค่อยๆ ปิดชั้นเสียงที่ไม่อยู่ในชุดใหม่
      for (const [id, layer] of activeAmb.entries()) {
        if (!(id in capped)) {
          activeAmb.delete(id);
          stopAmbLayer(layer, dur);
        }
      }

      // 2. อัปเดตความดังชั้นเดิม หรือโหลดและเฟดเข้าชั้นใหม่ (lazy load เฉพาะไฟล์ที่ใช้)
      for (const [id, targetVol] of Object.entries(capped)) {
        const existing = activeAmb.get(id);
        if (existing && !existing.off) {
          if (Math.abs(existing.targetVol - targetVol) > 0.002) {
            existing.targetVol = targetVol;
            try {
              existing.master.gain.cancelScheduledValues(now);
              existing.master.gain.setValueAtTime(Math.max(0.0001, existing.master.gain.value), now);
              existing.master.gain.linearRampToValueAtTime(Math.max(0.0001, targetVol), now + dur);
            } catch {
              // ignore
            }
          }
        } else {
          startAmbLayer(id, targetVol, dur);
        }
      }
    },

    // คง API เดิมไว้เพื่อความเข้ากันได้ (ส่งต่อไปยัง ambients)
    ambient(id, { volume = AMBIENCE_CONFIG.baseGain, fadeSec = AMBIENCE_CONFIG.seasonCrossfadeSec } = {}) {
      Sound.ambients(id ? { [id]: volume } : {}, { fadeSec });
    },

    set(k, v) {
      if (k === 'music' || k === 'sfx') {
        vol[k] = Math.max(0, Math.min(1, Number(v) || 0));
      } else if (k === 'mute') {
        vol.mute = Boolean(v);
      }
      applyMasterGains();
      persistVol();
    },

    get playing() {
      return curMusic?.id || null;
    },

    get ambientPlaying() {
      return [...activeAmb.keys()];
    },

    stop() {
      wantMusic = null;
      wantAmbMap = null;
      fadeOutMusicSession(curMusic, 0.4);
      curMusic = null;
      for (const [id, layer] of activeAmb.entries()) {
        activeAmb.delete(id);
        stopAmbLayer(layer, 0.4);
      }
    },
  };

  // เริ่มปลดล็อกเสียงหลังผู้เล่นแตะจอ/กดปุ่มครั้งแรก (และไม่โหลดไฟล์ใดๆ ก่อนหน้านั้น)
  const unlockOnce = () => {
    Sound.unlock();
  };
  document.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
  document.addEventListener('keydown', unlockOnce, { once: true, passive: true });

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      ctx.suspend().catch(() => {});
    } else {
      ctx.resume().catch(() => {});
    }
  });

  window.Sound = Sound;
  return Sound;
}
