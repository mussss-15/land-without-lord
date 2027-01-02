// เอนจินอีเวนท์ทางเลือก (Choice Events) — Plain-Data-Only (INV-2), Deterministic & Idempotent (INV-3), Zero Soft-Lock (INV-5)
// ทุก picture และ speakerRole อ้างอิงตรงตาม game-kit/catalog.json และ Faces.gen (INV-1)

import { C, FACTION_NAMES, FORT } from './config.js';
import { addLog, cut, people, R, syncUnitsToMen, trimJobs } from './economy.js';
import { getPendingIncident } from './incidents.js';
import { addPlayerXp, canDeclareIndependence, recordMilestone, setPlayerStance } from './player.js';
import { mulberry32 } from './rng.js';
import { createDefaultDutyState, seasonIndex } from './state.js';

const N = x => R(x).toLocaleString('en');

function setFlag(S, key, val) {
  S.local.storyFlags ||= {};
  S.local.storyFlags[key] = val;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function choiceRng(S, instanceId, optionId) {
  const seed = ((S.seed * 7919) ^ (S.done * 2654435761) ^ hashString(`${instanceId}|${optionId}`)) >>> 0;
  return mulberry32(seed || 1);
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function applyBothBooksCheck(S) {
  if (
    S.local.rebelDue > 0 &&
    S.local.sentQuota > S.local.quotaDue * 0.5 &&
    S.local.sentR > S.local.rebelDue * 0.5
  ) {
    S.factions.yuan.affinity = Math.min(S.factions.yuan.affinity, FORT.bothCap);
    S.local.rebelAffinity = Math.min(S.local.rebelAffinity, FORT.bothCap);
    S.stats.usedTwoBooks = true;
    return true;
  }
  return false;
}

export const CHOICE_DEFS = Object.freeze({
  'refugee-wave': {
    id: 'refugee-wave',
    category: 'crisis',
    mandatory: true,
    defaultOptionId: 'close-gate',
    picture: 'big:refugee',
    speakerRole: 'starving',
    pinLabel: 'คนอพยพ',
    pinIcon: 'people',
    pinPos: [195, 396],
    buildParams(S) {
      return { crowd: Math.max(20, R(S.local.crowd || 300)) };
    },
    title: (_S, p) => `คลื่นผู้อพยพราว ${N(p.crowd)} คนมาถึงหน้าด่าน`,
    text: (S, p) =>
      S.year === 1351
        ? `ข่าวศึกและน้ำท่วมทำชาวบ้านลุ่มน้ำแตกตื่น ฝูงคนอพยพราว ${N(p.crowd)} คนหอบลูกจูงหลานมาหยุดขอพักพิงอยู่หน้าประตูหมู่บ้าน ท่านจะสั่งการเช่นไร`
        : `ไฟสงครามลามหนักกว่าปีก่อน ผู้อพยพหนีตายราว ${N(p.crowd)} คนมารออยู่หน้าประตู หวังพึ่งข้าวและกำแพงของท่าน`,
    options(S, p) {
      const crowd = p.crowd;
      const porridgeCost = cut(R(crowd * 0.1), 25, 60);
      return [
        {
          id: 'open-all',
          label: 'เปิดประตูรับทั้งหมด',
          tone: 'bold',
          costText: 'ไม่เสียทรัพยากรทันที',
          hint: 'ได้แรงงานและใจชาวบ้านเต็มที่ แต่ต้องแบกปากท้องและสร้างบ้านให้ทันก่อนหน้าหนาว',
          disabledReason: () => '',
          resolve(state, rng) {
            const n = crowd;
            const handsGain = R(n * (C.refugeeNormalHands + (rng() - 0.5) * 0.04));
            state.home.civ += n;
            state.home.hands += handsGain;
            state.home.tents += n;
            state.local.refused = 0;
            state.local.foes = 0;
            state.local.strong = false;
            state.home.heart = cut(state.home.heart + 9, 0, 100);
            state.home.fame = cut(state.home.fame + 12, 0, 100);
            state.crisis = null;
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'admit', { n, no: 0, foes: 0 });
            return {
              summary: 'ท่านสั่งเปิดประตูรับผู้อพยพทุกคนเข้ามาตั้งเพิงพักภายในเขตหมู่บ้าน เสียงร้องไห้เปลี่ยนเป็นเสียงขอบคุณทั่วลาน',
              bullets: [
                { kind: 'good', text: `ได้ราษฎรเพิ่ม +${N(n)} คน (เป็นแรงงาน +${N(handsGain)} คน)` },
                { kind: 'warn', text: `ต้องสร้างที่พักเพิ่มสำหรับคนในเพิง +${N(n)} คน ก่อนฤดูหนาว` },
                { kind: 'good', text: 'ใจชาวบ้านและชื่อเสียงในแถบนี้สูงขึ้นอย่างชัดเจน' },
              ],
            };
          },
        },
        {
          id: 'admit-fit',
          label: 'คัดรับเฉพาะครัวเรือนที่พอลงนาไหว',
          tone: 'cautious',
          costText: 'ไม่เสียทรัพยากรทันที',
          hint: 'ได้แรงงานสัดส่วนสูงและประหยัดข้าวกว่า แต่ชาวบ้านอาจมองว่าใจจืดและคนที่ถูกกันออกอาจหนีขึ้นเขา',
          disabledReason: () => '',
          resolve(state, rng) {
            const ratio = 0.48 + rng() * 0.12;
            const n = R(crowd * ratio);
            const no = Math.max(0, crowd - n);
            const handsGain = R(n * C.refugeeStrongHands);
            const foes = R(no * C.refugeeStrongFoeRate);
            state.home.civ += n;
            state.home.hands += handsGain;
            state.home.tents += n;
            state.local.refused = no;
            state.local.foes += foes;
            state.local.strong = true;
            state.home.heart = cut(state.home.heart - 4, 0, 100);
            state.home.fame = cut(state.home.fame + 5, 0, 100);
            state.crisis = null;
            addPlayerXp(state, 'admin', 1);
            addLog(state, 'admit', { n, no, foes });
            return {
              summary: 'ท่านให้คัดเฉพาะครัวเรือนที่ยังมีเรี่ยวแรงทำนาและก่อสร้าง ส่วนที่เหลือจำต้องเดินหน้าต่อไปตามทางหลวง',
              bullets: [
                { kind: 'good', text: `รับเข้าเมือง +${N(n)} คน (ได้แรงงานแข็งแรง +${N(handsGain)} คน)` },
                { kind: 'warn', text: `ต้องดูแลคนในเพิงชั่วคราว +${N(n)} คน` },
                { kind: 'bad', text: `ปฏิเสธ ${N(no)} คน — ราว ${N(foes)} คนหนีขึ้นเขาไปสมทบโจร และใจชาวบ้านลดลงเล็กน้อย` },
              ],
            };
          },
        },
        {
          id: 'porridge-camp',
          label: 'ตั้งโรงทานแจกข้าวหน้าประตูแล้วให้เดินทางต่อ',
          tone: 'cautious',
          costText: `จ่ายข้าว ${N(porridgeCost)} สือ`,
          hint: 'ไม่เพิ่มภาระปากท้องยาว ช่วยลดคนที่สิ้นหวังหันไปเป็นโจร และรักษาชื่อเสียงของด่านไว้ได้',
          disabledReason: state => (state.home.store < porridgeCost ? `ข้าวยุ้งหลวงไม่พอ (ต้องใช้ ${N(porridgeCost)} สือ)` : ''),
          resolve(state, rng) {
            state.home.store = Math.max(0, state.home.store - porridgeCost);
            state.stats.given += porridgeCost;
            const stay = R(crowd * (0.08 + rng() * 0.05));
            const handsGain = R(stay * 0.65);
            const movedOn = Math.max(0, crowd - stay);
            const foes = R(movedOn * 0.05);
            state.home.civ += stay;
            state.home.hands += handsGain;
            state.home.tents += stay;
            state.local.refused = movedOn;
            state.local.foes += foes;
            state.local.strong = false;
            state.home.heart = cut(state.home.heart + 4, 0, 100);
            state.home.fame = cut(state.home.fame + 8, 0, 100);
            state.crisis = null;
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'admit', { n: stay, no: movedOn, foes });
            return {
              summary: 'หม้อข้าวต้มร้อนๆ หน้าประตูช่วยให้ฝูงชนสงบลง ส่วนใหญ่รับเสบียงแล้วเดินทางต่อ มีช่างและครอบครัวหนุ่มสาวจำนวนหนึ่งขออยู่รับใช้',
              bullets: [
                { kind: 'warn', text: `จ่ายข้าวยุ้งหลวง -${N(porridgeCost)} สือ ตั้งโรงทาน` },
                { kind: 'good', text: `มีผู้อาสาขออยู่ช่วยงาน +${N(stay)} คน (แรงงาน +${N(handsGain)} คน)` },
                { kind: 'good', text: `ใจชาวบ้านและชื่อเสียงดีขึ้น มีคนแปรพักตร์ไปเป็นโจรเพียงราว ${N(foes)} คน` },
              ],
            };
          },
        },
        {
          id: 'close-gate',
          label: 'ปิดประตูไม่รับเข้าหมู่บ้าน',
          tone: 'cold',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ประหยัดข้าวและที่อยู่เต็มร้อย แต่ชาวบ้านจะรู้สึกสะเทือนใจและคนจำนวนมากจะขึ้นเขาไปเป็นโจร',
          disabledReason: () => '',
          resolve(state) {
            const foes = R(crowd * C.refugeeNormalFoeRate);
            state.local.refused = crowd;
            state.local.foes += foes;
            state.local.strong = false;
            state.home.heart = cut(state.home.heart - 7, 0, 100);
            state.home.fame = cut(state.home.fame - 4, 0, 100);
            state.crisis = null;
            addLog(state, 'refuse', { n: 0, no: crowd, foes });
            return {
              summary: 'ท่านสั่งลงกลอนประตูแน่น เสียงวิงวอนเงียบหายไปก่อนพลบค่ำ แต่รุ่งเช้ามีข่าวว่าคนหนุ่มหลายคนหันหน้าขึ้นเขารังโจร',
              bullets: [
                { kind: 'warn', text: 'ไม่มีภาระปากท้องหรือเพิงพักเพิ่ม' },
                { kind: 'bad', text: `ผู้ถูกปฏิเสธราว ${N(foes)} คนหนีขึ้นเขาไปสมทบกองโจร` },
                { kind: 'bad', text: 'ใจชาวบ้านและชื่อเสียงลดลง' },
              ],
            };
          },
        },
      ];
    },
  },

  'yuan-corvee': {
    id: 'yuan-corvee',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'refuse',
    picture: 'story:tax',
    speakerRole: 'darughachi',
    pinLabel: 'หมายเกณฑ์',
    pinIcon: 'edict',
    pinPos: [195, 224],
    buildParams(S) {
      const draftDue = Math.max(10, R(S.local.draftDue || C.draft));
      const half = Math.max(5, R(draftDue * 0.5));
      const bribeCost = cut(R(draftDue * 1.8), 35, 70);
      return { draftDue, half, bribeCost };
    },
    title: () => 'ขุนนางหยวนถือหมายเกณฑ์แรงงานขุดแม่น้ำ',
    text: (_S, p) =>
      `เจ้าพนักงานจากอำเภอนำตราราชสำนักมาปักหน้าลาน เรียกเกณฑ์ชายฉกรรจ์ ${N(p.draftDue)} คนไปขุดลอกแม่น้ำหวงเหอและซ่อมเขื่อนจนถึงต้นฤดูหนาว`,
    options(S, p) {
      return [
        {
          id: 'full',
          label: 'ส่งแรงงานครบตามหมายหลวง',
          tone: 'cautious',
          costText: `ส่งชายฉกรรจ์ ${N(p.draftDue)} คน`,
          hint: 'ราชสำนักพอใจและนับว่าทำตามหมายเกณฑ์ครบ แต่ชาวบ้านจะทุกข์ใจและบางส่วนอาจบาดเจ็บล้มตายระหว่างงาน',
          disabledReason: state => (state.home.civ < p.draftDue || state.home.hands < p.draftDue ? 'แรงงานในหมู่บ้านไม่พอส่งครบ' : ''),
          resolve(state) {
            const pplBefore = people(state);
            const n = p.draftDue;
            state.home.civ -= n;
            state.home.hands = Math.max(0, state.home.hands - n);
            state.home.away += n;
            trimJobs(state);
            state.local.sentDraft = n;
            state.local.draft = n;
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'full';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 8, 0, 100);
            const heartDrop = state.year === 1351 ? n / 4 : (n / Math.max(1, pplBefore)) * FORT.draftHeart;
            state.home.heart = cut(state.home.heart - heartDrop, 0, 100);
            addLog(state, 'draft', { n });
            return {
              summary: 'ขบวนแรงงานออกเดินทางพร้อมขุนนางหยวน เสียงร้องไห้ของครอบครัวดังระงม แต่เจ้าพนักงานลงบันทึกความภักดีไว้เรียบร้อย',
              bullets: [
                { kind: 'warn', text: `ส่งชายฉกรรจ์ไปงานหลวง -${N(n)} คน (ผู้รอดชีวิตจะกลับมาในฤดูหนาว)` },
                { kind: 'good', text: 'ราชสำนักหยวนพอใจและผ่านเงื่อนไขหมายเกณฑ์ปีนี้' },
                { kind: 'bad', text: 'ใจชาวบ้านหดหู่ลง' },
              ],
            };
          },
        },
        {
          id: 'bribe_half',
          label: 'ยัดสินบนขุนนางขอลดยอดครึ่งหนึ่ง',
          tone: 'bold',
          costText: `จ่ายเงิน ${N(p.bribeCost)} ตำลึง · ส่งคน ${N(p.half)} คน`,
          hint: 'รักษาแรงงานไว้ทำนาได้ครึ่งหนึ่งและยังถือว่าผ่านหมายเกณฑ์ แต่ต้องควักเงินคลังอุดปากเจ้าพนักงาน',
          disabledReason: state =>
            state.home.silver < p.bribeCost
              ? `เงินไม่พอ (ต้องใช้ ${N(p.bribeCost)} ตำลึง)`
              : state.home.civ < p.half || state.home.hands < p.half
                ? 'แรงงานไม่พอ'
                : '',
          resolve(state) {
            const pplBefore = people(state);
            const n = p.half;
            state.home.silver = Math.max(0, state.home.silver - p.bribeCost);
            state.home.civ -= n;
            state.home.hands = Math.max(0, state.home.hands - n);
            state.home.away += n;
            trimJobs(state);
            state.local.sentDraft = p.draftDue;
            state.local.draft = n;
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'bribe_half';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 4, 0, 100);
            const heartDrop = (state.year === 1351 ? n / 4 : (n / Math.max(1, pplBefore)) * FORT.draftHeart) * 0.7;
            state.home.heart = cut(state.home.heart - heartDrop, 0, 100);
            addPlayerXp(state, 'trade', 1);
            addLog(state, 'draft', { n });
            return {
              summary: 'เจ้าพนักงานชั่งถุงเงินในมือแล้วพยักหน้า ลงบัญชีให้ว่าหมู่บ้านส่งคนครบตามจำนวน แม้จะพาคนไปเพียงครึ่งเดียว',
              bullets: [
                { kind: 'warn', text: `จ่ายเงินสินบน -${N(p.bribeCost)} ตำลึง และส่งแรงงาน -${N(n)} คน` },
                { kind: 'good', text: 'บัญชีทางอำเภอลงว่าผ่านหมายเกณฑ์ครบ ช่วยรักษาแรงงานทำนาไว้ได้' },
              ],
            };
          },
        },
        {
          id: 'pad_weak',
          label: 'ส่งคนอ่อนแรงปนไปเพื่อลดยอดจริง',
          tone: 'risk',
          costText: `ส่งคน ${N(p.half)} คน`,
          hint: 'ไม่ต้องจ่ายเงินสินบนและรักษาแรงงานหนุ่มไว้ได้ แต่เสี่ยงถูกเจ้าพนักงานจับพิรุธได้กลางทาง',
          disabledReason: state => (state.home.civ < p.half ? 'ประชากรไม่พอ' : ''),
          resolve(state, rng) {
            const n = p.half;
            const handsLoss = Math.min(state.home.hands, R(n * 0.4));
            state.home.civ -= n;
            state.home.hands = Math.max(0, state.home.hands - handsLoss);
            state.home.away += n;
            trimJobs(state);
            state.local.sentDraft = n;
            state.local.draft = n;
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'pad_weak';
            const caught = rng() < 0.38;
            if (caught) {
              state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 10, 0, 100);
              state.home.fame = cut(state.home.fame - 4, 0, 100);
            } else {
              state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 2, 0, 100);
            }
            addLog(state, 'draft', { n });
            return {
              summary: caught
                ? 'เจ้าพนักงานตรวจแถวกลางทางแล้วจับได้ว่าคนไม่ครบและไม่แข็งแรง จึงเขียนฎีกาตำหนิส่งกลับที่ว่าการอำเภอ'
                : 'เจ้าพนักงานเร่งเดินทางไม่ทันตรวจละเอียด แรงงานหนุ่มส่วนใหญ่จึงยังอยู่ทำนาที่หมู่บ้านได้',
              bullets: [
                { kind: 'warn', text: `ส่งคนไปงานหลวง -${N(n)} คน (เสียแรงงานจริงเพียง -${N(handsLoss)} คน)` },
                caught
                  ? { kind: 'bad', text: 'ถูกจับพิรุธได้ ราชสำนักหยวนไม่พอใจและชื่อเสียงลดลง' }
                  : { kind: 'good', text: 'รอดพ้นการตรวจไปได้โดยไม่เสียเงินสินบน' },
              ],
            };
          },
        },
        {
          id: 'refuse',
          label: 'อ้างโจรชุกชุม ปฏิเสธไม่ส่งคน',
          tone: 'bold',
          costText: 'ไม่เสียคนและเงิน',
          hint: 'รักษาแรงงานไว้ได้ครบและได้ใจชาวบ้าน แต่ราชสำนักหยวนจะขุ่นเคืองอย่างหนัก',
          disabledReason: () => '',
          resolve(state) {
            state.local.sentDraft = 0;
            state.local.draft = 0;
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'refuse';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 12, 0, 100);
            state.home.heart = cut(state.home.heart + 5, 0, 100);
            if (state.factions.yuan.affinity < 32 && state.player.stance === 'independent') {
              setPlayerStance(state, 'defiant');
            }
            addLog(state, 'choice', { text: 'อ้างโจรชุกชุม ปฏิเสธหมายเกณฑ์แรงงานขุดแม่น้ำของราชสำนัก' });
            return {
              summary: 'ท่านยืนกรานต่อหน้าเจ้าพนักงานว่าชายฉกรรจ์ต้องอยู่เฝ้าด่านรับมือโจร ขุนนางหยวนสะบัดแขนเสื้อกลับไปพร้อมคำขู่',
              bullets: [
                { kind: 'good', text: 'ไม่เสียแรงงาน ชาวบ้านโล่งใจและศรัทธาท่านมากขึ้น' },
                { kind: 'bad', text: 'ความสัมพันธ์กับราชสำนักหยวนลดลงมาก และไม่ผ่านเงื่อนไขหมายเกณฑ์ปีนี้' },
              ],
            };
          },
        },
      ];
    },
  },

  'yuan-tax-envoy': {
    id: 'yuan-tax-envoy',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'refuse',
    picture: 'story:tax',
    speakerRole: 'envoy',
    pinLabel: 'ส่วยหลวง',
    pinIcon: 'edict',
    pinPos: [195, 224],
    buildParams(S) {
      const quotaDue = Math.max(40, R(S.local.quotaDue || C.quota));
      const halfRice = Math.max(20, R(quotaDue * 0.5));
      const silverComp = cut(R(quotaDue * 0.35), 40, 140);
      return { quotaDue, halfRice, silverComp };
    },
    title: () => 'ขบวนเก็บส่วยข้าวหลวงประจำปีมาถึงหน้ายุ้ง',
    text: (_S, p) =>
      `เกวียนเปล่าจากที่ว่าการอำเภอมาจอดเรียงหน้าประตู ขุนนางคลังแจ้งยอดส่วยข้าวหลวงประจำปี ${N(p.quotaDue)} สือ ให้เร่งตวงส่งเข้าคลังหลวง`,
    options(_S, p) {
      return [
        {
          id: 'full',
          label: 'ตวงข้าวส่วยหลวงส่งครบตามยอด',
          tone: 'cautious',
          costText: `ส่งข้าว ${N(p.quotaDue)} สือ`,
          hint: 'ราชสำนักพอใจและผ่านเกณฑ์ส่วยประจำปี แต่ข้าวยุ้งหลวงจะพร่องลงอย่างมาก',
          disabledReason: state => (state.home.store < p.quotaDue ? `ข้าวยุ้งหลวงไม่พอ (ต้องใช้ ${N(p.quotaDue)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.quotaDue);
            state.local.sentQuota = p.quotaDue;
            state.local.send = p.quotaDue;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'full';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 10, 0, 100);
            if (state.local.rebelUnlocked) {
              state.local.rebelAffinity = cut(state.local.rebelAffinity - 6, 0, 100);
            }
            const twoBooks = applyBothBooksCheck(state);
            addLog(state, 'quota-full', { n: p.quotaDue, miss: 0 });
            return {
              summary: 'เกวียนหลวงบรรทุกข้าวเต็มคันล้อเคลื่อนออกจากหมู่บ้าน ขุนนางคลังประทับตรารับรองยอดส่วยครบถ้วน',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวยุ้งหลวงออก -${N(p.quotaDue)} สือ` },
                { kind: 'good', text: 'ราชสำนักหยวนพึงพอใจ และผ่านเงื่อนไขส่วยข้าวปีนี้' },
                ...(twoBooks ? [{ kind: 'bad', text: 'ทั้งสองฝ่ายรู้ข่าวว่าท่านส่งของให้สองทาง ความไว้ใจจึงชะงักลง' }] : []),
              ],
            };
          },
        },
        {
          id: 'silver_comp',
          label: 'ส่งข้าวครึ่งหนึ่งและจ่ายเงินชดเชยส่วนต่าง',
          tone: 'bold',
          costText: `ส่งข้าว ${N(p.halfRice)} สือ · เงิน ${N(p.silverComp)} ตำลึง`,
          hint: 'รักษาข้าวไว้เลี้ยงทหารในป้อมได้ครึ่งหนึ่งและยังนับว่าชำระส่วยครบ แต่ต้องใช้เงินคลังจำนวนมาก',
          disabledReason: state =>
            state.home.store < p.halfRice
              ? `ข้าวยุ้งหลวงไม่พอ (${N(p.halfRice)} สือ)`
              : state.home.silver < p.silverComp
                ? `เงินไม่พอ (${N(p.silverComp)} ตำลึง)`
                : '',
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.halfRice);
            state.home.silver = Math.max(0, state.home.silver - p.silverComp);
            state.local.sentQuota = p.quotaDue;
            state.local.send = p.halfRice;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'silver_comp';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 6, 0, 100);
            addPlayerXp(state, 'trade', 1);
            const twoBooks = applyBothBooksCheck(state);
            addLog(state, 'quota-full', { n: p.halfRice, miss: 0 });
            return {
              summary: 'ขุนนางคลังพอใจกับเงินแท่งชดเชยที่พกพาง่ายกว่าข้าวสาร ยอมประทับตรารับยอดส่วยปีนี้ให้ครบถ้วน',
              bullets: [
                { kind: 'warn', text: `ส่งข้าว -${N(p.halfRice)} สือ และจ่ายเงินชดเชย -${N(p.silverComp)} ตำลึง` },
                { kind: 'good', text: 'เก็บข้าวไว้เลี้ยงทัพได้ครึ่งหนึ่ง และยังผ่านเงื่อนไขส่วยหลวง' },
                ...(twoBooks ? [{ kind: 'bad', text: 'ทั้งสองฝ่ายเริ่มระแวงว่าท่านเหยียบเรือสองแคม' }] : []),
              ],
            };
          },
        },
        {
          id: 'drought_cut',
          label: 'อ้างนาแล้งและโจรปล้น ขอผ่อนส่งครึ่งเดียว',
          tone: 'cautious',
          costText: `ส่งข้าว ${N(p.halfRice)} สือ`,
          hint: 'ลดภาระข้าวได้ครึ่งหนึ่ง แต่ราชสำนักจะไม่พอใจและถือว่าปีนี้ส่งส่วยไม่ครบ',
          disabledReason: state => (state.home.store < p.halfRice ? `ข้าวยุ้งหลวงไม่พอ (${N(p.halfRice)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.halfRice);
            state.local.sentQuota = p.halfRice;
            state.local.send = p.halfRice;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'drought_cut';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 8, 0, 100);
            addLog(state, 'quota-short', { n: p.halfRice, miss: Math.max(0, p.quotaDue - p.halfRice) });
            return {
              summary: 'ขุนนางคลังทำหน้าบึ้งตึงแต่จำต้องขนข้าวครึ่งยอดกลับไป พร้อมขีดเส้นแดงไว้ข้างชื่อหมู่บ้านในสมุดบัญชี',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวออก -${N(p.halfRice)} สือ (ขาดจากยอดอีก ${N(p.quotaDue - p.halfRice)} สือ)` },
                { kind: 'bad', text: 'ความสัมพันธ์กับราชสำนักหยวนลดลง' },
              ],
            };
          },
        },
        {
          id: 'refuse',
          label: 'ปิดประตูงดส่งส่วยปีนี้',
          tone: 'risk',
          costText: 'ไม่เสียข้าวและเงิน',
          hint: 'รักษาข้าวไว้ได้เต็มยุ้งและได้ใจชาวบ้าน แต่ราชสำนักจะโกรธจัดและอาจส่งกองหาเสบียงมาปราบ',
          disabledReason: () => '',
          resolve(state) {
            state.local.sentQuota = 0;
            state.local.send = 0;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'refuse';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 22, 0, 100);
            state.home.heart = cut(state.home.heart + 4, 0, 100);
            if (state.factions.yuan.affinity < 30) {
              setPlayerStance(state, 'defiant');
            }
            addLog(state, 'quota-short', { n: 0, miss: p.quotaDue });
            return {
              summary: 'ท่านสั่งปิดประตูยุ้งหลวงแน่นหนา ขบวนเกวียนหยวนต้องกลับมือเปล่าพร้อมคำประกาศกร้าวว่าจะรายงานขึ้นเบื้องบน',
              bullets: [
                { kind: 'good', text: 'ไม่เสียข้าวแม้แต่เมล็ดเดียว ชาวบ้านพากันสรรเสริญความกล้า' },
                { kind: 'bad', text: 'ราชสำนักหยวนขุ่นเคืองอย่างหนัก ระวังกองหาเสบียงหลวงในฤดูใบไม้ผลิหน้า' },
              ],
            };
          },
        },
      ];
    },
  },

  'rebel-grain-ask': {
    id: 'rebel-grain-ask',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'polite_no',
    picture: 'story:bribe',
    speakerRole: 'brigand',
    pinLabel: 'สารผ้าแดง',
    pinIcon: 'talk',
    pinPos: [166, 220],
    buildParams(S) {
      const rebelDue = Math.max(40, R(S.local.rebelDue || people(S) * FORT.rebelAsk));
      const halfRebel = Math.max(20, R(rebelDue * 0.5));
      return { rebelDue, halfRebel, isOverlord: S.diplomacy.lord === 'rebel' };
    },
    title: (_S, p) => (p.isOverlord ? 'กองส่งกำลังฝ่ายผ้าแดงมาทวงส่วยประจำปี' : 'ผู้ส่งสารผ้าแดงมาขอแบ่งเสบียง'),
    text: (_S, p) =>
      p.isOverlord
        ? `นายกองโพกผ้าแดงนำคนมารอหน้าประตู ทวงยอดข้าวส่งบำรุงทัพ ${N(p.rebelDue)} สือ ตามข้อตกลงฐานะเมืองขึ้น`
        : `หัวหน้ากองผ้าแดงแถบเหาโจวส่งคนมาเจรจา ขอแบ่งข้าว ${N(p.rebelDue)} สือ แลกกับการไม่รบกวนเส้นทางและไร่นาของท่าน`,
    options(_S, p) {
      return [
        {
          id: 'full',
          label: p.isOverlord ? 'ส่งส่วยข้าวให้ครบตามข้อตกลง' : 'ส่งข้าวให้ครบเพื่อซื้อความสงบ',
          tone: 'cautious',
          costText: `ส่งข้าว ${N(p.rebelDue)} สือ`,
          hint: 'รักษาไมตรีไม่รุกรานกับกลุ่มผ้าแดง แต่หากสายสืบหยวนรู้เข้าจะระแวงว่าเราสมรู้ร่วมคิด',
          disabledReason: state => (state.home.store < p.rebelDue ? `ข้าวยุ้งหลวงไม่พอ (${N(p.rebelDue)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.rebelDue);
            state.local.sentR = p.rebelDue;
            state.local.sendR = p.rebelDue;
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'full';
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 18, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 14, 0, 100);
            const twoBooks = applyBothBooksCheck(state);
            addLog(state, 'rebel-sent', { n: p.rebelDue });
            return {
              summary: 'คนของฝ่ายผ้าแดงขนข้าวออกไปอย่างสงบ พร้อมรับปากจะไม่ล่วงล้ำหมู่บ้านในแถบนี้',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวออกจากยุ้งหลวง -${N(p.rebelDue)} สือ` },
                { kind: 'good', text: 'กลุ่มผ้าแดงมีท่าทีเป็นมิตรและไม่รบกวนพื้นที่' },
                { kind: 'bad', text: 'ข่าวรั่วถึงหูทางการ ทำให้ราชสำนักหยวนระแวงท่านมากขึ้น' },
                ...(twoBooks ? [{ kind: 'bad', text: 'การส่งข้าวให้ทั้งสองฝ่ายทำให้ความไว้ใจของทั้งคู่ชะงัก' }] : []),
              ],
            };
          },
        },
        {
          id: 'trade_iron',
          label: 'ขอแลกข้าวครึ่งหนึ่งกับเหล็กและอาวุธ',
          tone: 'bold',
          costText: `ส่งข้าว ${N(p.halfRebel)} สือ`,
          hint: 'วางตัวเป็นคู่ค้าอิสระ ไม่ยอมส่งให้เปล่า และได้เหล็กหรืออาวุธกลับมาเติมคลัง',
          disabledReason: state => (state.home.store < p.halfRebel ? `ข้าวยุ้งหลวงไม่พอ (${N(p.halfRebel)} สือ)` : ''),
          resolve(state, rng) {
            state.home.store = Math.max(0, state.home.store - p.halfRebel);
            state.local.sentR = p.halfRebel;
            state.local.sendR = p.halfRebel;
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'trade_iron';
            const ironGain = randInt(rng, 35, 55);
            const armsGain = randInt(rng, 8, 14);
            state.home.iron += ironGain;
            state.home.arms += armsGain;
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 6, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 6, 0, 100);
            addPlayerXp(state, 'trade', 1);
            const twoBooks = applyBothBooksCheck(state);
            addLog(state, 'choice', { text: `แลกข้าว ${N(p.halfRebel)} สือกับฝ่ายผ้าแดง ได้เหล็ก ${ironGain} ชั่งและอาวุธ ${armsGain} ชุด` });
            return {
              summary: 'ท่านยืนยันเจรจาแบบเสมอภาค ฝ่ายผ้าแดงจึงยอมนำเหล็กดิบและอาวุธที่ยึดมาได้มาแลกกับข้าวครึ่งยอด',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวออก -${N(p.halfRebel)} สือ` },
                { kind: 'good', text: `ได้เหล็กเพิ่ม +${N(ironGain)} ชั่ง และอาวุธ +${N(armsGain)} ชุด` },
                { kind: 'good', text: 'คงศักดิ์ศรีขุมกำลังอิสระโดยไม่แตกหักกับฝ่ายผ้าแดง' },
                ...(twoBooks ? [{ kind: 'bad', text: 'การค้าขายสองหน้าทำให้ทั้งสองฝ่ายเริ่มจับตาดูท่าน' }] : []),
              ],
            };
          },
        },
        {
          id: 'polite_no',
          label: 'ปฏิเสธโดยสุภาพ อ้างเสบียงพอกินแค่ในด่าน',
          tone: 'cautious',
          costText: 'ไม่เสียข้าว',
          hint: 'รักษาข้าวไว้เต็มยุ้งและคงความเป็นกลาง แต่ฝ่ายผ้าแดงจะไม่พอใจ',
          disabledReason: () => '',
          resolve(state) {
            state.local.sentR = 0;
            state.local.sendR = 0;
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'polite_no';
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 14, 0, 100);
            addLog(state, 'rebel-short', { n: p.rebelDue, set: 0 });
            return {
              summary: 'ผู้ส่งสารพยักหน้ารับคำอย่างเย็นชา ก่อนเตือนทิ้งท้ายว่าฤดูใบไม้ผลิหน้ากองหาเสบียงอาจผ่านมาแถวนี้อีก',
              bullets: [
                { kind: 'good', text: 'ไม่เสียข้าวยุ้งหลวงและคงความเป็นอิสระ' },
                { kind: 'bad', text: 'ท่าทีของฝ่ายผ้าแดงเย็นชาลงอย่างชัดเจน' },
              ],
            };
          },
        },
        {
          id: 'expel',
          label: 'ขับไล่ผู้ส่งสารออกนอกเขตทันที',
          tone: 'risk',
          costText: 'ไม่เสียข้าว',
          hint: 'ประกาศชัดว่าไม่ยอมให้คนผ้าแดงเหยียบเขต ราชสำนักพอใจขึ้น แต่ผ้าแดงจะหมายหัวเราเป็นศัตรู',
          disabledReason: () => '',
          resolve(state) {
            state.local.sentR = 0;
            state.local.sendR = 0;
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'expel';
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 24, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 6, 0, 100);
            state.home.fame = cut(state.home.fame + 4, 0, 100);
            addLog(state, 'choice', { text: 'ขับไล่ผู้ส่งสารฝ่ายผ้าแดงพ้นเขตแดน' });
            return {
              summary: 'ทหารประจำด่านชักอาวุธไล่ผู้ส่งสารออกไปพ้นแนวรั้ว ชาวบ้านเห็นความเด็ดขาดแต่ทุกคนต่างรู้ว่าศึกกับผ้าแดงใกล้เข้ามาแล้ว',
              bullets: [
                { kind: 'good', text: 'ชื่อเสียงเพิ่มขึ้น และราชสำนักหยวนมองท่านดีขึ้น' },
                { kind: 'bad', text: 'ฝ่ายผ้าแดงโกรธแค้นและจะส่งกองหาเสบียงมาโจมตีได้ง่ายขึ้น' },
              ],
            };
          },
        },
      ];
    },
  },

  'rebel-shelter': {
    id: 'rebel-shelter',
    category: 'local',
    mandatory: false,
    defaultOptionId: 'drive-away',
    picture: 'story:spyreport',
    speakerRole: 'brigand',
    pinLabel: 'คนหนีทัพ',
    pinIcon: 'spy',
    pinPos: [132, 260],
    buildParams() {
      return { riceShelter: 35, riceSell: 25 };
    },
    title: () => 'กลุ่มผ้าแดงหนีทัพหลวงมาขอซ่อนตัวกลางลมหนาว',
    text: S => {
      const contact = S.local?.storyFlags?.rebelContact;
      const prefix =
        contact === 'friendly'
          ? 'นายกองผ้าแดงที่เคยเจรจาไมตรีเมื่อต้นปีพาคนบาดเจ็บสิบกว่าคนฝ่าหิมะมาเคาะประตูหลังด่าน '
          : contact === 'warn-off'
            ? 'แม้ต้นปีท่านจะเคยกันเขตไม่ให้ผ้าแดงล่วงล้ำ แต่ค่ำนี้มีชายโพกผ้าแดงบาดเจ็บสิบกว่าคนหนีการไล่ล่าของทัพหลวงมาแอบอยู่ชายป่า '
            : 'ยามค่ำกลางลมหนาวมีชายฉกรรจ์โพกผ้าแดงสิบกว่าคนบาดเจ็บหนีการไล่ล่าของทหารหลวงมาหลบอยู่ชายป่า ';
      return `${prefix}พวกเขาขอข้าวและที่ซ่อนตัวสักสองคืน แลกกับข่าวความเคลื่อนไหวและถุงเงิน`;
    },
    options(_S, p) {
      return [
        {
          id: 'shelter',
          label: 'ให้ที่หลบซ่อนและแบ่งเสบียงแลกข่าว',
          tone: 'bold',
          costText: `จ่ายข้าว ${N(p.riceShelter)} สือ`,
          hint: 'ผูกน้ำใจกับกลุ่มผ้าแดงและได้ข่าวหรือของตอบแทน แต่หากเรื่องรั่วราชสำนักจะเพ่งเล็ง',
          disabledReason: state => (state.home.store < p.riceShelter ? `ข้าวยุ้งหลวงไม่พอ (${N(p.riceShelter)} สือ)` : ''),
          resolve(state, rng) {
            state.home.store = Math.max(0, state.home.store - p.riceShelter);
            const silverGift = randInt(rng, 20, 40);
            state.home.silver += silverGift;
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 12, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 8, 0, 100);
            state.home.fame = cut(state.home.fame + 3, 0, 100);
            setFlag(state, 'rebelShelter', 'shelter');
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'choice', { text: 'ให้ที่พักพิงแก่คนผ้าแดงที่หนีทัพหลวง ได้เงินตอบแทนและไมตรี' });
            return {
              summary: 'พวกเขาลอบออกจากหมู่บ้านก่อนรุ่งสาง ทิ้งถุงเงินและข่าวเส้นทางเสบียงไว้ให้เป็นการตอบแทน',
              bullets: [
                { kind: 'warn', text: `แบ่งข้าวยุ้งหลวง -${N(p.riceShelter)} สือ` },
                { kind: 'good', text: `ได้เงินตอบแทน +${N(silverGift)} ตำลึง และฝ่ายผ้าแดงมีไมตรีต่อท่านมากขึ้น` },
                { kind: 'bad', text: 'มีความเสี่ยงต่อสายตาราชสำนักหยวน' },
              ],
            };
          },
        },
        {
          id: 'sell-outside',
          label: 'แอบขายเสบียงให้แต่นอกเขตหมู่บ้าน',
          tone: 'cautious',
          costText: `จ่ายข้าว ${N(p.riceSell)} สือ`,
          hint: 'ได้เงินเข้าคลังโดยไม่พาคนนอกเข้าเขตด่าน ลดความเสี่ยงทั้งสองฝ่าย',
          disabledReason: state => (state.home.store < p.riceSell ? `ข้าวยุ้งหลวงไม่พอ (${N(p.riceSell)} สือ)` : ''),
          resolve(state, rng) {
            state.home.store = Math.max(0, state.home.store - p.riceSell);
            const gain = randInt(rng, 35, 50);
            state.home.silver += gain;
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 5, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 3, 0, 100);
            setFlag(state, 'rebelShelter', 'sell-outside');
            addPlayerXp(state, 'trade', 1);
            addLog(state, 'choice', { text: `ขายข้าวให้กลุ่มผ้าแดงนอกเขตด่าน ได้เงิน ${gain} ตำลึง` });
            return {
              summary: 'การซื้อขายจบลงเงียบๆ ที่ชายป่า ไม่มีใครก้าวข้ามประตูหมู่บ้านเข้ามาแม้แต่คนเดียว',
              bullets: [
                { kind: 'warn', text: `ขายข้าวยุ้งหลวง -${N(p.riceSell)} สือ` },
                { kind: 'good', text: `ได้เงินเข้าคลัง +${N(gain)} ตำลึง` },
              ],
            };
          },
        },
        {
          id: 'drive-away',
          label: 'ไล่ออกไปให้พ้นเขต ไม่ยุ่งเกี่ยวด้วย',
          tone: 'cautious',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ปลอดภัยจากทัพหลวงและชาวบ้านอุ่นใจ แต่ฝ่ายผ้าแดงจะขุ่นเคืองเล็กน้อย',
          disabledReason: () => '',
          resolve(state) {
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 8, 0, 100);
            state.home.heart = cut(state.home.heart + 2, 0, 100);
            setFlag(state, 'rebelShelter', 'drive-away');
            addLog(state, 'choice', { text: 'ขับไล่กลุ่มผ้าแดงที่ขอซ่อนตัวออกไปพ้นเขตด่าน' });
            return {
              summary: 'ท่านสั่งให้ทหารเฝ้าคบเพลิงยืนคุมเชิง กลุ่มคนเหล่านั้นจึงล่าถอยหายไปในความมืดโดยไม่ปะทะกัน',
              bullets: [
                { kind: 'good', text: 'หมู่บ้านสงบปลอดภัย ชาวบ้านอุ่นใจขึ้น' },
                { kind: 'bad', text: 'ฝ่ายผ้าแดงไม่พอใจเล็กน้อย' },
              ],
            };
          },
        },
        {
          id: 'hand-over',
          label: 'จับตัวส่งที่ว่าการหยวนเอาความชอบ',
          tone: 'risk',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ได้ความชอบและรางวัลจากทางการหยวน แต่จะสร้างความแค้นฝังลึกกับฝ่ายผ้าแดง',
          disabledReason: () => '',
          resolve(state, rng) {
            const reward = randInt(rng, 25, 45);
            state.home.silver += reward;
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 12, 0, 100);
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 18, 0, 100);
            setFlag(state, 'rebelShelter', 'hand-over');
            addPlayerXp(state, 'war', 1);
            addLog(state, 'choice', { text: `จับกลุ่มผ้าแดงส่งทางการหยวน ได้รางวัล ${reward} ตำลึง` });
            return {
              summary: 'ทหารด่านเข้าล้อมจับได้ขณะพวกเขาบาดเจ็บ ขุนนางอำเภอส่งเงินรางวัลกลับมาพร้อมคำชมเชย',
              bullets: [
                { kind: 'good', text: `ได้เงินรางวัลจากทางการ +${N(reward)} ตำลึง และราชสำนักหยวนพอใจมาก` },
                { kind: 'bad', text: 'ฝ่ายผ้าแดงแค้นเคืองหนักขึ้นอย่างมาก' },
              ],
            };
          },
        },
      ];
    },
  },

  'iron-caravan': {
    id: 'iron-caravan',
    category: 'local',
    mandatory: false,
    defaultOptionId: 'toll-iron',
    picture: 'story:caravan',
    speakerRole: 'caravan',
    pinLabel: 'คาราวานเหล็ก',
    pinIcon: 'trade',
    pinPos: [262, 346],
    buildParams() {
      return { buyCost: 55 };
    },
    title: () => 'คาราวานเกลือและช่างตีเหล็กหนีศึกผ่านมา',
    text: () =>
      'ขบวนเกวียนพ่อค้าจากตะวันออกบรรทุกเหล็กดิบและเครื่องมือช่างหนีโจรมาหยุดพักหน้าด่าน พวกเขาต้องการที่พักปลอดภัยและอาจยอมขายเหล็กหรือฝากช่างไว้ช่วยงาน',
    options(_S, p) {
      return [
        {
          id: 'buy-and-host',
          label: 'เปิดตลาดรับซื้อเหล็กและชวนช่างพักตั้งรกราก',
          tone: 'bold',
          costText: `จ่ายเงิน ${N(p.buyCost)} ตำลึง`,
          hint: 'ได้เหล็กก้อนใหญ่ ช่างฝีมือเพิ่ม และชื่อเสียงการค้าดีขึ้น',
          disabledReason: state => (state.home.silver < p.buyCost ? `เงินไม่พอ (ต้องใช้ ${N(p.buyCost)} ตำลึง)` : ''),
          resolve(state, rng) {
            state.home.silver = Math.max(0, state.home.silver - p.buyCost);
            const ironGain = randInt(rng, 70, 95);
            const civGain = randInt(rng, 12, 20);
            state.home.iron += ironGain;
            state.home.civ += civGain;
            state.home.hands += Math.max(8, R(civGain * 0.8));
            state.home.fame = cut(state.home.fame + 4, 0, 100);
            addPlayerXp(state, 'trade', 1);
            addLog(state, 'choice', { text: `รับซื้อเหล็ก ${ironGain} ชั่งและชวนช่างคาราวานตั้งรกราก` });
            return {
              summary: 'พ่อค้ายอมขายเหล็กในราคาถูกกว่าตลาดอำเภอ แถมครอบครัวลูกมือช่างตัดสินใจขออยู่ทำมาหากินใต้กำแพงของท่าน',
              bullets: [
                { kind: 'warn', text: `จ่ายเงิน -${N(p.buyCost)} ตำลึง` },
                { kind: 'good', text: `ได้เหล็กเพิ่ม +${N(ironGain)} ชั่ง และได้ช่าง/ชาวบ้านเพิ่ม +${N(civGain)} คน` },
                { kind: 'good', text: 'ชื่อเสียงย่านการค้าดีขึ้น' },
              ],
            };
          },
        },
        {
          id: 'toll-iron',
          label: 'เก็บค่าคุ้มครองผ่านทางเป็นเหล็กดิบ',
          tone: 'cautious',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ได้เหล็กเติมคลังฟรีตามธรรมเนียมด่านโดยไม่แตกหักกับพ่อค้า',
          disabledReason: () => '',
          resolve(state, rng) {
            const ironGain = randInt(rng, 30, 45);
            state.home.iron += ironGain;
            state.home.heart = cut(state.home.heart - 1, 0, 100);
            addLog(state, 'choice', { text: `เก็บค่าผ่านทางคาราวาน ได้เหล็ก ${ironGain} ชั่ง` });
            return {
              summary: 'พ่อค้ายอมยกแท่งเหล็กให้เป็นค่าผ่านด่านแลกกับการส่งทหารเดินคุ้มกันพ้นแนวป่า',
              bullets: [{ kind: 'good', text: `ได้เหล็กเข้าคลัง +${N(ironGain)} ชั่ง โดยไม่ต้องจ่ายเงิน` }],
            };
          },
        },
        {
          id: 'seize-goods',
          label: 'อ้างกฎอัยการศึก ยึดสินค้าเข้าคลังทั้งหมด',
          tone: 'risk',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ได้เหล็กและเงินจำนวนมากทันที แต่เสียชื่อเสียงหนักและพ่อค้าอาจไปจ้างโจรมาล้างแค้น',
          disabledReason: () => '',
          resolve(state, rng) {
            const ironGain = randInt(rng, 95, 125);
            const silverGain = randInt(rng, 25, 45);
            state.home.iron += ironGain;
            state.home.silver += silverGain;
            state.home.fame = cut(state.home.fame - 10, 0, 100);
            state.home.heart = cut(state.home.heart - 7, 0, 100);
            state.local.foes += 18;
            addLog(state, 'choice', { text: `ยึดสินค้าคาราวาน ได้เหล็ก ${ironGain} ชั่งและเงิน ${silverGain} ตำลึง` });
            return {
              summary: 'ทหารด่านยึดเกวียนเหล็กเข้าคลังทั้งหมด ข่าวลือแพร่สะพัดอย่างรวดเร็วว่าด่านนี้รีดไถไม่ต่างจากโจร',
              bullets: [
                { kind: 'good', text: `ยึดเหล็กได้ +${N(ironGain)} ชั่ง และเงิน +${N(silverGain)} ตำลึง` },
                { kind: 'bad', text: 'ชื่อเสียงและใจชาวบ้านร่วงหนัก และโจรแถบนี้คึกคักขึ้น' },
              ],
            };
          },
        },
      ];
    },
  },

  'soldiers-extort': {
    id: 'soldiers-extort',
    category: 'politics',
    mandatory: false,
    defaultOptionId: 'follow-edict',
    picture: 'story:trial',
    speakerRole: 'guard',
    pinLabel: 'พิพาททหารหลวง',
    pinIcon: 'alert',
    pinPos: [120, 326],
    buildParams() {
      return { hushCost: 30 };
    },
    title: () => 'ทหารหลวงผ่านมาข่มขู่รีดไถชาวบ้าน',
    text: () =>
      'หมู่ทหารลาดตระเวนของทางการแวะพักแล้วถือโอกาสริบหมูไก่และทำร้ายชาวบ้านในตลาด ชาวบ้านพากันมาร้องเรียนต่อหน้าท่าน ส่วนนายหมู่ทหารอ้างอาญาสิทธิ์ของราชสำนัก',
    options(_S, p) {
      return [
        {
          id: 'protect-civ',
          label: 'ออกหน้าปกป้องชาวบ้าน สั่งปลดอาวุธแล้วไล่ออกนอกเขต',
          tone: 'bold',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ชาวบ้านจะศรัทธาเต็มร้อยและชื่อเสียงดังทั่วตำบล แต่ราชสำนักหยวนจะมองว่าเราเริ่มแข็งข้อ',
          disabledReason: () => '',
          resolve(state) {
            state.home.heart = cut(state.home.heart + 10, 0, 100);
            state.home.fame = cut(state.home.fame + 6, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 10, 0, 100);
            if (state.factions.yuan.affinity < 42 && state.player.stance === 'independent') {
              setPlayerStance(state, 'defiant');
            }
            addPlayerXp(state, 'war', 1);
            addLog(state, 'choice', { text: 'ออกหน้าปกป้องชาวบ้านและขับไล่ทหารหลวงที่รีดไถพ้นเขต' });
            return {
              summary: 'ท่านยืนขวางกลางตลาดสั่งคืนของทุกชิ้นให้ชาวบ้าน ทหารหลวงจำต้องถอยไปเพราะคนน้อยกว่า แต่ประกาศอาฆาตไว้ก่อนจาก',
              bullets: [
                { kind: 'good', text: 'ใจชาวบ้านและชื่อเสียงพุ่งสูงขึ้นอย่างมาก' },
                { kind: 'bad', text: 'ราชสำนักหยวนไม่พอใจและเริ่มระแวงว่าท่านแข็งข้อ' },
              ],
            };
          },
        },
        {
          id: 'hush-money',
          label: 'ควักเงินคลังชดเชยให้ทั้งสองฝ่ายเพื่อจบเรื่องเงียบๆ',
          tone: 'cautious',
          costText: `จ่ายเงิน ${N(p.hushCost)} ตำลึง`,
          hint: 'รักษาหน้าได้ทั้งสองทางโดยไม่เปิดศึกกับทางการ แต่เสียเงินคลัง',
          disabledReason: state => (state.home.silver < p.hushCost ? `เงินไม่พอ (${N(p.hushCost)} ตำลึง)` : ''),
          resolve(state) {
            state.home.silver = Math.max(0, state.home.silver - p.hushCost);
            state.home.heart = cut(state.home.heart + 3, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 2, 0, 100);
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'choice', { text: `จ่ายเงิน ${p.hushCost} ตำลึงไกล่เกลี่ยข้อพิพาททหารหลวงกับชาวบ้าน` });
            return {
              summary: 'เงินช่วยระงับโทสะของนายหมู่ทหารและชดเชยความเสียหายให้แม่ค้า เรื่องราวจึงสงบลงได้โดยไม่มีเลือดตกยางออก',
              bullets: [
                { kind: 'warn', text: `จ่ายเงินไกล่เกลี่ย -${N(p.hushCost)} ตำลึง` },
                { kind: 'good', text: 'รักษาความสงบได้ทั้งใจชาวบ้านและความสัมพันธ์กับทางการ' },
              ],
            };
          },
        },
        {
          id: 'follow-edict',
          label: 'ปล่อยผ่านตามอาญาสิทธิ์ของทางการหยวน',
          tone: 'cold',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'เอาใจราชสำนักหยวนได้โดยไม่เสียเงิน แต่ชาวบ้านจะผิดหวังและเสื่อมศรัทธา',
          disabledReason: () => '',
          resolve(state) {
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 8, 0, 100);
            state.home.heart = cut(state.home.heart - 9, 0, 100);
            state.home.fame = cut(state.home.fame - 4, 0, 100);
            if (state.factions.yuan.affinity >= 65 && state.player.stance === 'independent') {
              setPlayerStance(state, 'court_aligned');
            }
            addLog(state, 'choice', { text: 'ยอมปล่อยให้ทหารหลวงใช้อำนาจตามหมายโดยไม่ขัดขวาง' });
            return {
              summary: 'นายหมู่ทหารหัวเราะชอบใจแล้วจากไป ส่วนชาวบ้านพากันเก็บแผงเงียบด้วยสายตาผิดหวัง',
              bullets: [
                { kind: 'good', text: 'ราชสำนักหยวนพอใจในความนอบน้อม' },
                { kind: 'bad', text: 'ใจชาวบ้านและชื่อเสียงลดลงมาก' },
              ],
            };
          },
        },
      ];
    },
  },

  'toqto-deserters': {
    id: 'toqto-deserters',
    category: 'local',
    mandatory: false,
    defaultOptionId: 'turn-away',
    picture: 'story:uprising',
    speakerRole: 'deserter',
    pinLabel: 'ทหารแตกทัพ',
    pinIcon: 'army',
    pinPos: [145, 196],
    buildParams() {
      return { silverRecruit: 50, riceRecruit: 40, riceSettle: 30 };
    },
    title: () => 'กองทหารแตกทัพหลังทัวทัวถูกปลดมาขอพึ่งใบบุญ',
    text: () =>
      'หลังทัพใหญ่ของทัวทัวแตกกระสานซ่านเซ็น ทหารผ่านศึกกลุ่มหนึ่งพร้อมหอกและเกราะชำรุดเดินเท้าลงใต้มาขอสวามิภักดิ์ต่อท่าน',
    options(_S, p) {
      return [
        {
          id: 'recruit-armed',
          label: 'รับเข้ากองทัพประจำพร้อมอาวุธครบมือ',
          tone: 'bold',
          costText: `จ่ายเงิน ${N(p.silverRecruit)} ตำลึง · ข้าว ${N(p.riceRecruit)} สือ`,
          hint: 'ได้ทหารผ่านศึกและอาวุธทันที ช่วยเสริมแกร่งกำลังรบอย่างรวดเร็ว',
          disabledReason: state =>
            state.home.silver < p.silverRecruit
              ? `เงินไม่พอ (${N(p.silverRecruit)} ตำลึง)`
              : state.home.store < p.riceRecruit
                ? `ข้าวยุ้งหลวงไม่พอ (${N(p.riceRecruit)} สือ)`
                : '',
          resolve(state, rng) {
            state.home.silver = Math.max(0, state.home.silver - p.silverRecruit);
            state.home.store = Math.max(0, state.home.store - p.riceRecruit);
            const gain = randInt(rng, 22, 32);
            const oldMen = state.home.men;
            state.home.men += gain;
            syncUnitsToMen(state);
            state.home.arms += gain;
            state.home.vet = Math.min(2, (state.home.vet * oldMen + 1.2 * gain) / Math.max(1, state.home.men));
            addPlayerXp(state, 'war', 1);
            addLog(state, 'choice', { text: `รับทหารแตกทัพของทัวทัวเข้ากอง ${gain} คนพร้อมอาวุธ` });
            return {
              summary: 'ทหารผ่านศึกเข้าแถวรับเบี้ยหวัดและเสบียง กำลังป้องกันของฐานที่มั่นแข็งแกร่งขึ้นทันตา',
              bullets: [
                { kind: 'warn', text: `จ่ายเงิน -${N(p.silverRecruit)} ตำลึง และข้าว -${N(p.riceRecruit)} สือ` },
                { kind: 'good', text: `ได้ทหารผ่านศึก +${N(gain)} คน พร้อมอาวุธครบมือ +${N(gain)} ชุด` },
              ],
            };
          },
        },
        {
          id: 'settle-farmers',
          label: 'ปลดอาวุธเข้าคลังแล้วจัดที่ดินให้ตั้งรกรากทำนา',
          tone: 'cautious',
          costText: `จ่ายข้าว ${N(p.riceSettle)} สือ`,
          hint: 'ไม่ต้องแบกค่าจ้างทหารระยะยาว ได้ทั้งแรงงานชาวบ้านและอาวุธเข้าคลัง',
          disabledReason: state => (state.home.store < p.riceSettle ? `ข้าวยุ้งหลวงไม่พอ (${N(p.riceSettle)} สือ)` : ''),
          resolve(state, rng) {
            state.home.store = Math.max(0, state.home.store - p.riceSettle);
            const civGain = randInt(rng, 32, 46);
            const handsGain = R(civGain * 0.72);
            const armsGain = randInt(rng, 10, 16);
            state.home.civ += civGain;
            state.home.hands += handsGain;
            state.home.tents += civGain;
            state.home.arms += armsGain;
            state.home.heart = cut(state.home.heart + 4, 0, 100);
            addPlayerXp(state, 'admin', 1);
            addLog(state, 'choice', { text: `ปลดอาวุธทหารแตกทัพให้ตั้งรกราก +${civGain} คน และเก็บอาวุธ ${armsGain} ชุด` });
            return {
              summary: 'ทหารที่เหนื่อยล้าจากศึกยอมวางหอกลงคลังแล้วขอรับจอบเสียมเริ่มต้นชีวิตใหม่ในเขตของท่าน',
              bullets: [
                { kind: 'warn', text: `จ่ายข้าวตั้งตัว -${N(p.riceSettle)} สือ` },
                { kind: 'good', text: `ได้ราษฎร +${N(civGain)} คน (แรงงาน +${N(handsGain)} คน) และเก็บอาวุธเข้าคลัง +${N(armsGain)} ชุด` },
              ],
            };
          },
        },
        {
          id: 'turn-away',
          label: 'ขับไล่ไม่ให้เข้าใกล้เขตแดน',
          tone: 'cold',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ไม่เสียข้าวและเงิน แต่ทหารแตกทัพที่สิ้นหวังจะกลายเป็นโจรปล้นชิงในฤดูหน้า',
          disabledReason: () => '',
          resolve(state, rng) {
            const foes = randInt(rng, 18, 28);
            state.local.foes += foes;
            addLog(state, 'choice', { text: 'ขับไล่กองทหารแตกทัพออกนอกเขต' });
            return {
              summary: 'กองทหารแตกทัพละสายตาจากประตูเมืองอย่างคับแค้น ก่อนกระจายตัวเข้าป่าข้างทางหลวง',
              bullets: [{ kind: 'bad', text: `กองโจรในแถบนี้มีกำลังเพิ่มขึ้นราว +${N(foes)} คน` }],
            };
          },
        },
      ];
    },
  },

  'court-patronage': {
    id: 'court-patronage',
    category: 'politics',
    mandatory: false,
    defaultOptionId: 'decline-independent',
    picture: 'story:bribe',
    speakerRole: 'minister',
    pinLabel: 'สารราชสำนัก',
    pinIcon: 'petition',
    pinPos: [215, 250],
    buildParams() {
      return { returnGift: 30 };
    },
    title: () => 'ขุนนางระดับมณฑลยื่นข้อเสนอดึงเข้าสายราชสำนัก',
    text: () =>
      'ข่าวความมั่นคงของฐานท่านไปเข้าหูขุนนางใหญ่สายราชสำนักหยวน เขาจึงส่งผู้แทนนำผ้าไหมและเงินบำรุงมาเสนอให้ท่านประกาศตัวอิงราชสำนักอย่างเป็นทางการ แลกกับเงินสนับสนุนและบารมี',
    options(_S, p) {
      return [
        {
          id: 'accept-patronage',
          label: 'รับไมตรีและประกาศอิงราชสำนักหยวน',
          tone: 'bold',
          costText: 'ไม่เสียทรัพยากร (เปลี่ยนจุดยืน)',
          hint: 'ได้เงินบำรุงและชื่อเสียงในสายราชสำนัก แต่กลุ่มผ้าแดงจะถือว่าเราเป็นฝ่ายตรงข้ามชัดเจน',
          disabledReason: () => '',
          resolve(state) {
            setPlayerStance(state, 'court_aligned');
            state.home.silver += 80;
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 10, 0, 100);
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 12, 0, 100);
            setFlag(state, 'courtPatronage', 'accept-patronage');
            recordMilestone(state, 'ประกาศจุดยืนอิงราชสำนักหยวนเพื่อเสริมกำลังและบารมี');
            addLog(state, 'choice', { text: 'รับข้อเสนออิงราชสำนักหยวน ได้เงินบำรุง 80 ตำลึง' });
            return {
              summary: 'ท่านรับตราและเงินบำรุงจากผู้แทนมณฑล ข่าวการอิงราชสำนักหยวนแพร่ไปทั่วลุ่มน้ำหวย',
              bullets: [
                { kind: 'good', text: 'ได้เงินบำรุง +80 ตำลึง · จุดยืนเปลี่ยนเป็น "อิงราชสำนักหยวน"' },
                { kind: 'bad', text: 'กลุ่มผ้าแดงมองท่านเป็นศัตรูชัดเจนขึ้น' },
              ],
            };
          },
        },
        {
          id: 'gift-no-ties',
          label: 'ส่งของขวัญตอบแทนอย่างสุภาพแต่ยังไม่ผูกมัด',
          tone: 'cautious',
          costText: `จ่ายเงิน ${N(p.returnGift)} ตำลึง`,
          hint: 'รักษาน้ำใจราชสำนักไว้ได้โดยยังยืนอยู่ในฐานะขุมกำลังอิสระ',
          disabledReason: state => (state.home.silver < p.returnGift ? `เงินไม่พอ (${N(p.returnGift)} ตำลึง)` : ''),
          resolve(state) {
            state.home.silver = Math.max(0, state.home.silver - p.returnGift);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 4, 0, 100);
            state.home.fame = cut(state.home.fame + 5, 0, 100);
            setFlag(state, 'courtPatronage', 'gift-no-ties');
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'choice', { text: 'ส่งของขวัญตอบแทนผู้แทนมณฑลโดยคงความเป็นอิสระ' });
            return {
              summary: 'ผู้แทนมณฑลยอมรับในมารยาทอันแยบยลของท่านและเดินทางกลับไปโดยไม่ถือโทษโกรธเคือง',
              bullets: [
                { kind: 'warn', text: `จ่ายเงินจัดของขวัญ -${N(p.returnGift)} ตำลึง` },
                { kind: 'good', text: 'รักษาจุดยืน "ขุมกำลังอิสระ" ไว้ได้พร้อมชื่อเสียงที่ดีขึ้น' },
              ],
            };
          },
        },
        {
          id: 'decline-independent',
          label: 'ปฏิเสธตรงไปตรงมา ยืนยันปกครองด้วยลำแข้งตนเอง',
          tone: 'bold',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ชาวบ้านชื่นชมในศักดิ์ศรีและคงความเป็นอิสระ แต่ขุนนางมณฑลจะขุ่นเคืองเล็กน้อย',
          disabledReason: () => '',
          resolve(state) {
            state.home.fame = cut(state.home.fame + 8, 0, 100);
            state.home.heart = cut(state.home.heart + 5, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 6, 0, 100);
            setFlag(state, 'courtPatronage', 'decline-independent');
            addLog(state, 'choice', { text: 'ปฏิเสธการเข้าสังกัดมณฑล ยืนหยัดเป็นขุมกำลังอิสระ' });
            return {
              summary: 'ท่านส่งผ้าไหมคืนทั้งหีบพร้อมคำกล่าวว่าดินแดนนี้จะไม่ยอมเป็นหมากของใคร',
              bullets: [
                { kind: 'good', text: 'ใจชาวบ้านและชื่อเสียงเพิ่มขึ้น · คงจุดยืน "ขุมกำลังอิสระ"' },
                { kind: 'bad', text: 'ขุนนางหยวนไม่พอใจเล็กน้อย' },
              ],
            };
          },
        },
      ];
    },
  },

  'break-vassalage': {
    id: 'break-vassalage',
    category: 'politics',
    mandatory: false,
    defaultOptionId: 'wait-later',
    picture: 'story:independence',
    speakerRole: 'veteran',
    pinLabel: 'ประกาศอิสระ',
    pinIcon: 'star',
    pinPos: [195, 290],
    buildParams(S) {
      return {
        lord: S.diplomacy?.lord || 'rebel',
        lordName: FACTION_NAMES[S.diplomacy?.lord] || 'นายเหนือหัว',
        ransomSilver: 120,
        ransomRice: 150,
      };
    },
    title: (_S, p) => `ถึงเวลาชักธงตนเอง ปลดแอกจากฝ่าย${p.lordName}หรือไม่`,
    text: (_S, p) =>
      `นายทหารและผู้อาวุโสในเขตต่างเห็นพ้องว่ากองกำลังของเราเติบใหญ่พอแล้ว หากจะสลัดฐานะเมืองขึ้นของฝ่าย${p.lordName} นี่คือโอกาสสำคัญ`,
    options(_S, p) {
      return [
        {
          id: 'declare-now',
          label: 'ชักธงตนเองประกาศปลดแอกทันที',
          tone: 'bold',
          costText: 'ไม่เสียทรัพยากร (เสี่ยงศึกตอบโต้)',
          hint: 'หลุดจากฐานะเมืองขึ้นทันทีและประกาศตนเป็นขุมกำลังอิสระเต็มตัว แต่อดีตนายเหนือหัวจะโกรธแค้นหนัก',
          disabledReason: () => '',
          resolve(state) {
            const oldLord = state.diplomacy.lord || p.lord;
            state.diplomacy.lord = null;
            state.diplomacy.declaredIndependent = true;
            setPlayerStance(state, 'defiant');
            if (oldLord === 'yuan') {
              state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 25, 0, 100);
            } else {
              state.local.rebelAffinity = cut(state.local.rebelAffinity - 25, 0, 100);
            }
            state.home.fame = cut(state.home.fame + 15, 0, 100);
            state.home.heart = cut(state.home.heart + 10, 0, 100);
            addPlayerXp(state, 'war', 2);
            recordMilestone(state, `ประกาศปลดแอกจากฝ่าย${p.lordName} ชักธงเป็นขุมกำลังอิสระ`);
            addLog(state, 'choice', { text: `ประกาศอิสรภาพปลดแอกจากฝ่าย${p.lordName} อย่างเป็นทางการ` });
            return {
              summary: `ธงของฝ่าย${p.lordName} ถูกปลดลงจากยอดกำแพง แทนที่ด้วยธงประจำตัวของท่าน เสียงโห่ร้องดังกึกก้องทั้งเขตปกครอง`,
              bullets: [
                { kind: 'good', text: 'หลุดจากสถานะเมืองขึ้นแล้ว! กลับมาเป็นขุมกำลังอิสระเต็มตัว' },
                { kind: 'good', text: 'ใจชาวบ้านและชื่อเสียงพุ่งสูงขึ้นอย่างมาก' },
                { kind: 'bad', text: `ฝ่าย${p.lordName} โกรธแค้นหนัก เตรียมรับมือการตอบโต้ในฤดูถัดไป` },
              ],
            };
          },
        },
        {
          id: 'ransom-peace',
          label: 'จ่ายค่าไถ่ถอนเพื่อขอแยกตัวโดยสงบ',
          tone: 'cautious',
          costText: `จ่ายเงิน ${N(p.ransomSilver)} ตำลึง · ข้าว ${N(p.ransomRice)} สือ`,
          hint: 'หลุดจากสถานะเมืองขึ้นโดยลดความบาดหมางและหลีกเลี่ยงสงครามแตกหักทันที',
          disabledReason: state =>
            state.home.silver < p.ransomSilver
              ? `เงินไม่พอ (${N(p.ransomSilver)} ตำลึง)`
              : state.home.store < p.ransomRice
                ? `ข้าวยุ้งหลวงไม่พอ (${N(p.ransomRice)} สือ)`
                : '',
          resolve(state) {
            const oldLord = state.diplomacy.lord || p.lord;
            state.home.silver = Math.max(0, state.home.silver - p.ransomSilver);
            state.home.store = Math.max(0, state.home.store - p.ransomRice);
            state.diplomacy.lord = null;
            state.diplomacy.declaredIndependent = true;
            setPlayerStance(state, 'independent');
            if (oldLord === 'yuan') {
              state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 6, 0, 100);
            } else {
              state.local.rebelAffinity = cut(state.local.rebelAffinity - 6, 0, 100);
            }
            state.home.fame = cut(state.home.fame + 8, 0, 100);
            addPlayerXp(state, 'diplo', 2);
            recordMilestone(state, `เจรจาไถ่ถอนอิสรภาพจากฝ่าย${p.lordName} สำเร็จ`);
            addLog(state, 'choice', { text: `จ่ายค่าไถ่ถอนแยกตัวเป็นอิสระจากฝ่าย${p.lordName}` });
            return {
              summary: `ผู้แทนฝ่าย${p.lordName} รับเงินและเสบียงแล้วคืนตราเมืองขึ้นให้ ฐานที่มั่นของท่านกลับมาเป็นอิสระโดยไม่เสียเลือดเนื้อ`,
              bullets: [
                { kind: 'warn', text: `จ่ายเงิน -${N(p.ransomSilver)} ตำลึง และข้าว -${N(p.ransomRice)} สือ` },
                { kind: 'good', text: 'หลุดจากสถานะเมืองขึ้นแล้ว โดยไม่ทำให้แตกหักถึงขั้นศึกใหญ่ทันที' },
              ],
            };
          },
        },
        {
          id: 'wait-later',
          label: 'ชะลอไว้ก่อน รอจังหวะพร้อมกว่านี้',
          tone: 'cautious',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'คงสถานะเดิมไว้ชั่วคราว และสามารถกดประกาศอิสรภาพจากแท็บการเมืองได้ภายหลัง',
          disabledReason: () => '',
          resolve() {
            return {
              summary: 'ท่านสั่งให้เก็บแผนไว้เป็นความลับก่อน รอสะสมกำลังและเสบียงให้พร้อมกว่านี้',
              bullets: [{ kind: 'warn', text: 'ยังคงสถานะเดิม สามารถกลับมาเปิดเรื่องนี้ได้ในแท็บการเมือง' }],
            };
          },
        },
      ];
    },
  },

  // ========== 12-TURN DEMO STORY ARC (ไม่วนลูปซ้ำ — ค.ศ. 1351–1353) ==========

  'yuan-corvee-1351': {
    id: 'yuan-corvee-1351',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'refuse',
    picture: 'story:tax',
    speakerRole: 'darughachi',
    pinLabel: 'หมายขุดฮวงโห',
    pinIcon: 'edict',
    pinPos: [195, 224],
    buildParams(S) {
      const draftDue = Math.max(10, R(S.local.draftDue || C.draft));
      const half = Math.max(5, R(draftDue * 0.5));
      const bribeCost = cut(R(draftDue * 1.8), 35, 65);
      return { draftDue, half, bribeCost };
    },
    title: () => 'หมายเกณฑ์ขุดแม่น้ำหวงเหอฉบับแรกมาถึงหน้าด่าน',
    text: (_S, p) =>
      `ฤดูใบไม้ผลิ ค.ศ. 1351 ขุนนางมองโกลนำตราหลวงมาปักหน้าลาน เรียกเกณฑ์ชายฉกรรจ์ ${N(p.draftDue)} คนไปขุดเขื่อนแม่น้ำหวงเหอ ชาวบ้านต่างกระซิบกันว่างานนี้ไปง่ายแต่กลับยาก`,
    options(_S, p) {
      return [
        {
          id: 'full',
          label: 'เกณฑ์ชายฉกรรจ์ส่งครบตามหมายหลวง',
          tone: 'cautious',
          costText: `ส่งชายฉกรรจ์ ${N(p.draftDue)} คน`,
          hint: 'ราชสำนักจดชื่อความภักดีไว้ในบัญชีปีแรก แต่ชาวบ้านจะหดหู่และบางส่วนอาจไม่รอดกลับมาในหน้าหนาว',
          disabledReason: state => (state.home.civ < p.draftDue || state.home.hands < p.draftDue ? 'แรงงานในหมู่บ้านไม่พอส่งครบ' : ''),
          resolve(state) {
            const n = p.draftDue;
            state.home.civ -= n;
            state.home.hands = Math.max(0, state.home.hands - n);
            state.home.away += n;
            trimJobs(state);
            state.local.sentDraft = n;
            state.local.draft = n;
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'full';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 8, 0, 100);
            state.home.heart = cut(state.home.heart - n / 4, 0, 100);
            setFlag(state, 'corvee1351', 'full');
            addLog(state, 'draft', { n });
            return {
              summary: 'ขบวนชายฉกรรจ์ออกเดินเท้าไปทางเหนือพร้อมขุนนางมองโกล เสียงร่ำไห้ดังก้องหน้าประตูด่าน แต่บัญชีอำเภอลงชื่อท่านว่าปฏิบัติตามหมายครบถ้วน',
              bullets: [
                { kind: 'warn', text: `ส่งแรงงานไปขุดแม่น้ำ -${N(n)} คน (ผู้รอดจะกลับมาฤดูหนาว)` },
                { kind: 'good', text: 'ราชสำนักหยวนพึงพอใจและผ่านเงื่อนไขหมายเกณฑ์ปี 1351' },
                { kind: 'bad', text: 'ใจชาวบ้านหดหู่ลง' },
              ],
            };
          },
        },
        {
          id: 'bribe_half',
          label: 'ยัดเงินสินบนเจ้าพนักงานขอลดยอดลงครึ่งหนึ่ง',
          tone: 'bold',
          costText: `จ่ายเงิน ${N(p.bribeCost)} ตำลึง · ส่งคน ${N(p.half)} คน`,
          hint: 'รักษาแรงงานทำนาไว้ได้ครึ่งหนึ่งและในสมุดอำเภอยังลงว่าผ่านหมายครบ แต่ต้องควักเงินคลัง',
          disabledReason: state =>
            state.home.silver < p.bribeCost
              ? `เงินไม่พอ (${N(p.bribeCost)} ตำลึง)`
              : state.home.civ < p.half || state.home.hands < p.half
                ? 'แรงงานไม่พอ'
                : '',
          resolve(state) {
            const n = p.half;
            state.home.silver = Math.max(0, state.home.silver - p.bribeCost);
            state.home.civ -= n;
            state.home.hands = Math.max(0, state.home.hands - n);
            state.home.away += n;
            trimJobs(state);
            state.local.sentDraft = p.draftDue;
            state.local.draft = n;
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'bribe_half';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 4, 0, 100);
            state.home.heart = cut(state.home.heart - (n / 4) * 0.7, 0, 100);
            setFlag(state, 'corvee1351', 'bribe_half');
            addPlayerXp(state, 'trade', 1);
            addLog(state, 'draft', { n });
            return {
              summary: 'เจ้าพนักงานชั่งถุงเงินแล้วแสร้งหลับตาข้างหนึ่ง ลงบันทึกให้ว่าส่งครบจำนวนโดยพาคนไปเพียงครึ่งเดียว',
              bullets: [
                { kind: 'warn', text: `จ่ายสินบน -${N(p.bribeCost)} ตำลึง และส่งคนไป -${N(n)} คน` },
                { kind: 'good', text: 'บัญชีทางอำเภอลงว่าส่งครบ ช่วยรักษาคนทำนาไว้ได้ครึ่งหนึ่ง' },
              ],
            };
          },
        },
        {
          id: 'refuse',
          label: 'อ้างโจรภูเขาชุกชุม ปฏิเสธไม่ส่งชายฉกรรจ์ออกจากด่าน',
          tone: 'risk',
          costText: 'ไม่เสียคนและเงิน',
          hint: 'เก็บแรงงานไว้เต็มร้อยและได้ใจชาวบ้าน แต่ราชสำนักหยวนจะเริ่มจับตาดูท่านทันที',
          disabledReason: () => '',
          resolve(state) {
            state.local.sentDraft = 0;
            state.local.draft = 0;
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'refuse';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 12, 0, 100);
            state.home.heart = cut(state.home.heart + 5, 0, 100);
            setFlag(state, 'corvee1351', 'refuse');
            addLog(state, 'choice', { text: 'ปฏิเสธหมายเกณฑ์ขุดแม่น้ำหวงเหอเพื่อเก็บคนไว้ป้องกันหมู่บ้าน' });
            return {
              summary: 'ท่านยืนกรานว่าหากดึงชายฉกรรจ์ไปหมดโจรบนเขาจะลงมาเผาหมู่บ้าน ขุนนางหยวนสะบัดหน้ากลับไปพร้อมคำขู่',
              bullets: [
                { kind: 'good', text: 'ไม่เสียแรงงาน ชาวบ้านโล่งใจและศรัทธาท่านมากขึ้น' },
                { kind: 'bad', text: 'ราชสำนักหยวนไม่พอใจและไม่ผ่านเงื่อนไขหมายเกณฑ์ปี 1351' },
              ],
            };
          },
        },
      ];
    },
  },

  'refugee-wave-1351': {
    id: 'refugee-wave-1351',
    category: 'crisis',
    mandatory: true,
    defaultOptionId: 'close-gate',
    picture: 'big:refugee',
    speakerRole: 'starving',
    pinLabel: 'ผู้อพยพปีแรก',
    pinIcon: 'people',
    pinPos: [195, 396],
    buildParams(S) {
      return { crowd: Math.max(20, R(S.local.crowd || 460)) };
    },
    title: (_S, p) => `ชาวบ้านหนีน้ำท่วมและข่าวกบฏราว ${N(p.crowd)} คนมาถึงหน้าด่าน`,
    text: (_S, p) =>
      `หลังข่าวโจรโพกผ้าแดงปะทุที่อิ่งโจว ชาวบ้านริมฝั่งหวงเหอราว ${N(p.crowd)} คนหอบลูกจูงหลานหนีตายมาหยุดหน้าประตูด่าน หวังพึ่งข้าวและหลังคาของท่าน`,
    options(S, p) {
      const baseOpts = CHOICE_DEFS['refugee-wave'].options(S, p);
      return baseOpts.map(opt => ({
        ...opt,
        resolve(state, rng) {
          setFlag(state, 'refugee1351', opt.id);
          return opt.resolve(state, rng);
        },
      }));
    },
  },

  'yuan-tax-1351': {
    id: 'yuan-tax-1351',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'refuse',
    picture: 'story:tax',
    speakerRole: 'envoy',
    pinLabel: 'ส่วยหลวงปีแรก',
    pinIcon: 'edict',
    pinPos: [195, 224],
    buildParams(S) {
      const quotaDue = Math.max(40, R(S.local.quotaDue || C.quota));
      const halfRice = Math.max(20, R(quotaDue * 0.5));
      const silverComp = cut(R(quotaDue * 0.35), 40, 120);
      return { quotaDue, halfRice, silverComp };
    },
    title: () => 'ขบวนเก็บส่วยข้าวหลวงประจำปี ค.ศ. 1351 มาจอดหน้ายุ้ง',
    text: (S, p) => {
      const corveeNote =
        S.local?.storyFlags?.corvee1351 === 'refuse'
          ? 'เจ้าพนักงานคลังยังจำได้แม่นว่าต้นปีท่านปฏิเสธหมายขุดแม่น้ำ จึงจับตาดูการตวงข้าวครั้งนี้อย่างเข้มงวด '
          : '';
      return `${corveeNote}เกวียนหลวงมาจอดเรียงหน้าลาน แจ้งยอดส่วยข้าวประจำปี ${N(p.quotaDue)} สือ ให้เร่งส่งเข้าคลังอำเภอ`;
    },
    options(S, p) {
      const baseOpts = CHOICE_DEFS['yuan-tax-envoy'].options(S, p);
      return baseOpts.map(opt => ({
        ...opt,
        resolve(state, rng) {
          setFlag(state, 'tax1351', opt.id);
          return opt.resolve(state, rng);
        },
      }));
    },
  },

  'winter-hoarder': {
    id: 'winter-hoarder',
    category: 'local',
    mandatory: false,
    defaultOptionId: 'ignore',
    picture: 'story:trial',
    speakerRole: 'clerk',
    pinLabel: 'คดีกักตุนข้าว',
    pinIcon: 'alert',
    pinPos: [252, 278],
    buildParams() {
      return { buyCost: 45 };
    },
    title: () => 'เถ้าแก่เจ้าถิ่นแอบกักตุนข้าวโก่งราคาในหน้าหนาว',
    text: () =>
      'ลมหนาวปี 1351 พัดแรงจนราคาข้าวพุ่ง เสมียนด่านพบว่าตระกูลพ่อค้าท้องถิ่นแอบกักข้าวไว้ในโกดังหลังตลาดหวังขายแพง ชาวบ้านเริ่มรวมตัวประท้วงหน้าเรือนเขา',
    options(_S, p) {
      return [
        {
          id: 'buy-fair',
          label: 'เจรจารับซื้อในราคากลางแล้วเทเข้ายุ้งหลวง',
          tone: 'cautious',
          costText: `จ่ายเงิน ${N(p.buyCost)} ตำลึง`,
          hint: 'ได้ข้าวเพิ่มในยุ้งหลวงโดยไม่ทำลายบรรยากาศการค้า และชาวบ้านพอใจ',
          disabledReason: state => (state.home.silver < p.buyCost ? `เงินไม่พอ (${N(p.buyCost)} ตำลึง)` : ''),
          resolve(state, rng) {
            state.home.silver = Math.max(0, state.home.silver - p.buyCost);
            const riceGain = randInt(rng, 75, 105);
            state.home.store += riceGain;
            state.home.heart = cut(state.home.heart + 5, 0, 100);
            state.home.fame = cut(state.home.fame + 3, 0, 100);
            setFlag(state, 'winterHoarder', 'buy-fair');
            addPlayerXp(state, 'trade', 1);
            addLog(state, 'choice', { text: `รับซื้อข้าวที่กักตุนในราคากลาง ได้ข้าว ${riceGain} สือ` });
            return {
              summary: 'เถ้าแก่ยอมปล่อยข้าวในราคากลางเพื่อหลีกเลี่ยงโทษหนัก ชาวบ้านเห็นความยุติธรรมและยุ้งหลวงมีเสบียงอุ่นใจขึ้น',
              bullets: [
                { kind: 'warn', text: `จ่ายเงินรับซื้อ -${N(p.buyCost)} ตำลึง` },
                { kind: 'good', text: `ได้ข้าวเข้ายุ้งหลวง +${N(riceGain)} สือ และใจชาวบ้านดีขึ้น` },
              ],
            };
          },
        },
        {
          id: 'seize-redistribute',
          label: 'สั่งริบข้าวที่กักตุนแจกคืนชาวบ้านและเก็บเข้ายุ้ง',
          tone: 'bold',
          costText: 'ไม่เสียเงิน (พ่อค้าท้องถิ่นขุ่นเคือง)',
          hint: 'ได้ใจชาวบ้านและข้าวฟรีทันที แต่พ่อค้าในตลาดจะหวาดระแวงและทางการอาจมองว่าใช้อำนาจเกินขอบเขต',
          disabledReason: () => '',
          resolve(state, rng) {
            const houseGain = randInt(rng, 45, 65);
            const storeGain = randInt(rng, 35, 50);
            state.home.house += houseGain;
            state.home.store += storeGain;
            state.home.heart = cut(state.home.heart + 9, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 4, 0, 100);
            setFlag(state, 'winterHoarder', 'seize');
            addPlayerXp(state, 'admin', 1);
            addLog(state, 'choice', { text: `ริบข้าวพ่อค้ากักตุนแจกชาวบ้าน +${houseGain} สือ และเก็บเข้ายุ้ง +${storeGain} สือ` });
            return {
              summary: 'ทหารด่านงัดกุญแจโกดังแจกข้าวให้ครอบครัวขาดแคลน ชาวบ้านโห่ร้องสรรเสริญ แต่พวกคหบดีต่างปิดร้านเงียบ',
              bullets: [
                { kind: 'good', text: `ข้าวชาวบ้าน +${N(houseGain)} สือ · ข้าวยุ้งหลวง +${N(storeGain)} สือ · ใจชาวบ้านพุ่งสูง` },
                { kind: 'bad', text: 'คหบดีร้องเรียนถึงอำเภอ ความสัมพันธ์หยวนลดลงเล็กน้อย' },
              ],
            };
          },
        },
        {
          id: 'ignore',
          label: 'ปรับเงินเล็กน้อยแล้วปล่อยให้ตลาดหมุนตามกลไก',
          tone: 'cold',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ได้เงินค่าปรับเข้าคลังและพ่อค้ายังค้าขายต่อ แต่ชาวบ้านจะบ่นว่าท่านเข้าข้างคนมีเงิน',
          disabledReason: () => '',
          resolve(state, rng) {
            const fine = randInt(rng, 25, 40);
            state.home.silver += fine;
            state.home.heart = cut(state.home.heart - 5, 0, 100);
            setFlag(state, 'winterHoarder', 'fine');
            addLog(state, 'choice', { text: `ปรับเงินพ่อค้ากักตุนข้าว +${fine} ตำลึง` });
            return {
              summary: 'เถ้าแก่รีบจ่ายค่าปรับแล้วขนข้าวออกขายราคาแพงต่อไป ชาวบ้านส่ายหน้าเดินกลับเรือนอย่างขุ่นเคือง',
              bullets: [
                { kind: 'good', text: `เก็บค่าปรับเข้าคลัง +${N(fine)} ตำลึง` },
                { kind: 'bad', text: 'ใจชาวบ้านลดลง' },
              ],
            };
          },
        },
      ];
    },
  },

  'rebel-first-contact': {
    id: 'rebel-first-contact',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'warn-off',
    picture: 'story:envoy',
    speakerRole: 'brigand',
    pinLabel: 'ทูตผ้าแดง',
    pinIcon: 'talk',
    pinPos: [166, 220],
    buildParams() {
      return { giftRice: 40 };
    },
    title: () => 'ผู้แทนกองผ้าแดงจากเหาโจวมาหยั่งเชิงหน้าด่าน',
    text: () =>
      'หลังเมืองเหาโจวตกอยู่ในมือฝ่ายโพกผ้าแดง ชายโพกผ้าแดงสองคนขี่ม้าผอมมาหยุดหน้าประตูด่าน พวกเขาอ้างว่าเพียงมาผูกไมตรีและขอซื้อข้าว ไม่ได้มาปล้น — ปีนี้ราชสำนักวุ่นวายจนไม่ได้ส่งหมายเกณฑ์ขุดแม่น้ำมาถึงที่นี่',
    options(_S, p) {
      return [
        {
          id: 'friendly',
          label: 'รับรองด้วยสุราและแบ่งข้าวให้เป็นไมตรีเบื้องต้น',
          tone: 'bold',
          costText: `แบ่งข้าว ${N(p.giftRice)} สือ`,
          hint: 'ผูกมิตรกับกลุ่มผ้าแดงตั้งแต่ต้นปี 1352 โดยยังไม่ทิ้งสถานะอิสระ แต่สายสืบหยวนอาจจดจำไว้',
          disabledReason: state => (state.home.store < p.giftRice ? `ข้าวยุ้งหลวงไม่พอ (${N(p.giftRice)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.giftRice);
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 14, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 6, 0, 100);
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'skipped';
            setFlag(state, 'rebelContact', 'friendly');
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'choice', { text: 'ต้อนรับผู้แทนผ้าแดงจากเหาโจวและแบ่งเสบียงผูกไมตรี' });
            return {
              summary: 'ผู้แทนผ้าแดงโค้งคำนับอย่างจริงใจ รับปากว่าจะแจ้งนายกองที่เหาโจวให้เว้นไร่นาของท่านไว้ในฐานะเพื่อนบ้าน',
              bullets: [
                { kind: 'warn', text: `แบ่งข้าวยุ้งหลวง -${N(p.giftRice)} สือ` },
                { kind: 'good', text: 'ฝ่ายผ้าแดงมีไมตรีกับท่านอย่างชัดเจน (จะมีผลต่อเหตุการณ์ปลายปี)' },
                { kind: 'bad', text: 'ข่าวลือทำให้ทางการหยวนเริ่มระแวงเล็กน้อย' },
              ],
            };
          },
        },
        {
          id: 'trade',
          label: 'เปิดเจรจาในฐานะเขตอิสระ แลกข้าวกับเหล็กดิบเท่านั้น',
          tone: 'cautious',
          costText: `แลกข้าว ${N(p.giftRice)} สือ`,
          hint: 'วางตัวเป็นกลางไม่ฝักใฝ่ฝ่ายใดและได้เหล็กกลับมาตีอาวุธ',
          disabledReason: state => (state.home.store < p.giftRice ? `ข้าวยุ้งหลวงไม่พอ (${N(p.giftRice)} สือ)` : ''),
          resolve(state, rng) {
            state.home.store = Math.max(0, state.home.store - p.giftRice);
            const ironGain = randInt(rng, 35, 50);
            state.home.iron += ironGain;
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 5, 0, 100);
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'skipped';
            setFlag(state, 'rebelContact', 'trade');
            addPlayerXp(state, 'trade', 1);
            addLog(state, 'choice', { text: `แลกข้าวกับผู้แทนผ้าแดงได้เหล็ก ${ironGain} ชั่ง โดยคงความเป็นกลาง` });
            return {
              summary: 'ท่านย้ำว่าด่านนี้ค้าขายกับทุกคนที่เคารพกฎ ผู้แทนผ้าแดงจึงมอบเหล็กดิบแลกข้าวแล้วจากไปโดยดี',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวแลกเปลี่ยน -${N(p.giftRice)} สือ` },
                { kind: 'good', text: `ได้เหล็กเข้าคลัง +${N(ironGain)} ชั่ง และรักษาความเป็นอิสระทั้งสองฝ่าย` },
              ],
            };
          },
        },
        {
          id: 'warn-off',
          label: 'ชักอาวุธเตือน ประกาศชัดห้ามกองกำลังใดล่วงล้ำเขตนี้',
          tone: 'risk',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'รักษาข้าวและได้ความไว้วางใจจากชาวบ้านกับทางการ แต่ฝ่ายผ้าแดงจะมองท่านอย่างเย็นชา',
          disabledReason: () => '',
          resolve(state) {
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 10, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 5, 0, 100);
            state.home.fame = cut(state.home.fame + 4, 0, 100);
            state.local.dutyState.draftDone = true;
            state.local.dutyState.draftOutcome = 'skipped';
            setFlag(state, 'rebelContact', 'warn-off');
            addLog(state, 'choice', { text: 'เตือนผู้แทนผ้าแดงห้ามล่วงล้ำเขตปกครอง' });
            return {
              summary: 'ทหารด่านตั้งแถวหอกแน่นหนา ผู้แทนผ้าแดงชักม้าหันหลังกลับไปพร้อมสายตาจดจำชื่อด่านนี้ไว้แม่นยำ',
              bullets: [
                { kind: 'good', text: 'ชื่อเสียงเพิ่มขึ้น และราชสำนักหยวนพอใจในความเด็ดขาด' },
                { kind: 'bad', text: 'ฝ่ายผ้าแดงเริ่มมองท่านด้วยความระแวง' },
              ],
            };
          },
        },
      ];
    },
  },

  'refugee-wave-1352': {
    id: 'refugee-wave-1352',
    category: 'crisis',
    mandatory: true,
    defaultOptionId: 'close-gate',
    picture: 'big:refugee',
    speakerRole: 'starving',
    pinLabel: 'ผู้อพยพลุ่มหวย',
    pinIcon: 'people',
    pinPos: [195, 396],
    buildParams(S) {
      return { crowd: Math.max(40, R(S.local.crowd || FORT.wave[1])) };
    },
    title: (_S, p) => `คลื่นผู้อพยพสงครามเหาโจวราว ${N(p.crowd)} คนหลั่งไหลมาหน้าด่าน`,
    text: (S, p) => {
      const prev =
        S.local?.storyFlags?.refugee1351 === 'open-all'
          ? 'กิตติศัพท์ว่าด่านท่านใจกว้างเมื่อปีก่อนแพร่ไปไกล '
          : '';
      return `${prev}ไฟสงครามรอบเหาโจวลุกลามหนัก ผู้คนราว ${N(p.crowd)} คนหอบเครื่องมือทำนาและเกวียนพังๆ มารออยู่หน้าด่าน นี่คือกำลังคนสำคัญหากท่านตั้งใจจะขยายด่านสู่ขั้นป้อม`;
    },
    options(S, p) {
      const baseOpts = CHOICE_DEFS['refugee-wave'].options(S, p);
      return baseOpts.map(opt => ({
        ...opt,
        resolve(state, rng) {
          setFlag(state, 'refugee1352', opt.id);
          return opt.resolve(state, rng);
        },
      }));
    },
  },

  'meng-ultimatum': {
    id: 'meng-ultimatum',
    category: 'local',
    mandatory: false,
    defaultOptionId: 'stand-firm',
    picture: 'story:quarrel',
    speakerRole: 'veteran',
    pinLabel: 'สารตระกูลเมิ่ง',
    pinIcon: 'alert',
    pinPos: [288, 224],
    buildParams() {
      return { giftSilver: 45, giftRice: 60 };
    },
    title: () => 'ป้อมตระกูลเมิ่งส่งคนมาทวงสิทธิเขตน้ำและทางเกวียน',
    text: () =>
      'ตระกูลเมิ่งถือตัวว่าเป็นป้อมเก่าแก่มีคนกว่าหกร้อยชีวิต ส่งนายบ่าวมาอ้างสิทธิเหนือลำคลองและทางเกวียนทางตะวันออก หากรับมือได้ดีอาจพลิกมาเป็นมิตรที่ช่วยเปิดทางชวนป้อมเมิ่งเข้าร่วมได้เร็วขึ้น',
    options(_S, p) {
      return [
        {
          id: 'negotiate-gift',
          label: 'จัดสุราและเงินของกำนัลไปเจรจาแบ่งเขตน้ำอย่างให้เกียรติ',
          tone: 'bold',
          costText: `จ่ายเงิน ${N(p.giftSilver)} ตำลึง`,
          hint: 'ตระกูลเมิ่งจะลดทิฐิและไว้ใจท่านมากขึ้นอย่างก้าวกระโดด (ช่วยให้ชวนเข้าร่วมได้ง่ายขึ้น)',
          disabledReason: state => (state.home.silver < p.giftSilver ? `เงินไม่พอ (${N(p.giftSilver)} ตำลึง)` : ''),
          resolve(state) {
            state.home.silver = Math.max(0, state.home.silver - p.giftSilver);
            const meng = (state.local.villages || []).find(v => v.id === 'meng');
            if (meng && !meng.in) {
              meng.trust = Math.min(FORT.join, (meng.trust || 0) + 1.5);
            }
            state.home.fame = cut(state.home.fame + 5, 0, 100);
            setFlag(state, 'mengDeal', 'gift');
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'choice', { text: 'ส่งของกำนัลเจรจาแบ่งเขตน้ำกับป้อมตระกูลเมิ่งอย่างให้เกียรติ' });
            return {
              summary: 'เจ้าบ้านตระกูลเมิ่งพอใจที่ท่านให้เกียรติตระกูลเก่าแก่ ยอมลงนามแบ่งน้ำและเริ่มมองท่านเป็นผู้นำที่พึ่งพาได้',
              bullets: [
                { kind: 'warn', text: `จ่ายเงินจัดของกำนัล -${N(p.giftSilver)} ตำลึง` },
                { kind: 'good', text: 'ความไว้วางใจของป้อมตระกูลเมิ่งเพิ่มขึ้นมาก และชื่อเสียง +5' },
              ],
            };
          },
        },
        {
          id: 'send-grain-respect',
          label: 'ส่งข้าวช่วยลูกบ้านตระกูลเมิ่งแลกข้อตกลงร่วมใช้คลอง',
          tone: 'cautious',
          costText: `จ่ายข้าว ${N(p.giftRice)} สือ`,
          hint: 'เพิ่มความไว้ใจให้ป้อมตระกูลเมิ่งและชาวบ้านแถบนั้นชื่นชมน้ำใจของท่าน',
          disabledReason: state => (state.home.store < p.giftRice ? `ข้าวยุ้งหลวงไม่พอ (${N(p.giftRice)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.giftRice);
            const meng = (state.local.villages || []).find(v => v.id === 'meng');
            if (meng && !meng.in) {
              meng.trust = Math.min(FORT.join, (meng.trust || 0) + 1.2);
            }
            state.home.heart = cut(state.home.heart + 3, 0, 100);
            setFlag(state, 'mengDeal', 'grain');
            addPlayerXp(state, 'diplo', 1);
            addLog(state, 'choice', { text: 'ส่งข้าวเชื่อมไมตรีกับป้อมตระกูลเมิ่งเพื่อร่วมใช้ทางน้ำ' });
            return {
              summary: 'ตระกูลเมิ่งรับข้าวไว้แจกคนชราในป้อม ท่าทีแข็งกร้าวอ่อนลงอย่างเห็นได้ชัด',
              bullets: [
                { kind: 'warn', text: `แบ่งข้าวยุ้งหลวง -${N(p.giftRice)} สือ` },
                { kind: 'good', text: 'ความไว้วางใจของป้อมตระกูลเมิ่งเพิ่มขึ้น และใจชาวบ้านดีขึ้น' },
              ],
            };
          },
        },
        {
          id: 'stand-firm',
          label: 'ไม่ยอมอ่อนข้อ ยืนกรานว่าใครถือดาบเฝ้าคลองคนนั้นมีสิทธิ์',
          tone: 'risk',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'ไม่เสียข้าวและเงิน แถมทหารมีขวัญกำลังใจ แต่ตระกูลเมิ่งจะยิ่งถือตัว (หากอยากได้อาจต้องใช้กำลัง)',
          disabledReason: () => '',
          resolve(state) {
            state.home.fame = cut(state.home.fame + 3, 0, 100);
            setFlag(state, 'mengDeal', 'stand-firm');
            addPlayerXp(state, 'war', 1);
            addLog(state, 'choice', { text: 'ยืนกรานไม่ยอมอ่อนข้อให้ข้อเรียกร้องของป้อมตระกูลเมิ่ง' });
            return {
              summary: 'คนส่งสารตระกูลเมิ่งกลับไปพร้อมสีหน้าตึงเครียด ชาวด่านเห็นความแข็งแกร่งของท่านแต่การเจรจากับป้อมเมิ่งคงไม่ง่ายนัก',
              bullets: [
                { kind: 'good', text: 'ไม่เสียทรัพยากร ชื่อเสียงและประสบการณ์การศึกเพิ่มขึ้น' },
                { kind: 'warn', text: 'ป้อมตระกูลเมิ่งยังคงท่าทีถือตัวต่อท่าน' },
              ],
            };
          },
        },
      ];
    },
  },

  'autumn-levy-1352': {
    id: 'autumn-levy-1352',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'keep-all',
    picture: 'story:tax',
    speakerRole: 'envoy',
    pinLabel: 'เก็บส่วยปี 1352',
    pinIcon: 'edict',
    pinPos: [195, 224],
    buildParams(S) {
      const yuanRice = Math.max(50, R((S.local.quotaDue || people(S) * FORT.quota) * 0.75));
      const rebelRice = Math.max(50, R((S.local.rebelDue || people(S) * FORT.rebelAsk) * 0.75));
      const splitHalf = Math.max(35, R(Math.min(yuanRice, rebelRice) * 0.55));
      return { yuanRice, rebelRice, splitHalf };
    },
    title: () => 'ศึกสองทางในฤดูเก็บเกี่ยว ค.ศ. 1352: หยวนทวงส่วย ผ้าแดงขอข้าว',
    text: (S, p) => {
      const stanceHint =
        S.player.stance === 'court_aligned'
          ? 'ขณะนี้ท่านยืนอิงราชสำนักหยวน แต่คนของผ้าแดงก็ยังส่งสารมาหยั่งเชิง'
          : S.player.stance === 'defiant'
            ? 'ท่านแข็งข้อกับทางการหยวนแล้ว แต่เกวียนหลวงยังส่งหมายมาข่มขู่ควบคู่กับคำขอเสบียงของผ้าแดง'
            : 'ในฐานะขุมกำลังอิสระ ทั้งเจ้าพนักงานหยวนและผู้ส่งสารผ้าแดงต่างส่งคนมาถึงหน้าด่านในสัปดาห์เดียวกัน';
      return `${stanceHint} ฝ่ายหยวนเรียกข้าว ${N(p.yuanRice)} สือ ส่วนฝ่ายผ้าแดงขอแบ่ง ${N(p.rebelRice)} สือ ท่านจะจัดการเสบียงฤดูเก็บเกี่ยวปีนี้อย่างไร`;
    },
    options(_S, p) {
      return [
        {
          id: 'pay-yuan',
          label: 'ส่งข้าวส่วยให้ราชสำนักหยวนและปฏิเสธฝ่ายผ้าแดง',
          tone: 'cautious',
          costText: `ส่งข้าว ${N(p.yuanRice)} สือ`,
          hint: 'ราชสำนักหยวนพอใจและไม่ส่งกองหาเสบียงมาปราบ แต่ฝ่ายผ้าแดงจะขุ่นเคืองอย่างหนัก',
          disabledReason: state => (state.home.store < p.yuanRice ? `ข้าวยุ้งหลวงไม่พอ (${N(p.yuanRice)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.yuanRice);
            state.local.sentQuota = state.local.quotaDue;
            state.local.sentR = 0;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'full';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'polite_no';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 12, 0, 100);
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 14, 0, 100);
            setFlag(state, 'autumn1352', 'pay-yuan');
            addLog(state, 'quota-full', { n: p.yuanRice, miss: 0 });
            return {
              summary: 'ขบวนเกวียนหลวงขนข้าวออกไปอย่างพึงพอใจ ส่วนผู้ส่งสารผ้าแดงเดินจากไปพร้อมคำเตือนเย็นชา',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวให้ราชสำนักหยวน -${N(p.yuanRice)} สือ` },
                { kind: 'good', text: 'ราชสำนักหยวนไว้วางใจท่านมากขึ้น' },
                { kind: 'bad', text: 'ฝ่ายผ้าแดงไม่พอใจ ระวังกองหาเสบียงฤดูใบไม้ผลิหน้า' },
              ],
            };
          },
        },
        {
          id: 'supply-rebel',
          label: 'แบ่งเสบียงแลกไมตรีกับฝ่ายผ้าแดงและงดส่งส่วยหยวน',
          tone: 'bold',
          costText: `ส่งข้าว ${N(p.rebelRice)} สือ`,
          hint: 'ผูกมิตรแน่นกับกลุ่มผ้าแดงและได้เหล็กตอบแทนเล็กน้อย แต่ราชสำนักหยวนจะขุ่นเคืองหนัก',
          disabledReason: state => (state.home.store < p.rebelRice ? `ข้าวยุ้งหลวงไม่พอ (${N(p.rebelRice)} สือ)` : ''),
          resolve(state, rng) {
            state.home.store = Math.max(0, state.home.store - p.rebelRice);
            const ironGain = randInt(rng, 25, 40);
            state.home.iron += ironGain;
            state.local.sentQuota = 0;
            state.local.sentR = state.local.rebelDue;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'refuse';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'full';
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 16, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 16, 0, 100);
            if (state.factions.yuan.affinity < 30) setPlayerStance(state, 'defiant');
            setFlag(state, 'autumn1352', 'supply-rebel');
            addLog(state, 'rebel-sent', { n: p.rebelRice });
            return {
              summary: 'กองส่งกำลังผ้าแดงนำเหล็กดิบมามอบให้เป็นน้ำใจขณะขนข้าวออกไป ส่วนเจ้าพนักงานหยวนขีดชื่อท่านไว้ในบัญชีดำ',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวให้ฝ่ายผ้าแดง -${N(p.rebelRice)} สือ` },
                { kind: 'good', text: `ได้เหล็กตอบแทน +${N(ironGain)} ชั่ง และฝ่ายผ้าแดงนับเป็นมิตรมากขึ้น` },
                { kind: 'bad', text: 'ราชสำนักหยวนขุ่นเคืองอย่างหนัก' },
              ],
            };
          },
        },
        {
          id: 'split-both',
          label: 'แบ่งส่งอย่างละน้อยเพื่อถ่วงเวลาทั้งสองฝ่าย',
          tone: 'cautious',
          costText: `ส่งข้าวรวม ${N(p.splitHalf * 2)} สือ`,
          hint: 'ประคองความสงบไม่ให้ฝ่ายใดเปิดศึกทันที แต่ทั้งสองฝ่ายจะเริ่มระแวงว่าท่านเดินสองบัญชี',
          disabledReason: state =>
            state.home.store < p.splitHalf * 2 ? `ข้าวยุ้งหลวงไม่พอ (${N(p.splitHalf * 2)} สือ)` : '',
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.splitHalf * 2);
            state.local.sentQuota = p.splitHalf;
            state.local.sentR = p.splitHalf;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'drought_cut';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'trade_iron';
            state.factions.yuan.affinity = Math.min(FORT.bothCap, cut(state.factions.yuan.affinity + 2, 0, 100));
            state.local.rebelAffinity = Math.min(FORT.bothCap, cut(state.local.rebelAffinity + 2, 0, 100));
            state.stats.usedTwoBooks = true;
            setFlag(state, 'autumn1352', 'split-both');
            addLog(state, 'choice', { text: 'แบ่งข้าวส่งประวิงเวลาทั้งฝ่ายหยวนและฝ่ายผ้าแดงอย่างละส่วน' });
            return {
              summary: 'ทั้งสองฝ่ายต่างรับข้าวไปอย่างไม่สบอารมณ์นัก แต่ก็ยังพอประวิงเวลาไม่ให้ยกทัพมาเหยียบด่านในทันที',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวรวมสองฝ่าย -${N(p.splitHalf * 2)} สือ` },
                { kind: 'good', text: 'เลี่ยงการแตกหักทันทีกับทั้งสองฝ่ายได้ชั่วคราว' },
                { kind: 'bad', text: 'ทั้งสองฝ่ายรู้ทันว่าท่านเดินสองบัญชี ความไว้วางใจจึงถูกจำกัดเพดาน' },
              ],
            };
          },
        },
        {
          id: 'keep-all',
          label: 'ปิดยุ้งเก็บข้าวไว้เลี้ยงป้อม ไม่ส่งให้ฝ่ายใดทั้งสิ้น',
          tone: 'risk',
          costText: 'ไม่เสียข้าว',
          hint: 'รักษาเสบียงเต็มยุ้งไว้ปั้นขั้นป้อมและได้ใจชาวบ้าน แต่ทั้งสองฝ่ายจะเริ่มเพ่งเล็งท่าน',
          disabledReason: () => '',
          resolve(state) {
            state.local.sentQuota = 0;
            state.local.sentR = 0;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'refuse';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'polite_no';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 12, 0, 100);
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 10, 0, 100);
            state.home.heart = cut(state.home.heart + 5, 0, 100);
            state.home.fame = cut(state.home.fame + 4, 0, 100);
            setFlag(state, 'autumn1352', 'keep-all');
            addLog(state, 'choice', { text: 'เก็บข้าวเต็มยุ้งเพื่อสร้างป้อม ปฏิเสธทั้งส่วยหยวนและคำขอผ้าแดง' });
            return {
              summary: 'ท่านประกาศก้องหน้ายุ้งว่าข้าวทุกเมล็ดมีไว้เลี้ยงลูกหลานและทหารในเขตนี้ ชาวบ้านส่งเสียงเชียร์แต่นายทหารต่างรู้ว่าต้องเร่งสร้างกำแพงให้ทัน',
              bullets: [
                { kind: 'good', text: 'เก็บข้าวไว้ครบเต็มยุ้ง ใจชาวบ้านและชื่อเสียงเพิ่มขึ้น' },
                { kind: 'bad', text: 'ความสัมพันธ์กับทั้งหยวนและผ้าแดงลดลง' },
              ],
            };
          },
        },
      ];
    },
  },

  'refugee-wave-1353': {
    id: 'refugee-wave-1353',
    category: 'crisis',
    mandatory: true,
    defaultOptionId: 'close-gate',
    picture: 'big:refugee',
    speakerRole: 'starving',
    pinLabel: 'คลื่นคนปี 1353',
    pinIcon: 'people',
    pinPos: [195, 396],
    buildParams(S) {
      return {
        crowd: Math.max(60, R(S.local.crowd || FORT.wave[2])),
        vetSilver: 45,
      };
    },
    title: (_S, p) => `คลื่นอพยพใหญ่และทหารแตกทัพราว ${N(p.crowd)} คนมุ่งหน้าสู่ป้อม`,
    text: (_S, p) =>
      `ฤดูร้อน ค.ศ. 1353 แคว้นเจียงหวยระส่ำระสายหนัก หลังข่าวจางซื่อเฉิงลุกขึ้นที่เกาโหย่ว ชาวบ้านหนีศึกและอดีตทหารแตกทัพปะปนกันราว ${N(p.crowd)} คนมาถึงหน้าด่าน`,
    options(S, p) {
      const crowd = p.crowd;
      const baseOpts = CHOICE_DEFS['refugee-wave'].options(S, p);
      // แทรกตัวเลือกพิเศษ veteran-deserters แทน porridge-camp เพื่อให้ได้ทั้งประชากรและทหารผ่านศึก/ม้า!
      const openAll = baseOpts.find(o => o.id === 'open-all');
      const admitFit = baseOpts.find(o => o.id === 'admit-fit');
      const closeGate = baseOpts.find(o => o.id === 'close-gate');
      return [
        {
          ...openAll,
          resolve(state, rng) {
            setFlag(state, 'refugee1353', 'open-all');
            return openAll.resolve(state, rng);
          },
        },
        {
          id: 'veteran-deserters',
          label: 'รับผู้อพยพและคัดทหารแตกทัพพร้อมอาวุธเข้าประจำป้อม',
          tone: 'bold',
          costText: `จ่ายเงิน ${N(p.vetSilver)} ตำลึง`,
          hint: 'รับชาวบ้านส่วนหนึ่งเข้าเขตพร้อมเกณฑ์ทหารผ่านศึกและม้าศึกบางส่วนเข้ากองทันที (ไม่กินคำสั่ง)',
          disabledReason: state => (state.home.silver < p.vetSilver ? `เงินไม่พอ (${N(p.vetSilver)} ตำลึง)` : ''),
          resolve(state, rng) {
            state.home.silver = Math.max(0, state.home.silver - p.vetSilver);
            const civIn = R(crowd * 0.62);
            const handsIn = R(civIn * 0.52);
            const vetIn = randInt(rng, 18, 28);
            const cavGain = Math.min(6, Math.floor(vetIn * 0.2));
            const swordGain = Math.floor((vetIn - cavGain) * 0.45);
            const spearGain = vetIn - cavGain - swordGain;
            const movedOn = Math.max(0, crowd - civIn - vetIn);
            const foes = R(movedOn * 0.08);

            state.home.civ += civIn;
            state.home.hands += handsIn;
            state.home.tents += civIn;
            const oldMen = state.home.men;
            state.home.men += vetIn;
            state.home.units ||= { spear: oldMen, sword: 0, ranged: 0, cav: 0 };
            state.home.units.spear += spearGain;
            state.home.units.sword += swordGain;
            state.home.units.cav += cavGain;
            syncUnitsToMen(state);
            state.home.arms += vetIn;
            state.home.vet = Math.min(2, (state.home.vet * oldMen + 1.0 * vetIn) / Math.max(1, state.home.men));
            state.local.refused = movedOn;
            state.local.foes += foes;
            state.home.heart = cut(state.home.heart + 4, 0, 100);
            state.home.fame = cut(state.home.fame + 8, 0, 100);
            state.crisis = null;
            setFlag(state, 'refugee1353', 'veteran-deserters');
            addPlayerXp(state, 'war', 1);
            addLog(state, 'admit', { n: civIn, no: movedOn, foes });
            return {
              summary: 'ท่านรับครอบครัวชาวบ้านเข้าเขตและจัดเบี้ยหวัดดึงทหารแตกทัพเข้าประจำกองทันที เสริมเขี้ยวเล็บให้ป้อมก่อนพายุปลายปี',
              bullets: [
                { kind: 'warn', text: `จ่ายเงินจัดกอง -${N(p.vetSilver)} ตำลึง` },
                { kind: 'good', text: `ได้ราษฎร +${N(civIn)} คน (แรงงาน +${N(handsIn)} คน)` },
                { kind: 'good', text: `ได้ทหารผ่านศึก +${N(vetIn)} คนพร้อมอาวุธครบ (หอก +${spearGain} · ดาบ +${swordGain} · ม้า +${cavGain})` },
              ],
            };
          },
        },
        {
          ...admitFit,
          resolve(state, rng) {
            setFlag(state, 'refugee1353', 'admit-fit');
            return admitFit.resolve(state, rng);
          },
        },
        {
          ...closeGate,
          resolve(state, rng) {
            setFlag(state, 'refugee1353', 'close-gate');
            return closeGate.resolve(state, rng);
          },
        },
      ];
    },
  },

  'pre-climax-offer': {
    id: 'pre-climax-offer',
    category: 'politics',
    mandatory: true,
    defaultOptionId: 'keep-counsel',
    picture: 'story:council',
    speakerRole: 'envoy',
    pinLabel: 'ข้อเสนอก่อนพายุ',
    pinIcon: 'star',
    pinPos: [195, 250],
    buildParams() {
      return { armsSilver: 65, riceGift: 80 };
    },
    title: () => 'ทูตลับยื่นข้อเสนอส่งเสบียงและอาวุธก่อนหน้าหนาวตัดสินชะตา',
    text: () =>
      'ฤดูใบไม้ร่วง ค.ศ. 1353 — เหลือเวลาเพียงฤดูเดียวก่อนทูตทั้งสองฝ่ายจะมาบีบหน้าป้อม นายหน้าค้าอาวุธและทูตลับจากสองค่ายต่างลอบเข้าพบในยามค่ำ เสนอทางเลือกสุดท้ายให้ท่านเตรียมพร้อมก่อนศึกใหญ่',
    options(_S, p) {
      return [
        {
          id: 'buy-war-stock',
          label: 'เหมาซื้ออาวุธและลูกธนูตุนเข้าคลังป้อม',
          tone: 'bold',
          costText: `จ่ายเงิน ${N(p.armsSilver)} ตำลึง`,
          hint: 'เสริมอาวุธและขวัญทหารในป้อมทันทีโดยไม่ผูกมัดกับฝ่ายใด',
          disabledReason: state => (state.home.silver < p.armsSilver ? `เงินไม่พอ (${N(p.armsSilver)} ตำลึง)` : ''),
          resolve(state, rng) {
            state.home.silver = Math.max(0, state.home.silver - p.armsSilver);
            const armsGain = randInt(rng, 25, 38);
            const ironGain = randInt(rng, 30, 45);
            state.home.arms += armsGain;
            state.home.iron += ironGain;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'skipped';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'skipped';
            setFlag(state, 'preClimax', 'buy-war-stock');
            addPlayerXp(state, 'war', 1);
            addLog(state, 'choice', { text: `ซื้ออาวุธตุนก่อนศึกใหญ่ปลายปี 1353 ได้อาวุธ +${armsGain} ชุด` });
            return {
              summary: 'ลังหัวหอก เหล็กตีดาบ และลูกธนูถูกขนเข้าคลังป้อมกลางดึก ทหารประจำกำแพงต่างฮึกเหิมพร้อมรับศึก',
              bullets: [
                { kind: 'warn', text: `จ่ายเงินคลัง -${N(p.armsSilver)} ตำลึง` },
                { kind: 'good', text: `ได้อาวุธ +${N(armsGain)} ชุด และเหล็ก +${N(ironGain)} ชั่ง` },
              ],
            };
          },
        },
        {
          id: 'signal-yuan',
          label: 'ส่งข้าวบำรุงล่วงหน้าให้ราชสำนักหยวนเพื่อปูทางขอกำลังเสริม',
          tone: 'cautious',
          costText: `ส่งข้าว ${N(p.riceGift)} สือ`,
          hint: 'ยกระดับความไว้ใจจากฝ่ายหยวนให้พร้อมส่งกำลังเสริมในศึกหน้าหนาว แต่ฝ่ายผ้าแดงจะระแวงหนักขึ้น',
          disabledReason: state => (state.home.store < p.riceGift ? `ข้าวยุ้งหลวงไม่พอ (${N(p.riceGift)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.riceGift);
            state.local.sentQuota = p.riceGift;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'full';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'skipped';
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity + 16, 0, 100);
            state.local.rebelAffinity = cut(state.local.rebelAffinity - 8, 0, 100);
            setFlag(state, 'preClimax', 'signal-yuan');
            addLog(state, 'choice', { text: 'ส่งข้าวบำรุงล่วงหน้าให้ฝ่ายหยวนเพื่อปูทางความร่วมมือในฤดูหนาว' });
            return {
              summary: 'ทูตลับของทางการหยวนยิ้มรับพร้อมสัญญาว่าจะเสนอชื่อป้อมของท่านต่อแม่ทัพใหญ่ให้ส่งกองหนุนมาช่วยยามคับขัน',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวบำรุงล่วงหน้า -${N(p.riceGift)} สือ` },
                { kind: 'good', text: 'ความสัมพันธ์กับราชสำนักหยวนพุ่งสูงขึ้นมาก' },
                { kind: 'bad', text: 'ฝ่ายผ้าแดงระแวงท่านมากขึ้น' },
              ],
            };
          },
        },
        {
          id: 'signal-rebel',
          label: 'ส่งข้าวบำรุงล่วงหน้าให้กลุ่มผ้าแดงเพื่อผูกพันธมิตรก่อนหน้าหนาว',
          tone: 'bold',
          costText: `ส่งข้าว ${N(p.riceGift)} สือ`,
          hint: 'ยกระดับไมตรีกับฝ่ายผ้าแดงให้พร้อมส่งกองหนุนในศึกหน้าหนาว แต่ราชสำนักหยวนจะยิ่งขุ่นเคือง',
          disabledReason: state => (state.home.store < p.riceGift ? `ข้าวยุ้งหลวงไม่พอ (${N(p.riceGift)} สือ)` : ''),
          resolve(state) {
            state.home.store = Math.max(0, state.home.store - p.riceGift);
            state.local.sentR = p.riceGift;
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'skipped';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'full';
            state.local.rebelAffinity = cut(state.local.rebelAffinity + 16, 0, 100);
            state.factions.yuan.affinity = cut(state.factions.yuan.affinity - 8, 0, 100);
            setFlag(state, 'preClimax', 'signal-rebel');
            addLog(state, 'choice', { text: 'ส่งข้าวบำรุงล่วงหน้าให้กลุ่มผ้าแดงเพื่อปูทางพันธมิตรก่อนฤดูหนาว' });
            return {
              summary: 'ผู้ส่งสารผ้าแดงรับข้าวพร้อมมอบป้ายสัญญาณกลับคืน ยืนยันว่าหากท่านยืนข้างพวกเขาท้ายปีจะมีกองหนุนมาถึงหน้าป้อม',
              bullets: [
                { kind: 'warn', text: `ส่งข้าวบำรุงล่วงหน้า -${N(p.riceGift)} สือ` },
                { kind: 'good', text: 'ความสัมพันธ์กับฝ่ายผ้าแดงพุ่งสูงขึ้นมาก' },
                { kind: 'bad', text: 'ราชสำนักหยวนขุ่นเคืองมากขึ้น' },
              ],
            };
          },
        },
        {
          id: 'keep-counsel',
          label: 'ปิดประตูไม่รับข้อเสนอลับ เก็บข้าวและเงินไว้ตัดสินใจหน้างาน',
          tone: 'cautious',
          costText: 'ไม่เสียทรัพยากร',
          hint: 'รักษาทรัพยากรทั้งหมดไว้เต็มร้อยและคงอิสระในการตัดสินใจในฤดูหนาว',
          disabledReason: () => '',
          resolve(state) {
            state.local.dutyState.quotaDone = true;
            state.local.dutyState.quotaOutcome = 'skipped';
            state.local.dutyState.rebelDone = true;
            state.local.dutyState.rebelOutcome = 'skipped';
            state.home.heart = cut(state.home.heart + 3, 0, 100);
            setFlag(state, 'preClimax', 'keep-counsel');
            addLog(state, 'choice', { text: 'ปฏิเสธข้อเสนอลับทุกฝ่าย เก็บกำลังไว้ตัดสินใจปลายปี 1353' });
            return {
              summary: 'ท่านส่งทูตลับทุกค่ายกลับไปมือเปล่า เก็บทั้งเสบียงและเงินไว้รับมือชั่วโมงตัดสินในฤดูหนาว',
              bullets: [{ kind: 'good', text: 'รักษาเสบียงและเงินไว้ครบทุกหน่วย พร้อมใจชาวบ้านที่มั่นคงขึ้น' }],
            };
          },
        },
      ];
    },
  },
});

