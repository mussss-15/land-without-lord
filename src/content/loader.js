// โหลดและผสานเนื้อเรื่อง village.json + fort.json + events.json + act1-extra.json
// พร้อมกรองข่าวปฏิทินที่ซ้ำกับอีเวนท์ใหญ่ และเลื่อนข่าว 1351 m4 มาไว้ท้ายใบไม้ผลิ (ข้อตกลงที่ 6)

import { R } from '../engine/economy.js';

export function formatNumber(v) {
  return R(v).toLocaleString('en');
}

export function interpolate(template, vars = {}) {
  if (!template) return '';
  return String(template).replace(/\{(\w+)\}/g, (_, key) => {
    const val = vars[key];
    if (val === undefined || val === null) return '';
    return typeof val === 'number' ? formatNumber(val) : String(val);
  });
}

// ผสานข้อมูล JSON เป็น bundle เดียว (ไม่แตะ fs/fetch ใช้ได้ทั้ง Node และเบราว์เซอร์)
export function buildContentBundle({ village = [], fort = [], events = [], extra = [] }) {
  const indexByType = list => {
    const map = {};
    for (const item of list) {
      if (!item || !item.type) continue;
      (map[item.type] ||= []).push(item);
    }
    return map;
  };

  const vBy = indexByType(village);
  const fBy = indexByType(fort);
  const eBy = indexByType(extra);

  // ปรับข้อความอีเวนท์ใหญ่ให้ตรงกับผลลัพธ์จริงในระบบ (ไม่สัญญาฟีเจอร์ที่ยังไม่เปิด)
  const EVENT_CHANGES_OVERRIDE = {
    'red-turban': [
      'ราคาซื้อข้าวที่ตลาดอำเภอแพงขึ้น 30% จนถึงปลายปี ค.ศ. 1351',
      'คลื่นผู้อพยพจะหลั่งไหลมาถึงหน้าหมู่บ้านในฤดูร้อนนี้',
    ],
    haozhou: [
      'ฝ่ายโพกผ้าแดงเริ่มส่งคนมาขอส่วยข้าวปลายใบไม้ร่วง',
      'เปิดเส้นทางติดต่อห้าหมู่บ้านรอบข้างและจ้างทหารแตกทัพได้',
    ],
    'zhang-rise': [
      'เส้นทางค้าขาดช่วง ราคาซื้อของในตลาดอำเภอแพงขึ้น 10%',
      'ทั้งฝ่ายหยวนและฝ่ายผ้าแดงเริ่มระดมกำลังหนักขึ้นก่อนปลายปี',
    ],
  };

  const cleanEvents = (events || []).map(ev =>
    EVENT_CHANGES_OVERRIDE[ev.id]
      ? { ...ev, changes: EVENT_CHANGES_OVERRIDE[ev.id] }
      : ev,
  );

  // รวมข่าวปฏิทินจาก village + fort เรียงตามปีและเดือน พร้อมเกลาคำหลุดยุค
  const allNews = [...(vBy.news || []), ...(fBy.news || [])]
    .map(n =>
      n?.text?.includes('รอดได้ไง')
        ? { ...n, text: n.text.replace('รอดแบบไม่มีใครเข้าใจว่ารอดได้ไง', 'รอดพ้นการล้อมมาได้อย่างเหลือเชื่อ') }
        : n,
    )
    .sort((a, b) => a.y - b.y || a.m - b.m);

  return {
    village: vBy,
    fort: fBy,
    extra: eBy,
    events: cleanEvents,
    news: allNews,
  };
}

// เลือกข้อความจาก bundle ตามปี (ให้ extra override ได้เสมอทุกปี)
export function findTextEntry(bundle, type, on, opts = {}) {
  const year = opts.year ?? 1351;
  const want = opts.want;
  const pools =
    year >= 1352
      ? [bundle.extra[type], bundle.fort[type], bundle.village[type]]
      : [bundle.extra[type], bundle.village[type], bundle.fort[type]];

  const matches = [];
  for (const pool of pools) {
    if (!pool) continue;
    for (const item of pool) {
      if (item.on !== on) continue;
      if (want && item.want && item.want !== want) continue;
      matches.push(item);
    }
    if (matches.length > 0) break;
  }
  if (matches.length === 0) return null;
  if (want) {
    const exact = matches.filter(m => m.want === want);
    if (exact.length > 0) {
      const idx = Math.abs(opts.seed || 0) % exact.length;
      return exact[idx];
    }
  }
  const idx = Math.abs(opts.seed || 0) % matches.length;
  return matches[idx];
}

