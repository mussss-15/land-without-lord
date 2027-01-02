// หอจารึกแผ่นดิน: โปรไฟล์ถาวรข้ามรอบ (lwl-profile-v1), ความสำเร็จ 30 ตรา (4 บท) และทำเนียบขุนศึก 16 นาย
// แยกขาดจากเซฟรอบเล่น (save-systems / roguelike) — Plain Data 100% รันใน Node และเบราว์เซอร์ได้ทั้งหมด

export const PROFILE_KEY = 'lwl-profile-v1';
export const PROFILE_VERSION = 1;

export const CHAPTER_META = Object.freeze({
  1: { id: 1, title: 'ยุคที่ 1: ไฟลุกท่วมลุ่มหวย', years: 'ค.ศ. 1351–1353', open: true },
  2: { id: 2, title: 'ยุคที่ 2: ขุนศึกชิงหัวเมือง', years: 'ค.ศ. 1354–1359', open: false },
  3: { id: 3, title: 'ยุคที่ 3: มหาสงครามแยงซี', years: 'ค.ศ. 1360–1364', open: false },
  4: { id: 4, title: 'ยุคที่ 4: ชิงบัลลังก์แผ่นดิน', years: 'ค.ศ. 1365–1368', open: false },
});

export const WARLORD_BLOCS = Object.freeze([
  {
    id: 'yuan',
    title: 'ราชสำนักต้าหยวน',
    short: 'ต้าหยวน',
    desc: 'อำนาจหลวงแห่งต้าตูและทัพม้าภาคเหนือ',
  },
  {
    id: 'zhu',
    title: 'ฝ่ายจูหยวนจาง',
    short: 'ฝ่ายจู',
    desc: 'ขั้วอำนาจใหม่แห่งเจียงหนานและจี๋ชิ่ง',
  },
  {
    id: 'song',
    title: 'ก๊กผ้าแดง · ราชวงศ์ซ่ง',
    short: 'ผ้าแดง–ซ่ง',
    desc: 'กองทัพโพกผ้าแดงสายเหนือผู้จุดไฟลุกฮือ',
  },
  {
    id: 'rivals',
    title: 'ก๊กอิสระ · แยงซี–ซื่อชวน',
    short: 'ก๊กอิสระ',
    desc: 'แคว้นฮั่น แคว้นโจว แคว้นเซี่ย และเจ้าทะเล',
  },
]);

function joinedCount(S) {
  return (S?.local?.villages || []).filter(v => v.in).length;
}

