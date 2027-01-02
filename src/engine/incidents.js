// เสาหลักที่ 1 ของระบบอีเวนท์แบบ Total War: Local Incidents (เหตุการณ์เฉพาะถิ่น)
// เกิดตามไทม์ไลน์ 12 ฤดูของเดโม่ (ค.ศ. 1351–1353) มอบผลลัพธ์ (payload) ทันทีแบบ idempotent และแสดงปุ่ม "รับทราบ" ปุ่มเดียว
// ทุก picture และ speakerRole ตรวจตรงตาม game-kit/catalog.json และ Faces.gen

import { addLog, cut, R, trimJobs, uncoveredLand } from './economy.js';
import { foeCount } from './battle.js';
import { seasonIndex } from './state.js';

const N = x => R(x).toLocaleString('en');

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const INCIDENT_DEFS = Object.freeze({
  'inc-bandit-tracks': {
    id: 'inc-bandit-tracks',
    seasonT: 2, // ใบไม้ร่วง 1351
    picture: 'story:spyreport',
    speakerRole: 'headman',
    title: 'รอยเท้าโจรและควันไฟบนสันเขาใกล้ด่าน',
    condition: S => foeCount(S) >= 12 && !S.local.raided,
    apply(S) {
      const known = Boolean(S.local.campSeen || S.home.built.tower);
      const countText = known ? `ราว ${N(foeCount(S))} คน` : 'หลายสิบคน (ยังต้องส่งคนลาดตระเวนจึงจะรู้ยอดแน่ชัด)';
      const text = `คนหาฟืนวิ่งหน้าตั้งกลับเข้าหมู่บ้าน รายงานว่าพบรอยเท้าและคบไฟบนสันเขาหลายคืนติดกัน คาดว่าพวกโจรมีกำลัง${countText} และเตรียมลงมาปล้นปลายฤดูใบไม้ร่วงนี้`;
      const bullets = [
        { kind: 'warn', text: 'เตรียมรับศึกโจรปลายฤดูใบไม้ร่วงนี้ (สร้างรั้วไม้ เกณฑ์อาสา หรือฝึกทัพ)' },
        known
          ? { kind: 'good', text: `เรารู้ยอดข้าศึกแล้ว (${N(foeCount(S))} คน) สามารถชิงขึ้นเขาตีรังโจรได้ก่อน` }
          : { kind: 'warn', text: 'หากต้องการรู้จำนวนโจรแน่ชัด ให้ส่งคนลาดตระเวนหรือสร้างหอสังเกตการณ์' },
      ];
      addLog(S, 'choice', { text: 'คนหาฟืนแจ้งข่าวโจรรวมพลบนสันเขา เตรียมลงมาปล้นปลายใบไม้ร่วง' });
      return { text, bullets };
    },
  },

  'inc-huai-refugee-trade': {
    id: 'inc-huai-refugee-trade',
    seasonT: 4, // ใบไม้ผลิ 1352
    picture: 'story:caravan',
    speakerRole: 'caravan',
    title: 'พ่อค้าหนีศึกเปิดเส้นทางแลกเปลี่ยนรอบลุ่มน้ำหวย',
    condition: () => true,
    apply(S) {
      S.home.silver += 15;
      const text =
        'พ่อค้าคาราวานที่หนีไฟสงครามจากเมืองเหาโจวแวะมาเปิดตลาดแลกเปลี่ยนหน้าด่าน พร้อมนำข่าวจาก 5 หมู่บ้านใกล้เคียง (ไป๋หลิ่ว หวงถู่ ตลาดสี่แยก ท่าข้าม และป้อมตระกูลเมิ่ง) ที่ต่างกำลังมองหาผู้นำที่พึ่งพาได้';
      const bullets = [
        { kind: 'good', text: 'เก็บค่าคุ้มกันตลาดและค่าผ่านทางได้ +15 ตำลึง' },
        { kind: 'good', text: 'เปิดทางเชื่อมกับ 5 หมู่บ้านรอบข้างในแท็บ "ทัพ → หมู่บ้าน" เพื่อชวนเข้าร่วมหรือเข้ายึด' },
      ];
      addLog(S, 'choice', { text: 'พ่อค้าหนีศึกผ่านด่าน เก็บค่าผ่านทาง +15 ตำลึง และเปิดข่าวสาร 5 หมู่บ้านรอบลุ่มน้ำ' });
      return { text, bullets };
    },
  },

  'inc-camp-fever': {
    id: 'inc-camp-fever',
    seasonT: 6, // ใบไม้ร่วง 1352
    picture: 'big:plague',
    speakerRole: 'doctor',
    title: 'ไข้ป่าและโรคบิดระบาดตามเส้นทางผู้อพยพ',
    condition: () => true,
    apply(S) {
      if (S.home.tents > 0) {
        const loss = Math.max(5, Math.min(25, R(S.home.tents * 0.05)));
        const actual = Math.min(S.home.civ, loss);
        S.home.civ = Math.max(0, S.home.civ - actual);
        S.home.hands = Math.max(0, S.home.hands - R(actual * 0.45));
        S.home.tents = Math.max(0, S.home.tents - actual);
        S.stats.dead += actual;
        S.home.heart = cut(S.home.heart - 3, 0, 100);
        trimJobs(S);
        addLog(S, 'choice', { text: `ไข้ป่าระบาดในเพิงฟาง เสียราษฎร ${actual} คน` });
        return {
          text: `ฝนชุกต้นใบไม้ร่วงทำให้ไข้ป่าระบาดหนักในแนวเพิงฟางที่แออัด หมอยาประจำด่านเร่งต้มยาแจกแต่ยังไม่อาจยื้อชีวิตคนป่วยไว้ได้ทั้งหมด`,
          bullets: [
            { kind: 'bad', text: `คนในเพิงฟางป่วยตาย -${N(actual)} คน และใจชาวบ้านลดลง` },
            { kind: 'warn', text: 'รีบสั่ง "ปลูกบ้านให้คนอพยพ" เพื่อลดความแออัดก่อนหน้าหนาว' },
          ],
        };
      }
      S.home.heart = cut(S.home.heart + 5, 0, 100);
      S.home.fame = cut(S.home.fame + 4, 0, 100);
      addLog(S, 'choice', { text: 'หมู่บ้านรอดพ้นไข้ป่าระบาดเพราะจัดเรือนพักให้ผู้อพยพเรียบร้อยแล้ว' });
      return {
        text: 'ตำบลใกล้เคียงต่างเผชิญไข้ป่าระบาดตามเพิงพักผู้อพยพ แต่ในเขตของท่านไม่มีใครต้องนอนตากฝนในเพิงฟาง ชาวบ้านจึงปลอดภัยและสรรเสริญการดูแลของท่าน',
        bullets: [
          { kind: 'good', text: 'ไม่มีผู้เสียชีวิตจากโรคระบาดเพราะจัดการที่อยู่อาศัยได้ทันท่วงที' },
          { kind: 'good', text: 'ใจชาวบ้าน +5 และชื่อเสียง +4' },
        ],
      };
    },
  },

  'inc-bitter-blizzard': {
    id: 'inc-bitter-blizzard',
    seasonT: 7, // หนาว 1352
    picture: 'big:blizzard',
    speakerRole: 'headman',
    title: 'ลมหนาวจากเหนือพัดกระหน่ำลุ่มน้ำหวยเร็วกว่าทุกปี',
    condition: () => true,
    apply(S) {
      S.world.modifiers.firewoodMult = 1.07;
      S.world.modifiers.firewoodMultUntil = 7;
      const beforeFoes = S.local.foes || 0;
      const reducedFoes = beforeFoes > 0 ? R(beforeFoes * 0.3) : 0;
      S.local.foes = Math.max(0, beforeFoes - reducedFoes);
      addLog(S, 'choice', { text: 'ลมหนาวจัดปลายปี 1352 ต้องใช้ฟืนเพิ่ม 7% แต่โจรบนเขาแตกกระเจิงลงบางส่วน' });
      return {
        text: 'เกล็ดหิมะโปรยลงมาตั้งแต่ต้นเดือนสิบ ลมเหนือหนาวเหน็บกว่าปีก่อนมาก ชาวบ้านต้องสุมฟืนเพิ่มเพื่อผ่านฤดูหนาวนี้ แต่กองโจรบนเขาก็หนาวจนแตกกระเจิงไปส่วนหนึ่งเช่นกัน',
        bullets: [
          { kind: 'warn', text: 'ฤดูหนาวนี้ต้องใช้ฟืนเพิ่มขึ้น +7% จากปกติ (อัปเดตในตัวเลขคาดการณ์แล้ว)' },
          reducedFoes > 0
            ? { kind: 'good', text: `โจรที่ซุ่มตามเขาหนาวจนแตกหนีไปราว ${N(reducedFoes)} คน` }
            : { kind: 'good', text: 'กองโจรตามสันเขาชะงักการเคลื่อนไหวตลอดหน้าหนาวนี้' },
        ],
      };
    },
  },

  'inc-locust-swarm': {
    id: 'inc-locust-swarm',
    seasonT: 9, // ร้อน 1353
    picture: 'big:locust',
    speakerRole: 'headman',
    title: 'ฝูงตั๊กแตนลอยข้ามลุ่มน้ำมากัดกินนาฤดูร้อน',
    condition: () => true,
    apply(S) {
      const hasUncovered = uncoveredLand(S) > 0;
      const mult = hasUncovered ? 0.93 : 0.96;
      const dropPct = hasUncovered ? 7 : 4;
      S.world.modifiers.locustMult = mult;
      S.world.modifiers.locustMultUntil = 9;
      addLog(S, 'choice', { text: `ฝูงตั๊กแตนลงนาฤดูร้อน 1353 ผลผลิตข้าวฤดูนี้ลดลง ${dropPct}%` });
      return {
        text: hasUncovered
          ? 'ฝูงตั๊กแตนจากที่ราบลุ่มเหนือพัดผ่านลงมากัดกินต้นข้าว ชาวบ้านช่วยกันตีเกราะเคาะไม้ไล่ แต่นานอกแนวคลองยังเสียหายบางส่วน'
          : 'ฝูงตั๊กแตนบินข้ามท้องฟ้าจนมืดมิด แต่เพราะท่านลอกคลองชลประทานไว้ครอบคลุมจึงระบายน้ำขังช่วยไล่แมลง ลดความเสียหายลงได้กว่าครึ่ง',
        bullets: [
          { kind: hasUncovered ? 'bad' : 'warn', text: `ผลผลิตข้าวเฉพาะฤดูร้อนนี้ลดลง -${dropPct}% (สะท้อนในตัวเลขคาดการณ์ทันที)` },
          hasUncovered
            ? { kind: 'warn', text: 'ขยายคลองส่งน้ำช่วยลดความเสี่ยงทั้งภัยแล้งและศัตรูพืชในฤดูถัดไป' }
            : { kind: 'good', text: 'คลองส่งน้ำที่ขุดไว้ช่วยรักษาข้าวในนาไว้ได้เป็นส่วนใหญ่' },
        ],
      };
    },
  },

  'inc-border-tension': {
    id: 'inc-border-tension',
    seasonT: 10, // ใบไม้ร่วง 1353
    picture: 'story:omen',
    speakerRole: 'veteran',
    title: 'ม้าเร็วรายงาน: ทั้งทัพหยวนและกองผ้าแดงกำลังเคลื่อนประชิดชายแดน',
    condition: () => true,
    apply(S) {
      const flags = S.local.storyFlags || {};
      const yuanAff = R(S.factions?.yuan?.affinity ?? 50);
      const rebelAff = R(S.local?.rebelAffinity ?? 40);
      const bullets = [];
      if (yuanAff >= 58) {
        bullets.push({ kind: 'good', text: 'ราชสำนักหยวนยังมองท่านเป็นขุมกำลังที่เจรจาได้ หากยอมหนุนในหน้าหนาวนี้อาจส่งกำลังเสริมมาช่วย' });
      } else if (yuanAff < 35) {
        bullets.push({ kind: 'bad', text: 'ราชสำนักหยวนขึ้นบัญชีท่านเป็นผู้แข็งข้อ ระวังแรงกดดันจากทัพหลวงในหน้าหนาวนี้' });
      } else {
        bullets.push({ kind: 'warn', text: 'ราชสำนักหยวนกำลังจับตาดูท่าทีของท่านอย่างใกล้ชิด' });
      }

      if (rebelAff >= 58) {
        bullets.push({ kind: 'good', text: 'กลุ่มผ้าแดงจดจำไมตรีที่ผ่านมา หากจับมือกันอาจส่งกองหนุนมาช่วยตั้งรับ' });
      } else if (rebelAff < 35) {
        bullets.push({ kind: 'bad', text: 'ฝ่ายผ้าแดงไม่ไว้ใจท่านและอาจยกพลมาบีบเอาเสบียงปลายปีนี้' });
      } else {
        bullets.push({ kind: 'warn', text: 'ฝ่ายผ้าแดงยังรอดูว่าท่านจะเลือกยืนข้างใดในฤดูหนาวนี้' });
      }

      if (flags.rebelContact === 'friendly' || flags.rebelShelter === 'shelter') {
        bullets.push({ kind: 'warn', text: 'สายข่าวรายงานว่าไมตรีที่ท่านเคยให้กลุ่มผ้าแดงถูกรายงานไปถึงค่ายเหาโจวแล้ว' });
      } else if (flags.corvee1351 === 'full' || flags.courtPatronage === 'accept-patronage') {
        bullets.push({ kind: 'warn', text: 'ผู้แทนจากที่ว่าการมณฑลจดจำผลงานที่ท่านทำให้ราชสำนักไว้ในสมุดบัญชีแล้ว' });
      }
      bullets.push({ kind: 'warn', text: 'เตรียมข้าว ทหาร และกำแพงดินให้พร้อม — ท้ายฤดูหนาว 1353 ทูตทั้งสองฝ่ายจะมาถึงพร้อมกัน!' });

      addLog(S, 'choice', { text: 'ม้าเร็วเตือนพายุใหญ่ปลายปี 1353 ทั้งฝ่ายหยวนและผ้าแดงต่างเตรียมส่งทูตมาบีบให้เลือกทาง' });
      return {
        text: 'ม้าเร็วจากทางหลวงเข้ามารายงานหน้าห้องโถงว่า ทัพหลวงหยวนและกองผ้าแดงกำลังเร่งสะสมเสบียงก่อนเข้าฤดูหนาว คาดว่าปลายฤดูหนาวปี 1353 ทูตของทั้งสองฝ่ายจะมาถึงหน้าป้อมพร้อมกันเพื่อบีบให้ท่านตัดสินชะตา',
        bullets,
      };
    },
  },
});

