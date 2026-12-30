// หน้าวิกฤต (refugee, two-envoys), อีเวนท์ใหญ่เต็มจอ (รองรับ picture_first), ม้วนสรุปสิ้นฤดู และหน้าจบ 12 ฤดู

import * as E from '../engine/index.js';
import { formatEntry, getSeasonNews } from '../content/loader.js';
import { picture, rankTitle, sliceSvg } from './assets.js';
import { renderCalendarHtml, renderChronicleHtml } from './panels.js';

const N = x => Math.round(x).toLocaleString('en');

function renderEventModal(app) {
  const S = app.S;
  const ev = S.events.activeModal;
  if (!ev) return '';
  const hasFirst = Boolean(ev.picture_first) && app.draft.eventStep === 0;
  const picRef = hasFirst ? ev.picture_first : ev.picture;
  const picSvg = picRef ? sliceSvg(picture(picRef, S.player.gender)) : '';

  const changesHtml = (ev.changes || []).map(line => `<li>${line}</li>`).join('');

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="${ev.title}" id="modal-event">
      <div class="overlay-inner">
        ${picSvg ? `<div class="overlay-pic">${picSvg}</div>` : ''}
        <p class="badge gold">เหตุการณ์ใหญ่ · ฤดู${E.SEASONS[S.q]} ค.ศ. ${ev.y}</p>
        <h2>${ev.title}</h2>
        ${
          hasFirst
            ? `<p>มีข่าวลือและสัญญาณประหลาดปรากฏขึ้นก่อนพายุใหญ่จะมาถึง...</p>
               <button type="button" class="g-btn full-btn" id="btn-event-next">ดูเหตุการณ์ที่เกิดขึ้น</button>`
            : `<p>${ev.text}</p>
               ${changesHtml ? `<h3>สิ่งที่เปลี่ยนบนแผ่นดิน</h3><ul class="wl">${changesHtml}</ul>` : ''}
               <button type="button" class="g-btn full-btn" id="btn-event-ack">รับทราบ</button>`
        }
      </div>
    </div>
  `;
}

function renderRefugeeModal(app) {
  const S = app.S;
  const crowd = S.local.crowd;
  app.draft.admitN = Math.max(0, Math.min(crowd, Math.round(app.draft.admitN || 0)));
  const entry = formatEntry(app.bundle, 'crisis', 'refugee', { n: crowd }, { year: S.year });

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="ใบสั่งรับคนอพยพ" id="modal-refugee">
      <div class="overlay-inner">
        <div class="overlay-pic">${sliceSvg(picture('big:refugee', S.player.gender))}</div>
        <h2>${entry?.title || `คนอพยพ ${N(crowd)} คน`}</h2>
        <p>${entry?.text || ''}</p>
        <label class="sl-lab" for="sl-admit-n">
          <b>จำนวนที่จะเปิดรับ</b>
          <span data-live="admit-n">${N(app.draft.admitN)} คน</span>
        </label>
        <input class="g-range" type="range" id="sl-admit-n" min="0" max="${crowd}" value="${app.draft.admitN}">
        <label style="display:flex;align-items:center;gap:10px;min-height:44px;margin:4px 0 8px;font-weight:600">
          <input type="checkbox" class="g-check" id="chk-admit-strong"${app.draft.admitStrong ? ' checked' : ''}>
          คัดคนมีแรงก่อน (ได้แรงงานมากขึ้น แต่ชาวบ้านไม่พอใจ)
        </label>
        <ul class="kv2" data-live="admit-summary"></ul>
        <div data-live="cal-admit"></div>
        <div class="two-col-btns" style="margin-top:8px">
          <button type="button" class="g-btn paper" id="btn-refugee-later">ดูเมืองก่อน</button>
          <button type="button" class="g-btn" id="btn-refugee-submit">ลงตราสั่งการ</button>
        </div>
      </div>
    </div>
  `;
}

