// =============================================
// pixel-park.js : 도트 구장 배경 (팀마다 홈구장 실루엣)
// - 실제 구장의 눈에 띄는 모양만 따옴 (잠실 큰 그릇, 라팍 팔각, 사직 성담장, 랜더스필드 빅보드, 챔필 지붕,
//   한화 새 구장 몬스터월, 창원 산 배경, 고척·도쿄돔 돔, 펜웨이 그린몬스터, 리글리 담쟁이, 다저 스타디움 언덕 …)
// - 광고판·로고는 안 그림. 관중석 점은 팀 색
// - 아마추어·2군·마이너는 작은 구장 (낮 경기)
// - 난수 대신 avHash 씨앗을 써서 매번 같은 그림
// =============================================

const PARK_KIND = {
  "LG 트윈스": "jamsil",
  "두산 베어스": "jamsil",
  "삼성 라이온즈": "daegu",
  "롯데 자이언츠": "sajik",
  "SSG 랜더스": "incheon",
  "KIA 타이거즈": "gwangju",
  "한화 이글스": "daejeon",
  "KT 위즈": "suwon",
  "NC 다이노스": "changwon",
  "키움 히어로즈": "gocheok",
  "요미우리 자이언츠": "bigegg",
  "한신 타이거스": "koshien",
  "주니치 드래건스": "dome",
  "오릭스 버펄로스": "dome",
  "소프트뱅크 호크스": "dome",
  "세이부 라이온스": "dome",
  "닛폰햄 파이터스": "retract",
  "보스턴 레드삭스": "fenway",
  "시카고 컵스": "wrigley",
  "뉴욕 양키스": "yankee",
  "LA 다저스": "dodger",
  "탬파베이 레이스": "dome",
  "시애틀 매리너스": "retract",
  "휴스턴 애스트로스": "retract",
  "밀워키 브루어스": "retract",
  "토론토 블루제이스": "retract",
  "애리조나 다이아몬드백스": "retract",
  "마이애미 말린스": "retract",
  "텍사스 레인저스": "retract",
};
const PARK_SMALL = ["HS", "COLLEGE", "INDIE", "ABL", "KBO2", "SANGMU", "MILB", "SOCIAL"];

function parkKind(team, league) {
  if (PARK_SMALL.includes(league)) return "small";
  if (PARK_KIND[team]) return PARK_KIND[team];
  return league === "NPB" || league === "MLB" ? "big" : league === "KBO" ? "big" : "small";
}

