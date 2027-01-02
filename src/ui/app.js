// ตัวคุมสถานะหน้าจอ, สร้างตัวละคร, เซฟ/โหลด localStorage + IndexedDB และ event delegation

import * as E from '../engine/index.js';
import { formatEntry, formatLogLine } from '../content/loader.js';
import { applyPlayerNameText, renderHudBar, renderTopShell } from './hud.js';
import { renderCityView, syncSeasonMusic } from './city-view.js';
import {
  ETHNICITY_OPTIONS,
  GENDER_OPTIONS,
  icon,
  PLAYER_PRESETS,
  previewPlayerPortrait,
  rankTitle,
  sliceSvg,
  startFlagLoop,
  stopFlagLoop,
} from './assets.js';

const TABS = [
  ['eco', 'เศรษฐกิจ', 'rice'],
  ['dev', 'พัฒนา', 'build'],
  ['army', 'ทัพ', 'army'],
  ['pol', 'การเมือง', 'seal'],
  ['log', 'พงศาวดาร', 'book'],
];

const SELECTABLE_ORIGINS = ['guard', 'scholar', 'merchant', 'headman'];

export function createApp(rootEl, bundle) {
  const app = {
    root: rootEl,
    bundle,
    S: null,
    screen: 'title', // 'title' | 'creator' | 'intro' | 'game'
    tab: 'eco',
    subtab: {
      eco: 'jobs', // 'jobs' | 'rice' | 'market'
      army: 'forces', // 'forces' | 'diplo' | 'map'
    },
    mobilePanelOpen: false,
    matterId: null,
    selectedVillage: 'mkt',
    draft: {
      difficulty: 'normal',
      playerName: 'เฉินอี้',
      homeName: 'บ้านหินขาว',
      ethnicity: 'hans',
      gender: 'm',
      face: 'hans-m',
      origin: 'guard',
      relief: 0,
      deal: ['rice', 0],
      amt: 0,
      rec: 0,
      hire: 10,
      envoys: { yuanRice: 0, yuanMen: 0, rebelRice: 0, rebelMen: 0 },
      eventStep: 0,
    },
    saveError: null,
    toastTimer: null,
    hooks: {
      renderPanel: null,
      renderOverlay: null,
      renderWar: null,
      renderTutorial: null,
      onInput: null,
      onClick: null,
      mountWar: null,
      unmountWar: null,
    },
  };

  const SESSION_ACTIVE_KEY = 'lwl-session-active-v1';
  const IDB_NAME = 'lwl-save-db';
  const IDB_STORE = 'saves';
  let saveTimer = null;
  let newGameConfirmPending = false;

  function idbPut(key, value) {
    try {
      if (!globalThis.indexedDB) return;
      const req = globalThis.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(value, key);
          tx.oncomplete = () => db.close();
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
  }

  function idbGet(key) {
    return new Promise(resolve => {
      try {
        if (!globalThis.indexedDB) return resolve(null);
        const req = globalThis.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(IDB_STORE)) {
            req.result.createObjectStore(IDB_STORE);
          }
        };
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          try {
            const db = req.result;
            const tx = db.transaction(IDB_STORE, 'readonly');
            const getReq = tx.objectStore(IDB_STORE).get(key);
            getReq.onsuccess = () => {
              const val = getReq.result ?? null;
              db.close();
              resolve(val);
            };
            getReq.onerror = () => {
              db.close();
              resolve(null);
            };
          } catch {
            resolve(null);
          }
        };
      } catch {
        resolve(null);
      }
    });
  }

  function setSessionActive(active) {
    try {
      localStorage.setItem(SESSION_ACTIVE_KEY, active ? '1' : '0');
    } catch {
      // ignore
    }
    idbPut(SESSION_ACTIVE_KEY, active ? '1' : '0');
  }

  function isSessionActive() {
    try {
      return localStorage.getItem(SESSION_ACTIVE_KEY) === '1';
    } catch {
      return false;
    }
  }

  function isDesktop() {
    return globalThis.matchMedia?.('(min-width: 861px)').matches;
  }

  function playSfx(name) {
    globalThis.Sound?.sfx?.(name);
  }

  function unlockAudio() {
    globalThis.Sound?.unlock?.();
  }

  let profileCache = null;

  function getProfile() {
    if (profileCache) return profileCache;
    try {
      const raw = localStorage.getItem(E.PROFILE_KEY);
      profileCache = raw ? E.parseProfile(raw) : E.createDefaultProfile();
    } catch {
      profileCache = E.createDefaultProfile();
    }
    return profileCache;
  }

  function saveProfile(nextProfile) {
    profileCache = E.normalizeProfile(nextProfile);
    try {
      const json = E.serializeProfile(profileCache);
      localStorage.setItem(E.PROFILE_KEY, json);
      idbPut(E.PROFILE_KEY, json);
    } catch {
      // ignore storage quota errors
    }
    return profileCache;
  }

  function syncProfile(opts = {}) {
    if (!app.S) return null;
    const res = E.syncProfileFromState(getProfile(), app.S, opts);
    if (res.changed) {
      saveProfile(res.profile);
    }
    if (res.newlyUnlockedAchievements.length > 0) {
      app.runUnlockedAchievements ||= [];
      for (const a of res.newlyUnlockedAchievements) {
        if (!app.runUnlockedAchievements.includes(a.id)) {
          app.runUnlockedAchievements.push(a.id);
        }
      }
      if (!opts.silent) {
        const first = res.newlyUnlockedAchievements[0];
        const more = res.newlyUnlockedAchievements.length > 1 ? ` (+${res.newlyUnlockedAchievements.length - 1})` : '';
        toast(`จารึกตราความสำเร็จ: ${first.title}${more}`);
      }
    } else if (res.newlyDiscoveredWarlords.length > 0 && !opts.silent) {
      const w = res.newlyDiscoveredWarlords[0];
      toast(`เปิดแฟ้มขุนศึก: ${w.th} (${w.faction})`);
    }
    return res;
  }

  function save() {
    if (!app.S) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      const json = E.serializeSave(app.S);
      localStorage.setItem(E.SAVE_KEY, json);
      idbPut(E.SAVE_KEY, json);
      app.lastSavedAt = Date.now();
      syncProfile({ silent: app.screen === 'title' || app.screen === 'creator' });
    } catch (err) {
      console.error('Save failed:', err);
    }
  }

  function scheduleSave() {
    if (!app.S) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 220);
  }

  function readSaved() {
    try {
      const raw = localStorage.getItem(E.SAVE_KEY);
      if (!raw) return null;
      return E.parseSave(raw);
    } catch {
      return { ok: false, error: 'corrupt-json', state: null };
    }
  }

  async function restoreFromBackupIfNeeded() {
    if (!localStorage.getItem(E.PROFILE_KEY)) {
      const profBak = await idbGet(E.PROFILE_KEY);
      if (typeof profBak === 'string' && profBak.length > 0) {
        try {
          localStorage.setItem(E.PROFILE_KEY, profBak);
          profileCache = E.parseProfile(profBak);
        } catch {
          // ignore
        }
      }
    }
    if (localStorage.getItem(E.SAVE_KEY)) return;
    const backup = await idbGet(E.SAVE_KEY);
    if (typeof backup === 'string' && backup.length > 0) {
      try {
        localStorage.setItem(E.SAVE_KEY, backup);
      } catch {
        // ignore
      }
      const active = await idbGet(SESSION_ACTIVE_KEY);
      if (active === '1') {
        try {
          localStorage.setItem(SESSION_ACTIVE_KEY, '1');
        } catch {
          // ignore
        }
      }
    }
  }

  function toast(msg) {
    let el = rootEl.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      rootEl.appendChild(el);
    }
    el.textContent = msg;
    clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(() => el.remove(), 2600);
  }

  function updateLive() {
    if (!app.S) return;
    const hud = rootEl.querySelector('[data-live="hud"]');
    if (hud) hud.innerHTML = renderHudBar(app.S);
    if (app.hooks.updateLive) app.hooks.updateLive(app);
    scheduleSave();
  }

  function renderTabsHtml(extraClass = '') {
    return `<nav class="tab-bar${extraClass ? ' ' + extraClass : ''}" role="group" aria-label="หมวดงาน">${TABS.map(
      ([id, label, ic]) =>
        `<button type="button" data-tab="${id}" aria-pressed="${app.tab === id && (app.mobilePanelOpen || isDesktop())}">${icon(ic, 20)}<span>${label}</span></button>`,
    ).join('')}</nav>`;
  }

  function renderDefaultPanel() {
    const S = app.S;
    if (app.tab === 'all') {
      const ms = E.matters(S);
      return `<h2>เรื่องค้าง (${ms.length})</h2>
        <p>เลือกดูรายงานที่สำคัญ ปรับจัดการตามกำลังของเมือง</p>
        ${ms.map(m => {
          const entry = formatEntry(bundle, m.isCrisis ? 'crisis' : 'matter', m.on, m.v, { year: S.year });
          return `<button type="button" class="matter-row${m.hot ? ' now' : ''}" data-matter="${m.on}"><span>${entry?.title || m.on}</span></button>`;
        }).join('') || '<p>ไม่มีเรื่องค้างในฤดูนี้</p>'}`;
    }
    if (app.tab === 'log') {
      const lines = S.log.map(l => `<p class="ln">${E.SEASONS[l.q]} ${l.y}: ${formatLogLine(bundle, l)}</p>`).join('');
      return `<h2>พงศาวดาร</h2>${lines || '<p>ยังไม่มีบันทึกในรอบนี้</p>'}`;
    }
    const labels = { eco: 'เศรษฐกิจ', dev: 'พัฒนา', army: 'ทัพ', pol: 'การเมือง', profile: 'ตัวละคร' };
    return `<h2>${labels[app.tab] || 'แผงงาน'}</h2>
      <ul class="kv">
        <li>ประชากร <b>${E.people(S).toLocaleString('en')} คน</b></li>
        <li>แรงงาน <b>${S.home.hands.toLocaleString('en')} คน</b></li>
        <li>ทหาร <b>${S.home.men.toLocaleString('en')} คน</b></li>
        <li>ข้าวชาวบ้าน <b>${Math.round(S.home.house).toLocaleString('en')} สือ</b></li>
        <li>ข้าวยุ้งหลวง <b>${Math.round(S.home.store).toLocaleString('en')} สือ</b></li>
      </ul>`;
  }

  function renderTitle() {
    stopFlagLoop();
    app.hooks.unmountWar?.();
    const saved = readSaved();
    const hasValidSave = Boolean(saved && saved.ok && saved.state);
    const muted = Boolean(globalThis.Sound?.vol?.mute);

    let warnHtml = '';
    if (saved && !saved.ok) {
      warnHtml =
        saved.error === 'newer-version'
          ? `<p class="save-warn">พบเซฟรุ่นใหม่กว่า (v${saved.version}) ระบบเก็บไฟล์เดิมไว้ให้แล้ว</p>`
          : `<p class="save-warn">ไฟล์เซฟเดิมเสียหาย สามารถเริ่มเส้นทางใหม่ได้ทันที</p>`;
    }

    const settingsHtml = app.hooks.renderSettings ? app.hooks.renderSettings(app) : '';
    const compendiumHtml = app.hooks.renderCompendium ? app.hooks.renderCompendium(app) : '';
    const compSum = E.getCompendiumSummary(getProfile());

    let continueLabel = '';
    if (hasValidSave) {
      const sv = saved.state;
      const rName = rankTitle(sv.player?.rank);
      continueLabel = `เล่นต่อ · ${rName} (${E.SEASONS[sv.q]} ${sv.year})`;
    }

    rootEl.innerHTML = `
      <div class="title-screen title-cover" id="screen-title">
        <div class="title-bg">${sliceSvg(globalThis.UI.screen('title'), 'xMidYMax slice')}</div>
        <div class="title-top">
          <button type="button" class="icon-btn" id="btn-mute" aria-label="${muted ? 'เปิดเสียง' : 'ปิดเสียง'}" aria-pressed="${muted}">
            ${icon(muted ? 'mute' : 'sound', 22)}
          </button>
          <button type="button" class="icon-btn" id="btn-settings" aria-label="ตั้งค่าเกม">
            ${icon('settings', 22)}
          </button>
        </div>
        <div class="title-hero title-cover-hero">
          <div class="flag-row">
            <span data-flag="us" data-flag-size="32"></span>
            <div class="title-logo">${globalThis.UI.logo(64)}</div>
            <span data-flag="yuan" data-flag-size="32"></span>
          </div>
          <p class="title-sub">ค.ศ. 1351–1353 · ลุ่มน้ำหวย ปลายราชวงศ์หยวน</p>
        </div>
        <div class="title-cover-foot">
          ${warnHtml}
          <div class="title-actions">
            ${
              hasValidSave
                ? `<button type="button" class="g-btn gold full-btn" id="btn-continue">${continueLabel}</button>`
                : ''
            }
            <button type="button" class="g-btn ${hasValidSave ? 'paper' : 'gold'} full-btn" id="btn-open-creator">เริ่มเส้นทางใหม่</button>
            <button type="button" class="g-btn paper full-btn comp-lobby-btn" id="btn-open-compendium">
              <span>หอจารึกแผ่นดิน</span>
              <small>ขุนศึก ${compSum.warlordDiscovered}/${compSum.warlordTotal} · ตราความสำเร็จ ${compSum.achUnlocked}/${compSum.achTotal}</small>
            </button>
          </div>
        </div>
        <div id="settings-host">${settingsHtml}</div>
        <div id="compendium-host">${compendiumHtml}</div>
      </div>
    `;
    startFlagLoop(rootEl);
    syncSeasonMusic(null);
  }

  function patchCreatorUi() {
    const faceId = `${app.draft.ethnicity || 'hans'}-${app.draft.gender || 'm'}`;
    app.draft.face = faceId;
    const ethMeta = E.getEthnicityMeta(app.draft.ethnicity);
    const originMeta = E.getOriginMeta(app.draft.origin);

    const portraitEl = rootEl.querySelector('#creator-portrait');
    if (portraitEl) {
      portraitEl.innerHTML = previewPlayerPortrait({ face: faceId, look: 'r1', stage: 0 });
    }
    const ethNote = rootEl.querySelector('#creator-eth-note');
    if (ethNote) {
      ethNote.textContent = ethMeta.desc;
    }
    const originPerk = rootEl.querySelector('#creator-origin-perk');
    if (originPerk) {
      originPerk.innerHTML = `<b>${originMeta.th}:</b> ${originMeta.perk}`;
    }
    rootEl.querySelectorAll('[data-ethnicity]').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.ethnicity === app.draft.ethnicity));
    });
    rootEl.querySelectorAll('[data-gender]').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.gender === app.draft.gender));
    });
    rootEl.querySelectorAll('[data-origin]').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.origin === app.draft.origin));
    });
    rootEl.querySelectorAll('[data-diff]').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.diff === app.draft.difficulty));
    });
    const newBtn = rootEl.querySelector('#btn-new');
    if (newBtn) {
      newBtn.classList.toggle('danger', newGameConfirmPending);
      newBtn.classList.toggle('gold', !newGameConfirmPending);
      newBtn.textContent = newGameConfirmPending
        ? 'กดอีกครั้งเพื่อเริ่มใหม่ (ทับเซฟเดิม)'
        : 'รับตำแหน่งนายด่าน · ค.ศ. 1351';
    }
  }

  function renderCreator() {
    stopFlagLoop();
    app.hooks.unmountWar?.();
    const muted = Boolean(globalThis.Sound?.vol?.mute);
    const originMeta = E.getOriginMeta(app.draft.origin);
    const ethMeta = E.getEthnicityMeta(app.draft.ethnicity);
    const faceId = `${app.draft.ethnicity || 'hans'}-${app.draft.gender || 'm'}`;
    app.draft.face = faceId;
    const previewSvg = previewPlayerPortrait({ face: faceId, look: 'r1', stage: 0 });
    const settingsHtml = app.hooks.renderSettings ? app.hooks.renderSettings(app) : '';

    rootEl.innerHTML = `
      <div class="creator-screen" id="screen-creator">
        <header class="creator-headbar">
          <div>
            <h2>สร้างตัวละคร · ค.ศ. 1351</h2>
            <small>เลือกเชื้อสาย เพศ พื้นเพ และตั้งชื่อด่านเริ่มต้น</small>
          </div>
          <div class="who-right">
            <button type="button" class="icon-btn" id="btn-mute" aria-label="${muted ? 'เปิดเสียง' : 'ปิดเสียง'}" aria-pressed="${muted}">
              ${icon(muted ? 'mute' : 'sound', 22)}
            </button>
            <button type="button" class="icon-btn" id="btn-settings" aria-label="ตั้งค่าเกม">
              ${icon('settings', 22)}
            </button>
          </div>
        </header>

        <div class="creator-scroll" id="creator-scroll">
          <div class="creator-card-inner">
            <div class="creator-head">
              <div class="creator-portrait" id="creator-portrait" aria-hidden="true">${previewSvg}</div>
              <div class="creator-inputs">
                <label for="inp-player-name">ชื่อตัวละคร
                  <input type="text" id="inp-player-name" class="title-input" maxlength="20" autocomplete="off">
                </label>
                <label for="inp-home-name">ชื่อหมู่บ้านตั้งต้น
                  <input type="text" id="inp-home-name" class="title-input" maxlength="24" autocomplete="off">
                </label>
              </div>
            </div>

            <div class="creator-sec">
              <b>เชื้อสาย</b>
              <div class="eth-grid" role="group" aria-label="เลือกเชื้อสาย">
                ${ETHNICITY_OPTIONS.map(
                  e =>
                    `<button type="button" class="preset-btn" data-ethnicity="${e.id}" aria-pressed="${app.draft.ethnicity === e.id}">${e.th}</button>`,
                ).join('')}
              </div>
              <p class="creator-eth-note" id="creator-eth-note">${ethMeta.desc}</p>
            </div>

            <div class="creator-sec">
              <b>เพศ</b>
              <div class="gender-grid" role="group" aria-label="เลือกเพศ">
                ${GENDER_OPTIONS.map(
                  g =>
                    `<button type="button" class="preset-btn" data-gender="${g.id}" aria-pressed="${app.draft.gender === g.id}">${g.th}</button>`,
                ).join('')}
              </div>
            </div>

            <div class="creator-sec">
              <b>พื้นเพตัวละคร</b>
              <div class="origin-grid">
                ${SELECTABLE_ORIGINS.map(id => {
                  const o = E.PLAYER_ORIGINS[id];
                  return `<button type="button" class="origin-btn" data-origin="${id}" aria-pressed="${app.draft.origin === id}">${o.th}</button>`;
                }).join('')}
              </div>
              <p class="origin-perk" id="creator-origin-perk"><b>${originMeta.th}:</b> ${originMeta.perk}</p>
            </div>

            <div class="creator-sec">
              <b>ความยาก</b>
              <div class="seg seg-2" style="margin-top:4px">
                <button type="button" data-diff="normal" aria-pressed="${app.draft.difficulty === 'normal'}">ปกติ</button>
                <button type="button" data-diff="easy" aria-pressed="${app.draft.difficulty === 'easy'}">ง่าย (ศัตรูลดกำลัง)</button>
              </div>
            </div>
          </div>
        </div>

        <footer class="creator-foot">
          <button type="button" class="g-btn paper" id="btn-creator-back">ย้อนกลับ</button>
          <button type="button" class="g-btn${newGameConfirmPending ? ' danger' : ' gold'}" id="btn-new">${newGameConfirmPending ? 'กดอีกครั้งเพื่อเริ่มใหม่ (ทับเซฟเดิม)' : 'รับตำแหน่งนายด่าน · ค.ศ. 1351'}</button>
        </footer>
        <div id="settings-host">${settingsHtml}</div>
      </div>
    `;
    const pInput = rootEl.querySelector('#inp-player-name');
    if (pInput) pInput.value = app.draft.playerName;
    const hInput = rootEl.querySelector('#inp-home-name');
    if (hInput) hInput.value = app.draft.homeName;
    syncSeasonMusic(null);
  }

  function renderIntro() {
    stopFlagLoop();
    const S = app.S;
    const originMeta = E.getOriginMeta(S.player.origin);
    rootEl.innerHTML = `
      <div class="title-screen" style="justify-content:flex-end">
        <div class="title-bg">${sliceSvg(globalThis.Scenes.city(1, 'spring', { state: { wall: 'none' } }).svg)}</div>
        <div class="g-scroll overlay-inner intro-card" style="position:relative;z-index:2;max-width:460px;margin:auto 0 8px">
          <div class="intro-who">
            <div class="intro-face">${previewPlayerPortrait({ face: S.player.face, look: S.player.rank, stage: 0 })}</div>
            <div>
              <h2><span data-home-name></span> · ใบไม้ผลิ ค.ศ. 1351</h2>
              <p class="intro-tag">${rankTitle(S.player.rank)} <span data-player-name></span> · ${originMeta.th}</p>
            </div>
          </div>
          <p>ราชสำนักหยวนระส่ำระสาย แม่น้ำฮวงโหเพิ่งแตกฝั่ง หมายเกณฑ์คนขุดน้ำและใบสั่งส่วยข้าวส่งลงมาถึงด่านพร้อมกัน ทั้งที่ข้าวในโอ่งชาวบ้านทั้ง 620 ชีวิตกำลังจะหมดลงในสองเดือนข้างหน้า</p>
          <p>บนสันเขามีโจรป่าคอยจ้องลงมาปล้นปลายปี ส่วนข่าวลือเรื่องผู้คนโพกผ้าแดงเริ่มแพร่สะพัดทั่วลุ่มน้ำหวย — จากนายด่านไร้ชื่อ จะรอดพ้นปีข้าวยากหมากแพงหรือไต่เต้าขึ้นเป็นใหญ่ ล้วนอยู่ที่มือของท่าน</p>
          <button type="button" class="g-btn gold full-btn" id="btn-enter-city">เปิดประตูเข้าหมู่บ้าน</button>
        </div>
      </div>
    `;
    applyPlayerNameText(rootEl, S);
    syncSeasonMusic(S);
  }

  function renderGame(keepScroll = false) {
    const S = app.S;
    if (!S) return renderTitle();
    const prevScroll = keepScroll ? rootEl.querySelector('.work-scroll')?.scrollTop || 0 : 0;
    const prevOverlayScroll = keepScroll ? rootEl.querySelector('.overlay-body')?.scrollTop || 0 : 0;
    const focusId = keepScroll ? document.activeElement?.id : null;

    save();

    const tutorialHtml = app.hooks.renderTutorial ? app.hooks.renderTutorial(app) : '';
    const settingsHtml = app.hooks.renderSettings ? app.hooks.renderSettings(app) : '';
    const compendiumHtml = app.hooks.renderCompendium ? app.hooks.renderCompendium(app) : '';

    if (S.activeBattle && app.hooks.renderWar) {
      stopFlagLoop();
      rootEl.innerHTML = `${app.hooks.renderWar(app)}<div id="tut-host">${tutorialHtml}</div><div id="settings-host">${settingsHtml}</div><div id="compendium-host">${compendiumHtml}</div>`;
      app.hooks.mountWar?.(app);
      syncSeasonMusic(S);
      return;
    }

    app.hooks.unmountWar?.();
    const ms = E.matters(S);
    const hotCount = ms.filter(m => m.hot).length;
    const muted = Boolean(globalThis.Sound?.vol?.mute);

    const panelBody = app.hooks.renderPanel ? app.hooks.renderPanel(app) : renderDefaultPanel();
    const overlayHtml = app.hooks.renderOverlay ? app.hooks.renderOverlay(app) : '';

    rootEl.innerHTML = `
      <div class="game-shell">
        <div class="stage-col">
          ${renderTopShell(S, muted)}
          ${renderCityView(S, bundle)}
          <div class="foot-bar">
            <button type="button" class="g-btn paper" id="btn-matters">เรื่องค้าง ${ms.length}</button>
            <button type="button" class="g-btn${hotCount ? '' : ' gold'}" id="btn-end-season">จบฤดู${E.SEASONS[S.q]}</button>
          </div>
          ${renderTabsHtml('stage-tabs')}
        </div>
        <aside class="side-col${app.mobilePanelOpen ? ' open' : ''}" aria-label="แผงงาน">
          ${renderTabsHtml('desk-tabs')}
          <div class="work-scroll" id="work-scroll">
            <button type="button" class="work-close" id="btn-close-panel" aria-label="ปิดแผง">${icon('close', 22)}</button>
            ${panelBody}
          </div>
        </aside>
        ${overlayHtml}
        <div id="tut-host">${tutorialHtml}</div>
        <div id="settings-host">${settingsHtml}</div>
        <div id="compendium-host">${compendiumHtml}</div>
      </div>
    `;

    applyPlayerNameText(rootEl, S);
    updateLive();
    startFlagLoop(rootEl);
    const mapOpen = app.tab === 'army' && app.subtab.army === 'map' && (app.mobilePanelOpen || isDesktop());
    syncSeasonMusic(S, { mapOpen });

    if (prevScroll) {
      const ws = rootEl.querySelector('.work-scroll');
      if (ws) ws.scrollTop = prevScroll;
    }
    if (prevOverlayScroll) {
      const ob = rootEl.querySelector('.overlay-body');
      if (ob) ob.scrollTop = prevOverlayScroll;
    }
    if (focusId) {
      document.getElementById(focusId)?.focus?.({ preventScroll: true });
    }
  }

  function render(keepScroll = false) {
    if (app.screen === 'title') renderTitle();
    else if (app.screen === 'creator') renderCreator();
    else if (app.screen === 'intro') renderIntro();
    else renderGame(keepScroll);
  }

  function startNewGame(force = false) {
    if (!force && (app.screen === 'title' || app.screen === 'creator')) {
      const existing = readSaved();
      if (existing && existing.ok && existing.state && !newGameConfirmPending) {
        newGameConfirmPending = true;
        playSfx('click');
        if (app.screen === 'creator') {
          patchCreatorUi();
        } else {
          render();
        }
        toast('มีเซฟเดิมอยู่ กดอีกครั้งเพื่อเริ่มใหม่ (ทับเซฟเดิม)');
        return;
      }
    }
    newGameConfirmPending = false;
    unlockAudio();
    playSfx('drumroll');
    const seed = 1 + Math.floor(Math.random() * 9999);
    const ethnicity = E.ETHNICITIES[app.draft.ethnicity] ? app.draft.ethnicity : 'hans';
    const gender = app.draft.gender === 'f' ? 'f' : 'm';
    const faceId = `${ethnicity}-${gender}`;
    app.draft.face = faceId;
    const S = E.createInitialState(seed, {
      difficulty: app.draft.difficulty,
      playerName: app.draft.playerName || 'เฉินอี้',
      homeName: app.draft.homeName || 'บ้านหินขาว',
      ethnicity,
      gender,
      face: faceId,
      origin: app.draft.origin || 'guard',
    });
    E.startSeason(S, { eventsData: bundle.events });
    app.S = S;
    app.runUnlockedAchievements = [];
    app.compendiumOpen = false;
    app.tab = 'eco';
    app.subtab = { eco: 'jobs', army: 'forces' };
    app.mobilePanelOpen = false;
    app.screen = 'intro';
    setSessionActive(true);
    save();
    render();
  }

  function continueSavedGame(silent = false) {
    if (!silent) unlockAudio();
    const res = readSaved();
    if (!res || !res.ok || !res.state) {
      if (!silent) toast('ไม่พบเซฟที่พร้อมเล่นต่อ');
      return false;
    }
    newGameConfirmPending = false;
    if (!silent) playSfx('page');
    app.S = res.state;
    app.runUnlockedAchievements = [];
    app.compendiumOpen = false;
    syncProfile({ silent: true });
    app.tab = 'eco';
    app.subtab = { eco: 'jobs', army: 'forces' };
    app.mobilePanelOpen = false;
    app.screen = 'game';
    setSessionActive(true);
    render();
    return true;
  }

  async function bootResume() {
    await restoreFromBackupIfNeeded();
    if (!isSessionActive()) return false;
    const res = readSaved();
    if (res && res.ok && res.state && !res.state.stats?.over) {
      const ok = continueSavedGame(true);
      if (ok) {
        toast(`เปิดเซฟเดิม · ${E.SEASONS[res.state.q]} ค.ศ. ${res.state.year}`);
      }
      return ok;
    }
    return false;
  }

  const flushSave = () => {
    if (app.S && app.screen !== 'title' && app.screen !== 'creator') {
      save();
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushSave();
  });
  globalThis.addEventListener?.('pagehide', flushSave);
  globalThis.addEventListener?.('beforeunload', flushSave);

  function openTab(tabId, anchorId = '') {
    app.tab = tabId;
    if (tabId === 'eco' && anchorId) {
      if (anchorId === 'jobs') app.subtab.eco = 'jobs';
      else if (anchorId === 'tax' || anchorId === 'relief' || anchorId === 'cal') app.subtab.eco = 'rice';
      else if (anchorId === 'trade') app.subtab.eco = 'market';
    } else if (tabId === 'army' && anchorId) {
      if (anchorId === 'villages') app.subtab.army = app.S?.year >= 1352 ? 'diplo' : 'forces';
      else if (anchorId === 'map') app.subtab.army = 'map';
      else app.subtab.army = 'forces';
    }
    app.mobilePanelOpen = true;
    render();
    if (anchorId) {
      const el = document.getElementById('sec-' + anchorId);
      el?.scrollIntoView({ block: 'start' });
      el?.classList.add('lit');
      setTimeout(() => el?.classList.remove('lit'), 1400);
    }
  }

  function runAction(err, okMsg, sfxName = 'stamp') {
    if (err) {
      playSfx('error');
      toast(err);
      return false;
    }
    playSfx(sfxName);
    render(true);
    if (okMsg) toast(okMsg);
    return true;
  }

  // Event delegation ส่วนกลาง
  rootEl.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'inp-player-name') {
      app.draft.playerName = t.value;
      return;
    }
    if (t.id === 'inp-home-name') {
      app.draft.homeName = t.value;
      return;
    }
    if (app.hooks.onInput?.(app, e)) return;
  });

  rootEl.addEventListener('change', e => {
    if (app.hooks.onChange?.(app, e)) return;
  });

  rootEl.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (btn && btn.disabled) return;

    if (btn?.id === 'btn-settings' || app.settingsOpen) {
      if (app.hooks.onClick?.(app, e, btn)) return;
    }

    if (btn?.id === 'btn-open-compendium' || app.compendiumOpen) {
      if (app.hooks.onClick?.(app, e, btn)) return;
    }

    if (btn?.id === 'btn-mute') {
      unlockAudio();
      if (globalThis.Sound) {
        globalThis.Sound.set('mute', !globalThis.Sound.vol.mute);
      }
      if (app.screen === 'creator') {
        const muted = Boolean(globalThis.Sound?.vol?.mute);
        btn.setAttribute('aria-pressed', String(muted));
        btn.setAttribute('aria-label', muted ? 'เปิดเสียง' : 'ปิดเสียง');
        btn.innerHTML = icon(muted ? 'mute' : 'sound', 22);
      } else {
        render(true);
      }
      return;
    }

    if (btn?.id === 'btn-open-creator') {
      newGameConfirmPending = false;
      unlockAudio();
      playSfx('page');
      app.screen = 'creator';
      render();
      return;
    }

    if (btn?.id === 'btn-creator-back') {
      newGameConfirmPending = false;
      playSfx('click');
      app.screen = 'title';
      render();
      return;
    }

    if (btn?.dataset.ethnicity && E.ETHNICITIES[btn.dataset.ethnicity]) {
      newGameConfirmPending = false;
      app.draft.ethnicity = btn.dataset.ethnicity;
      app.draft.face = `${app.draft.ethnicity}-${app.draft.gender}`;
      playSfx('click');
      if (app.screen === 'creator') patchCreatorUi();
      else render();
      return;
    }

    if (btn?.dataset.gender && (btn.dataset.gender === 'm' || btn.dataset.gender === 'f')) {
      newGameConfirmPending = false;
      app.draft.gender = btn.dataset.gender;
      app.draft.face = `${app.draft.ethnicity}-${app.draft.gender}`;
      playSfx('click');
      if (app.screen === 'creator') patchCreatorUi();
      else render();
      return;
    }

    if (btn?.dataset.face) {
      newGameConfirmPending = false;
      const preset = PLAYER_PRESETS.find(p => p.id === btn.dataset.face);
      if (preset) {
        app.draft.ethnicity = preset.ethnicity;
        app.draft.gender = preset.gender;
        app.draft.face = preset.id;
        playSfx('click');
        if (app.screen === 'creator') patchCreatorUi();
        else render();
      }
      return;
    }

    if (btn?.dataset.origin && E.PLAYER_ORIGINS[btn.dataset.origin]) {
      newGameConfirmPending = false;
      app.draft.origin = btn.dataset.origin;
      playSfx('click');
      if (app.screen === 'creator') patchCreatorUi();
      else render();
      return;
    }

    if (btn?.dataset.diff) {
      newGameConfirmPending = false;
      app.draft.difficulty = btn.dataset.diff;
      playSfx('click');
      if (app.screen === 'creator') patchCreatorUi();
      else render();
      return;
    }

    if (btn?.id === 'btn-new') {
      startNewGame();
      return;
    }

    if (btn?.id === 'btn-continue') {
      continueSavedGame();
      return;
    }

    if (btn?.id === 'btn-enter-city') {
      unlockAudio();
      playSfx('page');
      app.screen = 'game';
      setSessionActive(true);
      render();
      return;
    }

    if (!app.S) return;

    if (btn?.id === 'btn-mission-chip') {
      playSfx('page');
      openTab('pol', 'missions');
      return;
    }

    if (btn?.dataset.choiceOpen) {
      if (E.openDeferredChoice(app.S, btn.dataset.choiceOpen)) {
        playSfx('page');
        app.mobilePanelOpen = false;
        save();
        render();
      }
      return;
    }

    if (btn?.id === 'btn-player-profile') {
      playSfx('page');
      if (!isDesktop() && app.mobilePanelOpen && app.tab === 'profile') {
        app.mobilePanelOpen = false;
      } else {
        app.tab = 'profile';
        app.mobilePanelOpen = true;
      }
      render();
      return;
    }

    if (app.hooks.onClick?.(app, e, btn)) return;

    if (btn?.dataset.tab) {
      playSfx('page');
      const clicked = btn.dataset.tab;
      if (!isDesktop() && app.mobilePanelOpen && app.tab === clicked) {
        app.mobilePanelOpen = false;
        render();
      } else {
        app.tab = clicked;
        app.mobilePanelOpen = true;
        render();
      }
      return;
    }

    if (btn?.id === 'btn-close-panel') {
      playSfx('click');
      app.mobilePanelOpen = false;
      render();
      return;
    }

    if (btn?.id === 'btn-matters') {
      playSfx('page');
      app.tab = 'all';
      app.mobilePanelOpen = true;
      render();
      return;
    }

    if (btn?.dataset.matter) {
      playSfx('page');
      const id = btn.dataset.matter;
      if (id === 'two-envoys') {
        app.tab = 'crisis';
        app.mobilePanelOpen = true;
        render();
      } else {
        app.matterId = id;
        app.tab = 'one';
        app.mobilePanelOpen = true;
        render();
      }
      return;
    }

    if (btn?.id === 'btn-end-season') {
      playSfx('page');
      app.tab = 'end-confirm';
      app.mobilePanelOpen = true;
      render();
      return;
    }
  });

  app.save = save;
  app.readSaved = readSaved;
  app.getProfile = getProfile;
  app.saveProfile = saveProfile;
  app.syncProfile = syncProfile;
  app.setSessionActive = setSessionActive;
  app.bootResume = bootResume;
  app.toast = toast;
  app.playSfx = playSfx;
  app.unlockAudio = unlockAudio;
  app.render = render;
  app.updateLive = updateLive;
  app.openTab = openTab;
  app.runAction = runAction;
  app.isDesktop = isDesktop;
  app.startNewGame = startNewGame;
  app.continueSavedGame = continueSavedGame;

  return app;
}
