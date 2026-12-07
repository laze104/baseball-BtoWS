// =============================================
// news-photo.js : 기사 대표 사진 (도트)
// - 기사 종류(kind)마다 장면 하나: 끝내기 물세례, 트레이너랑 나가는 부상, 기자회견, 사과 회견, 훈련장, 공항 출국 …
// - 선수 모드 뉴스 탭(news.js) · 반응 탭(board.js), 감독 모드 신문(manager-news.js) 이 같이 씀
// - 저장 안 함. 같은 장면·사람이면 같은 그림 (avHash 씨앗) → 그림 주소 캐시
// - 사람: 전신은 avSpriteDraw (16x26), 상반신은 avBust (48칸) 를 칸 크기 3 으로 붙임
// =============================================

const NP_W = 320;
const NP_H = 180;
const NP_K = 3; // 칸 크기 (구장 배경 · 컷신과 같음)

// 기사 종류 → 장면 (news.js articleKind)
const NP_SCENE = {
  season: "action",
  hot: "action",
  general: "action",
  clutch: "walkoff",
  rival: "duel",
  champ: "champ",
  retire: "retire",
  roster: "debut",
  injury: "injury",
  award: "trophy",
  contract: "sign",
  draft: "draftcap",
  trade: "press",
  interview: "press",
  manager: "press",
  franchise: "press",
  nickname: "press",
  natcall: "korea",
  national: "korea",
  nationalFail: "dugout",
  overseas: "airport",
  discipline: "sorry",
  aggro: "street",
  life: "street",
  training: "practice",
  college: "practice",
  position: "practice",
  military: "army",
};

// 장면별 사진 설명 ({n} = 주인공 이름)
const NP_CAPTION = {
  action: ["{n}{이} 타격하고 있다", "{n}{이} 역투하고 있다"],
  walkoff: ["경기를 끝낸 {n}{이} 동료들의 물세례를 받고 있다"],
  dugout: ["{n}{이} 더그아웃에서 고개를 숙이고 있다"],
  duel: ["{n}{이} 라이벌과 맞대결을 펼치고 있다"],
  champ: ["우승이 확정되자 동료들이 {n}{을} 헹가래 치고 있다"],
  retire: ["{n}{이} 은퇴식에서 팬들에게 인사하고 있다"],
  debut: ["{n}{이} 조명 아래 타석에 들어서고 있다", "{n}{이} 조명 아래 마운드에 오르고 있다"],
  injury: ["{n}{이} 트레이너의 부축을 받으며 그라운드를 빠져나가고 있다"],
  trophy: ["{n}{이} 트로피를 앞에 두고 포즈를 취하고 있다"],
  sign: ["{n}{이} 계약서에 사인한 뒤 취재진 앞에 섰다"],
  draftcap: ["{n}{이} 구단 모자를 쓰고 기념 촬영을 하고 있다"],
  press: ["{n}{이} 취재진 질문에 답하고 있다"],
  korea: ["태극마크를 단 {n}"],
  airport: ["{n}{이} 출국장에서 취재진 앞에 섰다"],
  sorry: ["{n}{이} 고개를 숙여 사과하고 있다"],
  street: ["{n}{이} 취재진 카메라 앞을 지나고 있다"],
  practice: ["{n}{이} 훈련장에서 구슬땀을 흘리고 있다"],
  army: ["{n}{이} 부대 앞에서 거수경례를 하고 있다"],
  brawl: ["양 팀 선수들이 그라운드로 쏟아져 나와 뒤엉켜 있다"],
  eject: ["심판이 퇴장을 선언하고 있다"],
  party: ["{n}{이} 축승회 무대에 올라 있다"],
  hand: ["{n}{이} 악수를 나누고 있다"],
};

const NP_KOREA = { c: "#0b2a5b", j: "#f4f4f4", t: "#c8102e" }; // 대표팀 (흰 상의 남색 모자, 로고 없음)
const NP_TRAINER = { c: "#1f6f6f", j: "#1f7a7a", t: "#ffffff" }; // 트레이너 (어느 팀과도 안 겹치는 청록)
const NP_UMP = { c: "#151515", j: "#20232b", t: "#9aa0ad" };
const NP_CASUAL = { c: "#2a2a2a", j: "#3a3f4a", t: "#6c717c" };
const NP_ARMY = { c: "#4b5a33", j: "#56653b", t: "#2f3a20" };
const NP_SUIT = { c: "#20242d", j: "#262a33", t: "#f4f4f4", suit: 1 }; // 모자 없이 넥타이 (avatar.js avBust)

