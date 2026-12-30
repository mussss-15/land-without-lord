// แถบบน (HUD): หน้าผู้เล่น ยศ ชื่อ (ใส่ด้วย textContent เท่านั้น) ฤดู คำสั่ง และทรัพยากรพร้อม +/- สด

import { forecast, R, SEASONS } from '../engine/index.js';
import { icon, playerPortrait, rankTitle } from './assets.js';

const N = x => R(x).toLocaleString('en');

function deltaHtml(n) {
  const rounded = R(n || 0);
  const cls = rounded > 0 ? 'up' : rounded < 0 ? 'dn' : '';
  const sign = rounded > 0 ? '+' : '';
  return `<small class="${cls}">${sign}${N(rounded)}</small>`;
}

export function renderHudBar(S) {
  const f = forecast(S);
  const items = [
    ['rice', S.home.store, f.store, 'ข้าวยุ้งหลวง (สือ)'],
    ['gold', S.home.silver, f.silver, 'เงิน (ตำลึง)'],
    ['wood', S.home.wood, f.wood, 'ไม้ (ท่อน)'],
    ['iron', S.home.iron, f.iron, 'เหล็ก (ชั่ง)'],
  ];
  return items
    .map(
      ([k, val, delta, title]) =>
        `<div class="hud-item" title="${title}">${icon(k, 22)}<em class="hud-val">${N(val)}${deltaHtml(delta)}</em></div>`,
    )
    .join('');
}

export function renderTopShell(S, muted) {
  const expr = S.stats.hungry > 0 && S.home.heart < 35 ? 'sad' : S.home.heart >= 65 ? 'happy' : 'neutral';
  const dots = Array.from({ length: S.home.ordersMax }, (_, i) =>
    `<u class="${i < S.home.orders ? 'on' : ''}"></u>`,
  ).join('');

  return `
    <div class="who-bar">
      <div class="who-face">${playerPortrait(S, expr)}</div>
      <div class="who-meta">
        <div class="who-title"><span class="who-rank">${rankTitle(S.player.rank)}</span> <span data-player-name></span></div>
        <div class="who-season">ฤดู${SEASONS[S.q]} ค.ศ. ${S.year} (ฤดูที่ ${S.done + 1}/12 · ${S.tier >= 2 ? 'ป้อม' : 'หมู่บ้าน'})</div>
      </div>
      <div class="who-right">
        <div class="ord-box" aria-label="คำสั่งเหลือ ${S.home.orders} จาก ${S.home.ordersMax}">
          <b>คำสั่ง ${S.home.orders}/${S.home.ordersMax}</b>
          <div class="ord-dots">${dots}</div>
        </div>
        <button type="button" class="icon-btn" id="btn-mute" aria-label="${muted ? 'เปิดเสียง' : 'ปิดเสียง'}" aria-pressed="${muted}">
          ${icon(muted ? 'mute' : 'sound', 22)}
        </button>
      </div>
    </div>
    <div class="hud-bar" data-live="hud">${renderHudBar(S)}</div>
  `;
}

// ใส่ชื่อผู้เล่นด้วย textContent เท่านั้นตามกฎความปลอดภัย KIT.md
export function applyPlayerNameText(rootEl, S) {
  rootEl.querySelectorAll('[data-player-name]').forEach(el => {
    el.textContent = S.player.name;
  });
}