function hasQueuedId(S, id) {
  return (S.local?.choiceQueue || []).some(item => item.id === id);
}

function cooldownReady(S, id, cooldownSeasons) {
  const rec = S.local?.choiceHistory?.[id];
  if (!rec) return true;
  return seasonIndex(S) - rec.lastT >= cooldownSeasons;
}

function pushChoice(S, id, { forceOpen = false, forceDeferred = false } = {}) {
  const def = CHOICE_DEFS[id];
  if (!def) return null;
  S.local.choiceQueue ||= [];
  if (hasQueuedId(S, id)) return null;
  const t = seasonIndex(S);
  const instanceId = `${id}@${t}`;
  if (S.local.choiceQueue.some(x => x.instanceId === instanceId)) return null;

  // INV-PACING-1: บังคับ Auto-Popup <= 1 หน้าต่างหลักต่อฤดู (ถ้ามี World Event Modal หรือ Incident ค้างอยู่ เรื่องที่เพิ่มต้อง deferred: true)
  const alreadyHasAutoOpen =
    Boolean(S.events?.activeModal) ||
    Boolean(getPendingIncident(S)) ||
    S.local.choiceQueue.some(x => !x.deferred);
  const deferred = forceOpen ? false : forceDeferred || alreadyHasAutoOpen;
  if (forceOpen) {
    for (const item of S.local.choiceQueue) item.deferred = true;
  }

  const inst = {
    instanceId,
    id,
    seasonT: t,
    mandatory: Boolean(def.mandatory),
    deferred,
    params: def.buildParams ? def.buildParams(S) : {},
  };
  if (forceOpen) {
    S.local.choiceQueue.unshift(inst);
  } else {
    S.local.choiceQueue.push(inst);
  }
  return inst;
}