// 칸 판 (구장 없는 장면). px / rect 는 칸 단위
function npGrid(canvas) {
  const ctx = canvas.getContext && canvas.getContext("2d");
  if (!ctx) return null;
  const W = Math.ceil(canvas.width / NP_K);
  const H = Math.ceil(canvas.height / NP_K);
  ctx.imageSmoothingEnabled = false;
  const px = (x, y, c) => {
    if (!c || x < 0 || y < 0 || x >= W || y >= H) return;
    ctx.fillStyle = c;
    ctx.fillRect(x * NP_K, y * NP_K, NP_K, NP_K);
  };
  return { ctx, W, H, px };
}
function npRect(g, x, y, w, h, c) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g.px(Math.round(x) + i, Math.round(y) + j, c);
}

// 그림판 재사용 (사진 수십 장 그릴 때 캔버스를 매번 새로 만들면 메모리가 쌓임)
const npCanvases = {};
function npCanvas(name, w, h) {
  const c = npCanvases[name] || (npCanvases[name] = document.createElement("canvas"));
  c.width = w; // 크기 다시 정하면 지워짐
  c.height = h;
  return c;
}

// 얼굴이 바뀌는 나이 (avatar.js avAge: 22 수염 · 35 주름 · 45 흰 구레나룻 · 55 반백) 로만 나눔 → 같은 그림 재사용
const npAge = (age) => [55, 45, 35, 22].find((a) => (age || 18) >= a) || 18;

// 상반신 붙이기 (gx, gy 칸 위치, 48칸 크기). flip 이면 좌우 뒤집기
function npBust(g, look, age, uni, gx, gy, flip) {
  const off = npCanvas("bust", 48 * NP_K, 48 * NP_K);
  avBust(off, look, age, uni);
  g.ctx.save();
  if (flip) {
    g.ctx.translate((gx + 48) * NP_K, gy * NP_K);
    g.ctx.scale(-1, 1);
    g.ctx.drawImage(off, 0, 0);
  } else g.ctx.drawImage(off, gx * NP_K, gy * NP_K);
  g.ctx.restore();
}

// 전신 2배 (가까이 찍은 사진). avSprite 처럼 Scale2x 로 모서리 다듬음. (x, y) = 왼쪽 위 칸, 크기 32x52
function npSprite2(g, x0, y0, look, age, uni, pose, flip) {
  const src = Array.from({ length: 26 }, () => Array(16).fill(""));
  avSpriteDraw(
    (x, y, c) => {
      if (src[y] && x >= 0 && x < 16) src[y][x] = c || "";
    },
    0,
    0,
    look,
    age,
    uni,
    pose,
    flip,
  );
  const at = (x, y) => (y >= 0 && y < 26 && x >= 0 && x < 16 ? src[y][x] : "");
  const X = Math.round(x0);
  const Y = Math.round(y0);
  for (let y = 0; y < 26; y++)
    for (let x = 0; x < 16; x++) {
      const P = src[y][x];
      if (!P) continue;
      const A = at(x, y - 1);
      const B = at(x + 1, y);
      const C = at(x - 1, y);
      const D = at(x, y + 1);
      g.px(X + x * 2, Y + y * 2, (C === A && C !== D && A !== B ? A : P) || null);
      g.px(X + x * 2 + 1, Y + y * 2, (A === B && A !== C && B !== D ? B : P) || null);
      g.px(X + x * 2, Y + y * 2 + 1, (D === C && D !== B && C !== A ? C : P) || null);
      g.px(X + x * 2 + 1, Y + y * 2 + 1, (B === D && B !== A && D !== C ? D : P) || null);
    }
}

// 카메라 플래시
function npFlash(g, x, y) {
  g.px(x, y, "#ffffff");
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    g.px(x + dx, y + dy, "rgba(255,246,200,0.8)");
  for (const [dx, dy] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ])
    g.px(x + dx, y + dy, "rgba(255,246,200,0.35)");
}
function npFlashes(g, rnd, n, maxY) {
  for (let i = 0; i < n; i++) npFlash(g, 3 + Math.floor(rnd() * (g.W - 6)), 3 + Math.floor(rnd() * (maxY || g.H * 0.6)));
}

