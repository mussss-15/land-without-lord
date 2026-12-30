// แผงงาน 5 แท็บ (เศรษฐกิจ พัฒนา ทัพ การเมือง พงศาวดาร) + เรื่องค้างรายเรื่อง + ทางลัดแก้ปัญหา

import * as E from '../engine/index.js';
import { formatEntry, formatLogLine, getSeasonNews } from '../content/loader.js';
import { icon, npcPortrait } from './assets.js';
import { PIN_MAP } from './city-view.js';

const N = x => Math.round(x).toLocaleString('en');
const UNITS = { rice: 'สือ', wood: 'ท่อน', iron: 'ชั่ง' };

export function renderCalendarHtml(S, opts = {}) {
  const c = E.calendar(S, opts);
  const runMonth = E.runOut(c);
  const civWant = (S.home.civ + (opts.civ || 0)) * E.C.eat;
  const menStoreOk = S.home.men * E.C.soldierEat * 6;
  const row = (label, clsFn, badFn) =>
    `<div class="calr"><b>${label}</b>${c.out
      .map(x => `<i class="${badFn(x) ? 'bad' : clsFn(x)}"></i>`)
      .join('')}</div>`;

  return `
    <div class="cal">
      <div class="calr mo"><b>เดือน</b>${c.out.map(x => `<span>${((x.m - 1) % 12) + 1}</span>`).join('')}</div>
      ${row('ชาวบ้าน', x => (x.house > civWant * 3 ? 'full' : 'low'), x => x.short > 0.02)}
      ${row('ยุ้งหลวง', x => (x.store > menStoreOk ? 'full' : 'low'), x => x.thin > 0.02)}
    </div>
    <p class="${runMonth ? 'warn' : 'ok'}">${runMonth ? `ข้าวชาวบ้านจะหมดเดือน ${runMonth}` : 'ข้าวชาวบ้านพอกินครบ 12 เดือน'}</p>
  `;
}

function sliderHtml(id, max, value, labelHtml, liveKey) {
  const mx = Math.max(0, Math.floor(max));
  const v = Math.max(0, Math.min(mx, Math.round(value)));
  return `
    <label class="sl-lab" for="${id}"><b>${labelHtml}</b><span data-live="${liveKey}"></span></label>
    <input class="g-range" type="range" id="${id}" min="0" max="${mx}" value="${v}"${mx < 1 ? ' disabled' : ''}>
  `;
}

function oneOrderLabel(text) {
  return `${text}<small>ใช้ 1 คำสั่ง</small>`;
}

const FIX_MAP = {
  relief: ['แจกข้าวจากยุ้ง', 'eco', 'relief'],
  trade: ['ซื้อขายที่ตลาดอำเภอ', 'eco', 'trade'],
  tax: ['ปรับภาษี', 'eco', 'tax'],
  jobs: ['แบ่งแรงงาน', 'eco', 'jobs'],
  recruit: ['เรียกอาสาเพิ่ม', 'army', 'rec'],
  hire: ['จ้างทหารแตกทัพ', 'army', 'hire'],
  train: ['ฝึกทหาร', 'army', 'train'],
  scout: ['ส่งคนไปสืบ', 'army', 'camp'],
  attack: ['ยกไปบุกรังโจร', 'army', 'camp'],
  villages: ['จัดการห้าหมู่บ้านรอบข้าง', 'army', 'villages'],
  officers: ['ดูแผงนายทัพ', 'army', 'officers'],
  draft: ['กำหนดจำนวนคนขุดแม่น้ำ', 'pol', 'duty'],
  quota: ['กำหนดยอดส่วยข้าวหลวง', 'pol', 'duty'],
  rebel: ['กำหนดยอดส่งข้าวผ้าแดง', 'pol', 'duty'],
  fort: ['ตรวจเกณฑ์ขั้นป้อม', 'pol', 'fort'],
};

function resolveFix(fixKey) {
  if (fixKey.startsWith('b:')) {
    const bKey = fixKey.slice(2);
    return [E.BUILDINGS[bKey]?.th || bKey, 'dev', bKey];
  }
  return FIX_MAP[fixKey] || [fixKey, 'eco', 'jobs'];
}