function renderTwoEnvoysModal(app) {
  const S = app.S;
  const crisis = S.crisis;
  const askRice = crisis.rice;
  const askMen = crisis.men;
  const entry = formatEntry(app.bundle, 'crisis', 'two-envoys', { rice: askRice, men: askMen }, { year: S.year });
  const of = app.draft.envoys;

  const maxYuanRice = Math.min(askRice, Math.max(0, Math.floor(S.home.store) - of.rebelRice));
  const maxRebelRice = Math.min(askRice, Math.max(0, Math.floor(S.home.store) - of.yuanRice));
  const maxYuanMen = Math.min(askMen, Math.max(0, S.home.men - of.rebelMen));
  const maxRebelMen = Math.min(askMen, Math.max(0, S.home.men - of.yuanMen));

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="ใบสั่งสองทูต" id="modal-envoys">
      <div class="overlay-inner">
        <div class="overlay-pic">${sliceSvg(picture('story:envoy', S.player.gender))}</div>
        <p class="badge gold">ศึกปิดองก์ 1 · ท้ายฤดูหนาว ค.ศ. 1353</p>
        <h2>${entry?.title || 'ทูตสองฝ่ายมาถึงวันเดียวกัน'}</h2>
        <p>${entry?.text || ''}</p>
        <p class="warn">ก่อนตั้งรับศึก ระบบจะเรียกทหารเฝ้าหมู่บ้านทุกแห่งกลับเข้าป้อมทั้งหมด</p>

        <h3>ฝ่ายราชสำนักหยวน (ขอข้าว ${N(askRice)} สือ · ทหาร ${N(askMen)} คน)</h3>
        <label class="sl-lab" for="sl-env-yr"><b>ส่งข้าวให้หยวน</b><span data-live="env-yr">${N(of.yuanRice)} สือ</span></label>
        <input class="g-range" type="range" id="sl-env-yr" min="0" max="${maxYuanRice}" value="${Math.min(of.yuanRice, maxYuanRice)}">
        <label class="sl-lab" for="sl-env-ym"><b>ส่งทหารให้หยวน</b><span data-live="env-ym">${N(of.yuanMen)} คน</span></label>
        <input class="g-range" type="range" id="sl-env-ym" min="0" max="${maxYuanMen}" value="${Math.min(of.yuanMen, maxYuanMen)}">

        <h3>ฝ่ายโพกผ้าแดง (ขอข้าว ${N(askRice)} สือ · ทหาร ${N(askMen)} คน)</h3>
        <label class="sl-lab" for="sl-env-rr"><b>ส่งข้าวให้ผ้าแดง</b><span data-live="env-rr">${N(of.rebelRice)} สือ</span></label>
        <input class="g-range" type="range" id="sl-env-rr" min="0" max="${maxRebelRice}" value="${Math.min(of.rebelRice, maxRebelRice)}">
        <label class="sl-lab" for="sl-env-rm"><b>ส่งทหารให้ผ้าแดง</b><span data-live="env-rm">${N(of.rebelMen)} คน</span></label>
        <input class="g-range" type="range" id="sl-env-rm" min="0" max="${maxRebelMen}" value="${Math.min(of.rebelMen, maxRebelMen)}">

        <div class="vill-card" style="margin-top:8px" data-live="envoys-preview"></div>
        <button type="button" class="g-btn danger full-btn" id="btn-envoys-submit">ลงตราสั่งการและเข้าตั้งรับบนกำแพง</button>
      </div>
    </div>
  `;
}

function renderEnvoysPreviewHtml(S, offers) {
  const ev = E.evaluateTwoEnvoys(S, offers);
  const attackerName = E.FACTION_NAMES[ev.attacker] || ev.attacker;
  const modeLabel =
    ev.mode === 'both'
      ? `ส่งครบทั้งสองฝ่าย (ความสนิทตัน 55, ไม่มีคนช่วย, กำลังผู้บุก ${ev.scale.toFixed(1)}×)`
      : ev.mode === 'one'
        ? `ส่งครบให้ฝ่าย${E.FACTION_NAMES[ev.gaveTo]} (กำลังผู้บุก 1.0×${ev.helpMen ? ` · ได้ทัพหนุน +${ev.helpMen} คน` : ''})`
        : `ไม่มีฝ่ายไหนได้ครบ (ไม่มีคนช่วย, กำลังผู้บุก ${ev.scale.toFixed(2)}×)`;

  return `
    <b>คาดการณ์ก่อนศึกปิดองก์</b>
    <ul class="kv" style="margin-top:6px">
      <li>ผลใบสั่ง <b>${modeLabel}</b></li>
      <li>ฝ่ายที่จะยกมาตีป้อม <b class="bad">ฝ่าย${attackerName}</b></li>
      <li>กำลังผู้บุกที่คาดการณ์ <b class="bad" id="envoys-foe-total">${N(ev.foeTotal)} คน (${ev.scale.toFixed(2)}×)</b></li>
      <li>กำลังป้องกันของเรา (รวมเรียกเฝ้าหมู่บ้านกลับ) <b>${N(ev.defenders)} คน</b></li>
      <li>ข้าวยุ้งหลวงคงเหลือ <b>${N(ev.remainingStore)} สือ</b></li>
    </ul>
  `;
}

function renderSeasonReportModal(app) {
  const S = app.S;
  const rep = S.lastReport || { y: S.year, q: S.q, built: [], battles: [], rumors: [], officerEvents: [] };
  const row = (label, val, bad = false) => (val ? `<li class="${bad ? 'bad' : ''}">${label}<b>${val}</b></li>` : '');

  const battlesRows = (rep.battles || [])
    .map(b =>
      row(
        b.win ? `ชนะศึก (${b.where === 'close' ? 'ปิดองก์' : b.where === 'forage' ? 'กองเสบียง' : 'โจรปล้น'})` : `แพ้ศึก (${b.where === 'close' ? 'ปิดองก์' : b.where === 'forage' ? 'กองเสบียง' : 'โจรปล้น'})`,
        b.win ? `เสียทหาร ${N(b.dead)} คน` : b.loot ? `เสียข้าว ${N(b.loot)} สือ · เสียทหาร ${N(b.dead)} คน` : `เสียทหาร ${N(b.dead)} คน`,
        !b.win,
      ),
    )
    .join('');

  // ข่าวจากข้างนอก: 1. ข่าวลืออีเวนท์ใหญ่ -> 2. ลาง/นายทัพ -> 3. ข่าวแผ่นดิน (กรองซ้ำแล้ว)
  const rumorsHtml = (rep.rumors || [])
    .filter(r => r.text)
    .map(r => `<p class="ln rumor"><b>ข่าวลือ:</b> ${r.text}</p>`)
    .join('');

  const officerHtml = (rep.officerEvents || [])
    .map(ev => {
      if (ev.type === 'omen') {
        const txt = formatEntry(
          app.bundle,
          'omen',
          ev.key,
          { name: ev.name, faction: ev.faction },
          { year: S.year, want: ev.want, seed: S.done },
        );
        return `<p class="ln omen"><b>ลางผิดปกติ:</b> ${txt?.text || ev.name}</p>`;
      }
      if (ev.type === 'leave') {
        return `<p class="ln omen"><b>นายทัพลาออก:</b> ${ev.name} คืนตราประจำตำแหน่งแล้วจากไป</p>`;
      }
      return '';
    })
    .join('');

  const newsItems = getSeasonNews(app.bundle, S, rep.y, rep.q);
  const newsHtml = newsItems.map(n => `<p class="ln">เดือน ${n.m}: ${n.text}</p>`).join('');
  const willFinish = Boolean(S.stats.over || S.done + 1 >= E.FORT.act1Seasons);

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="ม้วนสรุปสิ้นฤดู" id="modal-report">
      <div class="overlay-inner g-scroll">
        <h2>สิ้นฤดู${E.SEASONS[rep.q]} ค.ศ. ${rep.y}</h2>
        <ul class="kv">
          ${row('เกี่ยวข้าวได้', rep.harvest && `${N(rep.harvest)} สือ`)}
          ${row('ภาษีเข้ายุ้งหลวง', rep.tax && `${N(rep.tax)} สือ`)}
          ${row('ล้นยุ้ง เสียไป', rep.spoil && `${N(rep.spoil)} สือ`, true)}
          ${row('ส่งส่วยหยวน', rep.sent && `${N(rep.sent)} สือ`)}
          ${row('ส่งข้าวผ้าแดง', rep.sentRebel && `${N(rep.sentRebel)} สือ`)}
          ${row('ได้ไม้จากป่า', rep.wood && `${N(rep.wood)} ท่อน`)}
          ${row('ได้เงินงานช่าง', rep.silver && `${N(rep.silver)} ตำลึง`)}
          ${row('รายได้หมู่บ้านการค้า', rep.villageSilver && `${N(rep.villageSilver)} ตำลึง`)}
          ${row('ทำอาวุธใหม่', rep.sets && `${N(rep.sets)} ชุด`)}
          ${row('ใช้ฟืนหน้าหนาว', rep.fire && `${N(rep.fire)} ท่อน`)}
          ${row('ฝนแล้งทำให้ข้าวเสีย', rep.drought && `${N(rep.drought)} สือ`, true)}
          ${row('คลองช่วยข้าวไว้ได้', rep.saved && `${N(rep.saved)} สือ`)}
          ${row('อดตาย', rep.starved && `${N(rep.starved)} คน`, true)}
          ${row('หนีเพราะอด/ใจพัง', rep.fled && `${N(rep.fled)} คน`, true)}
          ${row('หนีภาษีหนัก', rep.taxFled && `${N(rep.taxFled)} คน`, true)}
          ${row('หนาวตาย', rep.cold && `${N(rep.cold)} คน`, true)}
          ${row('ทหารเลิกเพราะขาดข้าว', rep.quit && `${N(rep.quit)} คน`, true)}
          ${row('ทหารกลับทำนาเพราะขาดค่าจ้าง', rep.unpaid && `${N(rep.unpaid)} คน`, true)}
          ${row('คนขุดแม่น้ำกลับมา', rep.back && `${N(rep.back)} คน`)}
          ${row('สร้างเสร็จ', rep.built?.length && rep.built.map(k => E.BUILDINGS[k]?.th || k).join(', '))}
          ${row('หมู่บ้านเข้าร่วม', rep.joinedVillages?.length && rep.joinedVillages.map(id => E.villageName(id)).join(', '))}
          ${row('หมู่บ้านลุกฮือหลุดมือ', rep.revolts?.length && rep.revolts.map(r => E.villageName(r.id)).join(', '), true)}
          ${battlesRows}
          ${row('เหลือประชากรทั้งหมด', `${N(E.people(S))} คน`)}
          ${row('ข้าวชาวบ้านคงเหลือ', `${N(S.home.house)} สือ`)}
          ${row('ข้าวยุ้งหลวงคงเหลือ', `${N(S.home.store)} สือ`)}
        </ul>
        ${
          rep.asked
            ? `<div style="display:flex;align-items:center;gap:10px;margin:8px 0">
                 ${globalThis.UI.stamp(rep.asked > 0 ? 'approve' : 'reject', 76)}
                 <b>${rep.asked > 0 ? 'ฎีกาผ่าน คุณได้รับแต่งตั้งเป็นนายตำบล' : 'ฎีกาไม่ผ่าน เงื่อนไขยังไม่ครบ'}</b>
               </div>`
            : ''
        }
        ${
          rep.reachedFort
            ? `<div style="display:flex;align-items:center;gap:10px;margin:8px 0">
                 ${globalThis.UI.stamp('victory', 76)}
                 <b>ตั้งมั่นเป็นขั้นป้อมสำเร็จ!</b>
               </div>`
            : ''
        }
        ${
          rumorsHtml || officerHtml || newsHtml
            ? `<h3>ข่าวจากข้างนอก</h3>${rumorsHtml}${officerHtml}${newsHtml}`
            : ''
        }
        <button type="button" class="g-btn full-btn" id="btn-next-season" style="margin-top:10px">
          ${willFinish ? 'ดูผลสรุปรอบ 3 ปี (จบองก์ 1)' : `ขึ้นฤดู${E.SEASONS[(S.q + 1) % 4]}`}
        </button>
      </div>
    </div>
  `;
}

