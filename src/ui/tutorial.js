// คำแนะนำเบื้องต้นจังหวะแรก (ข้อ 12): ใช้ UI.tutorial() และ game-kit/ui/hand.svg
// ไม่บังคับอ่าน ไม่ใช่คำถาม ก ข ค ปิดรายหัวข้อหรือปิดถาวรได้ทันที และเก็บสถานะลง Save Schema v2

import * as E from '../engine/index.js';

export const TUTORIAL_TIPS = Object.freeze({
  city: {
    title: 'ดูเมืองและหมุดเรื่องค้าง',
    text: 'แตะหมุดบนภาพเมืองหรือแท็บ 5 งานด้านล่างเพื่อแก้ต้นเหตุโดยตรง เมื่อแก้แล้วหมุดจะหายไปเอง',
  },
  season: {
    title: 'หนึ่งตาคือหนึ่งฤดู',
    text: 'แถบเลื่อนแรงงาน ภาษี และส่วยปรับได้ฟรีไม่จำกัด ปฏิทินข้าว 12 เดือนจะขยับสด ส่วนคำสั่งสำคัญใช้โควตาคำสั่งประจำฤดู',
  },
  orders: {
    title: 'คำสั่งสามอย่างข่มกันเป็นวง',
    text: 'บุกชนะยิง · ยิงชนะตั้งรับ · ตั้งรับชนะบุก หากสืบหรือมีหอคอย จะเห็นแนวโน้มคำสั่งศัตรูก่อนเปิดศึก',
  },
  lanes: {
    title: 'จัดกำลังสามแนว สองช่วง',
    text: 'กด +/− ย้ายคนระหว่างแนวซ้าย กลาง ขวาได้ก่อนลั่นกลอง จบช่วงแรก 2 ยกแล้วเลือกคำสั่งปิดศึกหรือถอยรักษาคน',
  },
  map: {
    title: 'ห้าหมู่บ้านรอบข้าง',
    text: 'แตะจุดหมู่บ้านบนแผนที่เพื่อส่งทหารคุ้มครองหรือแจกข้าว ครบ 3 แต้มจะเข้าร่วมเอง และอย่าปล่อยหมู่บ้านที่เข้าร่วมแล้วโล่งไร้ทหารเฝ้า',
  },
  loyal: {
    title: 'นายทัพและบัญชีใจ',
    text: 'นายทัพจำเรื่องรางวัล ข้าวทัพ และคำสั่งเป็นเหตุการณ์จริง ไม่ใช่เลขแต้ม หมั่นดูคำพูดกับเรื่องในใจล่าสุดและให้รางวัลให้ตรงใจ',
  },
});

export function pickTutorialKey(app) {
  const S = app.S;
  if (!S || !S.tutorial?.enabled) return null;
  if (S.stats?.over || S.done >= E.FORT.act1Seasons) return null;

  const seen = new Set(S.tutorial.seen || []);

  // จอศึกสามแนว: แสดงคำแนะนำเฉพาะตอนจัดทัพ (ph === 0) เพื่อไม่บังช่วงปะทะหรือสรุปผล
  if (S.activeBattle) {
    if (S.activeBattle.ph !== 0) return null;
    if (!seen.has('orders')) return 'orders';
    if (!seen.has('lanes')) return 'lanes';
    return null;
  }

  // ไม่ซ้อนทับหน้าอีเวนท์ใหญ่ วิกฤต หรือม้วนสรุปสิ้นฤดู
  if (S.events?.activeModal || S.crisis || S.turnPhase === 'report') return null;

  // แท็บทัพปี 2+: สอนแผนที่ห้าหมู่บ้าน และนายทัพคนแรกเมื่อมาแล้ว
  if (app.tab === 'army') {
    if (S.officers?.list?.length > 0 && !seen.has('loyal')) return 'loyal';
    if (S.year >= 1352 && !seen.has('map')) return 'map';
  }

  // แท็บเศรษฐกิจหรือเริ่มปี 1
  if (!seen.has('city')) return 'city';
  if ((app.tab === 'eco' || app.mobilePanelOpen) && !seen.has('season')) return 'season';
  return null;
}

export function attachTutorial(app) {
  function renderTutorial(a) {
    const key = pickTutorialKey(a);
    if (!key) return '';
    const tip = TUTORIAL_TIPS[key];
    if (!tip) return '';
    const svg = globalThis.UI?.tutorial ? globalThis.UI.tutorial(key) : '';
    const inWar = Boolean(a.S?.activeBattle);

    return `
      <aside class="tut-card${inWar ? ' in-war' : ''}" id="tut-card" data-tut-key="${key}" aria-label="คำแนะนำเบื้องต้น">
        <div class="tut-top">
          <div class="tut-img" aria-hidden="true">${svg}</div>
          <div class="tut-body">
            <b><img class="tut-hand" src="./game-kit/ui/hand.svg" alt="" aria-hidden="true">${tip.title}</b>
            <p>${tip.text}</p>
          </div>
        </div>
        <div class="tut-actions">
          <button type="button" class="g-btn paper" id="btn-tut-off">ปิดคำแนะนำทั้งหมด</button>
          <button type="button" class="g-btn gold" id="btn-tut-ok" data-tut-dismiss="${key}">เข้าใจแล้ว</button>
        </div>
      </aside>
    `;
  }

  function refreshHost(a) {
    const host = document.getElementById('tut-host');
    if (host) {
      host.innerHTML = renderTutorial(a);
    }
  }

  app.hooks.renderTutorial = renderTutorial;

  const prevClick = app.hooks.onClick;
  app.hooks.onClick = (a, e, btn) => {
    const S = a.S;
    if (S && btn?.id === 'btn-tut-ok' && btn.dataset.tutDismiss) {
      const k = btn.dataset.tutDismiss;
      S.tutorial ||= { enabled: true, seen: [] };
      if (!S.tutorial.seen.includes(k)) {
        S.tutorial.seen.push(k);
      }
      a.playSfx('click');
      a.save();
      refreshHost(a);
      return true;
    }

    if (S && btn?.id === 'btn-tut-off') {
      S.tutorial ||= { enabled: true, seen: [] };
      S.tutorial.enabled = false;
      a.playSfx('click');
      a.save();
      refreshHost(a);
      a.toast('ปิดคำแนะนำทั้งหมดแล้ว');
      return true;
    }

    return prevClick?.(a, e, btn) || false;
  };
}