// ความสำเร็จ 30 ตรา แบ่งตาม 4 บทประวัติศาสตร์ (บทที่ 1 = 12 ตราปลดได้จริงวันนี้, บทที่ 2–4 = บทละ 6 ตรา)
export const ACHIEVEMENT_DEFS = Object.freeze([
  // ---------- บทที่ 1: ปฐมบทลุ่มน้ำหวย (12 ตรา — ปลดได้จริง) ----------
  {
    id: 'ach-bandit-hunter',
    act: 1,
    icon: 'war',
    title: 'มือปราบสันเขา',
    desc: 'นำกำลังขึ้นเขากวาดล้างรังโจรป่าได้สำเร็จ',
    check: S => Boolean(S?.local?.campCleared),
  },
  {
    id: 'ach-bailiff',
    act: 1,
    icon: 'seal',
    title: 'ตราตั้งนายตำบล',
    desc: 'ถวายฎีกาจนได้รับแต่งตั้งเป็นนายตำบลอย่างเป็นทางการ',
    check: S => S?.player?.rank === 'r2' || S?.player?.rank === 'r3',
  },
  {
    id: 'ach-fort-builder',
    act: 1,
    icon: 'b_wall',
    title: 'สถาปนาป้อมลุ่มหวย',
    desc: 'ยกระดับหมู่บ้านชายแดนขึ้นเป็นขั้นป้อมได้สำเร็จ',
    check: S => (S?.tier || 1) >= 2,
  },
  {
    id: 'ach-county-magistrate',
    act: 1,
    icon: 'star',
    title: 'นายอำเภอแห่งลุ่มน้ำ',
    desc: 'ขยายฐานปกครองขึ้นเป็นเขตอำเภอและครองยศนายอำเภอ',
    check: S => S?.player?.rank === 'r3' || (S?.tier || 1) >= 3,
  },
  {
    id: 'ach-peaceful-five',
    act: 1,
    icon: 'diplomacy',
    title: 'ร่มโพธิ์ห้าหมู่บ้าน',
    desc: 'รวมหมู่บ้านรอบข้างครบทั้ง 5 แห่งด้วยไมตรีโดยไม่ใช้กำลังเข้ายึด',
    check: S => joinedCount(S) >= 5 && (S?.stats?.tookByForce || 0) === 0,
  },
  {
    id: 'ach-iron-fist',
    act: 1,
    icon: 'atk',
    title: 'คมดาบสยบตำบล',
    desc: 'นำกำลังบุกยึดหมู่บ้านรอบข้างมาอยู่ใต้ธงอย่างน้อย 2 แห่ง',
    check: S => (S?.stats?.tookByForce || 0) >= 2,
  },
  {
    id: 'ach-four-branches',
    act: 1,
    icon: 'army',
    title: 'ทัพสี่เหล่าสมบูรณ์',
    desc: 'จัดตั้งกำลังพลครบทั้งพลหอก พลดาบ พลยิง และกองม้าพร้อมกัน',
    check: S => {
      const u = S?.home?.units;
      return Boolean(u && u.spear > 0 && u.sword > 0 && u.ranged > 0 && u.cav > 0);
    },
  },
  {
    id: 'ach-tactician',
    act: 1,
    icon: 'fire',
    title: 'จอมกลศึกกลางสนาม',
    desc: 'เอาชนะศึกด้วยการสั่งใช้กลศึกพลิกเกมในสนามรบ',
    check: S => (S?.stats?.tricksWon || 0) > 0,
  },
  {
    id: 'ach-zero-starve',
    act: 1,
    icon: 'rice',
    title: 'ยุ้งฉางไร้คนอด',
    desc: 'ผ่านพ้น 12 ฤดูแห่งปฐมบทโดยไม่มีชาวบ้านอดตาย',
    check: S => (S?.done || 0) >= 12 && !S?.stats?.over && (S?.stats?.hungry || 0) < 5,
  },
  {
    id: 'ach-independent-fort',
    act: 1,
    icon: 'defend',
    title: 'ธงอิสระไม่ก้มหัว',
    desc: 'ยืนหยัดชนะศึกตัดสินปลายปี ค.ศ. 1353 โดยไม่ขึ้นต่อฝ่ายใด',
    check: S =>
      (S?.tier || 1) >= 2 &&
      Boolean(S?.stats?.closeWin) &&
      !S?.diplomacy?.lord &&
      (S?.stats?.closeSide === 'stand-alone' ||
        S?.stats?.closeSide === 'none' ||
        S?.stats?.closeSide === 'both' ||
        S?.player?.stance === 'independent'),
  },
  {
    id: 'ach-loyal-bastion',
    act: 1,
    icon: 'edict',
    title: 'ป้อมภักดีต้าหยวน',
    desc: 'ชนะศึกตัดสินปลายปี ค.ศ. 1353 ในฐานะกำลังอิงราชสำนักหยวน',
    check: S =>
      (S?.tier || 1) >= 2 &&
      Boolean(S?.stats?.closeWin) &&
      (S?.stats?.closeSide === 'yuan' || S?.player?.stance === 'court_aligned'),
  },
  {
    id: 'ach-defiant-pact',
    act: 1,
    icon: 'book',
    title: 'หักด่านทัพหลวง',
    desc: 'ชนะศึกตัดสินปลายปี ค.ศ. 1353 หลังแข็งข้อต่อราชสำนักและยังชูธงตนเอง',
    check: S =>
      (S?.tier || 1) >= 2 &&
      Boolean(S?.stats?.closeWin) &&
      (S?.stats?.closeSide === 'rebel' || S?.player?.stance === 'defiant'),
  },

  // ---------- บทที่ 2: ขุนศึกครองเมือง (6 ตรา — ค.ศ. 1354–1359) ----------
  {
    id: 'ach-city-lord',
    act: 2,
    icon: 'seal',
    title: 'เจ้าเมืองเจียงหวย',
    desc: 'ก้าวสู่ตำแหน่งเจ้าเมืองเต็มขั้นและครอบครองหัวเมืองยุทธศาสตร์',
    check: S => S?.player?.rank === 'r4' || (S?.tier || 1) >= 4,
  },
  {
    id: 'ach-break-chains',
    act: 2,
    icon: 'war',
    title: 'หักโซ่ประกาศเอกราช',
    desc: 'ประกาศปลดแอกจากการเป็นเมืองขึ้นและต้านทัพปราบปรามได้สำเร็จ',
    check: S => Boolean(S?.diplomacy?.declaredIndependent && (S?.year || 1351) >= 1354),
  },
  {
    id: 'ach-toqto-storm',
    act: 2,
    icon: 'edict',
    title: 'ฉวยชัยหลังทัวทัวสิ้นอำนาจ',
    desc: 'รุกขยายอิทธิพลในช่วงที่ทัพกลางต้าหยวนแตกพ่าย ณ เกาโหย่ว',
    check: S => Boolean(S?.events?.fired?.toqto && (S?.tier || 1) >= 4),
  },
  {
    id: 'ach-jiqing-contest',
    act: 2,
    icon: 'atk',
    title: 'ชิงประตูเจียงหนาน',
    desc: 'เข้าถือครองเมืองจี๋ชิ่งหรือต้านศึกใหญ่กับกองทัพจูหยวนจาง',
    check: S => S?.world?.cities?.jiqing?.own === 'us',
  },
  {
    id: 'ach-sea-pact',
    act: 2,
    icon: 'coin',
    title: 'เส้นทางเกลือกับเจ้าทะเล',
    desc: 'เปิดเส้นทางค้าทางทะเลหรือเอาชนะกองเรือของฟางกั๋วเจิน',
    check: S => Boolean(S?.player?.tradedFang && (S?.year || 1351) >= 1355),
  },
  {
    id: 'ach-officer-loyalty',
    act: 2,
    icon: 'people',
    title: 'ขุนพลคู่ใจไร้แปรพักตร์',
    desc: 'ผ่านยุคขุนศึกโดยรักษานายทัพประจำการอย่างน้อย 3 นายโดยไม่มีผู้ใดแปรพักตร์',
    check: S =>
      (S?.year || 1351) >= 1358 &&
      (S?.officers?.list || []).filter(o => o.status === 'active').length >= 3 &&
      !(S?.officers?.list || []).some(o => o.status === 'betrayed'),
  },

  // ---------- บทที่ 3: ชิงความเป็นใหญ่ (6 ตรา — ค.ศ. 1360–1364) ----------
  {
    id: 'ach-poyang-fleet',
    act: 3,
    icon: 'fire',
    title: 'สยบกองเรือสามแสนแห่งโผหยาง',
    desc: 'ปราบกองเรือ 300,000 คนของเฉินโหย่วเลี่ยงในมหาศึกทะเลสาบโผหยาง',
    check: () => false,
  },
  {
    id: 'ach-wangbb-cavalry',
    act: 3,
    icon: 'defend',
    title: 'หักเขี้ยวทัพม้าหวังเป่าเป่า',
    desc: 'ต้านทานและตีแตกทัพม้าแดนเหนือของหวังเป่าเป่าแห่งต้าหยวน',
    check: () => false,
  },
  {
    id: 'ach-chaghan-iron',
    act: 3,
    icon: 'war',
    title: 'ฝ่าด่านทัพเหล็กเหอหนาน',
    desc: 'เอาชนะกองทัพขุนศึกเหล็กของฉาฮั่น เตมูร์ในศึกแนวเหนือ',
    check: () => false,
  },
  {
    id: 'ach-grand-warlord',
    act: 3,
    icon: 'star',
    title: 'ข้าหลวงมณฑลหรือเจ้าก๊ก',
    desc: 'ไต่เต้าสู่ตำแหน่งขั้น 5–6 กุมอำนาจระดับมณฑล',
    check: S => ['l5', 'l6', 'b5', 'b6'].includes(S?.player?.rank),
  },
  {
    id: 'ach-coalition-breaker',
    act: 3,
    icon: 'atk',
    title: 'ทลายแนวร่วมขุนศึก',
    desc: 'ต้านทานและตีแตกพันธมิตรขุนศึกหลายแคว้นที่ยกมารุมล้อม',
    check: () => false,
  },
  {
    id: 'ach-siege-master',
    act: 3,
    icon: 'b_wall',
    title: 'ทลายกำแพงเมืองหิน',
    desc: 'พิชิตเมืองปราการหินด้วยเครื่องศึกและกองทัพเต็มอัตรา',
    check: () => false,
  },

  // ---------- บทที่ 4: รวมแผ่นดิน (6 ตรา — ค.ศ. 1365–1368) ----------
  {
    id: 'ach-gusu-fall',
    act: 4,
    icon: 'diplomacy',
    title: 'ปิดฉากแคว้นโจวแห่งกูซู',
    desc: 'สยบจางซื่อเฉิงและรวมดินแดนอันมั่งคั่งแห่งเจียงหนาน',
    check: () => false,
  },
  {
    id: 'ach-dadu-gates',
    act: 4,
    icon: 'war',
    title: 'กรีฑาทัพเข้าประตูต้าตู',
    desc: 'พิชิตนครหลวงต้าตู ปิดฉากอำนาจราชวงศ์หยวนในแดนกลาง',
    check: S => S?.world?.cities?.dadu?.own === 'us',
  },
  {
    id: 'ach-emperor',
    act: 4,
    icon: 'star',
    title: 'สถาปนาราชวงศ์ใหม่ — องค์ฮ่องเต้',
    desc: 'ก้าวขึ้นครองราชบัลลังก์ในฐานะฮ่องเต้ผู้รวมแผ่นดินเป็นหนึ่ง',
    check: S => S?.player?.rank === 'b8',
  },
  {
    id: 'ach-chancellor',
    act: 4,
    icon: 'edict',
    title: 'ค้ำจุนบัลลังก์ — อัครเสนาบดี',
    desc: 'พิทักษ์ราชสำนักและครองตำแหน่งอัครเสนาบดีสูงสุดแห่งแผ่นดิน',
    check: S => S?.player?.rank === 'l8',
  },
  {
    id: 'ach-clean-record',
    act: 4,
    icon: 'book',
    title: 'ผู้พิชิตไร้รอยด่าง',
    desc: 'ปิดฉากมหาสงครามแผ่นดินโดยไม่เคยฉีกสัญญาและไม่เคยฆ่าเชลย',
    check: S =>
      (S?.year || 1351) >= 1368 &&
      (S?.player?.betrayedPact || 0) === 0 &&
      (S?.player?.killedPrisoners || 0) === 0,
  },
  {
    id: 'ach-legend-history',
    act: 4,
    icon: 'seal',
    title: 'จารึกนามเหนือพงศาวดาร',
    desc: 'ปราบขุนศึกคู่แข่งสำคัญครบทุกแคว้นและเปิดศักราชใหม่แห่งแผ่นดิน',
    check: () => false,
  },
]);