export const INCIDENT_IDS = Object.freeze(Object.keys(INCIDENT_DEFS));

// เรียกใน startSeason(S) หลัง triggerSeasonEvent และก่อน enqueueSeasonChoices
export function enqueueSeasonIncidents(S) {
  S.local.incidentQueue ||= [];
  S.local.firedIncidents ||= {};

  const t = seasonIndex(S);
  // ล้าง incident เก่าที่เคยแสดงไปแล้วจากฤดูก่อน
  S.local.incidentQueue = S.local.incidentQueue.filter(item => item.seasonT === t && !item.shown);

  const triggered = [];
  for (const def of Object.values(INCIDENT_DEFS)) {
    if (def.seasonT !== t) continue;
    if (S.local.firedIncidents[def.id] !== undefined) continue;
    if (def.condition && !def.condition(S)) continue;

    // มอบ payload ทันทีและบันทึก firedIncidents แบบ idempotent (รีเฟรชไม่รันซ้ำ)
    S.local.firedIncidents[def.id] = t;
    const res = def.apply(S) || {};
    const speakerSeed = ((S.seed * 41) ^ (t * 23) ^ hashString(def.id)) & 0x7fffffff;
    // INV-PACING-1: หากฤดูนี้มี World Event Modal เด้งแล้ว ให้ส่งผล Incident ทันทีแล้วเข้าม้วนข่าวแทนการเด้งซ้อน 2 จอ
    const modalSlotTaken = Boolean(S.events?.activeModal);
    const instance = {
      instanceId: `${def.id}@${t}`,
      id: def.id,
      seasonT: t,
      shown: modalSlotTaken,
      title: res.title || def.title,
      text: res.text || '',
      picture: def.picture,
      speakerRole: def.speakerRole,
      speakerSeed,
      bullets: Array.isArray(res.bullets)
        ? res.bullets.map(b => ({ kind: b.kind || 'warn', text: String(b.text || '') }))
        : [],
    };
    if (modalSlotTaken) {
      S.local.pendingWorldDispatches ||= [];
      S.local.pendingWorldDispatches.push({
        id: def.id,
        y: S.year,
        m: 0,
        title: instance.title,
        text: instance.text,
      });
    } else {
      S.local.incidentQueue.push(instance);
    }
    triggered.push(instance);
  }
  return triggered;
}