// เรียกท้าย startSeason(S) เพื่อจัดคิว Story Dilemmas ประจำฤดู (12-Turn Scripted Demo Arc + INV-PACING-1)
export function enqueueSeasonChoices(S) {
  S.local.choiceQueue ||= [];
  S.local.choiceHistory ||= {};
  S.local.storyFlags ||= {};
  S.local.dutyState ||= createDefaultDutyState();
  S.local.lastChoiceOutcome = null;

  const curT = seasonIndex(S);
  // ล้าง optional choices จากฤดูเก่าที่ผู้เล่นไม่ได้เปิดดู
  S.local.choiceQueue = S.local.choiceQueue.filter(item => item.seasonT === curT || item.mandatory);

  // ========== โหมดเดโม่ 12 ฤดู (t = 0..11, ค.ศ. 1351–1353): เนื้อเรื่องเรียงบทไม่วนซ้ำ ==========
  if (curT < FORT.act1Seasons) {
    switch (curT) {
      case 0: // ใบไม้ผลิ 1351
        pushChoice(S, 'yuan-corvee-1351');
        break;
      case 1: // ร้อน 1351 (red-turban World Event เด้งก่อน -> refugee-wave-1351 ปักหมุดรอ)
        pushChoice(S, 'refugee-wave-1351');
        break;
      case 2: // ใบไม้ร่วง 1351 (inc-bandit-tracks เด้งก่อน -> yuan-tax-1351 ปักหมุดรอ)
        pushChoice(S, 'yuan-tax-1351');
        break;
      case 3: // หนาว 1351
        pushChoice(S, 'winter-hoarder');
        break;
      case 4: // ใบไม้ผลิ 1352 (inc-huai-refugee-trade เด้งก่อน -> rebel-first-contact ปักหมุดรอ)
        pushChoice(S, 'rebel-first-contact');
        break;
      case 5: { // ร้อน 1352: คลื่นผู้อพยพ + Optional ปักหมุดตระกูลเมิ่ง
        pushChoice(S, 'refugee-wave-1352');
        const meng = (S.local.villages || []).find(v => v.id === 'meng');
        if (meng && !meng.in) {
          pushChoice(S, 'meng-ultimatum', { forceDeferred: true });
        }
        break;
      }
      case 6: // ใบไม้ร่วง 1352 (inc-camp-fever เด้งก่อน -> autumn-levy-1352 ปักหมุดรอ)
        pushChoice(S, 'autumn-levy-1352');
        break;
      case 7: // หนาว 1352 (inc-bitter-blizzard เด้งก่อน -> rebel-shelter ปักหมุดรอ)
        pushChoice(S, 'rebel-shelter');
        break;
      case 8: // ใบไม้ผลิ 1353: court-patronage (ถ้าหยวน >= 55) หรือ soldiers-extort + Optional คาราวานเหล็ก
        S.local.dutyState.draftDone = true;
        S.local.dutyState.draftOutcome = 'skipped';
        if ((S.factions?.yuan?.affinity ?? 50) >= 55) {
          pushChoice(S, 'court-patronage');
        } else {
          pushChoice(S, 'soldiers-extort');
        }
        pushChoice(S, 'iron-caravan', { forceDeferred: true });
        break;
      case 9: // ร้อน 1353 (inc-locust-swarm เด้งก่อน -> refugee-wave-1353 ปักหมุดรอ)
        pushChoice(S, 'refugee-wave-1353');
        break;
      case 10: // ใบไม้ร่วง 1353 (inc-border-tension เด้งก่อน -> pre-climax-offer ปักหมุดรอ)
        pushChoice(S, 'pre-climax-offer');
        break;
      case 11: // หนาว 1353: ไม่แทรกดีเลมมาต้นฤดู เปิดทางให้เตรียมทัพรับ climax-two-envoys ท้ายฤดู
        break;
      default:
        break;
    }
    return S.local.choiceQueue;
  }

  // ========== โหมด 1354+ (เก็บไว้ใต้ระบบสำหรับอัปเดตบทต่อไป) ==========
  const yuanAlive = Boolean(S.factions?.yuan?.alive);
  const lord = S.diplomacy?.lord || null;
  const stance = S.player?.stance || 'independent';

  if (S.q === 0) {
    if (yuanAlive && lord !== 'rebel' && stance !== 'defiant' && !S.world?.modifiers?.yuanNoReinforce && !S.local.dutyState.draftDone && S.local.draftDue > 0) {
      pushChoice(S, 'yuan-corvee');
    } else if (!S.local.dutyState.draftDone) {
      S.local.dutyState.draftDone = true;
      S.local.dutyState.draftOutcome = 'skipped';
    }
  }
  if (S.q === 1 && S.local.crowd > 0) {
    pushChoice(S, 'refugee-wave');
  }
  if (S.q === 2) {
    if (yuanAlive && lord !== 'rebel' && stance !== 'defiant' && !S.local.dutyState.quotaDone && S.local.quotaDue > 0) {
      pushChoice(S, 'yuan-tax-envoy');
    } else if (!S.local.dutyState.quotaDone) {
      S.local.dutyState.quotaDone = true;
      S.local.dutyState.quotaOutcome = 'skipped';
    }
    if (S.local.rebelUnlocked && lord !== 'yuan' && !S.local.dutyState.rebelDone && S.local.rebelDue > 0) {
      pushChoice(S, 'rebel-grain-ask');
    } else if (!S.local.dutyState.rebelDone) {
      S.local.dutyState.rebelDone = true;
      S.local.dutyState.rebelOutcome = 'skipped';
    }
  }
  if (S.local.choiceQueue.length < 2) {
    const roll = mulberry32(((S.seed * 131) ^ (curT * 977) ^ 0x51a3) >>> 0)();
    if (S.year >= 1355 && canDeclareIndependence(S) && !S.local.choiceHistory['break-vassalage']) {
      pushChoice(S, 'break-vassalage');
    } else if (S.year >= 1355 && S.events?.fired?.toqto && cooldownReady(S, 'toqto-deserters', 8)) {
      pushChoice(S, 'toqto-deserters');
    } else if ((S.q === 1 || S.q === 3) && (S.home.iron < 120 || roll < 0.35) && cooldownReady(S, 'iron-caravan', 4)) {
      pushChoice(S, 'iron-caravan');
    }
  }
  return S.local.choiceQueue;
}