function diagnoseFailureCauses(S) {
  const causes = [];
  if (S.stats.over === 'collapsed') causes.push('ประชากรลดต่ำกว่า 250 คน ฐานล่มสลาย');
  if (S.stats.hungry > 200) causes.push('ชาวบ้านอดข้าวสะสม ทำให้ตายและหนีจำนวนมาก');
  if (S.stats.unpaid > 0) causes.push(`ไม่มีเงินจ่ายค่าจ้าง ทหารกลับไปทำนา ${N(S.stats.unpaid)} คน`);
  if (S.stats.highTaxUsed) causes.push('เก็บภาษีหนัก (30–45%) ทำให้ใจคนพังและหนีหลังเก็บเกี่ยว');
  if (S.home.heart < 30) causes.push('ใจชาวบ้านตกต่ำมาก');
  if (S.tier < 2 && !S.stats.over) {
    const missing = E.fortChecklist(S)
      .filter(x => !x[1])
      .map(x => x[0]);
    if (missing.length) causes.push(`ยังขาดเกณฑ์ป้อม: ${missing.join(', ')}`);
  }
  if (S.stats.closeWin === false) {
    causes.push(`แพ้ศึกปิดองก์ 1 เสียครึ่งยุ้งและต้องยอมเป็นเมืองขึ้นของฝ่าย${E.FACTION_NAMES[S.diplomacy.lord] || S.diplomacy.lord}`);
  }
  return causes;
}

