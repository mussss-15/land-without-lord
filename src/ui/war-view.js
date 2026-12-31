// หน้าศึกสามแนว สองช่วง (War.Stage + War.Engine) พร้อมเซฟสถานะหลังจบทุกยกและแสดงตัวละครผู้เล่นในชุดศึก

import * as E from '../engine/index.js';
import { icon, playerPortrait, prefersReducedMotion } from './assets.js';

const LANE_NAMES = ['ซ้าย', 'กลาง', 'ขวา'];
const ORDERS = {
  charge: ['บุก', 'atk'],
  hold: ['ตั้งรับ', 'def'],
  shoot: ['ยิง', 'shot'],
};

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

function phase2OrderFor(cmd) {
  if (cmd === 'crush') return ['charge', 'charge', 'charge'];
  if (cmd === 'volley') return ['shoot', 'shoot', 'shoot'];
  return ['hold', 'hold', 'hold'];
}

export function attachWarView(app) {
  let stage = null;
  let stageReady = Promise.resolve();
  let busy = false;
  let placeToken = 0;

  function unmountWar() {
    busy = false;
    placeToken++;
    stageReady = Promise.resolve();
    if (stage) {
      stage.stop();
      stage = null;
    }
  }

  function renderIntelHtml(ab) {
    if (ab.ph !== 0) return '';
    const Engine = globalThis.War.Engine;
    const intent = Engine.intent(ab.engine, 1);
    const laneEnemy = l =>
      (ab.engine.sq[1] || [])
        .filter(q => q.lane === l && !q.out)
        .reduce((a, q) => a + q.men, 0);

    return [0, 1, 2]
      .map(l => {
        if (!ab.know) return '<span>ไม่รู้กำลังศัตรู</span>';
        if (!intent[l]) return '<span>แนวว่าง</span>';
        const [topOrd, prob] = Object.entries(intent[l]).sort((a, b) => b[1] - a[1])[0];
        return `<span>${N(laneEnemy(l))} คน<br>น่าจะ${ORDERS[topOrd][0]} ${Math.round(prob * 100)}%</span>`;
      })
      .join('');
  }

  function renderControlsHtml(ab) {
    const eng = ab.engine;
    const ourMen = liveMen(eng, 0);
    const foeMen = liveMen(eng, 1);
    const ourMor = avgMorale(eng, 0);

    const statusLine = `<p class="war-status" id="war-status">ยกที่ <b>${eng.round}/${eng.max}</b> · ฝ่ายเรา <b>${N(ourMen)} คน</b> (ขวัญ ${ourMor}) · ศัตรู <b>${ab.know || ab.ph > 0 ? `${N(foeMen)} คน` : '?'}</b></p>`;

    if (ab.ph === 0) {
      return `
        ${statusLine}
        <div class="ln3">
          ${LANE_NAMES.map(
            (name, l) => `
            <div>
              <b>แนว${name}</b>
              <div class="pm">
                <button type="button" data-war-lane="${l},-3" aria-label="ลดคนแนว${name}">−</button>
                <output id="war-lane-out-${l}">${ab.men[l]}</output>
                <button type="button" data-war-lane="${l},3" aria-label="เพิ่มคนแนว${name}">+</button>
              </div>
              ${Object.entries(ORDERS)
                .map(
                  ([k, [lbl, ic]]) =>
                    `<button type="button" class="od" data-war-ord="${l},${k}" aria-pressed="${ab.ord[l] === k}">${icon(ic, 18)}${lbl}</button>`,
                )
                .join('')}
            </div>`,
          ).join('')}
        </div>
        <button type="button" class="g-btn danger full-btn" id="btn-war-start" style="margin-top:8px">ลั่นกลองเปิดศึก</button>
        <p style="text-align:center;font-size:13px;margin:4px 0 0;color:var(--ink-soft)">บุกชนะยิง · ยิงชนะตั้งรับ · ตั้งรับชนะบุก</p>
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
      const midMen = liveMenInLane(eng, 0, 1);
      return `
        ${statusLine}
        <p style="text-align:center;margin:2px 0 6px"><b>แนวปะทะกันแล้ว (จบยกที่ ${eng.round}) — สั่งการปิดศึก</b></p>
        <div class="four-cmds">
          <button type="button" class="g-btn danger" data-war-p2="crush">ขยี้<small>บุกทุกแนว</small></button>
          <button type="button" class="g-btn" data-war-p2="keep">คุมแนว<small>ตั้งรับทุกแนว</small></button>
          <button type="button" class="g-btn" data-war-p2="volley">ระดมยิง<small>ยิงทุกแนว (ข่มตั้งรับ)</small></button>
          <button type="button" class="g-btn gold" data-war-p2="feint"${midMen < 1 ? ' disabled title="ไม่มีทหารในแนวกลาง"' : ''}>ล่อเข้ากลาง<small>${midMen < 1 ? 'แนวกลางว่าง' : 'ศัตรูบุกเจ็บหนัก'}</small></button>
        </div>
        <button type="button" class="g-btn paper full-btn" data-war-p2="flee" style="margin-top:6px">ถอยทัพ (ยอมแพ้เพื่อรักษาคนไว้)</button>
      `;
    }

    // ph === 2.5: กำลังรันช่วงปิดศึก (กันรีโหลดแล้วเลือกคำสั่งใหม่ซ้ำ)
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
        <div class="war-ctrl" id="war-ctrl">${renderControlsHtml(ab)}</div>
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
    if (ctrl) ctrl.innerHTML = renderControlsHtml(ab);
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
      a.playSfx(i ? 'melee' : 'drumroll');
      ab.engine = Engine.round(ab.engine, ord, i === 0 ? trick : null);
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

    // ปรับจำนวนคน 3 แนว (เฉพาะช่วงจัดทัพ ph === 0 และยังไม่ได้เริ่มรบ round === 0)
    if (btn.dataset.warLane && ab.ph === 0 && ab.engine.round === 0) {
      const [laneStr, deltaStr] = btn.dataset.warLane.split(',');
      const lane = Number(laneStr);
      const delta = Number(deltaStr);
      const others = [0, 1, 2]
        .filter(x => x !== lane)
        .sort((x, y) => (delta > 0 ? ab.men[y] - ab.men[x] : ab.men[x] - ab.men[y]));
      const donor = delta > 0 ? others[0] : lane;
      const take = Math.min(Math.abs(delta), ab.men[donor]);
      if (take > 0) {
        if (delta > 0) {
          ab.men[lane] += take;
          ab.men[others[0]] -= take;
        } else {
          ab.men[lane] -= take;
          ab.men[others[0]] += take;
        }
        const foeArr = ab.engine.sq[1].map(q => [q.u, q.start, q.lane, q.row, q.vet]);
        ab.engine = globalThis.War.Engine.start({
          army: E.army(S, ab.men),
          foe: foeArr,
          field: ab.field,
          tier: ab.engine.tier,
          season: ab.season,
          seed: ab.engine.seed,
          max: ab.engine.max,
          gen: ab.engine.gen[0],
          foeGen: ab.engine.gen[1],
        });
        a.playSfx('click');
        a.save();
        refreshWarControls(a);
        syncStage(a);
      }
      return true;
    }

    // เปลี่ยนคำสั่งแนวใน ph === 0
    if (btn.dataset.warOrd && ab.ph === 0) {
      const [laneStr, ordKey] = btn.dataset.warOrd.split(',');
      ab.ord[Number(laneStr)] = ordKey;
      a.playSfx('click');
      a.save();
      refreshWarControls(a);
      return true;
    }

    // ลั่นกลองเปิดศึก (ช่วงแรก 2 ยก) หรือสู้ต่อหลังรีเฟรชกลางช่วงแรก
    if (btn.id === 'btn-war-start' || btn.id === 'btn-war-resume-p1') {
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

    // คำสั่งช่วงสอง (ขยี้ / คุมแนว / ระดมยิง / ล่อเข้ากลาง / ถอย) + ล็อก ph = 2.5 กันรีโหลดเปลี่ยนแผน
    if ((btn.dataset.warP2 && ab.ph === 2) || (btn.id === 'btn-war-resume-p2' && ab.ph === 2.5)) {
      const cmd = btn.dataset.warP2 || ab.p2Cmd || 'keep';
      busy = true;
      (async () => {
        try {
          await stageReady;
          if (cmd === 'flee') {
            a.playSfx('rout');
            ab.engine = globalThis.War.Engine.flee(ab.engine);
            ab.ph = 3;
            a.save();
            busy = false;
            refreshWarControls(a);
            syncStage(a);
            return;
          }
          const isResume = ab.ph === 2.5;
          ab.ph = 2.5;
          ab.p2Cmd = cmd;
          a.save();
          refreshWarControls(a);

          const ord = phase2OrderFor(cmd);
          const trick = !isResume && cmd === 'feint' ? { k: 'feint', lane: 1 } : null;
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