export function renderChronicleHtml(S, bundle) {
  const groups = {};
  for (const l of S.log) {
    const key = `${l.y}-${l.q}`;
    const text = formatLogLine(bundle, l);
    if (text) (groups[key] ||= []).push({ kind: 'log', text });
  }
  // รวมข่าวแผ่นดินที่ผ่านมาแล้ว (กรองข่าวซ้ำอีเวนท์และเลื่อน 1351 m4 ตามข้อตกลงที่ 6)
  const curT = E.seasonIndex(S);
  for (let t = 0; t < curT; t++) {
    const y = 1351 + Math.floor(t / 4);
    const q = t % 4;
    const newsList = getSeasonNews(bundle, S, y, q);
    for (const n of newsList) {
      const key = `${y}-${q}`;
      (groups[key] ||= []).push({ kind: 'news', text: `เดือน ${n.m}: ${n.text}` });
    }
  }
  const keys = Object.keys(groups).sort((a, b) => {
    const [ya, qa] = a.split('-').map(Number);
    const [yb, qb] = b.split('-').map(Number);
    return yb * 4 + qb - (ya * 4 + qa);
  });
  if (keys.length === 0) return '<p>ยังไม่มีบันทึกในรอบนี้</p>';
  return keys
    .map(key => {
      const [y, q] = key.split('-').map(Number);
      const rows = groups[key]
        .map(item => `<p class="ln${item.kind === 'news' ? ' rumor' : ''}">${item.text}</p>`)
        .join('');
      return `<h3>ฤดู${E.SEASONS[q]} ค.ศ. ${y}</h3>${rows}`;
    })
    .join('');
}

function renderEcoTab(app) {
  const S = app.S;
  const maxStore = Math.max(0, Math.floor(S.home.store));
  const [dealKey, isSell] = app.draft.deal;
  const maxTrade = E.tradeMax(S, dealKey, Boolean(isSell));
  app.draft.relief = Math.min(app.draft.relief ?? 0, maxStore);
  app.draft.amt = Math.min(app.draft.amt ?? 0, maxTrade);
  const disOrder = S.home.orders < 1 ? ' disabled' : '';

  const riceBuyPrice = E.price(S, 'rice', false);
  const priceNote =
    S.world.modifiers.ricePriceMult > 1 && E.seasonIndex(S) <= S.world.modifiers.ricePriceUntil
      ? ' (ศึกโพกผ้าแดงทำให้ราคาซื้อข้าวแพงขึ้น 30%)'
      : S.world.modifiers.saltShortage
        ? ' (ทางเกลือขาดทำให้ของตลาดแพงขึ้น 10%)'
        : '';

  return `
    <h2>เศรษฐกิจ</h2>
    <div data-live="cal"></div>

    <h3 id="sec-jobs">แรงงาน ${N(S.home.hands)} คน <span data-live="idle"></span></h3>
    ${Object.entries(E.JOBS)
      .map(([jobKey, jobLabel]) =>
        sliderHtml(
          `j-${jobKey}`,
          S.home.hands,
          S.home.jobs[jobKey],
          `${jobLabel} <output id="out-j-${jobKey}">${S.home.jobs[jobKey]}</output>`,
          `job-${jobKey}`,
        ),
      )
      .join('')}

    <h3 id="sec-tax">ภาษีนา (เก็บตอนเกี่ยวข้าว)</h3>
    <div class="seg">
      ${E.C.taxNames
        .map(
          (name, idx) =>
            `<button type="button" data-tax="${idx}" id="btn-tax-${idx}" aria-pressed="${S.home.tax === idx}"${S.q === 3 ? ' disabled' : ''}>${name}</button>`,
        )
        .join('')}
    </div>
    ${S.year >= 1352 && E.FORT.taxFlee[S.home.tax] > 0 ? `<p class="warn">ภาษีขั้นนี้จะมีชาวบ้านหนีราว ${N(S.home.civ * E.FORT.taxFlee[S.home.tax])} คนหลังเกี่ยวข้าว</p>` : ''}

    <h3 id="sec-relief">แจกข้าวจากยุ้งหลวง</h3>
    ${sliderHtml('sl-relief', maxStore, app.draft.relief, 'จำนวนที่จะแจก', 'relief')}
    <button type="button" class="g-btn full-btn" id="btn-do-relief"${maxStore < 1 ? ' disabled' : disOrder}>${oneOrderLabel('แจกข้าวชาวบ้าน')}</button>

    <h3 id="sec-trade">ตลาดอำเภอ</h3>
    <p>ราคาซื้อข้าวฤดูนี้สือละ ${riceBuyPrice.toFixed(2)} ตำลึง${priceNote} ต้องจัดคนหาบขนก่อนจึงค้าได้</p>
    <div class="seg">
      ${[
        ['rice', 0, 'ซื้อข้าว'],
        ['rice', 1, 'ขายข้าว'],
        ['wood', 0, 'ซื้อไม้'],
        ['iron', 0, 'ซื้อเหล็ก'],
      ]
        .map(
          ([k, s, label]) =>
            `<button type="button" data-deal="${k},${s}" aria-pressed="${dealKey === k && isSell === s}">${label}</button>`,
        )
        .join('')}
    </div>
    ${sliderHtml('sl-amt', maxTrade, app.draft.amt, 'จำนวนซื้อขาย', 'trade')}
    ${maxTrade < 1 ? '<p class="warn">เพิ่มคนหาบขน หรือตรวจเงิน/ของในคลังก่อน</p>' : ''}
    <button type="button" class="g-btn full-btn" id="btn-do-trade"${maxTrade < 1 ? ' disabled' : disOrder}>${oneOrderLabel('ส่งคนไปตลาด')}</button>
  `;
}