// 기자회견 뒷벽 (팀 색 바탕에 사각 무늬 반복, 글자·로고 없음)
function npBackdrop(g, base, mark) {
  const dark = avShade(base, -0.25);
  for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) g.px(x, y, (x + y) % 2 ? base : dark);
  for (let y = 2; y < g.H; y += 10)
    for (let x = (y / 10) % 2 ? 2 : 8; x < g.W; x += 12) {
      npRect(g, x, y, 4, 3, mark);
      npRect(g, x + 1, y + 1, 2, 1, avShade(mark, -0.3));
    }
}

// 회견 테이블 + 마이크
function npTable(g, rnd) {
  const y = g.H - 9;
  npRect(g, 0, y, g.W, 9, "#2b2f3a");
  npRect(g, 0, y, g.W, 1, "#4a5162");
  const cols = ["#d23b3b", "#2f6fd6", "#f2c94c", "#3a9a5b", "#e0e0e0", "#ff8a3d"];
  const mid = Math.floor(g.W / 2);
  for (let i = -3; i <= 3; i++) {
    const x = mid + i * 3 + (i > 0 ? 2 : 0) - 1;
    const top = y - 5 - Math.floor(rnd() * 3);
    for (let yy = top + 2; yy < y; yy++) g.px(x, yy, "#111");
    npRect(g, x - 1, top, 3, 2, "#222");
    npRect(g, x - 1, top + 2, 3, 1, cols[(i + 3) % cols.length]); // 방송사 색 띠
  }
}

// 트로피 (탁자 위)
function npTrophy(g, x, base) {
  const gold = "#f2c94c";
  const shade = "#b98a1f";
  npRect(g, x, base - 2, 8, 2, "#5a3a1a");
  npRect(g, x + 3, base - 6, 2, 4, gold);
  npRect(g, x + 1, base - 13, 6, 7, gold);
  npRect(g, x + 5, base - 13, 2, 7, shade);
  g.px(x, base - 12, gold);
  g.px(x, base - 11, gold);
  g.px(x + 7, base - 12, shade);
  g.px(x + 7, base - 11, shade);
  g.px(x + 2, base - 12, "#fff4c2");
}

// 구장 배경 위 칸 판 (pixel-park.js)
function npPark(canvas, team, league) {
  const park = pxParkCanvas(canvas, team, league, NP_K);
  if (!park) return null;
  return { ctx: park.ctx, W: park.g.W, H: park.g.H, px: park.g.px };
}

// 동료 · 상대 얼굴 (씨앗마다 다름)
function npMate(rnd, fb) {
  const f = () => Math.floor(rnd() * 5);
  return {
    skin: fb ? f() : [0, 1, 1, 2, 1][f()],
    hair: f(),
    hc: fb ? f() % 4 : [0, 0, 0, 1, 2][f()],
    eye: f(),
    mouth: f() % 3,
    beard: fb && rnd() < 0.5 ? f() : 0,
    fb: fb ? 1 : 0,
    eth: fb ? ["w", "l", "b", "w", "l"][f()] : "kr", // 미국 무대면 출신 섞음 (avatar.js avEth)
    ic: 0,
  };
}

