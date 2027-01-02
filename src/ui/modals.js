// หน้าอีเวนท์ทางเลือก (2 ขั้น: เลือก -> ผลลัพธ์), วิกฤตสองทูต, อีเวนท์ใหญ่เต็มจอ, ม้วนสรุปสิ้นฤดู และหมุดหมายปลายปี 1353

import * as E from '../engine/index.js';
import { formatEntry, getSeasonNews } from '../content/loader.js';
import { icon, npcPortrait, picture, playerPortrait, rankTitle, sliceSvg } from './assets.js';
import { renderChronicleHtml } from './panels.js';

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
        <p class="badge gold">เหตุการณ์แผ่นดิน · ฤดู${E.SEASONS[S.q]} ค.ศ. ${ev.y}</p>
        <h2>${ev.title}</h2>
        ${
          hasFirst
            ? `<p>ม้าเร็วจากแนวหน้าควบฝ่าฝุ่นเข้าประตูเมือง พร้อมข่าวที่เปลี่ยนโฉมแผ่นดิน...</p>
               <button type="button" class="g-btn full-btn" id="btn-event-next">เปิดอ่านสาร</button>`
            : `<p>${ev.text}</p>
               ${changesHtml ? `<h3>ผลกระทบต่อพื้นที่</h3><ul class="wl">${changesHtml}</ul>` : ''}
               <button type="button" class="g-btn full-btn" id="btn-event-ack">รับทราบ</button>`
        }
      </div>
    </div>
  `;
}

function renderChoiceModal(app, inst) {
  const S = app.S;
  const v = E.getChoiceView(S, inst);
  if (!v) return '';
  const picSvg = v.picture ? sliceSvg(picture(v.picture, S.player.gender)) : '';
  const speaker = v.speakerRole ? npcPortrait(v.speakerRole, v.speakerSeed, 'neutral') : null;
  const catLabel = v.mandatory ? 'เรื่องด่วนประจำฤดู' : 'เหตุการณ์ท้องถิ่น';

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="${v.title}" id="modal-choice" data-choice-id="${v.id}" data-instance-id="${v.instanceId}">
      <div class="overlay-inner">
        ${picSvg ? `<div class="overlay-pic">${picSvg}</div>` : ''}
        <div class="choice-speaker">
          ${speaker ? `<div class="choice-speaker-face">${speaker.svg}</div>` : ''}
          <div class="choice-speaker-meta">
            <span class="badge ${v.mandatory ? 'warn' : 'gold'}">${catLabel} · ฤดู${E.SEASONS[S.q]} ค.ศ. ${S.year}</span>
            ${speaker ? `<b>${speaker.name}</b><small>${speaker.job}</small>` : ''}
          </div>
        </div>
        <h2>${v.title}</h2>
        <p class="choice-body">${v.text}</p>
        <div class="choice-list" role="group" aria-label="ทางเลือกในการสั่งการ">
          ${v.options
            .map(
              opt => `
                <button type="button" class="choice-card tone-${opt.tone}" data-choice-opt="${v.instanceId}|${opt.id}"${opt.disabled ? ' disabled' : ''}>
                  <div class="choice-card-top">
                    <span class="choice-label">${opt.label}</span>
                    ${opt.costText ? `<span class="choice-cost">${opt.costText}</span>` : ''}
                  </div>
                  ${opt.hint ? `<span class="choice-hint">${opt.hint}</span>` : ''}
                  ${opt.disabledReason ? `<span class="choice-disabled-note">${opt.disabledReason}</span>` : ''}
                </button>
              `,
            )
            .join('')}
        </div>
        ${
          v.canDefer
            ? `<div class="choice-defer-wrap">
                 <button type="button" class="g-btn paper full-btn" id="btn-choice-defer" data-choice-defer="${v.instanceId}">ดูสภาพเมืองก่อน</button>
                 <small class="choice-defer-note">${v.mandatory ? 'พับเรื่องไว้เป็นหมุดบนเมืองได้ แต่ต้องกลับมาตัดสินใจก่อนจบฤดู' : 'พับเก็บไว้เป็นหมุดบนเมืองเพื่อค่อยเปิดดูภายหลังได้'}</small>
               </div>`
            : ''
        }
      </div>
    </div>
  `;
}

