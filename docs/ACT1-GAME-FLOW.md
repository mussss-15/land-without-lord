# แผ่นดินไร้นาย — Game Flow ฉบับเดโม่ ค.ศ. 1351–1353 (อ้างอิงจากโค้ดจริง · Save Schema v5)

เอกสารนี้สรุปลำดับการทำงานจริงของเกมฉบับเดโม่ 12 ฤดู (ฤดูใบไม้ผลิ ค.ศ. 1351 ถึงฤดูหนาว ค.ศ. 1353) หลังอัปเกรดตาม **Demo Ship Blueprint v3** ตรงตามซอร์สโค้ดปัจจุบัน 100%

---

## 1. เส้นทางเข้าเกม การสร้างตัวละคร และการเซฟ (`Save Schema v5`)

ไฟล์หลัก: `src/main.js`, `src/ui/app.js`, `src/ui/settings.js`, `src/engine/state.js`

```mermaid
flowchart TD
    Boot["เปิดหน้าเว็บ (main.js)"] --> Load["โหลด content 5 ไฟล์ + ตรวจ IndexedDB backup"]
    Load --> CheckResume{"lwl-session-active-v1 = 1\nและมีเซฟยังไม่จบ?"}
    CheckResume -- "ใช่" --> Game["เข้า screen = 'game' ทันที\n(กู้คืนกลางโมดัล/กลางศึกได้)"]
    CheckResume -- "ไม่" --> Title["หน้าปกเต็มจอ (screen = 'title')"]
    Title -- "กด เล่นต่อ" --> Game
    Title -- "กด เริ่มเส้นทางใหม่" --> Creator["หน้าสร้างตัวละคร (screen = 'creator')\nZero Scroll-Reset + Sticky Footer"]
    Creator -- "กด รับตำแหน่งนายด่าน · ค.ศ. 1351" --> Init["createInitialState(seed, opts)\n+ startSeason(S)"]
    Init --> Intro["หน้าเกริ่นนำ (screen = 'intro')"]
    Intro -- "กด เข้าหมู่บ้าน" --> Game
    Game -- "ตั้งค่า -> กลับหน้าแรก" --> ClearFlag["เซฟ + ปิด session active"] --> Title
```

### กติกาการเซฟและ Migration (`Save Schema v5`)
- **คีย์เซฟ:** `localStorage['lwl-save-v2']` พร้อมสำรองคู่ลง IndexedDB (`lwl-save-db` / store `saves`)
- **Migration อัตโนมัติ:** รองรับเซฟเก่า `v1 / v2 / v3 / v4 → v5` โดยแปลง `home.men` เป็น `home.units` (`55% spear / 15% sword / 30% ranged / 0% cav`), เติม `claimedMissions`, `storyFlags`, `incidentQueue`, `firedIncidents`, `pendingWorldDispatches`, ตัวคูณ `firewoodMult/locustMult`, และฟิลด์ `activeBattle` ครบชุด
- **Invariants ใน `validateSave()`:** ห้ามมี `<svg` ปนในไฟล์เซฟ, `sum(home.units) === home.men` เสมอ, ทุก `storyFlags`/`incidentQueue`/`activeBattle` เป็น Plain Data 100% เพื่อรีเฟรชกลางการ์ดเฉลยหรือกลางศึก `ph = 2.5` ได้โดยไม่หักทรัพยากรซ้ำ

### ค่าเริ่มต้นตอนเริ่มเกม (`createInitialState`)
- **ตัวละครผู้เล่น:** เลือกแยก **เชื้อสาย** (`ฮั่นใต้ / ฮั่นเหนือ / เซ่อมู่ / มองโกล`), **เพศ** (`ชาย / หญิง`), **พื้นเพ** (`อดีตนายกองด่าน / บัณฑิตตกอับ / บุตรพ่อค้าคาราวาน / ลูกผู้ใหญ่บ้าน`), ชื่อตัวละคร, ชื่อหมู่บ้าน และความยาก (`normal` 1.0× / `easy` 0.8×)
- **เวลาและระดับ:** ปี `1351`, ฤดู `q = 0`, `done = 0`, `tier = 1` (ขั้นหมู่บ้าน), ยศ `r1` (นายด่าน), จุดยืน `independent` (ขุมกำลังอิสระ)
- **คนและกำลัง:** ชาวบ้าน `570`, แรงงาน `245`, ทหารประจำ `30` แยกเป็น `home.units = { spear: 20, sword: 0, ranged: 10, cav: 0 }`, การฝึก `vet = 0`, อาวุธ `arms = 0`
- **คลังและที่ดิน:** ข้าวชาวบ้าน `320` สือ, ข้าวยุ้งหลวง `340` สือ (จุ `500` สือ), เงิน `140` ตำลึง, ไม้ `500` ท่อน, เหล็ก `120` ชั่ง, ที่นา `3,300` หมู่

