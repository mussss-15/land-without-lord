// จุดเริ่มต้นของเกม: โหลดเนื้อเรื่องและบูตแอป

import { loadContent } from './content/loader.js';
import { createApp } from './ui/app.js';
import { attachPanels } from './ui/panels.js';
import { attachModals } from './ui/modals.js';
import { attachWarView } from './ui/war-view.js';
import { attachTutorial } from './ui/tutorial.js';
import { attachSettings } from './ui/settings.js';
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
    globalThis.__LWL_APP__ = app;
    const resumed = await app.bootResume();
    if (!resumed) {
      app.render();
    }
  } catch (err) {
    console.error('Boot failed:', err);
    root.innerHTML = `<div class="boot-screen"><p>โหลดเกมไม่สำเร็จ กรุณาเปิดผ่านเว็บเซิร์ฟเวอร์</p></div>`;
  }
}

boot();
