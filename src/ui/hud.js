// แถบบน (HUD): หน้าผู้เล่น (กดเปิดประวัติ/ยศได้), ชื่อตัวละคร/ฐาน, ฤดู, คำสั่ง, ปิดเสียง, ตั้งค่า และทรัพยากร+ชีพจรเมืองสด

import { calendar, forecast, idle, people, R, runOut, SEASONS } from '../engine/index.js';
import { icon, playerPortrait, rankTitle } from './assets.js';

const N = x => R(x).toLocaleString('en');

function deltaHtml(n) {
  const rounded = R(n || 0);
  if (rounded === 0) return '';
  const cls = rounded > 0 ? 'up' : 'dn';
  const sign = rounded > 0 ? '+' : '';
  return `<small class="${cls}">${sign}${N(rounded)}</small>`;
}

export function renderHudBar(S) {
  const f = forecast(S);
  const ppl = people(S);
  const idl = idle(S);
  const gapMonth = runOut(calendar(S));

  const resItems = [
    ['rice', 'ยุ้ง', S.home.store, f.store, 'ข้าวยุ้งหลวง (สือ)'],
    ['gold', 'เงิน', S.home.silver, f.silver, 'เงินในคลัง (ตำลึง)'],
    ['wood', 'ไม้', S.home.wood, f.wood, 'ไม้สำรอง (ท่อน)'],
    ['iron', 'เหล็ก', S.home.iron, f.iron, 'เหล็กสำรอง (ชั่ง)'],
  ];

  const row1 = resItems
    .map(
      ([k, lbl, val, delta, title]) =>
        `<div class="hud-item" title="${title}">${icon(k, 18)}<em class="hud-val"><span class="hud-lbl">${lbl}</span><b>${N(val)}</b>${deltaHtml(delta)}</em></div>`,
    )
    .join('');

  const popWarn = ppl < 350 ? ' warn-txt' : '';
  const houseWarn = gapMonth > 0 ? ' warn-txt' : '';
  const idleNote = idl > 15 ? ' up-txt' : '';

  const row2 = `
    <div class="hud-vitals">
      <span class="vital-chip${popWarn}" title="ประชากรทั้งหมด (ต่ำกว่า 250 ฐานล่ม)">คน <b>${N(ppl)}</b></span>
      <span class="vital-chip${houseWarn}" title="ข้าวชาวบ้าน (สือ)">ข้าวบ้าน <b>${N(S.home.house)}</b>${gapMonth ? `<small class="dn"> หมดด.${gapMonth}</small>` : deltaHtml(f.house)}</span>
      <span class="vital-chip" title="ทหารประจำการ">ทหาร <b>${N(S.home.men)}</b></span>
      <span class="vital-chip${idleNote}" title="แรงงานว่าง">ว่าง <b>${N(idl)}</b></span>
    </div>
  `;

  return `<div class="hud-res">${row1}</div>${row2}`;
}

export function renderTopShell(S, muted = false) {
  const expr = S.stats.hungry > 0 && S.home.heart < 35 ? 'sad' : S.home.heart >= 65 ? 'happy' : 'neutral';
  const dots = Array.from({ length: S.home.ordersMax }, (_, i) =>
    `<u class="${i < S.home.orders ? 'on' : ''}"></u>`,
  ).join('');
  const age = S.player.age || 24;

  return `
    <div class="who-bar">
      <button type="button" class="who-face" id="btn-player-profile" aria-label="ดูข้อมูลตัวละครและเส้นทางยศ" title="ข้อมูลตัวละครและยศ">
        ${playerPortrait(S, expr)}
      </button>
      <div class="who-meta">
        <div class="who-title"><span class="who-rank">${rankTitle(S.player.rank)}</span> <span data-player-name></span></div>
        <div class="who-season"><span data-home-name></span> · ${SEASONS[S.q]} ${S.year} · อายุ ${age}</div>
      </div>
      <div class="who-right">
        <div class="ord-box" aria-label="คำสั่งเหลือ ${S.home.orders} จาก ${S.home.ordersMax}">
          <b>คำสั่ง ${S.home.orders}/${S.home.ordersMax}</b>
          <div class="ord-dots">${dots}</div>
        </div>
        <button type="button" class="icon-btn" id="btn-mute" aria-label="${muted ? 'เปิดเสียง' : 'ปิดเสียง'}" aria-pressed="${muted}">
          ${icon(muted ? 'mute' : 'sound', 20)}
        </button>
        <button type="button" class="icon-btn" id="btn-settings" aria-label="ตั้งค่าเกม">
          ${icon('settings', 20)}
        </button>
      </div>
    </div>
    <div class="hud-bar" data-live="hud">${renderHudBar(S)}</div>
  `;
}

// ใส่ชื่อตัวละครและชื่อฐานด้วย textContent เท่านั้นตามกฎความปลอดภัย KIT.md
export function applyPlayerNameText(rootEl, S) {
  rootEl.querySelectorAll('[data-player-name]').forEach(el => {
    el.textContent = S.player.name || 'เฉินอี้';
  });
  rootEl.querySelectorAll('[data-home-name]').forEach(el => {
    el.textContent = S.home.name || 'บ้านหินขาว';
  });
}