function renderDevTab(app) {
  const S = app.S;
  const keys = Object.keys(E.BUILDINGS).filter(k => {
    const b = E.BUILDINGS[k];
    if (S.year < b.minYear) return false;
    if (k === 'huts' && !S.home.tents && !S.home.queue.some(x => x.k === 'huts')) return false;
    return true;
  });

  return `
    <h2>พัฒนา${S.tier >= 2 ? 'ป้อม' : 'หมู่บ้าน'}</h2>
    <p>จ่ายไม้และเหล็กตอนสั่ง ใช้คนก่อสร้างจนเสร็จ ถ้าคนไม่พอจะยกไปทำต่อฤดูหน้า</p>
    ${sliderHtml(
      'j-build',
      S.home.hands,
      S.home.jobs.build,
      `คนก่อสร้าง <output id="out-j-build">${S.home.jobs.build}</output>`,
      'job-build',
    )}
    ${keys
      .map(k => {
        const b = E.buildingInfo(S, k);
        const q = S.home.queue.find(x => x.k === k);
        const err = E.canBuild(S, k);
        const done = Boolean(S.home.built[k] && !b.again);
        const canCancel = q && q.at === E.seasonIndex(S) && !q.did;
        const pct = q ? Math.round((q.did / Math.max(1, q.need)) * 100) : 0;

        return `
          <div class="job-row" id="sec-${k}">
            <div>
              <b>${b.th}</b>
              <span>${b.gain}</span>
              <span class="cost-line">
                ${icon('wood', 18)}${N(b.wood)} ท่อน
                ${b.iron ? `${icon('iron', 18)}${N(b.iron)} ชั่ง` : ''}
                ${icon('person', 18)}${N(b.work)} คน·ฤดู
              </span>
            </div>
            ${
              done
                ? '<em>เสร็จแล้ว</em>'
                : q
                  ? `<div>
                      <div class="g-bar green" style="--v:${pct}%"><i></i></div>
                      ${
                        canCancel
                          ? `<button type="button" class="g-btn paper" data-cancel-build="${k}" style="margin-top:4px">ยกเลิก</button>`
                          : `<span style="text-align:center">เหลือ ${N(q.need - q.did)} คน</span>`
                      }
                    </div>`
                  : `<button type="button" class="g-btn" data-build="${k}"${err ? ' disabled' : ''}>${err || 'สั่งสร้าง'}</button>`
            }
          </div>
        `;
      })
      .join('')}
  `;
}