export function enqueueManualChoice(S, id) {
  return pushChoice(S, id, { forceOpen: true });
}

export function getActiveChoiceInstance(S) {
  const q = S?.local?.choiceQueue;
  if (!Array.isArray(q) || q.length === 0) return null;
  return q.find(item => !item.deferred) || null;
}

export function getDeferredChoices(S) {
  const q = S?.local?.choiceQueue;
  if (!Array.isArray(q)) return [];
  return q.filter(item => item.deferred);
}

export function getMandatoryPendingChoices(S) {
  const q = S?.local?.choiceQueue;
  if (!Array.isArray(q)) return [];
  return q.filter(item => item.mandatory);
}

export function getChoiceDef(id) {
  return CHOICE_DEFS[id] || null;
}

// คืน View Model สำหรับ UI (โชว์เฉพาะ costText + hint ห้ามส่งตัวเลขผลลัพธ์ล่วงหน้า!)
export function getChoiceView(S, instance) {
  if (!instance) return null;
  const def = CHOICE_DEFS[instance.id];
  if (!def) return null;
  const p = instance.params || {};
  const rawOpts = def.options(S, p);
  const speakerSeed = ((S.seed * 31) ^ (instance.seasonT * 17) ^ hashString(instance.id)) & 0x7fffffff;

  return {
    instanceId: instance.instanceId,
    id: instance.id,
    category: def.category,
    mandatory: Boolean(instance.mandatory),
    canDefer: S.turnPhase === 'play',
    picture: def.picture,
    speakerRole: def.speakerRole,
    speakerSeed,
    title: def.title(S, p),
    text: def.text(S, p),
    options: rawOpts.map(opt => {
      const reason = opt.disabledReason ? opt.disabledReason(S, p) : '';
      return {
        id: opt.id,
        label: opt.label,
        tone: opt.tone || 'cautious',
        costText: opt.costText || '',
        hint: opt.hint || '',
        disabled: Boolean(reason),
        disabledReason: reason || '',
      };
    }),
  };
}