// ทำเนียบขุนศึกประวัติศาสตร์ 16 นาย แบ่งตามขั้วอำนาจ (ทุก id ตรงกับ Faces.HISTORY 100%)
export const WARLORD_CATALOG = Object.freeze([
  // --- ขั้วอำนาจ: ราชสำนักต้าหยวน (4 นาย) ---
  {
    id: 'toghto',
    act: 1,
    bloc: 'yuan',
    riseYear: 1351,
    th: 'ทัวทัว',
    zh: '脫脫',
    faction: 'ราชสำนักต้าหยวน',
    epithet: 'อัครเสนาบดีทัพกลาง',
    rumor: 'ขุนนางใหญ่ผู้สั่งเกณฑ์ไพร่พลทั่วลุ่มน้ำขุดคลองแม่น้ำฮวงโหและกุมกำลังหลักของราชสำนัก',
    bio: 'อัครเสนาบดีผู้คุมทัพกลางต้าหยวน เป็นเสาหลักสุดท้ายที่ค้ำจุนอำนาจราชสำนักก่อนเกิดวิกฤตการเมือง ณ เกาโหย่ว',
    discoverWhen: S => (S?.year || 1351) >= 1352 || Boolean(S?.events?.fired?.toqto),
  },
  {
    id: 'chaghan',
    act: 3,
    bloc: 'yuan',
    riseYear: 1355,
    th: 'ฉาฮั่น เตมูร์',
    zh: '察罕帖木兒',
    faction: 'ราชสำนักต้าหยวน',
    epithet: 'ขุนศึกเหล็กเหอหนาน',
    rumor: 'ขุนพลผู้จัดตั้งทัพอาสาท้องถิ่นจนกอบกู้ภาคกลางคืนให้ราชสำนักได้สำเร็จ',
    bio: 'บิดาบุญธรรมของหวังเป่าเป่า ผู้นำทัพภาคเหนือที่เข้มแข็งและเปี่ยมด้วยระเบียบวินัย',
    discoverWhen: S => Boolean(S?.events?.fired?.chaghan),
  },
  {
    id: 'wangbb',
    act: 3,
    bloc: 'yuan',
    riseYear: 1362,
    th: 'หวังเป่าเป่า',
    zh: '王保保',
    faction: 'ราชสำนักต้าหยวน',
    epithet: 'จอมทัพม้าแดนเหนือ (เคอเคอ เตมูร์)',
    rumor: 'ขุนพลหนุ่มผู้คุมทัพม้าเกราะเหล็กเร็วราวพายุ ว่ากันว่าเป็นชายผู้เดียวที่จูหยวนจางยังเกรงขาม',
    bio: 'ยอดแม่ทัพม้าแห่งต้าหยวน ตีโฉบฉวยรุนแรงในทุ่งราบ เป็นกำแพงเหล็กชิ้นสุดท้ายของแผ่นดินเหนือ',
    discoverWhen: () => false,
  },
  {
    id: 'toghon',
    act: 4,
    bloc: 'yuan',
    riseYear: 1351,
    th: 'โตกอน เตมูร์',
    zh: '妥懽帖睦爾',
    faction: 'ราชสำนักต้าหยวน',
    epithet: 'จักรพรรดิฮุ่ยจงแห่งต้าตู',
    rumor: 'โอรสสวรรค์ในพระราชวังต้าตู ผู้หลงใหลกลไกนาฬิกาและพิธีลับขณะที่แผ่นดินลุกเป็นไฟ',
    bio: 'จักรพรรดิองค์สุดท้ายของราชวงศ์หยวนในแดนกลาง จุดหมายปลายทางของทั้งผู้จะโค่นบัลลังก์และผู้จะค้ำจุนราชสำนัก',
    discoverWhen: S => Boolean(S?.events?.fired?.dadu),
  },

  // --- ขั้วอำนาจ: ฝ่ายจูหยวนจาง (4 นาย) ---
  {
    id: 'zhu',
    act: 2,
    bloc: 'zhu',
    riseYear: 1356,
    th: 'จูหยวนจาง',
    zh: '朱元璋',
    faction: 'ฝ่ายจู · เจียงหนาน',
    epithet: 'อดีตพระผู้ชิงบัลลังก์มังกร',
    rumor: 'ว่ากันว่ามีนายกองหนุ่มอดีตขอทานและนักบวชในเหาโจว กำลังสะสมทัพอย่างเงียบเชียบและไม่เคยปล่อยชัยชนะหลุดมือ',
    bio: 'ขุนศึกผู้ไต่เต้าจากชาวนาและพระธุดงค์ ยึดจี๋ชิ่งเป็นฐานที่มั่นและสร้างระเบียบทัพเข้มงวดที่สุดในเจียงหนาน',
    discoverWhen: S => Boolean(S?.events?.fired?.nanjing),
  },
  {
    id: 'xuda',
    act: 2,
    bloc: 'zhu',
    riseYear: 1356,
    th: 'สวีต๋า',
    zh: '徐達',
    faction: 'ฝ่ายจู',
    epithet: 'แม่ทัพใหญ่พู่แดง',
    rumor: 'ยอดแม่ทัพสายวางค่ายและเดินทัพที่กล่าวขานกันว่าไม่เคยพ่ายศึกใหญ่แม้แต่ครั้งเดียว',
    bio: 'ขุนพลเอกผู้สุขุมรอบคอบ เชี่ยวชาญการล้อมเมืองและการคุมแนวรบใหญ่ เป็นคู่ปรับที่น่าเกรงขามที่สุดในสนามเปิด',
    discoverWhen: () => false,
  },
  {
    id: 'chang',
    act: 2,
    bloc: 'zhu',
    riseYear: 1356,
    th: 'ฉางอวี้ชุน',
    zh: '常遇春',
    faction: 'ฝ่ายจู',
    epithet: 'ขุนพลทะลวงฟันหมื่นทัพ',
    rumor: 'นักรบผู้ประกาศกร้าวว่าจะนำทัพแสนนายกวาดล้างทุกแนวรับที่ขวางหน้า',
    bio: 'แม่ทัพแนวหน้าผู้ดุดัน ถนัดการนำกำลังบุกทะลวงจุดอ่อนศัตรูจนแนวรับพังทลายในพริบตา',
    discoverWhen: () => false,
  },
  {
    id: 'liuji',
    act: 2,
    bloc: 'zhu',
    riseYear: 1360,
    th: 'หลิวจี',
    zh: '劉基',
    faction: 'ฝ่ายจู',
    epithet: 'กุนซือผู้หยั่งฟ้าดิน',
    rumor: 'บัณฑิตเร้นกายแห่งเจ้อเจียง ผู้เชี่ยวชาญกลยุทธ์อ่านใจศัตรูและการเมืองระยะยาว',
    bio: 'ยอดเสนาธิการผู้วางยุทธศาสตร์ปราบขุนศึกทีละแคว้น และเชี่ยวชาญกลศึกตัดเสบียงกลางสนามรบ',
    discoverWhen: () => false,
  },

  // --- ขั้วอำนาจ: ก๊กผ้าแดง · ราชวงศ์ซ่ง (3 นาย) ---
  {
    id: 'liuft',
    act: 1,
    bloc: 'song',
    riseYear: 1351,
    th: 'หลิวฝูทง',
    zh: '劉福通',
    faction: 'ซ่ง · โพกผ้าแดง',
    epithet: 'ผู้จุดไฟลุกฮือลุ่มน้ำหวย',
    rumor: 'ข่าวลือจากแรงงานขุดแม่น้ำว่ามีผู้นำลัทธิบัวขาวเตรียมชูธงผ้าแดงในฤดูร้อน ค.ศ. 1351',
    bio: 'แกนนำกบฏโพกผ้าแดงสายเหนือ ใช้คำทำนายศิลาตาเดียวปลุกชาวบ้านลุ่มน้ำหวยลุกฮือจนสะเทือนทั้งแผ่นดินหยวน',
    discoverWhen: S => Boolean(S?.events?.fired?.['red-turban']),
  },
  {
    id: 'guozx',
    act: 1,
    bloc: 'song',
    riseYear: 1352,
    th: 'กัวจื่อซิง',
    zh: '郭子興',
    faction: 'ซ่ง · เหาโจว',
    epithet: 'จอมคนเหาโจวใจร้อน',
    rumor: 'เศรษฐีท้องถิ่นแถบเหาโจวกำลังซ่องสุมกำลังอาสา รอวันชิงเมืองจากขุนนางหยวน',
    bio: 'ผู้นำทัพผ้าแดงผู้ยึดเมืองเหาโจวในปี ค.ศ. 1352 และเป็นแม่ทัพใหญ่คนแรกที่รับจูหยวนจางเข้าใต้ร่มธง',
    discoverWhen: S => Boolean(S?.events?.fired?.haozhou || S?.local?.rebelUnlocked),
  },
  {
    id: 'hanlin',
    act: 2,
    bloc: 'song',
    riseYear: 1355,
    th: 'หานหลินเอ๋อร์',
    zh: '韓林兒',
    faction: 'ราชวงศ์ซ่ง',
    epithet: 'เสี่ยวหมิงอ๋องแห่งซ่ง',
    rumor: 'ผู้สืบเชื้อสายผู้นำผ้าแดงที่ขุนศึกสายเหนือเตรียมอัญเชิญขึ้นเป็นฮ่องเต้',
    bio: 'กษัตริย์หนุ่มแห่งราชวงศ์ซ่งที่เป็นธงสัญลักษณ์รวมใจกบฏผ้าแดง แม้พระราชอำนาจจริงจะอยู่ในมือเหล่าขุนพล',
    discoverWhen: S => Boolean(S?.events?.fired?.song),
  },

  // --- ขั้วอำนาจ: ก๊กอิสระ · แยงซี–ซื่อชวน (5 นาย) ---
  {
    id: 'zhangsc',
    act: 1,
    bloc: 'rivals',
    riseYear: 1353,
    th: 'จางซื่อเฉิง',
    zh: '張士誠',
    faction: 'แคว้นโจว',
    epithet: 'เจ้าเกลือแห่งเกาโหย่ว',
    rumor: 'พ่อค้าเกลือเถื่อนทางตะวันออกเริ่มรวมพลปิดเส้นทางค้าเกลือและตั้งตนเป็นอิสระ',
    bio: 'อดีตคนแจวเรือขนเกลือที่ชูธงตั้งแคว้นโจว ณ เกาโหย่วในปี ค.ศ. 1353 ก่อนแผ่ขยายครองเจียงหนานอันมั่งคั่ง',
    discoverWhen: S => Boolean(S?.events?.fired?.['zhang-rise'] || S?.world?.modifiers?.saltShortage),
  },
  {
    id: 'chenyl',
    act: 3,
    bloc: 'rivals',
    riseYear: 1360,
    th: 'เฉินโหย่วเลี่ยง',
    zh: '陳友諒',
    faction: 'แคว้นฮั่น',
    epithet: 'เจ้ากองเรือสามแสนแห่งโผหยาง',
    rumor: 'ว่ากันว่าขุนพลผู้ทะเยอทะยานแห่งลุ่มแยงซีจะต่อเรือหอสูงเสียดฟ้าและยกกองเรือ 300,000 คนลงมาบดขยี้ทุกแคว้น',
    bio: 'จักรพรรดิแคว้นฮั่นผู้เด็ดขาดและเหี้ยมเกรียม เจ้าของกองเรือรบขนาดมหึมาที่สุดในยุคปลายหยวน',
    discoverWhen: S => Boolean(S?.events?.fired?.chen),
  },
  {
    id: 'fang',
    act: 2,
    bloc: 'rivals',
    riseYear: 1354,
    th: 'ฟางกั๋วเจิน',
    zh: '方國珍',
    faction: 'กองเรือฟาง',
    epithet: 'เจ้าทะเลแห่งเจ้อเจียง',
    rumor: 'จอมสลัดและพ่อค้าทางทะเลผู้คุมเรือรบนับพันลำ ยอมอ่อนน้อมเฉพาะผู้ที่ให้ผลประโยชน์สูงสุด',
    bio: 'ผู้บุกเบิกการลุกฮือริมฝั่งทะเลตะวันออก ค้าขายข้าวเกลือข้ามเมืองและเปลี่ยนข้างอย่างฉลาดแกมโกง',
    discoverWhen: () => false,
  },
  {
    id: 'xush',
    act: 2,
    bloc: 'rivals',
    riseYear: 1351,
    th: 'สวีโซ่วฮุย',
    zh: '徐壽輝',
    faction: 'แคว้นเทียนหวาน',
    epithet: 'จักรพรรดิพ่อค้าผ้าแห่งฉีสุ่ย',
    rumor: 'พ่อค้าผ้าผู้มีบุคลิกใจดีแต่ถูกขุนพลสายใต้ผลักดันขึ้นครองราชย์เหนือแคว้นเทียนหวาน',
    bio: 'ผู้นำแคว้นเทียนหวานผู้ครอบครองลุ่มแม่น้ำแยงซีตอนกลาง ก่อนอำนาจภายในจะถูกเฉินโหย่วเลี่ยงช่วงชิง',
    discoverWhen: () => false,
  },
  {
    id: 'mingyz',
    act: 3,
    bloc: 'rivals',
    riseYear: 1362,
    th: 'หมิงอวี้เจิน',
    zh: '明玉珍',
    faction: 'แคว้นเซี่ย',
    epithet: 'เจ้าแคว้นเซี่ยแห่งซื่อชวน',
    rumor: 'ขุนพลตาเดียวผู้แยกทัพบุกยึดดินแดนภูเขาซื่อชวน ตั้งตนเป็นอิสระไม่ก้มหัวให้เฉินโหย่วเลี่ยง',
    bio: 'ผู้สถาปนาแคว้นเซี่ยในดินแดนตะวันตกเฉียงใต้ ป้องกันด่านภูเขาได้แน่นหนาจนยากจะตีฝ่า',
    discoverWhen: () => false,
  },
]);