function renderArmyTab(app) {
  const S = app.S;
  const maxRec = E.recruitMax(S);
  const maxHire = E.hireMax(S);
  app.draft.rec = Math.min(app.draft.rec ?? 0, maxRec);
  app.draft.hire = Math.min(Math.max(E.FORT.hireMin, app.draft.hire ?? E.FORT.hireMin), Math.max(E.FORT.hireMin, maxHire));
  const disOrder = S.home.orders < 1 ? ' disabled' : '';

  const known = Boolean(S.local.campSeen || S.home.built.tower);
  const y1Foes = E.foeCount(S);
  const vetLabel = ['ยังไม่เคยฝึก', 'พอยืนแถวได้', 'ฝึกเต็มที่'][Math.round(S.home.vet)] || 'ฝึกเต็มที่';
  const weaponLabel =
    E.frontUnit(S) === 'spear'
      ? 'หอก + ธนูล่าสัตว์'
      : E.frontUnit(S) === 'bamboo'
        ? 'ไม้ไผ่แหลม + สลิง'
        : 'คราดชาวบ้าน + สลิง';

  const mapTier = S.year >= 1352 ? 2 : 1;
  const mapOwn = S.year >= 1352 ? E.villageMapOwners(S) : {};
  const mapSvg = globalThis.War.Map.svg(mapTier, E.SEASON_KEYS[S.q], { own: mapOwn })
    .replace(/width="390" height="560"/, '')
    .replace(/viewBox="[^"]*"/, mapTier === 2 ? 'viewBox="0 90 390 430"' : 'viewBox="0 30 390 340"');

  const extraArmyHtml = app.hooks.renderArmyExtra ? app.hooks.renderArmyExtra(app) : '';

  return `
    <h2>แผนที่และทัพ</h2>
    <div class="map-box" id="sec-map">${mapSvg}</div>
    <ul class="kv">
      <li>ทหารทั้งหมด <b>${N(S.home.men)} คน</b></li>
      <li>เฝ้าฐาน / เฝ้าหมู่บ้าน <b>${N(E.homeMen(S))} / ${N(E.totalVillageGuards(S))} คน</b></li>
      <li>อาวุธครบมือ <b>${N(S.home.arms)} ชุด (${weaponLabel})</b></li>
      <li>การฝึก <b>${vetLabel}</b></li>
      ${
        S.year === 1351
          ? `<li>โจรที่รู้ <b>${S.local.raided || y1Foes < 12 ? 'ไม่มี' : known ? `${N(y1Foes)} คน` : 'ไม่รู้จำนวนแน่'}</b></li>`
          : `<li>ค่าจ้างทหารฤดูนี้ <b>${N(E.armyWage(S))} ตำลึง</b></li>`
      }
    </ul>

    <h3 id="sec-rec">เรียกอาสาเพิ่ม</h3>
    ${sliderHtml('sl-rec', maxRec, app.draft.rec, 'จำนวนอาสา', 'rec')}
    <p>อาสาที่เรียกมาจะออกจากแรงงานทำนา และกินข้าวหลวงมากกว่าชาวบ้านครึ่งเท่า</p>
    <button type="button" class="g-btn full-btn" id="btn-do-rec"${maxRec < 1 ? ' disabled' : disOrder}>${oneOrderLabel('เรียกอาสา')}</button>

    ${
      S.year >= 1352
        ? `<h3 id="sec-hire">จ้างทหารแตกทัพ (คนละ ${E.FORT.hire} ตำลึง พร้อมอาวุธ)</h3>
           ${sliderHtml('sl-hire', maxHire, Math.min(app.draft.hire, maxHire), 'จำนวนจ้าง', 'hire')}
           <button type="button" class="g-btn full-btn" id="btn-do-hire"${maxHire < E.FORT.hireMin ? ' disabled' : disOrder}>${oneOrderLabel('จ้างทหารแตกทัพ')}</button>`
        : ''
    }

    <h3 id="sec-train">ฝึกทหาร</h3>
    <button type="button" class="g-btn full-btn" id="btn-do-train"${S.home.vet > 1.5 ? ' disabled' : disOrder}>${oneOrderLabel('ฝึกหนึ่งฤดู')}</button>

    ${
      S.year === 1351 && !S.local.campGone && !S.local.raided && S.q < 3
        ? `<h3 id="sec-camp">รังโจรบนเขา</h3>
           <div class="two-col-btns">
             <button type="button" class="g-btn paper" id="btn-do-scout"${S.local.campSeen ? ' disabled' : disOrder}>${oneOrderLabel(S.local.campSeen ? 'สืบแล้ว' : 'ส่งคนไปสืบ')}</button>
             <button type="button" class="g-btn danger" id="btn-do-camp"${S.home.men < E.C.minFightMen ? ' disabled' : disOrder}>${oneOrderLabel('ยกไปบุกรัง')}</button>
           </div>`
        : ''
    }

    ${extraArmyHtml}
  `;
}

