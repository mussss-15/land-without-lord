// หน้าศึกสามแนว สองช่วง (War.Stage + War.Engine)
// รองรับจัดทัพ 4 สาย (1 Front Branch + 1 Ranged ต่อแนว), Preset 3 แบบ, สลับแนว, Action 2 รายแนว + กลศึกเลือกแนว และ Reload-Safe 100%

import * as E from '../engine/index.js';
import { icon, playerPortrait, prefersReducedMotion } from './assets.js';

const LANE_NAMES = ['ซ้าย', 'กลาง', 'ขวา'];
const ORDERS = {
  charge: ['บุก', 'atk'],
  hold: ['ตั้งรับ', 'def'],
  shoot: ['ยิง', 'shot'],
};
const PRESETS = [
  ['balanced', 'สมดุล'],
  ['right-hammer', 'ตีปีกขวา'],
  ['center-hold', 'รับกลาง'],
];

const N = x => Math.round(x).toLocaleString('en');

function battleTitle(ab) {
  const who = E.FACTION_NAMES[ab.attacker] || ab.attacker;
  if (ab.where === 'camp') return 'บุกรังโจรบนเขา';
  if (ab.where === 'village') return `บุกยึด ${E.villageName(ab.targetVillageId)}`;
  if (ab.where === 'forage') return `ต้านกองหาเสบียงฝ่าย${who}`;
  if (ab.where === 'close') return `ศึกใหญ่ปลายปี 1353 · ต้านทัพฝ่าย${who}`;
  if (ab.where === 'arrest') return 'จับกุมนายทัพที่ขัดขืน';
  if (ab.targetVillageId) return `โจรบุก ${E.villageName(ab.targetVillageId)}`;
  return 'โจรลงมาปล้น';
}

function foeFactionColor(ab) {
  if (ab.attacker === 'yuan') return 'yuan';
  if (ab.attacker === 'rebel') return 'song';
  if (ab.attacker === 'village') return 'neutral';
  return 'bandit';
}

function liveMen(engine, side) {
  return (engine?.sq?.[side] || []).filter(q => !q.out && q.men > 0).reduce((a, q) => a + q.men, 0);
}

function liveMenInLane(engine, side, lane) {
  return (engine?.sq?.[side] || [])
    .filter(q => !q.out && q.men > 0 && q.lane === lane)
    .reduce((a, q) => a + q.men, 0);
}

function avgMorale(engine, side) {
  const squads = (engine?.sq?.[side] || []).filter(q => !q.out && q.men > 0);
  if (!squads.length) return 0;
  return Math.round(squads.reduce((a, q) => a + q.mor, 0) / squads.length);
}

function ensureFormationArrays(ab) {
  if (!Array.isArray(ab.laneBranch) || ab.laneBranch.length !== 3) {
    ab.laneBranch = ['spear', 'spear', 'spear'];
  }
  if (!Array.isArray(ab.laneRanged) || ab.laneRanged.length !== 3) {
    ab.laneRanged = ab.men.map(n => Math.floor(Math.max(0, Math.round(n)) / 3));
  }
  if (!Array.isArray(ab.laneMen) || ab.laneMen.length !== 3) {
    ab.laneMen = ab.men.map((n, l) => Math.max(0, Math.round(n) - (ab.laneRanged[l] || 0)));
  }
}