export function createDefaultProfile() {
  return {
    v: PROFILE_VERSION,
    achievements: {},
    warlords: {},
    stats: {
      runsCompleted: 0,
      bestTier: 1,
      bestPeople: 0,
      totalBattlesWon: 0,
    },
  };
}

export function normalizeProfile(raw) {
  const base = createDefaultProfile();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

  const validAchIds = new Set(ACHIEVEMENT_DEFS.map(a => a.id));
  const validWarlordIds = new Set(WARLORD_CATALOG.map(w => w.id));

  if (raw.achievements && typeof raw.achievements === 'object' && !Array.isArray(raw.achievements)) {
    for (const [id, rec] of Object.entries(raw.achievements)) {
      if (!validAchIds.has(id) || !rec || typeof rec !== 'object') continue;
      base.achievements[id] = {
        unlockedAt: Number.isFinite(Number(rec.unlockedAt)) ? Number(rec.unlockedAt) : 0,
        runYear: Number.isFinite(Number(rec.runYear)) ? Number(rec.runYear) : 1351,
        runRank: typeof rec.runRank === 'string' ? rec.runRank : 'r1',
        playerName: typeof rec.playerName === 'string' ? rec.playerName : '',
        homeName: typeof rec.homeName === 'string' ? rec.homeName : '',
      };
    }
  }

  if (raw.warlords && typeof raw.warlords === 'object' && !Array.isArray(raw.warlords)) {
    for (const [id, rec] of Object.entries(raw.warlords)) {
      if (!validWarlordIds.has(id) || !rec || typeof rec !== 'object') continue;
      const status = ['heard', 'met', 'defeated'].includes(rec.status) ? rec.status : 'heard';
      base.warlords[id] = {
        status,
        discoveredAt: Number.isFinite(Number(rec.discoveredAt)) ? Number(rec.discoveredAt) : 0,
      };
    }
  }

  if (raw.stats && typeof raw.stats === 'object') {
    base.stats.runsCompleted = Math.max(0, Math.floor(Number(raw.stats.runsCompleted) || 0));
    base.stats.bestTier = Math.max(1, Math.floor(Number(raw.stats.bestTier) || 1));
    base.stats.bestPeople = Math.max(0, Math.floor(Number(raw.stats.bestPeople) || 0));
    base.stats.totalBattlesWon = Math.max(0, Math.floor(Number(raw.stats.totalBattlesWon) || 0));
  }

  return base;
}