// 씨앗 난수 (그림 전용)
function pxRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 구장 그리기. g = { px, W, H } 칸 단위. uni = 관중석 점 색
function pxPark(g, kind, uni) {
  const { W, H } = g;
  const rect = (x, y, w, h, c) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g.px(x + i, y + j, c);
  };
  const rnd = pxRng(avHash(kind));
  const day = kind === "small";
  const fenceY = H - 20;
  // 하늘
  const sky = day ? ["#7fb6e6", "#a3cdf0", "#c9e3f6"] : ["#070b14", "#0b1426", "#13213a"];
  for (let y = 0; y < fenceY; y++) rect(0, y, W, 1, sky[Math.min(2, Math.floor((y / fenceY) * 3))]);
  if (!day) for (let i = 0; i < 26; i++) g.px(Math.floor(rnd() * W), Math.floor(rnd() * fenceY * 0.5), rnd() < 0.3 ? "#ffe9a8" : "#5a6a8a");

  const stand = day ? "#56627a" : "#1a2336";
  const stand2 = day ? "#6b7891" : "#222d44";
  // 관중석: top(x) 위쪽 끝 높이
  const stands = (top) => {
    for (let x = 0; x < W; x++) {
      const t = Math.round(top(x));
      if (t >= fenceY) continue;
      rect(x, t, 1, fenceY - t, (x >> 2) % 2 ? stand : stand2);
      for (let y = t + 2; y < fenceY - 1; y += 2) if (rnd() < 0.35) g.px(x, y, rnd() < 0.5 ? uni.j : rnd() < 0.5 ? uni.t : "#d9dde6");
    }
  };
  const tower = (x, top) => {
    rect(x, top + 3, 1, fenceY - top - 3, day ? "#3a4252" : "#2c3850");
    rect(x - 2, top, 5, 3, day ? "#c9ccd6" : "#ffe9a8");
    if (!day)
      for (const [dx, dy] of [
        [-3, 1],
        [3, 1],
        [0, -1],
      ])
        g.px(x + dx, top + dy, "#fff3c4");
  };
  const board = (x, y, w, h) => {
    rect(x, y, w, h, "#0c0f16");
    rect(x, y, w, 1, "#3a4252");
    for (let i = x + 2; i < x + w - 2; i += 2) for (let j = y + 2; j < y + h - 1; j += 2) if (rnd() < 0.5) g.px(i, j, rnd() < 0.5 ? "#ffd978" : "#5aa9ff");
  };
  const hills = (base, amp, col) => {
    for (let x = 0; x < W; x++) {
      const t = Math.round(base - amp * (0.6 + 0.4 * Math.sin(x / 9) * Math.cos(x / 23)));
      rect(x, t, 1, fenceY - t, col);
    }
  };
  const mid = W / 2;
  const bowl = (hi, lo) => (x) => lo - (lo - hi) * Math.pow(Math.abs(x - mid) / mid, 0.7);

  // 구장별 실루엣
  if (kind === "jamsil") {
    stands((x) => 12 + Math.pow(Math.abs(x - mid) / mid, 2) * -2 + 2);
    for (const x of [8, 34, 62, W - 63, W - 35, W - 9]) tower(x, 4);
    board(mid - 14, 4, 28, 9);
  } else if (kind === "daegu") {
    stands((x) => {
      const d = Math.abs(x - mid) / mid;
      return d > 0.55 ? 10 : d > 0.3 ? 10 + (0.55 - d) * 50 : 23; // 팔각형: 꺾인 면
    });
    board(W - 40, 6, 22, 12);
    tower(14, 3);
    tower(W - 12, 3);
  } else if (kind === "sajik") {
    stands((x) => 14 + Math.abs(x - mid) * 0.04);
    for (const x of [10, 50, W - 51, W - 11]) tower(x, 2);
    board(mid - 10, 7, 20, 7);
  } else if (kind === "incheon") {
    stands((x) => 18 + Math.abs(x - mid) * 0.02);
    board(mid - 32, 3, 64, 15); // 빅보드
    tower(10, 6);
    tower(W - 11, 6);
  } else if (kind === "gwangju") {
    stands(bowl(11, 24));
    for (let x = 0; x < W; x++) {
      if (Math.abs(x - mid) < 30) continue;
      const y = Math.round(9 - Math.sin((Math.abs(x - mid) / mid) * Math.PI) * 4);
      rect(x, y, 1, 2, "#c9d2e3"); // 지붕 곡선
    }
    tower(mid - 20, 6);
    tower(mid + 20, 6);
  } else if (kind === "daejeon") {
    stands((x) => (x > W * 0.68 ? 30 : 15 + Math.abs(x - mid * 0.7) * 0.05));
    rect(Math.round(W * 0.68), fenceY - 22, W - Math.round(W * 0.68), 22, "#1f5a3b"); // 오른쪽 몬스터월
    rect(Math.round(W * 0.68), fenceY - 22, W - Math.round(W * 0.68), 1, "#2f7a52");
    rect(Math.round(W * 0.2), 13, 22, 2, "#4fb3d9"); // 외야 쪽 수영장 자리
    tower(8, 5);
    tower(W - 9, 3);
  } else if (kind === "suwon") {
    stands(bowl(13, 22));
    board(14, 6, 24, 10);
    tower(W - 30, 4);
    tower(mid, 5);
  } else if (kind === "changwon") {
    hills(fenceY - 18, 10, day ? "#4b6b52" : "#132a22");
    stands((x) => (Math.abs(x - mid) < W * 0.25 ? 34 : 14 + Math.abs(x - mid) * 0.02));
    for (const x of [12, W - 13]) tower(x, 4);
    board(mid - 9, 18, 18, 8);
  } else if (kind === "gocheok" || kind === "dome" || kind === "bigegg") {
    // 돔: 하늘 대신 지붕
    const roof = kind === "bigegg" ? "#cfd6e2" : kind === "gocheok" ? "#2b3550" : "#232c42";
    for (let x = 0; x < W; x++) {
      const t = Math.round(2 + Math.pow((x - mid) / mid, 2) * 16);
      rect(x, 0, 1, t, "#05070d");
      rect(x, t, 1, fenceY - t, roof);
      if (kind === "bigegg" && x % 16 === 0) rect(x, t, 1, fenceY - t - 14, "#aeb7c6"); // 도쿄돔 막 이음새
      if (kind !== "bigegg" && x % 12 === 0) rect(x, t, 1, fenceY - t - 14, "#36415e"); // 돔 갈빗대
    }
    for (let x = 6; x < W; x += 10) g.px(x, 22, "#fff3c4");
    stands((x) => 26 + Math.abs(x - mid) * 0.02);
    board(mid - 12, 28, 24, 6);
  } else if (kind === "koshien") {
    stands((x) => 16 + Math.abs(x - mid) * 0.03);
    rect(0, 10, Math.round(W * 0.42), 3, "#c0c6d0"); // 긴 은색 지붕
    board(mid - 8, 6, 16, 10);
    tower(W - 20, 3);
  } else if (kind === "fenway") {
    stands((x) => 18 + Math.abs(x - mid) * 0.04);
    rect(0, fenceY - 26, Math.round(W * 0.4), 26, "#1e5a33"); // 그린 몬스터
    for (let x = 6; x < W * 0.38; x += 5) rect(x, fenceY - 20, 3, 2, "#0c0f16");
    for (const x of [20, 60, W - 30]) tower(x, 3);
  } else if (kind === "wrigley") {
    // 바깥 건물 옥상 관중석
    rect(W - 40, 18, 36, fenceY - 18, day ? "#8a6a5a" : "#3a2a26");
    for (let x = W - 38; x < W - 6; x += 4) g.px(x, 20, "#ffe9a8");
    stands((x) => (x > W - 42 ? fenceY : 20 + Math.abs(x - mid) * 0.04));
    board(mid - 10, 4, 20, 14);
    rect(mid - 10, 4, 20, 14, "#1e4a2b");
    for (let y = 6; y < 16; y += 3) for (let x = mid - 8; x < mid + 8; x += 3) g.px(x, y, "#f4f4f4"); // 손으로 넘기는 점수판
  } else if (kind === "yankee") {
    stands((x) => 12 + Math.abs(x - mid) * 0.03);
    for (let x = 0; x < W; x++) if (x % 4 < 2) g.px(x, 11, "#e9ecf2"); // 지붕 장식 (프리즈)
    rect(0, 10, W, 1, "#e9ecf2");
    board(mid - 12, 2, 24, 7);
  } else if (kind === "dodger") {
    hills(fenceY - 14, 10, day ? "#9c8a5a" : "#2a2a1e");
    for (const x of [24, 34, W - 40, W - 28]) {
      rect(x, fenceY - 32, 1, 18, "#3a3020");
      for (const [dx, dy] of [
        [-2, 0],
        [-1, -1],
        [0, -1],
        [1, -1],
        [2, 0],
      ])
        g.px(x + dx, fenceY - 32 + dy, "#2f5a2a"); // 야자수
    }
    stands((x) => (Math.abs(x - mid) < W * 0.3 ? 32 : 12));
    for (let x = mid - 44; x < mid + 44; x++) if (x % 8 < 4) g.px(x, 31, "#d9dde6"); // 외야 지그재그 지붕
  } else if (kind === "retract") {
    stands((x) => 16 + Math.abs(x - mid) * 0.03);
    for (let x = 0; x < W; x++) {
      const t = Math.round(4 + Math.pow((x - mid) / mid, 2) * 6);
      g.px(x, t, "#5a6680");
      if (x % 14 === 0) rect(x, t, 1, 10, "#5a6680"); // 열린 지붕 철골
    }
    board(mid - 10, 13, 20, 7);
  } else if (kind === "small") {
    hills(fenceY - 6, 12, day ? "#6f8f6a" : "#1a2a20");
    rect(0, fenceY - 6, W, 6, stand2);
    for (let x = 0; x < W; x += 3) for (let y = fenceY - 6; y < fenceY; y += 2) g.px(x, y, "#9aa3b4"); // 철망
    rect(12, fenceY - 30, 1, 24, "#3a4252");
    rect(10, fenceY - 32, 5, 2, "#d9dde6");
    rect(W - 13, fenceY - 30, 1, 24, "#3a4252");
    rect(W - 15, fenceY - 32, 5, 2, "#d9dde6");
  } else {
    stands(bowl(10, 20));
    board(mid - 12, 3, 24, 8);
    for (const x of [10, W - 11]) tower(x, 3);
  }

  // 담장·경고 트랙·잔디
  rect(0, fenceY, W, 3, kind === "fenway" ? "#1e5a33" : "#1d4a32");
  if (kind === "koshien" || kind === "wrigley") for (let x = 0; x < W; x += 2) g.px(x, fenceY + (x % 4 ? 1 : 0), "#3f8a46"); // 담쟁이
  rect(0, fenceY + 3, W, 2, "#8a6a48");
  for (let y = fenceY + 5; y < H; y++) for (let x = 0; x < W; x++) g.px(x, y, ((x >> 3) + (y >> 2)) % 2 ? "#2f7d3c" : "#2a7035");
}

// 캔버스 하나에 구장 (칸 크기 s)
function pxParkCanvas(canvas, team, league, s) {
  const ctx = canvas && canvas.getContext && canvas.getContext("2d");
  if (!ctx) return null;
  const k = s || 2;
  const W = Math.ceil(canvas.width / k);
  const H = Math.ceil(canvas.height / k);
  const g = {
    W,
    H,
    px: (x, y, c) => {
      if (!c || x < 0 || y < 0 || x >= W || y >= H) return;
      ctx.fillStyle = c;
      ctx.fillRect(x * k, y * k, k, k);
    },
  };
  ctx.imageSmoothingEnabled = false;
  pxPark(g, parkKind(team, league), avUni(team));
  return { ctx, g, k };
}
