// หอจารึกแผ่นดิน (Hall of Records): ทำเนียบขุนศึกเงาดำ 16 นาย + ตราความสำเร็จ 30 ตรา (4 บท)
// เปิดได้จากหน้าหลัก (Lobby) และหน้าสรุปจบ โดยอัปเดตเฉพาะ #compendium-host ไม่รีเซ็ตหน้าจอหลัก

import * as E from '../engine/index.js';
import { historicalPortrait, icon, rankTitle } from './assets.js';

const N = x => Math.round(x).toLocaleString('en');

const STATUS_LABELS = Object.freeze({
  unknown: 'ยังไม่พบตัว',
  heard: 'ได้ยินกิตติศัพท์',
  met: 'เคยประมือแล้ว',
  defeated: 'ปราบสำเร็จ',
});

function renderWarlordDetailHtml(w, record) {
  if (!w) return '';
  const status = record?.status || 'unknown';
  const undiscovered = status === 'unknown';
  const bloc = E.WARLORD_BLOCS.find(b => b.id === w.bloc);
  const portraitSvg = historicalPortrait(w.id, { undiscovered });
  const statusText = undiscovered
    ? `ยังไม่พบตัว · เริ่มเรืองอำนาจราว ค.ศ. ${w.riseYear}`
    : status === 'heard'
      ? `ได้ยินกิตติศัพท์แล้ว · เรืองอำนาจ ค.ศ. ${w.riseYear}`
      : STATUS_LABELS[status] || status;

  return `
    <div class="comp-detail-backdrop" id="comp-detail-backdrop" role="dialog" aria-modal="true" aria-label="แฟ้มขุนศึก ${w.th}">
      <div class="comp-detail" id="comp-warlord-detail">
        <div class="comp-detail-top">
          <div class="comp-detail-portrait${undiscovered ? ' is-locked' : ''}">${portraitSvg}</div>
          <div class="comp-detail-meta">
            <div class="badge-row">
              <span class="badge ${undiscovered ? '' : 'gold'}">${bloc?.short || w.faction}</span>
              <span class="badge ${undiscovered ? 'warn' : 'us'}">${STATUS_LABELS[status]}</span>
            </div>
            <h3>${w.th} <small>${w.zh}</small></h3>
            <p class="comp-detail-fac">${w.faction} · ${w.epithet}</p>
            <p class="comp-detail-status">${statusText}</p>
          </div>
        </div>
        <div class="comp-detail-body">
          <b>${undiscovered ? 'ข่าวกรองจากทางหลวง' : 'บันทึกประวัติ'}</b>
          <p>${undiscovered ? w.rumor : w.bio}</p>
        </div>
        <button type="button" class="g-btn gold comp-detail-close" data-comp-warlord="">ปิดแฟ้มขุนศึกนี้</button>
      </div>
    </div>
  `;
}