function renderPolTab(app) {
  const S = app.S;
  const disOrder = S.home.orders < 1 ? ' disabled' : '';
  const askItems = E.askList(S);
  const fortItems = S.year >= 1352 ? E.fortChecklist(S) : [];

  return `
    <h2>การเมือง</h2>
    <ul class="kv">
      <li>ใจชาวบ้าน <b>${E.word('heart', S.home.heart)}</b></li>
      <li>ราชสำนักหยวน <b>${E.word('court', S.factions.yuan.affinity)}</b></li>
      ${S.year >= 1352 || S.local.rebelUnlocked ? `<li>ฝ่ายโพกผ้าแดง <b>${E.word('rebel', S.local.rebelAffinity)}</b></li>` : ''}
      <li>ชื่อเสียง <b>${E.word('fame', S.home.fame)}</b></li>
      ${S.diplomacy.lord ? `<li class="bad">สถานะเมืองขึ้น <b>ขึ้นต่อฝ่าย${E.FACTION_NAMES[S.diplomacy.lord] || S.diplomacy.lord}</b></li>` : ''}
    </ul>

    <h3 id="sec-duty">ภาระส่วยและหมายเกณฑ์ปีนี้</h3>
    ${
      S.q === 0
        ? sliderHtml('sl-draft', S.local.draftDue, S.local.draft, `คนขุดแม่น้ำ (ขอ ${N(S.local.draftDue)} คน)`, 'draft')
        : `<p>ส่งคนขุดแม่น้ำแล้ว ${N(S.local.sentDraft)} จาก ${N(S.local.draftDue)} คน</p>`
    }
    ${
      S.q < 3
        ? sliderHtml('sl-send', S.local.quotaDue, S.local.send, `ส่วยข้าวหลวง (ขอ ${N(S.local.quotaDue)} สือ)`, 'send')
        : `<p>ส่งส่วยข้าวหลวงแล้ว ${N(S.local.sentQuota)} จาก ${N(S.local.quotaDue)} สือ</p>`
    }
    ${
      S.local.rebelUnlocked && S.q === 2 && S.local.rebelDue > 0
        ? sliderHtml('sl-send-r', S.local.rebelDue, S.local.sendR, `ส่งข้าวฝ่ายผ้าแดง (ขอ ${N(S.local.rebelDue)} สือ)`, 'sendR')
        : S.local.rebelUnlocked && S.q === 3 && S.local.rebelDue > 0
          ? `<p>ส่งข้าวฝ่ายผ้าแดงแล้ว ${N(S.local.sentR)} จาก ${N(S.local.rebelDue)} สือ</p>`
          : ''
    }

    <h3 id="sec-ask">ถวายฎีกาขอเป็นนายตำบล</h3>
    <p>ถวายได้ในฤดูหนาว ผ่านเมื่อครบทุกเงื่อนไข</p>
    <ul class="ck">
      ${askItems
        .map(([label, ok]) => `<li class="${ok ? 'y' : ''}">${icon(ok ? 'approve' : 'lock', 20)}${label}</li>`)
        .join('')}
    </ul>
    ${
      S.player.rank === 'r1'
        ? `<button type="button" class="g-btn gold full-btn" id="btn-do-ask"${S.q !== 3 || S.local.asked ? ' disabled' : disOrder}>${oneOrderLabel(S.local.asked ? 'ถวายฎีกาแล้ว รอผลปลายหนาว' : 'ถวายฎีกา')}</button>`
        : '<p class="ok">ได้รับแต่งตั้งเป็นนายตำบลแล้ว</p>'
    }

    ${
      S.year >= 1352
        ? `<h3 id="sec-fort">เกณฑ์เลื่อนขั้นเป็นป้อม ${S.tier >= 2 ? '<span>(ผ่านแล้ว)</span>' : ''}</h3>
           <ul class="ck">
             ${fortItems
               .map(([label, ok]) => `<li class="${ok ? 'y' : ''}">${icon(ok ? 'approve' : 'lock', 20)}${label}</li>`)
               .join('')}
           </ul>`
        : ''
    }
  `;
}

function renderAllMatters(app) {
  const S = app.S;
  const ms = E.matters(S);
  return `
    <h2>เรื่องค้าง (${ms.length})</h2>
    <p>ไม่ต้องตอบทุกเรื่อง แก้ที่ต้นเหตุแล้วเรื่องค้างจะหายไปเอง</p>
    ${
      ms
        .map(m => {
          const entry = formatEntry(app.bundle, m.isCrisis ? 'crisis' : 'matter', m.on, m.v, { year: S.year });
          const ic = PIN_MAP[m.on]?.[2] || 'alert';
          return `<button type="button" class="matter-row${m.hot ? ' now' : ''}" data-matter="${m.on}">${icon(ic, 28)}<span>${entry?.title || m.on}</span></button>`;
        })
        .join('') || '<p>ไม่มีเรื่องค้างในฤดูนี้</p>'
    }
  `;
}