// 장면 그리기. who: { look, age, uni, team, league, bat }
function npPaint(canvas, scene, who, seed) {
  if (["walkoff", "champ", "retire", "debut"].includes(scene)) {
    pxScene(canvas, scene, who);
    return;
  }
  const rnd = pxRng(avHash(`${scene}|${seed}`));
  const usa = ["MLB", "MILB"].includes(who.league);
  const u = who.uni;

  if (scene === "action" || scene === "korea" || scene === "duel" || scene === "injury" || scene === "brawl" || scene === "eject") {
    const g = npPark(canvas, who.team, who.league);
    if (!g) return;
    const top = g.H - 53; // 2배 전신 윗줄 (발이 잔디에)
    const big = (x, look, uni, pose, flip) => npSprite2(g, x, top, look, uni === NP_UMP || uni === NP_TRAINER ? 40 : who.age, uni, pose, flip);
    const uni = scene === "korea" ? NP_KOREA : u;
    const mid = Math.floor(g.W / 2);
    if (scene === "action" || scene === "korea") {
      if (who.bat) {
        big(mid - 22, who.look, uni, "swing", false);
        for (let i = 0; i < 12; i++) g.px(mid + 10 + i * 3, top + 14 - i * 1, i === 11 ? "#ffffff" : `rgba(255,255,255,${0.12 + i * 0.06})`); // 타구
      } else {
        npRect(g, mid - 30, g.H - 3, 56, 3, "#a5764a"); // 마운드
        npRect(g, mid - 24, g.H - 4, 44, 1, "#b98a5c");
        big(mid - 16, who.look, uni, "throw", false);
        for (let i = 0; i < 9; i++) g.px(mid - 20 - i * 4, top + 18 + i, i === 8 ? "#ffffff" : `rgba(255,255,255,${0.5 - i * 0.05})`);
      }
    } else if (scene === "duel") {
      const opp = npMate(rnd, usa);
      const oppUni = UNI_POOL[Math.floor(rnd() * UNI_POOL.length)];
      if (who.bat) {
        big(6, opp, oppUni, "throw", false);
        big(g.W - 40, who.look, u, "bat", true);
      } else {
        big(6, who.look, u, "throw", false);
        big(g.W - 40, opp, oppUni, "bat", true);
      }
      for (let i = 0; i < 8; i++) g.px(40 + i * 3, top + 16, `rgba(255,255,255,${0.2 + i * 0.1})`);
    } else if (scene === "injury") {
      // 가운데 주인공, 양옆 트레이너가 부축해서 더그아웃 쪽(왼쪽)으로
      big(mid - 40, npMate(rnd, usa), NP_TRAINER, "set", true);
      big(mid + 6, npMate(rnd, usa), NP_TRAINER, "set", true);
      big(mid - 17, who.look, u, "set", true);
      // 구급 가방
      const bx = mid + 40;
      npRect(g, bx, g.H - 10, 10, 7, "#f4f4f4");
      npRect(g, bx + 4, g.H - 9, 2, 5, "#d23b3b");
      npRect(g, bx + 2, g.H - 8, 6, 2, "#d23b3b");
      npRect(g, bx + 3, g.H - 11, 4, 1, "#888");
    } else if (scene === "brawl") {
      const opp = UNI_POOL[Math.floor(rnd() * UNI_POOL.length)];
      for (let i = 0; i < 7; i++) {
        const x = 4 + i * ((g.W - 22) / 6) + (rnd() - 0.5) * 4;
        avSpriteDraw(g.px, Math.round(x), g.H - 28 - Math.floor(rnd() * 3), npMate(rnd, usa), who.age, i % 2 ? opp : u, i % 3 ? "cheer" : "set", i % 2 === 1);
      }
      for (let i = 0; i < 30; i++) g.px(Math.floor(rnd() * g.W), g.H - 6 + Math.floor(rnd() * 5), "rgba(190,150,100,0.6)"); // 흙먼지
    } else {
      big(mid - 40, who.look, u, "set", false);
      big(mid + 6, npMate(rnd, usa), NP_UMP, "cheer", true);
    }
    return;
  }

  if (scene === "practice") {
    const g = npPark(canvas, who.team, "KBO2"); // 작은 낮 구장
    if (!g) return;
    // 배팅 케이지 그물
    for (let y = 4; y < g.H - 3; y++) for (let x = 8; x < g.W - 8; x++) if (x % 5 === 0 || y % 5 === 0) g.px(x, y, "rgba(30,30,30,0.28)");
    npSprite2(g, g.W / 2 - 22, g.H - 53, who.look, who.age, u, who.bat ? "swing" : "throw", false);
    // 공 바구니
    npRect(g, g.W - 22, g.H - 8, 8, 5, "#7b5a3a");
    for (let i = 0; i < 6; i++) g.px(g.W - 21 + i, g.H - 9 - (i % 2), "#ffffff");
    return;
  }

  const g = npGrid(canvas);
  if (!g) return;
  const by = g.H - 48; // 상반신 윗줄
  const cx = Math.floor(g.W / 2) - 24;

  if (scene === "airport") {
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) g.px(x, y, y < 26 ? (y < 2 ? "#9aa3ad" : "#8ec5ef") : "#c9ced6");
    for (let x = 0; x < g.W; x += 18) npRect(g, x, 0, 2, 26, "#7d8691"); // 창틀
    // 비행기 실루엣
    const px0 = 62;
    npRect(g, px0, 10, 26, 3, "#f4f6f8");
    npRect(g, px0 + 10, 6, 5, 4, "#f4f6f8");
    npRect(g, px0 + 9, 13, 6, 3, "#f4f6f8");
    npRect(g, px0 + 22, 6, 3, 4, "#f4f6f8");
    // 출발 안내판
    npRect(g, 6, 30, 34, 14, "#1b1f27");
    for (let y = 32; y < 43; y += 3) for (let x = 8; x < 38; x += 2) if (rnd() < 0.7) g.px(x, y, rnd() < 0.8 ? "#f2b233" : "#6fe08a");
    npBust(g, who.look, who.age, NP_SUIT, cx + 8, by, false);
    npFlashes(g, rnd, 6, 30);
    return;
  }
  if (scene === "street") {
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) g.px(x, y, avMix("#0c1020", "#28304a", y / g.H));
    for (let b = 0; b < 7; b++) {
      const x0 = b * 16 - 2;
      const h = 22 + Math.floor(rnd() * 22);
      npRect(g, x0, g.H - h, 14, h, b % 2 ? "#1a2034" : "#202842");
      for (let y = g.H - h + 2; y < g.H - 2; y += 4)
        for (let x = x0 + 2; x < x0 + 12; x += 3) if (rnd() < 0.45) npRect(g, x, y, 2, 2, rnd() < 0.7 ? "#f6d27a" : "#9fd3ff");
    }
    npBust(g, who.look, who.age, NP_CASUAL, cx, by + 2, false);
    npFlashes(g, rnd, 9);
    return;
  }
  if (scene === "army") {
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) g.px(x, y, y < 30 ? avMix("#bcd8ee", "#e8f0f4", y / 30) : "#a99f86");
    npRect(g, 0, 22, g.W, 14, "#6f7a5a"); // 막사
    for (let x = 4; x < g.W; x += 9) npRect(g, x, 26, 4, 4, "#d8dccb");
    npRect(g, 12, 2, 1, 34, "#d8d8d8"); // 깃대
    npRect(g, 13, 3, 10, 6, "#f4f4f4");
    npBust(g, who.look, who.age, NP_ARMY, cx + 10, by, false);
    return;
  }
  if (scene === "dugout") {
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) g.px(x, y, y < 8 ? "#0d0f14" : avMix("#27303a", "#161b22", y / g.H));
    npRect(g, 0, 8, g.W, 2, "#3b4552");
    for (let x = 0; x < g.W; x += 7) npRect(g, x, 12, 1, g.H - 12, "rgba(0,0,0,0.25)");
    npRect(g, 0, g.H - 18, g.W, 3, "#4a3a2a"); // 벤치 등받이
    npBust(g, who.look, who.age, u, cx, by + 9, false); // 고개 숙여 낮게
    npRect(g, 0, g.H - 10, g.W, 2, "#8e98a3"); // 앞 난간
    npRect(g, 0, g.H - 9, g.W, 1, "#5c6670");
    for (let x = 6; x < g.W; x += 20) npRect(g, x, g.H - 8, 2, 8, "#5c6670");
    return;
  }
  if (scene === "sorry") {
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) g.px(x, y, (x + y) % 2 ? "#7d8088" : "#757880");
    npBust(g, who.look, who.age, NP_SUIT, cx, by + 10, false); // 허리 숙임
    npTable(g, rnd);
    npFlashes(g, rnd, 12, 26);
    return;
  }
  if (scene === "hand") {
    npBackdrop(g, avShade(u.j, -0.2), u.t);
    npBust(g, who.look, who.age, NP_SUIT, cx - 22, by, false);
    npBust(g, npMate(rnd, false), 55, NP_SUIT, cx + 22, by, true);
    // 맞잡은 손
    npRect(g, Math.floor(g.W / 2) - 4, g.H - 14, 8, 4, who.look && avPal(who.look, who.age).skin);
    npRect(g, Math.floor(g.W / 2) - 1, g.H - 14, 1, 4, "rgba(0,0,0,0.25)");
    npFlashes(g, rnd, 5, 20);
    return;
  }

  // 기자회견류 (press, trophy, sign, draftcap, party, korea 명단 등)
  const gold = scene === "trophy" || scene === "party";
  npBackdrop(g, gold ? "#6b4f12" : avShade(u.j === "#f4f4f4" ? u.c : u.j, -0.15), gold ? "#f2c94c" : u.t);
  if (scene === "party")
    for (let i = 0; i < 60; i++) g.px(Math.floor(rnd() * g.W), Math.floor(rnd() * (g.H - 10)), ["#ffd978", "#ff7bac", "#9fd3ff", "#ffffff"][i % 4]);
  npBust(g, who.look, who.age, scene === "sign" ? NP_SUIT : u, cx, by, false);
  npTable(g, rnd);
  if (scene === "trophy") npTrophy(g, g.W - 26, g.H - 9);
  if (scene === "sign") {
    npRect(g, 14, g.H - 8, 14, 5, "#f4f4f4");
    for (let y = g.H - 7; y < g.H - 4; y += 2) npRect(g, 16, y, 9, 1, "#9aa0ad");
    npRect(g, 26, g.H - 9, 6, 1, "#1b1b1b");
  }
  npFlashes(g, rnd, scene === "press" ? 5 : 3, 22);
}

