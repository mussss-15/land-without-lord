// จุดเริ่มต้นของเกม: โหลดเนื้อเรื่องและบูตแอป

import { loadContent } from './content/loader.js';
import { createApp } from './ui/app.js';
import { attachPanels } from './ui/panels.js';
import { attachModals } from './ui/modals.js';
import { attachWarView } from './ui/war-view.js';
import { attachTutorial } from './ui/tutorial.js';
import { attachSettings } from './ui/settings.js';
import { attachCompendium } from './ui/compendium.js';
import { installAudioEngine } from './ui/audio.js';

async function boot() {
  const root = document.getElementById('app');
  try {
    installAudioEngine();
    const bundle = await loadContent('.');
    const app = createApp(root, bundle);
    attachPanels(app);
    attachModals(app);
    attachWarView(app);
    attachTutorial(app);
    attachSettings(app);
    attachCompendium(app);
    globalThis.__LWL_APP__ = app;
    let resumed = false;
    try {
      resumed = await app.bootResume();
    } catch (resumeErr) {
      console.error('Auto-resume failed, falling back to title:', resumeErr);
      app.S = null;
      app.screen = 'title';
      app.setSessionActive(false);
    }
    if (!resumed) {
      app.render();
    }
  } catch (err) {
    console.error('Boot failed:', err);
    const detail = String(err?.message || err || '').slice(0, 140);
    root.innerHTML = `
      <div class="boot-screen" style="padding:20px;text-align:center;max-width:420px;margin:auto">
        <p style="font-weight:700;margin:0 0 6px">โหลดข้อมูลเกมไม่สำเร็จ</p>
        <p style="font-size:13px;opacity:0.85;margin:0 0 12px">${detail || 'สัญญาณเน็ตอาจขาดช่วงหรือไฟล์แคชค้าง'}</p>
        <div style="display:grid;gap:8px;width:100%">
          <button type="button" class="g-btn gold" id="btn-boot-retry">ลองโหลดใหม่</button>
          <button type="button" class="g-btn paper" id="btn-boot-reset-session">กลับหน้าแรก (ไม่ลบเซฟ)</button>
        </div>
      </div>
    `;
    document.getElementById('btn-boot-retry')?.addEventListener('click', () => {
      location.reload();
    });
    document.getElementById('btn-boot-reset-session')?.addEventListener('click', () => {
      try {
        localStorage.setItem('lwl-session-active-v1', '0');
      } catch {
        // ignore
      }
      location.reload();
    });
  }
}

boot();