export function parseProfile(jsonText) {
  try {
    return normalizeProfile(JSON.parse(jsonText));
  } catch {
    return createDefaultProfile();
  }
}

export function serializeProfile(profile) {
  return JSON.stringify(normalizeProfile(profile));
}

// ตรวจ state ปัจจุบันแล้วอัปเดตโปรไฟล์ถาวร (idempotent — คืนรายการที่เพิ่งปลดใหม่ในจังหวะนี้)
export function syncProfileFromState(profile, S, opts = {}) {
  const p = normalizeProfile(profile);
  const newlyUnlockedAchievements = [];
  const newlyDiscoveredWarlords = [];
  if (!S || typeof S !== 'object') {
    return { profile: p, newlyUnlockedAchievements, newlyDiscoveredWarlords, changed: false };
  }

  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  let changed = false;

  for (const def of ACHIEVEMENT_DEFS) {
    if (p.achievements[def.id]) continue;
    let passed = false;
    try {
      passed = Boolean(def.check(S));
    } catch {
      passed = false;
    }
    if (passed) {
      p.achievements[def.id] = {
        unlockedAt: now,
        runYear: S.year || 1351,
        runRank: S.player?.rank || 'r1',
        playerName: S.player?.name || '',
        homeName: S.home?.name || '',
      };
      newlyUnlockedAchievements.push(def);
      changed = true;
    }
  }

  for (const w of WARLORD_CATALOG) {
    if (p.warlords[w.id]) continue;
    let discovered = false;
    try {
      discovered = Boolean(w.discoverWhen(S));
    } catch {
      discovered = false;
    }
    if (discovered) {
      p.warlords[w.id] = {
        status: 'heard',
        discoveredAt: now,
      };
      newlyDiscoveredWarlords.push(w);
      changed = true;
    }
  }

  const ppl = Math.round((S.home?.civ || 0) + (S.home?.men || 0));
  if ((S.tier || 1) > p.stats.bestTier) {
    p.stats.bestTier = S.tier;
    changed = true;
  }
  if (ppl > p.stats.bestPeople) {
    p.stats.bestPeople = ppl;
    changed = true;
  }
  if (opts.runFinished) {
    p.stats.runsCompleted += 1;
    p.stats.totalBattlesWon += Math.max(0, Math.floor(S.stats?.wonN || 0));
    changed = true;
  }

  return { profile: p, newlyUnlockedAchievements, newlyDiscoveredWarlords, changed };
}