export function deferActiveChoice(S, instanceId) {
  const q = S?.local?.choiceQueue;
  if (!Array.isArray(q)) return false;
  const item = q.find(x => x.instanceId === instanceId);
  if (!item) return false;
  item.deferred = true;
  return true;
}

export function openDeferredChoice(S, instanceId) {
  const q = S?.local?.choiceQueue;
  if (!Array.isArray(q)) return false;
  const idx = q.findIndex(x => x.instanceId === instanceId);
  if (idx < 0) return false;
  const [item] = q.splice(idx, 1);
  for (const other of q) other.deferred = true;
  item.deferred = false;
  q.unshift(item);
  return true;
}

export function resolveChoice(S, instanceId, optionId) {
  const q = S?.local?.choiceQueue;
  if (!Array.isArray(q)) return { ok: false, error: 'ไม่มีเรื่องค้างให้ตัดสินใจ', idempotent: true };
  const idx = q.findIndex(x => x.instanceId === instanceId);
  if (idx < 0) {
    return { ok: false, error: 'เรื่องนี้ตัดสินใจไปแล้ว', idempotent: true };
  }
  const inst = q[idx];
  const def = CHOICE_DEFS[inst.id];
  if (!def) {
    q.splice(idx, 1);
    return { ok: false, error: 'ไม่พบข้อมูลอีเวนท์' };
  }
  const p = inst.params || {};
  const rawOpts = def.options(S, p);
  const opt = rawOpts.find(o => o.id === optionId);
  if (!opt) {
    return { ok: false, error: 'ไม่พบตัวเลือกนี้' };
  }
  const dis = opt.disabledReason ? opt.disabledReason(S, p) : '';
  if (dis) {
    return { ok: false, error: dis };
  }

  const rng = choiceRng(S, inst.instanceId, opt.id);
  const res = opt.resolve(S, rng);

  // ลบออกจากคิวทันที + บันทึกประวัติ (Idempotent!)
  q.splice(idx, 1);
  S.local.choiceHistory ||= {};
  const prev = S.local.choiceHistory[inst.id] || { count: 0, lastT: -1, lastOption: null };
  S.local.choiceHistory[inst.id] = {
    count: prev.count + 1,
    lastT: seasonIndex(S),
    lastOption: opt.id,
  };

  const speakerSeed = ((S.seed * 31) ^ (inst.seasonT * 17) ^ hashString(inst.id)) & 0x7fffffff;
  const outcomeCard = {
    instanceId: inst.instanceId,
    id: inst.id,
    optionId: opt.id,
    title: def.title(S, p),
    choiceLabel: opt.label,
    picture: def.picture,
    speakerRole: def.speakerRole,
    speakerSeed,
    summary: res.summary || '',
    bullets: Array.isArray(res.bullets)
      ? res.bullets.map(b => ({ kind: b.kind || 'warn', text: String(b.text || '') }))
      : [],
  };
  S.local.lastChoiceOutcome = outcomeCard;
  return { ok: true, outcome: outcomeCard };
}