// 그림 주소 (캐시)
const npUrlCache = new Map();
function newsPhotoUrl(scene, who0, seed) {
  if (!who0 || !who0.look) return "";
  const who = { ...who0, age: npAge(who0.age) };
  const key = `${scene}|${seed % 4}|${JSON.stringify(who.look)}|${who.age}|${who.team}|${who.league}|${who.bat ? 1 : 0}|${who.uni.c}${who.uni.j}`;
  if (npUrlCache.has(key)) return npUrlCache.get(key);
  let url = "";
  try {
    const c = npCanvas("main", NP_W, NP_H);
    npPaint(c, scene, who, seed % 4);
    url = c.toDataURL();
  } catch (e) {
    console.error("기사 사진 그리기 실패 (news-photo.js)", e);
    url = "";
  }
  if (npUrlCache.size > 120) npUrlCache.clear();
  npUrlCache.set(key, url);
  return url;
}

// 기사 → 장면 (제목에 실패 말이 있으면 더그아웃)
function newsScene(a) {
  if (a.kind === "clutch" && /고개 숙|범타|피홈런/.test(a.title)) return "dugout";
  if (a.kind === "season" && /부진|아쉬|추락|최악|고개/.test(a.title)) return "dugout";
  return NP_SCENE[a.kind] || "action";
}