function renderChoiceOutcomeModal(app, outcome) {
  const S = app.S;
  if (!outcome) return '';
  const picSvg = outcome.picture ? sliceSvg(picture(outcome.picture, S.player.gender)) : '';
  const speaker = outcome.speakerRole ? npcPortrait(outcome.speakerRole, outcome.speakerSeed || 1, 'neutral') : null;
  const bulletIcon = kind => (kind === 'good' ? 'approve' : kind === 'bad' ? 'alert' : 'star');

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="ผลการตัดสินใจ" id="modal-choice-outcome" data-choice-id="${outcome.id}" data-instance-id="${outcome.instanceId}">
      <div class="overlay-inner">
        ${picSvg ? `<div class="overlay-pic">${picSvg}</div>` : ''}
        <div class="choice-speaker">
          ${speaker ? `<div class="choice-speaker-face">${speaker.svg}</div>` : ''}
          <div class="choice-speaker-meta">
            <span class="badge us">ผลการตัดสินใจ · ฤดู${E.SEASONS[S.q]} ค.ศ. ${S.year}</span>
            ${speaker ? `<b>${speaker.name}</b><small>${speaker.job}</small>` : ''}
          </div>
        </div>
        <h2>${outcome.title}</h2>
        <div class="outcome-chosen"><b>คำสั่งของท่าน:</b> ${outcome.choiceLabel}</div>
        <p class="outcome-summary">${outcome.summary}</p>
        ${
          outcome.bullets?.length
            ? `<ul class="outcome-bullets">
                 ${outcome.bullets
                   .map(
                     b =>
                       `<li class="outcome-bullet ${b.kind || 'warn'}">${icon(bulletIcon(b.kind), 18)}<span>${b.text}</span></li>`,
                   )
                   .join('')}
               </ul>`
            : ''
        }
        <button type="button" class="g-btn gold full-btn" id="btn-choice-ack" style="margin-top:10px">รับทราบ</button>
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
        <p class="badge gold">วิกฤตปลายปี · ฤดูหนาว ค.ศ. 1353</p>
        <h2>${entry?.title || 'ทูตสองฝ่ายมาถึงวันเดียวกัน'}</h2>
        <p>${entry?.text || ''}</p>
        <p class="warn">ก่อนตั้งรับศึก ทหารเฝ้าหมู่บ้านทุกแห่งจะถูกเรียกกลับเข้ากำแพงป้อมทั้งหมด</p>

        <div class="vill-card envoys-sticky" data-live="envoys-preview"></div>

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

        <button type="button" class="g-btn danger full-btn" id="btn-envoys-submit" style="margin-top:10px">ลงตราสั่งการและขึ้นตั้งรับบนกำแพง</button>
      </div>
    </div>
  `;
}

function renderEnvoysPreviewHtml(S, offers) {
  const ev = E.evaluateTwoEnvoys(S, offers);
  const attackerName = E.FACTION_NAMES[ev.attacker] || ev.attacker;
  const modeLabel =
    ev.mode === 'both'
      ? 'ส่งครบทั้งสองฝ่าย (ทั้งคู่ระแวง ไร้ทัพหนุน)'
      : ev.mode === 'one'
        ? `เลือกข้างฝ่าย${E.FACTION_NAMES[ev.gaveTo]}${ev.helpMen ? ` · ได้ทัพหนุน +${ev.helpMen} คน` : ''}`
        : 'ไม่ยอมส่งครบให้ฝ่ายใด (ไร้ทัพหนุน ศึกหนักกว่าปกติ)';

  return `
    <b>ประเมินสถานการณ์ก่อนเปิดศึก</b>
    <ul class="kv" style="margin-top:6px">
      <li>ท่าทีของเรา <b>${modeLabel}</b></li>
      <li>ฝ่ายที่จะยกมาตีป้อม <b class="bad">ฝ่าย${attackerName}</b></li>
      <li>กำลังผู้บุกที่คาด <b class="bad" id="envoys-foe-total">ราว ${N(ev.foeTotal)} คน</b></li>
      <li>กำลังป้องกันบนกำแพง <b>${N(ev.defenders)} คน</b></li>
      <li>ข้าวยุ้งหลวงคงเหลือ <b>${N(ev.remainingStore)} สือ</b></li>
    </ul>
  `;
}

function renderSeasonReportModal(app) {
  const S = app.S;
  const rep = S.lastReport || { y: S.year, q: S.q, built: [], battles: [], rumors: [], officerEvents: [] };
  const row = (label, val, bad = false) => (val ? `<li class="${bad ? 'bad' : ''}">${label}<b>${val}</b></li>` : '');

  const battleLabel = where =>
    where === 'close' ? 'ศึกใหญ่ปลายปี' : where === 'forage' ? 'กองเสบียง' : 'โจรปล้น';

  const battlesRows = (rep.battles || [])
    .map(b =>
      row(
        `${b.win ? 'ชนะศึก' : 'แพ้ศึก'} (${battleLabel(b.where)})`,
        b.win ? `เสียทหาร ${N(b.dead)} คน` : b.loot ? `เสียข้าว ${N(b.loot)} สือ · เสียทหาร ${N(b.dead)} คน` : `เสียทหาร ${N(b.dead)} คน`,
        !b.win,
      ),
    )
    .join('');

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
      if (ev.type === 'betray') {
        return `<p class="ln omen"><b>นายทัพแปรพักตร์:</b> ${ev.name} แปรพักตร์ไปเข้ากับฝ่าย${ev.faction || 'ศัตรู'}</p>`;
      }
      return '';
    })
    .join('');

  const newsItems = getSeasonNews(app.bundle, S, rep.y, rep.q);
  const newsHtml = newsItems.map(n => `<p class="ln">เดือน ${n.m}: ${n.text}</p>`).join('');
  const willHit1353 = !S.stats.over && S.done + 1 === E.FORT.act1Seasons && !S.sandbox?.continued;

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
          ${row('ทหารวางหอกเพราะขาดข้าว', rep.quit && `${N(rep.quit)} คน`, true)}
          ${row('ทหารกลับทำนาเพราะขาดเบี้ยหวัด', rep.unpaid && `${N(rep.unpaid)} คน`, true)}
          ${row('คนขุดแม่น้ำกลับมา', rep.back && `${N(rep.back)} คน`)}
          ${row('สร้างเสร็จ', rep.built?.length && rep.built.map(k => E.BUILDINGS[k]?.th || k).join(', '))}
          ${row('หมู่บ้านเข้าร่วม', rep.joinedVillages?.length && rep.joinedVillages.map(id => E.villageName(id)).join(', '))}
          ${row('หมู่บ้านลุกฮือหลุดมือ', rep.revolts?.length && rep.revolts.map(r => E.villageName(r.id)).join(', '), true)}
          ${battlesRows}
          ${row('ประชากรทั้งหมด', `${N(E.people(S))} คน`)}
          ${row('ข้าวชาวบ้านคงเหลือ', `${N(S.home.house)} สือ`)}
          ${row('ข้าวยุ้งหลวงคงเหลือ', `${N(S.home.store)} สือ`)}
        </ul>
        ${
          rep.asked
            ? `<div style="display:flex;align-items:center;gap:10px;margin:8px 0">
                 ${globalThis.UI.stamp(rep.asked > 0 ? 'approve' : 'reject', 72)}
                 <b>${rep.asked > 0 ? 'ฎีกาผ่าน ท่านได้รับแต่งตั้งเป็นนายตำบล (+1 คำสั่งหน้าหนาว)' : 'ฎีกาไม่ผ่าน เงื่อนไขยังไม่ครบ'}</b>
               </div>`
            : ''
        }
        ${
          rep.reachedFort
            ? `<div style="display:flex;align-items:center;gap:10px;margin:8px 0">
                 ${globalThis.UI.stamp('victory', 72)}
                 <b>สถาปนาขั้นป้อมสำเร็จ!</b>
               </div>`
            : ''
        }
        ${
          rumorsHtml || officerHtml || newsHtml
            ? `<h3>ข่าวจากภายนอก</h3>${rumorsHtml}${officerHtml}${newsHtml}`
            : ''
        }
        <button type="button" class="g-btn full-btn" id="btn-next-season" style="margin-top:10px">
          ${S.stats.over ? 'ดูบทสรุป' : willHit1353 ? 'เปิดม้วนพงศาวดารสิ้นปี 1353' : `ขึ้นฤดู${E.SEASONS[(S.q + 1) % 4]}`}
        </button>
      </div>
    </div>
  `;
}