function renderWarlordsTab(app, profile) {
  const filterBloc = app.compendiumBloc || 'all';
  const selectedId = app.compendiumWarlord || '';
  const visibleBlocs =
    filterBloc === 'all'
      ? E.WARLORD_BLOCS
      : E.WARLORD_BLOCS.filter(b => b.id === filterBloc);

  const filterHtml = `
    <div class="comp-filters" role="group" aria-label="กรองตามขั้วอำนาจ">
      <button type="button" class="comp-chip" data-comp-bloc="all" aria-pressed="${filterBloc === 'all'}">ทั้งหมด (${E.WARLORD_CATALOG.length})</button>
      ${E.WARLORD_BLOCS.map(b => {
        const count = E.WARLORD_CATALOG.filter(w => w.bloc === b.id).length;
        return `<button type="button" class="comp-chip" data-comp-bloc="${b.id}" aria-pressed="${filterBloc === b.id}">${b.short} (${count})</button>`;
      }).join('')}
    </div>
  `;

  const sectionsHtml = visibleBlocs
    .map(bloc => {
      const members = E.WARLORD_CATALOG.filter(w => w.bloc === bloc.id);
      const foundCount = members.filter(w => Boolean(profile.warlords[w.id])).length;
      const cardsHtml = members
        .map(w => {
          const rec = profile.warlords[w.id];
          const status = rec?.status || 'unknown';
          const undiscovered = status === 'unknown';
          const isSelected = selectedId === w.id;
          const portraitSvg = historicalPortrait(w.id, { undiscovered });
          return `
            <button type="button" class="warlord-card${undiscovered ? ' locked' : ' found'}${isSelected ? ' selected' : ''}" data-comp-warlord="${w.id}" aria-pressed="${isSelected}">
              <div class="warlord-portrait">${portraitSvg}</div>
              <div class="warlord-card-info">
                <span class="warlord-act">ค.ศ. ${w.riseYear}${undiscovered ? '' : ' · เปิดแฟ้ม'}</span>
                <b>${w.th}</b>
                <small>${w.faction}</small>
                <span class="warlord-status ${undiscovered ? 'st-locked' : 'st-heard'}">${STATUS_LABELS[status]}</span>
              </div>
            </button>
          `;
        })
        .join('');

      return `
        <section class="comp-chapter">
          <div class="comp-chapter-head">
            <div>
              <h3>${bloc.title}</h3>
              <small>${bloc.desc}</small>
            </div>
            <span class="badge ${foundCount > 0 ? 'gold' : ''}">${foundCount} / ${members.length}</span>
          </div>
          <div class="warlord-grid">${cardsHtml}</div>
        </section>
      `;
    })
    .join('');

  return `
    ${filterHtml}
    <p class="hint-line" style="margin:6px 0 8px">แตะการ์ดขุนศึกแต่ละนายเพื่ออ่านข่าวกรองและประวัติ — ขุนศึกที่ยังไม่พบตัวจะปรากฏเป็นเงามืดจนกว่าเหตุการณ์หรือศึกนั้นจะมาถึง</p>
    ${sectionsHtml}
  `;
}

