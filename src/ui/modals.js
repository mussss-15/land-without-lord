// หน้าอีเวนท์ใหญ่, Local Incidents, Story Dilemmas (2 ขั้น), Climax สองทูต (4 ชอยส์), ม้วนสรุปสิ้นฤดู และหน้าจบเดโม่ ค.ศ. 1353
// โครงสร้าง 3 ชั้นเหมือนกันทุกโมดัล (.overlay-pic + .overlay-body + sticky .overlay-foot) พร้อม Full-Bleed บนมือถือ

import * as E from '../engine/index.js';
import { formatEntry, getSeasonNews } from '../content/loader.js';
import { icon, modalPictureSvg, npcPortrait, playerPortrait, rankTitle } from './assets.js';
import { renderChronicleHtml } from './panels.js';

const N = x => Math.round(x).toLocaleString('en');

function renderEventModal(app) {
  const S = app.S;
  const ev = S.events.activeModal;
  if (!ev) return '';
  const hasFirst = Boolean(ev.picture_first) && app.draft.eventStep === 0;
  const picRef = hasFirst ? ev.picture_first : ev.picture;
  const picSvg = picRef ? modalPictureSvg(picRef, S.player.gender) : '';
  const changesHtml = (ev.changes || []).map(line => `<li>${line}</li>`).join('');

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="${ev.title}" id="modal-event">
      <div class="overlay-inner overlay-flex overlay-compact">
        ${picSvg ? `<div class="overlay-pic overlay-pic-hero">${picSvg}</div>` : ''}
        <div class="overlay-body">
          <p class="badge gold">เหตุการณ์แผ่นดิน · ฤดู${E.SEASONS[S.q]} ค.ศ. ${ev.y}</p>
          <h2>${ev.title}</h2>
          ${
            hasFirst
              ? '<p class="choice-body">ม้าเร็วจากแนวหน้าควบฝ่าฝุ่นเข้าประตูเมือง พร้อมข่าวที่เปลี่ยนโฉมแผ่นดิน...</p>'
              : `<p class="choice-body">${ev.text}</p>
                 ${changesHtml ? `<h3>ผลกระทบต่อพื้นที่</h3><ul class="wl">${changesHtml}</ul>` : ''}`
          }
        </div>
        <div class="overlay-foot">
          ${
            hasFirst
              ? '<button type="button" class="g-btn gold full-btn" id="btn-event-next">เปิดอ่านสาร</button>'
              : '<button type="button" class="g-btn gold full-btn" id="btn-event-ack">รับทราบ</button>'
          }
        </div>
      </div>
    </div>
  `;
}

function renderIncidentModal(app, inc) {
  const S = app.S;
  if (!inc) return '';
  const picSvg = inc.picture ? modalPictureSvg(inc.picture, S.player.gender) : '';
  const speaker = inc.speakerRole ? npcPortrait(inc.speakerRole, inc.speakerSeed || 1, 'neutral') : null;
  const bulletIcon = kind => (kind === 'good' ? 'approve' : kind === 'bad' ? 'alert' : 'star');

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="${inc.title}" id="modal-incident" data-incident-id="${inc.id}" data-instance-id="${inc.instanceId}">
      <div class="overlay-inner overlay-flex overlay-compact">
        ${picSvg ? `<div class="overlay-pic overlay-pic-hero">${picSvg}</div>` : ''}
        <div class="overlay-body">
          <div class="choice-speaker">
            ${speaker ? `<div class="choice-speaker-face">${speaker.svg}</div>` : ''}
            <div class="choice-speaker-meta">
              <span class="badge warn">รายงานเหตุการณ์ · ฤดู${E.SEASONS[S.q]} ค.ศ. ${S.year}</span>
              ${speaker ? `<b>${speaker.name}</b><small>${speaker.job}</small>` : ''}
            </div>
          </div>
          <h2>${inc.title}</h2>
          <p class="choice-body">${inc.text}</p>
          ${
            inc.bullets?.length
              ? `<ul class="outcome-bullets">
                   ${inc.bullets
                     .map(
                       b =>
                         `<li class="outcome-bullet ${b.kind || 'warn'}">${icon(bulletIcon(b.kind), 18)}<span>${b.text}</span></li>`,
                     )
                     .join('')}
                 </ul>`
              : ''
          }
        </div>
        <div class="overlay-foot">
          <button type="button" class="g-btn gold full-btn" id="btn-incident-ack" data-incident-ack="${inc.instanceId}">รับทราบ</button>
        </div>
      </div>
    </div>
  `;
}