function renderEndingModal(app) {
  const S = app.S;
  const collapsed = S.stats.over === 'collapsed';
  const wonIndependent = !collapsed && S.tier >= 2 && S.stats.closeWin === true;
  const vassal = !collapsed && S.tier >= 2 && S.stats.closeWin === false;

  const picSvg = collapsed
    ? sliceSvg(picture('big:graves', S.player.gender))
    : wonIndependent
      ? sliceSvg(picture('story:parade', S.player.gender))
      : vassal
        ? sliceSvg(picture('story:surrender', S.player.gender))
        : sliceSvg(picture('story:harvest', S.player.gender));

  const heading = collapsed
    ? 'บ้านแตกสาแหรกขาด'
    : wonIndependent
      ? 'จบองก์ 1 · ป้อมอิสระรอดพ้นพายุปี 1353'
      : vassal
        ? `จบองก์ 1 · ป้อมรอดในฐานะเมืองขึ้นฝ่าย${E.FACTION_NAMES[S.diplomacy.lord] || S.diplomacy.lord}`
        : 'จบ 3 ปี (12 ฤดู) · ยังไม่ถึงขั้นป้อม';

  const titleKeys = E.titles(S);
  const titleCards = titleKeys
    .map(k => {
      const entry = formatEntry(app.bundle, 'title', k, {}, { year: 1353 });
      if (!entry) return '';
      return `<p><span class="g-plate">${entry.name}</span><br>${entry.text}</p>`;
    })
    .join('');

  const causes = diagnoseFailureCauses(S);
  const villagesIn = S.local.villages.filter(v => v.in).length;

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="สรุปจบองก์ 1" id="modal-ending">
      <div class="overlay-inner">
        <div class="overlay-pic">${picSvg}</div>
        <h2>${heading}</h2>
        ${titleCards}
        <ul class="kv">
          <li>ชื่อดินแดน / ยศ <b>${rankTitle(S.player.rank)} <span data-player-name></span></b></li>
          <li>ขั้นกำลัง <b>${S.tier >= 2 ? `ขั้นป้อม (ถึงฤดูที่ ${S.home.fortReachedAt})` : 'ขั้นหมู่บ้าน'}</b></li>
          <li>สถานะทางการเมือง <b>${S.diplomacy.lord ? `เมืองขึ้นฝ่าย${E.FACTION_NAMES[S.diplomacy.lord]}` : 'อิสระ'}</b></li>
          <li>ประชากร / ทหารตอนจบ <b>${N(E.people(S))} คน / ${N(S.home.men)} คน</b></li>
          <li>หมู่บ้านที่อยู่ด้วย <b>${villagesIn} จาก 5 แห่ง</b></li>
          <li>เสียชีวิต / หนีตลอด 3 ปี <b>${N(S.stats.dead)} / ${N(S.stats.fled)} คน</b></li>
          <li>ชนะศึก / แพ้ศึก <b>${S.stats.wonN} / ${S.stats.lostN} ครั้ง</b></li>
        </ul>
        ${
          causes.length > 0 && !wonIndependent
            ? `<h3>สาเหตุหลักของรอบนี้</h3><ul class="wl">${causes.map(c => `<li>${c}</li>`).join('')}</ul>`
            : ''
        }
        <h3>พงศาวดารตลอดรอบ</h3>
        ${renderChronicleHtml(S, app.bundle)}
        <button type="button" class="g-btn gold full-btn" id="btn-play-again" style="margin-top:12px">กลับหน้าเปิดเกม</button>
      </div>
    </div>
  `;
}

export function attachModals(app) {
  app.hooks.renderOverlay = a => {
    const S = a.S;
    if (!S) return '';
    // ลำดับความสำคัญ: อีเวนท์ใหญ่เกิดก่อนวิกฤตเสมอ! (red-turban -> refugee)
    if (S.events.activeModal) return renderEventModal(a);
    if (S.done >= E.FORT.act1Seasons || S.stats.over) return renderEndingModal(a);
    if (S.turnPhase === 'two-envoys' && S.crisis?.on === 'two-envoys') return renderTwoEnvoysModal(a);
    if (S.turnPhase === 'report') return renderSeasonReportModal(a);
    if (a.tab === 'crisis' && S.crisis?.on === 'refugee') return renderRefugeeModal(a);
    return '';
  };

  app.hooks.triggerEndSeason = a => {
    const S = a.S;
    a.mobilePanelOpen = false;
    a.tab = 'eco';
    const res = E.beginEndSeason(S, {
      warEngine: globalThis.War?.Engine,
      eventsData: a.bundle.events,
    });
    if (res.phase === 'end-battles' && !a.hooks.renderWar) {
      // ช่วงข้อ 9 (ก่อนต่อหน้าศึกข้อ 10): ปิดศึกอัตโนมัติเพื่อให้ทดสอบม้วนสรุปและอีเวนท์ข้ามปีได้
      while (S.activeBattle) {
        let eng = S.activeBattle.engine;
        while (!eng.over) eng = globalThis.War.Engine.round(eng, ['hold', 'hold', 'hold'], null);
        S.activeBattle.engine = eng;
        E.finishActiveBattle(S, globalThis.War.Engine.result(eng), {
          warEngine: globalThis.War.Engine,
          eventsData: a.bundle.events,
        });
      }
    }
    if (S.turnPhase === 'two-envoys') {
      a.draft.envoys = { yuanRice: 0, yuanMen: 0, rebelRice: 0, rebelMen: 0 };
      a.playSfx('horn');
    } else if (S.turnPhase === 'report') {
      a.playSfx('gong');
    }
    a.render();
  };

  const prevLive = app.hooks.updateLive;
  app.hooks.updateLive = a => {
    prevLive?.(a);
    const S = a.S;
    if (!S) return;

    const admitSum = a.root.querySelector('[data-live="admit-summary"]');
    if (admitSum && S.crisis?.on === 'refugee') {
      const n = a.draft.admitN;
      const strong = Boolean(a.draft.admitStrong);
      const no = S.local.crowd - n;
      const hands = Math.round(n * (strong ? E.C.refugeeStrongHands : E.C.refugeeNormalHands));
      const foes = Math.round(no * (strong ? E.C.refugeeStrongFoeRate : E.C.refugeeNormalFoeRate));
      const nEl = a.root.querySelector('[data-live="admit-n"]');
      if (nEl) nEl.textContent = `${N(n)} คน`;
      admitSum.innerHTML = `
        <li>เปิดรับ <b>${N(n)} คน</b> (ได้แรงงานราว <b>${N(hands)} คน</b>, นอนเพิงฟาง <b>${N(n)} คน</b>)</li>
        <li>ปฏิเสธ <b>${N(no)} คน</b> (ราว <b>${N(foes)} คน</b>จะขึ้นเขาไปสมทบโจรในใบไม้ร่วง)</li>
      `;
      const calEl = a.root.querySelector('[data-live="cal-admit"]');
      if (calEl) calEl.innerHTML = renderCalendarHtml(S, { civ: n });
    }

    const envPrev = a.root.querySelector('[data-live="envoys-preview"]');
    if (envPrev && S.crisis?.on === 'two-envoys') {
      const of = a.draft.envoys;
      const setTxt = (k, t) => {
        const el = a.root.querySelector(`[data-live="${k}"]`);
        if (el) el.textContent = t;
      };
      setTxt('env-yr', `${N(of.yuanRice)} สือ`);
      setTxt('env-ym', `${N(of.yuanMen)} คน`);
      setTxt('env-rr', `${N(of.rebelRice)} สือ`);
      setTxt('env-rm', `${N(of.rebelMen)} คน`);
      envPrev.innerHTML = renderEnvoysPreviewHtml(S, of);
    }
  };

  const prevInput = app.hooks.onInput;
  app.hooks.onInput = (a, e) => {
    const id = e.target.id;
    const S = a.S;
    if (id === 'sl-admit-n') {
      a.draft.admitN = Number(e.target.value);
      a.updateLive();
      return true;
    }
    if (id === 'chk-admit-strong') {
      a.draft.admitStrong = e.target.checked;
      a.updateLive();
      return true;
    }
    if (id.startsWith('sl-env-')) {
      const v = Number(e.target.value);
      const of = a.draft.envoys;
      const askRice = S.crisis?.rice || 0;
      const askMen = S.crisis?.men || 0;
      if (id === 'sl-env-yr') {
        of.yuanRice = Math.min(v, askRice, Math.floor(S.home.store));
        of.rebelRice = Math.min(of.rebelRice, Math.max(0, Math.floor(S.home.store) - of.yuanRice));
      } else if (id === 'sl-env-rr') {
        of.rebelRice = Math.min(v, askRice, Math.floor(S.home.store));
        of.yuanRice = Math.min(of.yuanRice, Math.max(0, Math.floor(S.home.store) - of.rebelRice));
      } else if (id === 'sl-env-ym') {
        of.yuanMen = Math.min(v, askMen, S.home.men);
        of.rebelMen = Math.min(of.rebelMen, Math.max(0, S.home.men - of.yuanMen));
      } else if (id === 'sl-env-rm') {
        of.rebelMen = Math.min(v, askMen, S.home.men);
        of.yuanMen = Math.min(of.yuanMen, Math.max(0, S.home.men - of.rebelMen));
      }
      // อัปเดต max ของอีกฝั่งแบบสดไม่เสียโฟกัส
      const syncMax = (elId, maxVal, curVal) => {
        const el = document.getElementById(elId);
        if (!el) return;
        el.max = String(Math.max(0, Math.floor(maxVal)));
        el.value = String(Math.min(curVal, Math.max(0, Math.floor(maxVal))));
      };
      syncMax('sl-env-yr', Math.min(askRice, Math.floor(S.home.store) - of.rebelRice), of.yuanRice);
      syncMax('sl-env-rr', Math.min(askRice, Math.floor(S.home.store) - of.yuanRice), of.rebelRice);
      syncMax('sl-env-ym', Math.min(askMen, S.home.men - of.rebelMen), of.yuanMen);
      syncMax('sl-env-rm', Math.min(askMen, S.home.men - of.yuanMen), of.rebelMen);
      a.updateLive();
      return true;
    }
    return prevInput?.(a, e) || false;
  };

  const prevClick = app.hooks.onClick;
  app.hooks.onClick = (a, e, btn) => {
    if (!btn) return prevClick?.(a, e, btn) || false;
    const S = a.S;

    if (btn.id === 'btn-event-next') {
      a.draft.eventStep = 1;
      a.playSfx(S.events.activeModal?.sound || 'gong');
      a.render();
      return true;
    }
    if (btn.id === 'btn-event-ack') {
      a.draft.eventStep = 0;
      E.acknowledgeEventModal(S);
      a.playSfx('page');
      // ถ้ามีวิกฤตคนอพยพรออยู่ (เช่น ร้อน 1351 หลัง red-turban) เปิดใบสั่งคนอพยพต่อทันที
      if (S.crisis?.on === 'refugee') {
        a.draft.admitN = 0;
        a.draft.admitStrong = false;
        a.tab = 'crisis';
      }
      a.render();
      return true;
    }
    if (btn.id === 'btn-refugee-later') {
      a.playSfx('click');
      a.tab = 'eco';
      a.mobilePanelOpen = false;
      a.render();
      return true;
    }
    if (btn.id === 'btn-refugee-submit') {
      const err = E.admit(S, a.draft.admitN, a.draft.admitStrong);
      if (err) {
        a.toast(err);
        return true;
      }
      a.playSfx('stamp');
      a.tab = 'eco';
      a.mobilePanelOpen = false;
      a.render();
      a.toast('ลงตราสั่งรับคนอพยพเรียบร้อย');
      return true;
    }
    if (btn.id === 'btn-envoys-submit') {
      a.playSfx('horn');
      E.submitTwoEnvoys(S, a.draft.envoys, { warEngine: globalThis.War?.Engine });
      if (!a.hooks.renderWar && S.activeBattle) {
        let eng = S.activeBattle.engine;
        while (!eng.over) eng = globalThis.War.Engine.round(eng, ['hold', 'hold', 'hold'], null);
        S.activeBattle.engine = eng;
        E.finishActiveBattle(S, globalThis.War.Engine.result(eng), {
          warEngine: globalThis.War.Engine,
          eventsData: a.bundle.events,
        });
      }
      a.render();
      return true;
    }
    if (btn.id === 'btn-next-season') {
      a.playSfx('season');
      a.draft.eventStep = 0;
      const adv = E.advanceToNextSeason(S, { eventsData: a.bundle.events });
      if (adv.finished) {
        if (globalThis.Sound) {
          globalThis.Sound.music(!S.stats.over && S.stats.closeWin ? 'glory' : 'sorrow');
        }
      } else if (S.events.activeModal?.sound) {
        a.playSfx(S.events.activeModal.sound);
      }
      a.tab = 'eco';
      a.mobilePanelOpen = false;
      a.render();
      return true;
    }
    if (btn.id === 'btn-play-again') {
      a.playSfx('page');
      a.S = null;
      a.screen = 'title';
      a.render();
      return true;
    }

    return prevClick?.(a, e, btn) || false;
  };
}