export function attachWarView(app) {
  let stage = null;
  let stageReady = Promise.resolve();
  let busy = false;
  let placeToken = 0;
  let swapPickLane = null;
  let bannerTimer = null;

  function unmountWar() {
    busy = false;
    swapPickLane = null;
    clearTimeout(bannerTimer);
    bannerTimer = null;
    placeToken++;
    stageReady = Promise.resolve();
    if (stage) {
      stage.stop();
      stage = null;
    }
  }

  function showTrickBanner(text) {
    const cvBox = document.querySelector('.war-cv');
    if (!cvBox) return;
    let el = cvBox.querySelector('.war-trick-banner');
    if (!el) {
      el = document.createElement('div');
      el.className = 'war-trick-banner';
      el.setAttribute('role', 'status');
      cvBox.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      el.classList.remove('show');
    }, prefersReducedMotion() ? 1400 : 2200);
  }

  // เปิดข่าวกรองทั้งใน Action 1 (ph === 0) และ Action 2 (ph === 2 — เห็นกำลังศัตรูที่เหลือ + แนวโน้มคำสั่งรอบถัดไปเสมอ!)
  function renderIntelHtml(ab) {
    if (ab.ph !== 0 && ab.ph !== 2) return '';
    const Engine = globalThis.War.Engine;
    const intent = Engine.intent(ab.engine, 1);
    const canSee = ab.ph === 2 || Boolean(ab.know);
    const laneEnemy = l =>
      (ab.engine.sq[1] || [])
        .filter(q => q.lane === l && !q.out && q.men > 0)
        .reduce((a, q) => a + q.men, 0);

    return [0, 1, 2]
      .map(l => {
        if (!canSee) return '<span>ไม่รู้กำลังศัตรู</span>';
        const cnt = laneEnemy(l);
        if (!intent[l] || cnt < 1) return '<span>แนวว่าง</span>';
        const [topOrd, prob] = Object.entries(intent[l]).sort((a, b) => b[1] - a[1])[0];
        return `<span>${N(cnt)} คน<br>น่าจะ${ORDERS[topOrd][0]} ${Math.round(prob * 100)}%</span>`;
      })
      .join('');
  }

  function renderControlsHtml(S, ab) {
    ensureFormationArrays(ab);
    const eng = ab.engine;
    const ourMen = liveMen(eng, 0);
    const foeMen = liveMen(eng, 1);
    const ourMor = avgMorale(eng, 0);

    const statusLine = `<p class="war-status" id="war-status">ยกที่ <b>${eng.round}/${eng.max}</b> · ฝ่ายเรา <b>${N(ourMen)} คน</b> (ขวัญ ${ourMor}) · ศัตรู <b>${ab.know || ab.ph > 0 ? `${N(foeMen)} คน` : '?'}</b></p>`;

    if (ab.ph === 0) {
      const distinctFront = new Set(ab.laneBranch.filter((_, l) => (ab.laneMen[l] || 0) > 0)).size;
      const canSwap = distinctFront > 1 || new Set(ab.laneBranch).size > 1;
      const currentPreset = ab.preset || 'balanced';

      return `
        ${statusLine}
        <div class="war-preset-row" role="group" aria-label="แผนจัดทัพด่วน">
          ${PRESETS.map(
            ([id, lbl]) =>
              `<button type="button" class="war-preset-btn" data-war-preset="${id}" aria-pressed="${currentPreset === id}">${lbl}</button>`,
          ).join('')}
        </div>
        ${
          swapPickLane !== null
            ? `<p class="war-swap-hint">กำลังสลับ<b>แนว${LANE_NAMES[swapPickLane]}</b> — แตะปุ่มสลับของอีกแนวเพื่อย้ายสายแนวหน้า</p>`
            : ''
        }
        <div class="ln3">
          ${LANE_NAMES.map((name, l) => {
            const bId = ab.laneBranch[l] || 'spear';
            const bMeta = E.UNIT_BRANCHES[bId] || E.UNIT_BRANCHES.spear;
            const unitName = E.branchTierName(S, bId);
            const frontCnt = ab.laneMen[l] || 0;
            const backCnt = ab.laneRanged[l] || 0;
            const isPicking = swapPickLane === l;
            return `
            <div class="war-lane-card${isPicking ? ' picking' : ''}" data-war-lane-card="${l}">
              <div class="war-lane-top">
                <b>แนว${name}</b>
                <span class="war-branch-tag" data-lane-branch="${bId}">${bMeta.short}</span>
              </div>
              <div class="war-unit-sub">${unitName}</div>
              <div class="war-split-meta">หน้า ${N(frontCnt)} · ยิง ${N(backCnt)}</div>
              ${
                canSwap
                  ? `<button type="button" class="war-swap-btn${isPicking ? ' active' : ''}" data-war-swap-lane="${l}">${
                      isPicking ? 'เลือกแนวที่จะสลับ' : swapPickLane !== null ? 'สลับมาที่นี่' : 'สลับสายแนวหน้า'
                    }</button>`
                  : ''
              }
              <div class="pm">
                <button type="button" data-war-lane="${l},-3" aria-label="ลดคนแนว${name}">−</button>
                <output id="war-lane-out-${l}">${ab.men[l]}</output>
                <button type="button" data-war-lane="${l},3" aria-label="เพิ่มคนแนว${name}">+</button>
              </div>
              ${Object.entries(ORDERS)
                .map(
                  ([k, [lbl, ic]]) =>
                    `<button type="button" class="od" data-war-ord="${l},${k}" aria-pressed="${ab.ord[l] === k}">${icon(ic, 16)}${lbl}</button>`,
                )
                .join('')}
            </div>`;
          }).join('')}
        </div>
        <button type="button" class="g-btn danger full-btn" id="btn-war-start" style="margin-top:8px">ลั่นกลองเปิดศึก</button>
        <p class="war-tri-hint">บุกชนะยิง · ยิงชนะตั้งรับ · ตั้งรับชนะบุก | หอกชนะม้า · ดาบชนะหอก · ม้าชนะยิง</p>
      `;
    }

    if (ab.ph === 1) {
      return `
        ${statusLine}
        <p style="text-align:center;font-weight:700">กำลังรบช่วงแรก (ยกที่ ${eng.round})</p>
        ${
          !busy && !eng.over
            ? `<button type="button" class="g-btn danger full-btn" id="btn-war-resume-p1">สู้ต่อจากยกที่ ${eng.round}</button>`
            : ''
        }
      `;
    }

    if (ab.ph === 2) {
      const tricks = E.availableTricks(S, ab);
      const armed = ab.p2Trick && !tricks.used ? ab.p2Trick : null;
      const armedMeta = armed ? tricks.list.find(t => t.k === armed.k && t.available) : null;
      const targetLane = armedMeta?.needsLane ? (armed?.lane ?? tricks.defaultLane) : null;

      return `
        ${statusLine}
        <p class="war-p2-lead"><b>ปะทะช่วงแรกแล้ว (จบยกที่ ${eng.round}) — ปรับคำสั่งรายแนวและเลือกกลศึก</b></p>
        <div class="ln3 ln3-p2" id="war-p2-lanes">
          ${LANE_NAMES.map((name, l) => {
            const uCnt = liveMenInLane(eng, 0, l);
            const eCnt = liveMenInLane(eng, 1, l);
            return `
              <div class="war-lane-card">
                <div class="war-lane-top">
                  <b>แนว${name}</b>
                  <span class="war-lane-vs">เรา ${N(uCnt)}</span>
                </div>
                <div class="war-unit-sub">ศัตรู ${N(eCnt)} คน</div>
                ${Object.entries(ORDERS)
                  .map(
                    ([k, [lbl, ic]]) =>
                      `<button type="button" class="od" data-war-ord="${l},${k}" aria-pressed="${ab.ord[l] === k}"${uCnt < 1 ? ' disabled' : ''}>${icon(ic, 16)}${lbl}</button>`,
                  )
                  .join('')}
              </div>
            `;
          }).join('')}
        </div>

        <div class="war-trick-box" id="war-trick-box">
          <div class="war-trick-head">
            <b>กลศึก (1 ครั้งต่อศึก)</b>
            <span>${tricks.used ? 'ใช้ไปแล้ว' : armedMeta ? `เตรียมใช้: ${armedMeta.th}` : 'ไม่ใช้กลศึก'}</span>
          </div>
          <div class="war-trick-grid" role="group" aria-label="เลือกกลศึก">
            ${tricks.list
              .map(
                t => `
                  <button type="button" class="war-trick-btn${t.warnCold ? ' warn-cold' : ''}" data-war-trick="${t.k}" aria-pressed="${armedMeta?.k === t.k}"${t.available ? '' : ' disabled'} title="${t.reason || t.desc}">
                    <b>${t.th}</b>
                    <small>${t.available ? (t.warnCold ? 'ไฟเบาลง' : t.needsLane ? 'เลือกแนว' : 'ทั้งทัพ') : t.reason}</small>
                  </button>
                `,
              )
              .join('')}
          </div>
          ${armedMeta ? `<p class="war-trick-desc">${armedMeta.desc}</p>` : ''}
          ${
            armedMeta?.needsLane
              ? `<div class="war-trick-lane-row" role="group" aria-label="เลือกแนวเป้าหมายของกลศึก">
                   <span class="war-trick-target-lbl">เป้าหมาย: แนว${LANE_NAMES[targetLane]} (เปลี่ยนได้)</span>
                   <div class="seg seg-3">
                     ${[0, 1, 2]
                       .map(
                         l =>
                           `<button type="button" data-war-trick-lane="${l}" aria-pressed="${targetLane === l}">แนว${LANE_NAMES[l]} (${N(tricks.foeByLane[l])})</button>`,
                       )
                       .join('')}
                   </div>
                 </div>`
              : ''
          }
        </div>

        <div class="war-p2-foot">
          <button type="button" class="g-btn paper" id="btn-war-flee">ถอยทัพ</button>
          <button type="button" class="g-btn danger" id="btn-war-p2-go">ลั่นกลองสู้ต่อ (ยก ${eng.round + 1}–${eng.max})</button>
        </div>
      `;
    }

    // ph === 2.5: กำลังรันช่วงปิดศึก (กันรีโหลดแล้วเปลี่ยนแผนซ้ำ)
    if (ab.ph === 2.5) {
      return `
        ${statusLine}
        <p style="text-align:center;font-weight:700">กำลังโรมรันช่วงปิดศึก (ยกที่ ${eng.round})</p>
        ${
          !busy && !eng.over
            ? `<button type="button" class="g-btn danger full-btn" id="btn-war-resume-p2">สู้ต่อจากยกที่ ${eng.round}</button>`
            : ''
        }
      `;
    }

    // ph === 3: จบศึกแล้ว แสดงผลจาก War.Engine.result(eng)
    const res = globalThis.War.Engine.result(eng);
    const dead = res.us.reduce((a, x) => a + x.dead, 0);
    const kill = res.foe.reduce((a, x) => a + x.dead, 0);
    const back = res.us.reduce((a, x) => a + x.back, 0);

    return `
      ${statusLine}
      <div style="display:flex;gap:12px;align-items:center;margin:6px 0">
        ${globalThis.UI.stamp(res.win ? 'victory' : 'defeat', 78)}
        <ul class="kv" style="flex:1;margin:0">
          <li>ผลศึก <b>${res.why}</b></li>
          <li>ฝ่ายเราตาย <b>${N(dead)} คน</b></li>
          <li>รักษาหายกลับมา <b>${N(back)} คน</b></li>
          <li>ศัตรูตาย <b>${N(kill)} คน</b></li>
          ${res.captured ? `<li>เชลยยอมแพ้ <b>${N(res.captured)} คน</b></li>` : ''}
        </ul>
      </div>
      <button type="button" class="g-btn full-btn" id="btn-war-finish">รับทราบผลศึก</button>
    `;
  }

  function renderWar(a) {
    const ab = a.S.activeBattle;
    const fieldName = globalThis.War.Engine.FIELD[ab.field]?.th || ab.field;
    const queueNote =
      a.S.pendingBattles?.length > 0 ? ` · เหลืออีก ${a.S.pendingBattles.length} กอง` : '';
    const portraitSvg = playerPortrait(a.S, ab.ph === 3 ? (ab.engine.over?.win ? 'happy' : 'angry') : 'angry', {
      inBattle: true,
    });

    return `
      <div class="war-screen" id="war-screen" data-ph="${ab.ph}" data-round="${ab.engine.round}">
        <div class="war-head">
          <div class="war-hero-face" aria-hidden="true">${portraitSvg}</div>
          <div class="war-head-info">
            <b>${battleTitle(ab)}</b>
            <span>${fieldName}${queueNote}</span>
          </div>
          <button type="button" class="icon-btn" id="btn-settings" aria-label="ตั้งค่าเกม">
            ${icon('settings', 20)}
          </button>
        </div>
        <div class="war-cv">
          <canvas id="war-canvas" aria-label="สนามรบสามแนว"></canvas>
          <div class="war-intel" id="war-intel">${renderIntelHtml(ab)}</div>
        </div>
        <div class="war-ctrl" id="war-ctrl">${renderControlsHtml(a.S, ab)}</div>
      </div>
    `;
  }

  function syncStage(a) {
    const ab = a.S?.activeBattle;
    if (!ab || !stage) return Promise.resolve();
    const tok = ++placeToken;
    const st = stage;
    const bgSvg = globalThis.Scenes.battle(ab.field, ab.season, { clean: true });
    stageReady = st.set(ab.engine, bgSvg, ['us', foeFactionColor(ab)]).then(() => {
      if (tok !== placeToken || stage !== st) return;
      if (!ab.know && ab.ph === 0) {
        st.sq.forEach(q => {
          if (q.side) q.gone = 1;
        });
        st.draw();
      }
    });
    return stageReady;
  }

  function mountWar(a) {
    unmountWar();
    const cv = document.getElementById('war-canvas');
    if (!cv || !a.S?.activeBattle) return;
    stage = new globalThis.War.Stage(cv);
    stage.speed = prefersReducedMotion() ? 6 : 1.5;
    stage.run();
    syncStage(a);
  }

  function refreshWarControls(a) {
    const ab = a.S?.activeBattle;
    if (!ab) return;
    const screen = document.getElementById('war-screen');
    if (screen) {
      screen.dataset.ph = String(ab.ph);
      screen.dataset.round = String(ab.engine.round);
    }
    const intel = document.getElementById('war-intel');
    if (intel) intel.innerHTML = renderIntelHtml(ab);
    const ctrl = document.getElementById('war-ctrl');
    if (ctrl) ctrl.innerHTML = renderControlsHtml(a.S, ab);
    const tutHost = document.getElementById('tut-host');
    if (tutHost && a.hooks.renderTutorial) {
      tutHost.innerHTML = a.hooks.renderTutorial(a);
    }
  }

  async function runRounds(a, maxSteps, ord, trick = null) {
    const ab = a.S?.activeBattle;
    if (!ab) return false;
    const Engine = globalThis.War.Engine;
    const st = stage;
    await stageReady;
    if (st && stage !== st) return false;

    for (let i = 0; i < maxSteps && !ab.engine.over; i++) {
      const roundTrick = i === 0 ? trick : null;
      if (roundTrick && !ab.trickUsed) {
        a.playSfx('horn');
        const tInfo = Engine.TRICK?.[roundTrick.k];
        const tLabel = tInfo?.th || roundTrick.k;
        const laneSuffix = tInfo?.lane ? ` · แนว${LANE_NAMES[roundTrick.lane ?? 1]}` : '';
        showTrickBanner(`กลศึก: ${tLabel}${laneSuffix}`);
      } else {
        a.playSfx(i ? 'melee' : 'drumroll');
      }
      ab.engine = Engine.round(ab.engine, ord, roundTrick);
      if (roundTrick) {
        ab.trickUsed = true;
      }
      a.save();
      refreshWarControls(a);

      if (st && stage === st) {
        st.speed = prefersReducedMotion() ? 6 : 1.5;
        await st.play(ab.engine);
        if (stage !== st) return false;
      }
    }
    return true;
  }

  app.hooks.renderWar = renderWar;
  app.hooks.mountWar = mountWar;
  app.hooks.unmountWar = unmountWar;

  app.hooks.launchOffensiveBattle = (a, spec) => {
    a.playSfx('horn');
    E.startInteractiveBattle(a.S, spec, { warEngine: globalThis.War.Engine });
    a.save();
    a.render();
  };

  const prevClick = app.hooks.onClick;
  app.hooks.onClick = (a, e, btn) => {
    const S = a.S;
    if (!S?.activeBattle) return prevClick?.(a, e, btn) || false;
    if (!btn || busy) return true;
    const ab = S.activeBattle;
    ensureFormationArrays(ab);

    // Preset จัดทัพด่วน (สมดุล / ตีปีกขวา / รับกลาง) ใน Action 1 (ph === 0)
    if (btn.dataset.warPreset && ab.ph === 0 && ab.engine.round === 0) {
      const preset = btn.dataset.warPreset;
      const totalMen = ab.men.reduce((acc, n) => acc + n, 0);
      const formation = E.buildBattleFormation(S, totalMen, preset);
      ab.preset = preset;
      ab.laneBranch = [...formation.laneBranch];
      ab.laneMen = [...formation.laneMen];
      ab.laneRanged = [...formation.laneRanged];
      ab.men = [...formation.men];
      ab.ord = [...formation.ord];
      swapPickLane = null;
      E.rebuildBattleEngine(S, ab, globalThis.War.Engine);
      a.playSfx('click');
      a.save();
      refreshWarControls(a);
      syncStage(a);
      return true;
    }

    // สลับสายแนวหน้าระหว่าง 2 แนว (รักษา INV-WAR-1: ≤ 1 Front Branch ต่อแนว)
    if (btn.dataset.warSwapLane !== undefined && ab.ph === 0 && ab.engine.round === 0) {
      const lane = Number(btn.dataset.warSwapLane);
      if (swapPickLane === null) {
        swapPickLane = lane;
        a.playSfx('click');
        refreshWarControls(a);
      } else if (swapPickLane === lane) {
        swapPickLane = null;
        a.playSfx('click');
        refreshWarControls(a);
      } else {
        const other = swapPickLane;
        [ab.laneBranch[lane], ab.laneBranch[other]] = [ab.laneBranch[other], ab.laneBranch[lane]];
        [ab.laneMen[lane], ab.laneMen[other]] = [ab.laneMen[other], ab.laneMen[lane]];
        ab.men = [0, 1, 2].map(l => ab.laneMen[l] + ab.laneRanged[l]);
        swapPickLane = null;
        E.rebuildBattleEngine(S, ab, globalThis.War.Engine);
        a.playSfx('march');
        a.save();
        refreshWarControls(a);
        syncStage(a);
      }
      return true;
    }

    // โยกจำนวนคนระหว่าง 3 แนว (Action 1: โยกแนวหน้าถ้าสายเดียวกัน ไม่งั้นโยกพลยิงเพื่อไม่ให้สายประชิดซ้อนกัน!)
    if (btn.dataset.warLane && ab.ph === 0 && ab.engine.round === 0) {
      const [laneStr, deltaStr] = btn.dataset.warLane.split(',');
      const lane = Number(laneStr);
      const delta = Number(deltaStr);
      const sameBranchPeers = [0, 1, 2].filter(x => x !== lane && ab.laneBranch[x] === ab.laneBranch[lane]);
      let moved = false;

      if (sameBranchPeers.length > 0) {
        const peers = [...sameBranchPeers].sort((x, y) =>
          delta > 0 ? ab.laneMen[y] - ab.laneMen[x] : ab.laneMen[x] - ab.laneMen[y],
        );
        const donor = delta > 0 ? peers[0] : lane;
        const take = Math.min(Math.abs(delta), ab.laneMen[donor]);
        if (take > 0) {
          if (delta > 0) {
            ab.laneMen[lane] += take;
            ab.laneMen[peers[0]] -= take;
          } else {
            ab.laneMen[lane] -= take;
            ab.laneMen[peers[0]] += take;
          }
          moved = true;
        }
      } else {
        // เมื่อ 3 แนวเป็นคนละสายกันหมด โยกพลยิง (row: 1) แทนเพื่อรักษา INV-WAR-1
        const peers = [0, 1, 2]
          .filter(x => x !== lane)
          .sort((x, y) => (delta > 0 ? ab.laneRanged[y] - ab.laneRanged[x] : ab.laneRanged[x] - ab.laneRanged[y]));
        const donor = delta > 0 ? peers[0] : lane;
        const take = Math.min(Math.abs(delta), ab.laneRanged[donor]);
        if (take > 0) {
          if (delta > 0) {
            ab.laneRanged[lane] += take;
            ab.laneRanged[peers[0]] -= take;
          } else {
            ab.laneRanged[lane] -= take;
            ab.laneRanged[peers[0]] += take;
          }
          moved = true;
        }
      }

      if (moved) {
        ab.men = [0, 1, 2].map(l => ab.laneMen[l] + ab.laneRanged[l]);
        E.rebuildBattleEngine(S, ab, globalThis.War.Engine);
        a.playSfx('click');
        a.save();
        refreshWarControls(a);
        syncStage(a);
      }
      return true;
    }

    // เปลี่ยนคำสั่งรายแนว (ใช้ได้ทั้ง Action 1: ph === 0 และ Action 2: ph === 2!)
    if (btn.dataset.warOrd && (ab.ph === 0 || ab.ph === 2)) {
      const [laneStr, ordKey] = btn.dataset.warOrd.split(',');
      ab.ord[Number(laneStr)] = ordKey;
      a.playSfx('click');
      a.save();
      refreshWarControls(a);
      return true;
    }

    // เลือก / ยกเลิกกลศึกใน Action 2 (ph === 2)
    if (btn.dataset.warTrick && ab.ph === 2) {
      const k = btn.dataset.warTrick;
      const tricks = E.availableTricks(S, ab);
      const tMeta = tricks.list.find(t => t.k === k && t.available);
      if (!tMeta) return true;
      if (ab.p2Trick?.k === k) {
        ab.p2Trick = null;
      } else {
        ab.p2Trick = tMeta.needsLane ? { k, lane: tricks.defaultLane } : { k, lane: 1 };
      }
      a.playSfx('click');
      a.save();
      refreshWarControls(a);
      return true;
    }

    // เปลี่ยนแนวเป้าหมายของกลศึกใน Action 2
    if (btn.dataset.warTrickLane !== undefined && ab.ph === 2 && ab.p2Trick) {
      ab.p2Trick = { k: ab.p2Trick.k, lane: Number(btn.dataset.warTrickLane) };
      a.playSfx('click');
      a.save();
      refreshWarControls(a);
      return true;
    }

    // ลั่นกลองเปิดศึก (ช่วงแรก 2 ยก) หรือสู้ต่อหลังรีเฟรชกลางช่วงแรก
    if (btn.id === 'btn-war-start' || btn.id === 'btn-war-resume-p1') {
      swapPickLane = null;
      busy = true;
      (async () => {
        try {
          await stageReady;
          const reveal = ab.ph === 0 && !ab.know;
          ab.ph = 1;
          a.save();
          refreshWarControls(a);
          if (reveal && stage) {
            stage.sq.forEach(q => {
              if (q.side) q.gone = 0;
            });
            stage.draw();
          }
          const remain = Math.max(1, 2 - ab.engine.round);
          const ok = await runRounds(a, remain, ab.ord, null);
          if (!ok) return;
          ab.ph = ab.engine.over ? 3 : 2;
          a.save();
          if (ab.ph === 3) {
            a.playSfx(ab.engine.over.win ? 'win' : 'lose');
          }
          busy = false;
          refreshWarControls(a);
        } finally {
          busy = false;
        }
      })();
      return true;
    }

    // ถอยทัพใน Action 2
    if (btn.id === 'btn-war-flee' && ab.ph === 2) {
      busy = true;
      (async () => {
        try {
          await stageReady;
          a.playSfx('rout');
          ab.engine = globalThis.War.Engine.flee(ab.engine);
          ab.ph = 3;
          a.save();
          busy = false;
          refreshWarControls(a);
          syncStage(a);
        } finally {
          busy = false;
        }
      })();
      return true;
    }

    // Action 2 -> ช่วงปิดศึก (ยก 3-6) ด้วยคำสั่งรายแนว ab.ord + กลศึก ab.p2Trick (Reload-Safe 100%)
    if ((btn.id === 'btn-war-p2-go' && ab.ph === 2) || (btn.id === 'btn-war-resume-p2' && ab.ph === 2.5)) {
      busy = true;
      (async () => {
        try {
          await stageReady;
          const isResume = ab.ph === 2.5;
          ab.ph = 2.5;
          a.save();
          refreshWarControls(a);

          const ord = [...ab.ord];
          const trick = !ab.trickUsed && ab.p2Trick && (!isResume || ab.engine.round <= 2) ? { ...ab.p2Trick } : null;
          const leftRounds = Math.max(1, ab.engine.max - ab.engine.round);
          const ok = await runRounds(a, leftRounds, ord, trick);
          if (!ok) return;
          ab.ph = 3;
          a.save();
          a.playSfx(ab.engine.over?.win ? 'win' : 'lose');
          busy = false;
          refreshWarControls(a);
        } finally {
          busy = false;
        }
      })();
      return true;
    }

    // จบศึก -> เรียก finishActiveBattle ไปศึกถัดไปหรือม้วนสรุป/กลับเมือง
    if (btn.id === 'btn-war-finish' && ab.ph === 3) {
      unmountWar();
      const res = globalThis.War.Engine.result(ab.engine);
      E.finishActiveBattle(S, res, {
        warEngine: globalThis.War.Engine,
        eventsData: a.bundle.events,
      });
      if (S.turnPhase === 'two-envoys') {
        a.draft.envoys = { yuanRice: 0, yuanMen: 0, rebelRice: 0, rebelMen: 0 };
        a.playSfx('horn');
      } else if (S.turnPhase === 'report') {
        a.playSfx('gong');
      } else {
        a.playSfx('page');
      }
      a.save();
      a.render();
      return true;
    }

    return true;
  };
}