function renderChoiceModal(app, inst) {
  const S = app.S;
  const v = E.getChoiceView(S, inst);
  if (!v) return '';
  const picSvg = v.picture ? modalPictureSvg(v.picture, S.player.gender) : '';
  const speaker = v.speakerRole ? npcPortrait(v.speakerRole, v.speakerSeed, 'neutral') : null;
  const catLabel = v.mandatory ? 'เรื่องด่วนประจำฤดู' : 'เหตุการณ์ท้องถิ่น';

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="${v.title}" id="modal-choice" data-choice-id="${v.id}" data-instance-id="${v.instanceId}">
      <div class="overlay-inner overlay-flex">
        ${picSvg ? `<div class="overlay-pic">${picSvg}</div>` : ''}
        <div class="overlay-body">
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
        </div>
        ${
          v.canDefer
            ? `<div class="overlay-foot">
                 <button type="button" class="g-btn paper full-btn" id="btn-choice-defer" data-choice-defer="${v.instanceId}">ดูสภาพเมืองก่อน</button>
                 <small class="choice-defer-note">${v.mandatory ? 'พับไว้เป็นหมุดบนเมืองได้ แต่ต้องกลับมาตัดสินใจก่อนจบฤดู' : 'พับไว้เป็นหมุดบนเมืองเพื่อเปิดดูภายหลังได้'}</small>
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
  const picSvg = outcome.picture ? modalPictureSvg(outcome.picture, S.player.gender) : '';
  const speaker = outcome.speakerRole ? npcPortrait(outcome.speakerRole, outcome.speakerSeed || 1, 'neutral') : null;
  const bulletIcon = kind => (kind === 'good' ? 'approve' : kind === 'bad' ? 'alert' : 'star');

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="ผลการตัดสินใจ" id="modal-choice-outcome" data-choice-id="${outcome.id}" data-instance-id="${outcome.instanceId}">
      <div class="overlay-inner overlay-flex overlay-compact anim-outcome">
        ${picSvg ? `<div class="overlay-pic overlay-pic-hero">${picSvg}</div>` : ''}
        <div class="overlay-body">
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
        </div>
        <div class="overlay-foot">
          <button type="button" class="g-btn gold full-btn" id="btn-choice-ack">รับทราบ</button>
        </div>
      </div>
    </div>
  `;
}

// Climax ปลายปี 1353: 4 ทางเลือกกลยุทธ์ (แทนสไลเดอร์ 4 เส้นและไม่เฉลยยอดศัตรูล่วงหน้า)
function renderTwoEnvoysModal(app) {
  const S = app.S;
  const view = E.getTwoEnvoysClimaxOptions(S);
  const stanceMeta = E.getStanceMeta(S.player.stance);
  const yuanWord = E.word('court', S.factions.yuan.affinity);
  const rebelWord = E.word('rebel', S.local.rebelAffinity);

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="ทูตสองฝ่ายปลายปี 1353" id="modal-envoys">
      <div class="overlay-inner overlay-flex">
        <div class="overlay-pic">${modalPictureSvg('story:envoy', S.player.gender)}</div>
        <div class="overlay-body">
          <p class="badge warn">ชั่วโมงตัดสินชะตา · ฤดูหนาว ค.ศ. 1353</p>
          <h2>ทูตหยวนและผู้แทนผ้าแดงมาถึงหน้าป้อมพร้อมกัน</h2>
          <p class="choice-body">
            พายุฤดูหนาวปี 1353 พัดกระหน่ำหน้ากำแพงดิน ทูตจากราชสำนักหยวนและผู้แทนกองผ้าแดงต่างเรียกร้องเสบียงและกำลังพลในวันเดียวกัน
            ผลการกระทำตลอด 3 ปีที่ผ่านมาจะชี้ชะตาว่าฝ่ายใดยอมส่งกองหนุนมาช่วย และฝ่ายใดจะบุกประชิดกำแพง
          </p>
          <ul class="kv">
            <li>จุดยืนปัจจุบัน <b>${stanceMeta.th}</b></li>
            <li>ท่าทีราชสำนักหยวน <b>${yuanWord}</b></li>
            <li>ท่าทีฝ่ายโพกผ้าแดง <b>${rebelWord}</b></li>
            <li>เสบียงยุ้งหลวง / ทหารรวม <b>${N(S.home.store)} สือ / ${N(S.home.men)} คน</b></li>
          </ul>
          <p class="hint-line">ก่อนเปิดศึก ทหารเฝ้าหมู่บ้านทุกแห่งจะถูกเรียกกลับเข้ากำแพงป้อมทั้งหมด</p>
          <div class="choice-list" role="group" aria-label="เลือกคำตอบต่อสองทูต">
            ${view.options
              .map(
                opt => `
                  <button type="button" class="choice-card tone-${opt.tone}" data-envoys-choice="${opt.id}"${opt.disabled ? ' disabled' : ''}>
                    <div class="choice-card-top">
                      <span class="choice-label">${opt.label}</span>
                      <span class="choice-cost">${opt.costText}</span>
                    </div>
                    <span class="choice-hint">${opt.hint}</span>
                    ${opt.disabledReason ? `<span class="choice-disabled-note">${opt.disabledReason}</span>` : ''}
                  </button>
                `,
              )
              .join('')}
          </div>
        </div>
        <div class="overlay-foot">
          <small class="choice-defer-note">เลือกคำสั่งด้านบนเพื่อลงตราและขึ้นประจำแนวรบบนกำแพงดินทันที</small>
        </div>
      </div>
    </div>
  `;
}

function renderSeasonReportModal(app) {
  const S = app.S;
  const rep = S.lastReport || { y: S.year, q: S.q, built: [], battles: [], rumors: [], officerEvents: [], worldDispatches: [], claimedMissions: [] };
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

  const dispatchesHtml = (rep.worldDispatches || [])
    .map(
      d => `
        <div class="dispatch-card">
          <span class="badge gold">ข่าวแผ่นดินจากทางหลวง · ค.ศ. ${d.y}</span>
          <b>${d.title}</b>
          <p>${d.text}</p>
        </div>
      `,
    )
    .join('');

  const claimedHtml = (rep.claimedMissions || [])
    .map(
      m => `<p class="ln" style="border-left-color:#1f5f40"><b>ภารกิจสำเร็จ:</b> ${m.title} (${m.rewardText})</p>`,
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
      <div class="overlay-inner overlay-flex">
        <div class="overlay-body">
          <p class="badge gold">ม้วนสรุปสิ้นฤดู</p>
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
                   ${globalThis.UI.stamp(rep.asked > 0 ? 'approve' : 'reject', 64)}
                   <b>${rep.asked > 0 ? 'ฎีกาผ่าน ท่านได้รับแต่งตั้งเป็นนายตำบล (+1 คำสั่งหน้าหนาว)' : 'ฎีกาไม่ผ่าน เงื่อนไขยังไม่ครบ'}</b>
                 </div>`
              : ''
          }
          ${
            rep.reachedFort
              ? `<div style="display:flex;align-items:center;gap:10px;margin:8px 0">
                   ${globalThis.UI.stamp('victory', 64)}
                   <b>สถาปนาขั้นป้อมสำเร็จ!</b>
                 </div>`
              : ''
          }
          ${claimedHtml ? `<h3>รางวัลภารกิจ</h3>${claimedHtml}` : ''}
          ${dispatchesHtml ? `<h3>ข่าวแผ่นดินจากทางหลวง</h3>${dispatchesHtml}` : ''}
          ${rumorsHtml || officerHtml || newsHtml ? `<h3>ข่าวจากภายนอก</h3>${rumorsHtml}${officerHtml}${newsHtml}` : ''}
        </div>
        <div class="overlay-foot">
          <button type="button" class="g-btn gold full-btn" id="btn-next-season">
            ${S.stats.over ? 'ดูบทสรุปพงศาวดาร' : willHit1353 ? 'เปิดม้วนสรุปศักราช ค.ศ. 1353' : `ขึ้นฤดู${E.SEASONS[(S.q + 1) % 4]}`}
          </button>
        </div>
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

function buildFeedbackSummary(S, bundle) {
  const titleNames = E.titles(S)
    .map(k => formatEntry(bundle, 'title', k, {}, { year: S.year })?.name || k)
    .join(', ');
  const tierLabel = S.tier >= 3 ? 'เขตอำเภอ' : S.tier >= 2 ? `ขั้นป้อม (ฤดูที่ ${S.home.fortReachedAt})` : 'ขั้นหมู่บ้าน';
  const stanceTh = E.getStanceMeta(S.player?.stance).th;
  const closeResult = S.stats.over === 'collapsed'
    ? 'ล่มสลายกลางทาง'
    : S.tier < 2
      ? 'ยังไม่ถึงขั้นป้อม'
      : S.stats.closeWin
        ? 'ชนะศึกตัดสิน 1353'
        : `พ่ายศึก 1353 (เมืองขึ้นฝ่าย${E.FACTION_NAMES[S.diplomacy.lord] || S.diplomacy.lord})`;
  return [
    `แผ่นดินไร้นาย (ค.ศ. 1351–1353) · ${rankTitle(S.player?.rank)} ${S.player?.name} แห่ง${S.home?.name}`,
    `ฐานะ: ${tierLabel} · จุดยืน: ${stanceTh} · ผลศึก 1353: ${closeResult}`,
    `ประชากร ${N(E.people(S))} คน · ทหาร ${N(S.home.men)} คน · หมู่บ้านใต้ธง ${S.local.villages.filter(v => v.in).length}/5`,
    `ฉายา: ${titleNames}`,
  ].join('\n');
}

function summarizeStoryFlags(S) {
  const f = S.local?.storyFlags || {};
  const lines = [];
  if (f.corvee1351 === 'full') lines.push('ปี 1351: ส่งแรงงานขุดแม่น้ำหวงเหอครบตามหมายหลวง');
  else if (f.corvee1351 === 'bribe_half') lines.push('ปี 1351: ยัดสินบนลดยอดแรงงานขุดแม่น้ำลงครึ่งหนึ่ง');
  else if (f.corvee1351 === 'refuse') lines.push('ปี 1351: ปฏิเสธหมายเกณฑ์ขุดแม่น้ำเพื่อรักษาคนเฝ้าหมู่บ้าน');
  if (f.rebelContact === 'friendly') lines.push('ปี 1352: ผูกไมตรีเบื้องต้นกับผู้แทนผ้าแดงจากเหาโจว');
  else if (f.rebelContact === 'warn-off') lines.push('ปี 1352: ขีดเส้นเขตแดนไม่ให้กองผ้าแดงล่วงล้ำ');
  if (f.rebelShelter === 'shelter') lines.push('หนาว 1352: ให้ที่หลบซ่อนแก่กลุ่มผ้าแดงที่หนีทัพหลวง');
  else if (f.rebelShelter === 'hand-over') lines.push('หนาว 1352: จับกลุ่มผ้าแดงส่งที่ว่าการหยวน');
  if (f.climaxChoice === 'side-yuan') lines.push('ปลายปี 1353: ตัดสินใจหนุนราชสำนักหยวน');
  else if (f.climaxChoice === 'pact-rebel') lines.push('ปลายปี 1353: จับมือฝ่ายโพกผ้าแดงต้านทัพหลวง');
  else if (f.climaxChoice === 'stall-both') lines.push('ปลายปี 1353: ส่งบรรณาการถ่วงเวลาทั้งสองฝ่าย');
  else if (f.climaxChoice === 'stand-alone') lines.push('ปลายปี 1353: ชักธงอิสระตั้งรับด้วยกำลังตนเอง');
  return lines;
}

function renderEndingModal(app) {
  const S = app.S;
  const collapsed = S.stats.over === 'collapsed';
  const vassal = !collapsed && S.tier >= 2 && (S.stats.closeWin === false || Boolean(S.diplomacy.lord));
  const wonIndependent = !collapsed && !vassal && S.tier >= 2;

  const picSvg = collapsed
    ? modalPictureSvg('big:graves', S.player.gender)
    : wonIndependent
      ? modalPictureSvg('story:parade', S.player.gender)
      : vassal
        ? modalPictureSvg('story:surrender', S.player.gender)
        : modalPictureSvg('story:harvest', S.player.gender);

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
  const flagLines = summarizeStoryFlags(S);
  const villagesIn = S.local.villages.filter(v => v.in).length;
  const tierLabel = S.tier >= 3 ? 'เขตอำเภอ (ขั้น 3)' : S.tier >= 2 ? `ขั้นป้อม (ฤดูที่ ${S.home.fortReachedAt})` : 'ขั้นหมู่บ้าน';
  const stanceMeta = E.getStanceMeta(S.player.stance);

  const prof = app.getProfile ? app.getProfile() : E.createDefaultProfile();
  const compSum = E.getCompendiumSummary(prof);
  const runAchIds = (app.runUnlockedAchievements || []).filter(id => Boolean(prof.achievements[id]));
  const unlockedHere = runAchIds
    .map(id => E.ACHIEVEMENT_DEFS.find(a => a.id === id))
    .filter(Boolean);

  return `
    <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="สรุปพงศาวดารบทที่ 1" id="modal-ending">
      <div class="overlay-inner overlay-flex">
        <div class="overlay-pic">${picSvg}</div>
        <div class="overlay-body">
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
            <li>จุดยืน / สถานะ <b>${stanceMeta.th}${S.diplomacy.lord ? ` (เมืองขึ้นฝ่าย${E.FACTION_NAMES[S.diplomacy.lord]})` : ''}</b></li>
            <li>ประชากร / ทหาร <b>${N(E.people(S))} คน / ${N(S.home.men)} คน</b></li>
            <li>หมู่บ้านใต้ธง <b>${villagesIn} จาก 5 แห่ง</b></li>
            <li>ล้มตาย / หนีตลอดทาง <b>${N(S.stats.dead)} / ${N(S.stats.fled)} คน</b></li>
            <li>ชนะศึก / แพ้ศึก <b>${S.stats.wonN} / ${S.stats.lostN} ครั้ง</b></li>
          </ul>
          ${
            unlockedHere.length > 0
              ? `<h3>ตราที่จารึกใหม่ในรอบนี้</h3>
                 <div class="badge-row" style="margin-bottom:8px">
                   ${unlockedHere.map(a => `<span class="badge gold">${a.title}</span>`).join('')}
                 </div>`
              : ''
          }
          ${
            flagLines.length > 0
              ? `<h3>เส้นทางที่ท่านเลือกตลอด 3 ปี</h3><ul class="off-ledger">${flagLines.map(l => `<li>${l}</li>`).join('')}</ul>`
              : ''
          }
          ${
            causes.length > 0 && !wonIndependent
              ? `<h3>จุดที่ต้องระวัง</h3><ul class="wl">${causes.map(c => `<li>${c}</li>`).join('')}</ul>`
              : ''
          }
          <div class="frontier-box finale-wait-box">
            <h3>สิ้นสุดช่วงตั้งตัว · ลุ่มน้ำหวย (ค.ศ. 1351–1353)</h3>
            <p>เรื่องราวและตราเกียรติยศของท่านถูกจารึกไว้ในหอจารึกแล้ว (ตราความสำเร็จ ${compSum.achUnlocked}/${compSum.achTotal} · ขุนศึก ${compSum.warlordDiscovered}/${compSum.warlordTotal})</p>
            <p>ยุคถัดไป: ขุนศึกชิงหัวเมือง (ค.ศ. 1354+) และมหาศึกชิงแผ่นดินกับเหล่าขั้วอำนาจใหญ่กำลังจัดเตรียม — กดดูทำเนียบขุนศึกหรือคัดลอกสรุปผลส่งฟีดแบ็กได้ด้านล่าง</p>
          </div>
          <h3>พงศาวดาร</h3>
          ${renderChronicleHtml(S, app.bundle)}
        </div>
        <div class="overlay-foot overlay-foot-stack">
          <div class="two-col-btns">
            <button type="button" class="g-btn paper" id="btn-open-compendium" data-comp-start-tab="achievements">หอจารึก (${compSum.achUnlocked}/${compSum.achTotal})</button>
            <button type="button" class="g-btn paper" id="btn-copy-feedback">คัดลอกสรุปผล</button>
          </div>
          <button type="button" class="g-btn gold full-btn" id="btn-play-again">เริ่มรอบใหม่ / กลับหน้าแรก</button>
        </div>
      </div>
    </div>
  `;
}

export function attachModals(app) {
  app.hooks.renderOverlay = a => {
    const S = a.S;
    if (!S) return '';
    // 7-Level Overlay Priority Stack (Demo Ship Blueprint v3 §1C)
    if (S.events.activeModal) return renderEventModal(a);
    const showMilestone = S.done >= E.FORT.act1Seasons && !S.sandbox?.continued;
    if (S.stats.over || showMilestone || S.year >= 1375) return renderEndingModal(a);
    if (S.local?.lastChoiceOutcome) return renderChoiceOutcomeModal(a, S.local.lastChoiceOutcome);
    const pendingInc = E.getPendingIncident(S);
    if (pendingInc) return renderIncidentModal(a, pendingInc);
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
      a.playSfx('horn');
    } else if (S.turnPhase === 'report') {
      a.playSfx('gong');
    }
    a.render();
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
    if (btn.id === 'btn-incident-ack') {
      E.acknowledgeIncident(S, btn.dataset.incidentAck || null);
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
    if (btn.dataset.envoysChoice) {
      const optionId = btn.dataset.envoysChoice;
      a.playSfx('horn');
      E.submitTwoEnvoys(S, { optionId }, { warEngine: globalThis.War?.Engine });
      if (!a.hooks.renderWar && S.activeBattle) {
        let eng = S.activeBattle.engine;
        while (!eng.over) eng = globalThis.War.Engine.round(eng, ['hold', 'hold', 'hold'], null);
        S.activeBattle.engine = eng;
        E.finishActiveBattle(S, globalThis.War.Engine.result(eng), {
          warEngine: globalThis.War.Engine,
          eventsData: a.bundle.events,
        });
      }
      a.save();
      a.render();
      return true;
    }
    if (btn.id === 'btn-next-season') {
      a.playSfx('season');
      a.draft.eventStep = 0;
      const adv = E.advanceToNextSeason(S, { eventsData: a.bundle.events });
      if (adv.finished) {
        a.syncProfile?.({ runFinished: true, silent: true });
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
    if (btn.id === 'btn-copy-feedback') {
      const summary = buildFeedbackSummary(S, a.bundle);
      const copyDone = () => {
        a.playSfx('stamp');
        a.toast('คัดลอกสรุปผลแล้ว นำไปวางส่งฟีดแบ็กได้เลย');
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(summary)
          .then(copyDone)
          .catch(() => {
            a.toast('สรุปผลพร้อมแล้ว (เบราว์เซอร์จำกัดการเข้าถึงคลิปบอร์ด)');
          });
      } else {
        try {
          const ta = document.createElement('textarea');
          ta.value = summary;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          copyDone();
        } catch {
          a.toast('สรุปผลพร้อมแล้ว');
        }
      }
      return true;
    }
    if (btn.id === 'btn-play-again') {
      a.playSfx('page');
      a.setSessionActive(false);
      a.S = null;
      a.tab = 'eco';
      a.mobilePanelOpen = false;
      a.screen = 'title';
      a.render();
      return true;
    }

    return prevClick?.(a, e, btn) || false;
  };
}
