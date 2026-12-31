// หน้าตั้งค่า (Settings): ปรับเสียงเพลง/เสียงเอฟเฟกต์, ปิดเสียง, เปิด/ปิดสอนเล่น, เซฟตอนนี้, กลับหน้าแรกล็อบบี้

import * as E from '../engine/index.js';
import { icon } from './assets.js';

function getVol() {
  const v = globalThis.Sound?.vol || { music: 1.0, sfx: 0.9, mute: false };
  return {
    music: Math.round((Number.isFinite(v.music) ? v.music : 1.0) * 100),
    sfx: Math.round((Number.isFinite(v.sfx) ? v.sfx : 0.9) * 100),
    mute: Boolean(v.mute),
  };
}

function formatSavedTime(ts) {
  if (!ts) return 'ระบบบันทึกอัตโนมัติทุกการกระทำ';
  try {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `บันทึกล่าสุดเวลา ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} น.`;
  } catch {
    return 'บันทึกเรียบร้อยแล้ว';
  }
}

export function attachSettings(app) {
  app.settingsOpen = false;

  function renderSettingsModal(a) {
    if (!a.settingsOpen) return '';
    const vol = getVol();
    const inGame = Boolean(a.S && a.screen !== 'title');
    const tutOn = Boolean(a.S?.tutorial?.enabled);

    return `
      <div class="overlay-screen settings-backdrop" role="dialog" aria-modal="true" aria-label="ตั้งค่าเกม" id="modal-settings">
        <div class="overlay-inner settings-card">
          <div class="settings-head">
            <h2>${icon('settings', 24)} ตั้งค่าเกม</h2>
            <button type="button" class="icon-btn" id="btn-settings-close" aria-label="ปิดหน้าตั้งค่า">
              ${icon('close', 20)}
            </button>
          </div>

          <div class="settings-sec">
            <h3>เสียง</h3>
            <label class="sl-lab" for="sl-vol-music">
              <b>${icon('music', 18)} เสียงเพลง</b>
              <output id="out-vol-music">${vol.music}%</output>
            </label>
            <input class="g-range" type="range" id="sl-vol-music" min="0" max="100" value="${vol.music}">

            <label class="sl-lab" for="sl-vol-sfx">
              <b>${icon('sound', 18)} เสียงเอฟเฟกต์</b>
              <output id="out-vol-sfx">${vol.sfx}%</output>
            </label>
            <input class="g-range" type="range" id="sl-vol-sfx" min="0" max="100" value="${vol.sfx}">

            <label class="toggle-row" for="chk-mute">
              <span>ปิดเสียงทั้งหมด</span>
              <input type="checkbox" class="g-toggle" id="chk-mute"${vol.mute ? ' checked' : ''}>
            </label>
          </div>

          ${
            inGame
              ? `<div class="settings-sec">
                   <h3>การเล่น</h3>
                   <label class="toggle-row" for="chk-tut-enabled">
                     <span>แสดงคำแนะนำสอนเล่น</span>
                     <input type="checkbox" class="g-toggle" id="chk-tut-enabled"${tutOn ? ' checked' : ''}>
                   </label>
                 </div>
                 <div class="settings-sec">
                   <h3>บันทึกและล็อบบี้</h3>
                   <p class="settings-meta" id="settings-save-status">
                     ฤดู${E.SEASONS[a.S.q]} ค.ศ. ${a.S.year} · ${formatSavedTime(a.lastSavedAt)}
                   </p>
                   <div class="settings-btns">
                     <button type="button" class="g-btn full-btn" id="btn-save-now">
                       ${icon('save', 20)} บันทึกเซฟตอนนี้
                     </button>
                     <button type="button" class="g-btn paper full-btn" id="btn-back-title">
                       ${icon('back', 20)} กลับหน้าแรกล็อบบี้
                     </button>
                   </div>
                 </div>`
              : ''
          }

          <button type="button" class="g-btn gold full-btn" id="btn-settings-done" style="margin-top:8px">
            ${inGame ? 'กลับเข้าเกม' : 'ปิดหน้าตั้งค่า'}
          </button>
        </div>
      </div>
    `;
  }

  function refreshHost(a) {
    let host = document.getElementById('settings-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'settings-host';
      a.root.appendChild(host);
    }
    host.innerHTML = renderSettingsModal(a);
  }

  app.hooks.renderSettings = renderSettingsModal;

  app.openSettings = () => {
    app.unlockAudio();
    app.settingsOpen = true;
    app.playSfx('page');
    refreshHost(app);
  };

  app.closeSettings = () => {
    if (!app.settingsOpen) return;
    app.settingsOpen = false;
    app.playSfx('click');
    refreshHost(app);
  };

  // รองรับปุ่ม Escape ปิดหน้าตั้งค่า
  globalThis.addEventListener?.('keydown', e => {
    if (e.key === 'Escape' && app.settingsOpen) {
      app.closeSettings();
    }
  });

  const prevInput = app.hooks.onInput;
  app.hooks.onInput = (a, e) => {
    const t = e.target;
    if (t.id === 'sl-vol-music') {
      const pct = Math.max(0, Math.min(100, Number(t.value) || 0));
      a.unlockAudio();
      if (globalThis.Sound) {
        globalThis.Sound.set('music', pct / 100);
        if (pct > 0 && globalThis.Sound.vol.mute) {
          globalThis.Sound.set('mute', false);
          const muteChk = document.getElementById('chk-mute');
          if (muteChk) muteChk.checked = false;
        }
      }
      const out = document.getElementById('out-vol-music');
      if (out) out.textContent = `${pct}%`;
      return true;
    }
    if (t.id === 'sl-vol-sfx') {
      const pct = Math.max(0, Math.min(100, Number(t.value) || 0));
      a.unlockAudio();
      if (globalThis.Sound) {
        globalThis.Sound.set('sfx', pct / 100);
        if (pct > 0 && globalThis.Sound.vol.mute) {
          globalThis.Sound.set('mute', false);
          const muteChk = document.getElementById('chk-mute');
          if (muteChk) muteChk.checked = false;
        }
      }
      const out = document.getElementById('out-vol-sfx');
      if (out) out.textContent = `${pct}%`;
      return true;
    }
    return prevInput?.(a, e) || false;
  };

  const prevChange = app.hooks.onChange;
  app.hooks.onChange = (a, e) => {
    const t = e.target;
    if (t.id === 'sl-vol-sfx') {
      a.playSfx('stamp');
      return true;
    }
    if (t.id === 'sl-vol-music') {
      return true;
    }
    if (t.id === 'chk-mute') {
      a.unlockAudio();
      globalThis.Sound?.set?.('mute', Boolean(t.checked));
      if (!t.checked) a.playSfx('click');
      const muteBtn = document.getElementById('btn-mute');
      if (muteBtn) {
        muteBtn.setAttribute('aria-pressed', String(Boolean(t.checked)));
      }
      return true;
    }
    if (t.id === 'chk-tut-enabled' && a.S) {
      a.S.tutorial ||= { enabled: true, seen: [] };
      a.S.tutorial.enabled = Boolean(t.checked);
      a.save();
      a.playSfx('click');
      const tutHost = document.getElementById('tut-host');
      if (tutHost && a.hooks.renderTutorial) {
        tutHost.innerHTML = a.hooks.renderTutorial(a);
      }
      return true;
    }
    return prevChange?.(a, e) || false;
  };

  const prevClick = app.hooks.onClick;
  app.hooks.onClick = (a, e, btn) => {
    if (btn?.id === 'btn-settings') {
      a.openSettings();
      return true;
    }
    if (btn?.id === 'btn-settings-close' || btn?.id === 'btn-settings-done') {
      a.closeSettings();
      return true;
    }
    if (!btn && a.settingsOpen && e.target.id === 'modal-settings') {
      a.closeSettings();
      return true;
    }
    if (btn?.id === 'btn-save-now' && a.S) {
      a.save();
      a.playSfx('stamp');
      const statusEl = document.getElementById('settings-save-status');
      if (statusEl) {
        statusEl.textContent = `ฤดู${E.SEASONS[a.S.q]} ค.ศ. ${a.S.year} · ${formatSavedTime(a.lastSavedAt)}`;
      }
      a.toast('บันทึกเกมเรียบร้อยแล้ว');
      return true;
    }
    if (btn?.id === 'btn-back-title') {
      if (a.S) a.save();
      a.setSessionActive?.(false);
      a.settingsOpen = false;
      a.mobilePanelOpen = false;
      a.hooks.unmountWar?.();
      a.playSfx('page');
      a.screen = 'title';
      a.render();
      return true;
    }
    if (a.settingsOpen) return true;
    return prevClick?.(a, e, btn) || false;
  };
}