export function getCompendiumSummary(profile) {
  const p = normalizeProfile(profile);
  const achTotal = ACHIEVEMENT_DEFS.length;
  const achUnlocked = Object.keys(p.achievements).length;
  const act1Defs = ACHIEVEMENT_DEFS.filter(a => a.act === 1);
  const act1Unlocked = act1Defs.filter(a => Boolean(p.achievements[a.id])).length;
  const warlordTotal = WARLORD_CATALOG.length;
  const warlordDiscovered = Object.keys(p.warlords).length;
  const act1Warlords = WARLORD_CATALOG.filter(w => w.act === 1);
  const act1WarlordsDiscovered = act1Warlords.filter(w => Boolean(p.warlords[w.id])).length;

  return {
    achTotal,
    achUnlocked,
    act1Total: act1Defs.length,
    act1Unlocked,
    warlordTotal,
    warlordDiscovered,
    act1WarlordTotal: act1Warlords.length,
    act1WarlordsDiscovered,
    stats: { ...p.stats },
  };
}

export function validateCompendiumCatalog(facesHistory = null) {
  const issues = [];
  const seenAch = new Set();
  for (const a of ACHIEVEMENT_DEFS) {
    if (seenAch.has(a.id)) issues.push(`duplicate achievement id: ${a.id}`);
    seenAch.add(a.id);
    if (!CHAPTER_META[a.act]) issues.push(`invalid act on ${a.id}: ${a.act}`);
    if (typeof a.check !== 'function') issues.push(`missing check() on ${a.id}`);
  }
  const seenW = new Set();
  const validBlocs = new Set(WARLORD_BLOCS.map(b => b.id));
  for (const w of WARLORD_CATALOG) {
    if (seenW.has(w.id)) issues.push(`duplicate warlord id: ${w.id}`);
    seenW.add(w.id);
    if (!CHAPTER_META[w.act]) issues.push(`invalid act on warlord ${w.id}: ${w.act}`);
    if (!validBlocs.has(w.bloc)) issues.push(`invalid bloc on warlord ${w.id}: ${w.bloc}`);
    if (facesHistory && !facesHistory[w.id]) {
      issues.push(`warlord ${w.id} missing in Faces.HISTORY`);
    }
  }
  return { ok: issues.length === 0, issues };
}
