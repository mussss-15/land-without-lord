// ตัวคุมสถานะหน้าจอ, เซฟ/โหลด localStorage (lwl-save-v2), และ event delegation

import * as E from '../engine/index.js';
import { formatEntry, formatLogLine } from '../content/loader.js';
import { applyPlayerNameText, renderHudBar, renderTopShell } from './hud.js';
import { renderCityView, syncSeasonMusic } from './city-view.js';
import { icon, sliceSvg, startFlagLoop, stopFlagLoop } from './assets.js';

const TABS = [
  ['eco', 'เศรษฐกิจ', 'rice'],
  ['dev', 'พัฒนา', 'build'],
  ['army', 'ทัพ', 'army'],
  ['pol', 'การเมือง', 'seal'],
  ['log', 'พงศาวดาร', 'book'],
];

export function createApp(rootEl, bundle) {
  const app = {
    root: rootEl,
    bundle,
    S: null,
    screen: 'title', // 'title' | 'intro' | 'game'
    tab: 'eco',
    mobilePanelOpen: false,
    matterId: null,
    selectedVillageId: 'mkt',
    draft: {
      difficulty: 'normal',
      playerName: 'บ้านหินขาว',
      gender: 'm',
      relief: 0,
      deal: ['rice', 0],
      amt: 0,
      rec: 0,
      hire: 10,
      admitN: 0,
      admitStrong: false,
      envoys: { yuanRice: 0, yuanMen: 0, rebelRice: 0, rebelMen: 0 },
      eventStep: 0,
    },
    saveError: null,
    toastTimer: null,
    // จุดต่อสำหรับข้อ 8-12 (แผงงาน, หน้าวิกฤต/อีเวนท์, ศึกสามแนว, สอนเล่น)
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

  function isDesktop() {
    return globalThis.matchMedia?.('(min-width: 861px)').matches;
  }

  function playSfx(name) {
    globalThis.Sound?.sfx?.(name);
  }

  function unlockAudio() {
    globalThis.Sound?.unlock?.();
  }

  function save() {
    if (!app.S) return;
    try {
      const json = E.serializeSave(app.S);
      localStorage.setItem(E.SAVE_KEY, json);
      app.lastSavedAt = Date.now();
    } catch (err) {
      console.error('Save failed:', err);
    }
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
    app.toastTimer = setTimeout(() => el.remove(), 2200);
  }

  function updateLive() {
    if (!app.S) return;
    const hud = rootEl.querySelector('[data-live="hud"]');
    if (hud) hud.innerHTML = renderHudBar(app.S);
    if (app.hooks.updateLive) app.hooks.updateLive(app);
  }

  function renderTabsHtml() {
    return `<nav class="tab-bar" role="group" aria-label="หมวดงาน">${TABS.map(
      ([id, label, ic]) =>
        `<button type="button" data-tab="${id}" aria-pressed="${app.tab === id && (app.mobilePanelOpen || isDesktop())}">${icon(ic, 20)}<span>${label}</span></button>`,
    ).join('')}</nav>`;
  }

  function renderDefaultPanel() {
    const S = app.S;
    if (app.tab === 'all') {
      const ms = E.matters(S);
      return `<h2>เรื่องค้าง (${ms.length})</h2>
        <p>ไม่ต้องตอบทุกเรื่อง แก้ต้นเหตุแล้วหมุดจะหายไปเอง</p>
        ${ms.map(m => {
          const entry = formatEntry(bundle, m.isCrisis ? 'crisis' : 'matter', m.on, m.v, { year: S.year });
          return `<button type="button" class="matter-row${m.hot ? ' now' : ''}" data-matter="${m.on}"><span>${entry?.title || m.on}</span></button>`;
        }).join('') || '<p>ไม่มีเรื่องค้างในฤดูนี้</p>'}`;
    }
    if (app.tab === 'log') {
      const lines = S.log.map(l => `<p class="ln">${E.SEASONS[l.q]} ${l.y}: ${formatLogLine(bundle, l)}</p>`).join('');
      return `<h2>พงศาวดาร</h2>${lines || '<p>ยังไม่มีบันทึกในรอบนี้</p>'}`;
    }
    const labels = { eco: 'เศรษฐกิจ', dev: 'พัฒนา', army: 'ทัพ', pol: 'การเมือง' };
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
          ? `<p class="save-warn">พบเซฟเวอร์ชันใหม่กว่า (v${saved.version}) ระบบยังไม่ลบเซฟเดิม คุณสามารถเริ่มรอบใหม่ได้</p>`
          : `<p class="save-warn">ไฟล์เซฟเดิมอ่านไม่ได้ ระบบยังไม่ลบเซฟเดิม สามารถกดเริ่มรอบใหม่ได้</p>`;
    }

    const settingsHtml = app.hooks.renderSettings ? app.hooks.renderSettings(app) : '';

    rootEl.innerHTML = `
      <div class="title-screen">
        <div class="title-bg">${sliceSvg(globalThis.UI.screen('title'), 'xMidYMax slice')}</div>
        <div class="title-top">
          <button type="button" class="icon-btn" id="btn-mute" aria-label="${muted ? 'เปิดเสียง' : 'ปิดเสียง'}" aria-pressed="${muted}">
            ${icon(muted ? 'mute' : 'sound', 22)}
          </button>
          <button type="button" class="icon-btn" id="btn-settings" aria-label="ตั้งค่าเกม">
            ${icon('settings', 22)}
          </button>
        </div>
        <div class="title-hero">
          <div class="flag-row">
            <span data-flag="us" data-flag-size="34"></span>
            <div class="title-logo">${globalThis.UI.logo(72)}</div>
            <span data-flag="yuan" data-flag-size="34"></span>
          </div>
          <p class="title-sub">ค.ศ. 1351–1353 · รอบแรก 12 ฤดู หมู่บ้านถึงป้อม</p>
        </div>
        <div class="title-card">
          ${warnHtml}
          <label for="inp-name">ชื่อหมู่บ้านของคุณ
            <input type="text" id="inp-name" class="title-input" maxlength="24" autocomplete="off">
          </label>
          <div>
            <b>ความยาก</b>
            <div class="seg" style="margin-top:4px">
              <button type="button" data-diff="normal" aria-pressed="${app.draft.difficulty === 'normal'}">ปกติ</button>
              <button type="button" data-diff="easy" aria-pressed="${app.draft.difficulty === 'easy'}">ง่าย (กำลังศัตรู 0.8×)</button>
            </div>
          </div>
          <div class="title-actions">
            ${hasValidSave ? `<button type="button" class="g-btn gold" id="btn-continue">เล่นต่อ (ฤดู${E.SEASONS[saved.state.q]} ${saved.state.year})</button>` : ''}
            <button type="button" class="g-btn" id="btn-new">เริ่มปี 1351</button>
          </div>
        </div>
        <div id="settings-host">${settingsHtml}</div>
      </div>
    `;
    const nameInput = rootEl.querySelector('#inp-name');
    if (nameInput) nameInput.value = app.draft.playerName;
    startFlagLoop(rootEl);
    syncSeasonMusic(null);
  }

  function renderIntro() {
    stopFlagLoop();
    const S = app.S;
    rootEl.innerHTML = `
      <div class="title-screen" style="justify-content:flex-end">
        <div class="title-bg">${sliceSvg(globalThis.Scenes.city(1, 'spring', { state: { wall: 'none' } }).svg)}</div>
        <div class="g-scroll overlay-inner" style="position:relative;z-index:2;max-width:460px;margin:auto 0 8px">
          <h2><span data-player-name></span> · ใบไม้ผลิ ค.ศ. 1351</h2>
          <p>คุณเป็นนายด่านตกอับ ดูแลคน 620 คน ข้าวชาวบ้านไม่พอถึงวันเกี่ยว และบนเขามีโจรคอยปล้น</p>
          <p>พาหมู่บ้านให้รอดครบ 3 ปี (12 ฤดู) ขยายกำลังจนตั้งป้อมและผ่านศึกสองทูตในหนาว 1353</p>
          <button type="button" class="g-btn full-btn" id="btn-enter-city">เข้าหมู่บ้าน</button>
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
    const focusId = keepScroll ? document.activeElement?.id : null;

    save();

    const tutorialHtml = app.hooks.renderTutorial ? app.hooks.renderTutorial(app) : '';
    const settingsHtml = app.hooks.renderSettings ? app.hooks.renderSettings(app) : '';

    // หากกำลังอยู่ในหน้าศึกสามแนว (ข้อ 10)
    if (S.activeBattle && app.hooks.renderWar) {
      stopFlagLoop();
      rootEl.innerHTML = `${app.hooks.renderWar(app)}<div id="tut-host">${tutorialHtml}</div><div id="settings-host">${settingsHtml}</div>`;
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
          ${renderTabsHtml()}
        </div>
        <aside class="side-col${app.mobilePanelOpen ? ' open' : ''}" aria-label="แผงงาน">
          ${renderTabsHtml()}
          <div class="work-scroll" id="work-scroll">
            <button type="button" class="work-close" id="btn-close-panel" aria-label="ปิดแผง">${icon('close', 22)}</button>
            ${panelBody}
          </div>
        </aside>
        ${overlayHtml}
        <div id="tut-host">${tutorialHtml}</div>
        <div id="settings-host">${settingsHtml}</div>
      </div>
    `;

    applyPlayerNameText(rootEl, S);
    updateLive();
    startFlagLoop(rootEl);
    const mapOpen = app.tab === 'army' && (app.mobilePanelOpen || isDesktop());
    syncSeasonMusic(S, { mapOpen });

    if (prevScroll) {
      const ws = rootEl.querySelector('.work-scroll');
      if (ws) ws.scrollTop = prevScroll;
    }
    if (focusId) {
      document.getElementById(focusId)?.focus?.({ preventScroll: true });
    }
  }

  function render(keepScroll = false) {
    if (app.screen === 'title') renderTitle();
    else if (app.screen === 'intro') renderIntro();
    else renderGame(keepScroll);
  }

  function startNewGame() {
    unlockAudio();
    playSfx('drumroll');
    const seed = 1 + Math.floor(Math.random() * 9999);
    const S = E.createInitialState(seed, {
      difficulty: app.draft.difficulty,
      name: app.draft.playerName || 'บ้านหินขาว',
      gender: app.draft.gender,
    });
    E.startSeason(S, { eventsData: bundle.events });
    app.S = S;
    app.tab = 'eco';
    app.mobilePanelOpen = false;
    app.screen = 'intro';
    save();
    render();
  }

  function continueSavedGame() {
    unlockAudio();
    const res = readSaved();
    if (!res || !res.ok || !res.state) {
      toast('ไม่พบเซฟที่พร้อมเล่นต่อ');
      return;
    }
    playSfx('page');
    app.S = res.state;
    app.tab = 'eco';
    app.mobilePanelOpen = false;
    app.screen = 'game';
    render();
  }

  function openTab(tabId, anchorId = '') {
    app.tab = tabId;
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
    if (t.id === 'inp-name') {
      app.draft.playerName = t.value;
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

    if (btn?.id === 'btn-mute') {
      unlockAudio();
      if (globalThis.Sound) {
        globalThis.Sound.set('mute', !globalThis.Sound.vol.mute);
      }
      render(true);
      return;
    }

    if (btn?.dataset.diff) {
      app.draft.difficulty = btn.dataset.diff;
      render();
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
      render();
      return;
    }

    if (!app.S) return;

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
      if (id === 'refugee' || id === 'two-envoys') {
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
      if (app.S.crisis?.on === 'refugee') {
        app.tab = 'crisis';
        app.mobilePanelOpen = true;
        render();
        toast('ต้องลงตราสั่งเรื่องคนอพยพก่อนจบฤดู');
        return;
      }
      playSfx('page');
      app.tab = 'end-confirm';
      app.mobilePanelOpen = true;
      render();
      return;
    }
  });

  app.save = save;
  app.readSaved = readSaved;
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
