# แผ่นดินไร้นาย: คู่มือสำหรับคน/AI ที่เขียนเกม

ยังไม่เคยอ่านอะไรเลย เริ่มที่ `START-HERE.md`

เปิดผ่านเว็บเซิร์ฟเวอร์ (`npx serve .`) ไม่ใช่ดับเบิลคลิก เพราะเสียงกับ `catalog.json` โหลดด้วย fetch
อ่าน `GAME.md` ก่อน (เกมคืออะไร กติกา ลำดับการสร้าง) ถ้าจะแต่งข้อความอ่าน `STORY.md`
`demo.js` `demo.css` คือหมู่บ้านหนึ่งปีที่เล่นได้จริง ใช้เป็นจุดเริ่มได้ ส่วน `app.js` `app.css` คือหน้าคลังภาพ ตัดทิ้งได้

## ไฟล์
| ไฟล์ | ให้อะไร |
|---|---|
| `js/scenes.js` | `Scenes` เมือง 8 ขั้น 4 ฤดู ห้อง สนามรบ เหตุการณ์ใหญ่ สภาพอากาศ |
| `js/faces.js` | `Faces` หน้าผู้เล่น ตัวละครเฉพาะ คนสุ่ม |
| `js/war.js` | `War` ทหาร 63 แบบ แผนที่ 8 ขั้น เครื่องคำนวณศึก ตัวเล่นภาพศึก |
| `js/rules.js` | `Rules` กติกาขั้นหมู่บ้านล้วนๆ ไม่แตะหน้าจอ ใช้ใน Node ได้ ค่าทั้งหมดอยู่ใน `C` กับ `BUILD` |
| `content/village.json` | ข้อความทั้งหมดของขั้นหมู่บ้าน |
| `content/fort.json` | ข้อความขั้นป้อม 96 ชิ้น ยังไม่ได้ต่อเข้าเกม รายชื่อเหตุกับตัวแปรอยู่ใน `fort-keys.json` |
| `content/events.json` | อีเวนท์ใหญ่ 12 ตัว ยังไม่ได้ต่อเข้าเกม |
| `design/*-sim.js` | เครื่องทดสอบตัวเลขสามเครื่อง รันใน Node **ไม่ใช่โค้ดเกม ห้ามยกไปใช้ตรงๆ** |
| `js/ui.js` | `UI` ไอคอน ธง ภาพเหตุการณ์ ฉากจบ ตรา โลโก้ คนจิ๋ว |
| `js/sound.js` | `Sound` เพลงและเสียง |
| `ui.css` `ui/` `fonts/` | กรอบ ปุ่ม ม้วนฎีกา ตัวหนังสือ |
| `app/` `manifest.webmanifest` | ไอคอนแอป ไอคอนแท็บ ปกตอนแชร์ลิงก์ |
| `catalog.json` | รหัสทุกชิ้นที่มีจริง **รหัสที่ไม่อยู่ในนี้คือไม่มี** |

## เรียกใช้
```js
Scenes.city(3,'winter',{state:{granary:'site'}})   // .svg .hot(จุดกดตึก) ผืน 390x480
Scenes.city(1,'autumn',{state:{wall:'none'},add:[[232,366,'smith'],[32,384,'lookout']]})   // หมู่บ้านก่อนมีรั้ว + วางของเพิ่มเอง
Scenes.room('court3')  Scenes.event('flood')  Scenes.overlay('snow')
Faces.draw(Faces.player({face:'hans-f',look:'r3',expr:'angry'}))
Faces.draw(Faces.gen('vanguard',seed,{expr:'happy'}).face)
UI.icon('gold',28)  UI.event('bribe',เพศผู้เล่น)  UI.ending('emperor','f')   // 'm' ชาย 'f' หญิง
UI.tutorial('orders')
UI.flag('zhu',เฟรม0ถึง3,158)  UI.flag({shape:'rect',pattern:'border',a:'#2f7a55',b:'#edc766',ch:'李'})  UI.badge('yuan',64)
UI.stamp('approve')  UI.seal('李王')  UI.rank('l5')  UI.logo(88)  UI.screen('title')
UI.person('official',{pose:'point',face:'angry',item:'scroll'})
Sound.unlock()                       // เรียกในปุ่มแรกที่ผู้เล่นกด ไม่งั้นเบราว์เซอร์บล็อกเสียง
Sound.music('city')  Sound.sfx('stamp')  Sound.ambient('rain')  Sound.set('music',.5)
```
ทุกฟังก์ชันภาพคืนข้อความ SVG ใส่ด้วย `innerHTML` ได้ ขอรหัสที่ไม่มีจาก `UI` จะ error พร้อมบอกชื่อ
ข้อความจากผู้เล่น (ชื่อ) ต้องใส่ด้วย `textContent` เท่านั้น

## วงรอบกติกา
```js
let S=Rules.start(seed)
Rules.matters(S)                 // เรื่องค้าง [{on,hot,v,fix}] คิดใหม่จาก S ทุกครั้ง
Rules.setJob(S,'farm',220)       // ของฟรี: setJob, S.tax, S.send, S.draft
Rules.build(S,'canal')           // ใช้คำสั่ง คืน '' ถ้าสำเร็จ คืนข้อความไทยถ้าไม่ได้
Rules.admit(S,120,false)         // วิกฤต ต้องสั่งก่อนจบฤดู
const rep=Rules.endSeason(S)
if(Rules.raidDue(S)){ /* War.Engine.start({army:Rules.army(S,[15,15,15]),foe:Rules.foe(S,'raid'),...}) */ Rules.settle(S,'raid',War.Engine.result(B)) }
```
เซฟคือ `JSON.stringify(S)` ตรงๆ

## คลาสใน ui.css
`g-panel` (+`wood dark red iron`) `g-scroll` `g-card` `g-plate` `g-ribbon` `g-board` `g-tip` `g-bubble`
`g-btn` (+`danger gold paper dark`) `g-tab` `g-slot` (+`on rare top lock`) `g-bar` (+`red green gold blue violet` ใส่ `style="--v:60%"`)
`g-check` `g-radio` `g-toggle` `g-range` `g-divider` `g-loader` และ `g-stamped` ไว้กระแทกตรา

## เพลงใช้ตอนไหน
title หน้าเปิด, city เมือง, winter เมืองหน้าหนาว, court ที่ว่าการ, map แผนที่, battle ศึกทั่วไป, boss ด่านใหญ่, feast งานเลี้ยง, glory จบดี, sorrow จบร้าย

## กติกาห้ามแหก
1. อย่าวาดภาพใหม่จากศูนย์ ถ้าขาดฉาก ให้ประกอบจาก `UI.person` กับชิ้นใน `Scenes.kit` วิธีวาดอยู่ใน `DRAWING.md` ของชุดต้นฉบับ
2. สีเส้น #1c1612 เงาขวา ไม่ไล่สี ฟอนต์หัวข้อ Trirong ข้อความ Sarabun
3. ปุ่มสูงอย่างน้อย 44px ทุกจอต้องใช้ได้ที่กว้าง 360px
4. เซฟเก็บแค่ค่ากับรหัส ห้ามเก็บ SVG คนสุ่มเก็บ `{role, seed}` และห้ามสลับลำดับใน `faces.js` หลังปล่อยเกม
5. วาดธงโบก 4 เฟรม สลับทุก ~190ms และหยุดเมื่อผู้เล่นตั้งลดการเคลื่อนไหว

ฟอนต์เป็นสัญญาอนุญาต OFL ต้องแนบไฟล์ใน `fonts/OFL-*.txt` ไปด้วย
