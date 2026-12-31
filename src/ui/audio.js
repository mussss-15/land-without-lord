// ระบบเสียงแบบปรับสมดุลและกรองความถี่ (Web Audio API) — แยกนอก game-kit/ โดยไม่แก้ไฟล์เดิม
// - โหลดเพลงใหม่ 7 แทร็กจาก ./audio/music/ และคงเอฟเฟกต์ + เสียงบรรยากาศเดิมจาก ./game-kit/audio/sfx/
// - ล็อกบาลานซ์ความดังเริ่มต้นต่อเพลง (ผู้เล่นยังปรับเสียงเพลง/เอฟเฟกต์ในหน้าตั้งค่าได้อิสระ)
// - ใส่ low-pass filter 6000 Hz ที่ city/winter และ gentle compressor กันเสียงพีคบาดหู
// - เพลงเมือง/หน้าหนาว/ล็อบบี้ เล่นจบแล้วพักเงียบสุ่ม 20–60 วิ ให้เหลือแต่เสียงบรรยากาศ ก่อน fade in กลับ 3 วิ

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

export function resolveSfxUrl(id) {
  return `./game-kit/audio/sfx/${id}.mp3`;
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
  let curAmb = null;
  let wantAmb = null;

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
    // เสียงบรรยากาศปรับตามแถบเอฟเฟกต์ (หรืออย่างน้อยเบาๆ 0.25 เมื่อไม่ปิดเสียงแต่ลดเอฟเฟกต์)
    const aGain = vol.mute ? 0 : sGain;
    gMusicMaster.gain.setTargetAtTime(mGain, now, 0.06);
    gSfxMaster.gain.setTargetAtTime(sGain, now, 0.03);
    gAmbMaster.gain.setTargetAtTime(aGain, now, 0.12);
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

    // Ambience bus: ambGain -> Gentle Low-Pass (9000 Hz) -> Master Ambience Gain -> Destination
    ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = 9000;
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

  function fadeOutSession(session, sec = 1.0) {
    if (!session) return;
    session.off = true;
    clearTimeout(session.tm);
    session.tm = null;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const node of session.nodes) {
      try {
        node.g.gain.cancelScheduledValues(now);
        node.g.gain.setValueAtTime(Math.max(0.0001, node.g.gain.value), now);
        node.g.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.15, sec));
        node.s.stop(now + Math.max(0.2, sec) + 0.08);
      } catch {
        // node may already have stopped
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
      // โหมดพักหายใจ: เล่นจบ 1 รอบ -> เงียบสุ่ม gapMin..gapMax วิ ให้เหลือแต่เสียงบรรยากาศ -> ค่อย fade in ใหม่
      const gapSec = profile.gapMin + Math.random() * Math.max(0, profile.gapMax - profile.gapMin);
      session.tm = setTimeout(() => {
        playMusicPass(session, buffer, profile);
      }, Math.round((dur + gapSec) * 1000));
    } else {
      // โหมดรบต่อเนื่อง (battle / boss): ครอสเฟดก่อนจบเล็กน้อยไม่ให้ขาดช่วง
      const nextDelaySec = Math.max(2, dur - Math.min(1.6, fadeOut));
      session.tm = setTimeout(() => {
        playMusicPass(session, buffer, profile);
      }, Math.round(nextDelaySec * 1000));
    }
  }

  const Sound = {
    vol,
    TRACK_PROFILES,
    unlock() {
      if (!ensureContext()) return false;
      if (ctx.state !== 'running') {
        ctx.resume().catch(() => {});
      }
      if (wantMusic && (!curMusic || curMusic.id !== wantMusic)) {
        Sound.music(wantMusic);
      }
      if (wantAmb && (!curAmb || curAmb.id !== wantAmb.id)) {
        Sound.ambient(wantAmb.id, { volume: wantAmb.volume });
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

      fadeOutSession(curMusic, fadeSec);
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

    async ambient(id, { volume = 0.24, fadeSec = 1.2 } = {}) {
      wantAmb = id ? { id, volume } : null;
      if (!ctx) return;
      if (curAmb && curAmb.id === id && !curAmb.off) {
        // อัปเดตความดังถ้าฉากเดียวกันแต่ต้องการเบาลง/ดังขึ้น
        const now = ctx.currentTime;
        for (const node of curAmb.nodes) {
          node.g.gain.setTargetAtTime(Math.max(0.0001, volume), now, 0.3);
        }
        return;
      }

      fadeOutSession(curAmb, fadeSec);
      curAmb = null;
      if (!id) return;

      const session = { id, nodes: [], tm: null, off: false };
      curAmb = session;

      let buffer;
      try {
        buffer = await loadBuffer(resolveSfxUrl(id));
      } catch (err) {
        console.warn(err.message);
        if (curAmb === session) curAmb = null;
        return;
      }
      if (session.off || curAmb !== session) return;

      const now = ctx.currentTime + 0.04;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = Math.min(0.08, buffer.duration * 0.1);
      src.loopEnd = Math.max(src.loopStart + 0.2, buffer.duration - 0.14);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, volume), now + Math.max(0.5, fadeSec));

      src.connect(g).connect(ambFilter);
      src.start(now);
      session.nodes.push({ s: src, g });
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
      return curAmb?.id || null;
    },

    stop() {
      wantMusic = null;
      wantAmb = null;
      fadeOutSession(curMusic, 0.4);
      fadeOutSession(curAmb, 0.4);
      curMusic = null;
      curAmb = null;
    },
  };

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
