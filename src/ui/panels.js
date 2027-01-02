// แผงงาน 5 แท็บ (เศรษฐกิจ พัฒนา ทัพ การเมือง พงศาวดาร) + เรื่องค้างรายเรื่อง + ทางลัดแก้ปัญหา

import * as E from '../engine/index.js';
import { formatEntry, formatLogLine, getSeasonNews } from '../content/loader.js';
import { icon, npcPortrait, playerPortrait, rankTitle } from './assets.js';
import { PIN_MAP } from './city-view.js';

const N = x => Math.round(x).toLocaleString('en');
const UNITS = { rice: 'สือ', wood: 'ท่อน', iron: 'ชั่ง' };

export function renderCalendarHtml(S, opts = {}) {
  const c = E.calendar(S, opts);
  const runMonth = E.runOut(c);
  const thinHit = c.out.find(x => x.thin > 0.02);
  const storeRunMonth = thinHit ? ((thinHit.m - 1) % 12) + 1 : 0;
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
    <p class="${runMonth ? 'warn' : 'ok'}" style="margin-bottom:4px">${runMonth ? `ข้าวชาวบ้านจะหมดเดือน ${runMonth} (แจกจากยุ้งหลวงช่วยได้)` : 'ข้าวชาวบ้านพอกินครบ 12 เดือน'}</p>
    ${
      storeRunMonth
        ? `<p class="warn">ข้าวยุ้งหลวงจะหมดเดือน ${storeRunMonth} (ทหารที่ขาดข้าวจะวางหอกกลับทำนา) — จัดคนหาบขนแล้วซื้อข้าวที่ตลาดเข้ายุ้งหลวงได้</p>`
        : ''
    }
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

function renderSubtabsHtml(group, activeId, items) {
  return `
    <div class="subtabs" role="tablist" aria-label="หมวดย่อย">
      ${items
        .map(
          ([id, label, alert]) =>
            `<button type="button" role="tab" data-subtab="${group},${id}" aria-selected="${activeId === id}">${label}${alert ? '<i class="subtab-dot" aria-hidden="true"></i>' : ''}</button>`,
        )
        .join('')}
    </div>
  `;
}

function renderEcoTab(app) {
  const S = app.S;
  const sub = app.subtab?.eco || 'jobs';
  const maxStore = Math.max(0, Math.floor(S.home.store));
  const [dealKey, isSell] = app.draft.deal;
  const maxTrade = E.tradeMax(S, dealKey, Boolean(isSell));
  app.draft.relief = Math.min(app.draft.relief ?? 0, maxStore);
  app.draft.amt = Math.min(app.draft.amt ?? 0, maxTrade);
  const disOrder = S.home.orders < 1 ? ' disabled' : '';

  const cal = E.calendar(S);
  const riceWarn = Boolean(E.runOut(cal) || cal.out.some(x => x.thin > 0.02));
  const subtabsHtml = renderSubtabsHtml('eco', sub, [
    ['jobs', 'แรงงาน', false],
    ['rice', 'คลังข้าว', riceWarn],
    ['market', 'ตลาด', false],
  ]);

  let bodyHtml = '';
  if (sub === 'jobs') {
    bodyHtml = `
      <h3 id="sec-jobs">แรงงานชาวบ้าน ${N(S.home.hands)} คน <span data-live="idle"></span></h3>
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
      <p class="hint-line">งานทำนาเก็บเกี่ยวทั้ง 3 ฤดูเพาะปลูก · ป่าไม้ตัดฟืนไว้รับหน้าหนาว (คนละ ${E.C.firewood} ท่อน) · ช่างหาเงินและตีอาวุธเมื่อมีเตาตีเหล็ก</p>
    `;
  } else if (sub === 'rice') {
    const seasonalTaxFlee = S.year >= 1352 && S.q < 3 ? Math.round((S.home.civ * E.FORT.taxFlee[S.home.tax]) / 3) : 0;
    const reliefDisabled = maxStore < 1 || (app.draft.relief || 0) < 1 || S.home.orders < 1 ? ' disabled' : '';
    bodyHtml = `
      <div id="sec-cal" data-live="cal"></div>

      <h3 id="sec-tax">ภาษีนา (หักเข้ายุ้งหลวงทุกฤดูเพาะปลูก)</h3>
      <div class="seg seg-5">
        ${E.C.taxNames
          .map(
            (name, idx) =>
              `<button type="button" data-tax="${idx}" id="btn-tax-${idx}" aria-pressed="${S.home.tax === idx}"${S.q === 3 ? ' disabled' : ''}>${name}</button>`,
          )
          .join('')}
      </div>
      ${seasonalTaxFlee > 0 ? `<p class="warn">ภาษีขั้นนี้จะมีชาวบ้านหนีราว ${N(seasonalTaxFlee)} คนหลังเก็บเกี่ยวฤดูนี้</p>` : ''}

      <h3 id="sec-relief">แจกข้าวจากยุ้งหลวงให้ชาวบ้าน</h3>
      ${sliderHtml('sl-relief', maxStore, app.draft.relief, 'จำนวนที่จะแจก', 'relief')}
      <button type="button" class="g-btn full-btn" id="btn-do-relief"${reliefDisabled}>${oneOrderLabel('แจกข้าวชาวบ้าน')}</button>
    `;
  } else {
    const itemNames = { rice: 'ข้าว', wood: 'ไม้', iron: 'เหล็ก' };
    const unitPrice = E.price(S, dealKey, Boolean(isSell));
    const priceNote =
      !isSell && dealKey === 'rice' && S.world.modifiers.ricePriceMult > 1 && E.seasonIndex(S) <= S.world.modifiers.ricePriceUntil
        ? ' (ศึกโพกผ้าแดงทำให้ราคาซื้อข้าวแพงขึ้น 30%)'
        : !isSell && S.world.modifiers.saltShortage
          ? ' (ทางเกลือขาดทำให้ของตลาดแพงขึ้น 10%)'
          : '';
    const tradeDisabled = maxTrade < 1 || (app.draft.amt || 0) < 1 || S.home.orders < 1 ? ' disabled' : '';
    bodyHtml = `
      <h3 id="sec-trade">ตลาดอำเภอ</h3>
      <p>ราคา${isSell ? 'ขาย' : 'ซื้อ'}${itemNames[dealKey]}ฤดูนี้ ${unitPrice.toFixed(3).replace(/0$/, '')} ตำลึง/${UNITS[dealKey]}${priceNote} · <b>ข้าวที่ซื้อจะเข้ายุ้งหลวงทันที</b></p>
      ${sliderHtml(
        'j-haul',
        S.home.hands,
        S.home.jobs.haul,
        `คนหาบขน <output id="out-j-haul">${S.home.jobs.haul}</output>`,
        'job-haul',
      )}
      <div class="seg market-grid">
        ${[
          ['rice', 0, 'ซื้อข้าว'],
          ['rice', 1, 'ขายข้าว'],
          ['wood', 0, 'ซื้อไม้'],
          ['wood', 1, 'ขายไม้'],
          ['iron', 0, 'ซื้อเหล็ก'],
          ['iron', 1, 'ขายเหล็ก'],
        ]
          .map(
            ([k, s, label]) =>
              `<button type="button" data-deal="${k},${s}" aria-pressed="${dealKey === k && isSell === s}">${label}</button>`,
          )
          .join('')}
      </div>
      ${sliderHtml('sl-amt', maxTrade, app.draft.amt, 'จำนวนซื้อขาย', 'trade')}
      ${maxTrade < 1 ? '<p class="warn">เลื่อนแถบ "คนหาบขน" ด้านบนขึ้นก่อน หรือตรวจเงิน/ของในคลัง</p>' : ''}
      <button type="button" class="g-btn full-btn" id="btn-do-trade"${tradeDisabled}>${oneOrderLabel('ส่งคนไปตลาด')}</button>
    `;
  }

  return `
    <h2>เศรษฐกิจ</h2>
    ${subtabsHtml}
    ${bodyHtml}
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
  const placeType = S.tier >= 3 ? 'อำเภอ' : S.tier >= 2 ? 'ป้อม' : 'หมู่บ้าน';

  return `
    <h2>พัฒนา${placeType}</h2>
    <p class="hint-line">จ่ายไม้และเหล็กเมื่อสั่งสร้าง แล้วยกคนก่อสร้างมาลงแรง (ยกเลิกในฤดูเดียวกันได้คืนครบ)</p>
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
                  : `<button type="button" class="g-btn" data-build="${k}"${err ? ' disabled' : ''}>${err || oneOrderLabel('สั่งสร้าง')}</button>`
            }
          </div>
        `;
      })
      .join('')}
  `;
}

