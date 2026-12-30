// ตรวจไฟล์เนื้อเรื่อง: node check-story.js content/village.json  (ไฟล์ x.json ที่มี x-keys.json คู่กัน ใช้รายชื่อเหตุจากไฟล์นั้นแทน js/rules.js)
const fs = require('fs'), c = JSON.parse(fs.readFileSync(__dirname + '/catalog.json')), R = require('./js/rules.js'), f = process.argv[2] || __dirname + '/content/village.json';
let a; try { a = JSON.parse(fs.readFileSync(f)); } catch (e) { console.log('อ่าน JSON ไม่ได้: ' + e.message); process.exit(1); }
if (!Array.isArray(a)) { console.log('ทั้งไฟล์ต้องเป็น [ ... ]'); process.exit(1); }
const er = [], len = s => [...new Intl.Segmenter('th').segment(s)].length, seen = {};
const MAX = { pin: 12, title: 34, text: 150, left: 90, name: 24 };
const NEED = { news: ['y', 'm', 'text'], matter: ['on', 'pin', 'who', 'title', 'text', 'left'], crisis: ['on', 'pin', 'who', 'picture', 'title', 'text'], line: ['on', 'text'], title: ['on', 'name', 'text'], omen: ['on', 'text'], say: ['on', 'text'] }, SHORT = { omen: 90, say: 90 };
const kf = f.replace(/\.json$/, '-keys.json'), X = fs.existsSync(kf) && JSON.parse(fs.readFileSync(kf));
const KEYS = X ? { matter: X.MATTERS, crisis: X.CRISES, line: X.LINES, omen: X.OMENS, say: X.SAYS, title: Object.fromEntries(X.TITLES.map(k => [k, []])) } : { matter: R.MATTERS, crisis: { refugee: R.MATTERS.refugee }, line: R.LINES, title: Object.fromEntries(R.TITLES.map(k => [k, []])) };
const PIC = { story: c.story_pictures, big: c.big_events, room: c.rooms };
a.forEach((p, i) => {
  const e = m => er.push(`ข้อ ${i + 1} (${p?.type || '?'} ${p?.on || p?.m || ''}): ${m}`);
  if (!p || !NEED[p.type]) return e('type ต้องเป็น ' + Object.keys(NEED).join(' '));
  for (const k of NEED[p.type]) if (p[k] === undefined || p[k] === '') e('ไม่มี ' + k);
  if (p.choices || p.effects) e('ห้ามมี choices หรือ effects ผลทุกอย่างคิดจากกติกา');
  if (KEYS[p.type]) { const v = KEYS[p.type][p.on]; if (!v) e('เกมไม่มีเหตุ "' + p.on + '" ใช้ได้: ' + Object.keys(KEYS[p.type]).join(' ')); else { (seen[p.type] ||= new Set()).add(p.on); for (const k of ['title', 'text', 'left', 'pin']) for (const m of String(p[k] || '').matchAll(/\{(\w+)\}/g)) if (!v.includes(m[1])) e(`ไม่มีตัวแปร {${m[1]}} ใช้ได้: ${v.map(x => '{' + x + '}').join(' ') || 'ไม่มี'}`); } }
  if (p.type === 'news' && !(p.y >= 1351 && p.y <= 1370 && p.m >= 1 && p.m <= 12)) e('y ต้อง 1351-1370 และ m ต้อง 1-12');
  if (p.who && !c.faces.random_roles[p.who]) e('ไม่มีคนนี้ ' + p.who);
  if (p.expr && !c.faces.expressions.includes(p.expr)) e('ไม่มีสีหน้า ' + p.expr);
  if (p.picture) { const [g, k] = p.picture.split(':'); if (!PIC[g]?.[k]) e('ไม่มีภาพ ' + p.picture); }
  if (SHORT[p.type] && len(p.text || '') > SHORT[p.type]) e(`text ยาวเกิน ${SHORT[p.type]}`);
  if (p.want && !['เงิน', 'ยศ', 'เกียรติ', 'ความปลอดภัย'].includes(p.want)) e('ไม่มีความต้องการ ' + p.want);
  for (const k in MAX) if (p[k] && len(p[k]) > MAX[k]) e(`${k} ยาว ${len(p[k])} เกิน ${MAX[k]}`);
});
for (const t in KEYS) for (const k in KEYS[t]) if (!seen[t]?.has(k) && !(t === 'matter' && k === 'refugee')) er.push(`ยังไม่มีข้อความ ${t} "${k}"`);
console.log(er.length ? er.join('\n') + `\n\nผิด ${er.length} จุด` : `ผ่านทั้ง ${a.length} ข้อ`); process.exit(er.length ? 1 : 0);