---

## 2. ระบบอีเวนท์ 3 เสาหลักแบบ Total War (12 ฤดู ค.ศ. 1351–1353)

ไฟล์หลัก: `src/engine/events.js`, `src/engine/incidents.js`, `src/engine/choices.js`, `src/engine/turn.js`

- **INV-PACING-1:** จำกัดหน้าต่างอัตโนมัติ (Auto-Popup) **ไม่เกิน 1 หน้าต่างหลักต่อฤดู** หากฤดูใดมี World Event Modal หรือ Incident เด้งแล้ว Story Dilemma ของฤดูนั้นจะตั้ง `deferred: true` ปักหมุดรอให้ผู้เล่นเปิดเองในเมือง และหาก World Event มี `minModalTier > S.tier` จะถูกย่อเป็น **ข่าวแผ่นดินจากทางหลวง (`pendingWorldDispatches`)** ในม้วนสรุปสิ้นฤดูโดยยังส่งผลเศรษฐกิจ/การเมืองครบ

| `t` | ฤดู/ปี | World Event (`minModalTier`) | Incident (`incidents.js`) | Story Dilemma (`choices.js` + `storyFlags`) |
|---|---|---|---|---|
| `0` | ผลิ 1351 | — | — | `yuan-corvee-1351` (หมายเกณฑ์ขุดแม่น้ำหวงเหอ → `storyFlags.corvee1351`) |
| `1` | ร้อน 1351 | `red-turban` (`minTier: 1`) | — | `refugee-wave-1351` (`deferred: true` → `storyFlags.refugee1351`) |
| `2` | ร่วง 1351 | — | `inc-bandit-tracks` (เตือนโจรบนสันเขา) | `yuan-tax-1351` (`deferred: true` — ส่วยข้าวครั้งแรก) |
| `3` | หนาว 1351 | — | — | `winter-hoarder` (เจ้าถิ่นกักตุนข้าวหน้าหนาว) |
| `4` | ผลิ 1352 | `haozhou` (`minTier: 2` → Dispatch เมื่อ `tier 1`) | `inc-huai-refugee-trade` (เงิน `+15` + เปิดทาง 5 หมู่บ้าน) | `rebel-first-contact` (`deferred: true` → `storyFlags.rebelContact`) |
| `5` | ร้อน 1352 | — | — | `refugee-wave-1352` (คลื่นผู้อพยพสงครามลุ่มหวย) + Optional `meng-ultimatum` (`storyFlags.mengDeal`) |
| `6` | ร่วง 1352 | — | `inc-camp-fever` (ไข้ป่าในเพิงฟาง 5% สูงสุด 25 คน หรือ +ใจ/+ชื่อเสียงถ้าสร้างบ้านครบ) | `autumn-levy-1352` (`deferred: true` — ส่วยหยวนหรือผ้าแดงตามจุดยืนจริง) |
| `7` | หนาว 1352 | — | `inc-bitter-blizzard` (`firewoodMult = 1.07` เฉพาะ `t=7` + ลดโจร 30%) | `rebel-shelter` (`deferred: true` — อ้างถึง `storyFlags.rebelContact`) |
| `8` | ผลิ 1353 | — | — | `court-patronage` (`yuan >= 55`) หรือ `soldiers-extort` (`yuan < 55`) + Optional `iron-caravan` |
| `9` | ร้อน 1353 | `zhang-rise` (`minTier: 2`) | `inc-locust-swarm` (`locustMult = 0.93` นอกคลอง / `0.96` คลองครบ เฉพาะ `t=9`; เข้า Dispatch หาก `zhang-rise` เปิด Modal แล้ว) | `refugee-wave-1353` (`deferred: true` พร้อมทางเลือก `veteran-deserters`) |
| `10` | ร่วง 1353 | — | `inc-border-tension` (สรุปท่าทีหยวน/ผ้าแดงจาก `storyFlags`) | `pre-climax-offer` (`deferred: true` — ข้อเสนอเสบียง/อาวุธก่อนหน้าหนาว) |
| `11` | หนาว 1353 | — | — | **ท้ายฤดู (เมื่อเป็นป้อม):** **`climax-two-envoys`** 4 ทางเลือกกลยุทธ์ (`side-yuan` / `pact-rebel` / `stall-both` / `stand-alone`) ซ่อนจำนวนศัตรูล่วงหน้า |

---