function diagnoseFailureCauses(S) {
  const causes = [];
  if (S.stats.over === 'collapsed') causes.push('ประชากรลดต่ำกว่า 250 คน ฐานที่มั่นร้างผู้คน');
  if (S.stats.hungry > 200) causes.push('ชาวบ้านอดข้าวสะสม ทำให้ล้มตายและอพยพหนี');
  if (S.stats.unpaid > 0) causes.push(`เบี้ยหวัดขาดมือ ทหารกลับไปทำนา ${N(S.stats.unpaid)} คน`);
  if (S.stats.highTaxUsed) causes.push('เก็บภาษีหนักจนชาวบ้านเสื่อมศรัทธาและหลบหนี');
  if (S.home.heart < 30) causes.push('ใจชาวบ้านตกต่ำมาก');
  if (S.tier < 2 && !S.stats.over) {
    const missing = E.fortChecklist(S)
      .filter(x => !x[1])
      .map(x => x[0]);
    if (missing.length) causes.push(`ยังขาดเกณฑ์ตั้งป้อม: ${missing.join(', ')}`);
  }
  if (S.stats.closeWin === false) {
    causes.push(`พ่ายศึกปลายปี 1353 เสียครึ่งยุ้งและต้องยอมเป็นเมืองขึ้นฝ่าย${E.FACTION_NAMES[S.diplomacy.lord] || S.diplomacy.lord}`);
  }
  return causes;
}