function renderOneMatter(app) {
  const S = app.S;
  const m = E.matters(S).find(x => x.on === app.matterId);
  if (!m) {
    return `<h2>เรื่องนี้จบแล้ว</h2><p>ต้นเหตุถูกแก้เรียบร้อย เรื่องค้างจึงหายไปเอง</p>`;
  }
  const entry = formatEntry(app.bundle, m.isCrisis ? 'crisis' : 'matter', m.on, m.v, { year: S.year });
  const speaker = entry?.who ? npcPortrait(entry.who, S.seed * 7 + m.on.length, entry.expr || 'neutral') : null;
  const fixes = (m.fix || []).map(k => {
    const [label, tabId, secId] = resolveFix(k);
    return `<button type="button" class="g-btn paper" data-go-fix="${tabId},${secId}">${label}</button>`;
  });

  return `
    ${
      speaker
        ? `<div class="speaker-box">${speaker.svg}<div><b>${speaker.name}</b><br><small>${speaker.job}</small></div></div>`
        : ''
    }
    <h2>${entry?.title || m.on}</h2>
    <p>${entry?.text || ''}</p>
    ${entry?.left ? `<p class="left-box"><b>ถ้าปล่อยไว้:</b> ${entry.left}</p>` : ''}
    <h3>ทางลัดไปแก้ต้นเหตุ</h3>
    <div class="fix-list">${fixes.join('')}</div>
  `;
}

function renderEndConfirm(app) {
  const S = app.S;
  const warns = [];
  const f = E.forecast(S);
  const idl = E.idle(S);
  if (S.home.orders > 0) warns.push(`คำสั่งเหลือ ${S.home.orders} ครั้ง (ไม่ยกไปฤดูหน้า)`);
  if (f.short > 1) warns.push(`ข้าวชาวบ้านขาด ${N(f.short)} สือในฤดูนี้`);
  else {
    const cal = E.calendar(S);
    const m = E.runOut(cal);
    if (m && cal.out.findIndex(x => x.short > 0.02) < 7) warns.push(`ข้าวชาวบ้านจะหมดเดือน ${m}`);
  }
  if (idl > 15) warns.push(`ยังมีคนว่างงาน ${N(idl)} คน`);
  if (S.home.jobs.farm < E.need(S)) warns.push(`คนทำนาขาดอีก ${N(E.need(S) - S.home.jobs.farm)} คน`);
  if (f.z.spoil > 20) warns.push(`ข้าวล้นยุ้ง จะเสีย ${N(f.z.spoil)} สือ`);
  if (S.q === 2 && (S.year >= 1352 || E.foeCount(S) >= 12)) warns.push('ปลายฤดูใบไม้ร่วงจะมีโจรลงมาปล้น');

  return `
    <h2>จบฤดู${E.SEASONS[S.q]} ค.ศ. ${S.year}</h2>
    ${warns.length ? `<ul class="wl">${warns.map(w => `<li>${w}</li>`).join('')}</ul>` : '<p class="ok">ไม่พบเรื่องเร่งด่วนค้างอยู่</p>'}
    <div class="two-col-btns">
      <button type="button" class="g-btn paper" id="btn-end-cancel">กลับไปแก้</button>
      <button type="button" class="g-btn" id="btn-end-go">ยืนยันจบฤดู</button>
    </div>
  `;
}