function newsCaption(scene, name, bat) {
  const list = NP_CAPTION[scene] || NP_CAPTION.press;
  const t = list.length > 1 && !bat ? list[1] : list[0];
  return t
    .replace("{n}{이}", `${name}${josaOf(name, "이")}`)
    .replace("{n}{을}", `${name}${josaOf(name, "을")}`)
    .replace("{n}", name);
}

// 사진 img 글. cls: a-img(썸네일) / a-pic(본문 큰 사진)
const newsImg = (url, cls) => (url ? `<img class="${cls}" src="${url}" alt="" loading="lazy">` : "");

// 감독 모드 신문 사진: 사진 설명 글로 장면 고름
function mgrPhotoScene(np) {
  const t = `${np.photo || ""}`;
  const rules = [
    [/얼싸안|마운드로 뛰어나와|헹가래/, "champ"],
    [/하이파이브|물세례|끝내기/, "walkoff"],
    [/배트를 던지|적시타|홈런/, "action"],
    [/주먹을 불끈|이닝을 마친/, "action"],
    [/막춤|축승회/, "party"],
    [/트로피/, "trophy"],
    [/악수/, "hand"],
    [/태극마크/, "korea"],
    [/모자를 쓰는/, "draftcap"],
    [/고개 숙인/, "sorry"],
    [/뒤엉킨|벤치클리어링/, "brawl"],
    [/퇴장/, "eject"],
  ];
  for (const [re, s] of rules) if (re.test(t)) return s;
  if (/경질|사퇴/.test(np.head)) return "dugout";
  if (np.tag === "우승") return "champ";
  return np.photo ? "action" : "press";
}