export function acknowledgeChoiceOutcome(S) {
  if (!S?.local) return false;
  S.local.lastChoiceOutcome = null;
  return true;
}

// สำหรับ Headless Bot / Test Fallback เมื่อจบฤดูโดยยังมี mandatory choice ค้าง
export function resolveRemainingMandatoryChoices(S) {
  const resolved = [];
  let guard = 0;
  while (guard++ < 10) {
    const next = (S.local?.choiceQueue || []).find(item => item.mandatory);
    if (!next) break;
    const def = CHOICE_DEFS[next.id];
    const optId = def?.defaultOptionId || def?.options(S, next.params || {})[0]?.id;
    const r = resolveChoice(S, next.instanceId, optId);
    if (r.ok) {
      resolved.push(r.outcome);
      acknowledgeChoiceOutcome(S);
    } else {
      // ป้องกัน loop ไม่จบถ้าเกิดสถานะผิดปกติ
      S.local.choiceQueue = S.local.choiceQueue.filter(x => x.instanceId !== next.instanceId);
    }
  }
  return resolved;
}

// Static validator ตาม INV-1 & INV-5 (ตรวจใน tests/engine.test.js)
export function validateChoiceRegistry(catalog, zeroState) {
  const issues = [];
  const validBig = new Set(Object.keys(catalog?.big_events || {}));
  const validStory = new Set(Object.keys(catalog?.story_pictures || {}));
  const validRoles = new Set(Object.keys(catalog?.faces?.random_roles || {}));

  for (const [id, def] of Object.entries(CHOICE_DEFS)) {
    const [group, key] = String(def.picture || '').split(':');
    if (group === 'big' && !validBig.has(key)) {
      issues.push(`${id}: invalid big picture "${def.picture}"`);
    } else if (group === 'story' && !validStory.has(key)) {
      issues.push(`${id}: invalid story picture "${def.picture}"`);
    } else if (group !== 'big' && group !== 'story') {
      issues.push(`${id}: unsupported picture group "${def.picture}"`);
    }

    if (!validRoles.has(def.speakerRole)) {
      issues.push(`${id}: invalid speakerRole "${def.speakerRole}" (not in catalog random_roles)`);
    }

    if (zeroState) {
      const p = def.buildParams ? def.buildParams(zeroState) : {};
      const opts = def.options(zeroState, p);
      const enabledCount = opts.filter(o => !(o.disabledReason && o.disabledReason(zeroState, p))).length;
      if (enabledCount < 1) {
        issues.push(`${id}: soft-lock! 0 enabled options when all resources are 0`);
      }
      if (!opts.some(o => o.id === def.defaultOptionId && !(o.disabledReason && o.disabledReason(zeroState, p)))) {
        issues.push(`${id}: defaultOptionId "${def.defaultOptionId}" is missing or disabled at 0 resources`);
      }
    }
  }
  return { ok: issues.length === 0, issues };
}