## 3. ระบบภารกิจ 2 สายคู่ขนาน (Dual-Track Missions)

ไฟล์หลัก: `src/engine/missions.js`, `src/ui/city-view.js`, `src/ui/panels.js`

- บนฉากเมืองแสดงชิปภารกิจหลัก (`#btn-mission-chip`) แตะแล้วข้ามไปแท็บ **การเมือง**
- แสดง 2 กล่องคู่กัน (รับรางวัลแบบ idempotent ผ่าน `S.local.claimedMissions`):
  1. **ภารกิจฐานที่มั่น (`settlement` — ไม่โดนยศ `r1` บัง):**
     - `m-survive-1351` (ปี 1351): ตั้งหลักปีแรกให้มั่นคง → ชื่อเสียง `+6`, ปกครอง `+1 XP`
     - `m-build-fort` (ปี 1352+, `tier < 2`): สถาปนาฐานที่มั่นเป็นขั้นป้อม (5 ข้อจาก `fortChecklist`, แสดงทันทีปี 1352 แม้ยังเป็น `r1`) → ชื่อเสียง `+8`, ใจชาวบ้าน `+6`
     - `m-hold-1353` (`tier >= 2`, ปี 1353): ยืนหยัดผ่านพายุปลายปี 1353
  2. **ภารกิจยศและบารมี (`career`):**
     - `m-clear-bandits` (ปี 1351): กวาดล้างรังโจรบนเขา → ชื่อเสียง `+5`, การศึก `+1 XP`
     - `m-rank-r2` (`rank === 'r1'`): ถวายฎีกาขอเป็นนายตำบล (ทางเลือกสายราชสำนัก — ข้ามได้หากเดินสายอิสระ) → คำสั่งหน้าหนาว `+1`, ปกครอง `+1 XP`
     - `m-rally-villages` (ปี 1352+): รวมใจหมู่บ้านรอบลุ่มน้ำอย่างน้อย 3/5 แห่ง → เงิน `+20` ตำลึง, ชื่อเสียง `+6`

---

## 4. ลำดับชั้น Overlay Priority Stack (7 ระดับ) และ Mobile Full-Bleed

ไฟล์หลัก: `src/ui/modals.js`, `css/game.css`

โมดัลทุกตัวใช้โครง 3 ชั้น (`.overlay-pic` + `.overlay-body` + sticky `.overlay-foot` พร้อม `env(safe-area-inset-bottom)`) และบนจอ `≤ 640px` แสดงเต็มขอบ `100dvh`:
1. `World Event Modal` (`S.events.activeModal`)
2. `Demo Finale / Game Over Modal` (`S.stats.over || S.done >= 12`)
3. `Choice Outcome Card จังหวะ 2` (`S.local.lastChoiceOutcome`)
4. `Incident Modal` (`getPendingIncident(S)` — ปุ่ม `รับทราบ` ปุ่มเดียว)
5. `Two-Envoys Climax Choice Modal` (`S.turnPhase === 'two-envoys'`)
6. `Season Report Modal` (`S.turnPhase === 'report'` — รวมรางวัลภารกิจและข่าวแผ่นดินจากทางหลวง)
7. `Active Story Dilemma จังหวะ 1` (`getActiveChoiceInstance(S)` ที่ `!deferred`)

---

## 5. ระบบยูนิต 4 สาย และหน้าศึก Action 1 / Action 2

ไฟล์หลัก: `src/engine/config.js`, `src/engine/economy.js`, `src/engine/battle.js`, `src/ui/panels.js`, `src/ui/war-view.js`

### 5.1 ทำเนียบยูนิต 4 สาย (เดโม่ล็อกเพดานที่ขั้น 3 — `INV-WAR-2`)
| สาย (`branchId`) | แถว | ขั้น 1 (ไร้อาวุธ/หมู่บ้าน) | ขั้น 2 (อาวุธ ≥ 60% / เตาเหล็ก) | ขั้น 3 (`barracks` / อำเภอ) | ต้นทุนและกติกาพิเศษ |
|---|---|---|---|---|---|
| `spear` (พลหอก) | หน้า (`0`) | `fork` ชาวบ้านถือสามง่าม | `bamboo` อาสาหอกไผ่ | `spear` พลหอกอำเภอ | ชนะกองม้า · แพ้พลดาบ |
| `sword` (พลดาบ) | หน้า (`0`) | `cleaver` คนครัวถือปังตอ | `militia` อาสาดาบ | `rattan` พลดาบโล่หวาย *(กันธนู, แพ้ไฟ)* | เกณฑ์อาสาเมื่อมี `smith` ใช้เหล็ก `1` ชั่ง/คน |
| `ranged` (พลยิง) | หลัง (`1`) | `sling` คนปาหิน | `hunter` พรานธนู | `archer` พลธนู *(ปลดเมื่อ `tier >= 3` + `barracks`)* | ยิงฟรีแถวหลัง · แพ้กองม้า |
| `cav` (กองม้า) | หน้า (`0`) | `donkey` คนขี่ลา (ปี 1351) | `scout` ม้าลาดตระเวน (ปี 1352+ & `smith`) | `light` ม้าเบา *(ปลดเมื่อ `tier >= 3` + `barracks`)* | ค่าม้า/อาน `+2` (ปี 1) / `+6` ตำลึง (ปี 2+), จำกัด `≤ 25%` ของทหารทั้งหมด · มี `cav >= 5` ขั้น `scout/light` เปิดข่าวกรอง `know = true` |