const SPECIALTY_TH = Object.freeze({
  combat: 'นำทัพรบ',
  admin: 'คุมงานเมือง',
  diplomacy: 'การทูต',
  supply: 'ส่งกำลังเสบียง',
});

const OFFICER_STATUS_TH = Object.freeze({
  active: 'ประจำการ',
  left: 'ลาออกแล้ว',
  arrested: 'ถูกจับกุม',
  betrayed: 'แปรพักตร์',
});

function officerExpr(o) {
  const k = o.lastSayKey;
  if (k === 'got' || k === 'saved') return 'happy';
  if (k === 'hungry' || k === 'stripped' || k === 'false-arrest' || k === 'fight-arrest' || k === 'betray') return 'angry';
  if (k === 'ignored' || k === 'moved' || k === 'friend-dead' || k === 'leave' || o.rewardDue?.length) return 'sad';
  return 'neutral';
}

function renderVillagesSection(app) {
  const S = app.S;
  if (S.year < 1352) return '';
  const joined = S.local.villages.filter(v => v.in);
  const openList = joined.filter(v => E.villageEffectiveGuard(S, v) < 1);
  const baseMen = E.homeMen(S);
  const aidRiceCost = E.aidCost(S);

  const cardsHtml = S.local.villages
    .map(v => {
      const isSelected = app.selectedVillage === v.id;
      const offBonus = E.villageOfficerBonus(S, v.id);
      const effGuard = E.villageEffectiveGuard(S, v);
      const isUnguarded = v.in && effGuard < 1;
      const isRestless = v.in && v.bySword > 0 && effGuard < E.FORT.forceGuard;
      const cardCls = ['vill-card', isSelected ? 'selected' : '', isUnguarded || isRestless ? 'unguarded' : '']
        .filter(Boolean)
        .join(' ');
      const remSword = v.bySword > 0 ? Math.max(1, E.FORT.bySwordMax - v.bySword + 1) : 0;

      const badges = [];
      if (v.in) {
        badges.push('<span class="badge us">เข้าร่วมแล้ว</span>');
        if (effGuard < 1) {
          badges.push('<span class="badge warn">โล่ง! ไม่มีทหารเฝ้า</span>');
        } else if (offBonus > 0) {
          badges.push(`<span class="badge us">เฝ้า ${N(v.guard)} + นายทัพ ${N(offBonus)}</span>`);
        } else {
          badges.push(`<span class="badge">เฝ้าอยู่ ${N(v.guard)} คน</span>`);
        }
        if (v.bySword > 0) {
          badges.push(
            `<span class="badge warn">ยึดด้วยกำลัง · เหลือ ${remSword} ฤดู${effGuard < E.FORT.forceGuard ? ` (ต้องเฝ้า ≥ ${E.FORT.forceGuard})` : ''}</span>`,
          );
        }
      } else {
        badges.push(
          v.trust >= E.FORT.join
            ? '<span class="badge us">ไว้ใจครบ · เข้าร่วมสิ้นฤดูนี้</span>'
            : '<span class="badge">ยังไม่เข้าร่วม</span>',
        );
        if (v.proud) badges.push('<span class="badge gold">ป้อมตระกูล · ไว้ใจขึ้นครึ่งเดียว</span>');
        if (v.guard > 0) badges.push(`<span class="badge us">คุ้มครองอยู่ ${N(v.guard)} คน</span>`);
      }

      const metaLine = [
        `คน ${N(v.pop)}`,
        `นา ${N(v.land)} หมู่`,
        `ข้าว ${N(v.rice)} สือ`,
        v.silver ? `เงิน +${N(v.silver)} ตำลึง/ฤดู` : '',
        !v.in ? `กำลังป้องกัน ${N(v.own)} คน` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      let bodyHtml = '';
      if (!v.in) {
        const trustClamped = Math.max(0, v.trust);
        const pct = Math.min(100, Math.round((trustClamped / E.FORT.join) * 100));
        const protErr = E.canProtectVillage(S, v.id);
        const aidErr = E.canAidVillage(S, v.id);
        const forceErr = E.canForceVillage(S, v.id);

        bodyHtml = `
          <div class="vill-trust">
            <span>ความไว้ใจ <b>${Number(trustClamped.toFixed(2))} / ${E.FORT.join}</b></span>
            <div class="g-bar gold" style="--v:${pct}%"><i></i></div>
          </div>
          <div class="vill-actions">
            ${
              v.guard > 0
                ? `<button type="button" class="g-btn paper" data-vill-recall="${v.id}">เรียกทหาร ${N(v.guard)} คนกลับ<small>ฟรี</small></button>`
                : `<button type="button" class="g-btn" data-vill-protect="${v.id}"${protErr ? ' disabled' : ''}>${protErr || `ส่งทหารเฝ้า ${E.FORT.guard} คน`}${protErr ? '' : '<small>ใช้ 1 คำสั่ง</small>'}</button>`
            }
            <button type="button" class="g-btn gold" data-vill-aid="${v.id}"${aidErr ? ' disabled' : ''}>${aidErr || `แจกข้าว ${aidRiceCost} สือ`}${aidErr ? '' : '<small>ใช้ 1 คำสั่ง</small>'}</button>
            <button type="button" class="g-btn danger" data-vill-force="${v.id}"${forceErr ? ' disabled' : ''}>${forceErr || 'ยกทัพยึด'}${forceErr ? '' : '<small>ใช้ 1 คำสั่ง</small>'}</button>
          </div>
        `;
      } else {
        const maxGuard = v.guard + baseMen;
        const quickMid = v.bySword > 0 ? E.FORT.forceGuard : 25;
        bodyHtml = `
          ${sliderHtml(
            `sl-vg-${v.id}`,
            maxGuard,
            v.guard,
            `กำลังเฝ้าหมู่บ้าน (ฟรี)`,
            `vg-${v.id}`,
          )}
          <div class="seg seg-3" style="margin-top:4px">
            <button type="button" data-vill-guard="${v.id},0" aria-pressed="${v.guard === 0}">ถอน (0)</button>
            <button type="button" data-vill-guard="${v.id},${E.FORT.guard}" aria-pressed="${v.guard === E.FORT.guard}"${maxGuard < E.FORT.guard ? ' disabled' : ''}>เฝ้า ${E.FORT.guard}</button>
            <button type="button" data-vill-guard="${v.id},${quickMid}" aria-pressed="${v.guard === quickMid}"${maxGuard < quickMid ? ' disabled' : ''}>${v.bySword > 0 ? `คุมแน่น ${quickMid}` : `เฝ้า ${quickMid}`}</button>
          </div>
          ${isUnguarded ? '<p class="warn" style="margin:4px 0 0">หมู่บ้านนี้ไม่มีทหารเฝ้า โจรและกองหาเสบียงจะเล็งที่นี่ก่อน</p>' : ''}
          ${isRestless ? `<p class="warn" style="margin:4px 0 0">บ้านที่ยึดด้วยกำลังมีโอกาสลุกฮือถ้ากำลังเฝ้าต่ำกว่า ${E.FORT.forceGuard} คน</p>` : ''}
        `;
      }

      return `
        <div class="${cardCls}" id="vill-${v.id}" data-village-card="${v.id}">
          <div class="vill-head">
            <b>${E.villageName(v.id)}</b>
            <div class="badge-row">${badges.join('')}</div>
          </div>
          <p class="vill-meta">${metaLine}</p>
          ${bodyHtml}
        </div>
      `;
    })
    .join('');

  return `
    <h3 id="sec-villages">ห้าหมู่บ้านรอบข้าง <span>เข้าร่วมแล้ว ${joined.length}/5 แห่ง</span></h3>
    ${
      openList.length > 0
        ? `<p class="left-box warn" id="warn-unguarded">หมู่บ้านโล่งไม่มีทหารเฝ้า: ${openList.map(v => E.villageName(v.id)).join(', ')} — แบ่งทหารไปเฝ้าได้ฟรีด้านล่าง</p>`
        : ''
    }
    <div class="seg seg-3" aria-label="เลือกหมู่บ้านด่วน">
      ${S.local.villages
        .map(v => {
          const mark = v.in ? (E.villageEffectiveGuard(S, v) < 1 ? ' !' : ' ✓') : '';
          return `<button type="button" data-vill-select="${v.id}" aria-pressed="${app.selectedVillage === v.id}">${E.villageName(v.id)}${mark}</button>`;
        })
        .join('')}
    </div>
    ${cardsHtml}
  `;
}

function renderOfficersSection(app) {
  const S = app.S;
  if (!S.officers?.list?.length) return '';
  const disOrder = S.home.orders < 1 ? ' disabled' : '';
  const joinedVillages = S.local.villages.filter(v => v.in);

  const cards = S.officers.list
    .map(o => {
      const portrait = npcPortrait(o.role, o.seed, officerExpr(o));
      const locName = o.location === 'home' ? 'ฐานหลัก' : E.villageName(o.location);
      const specName = SPECIALTY_TH[o.specialty] || o.specialty;
      const statusText = OFFICER_STATUS_TH[o.status] || o.status;
      const isActive = o.status === 'active';

      const sayEntry = o.lastSayKey
        ? formatEntry(
            app.bundle,
            'say',
            o.lastSayKey,
            { name: o.name },
            { year: S.year, want: o.want, seed: S.seed + o.ledger.length },
          )
        : null;
      const quote =
        sayEntry?.text ||
        (o.rewardDue?.length
          ? 'ศึกที่ผ่านมาทหารสู้เต็มที่แล้ว ข้ารอฟังคำชี้ขาดจากท่านอยู่'
          : 'ข้าพร้อมรับคำสั่งเสมอ ขอเพียงเสบียงและคำมั่นอย่าขาด');

      const recent = E.recentLedgerSentences(o, 3);
      const ledgerHtml = recent.length
        ? recent.map(it => `<li>ฤดู${E.SEASONS[it.q]} ${it.y}: ${it.text}</li>`).join('')
        : '<li>ยังไม่มีเรื่องค้างคาในใจ</li>';

      const moveTargets = [
        { id: 'home', th: 'ฐานหลัก', isVillage: false },
        ...joinedVillages.map(v => ({ id: v.id, th: E.villageName(v.id), isVillage: true })),
      ].filter(d => d.id !== o.location);

      const showArrest = S.year >= 1354 || Boolean(o.omen?.active);
      let controlsHtml = '';
      if (isActive) {
        controlsHtml = `
          ${
            !o.wantKnown
              ? `<button type="button" class="g-btn paper full-btn" data-off-investigate="${o.id}"${disOrder} style="margin-bottom:8px">${oneOrderLabel('สืบดูว่าต้องการอะไร')}</button>`
              : ''
          }
          <div class="off-subhead">ให้รางวัล (ใช้ 1 คำสั่ง)</div>
          <div class="seg seg-3">
            ${E.WANT.map(kind => {
              const cost = E.rewardCost(o, kind);
              const noSilver = cost > 0 && S.home.silver < cost;
              const label = kind === 'เงิน' ? `เงิน (${N(cost)} ตำลึง)` : kind === 'ยศ' ? `ยศ (ขั้น ${o.rank + 1})` : kind;
              return `<button type="button" data-off-reward="${o.id},${kind}"${noSilver || S.home.orders < 1 ? ' disabled' : ''}>${label}</button>`;
            }).join('')}
          </div>
          ${
            moveTargets.length > 0
              ? `<div class="off-subhead">ย้ายที่ประจำการ (ใช้ 1 คำสั่ง · ประจำหมู่บ้านช่วยเฝ้า +10)</div>
                 <div class="seg seg-2">
                   ${moveTargets
                     .map(
                       d =>
                         `<button type="button" data-off-move="${o.id},${d.id}"${disOrder}>ย้ายไป${d.th}${d.isVillage ? ' (+10)' : ''}</button>`,
                     )
                     .join('')}
                 </div>`
              : ''
          }
          ${
            showArrest
              ? `<div class="two-col-btns" style="margin-top:6px">
                   <button type="button" class="g-btn paper" data-off-strip="${o.id}"${o.men < 10 ? ' disabled' : disOrder}>${oneOrderLabel('ลดทหารในมือ')}</button>
                   <button type="button" class="g-btn danger" data-off-arrest="${o.id}"${disOrder}>${oneOrderLabel('จับกุม')}</button>
                 </div>`
              : `<button type="button" class="g-btn paper full-btn" data-off-strip="${o.id}" style="margin-top:6px"${o.men < 10 ? ' disabled' : disOrder}>${oneOrderLabel('ลดทหารในมือ')}</button>`
          }
        `;
      }

      return `
        <div class="officer-card" id="officer-${o.id}" data-officer-id="${o.id}">
          <div class="speaker-box">
            ${portrait.svg}
            <div style="flex:1;min-width:0">
              <div class="vill-head" style="margin-bottom:2px">
                <b>${o.name}</b>
                <span class="badge ${isActive ? 'us' : 'warn'}">${statusText}</span>
              </div>
              <small>${portrait.job} · ถนัด${specName} · ขั้น ${o.rank}</small>
              <small>ประจำที่: ${locName} · ทหารในมือ ${N(o.men)} คน</small>
              ${
                S.tier >= 2 && isActive && o.location === 'home'
                  ? '<span class="badge gold" style="margin-top:4px">นำทัพได้โบนัสแม่ทัพ</span>'
                  : isActive && o.location !== 'home'
                    ? '<span class="badge us" style="margin-top:4px">เสริมกำลังเฝ้าหมู่บ้าน +10</span>'
                    : ''
              }
            </div>
          </div>
          <p class="off-quote">“${quote}”</p>
          <ul class="kv">
            <li>ความต้องการ <b>${o.wantKnown ? o.want : 'ยังไม่รู้ (อยู่ครบ 1 ปีหรือสืบ)'}</b></li>
          </ul>
          ${
            isActive && o.rewardDue?.length > 0
              ? `<p class="warn">เพิ่งนำทัพชนะศึก รอรับรางวัล (เหลือ ${Math.min(...o.rewardDue)} ฤดู)</p>`
              : ''
          }
          <div class="off-subhead">เรื่องในใจล่าสุด</div>
          <ul class="off-ledger">${ledgerHtml}</ul>
          ${controlsHtml}
        </div>
      `;
    })
    .join('');

  return `
    <h3 id="sec-officers">นายทัพประจำกอง</h3>
    ${cards}
  `;
}

function renderArmyTab(app) {
  const S = app.S;
  const diploUnlocked = S.year >= 1352;
  let sub = app.subtab?.army || 'forces';
  if (!diploUnlocked && sub === 'diplo') {
    sub = 'forces';
    if (app.subtab) app.subtab.army = 'forces';
  }

  const recBranch = E.UNIT_BRANCH_IDS.includes(app.draft.recBranch) ? app.draft.recBranch : 'spear';
  const hireBranch = E.UNIT_BRANCH_IDS.includes(app.draft.hireBranch) ? app.draft.hireBranch : 'sword';
  app.draft.recBranch = recBranch;
  app.draft.hireBranch = hireBranch;

  const maxRec = E.recruitMax(S, recBranch);
  const maxHire = E.hireMax(S, hireBranch);
  app.draft.rec = Math.min(app.draft.rec ?? 0, maxRec);
  app.draft.hire = Math.min(Math.max(E.FORT.hireMin, app.draft.hire ?? E.FORT.hireMin), Math.max(E.FORT.hireMin, maxHire));
  const disOrder = S.home.orders < 1 ? ' disabled' : '';

  const known = Boolean(S.local.campSeen || S.home.built.tower || E.hasScoutIntel(S));
  const y1Foes = E.foeCount(S);
  const vetLabel = ['ยังไม่เคยฝึก', 'พอยืนแถวได้', 'ฝึกเต็มที่'][Math.round(S.home.vet)] || 'ฝึกเต็มที่';
  const units = E.syncUnitsToMen(S);
  const scoutIntelActive = E.hasScoutIntel(S);

  const unguardedWarn = diploUnlocked && S.local.villages.some(v => v.in && E.villageEffectiveGuard(S, v) < 1);
  const officerWarn = S.officers?.list?.some(o => o.status === 'active' && o.rewardDue?.length > 0);
  const subtabItems = diploUnlocked
    ? [
        ['forces', 'กำลังพล', Boolean(officerWarn)],
        ['diplo', 'การทูต', Boolean(unguardedWarn)],
        ['map', 'แผนที่', false],
      ]
    : [
        ['forces', 'กำลังพล', false],
        ['map', 'แผนที่', false],
      ];
  const subtabsHtml = renderSubtabsHtml('army', sub, subtabItems);

  const renderBranchSelector = (attrName, selected) => `
    <div class="branch-pick-row" role="group" aria-label="เลือกสายทหาร">
      ${E.UNIT_BRANCH_IDS.map(b => {
        const meta = E.UNIT_BRANCHES[b];
        return `<button type="button" class="branch-pick-btn" data-${attrName}="${b}" aria-pressed="${selected === b}">
          <b>${meta.th}</b>
          <small>${E.branchTierName(S, b)}</small>
        </button>`;
      }).join('')}
    </div>
  `;

  let bodyHtml = '';
  if (sub === 'forces') {
    const extraArmyHtml = app.hooks.renderArmyExtra ? app.hooks.renderArmyExtra(app) : '';
    const recDisabled = maxRec < 1 || (app.draft.rec || 0) < 1 || S.home.orders < 1 ? ' disabled' : '';
    const recExtraSilver = E.branchExtraSilver(S, recBranch);
    const recIronCost = E.branchIronCost(S, recBranch);
    const hireUnitSilver = E.FORT.hire + E.branchExtraSilver(S, hireBranch);
    const recCostNotes = [];
    if (recExtraSilver > 0) recCostNotes.push(`ค่าม้า/อาน +${recExtraSilver} ตำลึง/คน`);
    if (recIronCost > 0) recCostNotes.push(`ใช้เหล็กคลัง ${recIronCost} ชั่ง/คน`);
    if (recBranch === 'cav') recCostNotes.push(`โควตากองม้าเพิ่มได้อีก ${N(E.cavAddMax(S))} คน (ไม่เกิน 25%)`);

    const unitCardsHtml = E.UNIT_BRANCH_IDS.map(b => {
      const meta = E.UNIT_BRANCHES[b];
      const count = units[b] || 0;
      const tierName = E.branchTierName(S, b);
      const cavNote = b === 'cav' && scoutIntelActive ? '<span class="badge gold">เปิดข่าวกรองศึก</span>' : '';
      return `
        <div class="unit-card" data-unit-card="${b}">
          <div class="unit-card-top">
            <b>${meta.th}</b>
            <span class="unit-count">${N(count)} คน</span>
          </div>
          <div class="unit-tier">${tierName}</div>
          <div class="unit-counter">${meta.counter}</div>
          ${cavNote}
        </div>
      `;
    }).join('');

    bodyHtml = `
      <ul class="kv">
        <li>ทหารทั้งหมด <b>${N(S.home.men)} คน</b></li>
        <li>เฝ้าฐาน / เฝ้าหมู่บ้าน <b data-live="army-split">${N(E.homeMen(S))} / ${N(E.totalVillageGuards(S))} คน</b></li>
        <li>อาวุธครบมือ <b>${N(S.home.arms)} ชุด</b></li>
        <li>การฝึก <b>${vetLabel}</b></li>
        ${
          S.year === 1351
            ? `<li>โจรที่รู้ <b>${S.local.raided || y1Foes < 12 ? 'ไม่มี' : known ? `${N(y1Foes)} คน` : 'ไม่รู้จำนวนแน่'}</b></li>`
            : `<li>ค่าจ้างทหารฤดูนี้ <b>${N(E.armyWage(S))} ตำลึง</b></li>`
        }
      </ul>

      <h3 id="sec-units">ทำเนียบกำลังพล 4 สาย</h3>
      <div class="unit-branch-grid" id="unit-branch-grid">${unitCardsHtml}</div>
      <p class="hint-line">แพ้ทาง: หอกชนะม้า · ดาบชนะหอก · ม้าชนะยิง (กองม้าจำกัดไม่เกิน 25% · อาวุธครบ ≥ 60% ปลดขั้น 2–3)</p>

      <h3 id="sec-rec">เรียกอาสาเพิ่ม</h3>
      ${renderBranchSelector('rec-branch', recBranch)}
      ${sliderHtml('sl-rec', maxRec, app.draft.rec, `จำนวนอาสา (${E.UNIT_BRANCHES[recBranch].th})`, 'rec')}
      <p class="hint-line">${
        recCostNotes.length
          ? `${recCostNotes.join(' · ')} · กินข้าวเดือนละ ${E.C.soldierEat} สือ/คน`
          : `ทหารกินข้าวจากยุ้งหลวงเดือนละ ${E.C.soldierEat} สือ/คน`
      }</p>
      <button type="button" class="g-btn full-btn" id="btn-do-rec"${recDisabled}>${oneOrderLabel(`เรียก${E.UNIT_BRANCHES[recBranch].th}`)}</button>

      ${
        S.year >= 1352
          ? `<h3 id="sec-hire">จ้างทหารแตกทัพ (คนละ ${hireUnitSilver} ตำลึง พร้อมอาวุธ)</h3>
             ${renderBranchSelector('hire-branch', hireBranch)}
             ${sliderHtml('sl-hire', maxHire, Math.min(app.draft.hire, maxHire), `จำนวนจ้าง (${E.UNIT_BRANCHES[hireBranch].th})`, 'hire')}
             ${hireBranch === 'cav' ? `<p class="hint-line">กองม้าเพิ่มได้อีก ${N(E.cavAddMax(S))} คน (รวมค่าม้า/อาน +${E.branchExtraSilver(S, 'cav')} ตำลึง/คน)</p>` : ''}
             <button type="button" class="g-btn full-btn" id="btn-do-hire"${maxHire < E.FORT.hireMin ? ' disabled' : disOrder}>${oneOrderLabel(`จ้าง${E.UNIT_BRANCHES[hireBranch].th}`)}</button>`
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

      ${renderOfficersSection(app)}
      ${extraArmyHtml}
    `;
  } else if (sub === 'diplo') {
    bodyHtml = `
      <ul class="kv">
        <li>กำลังพลรวม <b>${N(S.home.men)} คน</b></li>
        <li>เฝ้าฐาน / เฝ้าหมู่บ้าน <b data-live="army-split">${N(E.homeMen(S))} / ${N(E.totalVillageGuards(S))} คน</b></li>
      </ul>
      ${renderVillagesSection(app)}
    `;
  } else {
    const mapTier = diploUnlocked ? 2 : 1;
    const mapOwn = diploUnlocked ? E.villageMapOwners(S) : {};
    const mapSvg = globalThis.War.Map.svg(mapTier, E.SEASON_KEYS[S.q], { own: mapOwn })
      .replace(/width="390" height="560"/, '')
      .replace(/viewBox="[^"]*"/, mapTier === 2 ? 'viewBox="0 90 390 430"' : 'viewBox="0 30 390 340"');
    bodyHtml = `
      <div class="map-box" id="sec-map" data-map-tier="${mapTier}" data-selected="${app.selectedVillage || ''}">${mapSvg}</div>
      ${
        diploUnlocked
          ? `<p class="map-hint">แตะจุดหมู่บ้านบนแผนที่หรือเลือกด้านล่างเพื่อเปิดจัดการในแท็บ <b>การทูต</b> (สีเขียวขอบทอง = เข้าร่วมแล้ว)</p>
             <div class="seg seg-3" aria-label="เปิดดูหมู่บ้านในหน้าการทูต">
               ${S.local.villages
                 .map(v => {
                   const mark = v.in ? (E.villageEffectiveGuard(S, v) < 1 ? ' !' : ' ✓') : '';
                   return `<button type="button" data-vill-select="${v.id}" aria-pressed="${app.selectedVillage === v.id}">${E.villageName(v.id)}${mark}</button>`;
                 })
                 .join('')}
             </div>`
          : '<p class="map-hint">แผนที่รอบหมู่บ้านและเส้นทางขึ้นเขารังโจร</p>'
      }
    `;
  }

  return `
    <h2>ทัพ</h2>
    ${subtabsHtml}
    ${bodyHtml}
  `;
}

function dutyStatusText(S, kind) {
  const ds = S.local.dutyState || {};
  const qList = S.local.choiceQueue || [];
  if (kind === 'draft') {
    if (qList.some(x => x.id === 'yuan-corvee' || x.id === 'yuan-corvee-1351')) return 'รอผู้เล่นตัดสินใจ (หมายเกณฑ์ใบไม้ผลิ)';
    if (!ds.draftDone) return S.q === 0 ? 'รอขุนนางหยวนส่งหมายเกณฑ์' : 'ยังไม่มีหมายเกณฑ์';
    if (ds.draftOutcome === 'full') return `ส่งครบ ${N(S.local.sentDraft)} คน`;
    if (ds.draftOutcome === 'bribe_half') return 'จ่ายสินบนลดยอด (ลงบัญชีผ่านครบ)';
    if (ds.draftOutcome === 'pad_weak') return `ส่งคนผ่อนปรน ${N(S.local.sentDraft)} คน`;
    if (ds.draftOutcome === 'refuse') return 'ปฏิเสธไม่ส่งคน';
    return 'ไม่ต้องส่งในปีนี้';
  }
  if (kind === 'quota') {
    if (qList.some(x => x.id === 'yuan-tax-envoy' || x.id === 'yuan-tax-1351' || x.id === 'autumn-levy-1352' || x.id === 'pre-climax-offer')) {
      return 'รอผู้เล่นตัดสินใจ (ส่วยใบไม้ร่วง)';
    }
    if (!ds.quotaDone) return S.q < 2 ? 'รอขบวนเก็บส่วยในฤดูใบไม้ร่วง' : 'ยังไม่ถึงกำหนด';
    if (ds.quotaOutcome === 'full') return `ส่งข้าวครบ ${N(S.local.sentQuota)} สือ`;
    if (ds.quotaOutcome === 'silver_comp') return 'ส่งข้าวครึ่งหนึ่ง + ชดเชยเงิน (ผ่านครบ)';
    if (ds.quotaOutcome === 'drought_cut') return `ผ่อนส่ง ${N(S.local.sentQuota)} จาก ${N(S.local.quotaDue)} สือ`;
    if (ds.quotaOutcome === 'refuse') return 'ปฏิเสธไม่ส่งส่วย';
    return 'ไม่ต้องส่งในปีนี้';
  }
  if (kind === 'rebel') {
    if (qList.some(x => x.id === 'rebel-grain-ask' || x.id === 'autumn-levy-1352' || x.id === 'pre-climax-offer')) {
      return 'รอผู้เล่นตัดสินใจ (ผู้ส่งสารผ้าแดง)';
    }
    if (!ds.rebelDone) return S.q < 2 ? 'รอผู้ส่งสารผ้าแดงในฤดูใบไม้ร่วง' : 'ยังไม่ติดต่อมา';
    if (ds.rebelOutcome === 'full') return `ส่งเสบียงครบ ${N(S.local.sentR)} สือ`;
    if (ds.rebelOutcome === 'trade_iron' || ds.rebelOutcome === 'half') return `แลกเปลี่ยนบางส่วน ${N(S.local.sentR)} สือ`;
    if (ds.rebelOutcome === 'polite_no') return 'ปฏิเสธอย่างสุภาพ';
    if (ds.rebelOutcome === 'expel') return 'ขับไล่ผู้ส่งสารออกนอกเขต';
    return 'ไม่มีการทวงเสบียงในปีนี้';
  }
  return '';
}

function renderMissionCard(S, m, disOrder) {
  const secId =
    m.id === 'm-build-fort' ? 'sec-fort' : m.id === 'm-rank-r2' ? 'sec-ask' : `mission-${m.id}`;
  const askAction =
    m.id === 'm-rank-r2' && S.player.rank === 'r1'
      ? `<button type="button" class="g-btn gold full-btn" id="btn-do-ask" style="margin-top:6px"${S.q !== 3 || S.local.asked ? ' disabled' : disOrder}>${oneOrderLabel(S.local.asked ? 'ถวายฎีกาแล้ว รอผลปลายหนาว' : 'ถวายฎีกา (เฉพาะหน้าหนาว)')}</button>`
      : '';
  const claimBtn = m.claimable
    ? `<button type="button" class="g-btn gold full-btn" data-claim-mission="${m.id}" style="margin-top:6px">รับรางวัลภารกิจ (${m.rewardText})</button>`
    : '';
  return `
    <div class="mission-card${m.completed ? ' done' : ''}" id="${secId}" data-mission-id="${m.id}" data-mission-track="${m.track}">
      <div class="mission-card-head">
        <b>${m.title}</b>
        <span class="badge ${m.completed ? 'us' : 'gold'}">${m.doneCount}/${m.totalCount}</span>
      </div>
      <p class="hint-line" style="margin-bottom:6px">${m.desc}</p>
      <ul class="ck">
        ${m.checklist
          .map(([label, ok]) => `<li class="${ok ? 'y' : ''}">${icon(ok ? 'approve' : 'lock', 18)}${label}</li>`)
          .join('')}
      </ul>
      <div class="mission-reward">รางวัล: <b>${m.rewardText}</b>${m.claimed ? ' · รับแล้ว' : ''}</div>
      ${askAction}
      ${claimBtn}
    </div>
  `;
}

function renderPolTab(app) {
  const S = app.S;
  const disOrder = S.home.orders < 1 ? ' disabled' : '';
  const stanceMeta = E.getStanceMeta(S.player.stance);
  const canIndep = E.canDeclareIndependence(S);
  const lordName = S.diplomacy.lord ? E.FACTION_NAMES[S.diplomacy.lord] || S.diplomacy.lord : '';
  const missions = E.getActiveMissions(S);

  // กล่องเลื่อนขั้นนายอำเภอ (เมื่อเป็นป้อมแล้ว)
  let countyGoalHtml = '';
  if (S.tier >= 2 && S.player.rank !== 'r3') {
    const countyItems = E.countyChecklist(S);
    const canCounty = E.canPromoteToCounty(S);
    countyGoalHtml = `
      <div class="goal-card" id="sec-county">
        <h3>เป้าหมายขั้นถัดไป: ตั้งเขตอำเภอ (ยศนายอำเภอ)</h3>
        <p class="hint-line">ได้ 5 คำสั่ง/ฤดู และปลดล็อกกำลังรบระดับอำเภอ</p>
        <ul class="ck">
          ${countyItems
            .map(([label, ok]) => `<li class="${ok ? 'y' : ''}">${icon(ok ? 'approve' : 'lock', 18)}${label}</li>`)
            .join('')}
        </ul>
        <button type="button" class="g-btn gold full-btn" id="btn-promote-county"${!canCounty || S.home.orders < 1 ? ' disabled' : ''}>${oneOrderLabel('ตั้งเขตอำเภอ')}</button>
      </div>
    `;
  } else if (S.player.rank === 'r3') {
    countyGoalHtml = `
      <div class="goal-card" id="sec-county">
        <h3>ฐานะปัจจุบัน: นายอำเภอ (ขั้น 3)</h3>
        <p class="ok" style="margin:0">ดำรงตำแหน่งนายอำเภอแล้ว (5 คำสั่ง/ฤดู) — ขั้นเจ้าเมือง (ขั้น 4) เตรียมเปิดในอัปเดตถัดไป</p>
      </div>
    `;
  }

  return `
    <h2>การเมืองและภารกิจ</h2>
    <div class="stance-card" id="sec-stance">
      <div class="badge-row" style="margin-bottom:4px">
        <span class="badge gold">จุดยืนทางการเมือง</span>
        <span class="badge ${S.player.stance === 'defiant' ? 'warn' : 'us'}">${stanceMeta.th}</span>
      </div>
      <p>${stanceMeta.desc}</p>
    </div>

    <ul class="kv">
      <li>ใจชาวบ้าน <b>${E.word('heart', S.home.heart)}</b></li>
      <li>ราชสำนักหยวน <b>${E.word('court', S.factions.yuan.affinity)}</b></li>
      ${S.year >= 1352 || S.local.rebelUnlocked ? `<li>ฝ่ายโพกผ้าแดง <b>${E.word('rebel', S.local.rebelAffinity)}</b></li>` : ''}
      <li>ชื่อเสียง <b>${E.word('fame', S.home.fame)}</b></li>
    </ul>

    <div class="mission-track-group" id="sec-missions">
      <h3 style="margin-top:4px">ภารกิจฐานที่มั่น</h3>
      ${
        missions.settlement.length
          ? missions.settlement.map(m => renderMissionCard(S, m, disOrder)).join('')
          : '<p class="hint-line">บรรลุภารกิจฐานที่มั่นในบทนี้แล้ว</p>'
      }
      <h3>ภารกิจยศและบารมี</h3>
      ${
        missions.career.length
          ? missions.career.map(m => renderMissionCard(S, m, disOrder)).join('')
          : '<p class="hint-line">บรรลุภารกิจยศและบารมีในบทนี้แล้ว</p>'
      }
    </div>

    ${countyGoalHtml}

    ${
      S.diplomacy.lord
        ? `<div class="vassal-card" id="sec-vassal">
             <b>สถานะเมืองขึ้น: ขึ้นต่อฝ่าย${lordName}</b>
             <p>${canIndep ? 'กองกำลังของท่านแกร่งพอจะชักธงตนเองและประกาศปลดแอกได้แล้ว' : 'ต้องมีทหารประจำอย่างน้อย 160 คน หรือตั้งขั้นป้อมแล้ว จึงจะประกาศอิสรภาพได้'}</p>
             <button type="button" class="g-btn danger full-btn" id="btn-declare-independence" style="margin-top:8px"${canIndep ? '' : ' disabled'}>ประกาศอิสรภาพ (ปลดแอกจากฝ่าย${lordName})</button>
           </div>`
        : ''
    }

    <div class="duty-summary" id="sec-duty">
      <h3 style="margin-top:0">สรุปภาระและการทูตปีนี้</h3>
      <p class="hint-line">หมายเกณฑ์ ส่วยข้าว และข้อเรียกร้องจะเข้ามาเป็นเหตุการณ์ให้ท่านตัดสินใจตามฤดู</p>
      <ul class="kv" style="margin-bottom:0">
        <li>หมายเกณฑ์แรงงาน <b>${dutyStatusText(S, 'draft')}</b></li>
        <li>ส่วยข้าวราชสำนัก <b>${dutyStatusText(S, 'quota')}</b></li>
        ${S.year >= 1352 || S.local.rebelUnlocked ? `<li>เสบียงฝ่ายผ้าแดง <b>${dutyStatusText(S, 'rebel')}</b></li>` : ''}
      </ul>
    </div>
  `;
}

const SCAR_TH = Object.freeze({
  scarEye: 'รอยดาบเฉียดตาซ้าย',
  scarCheek: 'รอยแผลยาวที่แก้ม',
  scarNose: 'รอยฟันพาดสันจมูก',
  scarBrow: 'รอยแผลเหนือคิ้ว',
});

function renderProfilePanel(app) {
  const S = app.S;
  const origin = E.getOriginMeta(S.player.origin);
  const ethMeta = E.getEthnicityMeta(S.player.ethnicity);
  const stanceMeta = E.getStanceMeta(S.player.stance);
  const ladder = E.rankLadderInfo(S);
  const stats = S.player.stats || { war: 2, admin: 2, trade: 2, diplo: 2 };
  const tierTh = S.tier >= 3 ? 'เขตอำเภอ' : S.tier >= 2 ? 'ขั้นป้อม' : 'หมู่บ้านชายแดน';
  const scars = S.player.scars || [];
  const milestones = [...(S.player.milestones || [])].reverse();

  const statRows = [
    ['การศึก', stats.war, `ฝึกทหาร +${Math.round((E.playerTrainGain(S) - 1) * 100)}%`],
    ['ปกครอง', stats.admin, `ก่อสร้าง +${Math.round((E.playerBuildMultiplier(S) - 1) * 100)}%`],
    ['การค้า', stats.trade, `ต่อรองตลาด +${Math.round((E.playerTradeModifier(S, true) - 1) * 100)}%`],
    ['การทูต', stats.diplo, `หมู่บ้านไว้ใจ +${Math.round((E.playerTrustMultiplier(S) - 1) * 100)}%`],
  ];

  const countyItems = S.tier >= 2 ? E.countyChecklist(S) : [];
  const canCounty = E.canPromoteToCounty(S);

  const renderRankNode = item => {
    const isCur = ladder.current === item.id;
    const isUnlocked = item.playable && (item.id === 'r1' || (item.id === 'r2' && (ladder.current === 'r2' || ladder.current === 'r3')) || (item.id === 'r3' && ladder.current === 'r3'));
    const cls = ['rank-node', isCur ? 'cur' : isUnlocked ? 'done' : item.playable ? 'avail' : 'future'].join(' ');
    return `<div class="${cls}"><b>ขั้น ${item.rank} · ${item.th}</b>${item.bonus ? `<small>${item.bonus}</small>` : ''}</div>`;
  };

  return `
    <h2>ทำเนียบตัวละคร</h2>
    <div class="profile-hero">
      <div class="profile-face">${playerPortrait(S, S.home.heart < 25 ? 'sad' : 'neutral')}</div>
      <div class="profile-meta">
        <div class="badge-row" style="margin-bottom:4px">
          <span class="badge gold">${rankTitle(S.player.rank)}</span>
          <span class="badge">${tierTh}</span>
        </div>
        <b class="profile-name" data-player-name>${S.player.name}</b>
        <div class="profile-sub">ปกครอง: <b data-home-name>${S.home.name}</b> · อายุ ${N(S.player.age || 24)} ปี</div>
        <div class="profile-sub">เชื้อสาย: <b>${ethMeta.th}</b> (${S.player.gender === 'f' ? 'หญิง' : 'ชาย'}) · จุดยืน: <b>${stanceMeta.th}</b></div>
        <div class="profile-sub">พื้นเพ: <b>${origin.th}</b></div>
        <div class="profile-perk">${origin.perk}</div>
      </div>
    </div>

    <h3>ความสามารถประจำตัว</h3>
    <div class="stat-bars">
      ${statRows
        .map(
          ([label, val, fx]) => `
            <div class="stat-row">
              <div class="stat-head"><b>${label}</b><span>${val} / 10</span></div>
              <div class="g-bar gold" style="--v:${Math.min(100, val * 10)}%"><i></i></div>
              <small>${fx}</small>
            </div>
          `,
        )
        .join('')}
    </div>

    ${
      scars.length > 0
        ? `<h3>รอยแผลจากสนามรบ</h3>
           <div class="badge-row" style="margin-bottom:10px">${scars.map(sc => `<span class="badge warn">${SCAR_TH[sc] || sc}</span>`).join('')}</div>`
        : ''
    }

    ${
      S.tier >= 2 && S.player.rank !== 'r3'
        ? `<h3>เลื่อนยศเป็นนายอำเภอ (ขั้น 3)</h3>
           <ul class="ck">
             ${countyItems
               .map(([label, ok]) => `<li class="${ok ? 'y' : ''}">${icon(ok ? 'approve' : 'lock', 20)}${label}</li>`)
               .join('')}
           </ul>
           <button type="button" class="g-btn gold full-btn" id="btn-promote-county"${!canCounty || S.home.orders < 1 ? ' disabled' : ''}>${oneOrderLabel('ตั้งเขตอำเภอ')}</button>`
        : ''
    }

    <h3>เส้นทางยศศักดิ์ 8 ขั้น</h3>
    <div class="rank-ladder">
      ${ladder.common.map(renderRankNode).join('')}
    </div>
    <div class="rank-branches">
      <div class="rank-col${ladder.path === 'loyal' ? ' active-branch' : ''}">
        <div class="branch-head">สายภักดีราชสำนัก (ขั้น 5–8)</div>
        ${ladder.loyal.map(renderRankNode).join('')}
      </div>
      <div class="rank-col${ladder.path === 'rebel' ? ' active-branch' : ''}">
        <div class="branch-head">สายตั้งตนเป็นใหญ่ (ขั้น 5–8)</div>
        ${ladder.rebel.map(renderRankNode).join('')}
      </div>
    </div>

    <h3>ประวัติส่วนตัว</h3>
    <ul class="off-ledger">
      ${
        milestones.length
          ? milestones.map(m => `<li>ฤดู${E.SEASONS[m.q]} ค.ศ. ${m.y}: ${m.text}</li>`).join('')
          : '<li>เพิ่งรับตำแหน่งนายด่านประจำหมู่บ้าน</li>'
      }
    </ul>
  `;
}

function renderAllMatters(app) {
  const S = app.S;
  const ms = E.matters(S);
  return `
    <h2>เรื่องค้าง (${ms.length})</h2>
    <p>ไม่ต้องตอบทุกเรื่อง แก้ที่ต้นเหตุแล้วเรื่องค้างจะหายไปเอง ส่วนเรื่องรอตัดสินใจให้แตะเปิดเพื่อลงคำสั่ง</p>
    ${
      ms
        .map(m => {
          if (m.isChoice) {
            return `<button type="button" class="matter-row${m.hot ? ' now' : ''}" data-choice-open="${m.instanceId}">${icon(m.icon || 'star', 28)}<span>${m.title}</span></button>`;
          }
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
  const pendingMandatory = E.getMandatoryPendingChoices(S);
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
  if (S.home.queue.length > 0 && S.home.jobs.build === 0) {
    warns.push('มีสิ่งปลูกสร้างค้างอยู่แต่ยังไม่ได้จัดคนก่อสร้าง');
  }
  if (f.z.spoil > 20) warns.push(`ข้าวล้นยุ้ง จะเสีย ${N(f.z.spoil)} สือ`);

  const woodAvail = S.home.wood + S.home.jobs.forest * E.C.log;
  const woodNeed = Math.round(E.people(S) * E.C.firewood * E.activeFirewoodMult(S));
  if (S.q === 3 && woodAvail < woodNeed) {
    warns.push(`ฟืนหน้าหนาวขาด ${N(woodNeed - woodAvail)} ท่อน (ชาวบ้านจะหนาวตาย)`);
  } else if (S.q === 2 && woodAvail < woodNeed * 0.8) {
    warns.push(`ไม้สำรองยังน้อยกว่าฟืนหน้าหนาว (ต้องการราว ${N(woodNeed)} ท่อน)`);
  }
  if (S.q === 3 && S.home.tents > 0) {
    warns.push(`ยังมีผู้อพยพอยู่เพิงชั่วคราว ${N(S.home.tents)} คนในหน้าหนาว`);
  }
  if (S.year >= 1352) {
    const wage = E.armyWage(S);
    const silverAvail = S.home.silver + E.output(S).silver;
    if (wage > silverAvail + 0.5) {
      warns.push(`เงินอาจไม่พอค่าจ้างทหาร (ต้องการ ${N(wage)} ตำลึง)`);
    }
    const joined = S.local.villages.filter(v => v.in);
    const unguarded = joined.filter(v => E.villageEffectiveGuard(S, v) < 1);
    const restless = joined.filter(v => v.bySword > 0 && E.villageEffectiveGuard(S, v) < E.FORT.forceGuard);
    if (S.q === 2 && unguarded.length > 0) {
      warns.push(`หมู่บ้านไม่มีคนเฝ้าก่อนฤดูโจรลง: ${unguarded.map(v => E.villageName(v.id)).join(', ')}`);
    }
    if (restless.length > 0) {
      warns.push(`หมู่บ้านที่ยึดด้วยกำลังมีคนเฝ้าน้อยกว่า ${E.FORT.forceGuard} คน: ${restless.map(v => E.villageName(v.id)).join(', ')}`);
    }
  }
  const urgentOff = (S.officers?.list || []).filter(o => o.status === 'active' && o.rewardDue?.some(d => d <= 1));
  if (urgentOff.length > 0) {
    warns.push(`นายทัพใกล้หมดกำหนดรับรางวัลความชอบ: ${urgentOff.map(o => o.name).join(', ')}`);
  }
  if (S.q === 2 && (S.year >= 1352 || E.foeCount(S) >= 12)) warns.push('ปลายฤดูใบไม้ร่วงจะมีโจรลงมาปล้น');

  const firstPending = pendingMandatory[0];
  const pendingTitles = pendingMandatory
    .map(inst => E.CHOICE_DEFS[inst.id]?.title(S, inst.params || {}) || inst.id)
    .map(t => `<li>${t}</li>`)
    .join('');

  return `
    <h2>จบฤดู${E.SEASONS[S.q]} ค.ศ. ${S.year}</h2>
    ${
      pendingMandatory.length > 0
        ? `<div class="choice-block-warn">
             <b>ยังมีเรื่องด่วนที่ต้องตัดสินใจก่อนจบฤดู (${pendingMandatory.length} เรื่อง)</b>
             <ul class="wl" style="margin:6px 0 8px">${pendingTitles}</ul>
             <button type="button" class="g-btn gold full-btn" id="btn-open-mandatory-choice" data-choice-open="${firstPending.instanceId}">เปิดเรื่องเพื่อตัดสินใจเดี๋ยวนี้</button>
           </div>`
        : ''
    }
    ${warns.length ? `<ul class="wl">${warns.map(w => `<li>${w}</li>`).join('')}</ul>` : '<p class="ok">ไม่พบเรื่องเร่งด่วนค้างอยู่</p>'}
    <div class="two-col-btns">
      <button type="button" class="g-btn paper" id="btn-end-cancel">กลับไปแก้</button>
      <button type="button" class="g-btn" id="btn-end-go"${pendingMandatory.length > 0 ? ' disabled' : ''}>ยืนยันจบฤดู</button>
    </div>
  `;
}

export function attachPanels(app) {
  app.hooks.renderPanel = () => {
    if (app.tab === 'eco') return renderEcoTab(app);
    if (app.tab === 'dev') return renderDevTab(app);
    if (app.tab === 'army') return renderArmyTab(app);
    if (app.tab === 'pol') return renderPolTab(app);
    if (app.tab === 'profile') return renderProfilePanel(app);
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
      S.q === 3
        ? 'หน้าหนาวไม่มีงานนา (ย้ายแรงงานไปป่าไม้/ก่อสร้าง/ช่างได้)'
        : `เก็บเกี่ยวฤดูนี้ได้ข้าว ${N(E.crop(S))} สือ · เต็มนาใช้ ${N(E.need(S))} คน`,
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
    const recBranch = E.UNIT_BRANCH_IDS.includes(app.draft.recBranch) ? app.draft.recBranch : 'spear';
    const hireBranch = E.UNIT_BRANCH_IDS.includes(app.draft.hireBranch) ? app.draft.hireBranch : 'sword';
    const recExtraSilver = E.branchExtraSilver(S, recBranch) * (app.draft.rec || 0);
    const recIronCost = E.branchIronCost(S, recBranch) * (app.draft.rec || 0);
    const recCostStr = [
      recExtraSilver ? `${N(recExtraSilver)} ตำลึง` : '',
      recIronCost ? `เหล็ก ${N(recIronCost)}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    setLive('rec', `เรียก ${N(app.draft.rec)} คน${recCostStr ? ` (${recCostStr})` : ''}`);
    const hireUnitSilver = E.FORT.hire + E.branchExtraSilver(S, hireBranch);
    setLive('hire', `จ้าง ${N(app.draft.hire)} คน (${N(app.draft.hire * hireUnitSilver)} ตำลึง)`);
    setLive('army-split', `${N(E.homeMen(S))} / ${N(E.totalVillageGuards(S))} คน`);
    for (const v of S.local.villages) {
      setLive(`vg-${v.id}`, `เฝ้า ${N(v.guard)} คน (ฐานเหลือ ${N(E.homeMen(S))} คน)`);
    }

    const reliefBtn = document.getElementById('btn-do-relief');
    if (reliefBtn) reliefBtn.disabled = S.home.store < 1 || (app.draft.relief || 0) < 1 || S.home.orders < 1;
    const tradeBtn = document.getElementById('btn-do-trade');
    if (tradeBtn) {
      const mx = E.tradeMax(S, dk, Boolean(ds));
      tradeBtn.disabled = mx < 1 || (app.draft.amt || 0) < 1 || S.home.orders < 1;
    }
    const recBtn = document.getElementById('btn-do-rec');
    if (recBtn) recBtn.disabled = E.recruitMax(S, recBranch) < 1 || (app.draft.rec || 0) < 1 || S.home.orders < 1;
    const hireBtn = document.getElementById('btn-do-hire');
    if (hireBtn) hireBtn.disabled = E.hireMax(S, hireBranch) < E.FORT.hireMin || (app.draft.hire || 0) < E.FORT.hireMin || S.home.orders < 1;
  };

  function selectVillageAndScroll(a, vid) {
    a.selectedVillage = vid;
    if (a.S?.year >= 1352 && a.subtab) {
      a.subtab.army = 'diplo';
    }
    a.playSfx('click');
    a.render(false);
    const card = document.getElementById(`vill-${vid}`);
    if (card) {
      card.scrollIntoView({ block: 'nearest' });
      card.classList.add('lit');
      setTimeout(() => card.classList.remove('lit'), 1200);
    }
  }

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
      if (k === 'haul') {
        const amtEl = document.getElementById('sl-amt');
        if (amtEl) {
          const [dk, ds] = a.draft.deal;
          const mx = E.tradeMax(S, dk, Boolean(ds));
          amtEl.max = String(mx);
          amtEl.disabled = mx < 1;
          a.draft.amt = Math.min(a.draft.amt ?? 0, mx);
          amtEl.value = String(a.draft.amt);
        }
      }
      a.updateLive();
      return true;
    }
    if (id.startsWith('sl-vg-')) {
      const vid = id.slice(6);
      E.setVillageGuard(S, vid, v);
      const vill = E.getVillage(S, vid);
      if (vill) t.value = String(vill.guard);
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
    return false;
  };

  const prevChange = app.hooks.onChange;
  app.hooks.onChange = (a, e) => {
    if (prevChange?.(a, e)) return true;
    if (/^(j-|sl-vg-)/.test(e.target.id)) {
      a.render(true);
      return true;
    }
    return false;
  };

  const prevClick = app.hooks.onClick;
  app.hooks.onClick = (a, e, btn) => {
    if (prevClick?.(a, e, btn)) return true;
    const S = a.S;

    // แตะจุดบนแผนที่ SVG (War.Map.svg ขั้น 2 ในปี 1352+) เพื่อเลือกหมู่บ้านทั้ง 5
    const mapHit = !btn && e.target.closest?.('#sec-map .nd[data-id], #sec-map .rg[data-id]');
    if (mapHit && S?.year >= 1352) {
      const placeId = mapHit.getAttribute('data-id');
      if (E.getVillage(S, placeId)) {
        selectVillageAndScroll(a, placeId);
      } else {
        const node = globalThis.War?.Map?.info?.(2)?.by?.[placeId];
        if (node) {
          a.playSfx('click');
          a.toast(placeId === 'home' ? `${S.home.name || 'ฐานหลัก'} (ฐานของเรา)` : `${node.th} — ${node.d}`);
        }
      }
      return true;
    }

    if (!btn) return false;

    if (btn.dataset.subtab) {
      const [group, id] = btn.dataset.subtab.split(',');
      if (group === 'army' && id === 'diplo' && S.year < 1352) return true;
      a.subtab ||= { eco: 'jobs', army: 'forces' };
      a.subtab[group] = id;
      a.playSfx('click');
      a.render(false);
      return true;
    }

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
    if (btn.dataset.recBranch) {
      a.draft.recBranch = btn.dataset.recBranch;
      const mx = E.recruitMax(S, a.draft.recBranch);
      a.draft.rec = Math.min(a.draft.rec || Math.min(5, mx), mx);
      a.playSfx('click');
      a.render(true);
      return true;
    }
    if (btn.dataset.hireBranch) {
      a.draft.hireBranch = btn.dataset.hireBranch;
      const mx = E.hireMax(S, a.draft.hireBranch);
      a.draft.hire = Math.min(Math.max(E.FORT.hireMin, a.draft.hire || E.FORT.hireMin), Math.max(E.FORT.hireMin, mx));
      a.playSfx('click');
      a.render(true);
      return true;
    }
    if (btn.id === 'btn-do-rec') {
      const b = E.UNIT_BRANCH_IDS.includes(a.draft.recBranch) ? a.draft.recBranch : 'spear';
      const ok = a.runAction(E.recruit(S, a.draft.rec, b), `เรียก${E.branchTierName(S, b)}เพิ่มแล้ว`, 'march');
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
      const b = E.UNIT_BRANCH_IDS.includes(a.draft.hireBranch) ? a.draft.hireBranch : 'sword';
      const ok = a.runAction(E.hire(S, a.draft.hire, b), `จ้าง${E.branchTierName(S, b)}แล้ว`, 'march');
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
    if (btn.id === 'btn-promote-county') {
      a.runAction(E.promoteToCounty(S), 'ได้รับแต่งตั้งเป็นนายอำเภอแล้ว! (+1 คำสั่ง/ฤดู)', 'stamp');
      return true;
    }
    if (btn.id === 'btn-declare-independence') {
      if (!E.canDeclareIndependence(S)) {
        a.playSfx('error');
        a.toast('กำลังพลยังไม่พอประกาศอิสรภาพ');
        return true;
      }
      E.enqueueManualChoice(S, 'break-vassalage');
      a.playSfx('horn');
      a.mobilePanelOpen = false;
      a.save();
      a.render();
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
      }
      return true;
    }

    // ---------- จัดการห้าหมู่บ้านรอบข้าง ----------
    if (btn.dataset.villSelect) {
      selectVillageAndScroll(a, btn.dataset.villSelect);
      return true;
    }
    if (btn.dataset.villProtect) {
      const vid = btn.dataset.villProtect;
      a.selectedVillage = vid;
      a.runAction(E.protectVillage(S, vid), `ส่งทหารไปคุ้มครอง ${E.villageName(vid)} แล้ว`, 'march');
      return true;
    }
    if (btn.dataset.villRecall) {
      const vid = btn.dataset.villRecall;
      a.selectedVillage = vid;
      a.runAction(E.setVillageGuard(S, vid, 0), `เรียกทหารจาก ${E.villageName(vid)} กลับฐานแล้ว`, 'click');
      return true;
    }
    if (btn.dataset.villAid) {
      const vid = btn.dataset.villAid;
      a.selectedVillage = vid;
      const cost = E.aidCost(S);
      a.runAction(E.aidVillage(S, vid), `ส่งข้าว ${cost} สือช่วย ${E.villageName(vid)} แล้ว`, 'rice');
      return true;
    }
    if (btn.dataset.villForce) {
      const vid = btn.dataset.villForce;
      a.selectedVillage = vid;
      const prep = E.createForceVillageBattleSpec(S, vid, globalThis.War?.Engine);
      if (!prep.ok) {
        a.playSfx('error');
        a.toast(prep.error);
        return true;
      }
      a.hooks.launchOffensiveBattle?.(a, prep.spec);
      return true;
    }
    if (btn.dataset.villGuard) {
      const [vid, nStr] = btn.dataset.villGuard.split(',');
      a.selectedVillage = vid;
      const err = E.setVillageGuard(S, vid, Number(nStr));
      a.runAction(err, `ปรับทหารเฝ้า ${E.villageName(vid)} เป็น ${N(E.getVillage(S, vid)?.guard || 0)} คน`, 'click');
      return true;
    }

    // ---------- จัดการนายทัพ ----------
    if (btn.dataset.offInvestigate) {
      const oid = Number(btn.dataset.offInvestigate);
      const ok = a.runAction(E.investigateOfficer(S, oid), '', 'page');
      if (ok) {
        const off = E.getOfficer(S, oid);
        if (off) a.toast(`สืบรู้แล้วว่า ${off.name} ต้องการ "${off.want}"`);
      }
      return true;
    }
    if (btn.dataset.offReward) {
      const [idStr, kind] = btn.dataset.offReward.split(',');
      const oid = Number(idStr);
      const off = E.getOfficer(S, oid);
      a.runAction(
        E.rewardOfficer(S, oid, kind),
        `ให้รางวัล (${kind}) แก่ ${off?.name || 'นายทัพ'} แล้ว`,
        kind === 'เงิน' ? 'coin' : 'stamp',
      );
      return true;
    }
    if (btn.dataset.offMove) {
      const [idStr, dest] = btn.dataset.offMove.split(',');
      const oid = Number(idStr);
      const off = E.getOfficer(S, oid);
      const destName = dest === 'home' ? 'ฐานหลัก' : E.villageName(dest);
      a.runAction(E.moveOfficer(S, oid, dest), `ย้าย ${off?.name || 'นายทัพ'} ไปประจำที่${destName}แล้ว`, 'march');
      return true;
    }
    if (btn.dataset.offStrip) {
      const oid = Number(btn.dataset.offStrip);
      const off = E.getOfficer(S, oid);
      const nextMen = Math.max(0, Math.floor((off?.men || 0) / 2));
      a.runAction(E.stripOfficer(S, oid, nextMen), `ลดทหารในมือ ${off?.name || 'นายทัพ'} เหลือ ${N(nextMen)} คน`, 'click');
      return true;
    }
    if (btn.dataset.offArrest) {
      const oid = Number(btn.dataset.offArrest);
      const res = E.arrestOfficer(S, oid);
      if (!res.ok) {
        a.playSfx('error');
        a.toast(res.error);
        return true;
      }
      if (res.resisted && a.hooks.launchOffensiveBattle) {
        a.toast(`${res.officer.name} ขัดขืนการจับกุม!`);
        a.hooks.launchOffensiveBattle(a, E.createArrestBattleSpec(S, res.officer, globalThis.War?.Engine));
        return true;
      }
      a.playSfx('stamp');
      a.toast(`จับกุม ${res.officer.name} เรียบร้อยแล้ว`);
      a.render(true);
      return true;
    }

    if (btn.dataset.claimMission) {
      const res = E.claimMission(S, btn.dataset.claimMission);
      if (!res.ok) {
        a.playSfx('error');
        a.toast(res.error || 'ยังไม่สามารถรับรางวัลได้');
        return true;
      }
      a.playSfx('rank');
      a.save();
      a.render(true);
      a.toast(`รับรางวัลภารกิจ: ${res.rewardText}`);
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