function renderEndingModal(app) {
  const S = app.S;
  const collapsed = S.stats.over === 'collapsed';
  const isMilestone = !collapsed && S.done === E.FORT.act1Seasons && !S.sandbox?.continued;
  const vassal = !collapsed && S.tier >= 2 && (S.stats.closeWin === false || Boolean(S.diplomacy.lord));
  const wonIndependent = !collapsed && !vassal && S.tier >= 2;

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
      ? 'ป้อมอิสระยืนหยัดพ้นพายุปี ค.ศ. 1353'
      : vassal
        ? `รอดพ้นปี ค.ศ. 1353 ในฐานะเมืองขึ้นฝ่าย${E.FACTION_NAMES[S.diplomacy.lord] || S.diplomacy.lord}`
        : 'สิ้นปี ค.ศ. 1353 · หมู่บ้านยังรอวันตั้งมั่นเป็นป้อม';

  const titleKeys = E.titles(S);
  const titleCards = titleKeys
    .map(k => {
      const entry = formatEntry(app.bundle, 'title', k, {}, { year: S.year });
      if (!entry) return '';
      return `<p><span class="g-plate">${entry.name}</span><br>${entry.text}</p>`;
    })
    .join('');

  const causes = diagnoseFailureCauses(S);
  const villagesIn = S.local.villages.filter(v => v.in).length;
  const tierLabel = S.tier >= 3 ? 'เขตอำเภอ (ขั้น 3)' : S.tier >= 2 ? `ขั้นป้อม (ฤดูที่ ${S.home.fortReachedAt})` : 'ขั้นหมู่บ้าน';

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="ม้วนพงศาวดาร" id="modal-ending">
      <div class="overlay-inner">
        <div class="overlay-pic">${picSvg}</div>
        <div class="end-who">
          <div class="end-face">${playerPortrait(S, collapsed ? 'sad' : wonIndependent ? 'happy' : 'neutral')}</div>
          <div>
            <h2>${heading}</h2>
            <p class="intro-tag">${rankTitle(S.player.rank)} <span data-player-name></span> (อายุ ${S.player.age || 24} ปี) · <span data-home-name></span></p>
          </div>
        </div>
        ${titleCards}
        <ul class="kv">
          <li>ฐานะดินแดน <b>${tierLabel}</b></li>
          <li>สถานะการเมือง <b>${S.diplomacy.lord ? `เมืองขึ้นฝ่าย${E.FACTION_NAMES[S.diplomacy.lord]}` : 'อิสระ'}</b></li>
          <li>ประชากร / ทหาร <b>${N(E.people(S))} คน / ${N(S.home.men)} คน</b></li>
          <li>หมู่บ้านใต้ธง <b>${villagesIn} จาก 5 แห่ง</b></li>
          <li>ล้มตาย / หนีตลอดทาง <b>${N(S.stats.dead)} / ${N(S.stats.fled)} คน</b></li>
          <li>ชนะศึก / แพ้ศึก <b>${S.stats.wonN} / ${S.stats.lostN} ครั้ง</b></li>
        </ul>
        ${
          causes.length > 0 && !wonIndependent
            ? `<h3>จุดที่ต้องระวัง</h3><ul class="wl">${causes.map(c => `<li>${c}</li>`).join('')}</ul>`
            : ''
        }
        ${
          isMilestone
            ? `<div class="frontier-box">
                 <b>เข้าสู่ปี ค.ศ. 1354 — เส้นทาง Sandbox เปิดต่อเนื่อง</b>
                 <p>สามารถเดินหน้าต่อไปในปี 1354+ เพื่อขยายกำลังสู่ขั้นนายอำเภอ (ขั้น 3) รับนายทัพคนที่สอง เผชิญลางแปรพักตร์ และติดตามเหตุการณ์แผ่นดินยุคขุนศึกได้ทันที (ระบบเจ้าเมืองและการทูตหลายเมืองขั้น 4–8 จะทยอยต่อยอดในอัปเดตถัดไป)</p>
               </div>`
            : ''
        }
        <h3>พงศาวดาร</h3>
        ${renderChronicleHtml(S, app.bundle)}
        ${
          isMilestone
            ? `<button type="button" class="g-btn gold full-btn" id="btn-continue-sandbox" style="margin-top:12px">เดินหน้าสู่ปี ค.ศ. 1354 (เล่นต่อแบบ Sandbox)</button>
               <button type="button" class="g-btn paper full-btn" id="btn-play-again" style="margin-top:8px">จารึกพงศาวดารและกลับหน้าแรก</button>`
            : `<button type="button" class="g-btn gold full-btn" id="btn-play-again" style="margin-top:12px">กลับหน้าแรก</button>`
        }
      </div>
    </div>
  `;
}

export function attachModals(app) {
  app.hooks.renderOverlay = a => {
    const S = a.S;
    if (!S) return '';
    // 6-Level Overlay Priority Stack (Architect Plan §3.2)
    if (S.events.activeModal) return renderEventModal(a);
    const showMilestone = S.done === E.FORT.act1Seasons && !S.sandbox?.continued;
    if (S.stats.over || showMilestone || S.year >= 1375) return renderEndingModal(a);
    if (S.local?.lastChoiceOutcome) return renderChoiceOutcomeModal(a, S.local.lastChoiceOutcome);
    if (S.turnPhase === 'two-envoys' && S.crisis?.on === 'two-envoys') return renderTwoEnvoysModal(a);
    if (S.turnPhase === 'report') return renderSeasonReportModal(a);
    if (S.turnPhase === 'play') {
      const activeChoice = E.getActiveChoiceInstance(S);
      if (activeChoice) return renderChoiceModal(a, activeChoice);
    }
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
      a.save();
      a.render();
      return true;
    }
    if (btn.dataset.choiceOpt) {
      const [instanceId, optionId] = btn.dataset.choiceOpt.split('|');
      const res = E.resolveChoice(S, instanceId, optionId);
      if (!res.ok) {
        a.playSfx('error');
        a.toast(res.error || 'ไม่สามารถเลือกคำสั่งนี้ได้');
        return true;
      }
      a.playSfx('stamp');
      a.save();
      a.render();
      return true;
    }
    if (btn.id === 'btn-choice-defer' && btn.dataset.choiceDefer) {
      E.deferActiveChoice(S, btn.dataset.choiceDefer);
      a.playSfx('click');
      a.mobilePanelOpen = false;
      a.save();
      a.render();
      a.toast('พับเรื่องไว้เป็นหมุดบนเมืองแล้ว');
      return true;
    }
    if (btn.id === 'btn-choice-ack') {
      E.acknowledgeChoiceOutcome(S);
      a.playSfx('page');
      a.save();
      a.render();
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
    if (btn.id === 'btn-continue-sandbox') {
      a.playSfx('rank');
      E.continueIntoSandbox(S, { eventsData: a.bundle.events });
      a.tab = 'eco';
      a.mobilePanelOpen = false;
      a.render();
      a.toast('เข้าสู่ปี ค.ศ. 1354 · เดินหน้าต่อแบบ Sandbox');
      return true;
    }
    if (btn.id === 'btn-play-again') {
      a.playSfx('page');
      a.setSessionActive(false);
      a.S = null;
      a.screen = 'title';
      a.render();
      return true;
    }

    return prevClick?.(a, e, btn) || false;
  };
}