export function formatEntry(bundle, type, on, vars = {}, opts = {}) {
  const raw = findTextEntry(bundle, type, on, opts);
  if (!raw) return null;
  const out = { ...raw };
  for (const field of ['title', 'text', 'left', 'pin', 'name']) {
    if (raw[field]) {
      out[field] = interpolate(raw[field], vars);
    }
  }
  return out;
}

export function formatLogLine(bundle, logEntry) {
  if (logEntry.k === 'event') {
    const ev = bundle.events.find(e => e.id === logEntry.v?.id);
    return ev ? `${ev.title}: ${ev.text}` : logEntry.v?.title || '';
  }
  if (logEntry.k === 'choice') {
    return logEntry.v?.text || '';
  }
  if (logEntry.k === 'world-dispatch') {
    return logEntry.v?.title
      ? `ข่าวแผ่นดิน: ${logEntry.v.title}${logEntry.v.text ? ` — ${logEntry.v.text}` : ''}`
      : logEntry.v?.text || '';
  }
  const formatted = formatEntry(bundle, 'line', logEntry.k, logEntry.v || {}, {
    year: logEntry.y,
  });
  return formatted ? formatted.text : '';
}

// ข้อตกลงที่ 6: จับคู่ 1351 m4 ให้อยู่ท้ายใบไม้ผลิ q=0 เพื่อให้เหตุมาก่อนผล
export function newsQuarter(newsItem) {
  if (newsItem.y === 1351 && newsItem.m === 4) return 0;
  return Math.floor((newsItem.m - 1) / 3);
}

// คืนข่าวประวัติศาสตร์ประจำฤดู (y, q) โดยตัดข่าวที่ (y, m) ซ้ำกับอีเวนท์ใหญ่ที่แสดงไปแล้ว
export function getSeasonNews(bundle, S, y, q) {
  const firedYM = new Set();
  for (const ev of bundle.events || []) {
    if (S?.events?.fired?.[ev.id]) {
      firedYM.add(`${ev.y}-${ev.m}`);
    }
  }
  return bundle.news.filter(n => {
    if (n.y !== y || newsQuarter(n) !== q) return false;
    if (firedYM.has(`${n.y}-${n.m}`)) return false;
    return true;
  });
}

async function fetchJsonWithRetry(url, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`HTTP ${r.status} (${url})`);
      return await r.json();
    } catch (err) {
      lastErr = err;
      if (i < retries) {
        await new Promise(res => setTimeout(res, 350 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

// โหลดในเบราว์เซอร์ด้วย fetch (ตรวจสถานะ HTTP + ลองซ้ำอัตโนมัติเมื่อเน็ตมือถือสะดุด)
export async function loadContent(basePath = '.') {
  const p = basePath.replace(/\/$/, '');
  const [village, fort, events, extra] = await Promise.all([
    fetchJsonWithRetry(`${p}/game-kit/content/village.json`),
    fetchJsonWithRetry(`${p}/game-kit/content/fort.json`),
    fetchJsonWithRetry(`${p}/game-kit/content/events.json`),
    fetchJsonWithRetry(`${p}/src/content/act1-extra.json`),
  ]);
  return buildContentBundle({ village, fort, events, extra });
}

// โหลดใน Node ด้วย dynamic import (ไม่รบกวนเบราว์เซอร์)
export async function loadContentNode(rootDir) {
  const { readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const readJson = async rel => JSON.parse(await readFile(join(rootDir, rel), 'utf8'));
  const [village, fort, events, extra] = await Promise.all([
    readJson('game-kit/content/village.json'),
    readJson('game-kit/content/fort.json'),
    readJson('game-kit/content/events.json'),
    readJson('src/content/act1-extra.json'),
  ]);
  return buildContentBundle({ village, fort, events, extra });
}
