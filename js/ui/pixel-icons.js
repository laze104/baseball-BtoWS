// =============================================
// pixel-icons.js : 수상·업적 도트 아이콘 (12x12 칸)
// - pxIcon(이름) → <img> 글. 한 번 그린 건 dataURL 로 기억해 둠
// - awardIcon(수상 이름) 로 수상 종류에 맞는 아이콘 (record.js awardChip)
// - 업적 도감은 묶음(group)마다 아이콘, 못 깬 건 자물쇠 (hall.js)
// =============================================

// 글자 = 색. . 빈칸
const PX_ICON_COL = {
  K: "#15171d",
  Y: "#ffd978",
  O: "#f0b83c",
  D: "#c98a16",
  w: "#ffffff",
  g: "#c9ced8",
  s: "#8e97a8",
  b: "#c47a3a",
  n: "#8b5a2b",
  r: "#e0483e",
  R: "#a92a22",
  u: "#5aa9ff",
  U: "#2f6fc0",
  G: "#3ad98b",
  p: "#ff7bac",
  f: "#ff9a3c",
};
const PX_ICONS = {
  trophy: [
    "............",
    ".KKKKKKKKKK.",
    "KYKYYYYYOKYK",
    "KYKYYYYYOKYK",
    ".KKYYYYYOKK.",
    "...KYYYOK...",
    "....KYOK....",
    ".....KK.....",
    "....KOOK....",
    "...KDDDDK...",
    "...KKKKKK...",
    "............",
  ],
  medalG: [
    "..KK....KK..",
    "..KrK..KrK..",
    "...KrKKrK...",
    "....KRRK....",
    "...KKKKKK...",
    "..KYYYYYOK..",
    ".KYYwYYYYOK.",
    ".KYYYYYYYOK.",
    ".KYYYYYYYOK.",
    "..KYYYYYOK..",
    "...KKKKKK...",
    "............",
  ],
  medalS: [
    "..KK....KK..",
    "..KuK..KuK..",
    "...KuKKuK...",
    "....KUUK....",
    "...KKKKKK...",
    "..KggggggK..",
    ".KggwggggsK.",
    ".KgggggggsK.",
    ".KgggggggsK.",
    "..KggggggK..",
    "...KKKKKK...",
    "............",
  ],
  medalB: [
    "..KK....KK..",
    "..KrK..KrK..",
    "...KrKKrK...",
    "....KRRK....",
    "...KKKKKK...",
    "..KbbbbbbK..",
    ".KbbwbbbbnK.",
    ".KbbbbbbbnK.",
    ".KbbbbbbbnK.",
    "..KbbbbbbK..",
    "...KKKKKK...",
    "............",
  ],
  crown: [
    "............",
    "............",
    ".K...KK...K.",
    "KYK.KYYK.KYK",
    "KYYKYYYYKYYK",
    "KYYYYrYYYYYK",
    "KYYYrrrYYYOK",
    "KYYYYrYYYYOK",
    "KOOOOOOOOODK",
    "KKKKKKKKKKKK",
    "............",
    "............",
  ],
  glove: [
    "..KK.KK.....",
    ".KYYKYYK.KK.",
    ".KYYKYYKKYYK",
    ".KYYKYYKYYK.",
    ".KYYYYYYYYK.",
    "KKYYYYYYYOK.",
    "KYKYYYYYYOK.",
    "KYYKYYYYOK..",
    ".KYYYYYYOK..",
    "..KYYYYOK...",
    "...KKKKK....",
    "............",
  ],
  bat: [
    ".........KK.",
    "........KbbK",
    ".......KbbbK",
    "......KbbbK.",
    ".....KbbbK..",
    "....KbbbK...",
    "...KbbbK....",
    "..KbbbK.....",
    ".KKbbK......",
    "KKKKK.......",
    "KKK.........",
    "............",
  ],
  ball: [
    "............",
    "...KKKKKK...",
    "..KwwwwwwK..",
    ".KwrwwwwrgK.",
    ".KwwrwwrwgK.",
    ".KwwrwwrwgK.",
    ".KwwrwwrwgK.",
    ".KwrwwwwrgK.",
    "..KwwwwggK..",
    "...KKKKKK...",
    "............",
    "............",
  ],
  star: [
    ".....KK.....",
    ".....KYK....",
    "....KYYK....",
    "KKKKKYYOKKKK",
    "KYYYYYYYYYOK",
    ".KYYYYYYYOK.",
    "..KYYYYYOK..",
    "..KYYKKYOK..",
    ".KYOK..KYOK.",
    ".KKK....KKK.",
    "............",
    "............",
  ],
  flame: [
    ".....K......",
    "....KfK.....",
    "....KffK....",
    "...KffrK.K..",
    "..KfffrKKfK.",
    "..KffYfrrfK.",
    ".KffYYYfrfK.",
    ".KfYYwYYfrK.",
    ".KfYwwwYfrK.",
    "..KfYYYfrK..",
    "...KKKKKK...",
    "............",
  ],
  cap: [
    "............",
    "............",
    "....KKKK....",
    "...KUUUUK...",
    "..KUUwUUUK..",
    "..KUUUUUUK..",
    "..KUUUUUUKK.",
    ".KKKKKKKUUUK",
    ".KUUUUUUUUUK",
    "..KKKKKKKKK.",
    "............",
    "............",
  ],
  heart: [
    "............",
    ".KKK..KKK...",
    "KpppKKpppK..",
    "KpwppppppK..",
    "KppppppppK..",
    ".KppppppK...",
    "..KppppK....",
    "...KppK.....",
    "....KK......",
    "............",
    "............",
    "............",
  ],
  book: [
    "............",
    ".KKKKKKKKK..",
    ".KUUUUUUUUK.",
    ".KUwwwwwwUK.",
    ".KUUUUUUUUK.",
    ".KUwwwwwUUK.",
    ".KUUUUUUUUK.",
    ".KUUUUUUUUK.",
    ".KgggggggggK",
    ".KKKKKKKKKKK",
    "............",
    "............",
  ],
  pennant: [
    ".K..........",
    ".KKK........",
    ".KrrKK......",
    ".KrwrrKK....",
    ".KrrrrrrKK..",
    ".KrrrrrrrrK.",
    ".KrrrrrrKK..",
    ".KrrrrKK....",
    ".KrrKK......",
    ".KKK........",
    ".K..........",
    ".K..........",
  ],
  lock: [
    "............",
    "....KKKK....",
    "...KsggsK...",
    "...Ks..sK...",
    "...Ks..sK...",
    "..KKKKKKKK..",
    "..KgggggsK..",
    "..KggKKgsK..",
    "..KggKKgsK..",
    "..KgggggsK..",
    "..KKKKKKKK..",
    "............",
  ],
};