function renderAchievementsTab(app, profile) {
  const filterAct = app.compendiumFilter || 0;
  const acts = filterAct ? [filterAct] : [1, 2, 3, 4];

  const filterHtml = `
    <div class="comp-filters" role="group" aria-label="กรองตามยุคสมัย">
      ${[
        [0, `ทั้งหมด (${E.ACHIEVEMENT_DEFS.length})`],
        [1, '1351–1353 (12)'],
        [2, '1354–1359 (6)'],
        [3, '1360–1364 (6)'],
        [4, '1365–1368 (6)'],
      ]
        .map(
          ([actId, label]) =>
            `<button type="button" class="comp-chip" data-comp-filter="${actId}" aria-pressed="${filterAct === actId}">${label}</button>`,
        )
        .join('')}
    </div>
  `;

  const groupsHtml = acts
    .map(actNum => {
      const meta = E.CHAPTER_META[actNum];
      const defs = E.ACHIEVEMENT_DEFS.filter(a => a.act === actNum);
      const got = defs.filter(a => Boolean(profile.achievements[a.id])).length;
      const cards = defs
        .map(def => {
          const rec = profile.achievements[def.id];
          const unlocked = Boolean(rec);
          const lockedChapter = !unlocked && !meta.open;
          const badgeText = unlocked
            ? `จารึกแล้ว · ${rankTitle(rec.runRank)} ค.ศ. ${rec.runYear}`
            : lockedChapter
              ? `ผนึกไว้ · ${meta.years}`
              : 'ยังไม่ปลดล็อก';
          return `
            <div class="ach-card${unlocked ? ' unlocked' : lockedChapter ? ' sealed' : ' pending'}">
              <div class="ach-ic">${icon(unlocked ? def.icon : lockedChapter ? 'lock' : def.icon, 24)}</div>
              <div class="ach-body">
                <div class="ach-top">
                  <b>${def.title}</b>
                  <span class="ach-badge ${unlocked ? 'ok' : lockedChapter ? 'sealed' : 'open'}">${badgeText}</span>
                </div>
                <p>${def.desc}</p>
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <section class="comp-chapter">
          <div class="comp-chapter-head">
            <div>
              <h3>${meta.title}</h3>
              <small>${meta.years} · ${meta.open ? 'เปิดเส้นทางแล้ว' : 'ช่วงยุคถัดไปที่กำลังจัดเตรียม'}</small>
            </div>
            <span class="badge ${got > 0 ? 'gold' : ''}">${got} / ${defs.length}</span>
          </div>
          <div class="ach-list">${cards}</div>
        </section>
      `;
    })
    .join('');

  return `${filterHtml}${groupsHtml}`;
}

export function attachCompendium(app) {
  app.compendiumOpen = false;
  app.compendiumTab = 'warlords'; // 'warlords' | 'achievements'
  app.compendiumBloc = 'all'; // 'all' | 'yuan' | 'zhu' | 'song' | 'rivals'
  app.compendiumFilter = 0; // 0 = all, 1..4 = era
  app.compendiumWarlord = '';

  function renderCompendium() {
    if (!app.compendiumOpen) return '';
    const profile = app.getProfile ? app.getProfile() : E.createDefaultProfile();
    const sum = E.getCompendiumSummary(profile);
    const tierNames = ['', 'หมู่บ้าน', 'ป้อม', 'เขตอำเภอ', 'เจ้าเมือง', 'แคว้น', 'แผ่นดิน'];
    const bestTierLabel = tierNames[Math.min(tierNames.length - 1, sum.stats.bestTier || 1)] || 'หมู่บ้าน';

    const selectedWarlord = app.compendiumWarlord
      ? E.WARLORD_CATALOG.find(w => w.id === app.compendiumWarlord)
      : null;
    const detailHtml = selectedWarlord
      ? renderWarlordDetailHtml(selectedWarlord, profile.warlords[selectedWarlord.id])
      : '';

    return `
      <div class="overlay-screen" role="dialog" aria-modal="true" aria-label="หอจารึกแผ่นดิน" id="modal-compendium">
        <div class="overlay-inner overlay-flex comp-modal">
          <div class="comp-head">
            <div class="comp-head-row">
              <div>
                <h2>หอจารึกแผ่นดิน</h2>
                <p class="comp-sub">ทำเนียบขุนศึกตามขั้วอำนาจและตราเกียรติยศ ค.ศ. 1351–1368</p>
              </div>
              <button type="button" class="icon-btn" id="btn-compendium-close-x" aria-label="ปิดหอจารึก">${icon('close', 20)}</button>
            </div>
            <div class="comp-kpi-row">
              <div class="comp-kpi"><span>ขุนศึกที่พบ</span><b>${sum.warlordDiscovered} / ${sum.warlordTotal}</b></div>
              <div class="comp-kpi"><span>ตราความสำเร็จ</span><b>${sum.achUnlocked} / ${sum.achTotal}</b></div>
              <div class="comp-kpi"><span>ฐานสูงสุด</span><b>${bestTierLabel}${sum.stats.bestPeople ? ` · ${N(sum.stats.bestPeople)}` : ''}</b></div>
            </div>
            <div class="subtabs comp-tabs" role="tablist" aria-label="หมวดหอจารึก">
              <button type="button" role="tab" data-comp-tab="warlords" aria-selected="${app.compendiumTab === 'warlords'}">ทำเนียบขุนศึก (${sum.warlordDiscovered}/${sum.warlordTotal})</button>
              <button type="button" role="tab" data-comp-tab="achievements" aria-selected="${app.compendiumTab === 'achievements'}">ตราความสำเร็จ (${sum.achUnlocked}/${sum.achTotal})</button>
            </div>
          </div>
          <div class="overlay-body comp-body" id="comp-scroll">
            ${
              app.compendiumTab === 'achievements'
                ? renderAchievementsTab(app, profile)
                : renderWarlordsTab(app, profile)
            }
          </div>
          <div class="overlay-foot">
            <button type="button" class="g-btn gold full-btn" id="btn-compendium-close">ปิดหอจารึก</button>
          </div>
          <div id="comp-detail-host">${detailHtml}</div>
        </div>
      </div>
    `;
  }

  function refreshHost(keepScroll = false) {
    const prevScroll = keepScroll ? app.root.querySelector('#comp-scroll')?.scrollTop || 0 : 0;
    const host = app.root.querySelector('#compendium-host');
    if (host) {
      host.innerHTML = renderCompendium();
      if (prevScroll) {
        const sc = host.querySelector('#comp-scroll');
        if (sc) sc.scrollTop = prevScroll;
      }
      return true;
    }
    return false;
  }

  function refreshDetailHost() {
    const detailHost = app.root.querySelector('#comp-detail-host');
    if (!detailHost) return refreshHost(true);
    const profile = app.getProfile ? app.getProfile() : E.createDefaultProfile();
    const selectedWarlord = app.compendiumWarlord
      ? E.WARLORD_CATALOG.find(w => w.id === app.compendiumWarlord)
      : null;
    detailHost.innerHTML = selectedWarlord
      ? renderWarlordDetailHtml(selectedWarlord, profile.warlords[selectedWarlord.id])
      : '';
    app.root.querySelectorAll('.warlord-card').forEach(card => {
      const active = Boolean(app.compendiumWarlord) && card.dataset.compWarlord === app.compendiumWarlord;
      card.classList.toggle('selected', active);
      card.setAttribute('aria-pressed', String(active));
    });
    return true;
  }

  app.hooks.renderCompendium = renderCompendium;
  app.openCompendium = (tab = 'warlords') => {
    app.compendiumOpen = true;
    app.compendiumTab = tab;
    app.compendiumBloc = 'all';
    app.compendiumFilter = 0;
    app.compendiumWarlord = '';
    if (!refreshHost(false)) {
      app.render(true);
    }
  };
  app.closeCompendium = () => {
    app.compendiumOpen = false;
    app.compendiumWarlord = '';
    if (!refreshHost(false)) {
      app.render(true);
    }
  };

  const prevClick = app.hooks.onClick;
  app.hooks.onClick = (a, e, btn) => {
    if (btn?.id === 'btn-open-compendium') {
      a.unlockAudio?.();
      a.playSfx?.('page');
      a.openCompendium(btn.dataset.compStartTab || 'warlords');
      return true;
    }

    if (a.compendiumOpen) {
      if (!btn && e.target?.id === 'comp-detail-backdrop') {
        a.playSfx?.('click');
        a.compendiumWarlord = '';
        refreshDetailHost();
        return true;
      }
      if (btn?.id === 'btn-compendium-close' || btn?.id === 'btn-compendium-close-x') {
        a.playSfx?.('click');
        a.closeCompendium();
        return true;
      }
      if (btn?.dataset.compTab) {
        a.playSfx?.('click');
        a.compendiumTab = btn.dataset.compTab;
        a.compendiumBloc = 'all';
        a.compendiumFilter = 0;
        a.compendiumWarlord = '';
        refreshHost(false);
        return true;
      }
      if (btn?.dataset.compBloc !== undefined) {
        a.playSfx?.('click');
        a.compendiumBloc = btn.dataset.compBloc || 'all';
        refreshHost(false);
        return true;
      }
      if (btn?.dataset.compFilter !== undefined) {
        a.playSfx?.('click');
        a.compendiumFilter = Number(btn.dataset.compFilter) || 0;
        refreshHost(false);
        return true;
      }
      if (btn?.dataset.compWarlord !== undefined) {
        a.playSfx?.('click');
        const nextId = btn.dataset.compWarlord;
        a.compendiumWarlord = !nextId || a.compendiumWarlord === nextId ? '' : nextId;
        refreshDetailHost();
        return true;
      }
      return true;
    }

    return prevClick?.(a, e, btn) || false;
  };
}
