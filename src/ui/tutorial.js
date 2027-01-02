// คำแนะนำสั้นๆ ในโทนผู้ช่วยประจำด่าน (เก็บ 6 คีย์ตรง catalog.json เพื่อใช้ภาพ UI.tutorial() ได้ครบ)

import * as E from '../engine/index.js';

export const TUTORIAL_TIPS = Object.freeze({
  city: {
    title: 'ตรวจด่านก่อนออกคำสั่ง',
    text: 'แตะหมุดบนภาพเมืองเพื่อฟังรายงานปัญหา แตะรูปของท่านมุมซ้ายบนเพื่อดูยศและประวัติส่วนตัว',
  },
  season: {
    title: 'ข้าวสองกองและฤดูหนาว',
    text: 'เก็บเกี่ยวได้สามฤดู ใบไม้ร่วงได้ข้าวมากสุด ส่วนฤดูหนาวทำนาไม่ได้ต้องตุนข้าวและฟืนให้พอ',
  },
  orders: {
    title: 'อ่านทางศัตรูก่อนลั่นกลอง',
    text: 'บุกชนะยิง · ยิงชนะตั้งรับ · ตั้งรับชนะบุก หากมีหอสังเกตการณ์จะเห็นแผนศัตรูแต่ละแนว',
  },
  lanes: {
    title: 'จัดกำลังสามแนว',
    text: 'ย้ายกำลังระหว่างซ้าย กลาง ขวาได้ก่อนเปิดศึก หลังปะทะสองยกจึงสั่งปิดเกมหรือถอยรักษาคน',
  },
  map: {
    title: 'ห้าหมู่บ้านรอบลุ่มน้ำ',
    text: 'ส่งทหารคุ้มครองหรือแจกข้าวเพื่อซื้อใจให้เข้าร่วม อย่าปล่อยหมู่บ้านที่อยู่กับเราโล่งไร้คนเฝ้า',
  },
  loyal: {
    title: 'คุมใจนายทัพใต้บังคับบัญชา',
    text: 'นายทัพจำทุกคำสั่งที่ท่านให้ ฟังถ้อยคำและเรื่องในใจของเขาแล้วให้บำเหน็จให้ตรงนิสัย',
  },
});

export function pickTutorialKey(app) {
  const S = app.S;
  if (!S || !S.tutorial?.enabled) return null;
  if (S.stats?.over || (S.done >= E.FORT.act1Seasons && !S.sandbox?.continued)) return null;

  const seen = new Set(S.tutorial.seen || []);

  // จอศึกสามแนว: แสดงคำแนะนำเฉพาะตอนจัดทัพ (ph === 0)
  if (S.activeBattle) {
    if (S.activeBattle.ph !== 0) return null;
    if (!seen.has('orders')) return 'orders';
    if (!seen.has('lanes')) return 'lanes';
    return null;
  }

  // ไม่ซ้อนทับหน้าอีเวนท์ใหญ่ อีเวนท์ท้องถิ่น อีเวนท์ทางเลือก วิกฤต หรือม้วนสรุปสิ้นฤดู
  if (
    S.events?.activeModal ||
    S.local?.lastChoiceOutcome ||
    E.getPendingIncident(S) ||
    (S.turnPhase === 'play' && E.getActiveChoiceInstance(S)) ||
    S.crisis ||
    S.turnPhase === 'report'
  ) {
    return null;
  }
  if (app.tab === 'profile' || app.tab === 'end-confirm') return null;

  // แท็บทัพปี 2+: แผนที่ห้าหมู่บ้าน และนายทัพเมื่อมาร่วมทัพแล้ว
  if (app.tab === 'army') {
    if (S.officers?.list?.length > 0 && !seen.has('loyal')) return 'loyal';
    if (S.year >= 1352 && !seen.has('map')) return 'map';
    return null;
  }

  if (!app.mobilePanelOpen && !seen.has('city')) return 'city';
  if (app.tab === 'eco' && !seen.has('season')) return 'season';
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
      <aside class="tut-card${inWar ? ' in-war' : ''}" id="tut-card" data-tut-key="${key}" aria-label="คำแนะนำ">
        <div class="tut-top">
          <div class="tut-img" aria-hidden="true">${svg}</div>
          <div class="tut-body">
            <b><img class="tut-hand" src="./game-kit/ui/hand.svg" alt="" aria-hidden="true">${tip.title}</b>
            <p>${tip.text}</p>
          </div>
        </div>
        <div class="tut-actions">
          <button type="button" class="g-btn paper" id="btn-tut-off">ปิดคำแนะนำ</button>
          <button type="button" class="g-btn gold" id="btn-tut-ok" data-tut-dismiss="${key}">รับทราบ</button>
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
      a.toast('ปิดคำแนะนำแล้ว');
      return true;
    }

    return prevClick?.(a, e, btn) || false;
  };
}
