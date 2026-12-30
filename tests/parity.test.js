import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFortSuite, FORT_REFERENCE } from '../src/sim/verify-fort.js';
import { loadContentNode } from '../src/content/loader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

test('Task 6: 11-bot 500-round parity gate (--no-gen within +-15 pts of FORT.md) and --with-gen report', async () => {
  const bundle = await loadContentNode(REPO_ROOT);

  // รอบที่ 1: ปิด gen — เกณฑ์บังคับผ่านครบทั้ง 11 แบบ (±15 จุด)
  const round1 = await runFortSuite(500, { disableGen: true, bundle });
  console.log('\n[parity.test] รอบที่ 1 (ปิด gen, 500 รอบต่อแบบ):');
  console.table(round1.rows);

  for (let i = 0; i < FORT_REFERENCE.length; i++) {
    const ref = FORT_REFERENCE[i];
    const row = round1.rows[i];
    if (ref.exactZero) {
      assert.equal(row.ถึงป้อม, 0, `${ref.name} must reach fort 0% (got ${row.ถึงป้อม}%)`);
      assert.equal(row.ชนะปิดองก์, 0, `${ref.name} must win close battle 0% (got ${row.ชนะปิดองก์}%)`);
    } else {
      assert.ok(
        Math.abs(row['Δป้อม']) <= 15,
        `${ref.name} fort% out of +-15 range: got ${row.ถึงป้อม}% vs ref ${ref.fort}% (delta ${row['Δป้อม']})`,
      );
      assert.ok(
        Math.abs(row['Δชนะ']) <= 15,
        `${ref.name} closeWin% out of +-15 range: got ${row.ชนะปิดองก์}% vs ref ${ref.closeWin}% (delta ${row['Δชนะ']})`,
      );
    }
    // ไม่มีแบบไหนชนะศึกปิดองก์ 100%
    assert.ok(row.ชนะปิดองก์ < 100, `${ref.name} should not win 100% blindly`);
  }

  // รอบที่ 2: เปิด gen เมื่อ tier >= 2 — พิมพ์ตารางเปรียบเทียบแยก (ไม่ปรับเลขกลบ)
  const round2 = await runFortSuite(500, { disableGen: false, bundle });
  const compare = round2.rows.map((row, i) => ({
    แบบ: row.แบบ,
    ถึงป้อม: row.ถึงป้อม,
    'Δป้อม(vsรอบ1)': +(row.ถึงป้อม - round1.rows[i].ถึงป้อม).toFixed(1),
    ชนะปิดองก์: row.ชนะปิดองก์,
    'Δชนะ(vsรอบ1)': +(row.ชนะปิดองก์ - round1.rows[i].ชนะปิดองก์).toFixed(1),
    คน: row.คน,
    ตาย: row.ตาย,
    หนี: row.หนี,
  }));
  console.log('\n[parity.test] รอบที่ 2 (เปิด gen เมื่อ tier >= 2, 500 รอบต่อแบบ):');
  console.table(compare);
  assert.equal(round2.rows.length, 11);
});