export function getPendingIncident(S) {
  const q = S?.local?.incidentQueue;
  if (!Array.isArray(q) || q.length === 0) return null;
  return q.find(item => !item.shown) || null;
}

export function acknowledgeIncident(S, instanceId = null) {
  const q = S?.local?.incidentQueue;
  if (!Array.isArray(q)) return false;
  const item = instanceId ? q.find(x => x.instanceId === instanceId) : q.find(x => !x.shown);
  if (!item) return false;
  item.shown = true;
  S.local.incidentQueue = q.filter(x => !x.shown);
  return true;
}

// Static validator สำหรับตรวจ picture และ speakerRole เทียบ catalog.json
export function validateIncidentRegistry(catalog) {
  const issues = [];
  const validBig = new Set(Object.keys(catalog?.big_events || {}));
  const validStory = new Set(Object.keys(catalog?.story_pictures || {}));
  const validRoles = new Set(Object.keys(catalog?.faces?.random_roles || {}));

  for (const [id, def] of Object.entries(INCIDENT_DEFS)) {
    const [group, key] = String(def.picture || '').split(':');
    if (group === 'big' && !validBig.has(key)) {
      issues.push(`${id}: invalid big picture "${def.picture}"`);
    } else if (group === 'story' && !validStory.has(key)) {
      issues.push(`${id}: invalid story picture "${def.picture}"`);
    } else if (group !== 'big' && group !== 'story') {
      issues.push(`${id}: unsupported picture group "${def.picture}"`);
    }
    if (!validRoles.has(def.speakerRole)) {
      issues.push(`${id}: invalid speakerRole "${def.speakerRole}"`);
    }
  }
  return { ok: issues.length === 0, issues };
}