### 5.2 กติกาจัดทัพและหน้าศึกสองช่วง (`INV-WAR-1` & `INV-WAR-3`)
- **INV-WAR-1:** แต่ละแนว (`ซ้าย / กลาง / ขวา`) วางได้ **ไม่เกิน 1 สายแนวหน้า (`row: 0`) + 1 กองพลยิง (`row: 1`)** เพื่อให้ `War.Engine.front()` และ `War.Stage` แสดงสไปรต์แยกชัดเจนไม่ซ้อนทับ
- **INV-WAR-3:** `sliceUnitsForBattle(S.home.units, menAvail)` แบ่งกำลังตามยอดที่ลงศึกจริงโดยไม่นับซ้ำทหารเฝ้าหมู่บ้าน และ `settleBattle` หักทหารตายผ่าน `deductUnitsFromBattleResult(S, res.us)` ตรงตามสายยูนิตจริงของกองที่ตาย
- **Action 1 (`ph = 0`):** เลือก 3 Preset (`สมดุล / ตีปีกขวา / รับกลาง`), สลับสายแนวหน้าระหว่าง 2 แนวได้ใน 2 แตะ, ปรับคน `−/+` และเลือกคำสั่งรายแนว (`บุก / ตั้งรับ / ยิง`)
- **ช่วงปะทะแรก (`ph = 1`):** รันยก 1–2 พร้อมเซฟหลังจบทุกยก
- **Action 2 (`ph = 2` หลังจบยก 2):**
  - แสดงข่าวกรองสด (`#war-intel`: จำนวนศัตรูที่เหลือ + แนวโน้มคำสั่งรอบถัดไปรายแนวเสมอ)
  - ปรับคำสั่งรายแนว 3 แนว (`ซ้าย / กลาง / ขวา`) ได้อิสระ
  - ใช้ **กลศึก 1 ครั้งต่อศึก** (`availableTricks(S, ab)`): `ปลุกใจ (rally)`, `ธนูไฟ (fire)`, `แกล้งถอย (feint)`, `ม้าโอบหลัง (wrap)` และ `ซุ่มตี (ambush)` บนภูมิประเทศอำพราง พร้อมเลือกแนวเป้าหมาย (Auto-select แนวศัตรูหนาสุด)
  - เข้า `ph = 2.5` แบบ Reload-Safe (บันทึก `ab.ord`, `ab.p2Trick`, `ab.trickUsed` ก่อนรันยก 3–6)

---

## 6. หน้าจบเดโม่ ค.ศ. 1353 และฉายา

ไฟล์หลัก: `src/ui/modals.js`, `src/engine/turn.js`, `src/content/act1-extra.json`

- จบเด็ดขาดหลังฤดูหนาว 1353 (`done >= 12`) หรือเมื่อประชากร `< 250` (`collapsed`) โดยแสดงฉายา (รวม `independent-fort` สำหรับป้อมอิสระ), สรุป `storyFlags` ตลอด 3 ปี, การ์ดประกาศ **"รออัปเดตบทต่อไป (ค.ศ. 1354+)"**, ปุ่ม **`คัดลอกสรุปผลส่งฟีดแบ็ก`**, และปุ่ม **`เริ่มรอบใหม่ / กลับหน้าแรก`** (ไม่มีปุ่ม Sandbox บนเดโม่)
- **ระบบเสียงเพลงและบรรยากาศ:** คงเพลงประกอบ 7 เพลง (`audio/music/`) และเสียงบรรยากาศ 9 ไฟล์ (`audio/ambience/`, สูงสุด 3 ชั้น, `crowd.mp3` ปิดอยู่) พร้อม SFX `horn` เมื่อเปิดกลศึกใน Action 2 และเคารพ `prefers-reduced-motion`