export function attachPanels(app) {
  app.hooks.renderPanel = () => {
    if (app.tab === 'eco') return renderEcoTab(app);
    if (app.tab === 'dev') return renderDevTab(app);
    if (app.tab === 'army') return renderArmyTab(app);
    if (app.tab === 'pol') return renderPolTab(app);
    if (app.tab === 'log') return `<h2>พงศาวดาร</h2>${renderChronicleHtml(app.S, app.bundle)}`;
    if (app.tab === 'all') return renderAllMatters(app);
    if (app.tab === 'one') return renderOneMatter(app);
    if (app.tab === 'end-confirm') return renderEndConfirm(app);
    return renderEcoTab(app);
  };

  app.hooks.updateLive = () => {
    const S = app.S;
    if (!S) return;
    const setLive = (key, html) => {
      app.root.querySelectorAll(`[data-live="${key}"]`).forEach(el => {
        el.innerHTML = html;
      });
    };
    setLive('cal', renderCalendarHtml(S));
    const idl = E.idle(S);
    setLive('idle', idl ? `ว่าง ${N(idl)} คน` : 'จัดครบทุกคน');
    setLive(
      'job-farm',
      S.q === 3 ? 'หน้าหนาวไม่มีงานนา' : `ต้องใช้ ${N(E.need(S))} คน · คาดได้ข้าว ${N(E.crop(S))} สือ`,
    );
    setLive('job-forest', `ได้ไม้ ${N(S.home.jobs.forest * E.C.log)} ท่อน`);
    const out = E.output(S);
    setLive(
      'job-craft',
      out.sets ? `ทำอาวุธ ${N(out.sets)} ชุด · เงิน ${N(out.silver)} ตำลึง` : `ขายงานช่าง ได้ ${N(out.silver)} ตำลึง`,
    );
    setLive('job-haul', `ขนได้อีก ${N(Math.max(0, S.home.jobs.haul * E.C.haul - S.home.hauled))} สือ`);
    const wl = S.home.queue.reduce((a, x) => a + (x.need - x.did), 0);
    setLive('job-build', wl ? `งานค้างต้องใช้ ${N(wl)} คน·ฤดู` : 'ยังไม่ได้สั่งสร้าง');

    setLive('relief', `แจก ${N(app.draft.relief)} สือ`);
    const [dk, ds] = app.draft.deal;
    setLive(
      'trade',
      `${ds ? 'ขาย' : 'ซื้อ'} ${N(app.draft.amt)} ${UNITS[dk]} ${ds ? 'ได้' : 'จ่าย'} ${N(app.draft.amt * E.price(S, dk, Boolean(ds)))} ตำลึง`,
    );
    setLive('rec', `เรียก ${N(app.draft.rec)} คน`);
    setLive('hire', `จ้าง ${N(app.draft.hire)} คน (${N(app.draft.hire * E.FORT.hire)} ตำลึง)`);
    setLive('draft', `ส่ง ${N(S.local.draft)} คน`);
    setLive('send', `ส่ง ${N(S.local.send)} สือ`);
    setLive('sendR', `ส่ง ${N(S.local.sendR)} สือ`);
  };

  const prevInput = app.hooks.onInput;
  app.hooks.onInput = (a, e) => {
    if (prevInput?.(a, e)) return true;
    const t = e.target;
    const id = t.id;
    const v = Number(t.value);
    const S = a.S;
    if (!S) return false;

    if (id.startsWith('j-')) {
      const k = id.slice(2);
      E.setJob(S, k, v);
      t.value = String(S.home.jobs[k]);
      const outEl = document.getElementById(`out-j-${k}`);
      if (outEl) outEl.textContent = String(S.home.jobs[k]);
      a.updateLive();
      return true;
    }
    if (id === 'sl-relief') {
      a.draft.relief = v;
      a.updateLive();
      return true;
    }
    if (id === 'sl-amt') {
      a.draft.amt = v;
      a.updateLive();
      return true;
    }
    if (id === 'sl-rec') {
      a.draft.rec = v;
      a.updateLive();
      return true;
    }
    if (id === 'sl-hire') {
      a.draft.hire = v;
      a.updateLive();
      return true;
    }
    if (id === 'sl-draft') {
      E.setDraft(S, v);
      a.updateLive();
      return true;
    }
    if (id === 'sl-send') {
      E.setSendQuota(S, v);
      a.updateLive();
      return true;
    }
    if (id === 'sl-send-r') {
      E.setSendRebel(S, v);
      a.updateLive();
      return true;
    }
    return false;
  };

  const prevChange = app.hooks.onChange;
  app.hooks.onChange = (a, e) => {
    if (prevChange?.(a, e)) return true;
    if (/^(j-|sl-(draft|send|send-r))/.test(e.target.id)) {
      a.render(true);
      return true;
    }
    return false;
  };

  const prevClick = app.hooks.onClick;
  app.hooks.onClick = (a, e, btn) => {
    if (prevClick?.(a, e, btn)) return true;
    if (!btn) return false;
    const S = a.S;

    if (btn.dataset.goFix) {
      const [tabId, secId] = btn.dataset.goFix.split(',');
      a.playSfx('page');
      a.openTab(tabId, secId);
      return true;
    }
    if (btn.dataset.tax !== undefined) {
      E.setTax(S, Number(btn.dataset.tax));
      a.playSfx('click');
      a.render(true);
      return true;
    }
    if (btn.dataset.deal) {
      const [k, s] = btn.dataset.deal.split(',');
      a.draft.deal = [k, Number(s)];
      a.draft.amt = 0;
      a.playSfx('click');
      a.render(true);
      return true;
    }
    if (btn.dataset.build) {
      a.runAction(E.build(S, btn.dataset.build), 'สั่งสร้างแล้ว อย่าลืมจัดคนก่อสร้าง', 'build');
      return true;
    }
    if (btn.dataset.cancelBuild) {
      a.runAction(E.cancel(S, btn.dataset.cancelBuild), 'ยกเลิกแล้ว คืนไม้และคำสั่ง', 'click');
      return true;
    }
    if (btn.id === 'btn-do-relief') {
      const n = a.draft.relief;
      a.runAction(E.relief(S, n), `แจกข้าว ${N(n)} สือแล้ว`, 'rice');
      return true;
    }
    if (btn.id === 'btn-do-trade') {
      const [k, s] = a.draft.deal;
      a.runAction(E.trade(S, k, a.draft.amt, Boolean(s)), 'ซื้อขายที่ตลาดเรียบร้อย', s ? 'coin' : 'pay');
      return true;
    }
    if (btn.id === 'btn-do-rec') {
      const ok = a.runAction(E.recruit(S, a.draft.rec), 'เรียกอาสาเพิ่มแล้ว', 'march');
      if (ok) {
        const officer = E.checkFirstOfficer(S);
        if (officer) {
          a.toast(`${officer.name} อาสาคุมทหารประจำ`);
          a.render(true);
        }
      }
      return true;
    }
    if (btn.id === 'btn-do-hire') {
      const ok = a.runAction(E.hire(S, a.draft.hire), 'จ้างทหารแตกทัพแล้ว', 'march');
      if (ok) {
        const officer = E.checkFirstOfficer(S);
        if (officer) {
          a.toast(`${officer.name} อาสาคุมทหารประจำ`);
          a.render(true);
        }
      }
      return true;
    }
    if (btn.id === 'btn-do-train') {
      a.runAction(E.train(S), 'ฝึกทหารแล้ว', 'clash');
      return true;
    }
    if (btn.id === 'btn-do-scout') {
      a.runAction(E.scout(S), `สืบพบโจรบนเขา ${N(S.local.camp)} คน`, 'gallop');
      return true;
    }
    if (btn.id === 'btn-do-ask') {
      a.runAction(E.ask(S), 'ถวายฎีกาแล้ว รอผลปลายหน้าหนาว', 'stamp');
      return true;
    }
    if (btn.id === 'btn-do-camp') {
      if (S.home.orders < 1) {
        a.toast('คำสั่งฤดูนี้หมดแล้ว');
        return true;
      }
      if (a.hooks.launchOffensiveBattle) {
        E.payOrder(S);
        a.hooks.launchOffensiveBattle(a, E.createYear1BattleSpec(S, 'camp'));
      } else {
        a.toast('ระบบศึกสามแนวจะพร้อมใช้งานในข้อ 10');
      }
      return true;
    }
    if (btn.id === 'btn-end-cancel') {
      a.playSfx('click');
      a.mobilePanelOpen = false;
      a.tab = 'eco';
      a.render();
      return true;
    }
    if (btn.id === 'btn-end-go') {
      if (a.hooks.triggerEndSeason) {
        a.hooks.triggerEndSeason(a);
      } else {
        // ช่วงข้อ 8 (ก่อนต่อหน้าวิกฤต/ศึกในข้อ 9-10): ปิดฤดูและเลื่อนฤดูพื้นฐาน
        E.beginEndSeason(S, { warEngine: globalThis.War?.Engine, eventsData: a.bundle.events });
        if (S.turnPhase === 'report') {
          E.advanceToNextSeason(S, { eventsData: a.bundle.events });
        }
        a.mobilePanelOpen = false;
        a.tab = 'eco';
        a.render();
      }
      return true;
    }

    return false;
  };
}