const pxIconCache = {};
function pxIconUrl(name) {
  if (pxIconCache[name] !== undefined) return pxIconCache[name];
  const rows = PX_ICONS[name] || PX_ICONS.trophy;
  let url = "";
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 24;
    const ctx = c.getContext("2d");
    rows.forEach((line, y) => {
      for (let x = 0; x < 12; x++) {
        const col = PX_ICON_COL[line[x]];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x * 2, y * 2, 2, 2);
      }
    });
    url = c.toDataURL();
  } catch {
    url = "";
  }
  pxIconCache[name] = url;
  return url;
}

const pxIcon = (name, cls) => {
  const url = pxIconUrl(name);
  return url ? `<img class="px-ico${cls ? ` ${cls}` : ""}" src="${url}" alt="" width="18" height="18">` : "";
};

// 수상 이름 → 아이콘
function awardIcon(name) {
  if (name.includes("금메달")) return "medalG";
  if (name.includes("은메달")) return "medalS";
  if (name.includes("동메달")) return "medalB";
  if (/우승|실드/.test(name)) return "trophy";
  if (/MVP|최우수/.test(name)) return "crown";
  if (/골든글러브|골드글러브|수비상|베스트나인/.test(name)) return "glove";
  if (/노히트|사이클링/.test(name)) return "flame";
  if (/사이영|사와무라|최동원|평균자책|탈삼진|다승|세이브|홀드|구원|리베라|호프먼|마르티네스/.test(name)) return "ball";
  if (/홈런|타점|타격|안타|출루|도루|득점|실버슬러거|행크 애런/.test(name)) return "bat";
  if (/신인왕|올스타|재기|클레멘테/.test(name)) return "star";
  return "trophy";
}

// 업적 도감 묶음 → 아이콘
const ACH_GROUP_ICON = { 수상: "medalG", "시즌 기록": "flame", "통산 기록": "book", 커리어: "cap", 인생: "heart", 아마추어: "pennant" };
