// =============================================
// clutch-play.js : 결정적 순간 직접 승부 (미니게임)
// - 끝내기 찬스·우승 걸린 경기·9회·연장 같은 순간에만 '🎮 직접 승부' 버튼이 붙음 (clutchPlayable)
// - v1.15c 현실화 (헌영 요청):
//   존은 가로·세로 둘 다 (높낮이·몸쪽/바깥쪽). ABS(자동 볼판정)라 걸치면 스트라이크, 공 반 개 빠지면 볼
//   구종마다 구속·꺾임이 다름 (포심 떠오름, 슬라이더 옆으로, 커브·포크 아래로, 체인지업 가라앉음)
//   볼카운트 따라 볼 배합이 바뀜 (유리하면 유인구, 불리하면 직구로 존 승부)
//   맞으면 타구 속도·발사각으로 결과 (트래킹 데이터처럼). 정타여도 정면이면 잡힘
//   피치클락 (2026 KBO: 주자 없을 때 18초, 있을 때 23초). 투수는 넘기면 자동 볼
// - 타자: 노림수(직구/변화구) 고르면 공이 날아옴 → 홈플레이트 도착 순간에 스윙 (버튼, 화면 터치, 스페이스)
//   판정 폭(ms) = 컨택·클러치. 노림수 맞으면 넓어지고, 틀리면 좁아짐. 존 밖 공은 맞혀도 약함. 선구가 좋으면 구종이 일찍 보임
// - 투수: 구종 고르고 → 5x5 판에서 던질 곳 누름 → 제구 막대 멈춤 (제구·멘탈 클수록 가운데 칸 넓음)
//   빗나간 만큼 공이 흩어지고, 크게 빠진 변화구는 한가운데로 몰림(행잉). 투구 수 늘면 구속 떨어짐
//   타자는 성향(전력분석 메모)·카운트·직전 공(높은 직구 뒤 낮은 변화구는 잘 속음)대로 반응
// - 끝나면 choice.forced(성공 여부)·choice.playLog(중계 글)을 남기고 answerChoice (choice.js) 로 넘김 → resolveClutch 가 그 결과를 씀
// - 기존 작전 버튼은 그대로 있어서 빠른 진행 땐 그냥 누르면 됨
// =============================================

const CP = { base: 75, perfect: 0.35, late: 230, maxPitch: 12, sweep: 900, flight: 1.15, abs: 0.05 };
// base: 기본 판정 폭(ms) / perfect: 폭 중 정타 비율 / late: 도착 뒤 이만큼 지나면 그냥 보낸 걸로
// maxPitch: 한 타석 최대 공 수 / sweep: 제구 막대 한 번 가는 시간(ms)
// flight: 실제 비행시간(18.44m) 에 곱하는 값 (사람이 누를 수 있게 조금 느리게) / abs: ABS 존 걸침 폭 (존 크기 대비)

// 구종: dv 직구 대비 구속, bx 옆으로 꺾임(+ 팔 쪽), by 아래로 떨어짐(- 는 떠오름), fb 직구 계열
const CP_PITCH = {
  포심: { dv: 0, bx: 0, by: -0.08, fb: 1 },
  직구: { dv: 0, bx: 0, by: -0.08, fb: 1 },
  투심: { dv: -2, bx: 0.3, by: 0.15, fb: 1 },
  싱커: { dv: -3, bx: 0.3, by: 0.25, fb: 1 },
  커터: { dv: -6, bx: -0.25, by: 0.05, fb: 1 },
  슬라이더: { dv: -12, bx: -0.6, by: 0.25 },
  스위퍼: { dv: -15, bx: -0.95, by: 0.12 },
  커브: { dv: -24, bx: -0.3, by: 0.85 },
  체인지업: { dv: -14, bx: 0.4, by: 0.5 },
  포크: { dv: -10, bx: 0, by: 0.8 },
  스플리터: { dv: -9, bx: 0.05, by: 0.7 },
};
const cpKind = (name) => CP_PITCH[name] || CP_PITCH.슬라이더;
const cpIsFast = (name) => !!cpKind(name).fb;

// 존 좌표: u 가로(0 몸쪽 → 1 바깥쪽), v 세로(0 위 → 1 아래). 0~1 이 스트라이크존
// v2.2 화면: 실제 야구게임처럼 카메라 시점 (park3d.js P3D_CP 와 같은 숫자)
//   타석 = 포수 뒤 시점: 마운드 투수가 멀리 작게, 타자는 앞쪽 크게, 공이 나한테 다가오며 커짐
//   마운드 = 중계 시점: 투수 등 너머로 홈. 공이 멀어지며 작아짐
// 화면 위치는 구장 좌표(m)를 카메라로 찍어서 정함 (cpProj). 홈플레이트 (0,0,0), 마운드 쪽 -Z, 1루 쪽 +X
// 구심 옷: 남색 상의·모자 (팀 색 아님)
const CP_UMP_UNI = { c: "#1b2233", j: "#1b2233", t: "#3a4663" };
const CP_SCENE = { zw: 0.5, zTop: 1.05, zBot: 0.5, batX: 0.95, batZ: 0.15, mound: -18.44, moundH: 0.25, rel: -16.9, relH: 1.8, ballM: 0.074 };
const cpInZone = (u, v) => u >= -CP.abs && u <= 1 + CP.abs && v >= -CP.abs && v <= 1 + CP.abs;
const cpEdge = (u, v) => Math.min(Math.abs(u), Math.abs(1 - u), Math.abs(v), Math.abs(1 - v)) < CP.abs * 1.6;
const cpMs = (velo) => (18.44 / (velo / 3.6)) * 1000 * CP.flight;

let cpGame = null; // 진행 중인 미니게임 (저장 안 함)

function clutchPlayable(choice) {
  if (!choice || choice.key !== "clutch") return false;
  if (["seriesHero", "game7", "hsFinal"].includes(choice.kind)) return true;
  return /끝내기|9회|연장|노히트노런|사이클링/.test(choice.situation || "");
}

function clutchPlayButtonHtml() {
  return `<div class="cp-entry"><button id="cp-start" class="cp-go">🎮 직접 승부${fastMode ? " <small>(빠른 진행 중엔 아래 작전 버튼으로 결과만 봐도 돼요)</small>" : " <small>타이밍을 직접 맞춰요</small>"}</button><p class="small">또는 아래에서 작전만 고르면 예전처럼 능력치로 결과가 나와요.</p></div>`;
}

// 상대 투수 구종 (주무기 + 직구 + 이름으로 정한 하나)
function cpOppArsenal(o) {
  const main = o.pitch || "슬라이더";
  const extra = ["체인지업", "커브", "포크", "커터", "투심", "슬라이더"].filter((p) => p !== main);
  return ["포심", main, extra[avHash(o.name || "상대") % extra.length]];
}

// ---------------------------------------------
// 1. 시작
// ---------------------------------------------
function clutchPlayStart(player, choice) {
  const s = parseSituation(choice.situation); // broadcast.js
  const [b0, s0] = s.count === "3-2" ? [3, 2] : [0, 0];
  const o = choice.opp || {};
  const st = player.stats;
  const lv = choice.level || 58;
  const g = {
    player,
    choice,
    side: choice.side,
    balls: b0,
    strikes: s0,
    n: 0,
    log: [],
    busy: false,
    lines: [`🎙️ ${choice.stage}`, choice.situation],
    bases: s.bases,
    outs: s.outs,
    clockMax: s.bases.some(Boolean) ? 23 : 18, // 피치클락 (2026 KBO)
  };
  if (g.side === "bat") {
    g.guess = "fb";
    g.arsenal = cpOppArsenal(o);
    g.brk = o.pitch || g.arsenal[1];
    g.velo = o.velo || 146;
    // 판정 폭: 컨택·클러치. 숙적 궁합이 나쁘면 좁아짐 (nemesis.js aff)
    const nem = o.nemId ? (player.nemeses || []).find((n) => n.id === o.nemId) : null;
    g.win = clamp(CP.base + ((st.contact || 50) - lv) * 1.6 + ((st.clutch || 50) - 50) * 0.6, 32, 130) * (1 - clamp(nem ? nem.aff || 0 : 0, -0.15, 0.25));
    g.reveal = clamp(0.72 - ((st.eye || 50) - 50) / 180, 0.38, 0.78); // 날아오는 길 어디쯤에서 구종이 보이는지
    g.pow = clamp(((st.power || 50) - lv) / 60 + 0.25, 0.08, 0.6);
    g.lines.push(`마운드엔 ${o.team || "상대"} ${o.name || "투수"}. 최고 ${g.velo}km/h, ${g.arsenal.join("·")}. 주무기는 ${g.brk}.`);
  } else {
    initArsenal(player); // broadcast.js
    const list = player.arsenal && player.arsenal.length ? player.arsenal : ["포심", "슬라이더"];
    g.pitches = list.some(cpIsFast) ? list.slice(0, 4) : ["포심", ...list.slice(0, 3)];
    g.pitch = g.pitches[0];
    g.sweet = clamp(16 + ((st.control || 50) - lv) * 0.5 + ((st.mental || 50) - 50) * 0.15, 6, 34); // 제구 막대 가운데 칸 너비 %
    g.prev = null;
    g.bPow = clamp(((o.hr || 20) - 12) / 40, 0.05, 0.7); // 상대 타자 힘 (홈런 수로)
    g.bCon = clamp((parseFloat(o.avg || ".290") - 0.24) * 6, 0, 0.6); // 상대 타자 컨택
    g.lines.push(`타석엔 ${o.team || "상대"} ${o.name || "타자"}. 타율 ${o.avg || ".290"} ${o.hr || 20}홈런.`);
  }
  cpGame = g;
  cpRender();
  document.addEventListener("keydown", cpKey);
}

function cpKey(e) {
  if (!cpGame || (e.key !== " " && e.key !== "Enter")) return;
  const btn = cpGame.side === "bat" ? $("cp-swing") : $("cp-throw");
  if (btn && !btn.disabled) {
    e.preventDefault();
    btn.click();
  }
}

// ---------------------------------------------
// 2. 화면
// ---------------------------------------------
function cpCountHtml(g) {
  const dots = (n, max, cls) => Array.from({ length: max }, (_, i) => `<i class="${i < n ? cls : ""}"></i>`).join("");
  return `<div class="cp-count"><span>B ${dots(g.balls, 3, "b")}</span><span>S ${dots(g.strikes, 2, "s")}</span><span class="cp-n">${g.n}구</span><span class="cp-clock" id="cp-clock"></span></div>`;
}

// 던질 곳 5x5 (가운데 3x3 이 존). 몸쪽·바깥쪽은 타자 기준
function cpTargetHtml() {
  let h = "";
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 5; c++) {
      const zone = r >= 1 && r <= 3 && c >= 1 && c <= 3;
      h += `<button class="cp-cell${zone ? " z" : ""}" data-cell="${c},${r}" aria-label="${["높게 빠지게", "높게", "가운데 높이", "낮게", "낮게 빠지게"][r]} ${["몸쪽 빠지게", "몸쪽", "가운데", "바깥쪽", "바깥쪽 빠지게"][c]}"></button>`;
    }
  return `<div class="cp-target"><span class="cp-side">몸쪽</span><div class="cp-cells">${h}</div><span class="cp-side">바깥쪽</span></div>`;
}

function cpRender() {
  const g = cpGame;
  if (!g) return;
  const o = g.choice.opp || {};
  let ctrl;
  if (g.side === "bat") {
    const pct = Math.round(g.win);
    ctrl = `<p class="cp-q">어떤 공을 노릴까요? 고르면 바로 공이 날아와요.</p>
      <div class="cp-row"><button class="cp-pick${g.guess === "fb" ? " on" : ""}" data-cp="fb">직구 계열 노림</button><button class="cp-pick${g.guess === "br" ? " on" : ""}" data-cp="br">변화구 노림 (${g.brk} 등)</button></div>
      <button id="cp-swing" class="cp-act" disabled>스윙!</button>
      <p class="small">공이 홈플레이트(금색 줄)에 닿는 순간 스윙. 초록 칸을 눌러도 되고, PC는 스페이스. 점선 상자가 ABS 존이에요. 존 밖 공은 맞혀도 약하니 참는 게 나아요. 높은 공은 뜨고 낮은 공은 굴러가요. 판정 폭 약 ${pct}ms (컨택·클러치) · 노림수가 맞으면 더 넓어요. 피치클락 ${g.clockMax}초 안에 골라요.</p>`;
  } else {
    ctrl = `<p class="cp-q">구종을 고르고 던질 곳을 누르면 제구 막대가 움직여요. 가운데 칸에서 멈추면 원하는 곳으로 들어가요.</p>
      <div class="cp-row">${g.pitches.map((p) => `<button class="cp-pick${g.pitch === p ? " on" : ""}" data-cpp="${p}">${p}</button>`).join("")}</div>
      ${cpTargetHtml()}
      <div class="cp-meter" id="cp-meter"><div class="cp-sweet" style="width:${g.sweet}%;left:${50 - g.sweet / 2}%"></div><div class="cp-cursor" id="cp-cursor"></div></div>
      <button id="cp-throw" class="cp-act" disabled>던진다!</button>
      <p class="small">가운데 칸 너비 ${Math.round(g.sweet)}% (제구·멘탈). 크게 빠진 변화구는 한가운데로 몰려요. 같은 공을 같은 곳에 연달아 던지면 눈에 익고, 높은 직구 뒤 낮은 변화구는 잘 속아요. 피치클락 ${g.clockMax}초를 넘기면 볼이에요.</p>`;
  }
  const html = `<div class="cp-game" id="cp-game">
    <div class="cp-head"><b>🎮 직접 승부 · ${g.side === "bat" ? "타석" : "마운드"}</b> <span>vs ${o.name || "상대"}</span></div>
    ${cpCountHtml(g)}
    <div class="cp-field cp-cam ${g.side}" id="cp-field"><canvas class="cp-park" id="cp-park" aria-hidden="true"></canvas><canvas class="cp-mound" id="cp-mound" width="32" height="52" aria-hidden="true"></canvas>${g.side === "pit" ? `<canvas class="cp-ump" id="cp-ump" width="32" height="52" aria-hidden="true"></canvas><canvas class="cp-catch" id="cp-catch" width="32" height="52" aria-hidden="true"></canvas>` : ""}<canvas class="cp-box" id="cp-box" width="64" height="104" aria-hidden="true"></canvas><div class="cp-zone" id="cp-zone"></div><div class="cp-plate" id="cp-plate"></div><span class="cp-view">${g.side === "bat" ? "포수 뒤 시점" : "중계 시점"}</span><div class="cp-ball" id="cp-ball" hidden></div><div class="cp-mark" id="cp-mark" hidden></div><div class="cp-tag" id="cp-tag"></div></div>
    <ul class="cp-log" id="cp-log">${g.log.map((t) => `<li>${t}</li>`).join("")}</ul>
    ${ctrl}
  </div>`;
  choicePanel.innerHTML = html;
  const box = $("cp-game");
  if (box && box.scrollIntoView) box.scrollIntoView({ block: "start" });
  const field = $("cp-field");
  cpPaintField(g);
  if (g.side === "bat") {
    for (const b of choicePanel.querySelectorAll("[data-cp]"))
      b.addEventListener("click", () => {
        if (g.busy || g.done) return;
        g.guess = b.dataset.cp;
        cpPitch();
      });
    $("cp-swing").addEventListener("click", cpSwing);
    field.addEventListener("pointerdown", () => {
      if (g.fly && !g.fly.swung) cpSwing();
    });
  } else {
    for (const b of choicePanel.querySelectorAll("[data-cpp]"))
      b.addEventListener("click", () => {
        if (g.busy) return;
        g.pitch = b.dataset.cpp;
        for (const x of choicePanel.querySelectorAll("[data-cpp]")) x.classList.toggle("on", x === b);
      });
    for (const b of choicePanel.querySelectorAll("[data-cell]"))
      b.addEventListener("click", () => {
        if (g.busy) return;
        g.cell = b.dataset.cell.split(",").map(Number);
        for (const x of choicePanel.querySelectorAll("[data-cell]")) x.classList.toggle("on", x === b);
        cpMeterGo();
      });
    $("cp-throw").addEventListener("click", cpThrow);
    field.addEventListener("pointerdown", () => {
      const t = $("cp-throw");
      if (t && !t.disabled) cpThrow();
    });
  }
  cpClockStart();
}

// ---------------------------------------------
// 피치클락: 고르는 동안 줄어듦. 타자는 시간 다 되면 지금 노림수로 공이 옴, 투수는 볼
// ---------------------------------------------
function cpClockStart() {
  const g = cpGame;
  if (!g || g.done) return;
  clearInterval(g.clock);
  g.left = g.clockMax;
  const show = () => {
    const el = $("cp-clock");
    if (el) {
      el.textContent = `⏱ ${g.left}초`;
      el.classList.toggle("low", g.left <= 5);
    }
  };
  show();
  g.clock = setInterval(() => {
    if (cpGame !== g || g.done) return clearInterval(g.clock);
    if (g.busy) return; // 공 날아가는 중엔 안 셈
    g.left--;
    show();
    if (g.left > 0) return;
    clearInterval(g.clock);
    if (g.side === "bat") {
      cpSay("⏱ 피치클락이 다 됐어요. 지금 노림수 그대로 공이 들어와요", false);
      cpPitch();
    } else {
      g.meter = null;
      g.busy = true;
      g.n++;
      g.balls++;
      cpSay(`${g.n}구 ⏱ 피치클락 위반! 자동 볼`);
      if (g.balls >= 4) {
        cpSay("볼넷…");
        return cpWalk(g);
      }
      cpNext(g);
    }
  }, 1000);
}
const cpClockStop = (g) => clearInterval(g.clock);

// ---------------------------------------------
// 도트 장면 (avatar.js, pixel-park.js): 뒤에 우리 홈구장, 위에 투수, 옆에 타자
// ---------------------------------------------
// 타석 방향: 포수 쪽에서 보면 우타자는 왼쪽, 좌타자는 오른쪽. 상대 타자는 이름으로 정함
function cpLefty(g, mine) {
  if (mine) return (g.player.hand || "").charAt(2) === "좌";
  return avHash((g.choice.opp || {}).name) % 3 === 0;
}

function cpWho(g, mine) {
  const o = g.choice.opp || {};
  if (mine) return { look: avLook(g.player), age: g.player.age, uni: avPlayerUni(g.player) };
  const frn = ["MLB", "MILB", "NPB"].includes(g.player.league) ? 1 : 0; // 해외 무대 상대는 외국인 (이름으로 출신 짐작, avatar.js avEth)
  return { look: avLook({ name: o.name || "상대", school: o.team || "", frn }), age: o.age || 29, uni: avUni(o.team || "상대") };
}

function cpPose(which, pose, backMs) {
  const g = cpGame;
  const c = $(which === "mound" ? "cp-mound" : "cp-box");
  if (!g || !c) return;
  const mine = (which === "box") === (g.side === "bat");
  const w = cpWho(g, mine);
  // 중계 시점이면 투수는 뒷모습, 타자는 반대쪽을 봄
  const back = g.side === "pit" && which === "mound";
  const p = back ? { set: "back", throw: "backthrow" }[pose] || pose : pose;
  const flip = which === "box" && cpLefty(g, mine) !== (g.side === "pit");
  avSprite(c, w.look, w.age, w.uni, p, flip);
  if (backMs)
    setTimeout(() => {
      if (cpGame === g) cpPose(which, which === "mound" ? "set" : "bat");
    }, backMs);
}

// 카메라로 찍은 화면 위치. x·y 는 화면 % , s 는 1m 가 화면 높이의 몇 % 인지
function cpProj(g, x, y, z) {
  const c = P3D_CP[g.cam || (g.side === "bat" ? "cpb" : "cpp")];
  const [px, py, pz] = c.p;
  let f = [c.t[0] - px, c.t[1] - py, c.t[2] - pz];
  const n = Math.hypot(...f);
  f = f.map((v) => v / n);
  let r = [-f[2], 0, f[0]]; // f × 위(0,1,0)
  const rn = Math.hypot(...r);
  r = r.map((v) => v / rn);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [x - px, y - py, z - pz];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const zc = Math.max(0.3, dot(d, f));
  const k = 1 / Math.tan((c.fov * Math.PI) / 360);
  const A = g.aspect || 1.6;
  return { x: 50 + ((dot(d, r) / zc) * k * 50) / A, y: 50 - (dot(d, u) / zc) * k * 50, s: (k / zc) * 50 };
}

// 존 좌표 → 구장 좌표. 몸쪽은 타자 쪽 (우타자는 3루 쪽 -X)
function cpZoneXYZ(g, u, v) {
  const S = CP_SCENE;
  const side = cpMirror(g) ? 1 : -1;
  return [side * (S.zw / 2 - u * S.zw), S.zTop - v * (S.zTop - S.zBot), 0];
}

// 투수 팔 쪽 (오른손 투수는 -X). 내가 투수면 내 손, 상대 투수는 이름으로
function cpArm(g) {
  const lefty = g.side === "pit" ? (g.player.hand || "").charAt(0) === "좌" : avHash(((g.choice.opp || {}).name || "") + "p") % 4 === 0;
  return lefty ? 1 : -1;
}

// 선수·존·홈플레이트 자리 잡기 (화면 크기 바뀌면 다시)
function cpLayout(g) {
  const field = $("cp-field");
  if (!field) return;
  g.aspect = field.clientWidth && field.clientHeight ? field.clientWidth / field.clientHeight : 1.6;
  const S = CP_SCENE;
  const put = (el, foot, h) => {
    if (!el) return;
    el.style.left = `${foot.x}%`;
    el.style.top = `${foot.y - h}%`;
    el.style.height = `${h}%`;
  };
  put($("cp-mound"), cpProj(g, 0, S.moundH, S.mound), 1.95 * cpProj(g, 0, S.moundH, S.mound).s);
  // 중계 시점만: 포수(홈 뒤 1m 앉음)·구심(그 뒤 0.8m). 포수 뒤 시점에선 카메라 뒤라 안 보임
  const cf = cpProj(g, 0, 0, 1.0);
  put($("cp-catch"), cf, 1.9 * cf.s);
  const uf = cpProj(g, 0.2, 0, 1.8);
  put($("cp-ump"), uf, 1.95 * uf.s);
  const bx = (cpLefty(g, g.side === "bat") ? 1 : -1) * S.batX;
  const bf = cpProj(g, bx, 0, S.batZ);
  put($("cp-box"), bf, 1.9 * bf.s);
  const a = cpProj(g, ...cpZoneXYZ(g, 0, 0));
  const b = cpProj(g, ...cpZoneXYZ(g, 1, 1));
  const z = $("cp-zone");
  if (z) Object.assign(z.style, { left: `${Math.min(a.x, b.x)}%`, top: `${a.y}%`, width: `${Math.abs(b.x - a.x)}%`, height: `${b.y - a.y}%` });
  const pl = cpProj(g, -0.22, 0, 0);
  const pr = cpProj(g, 0.22, 0, 0);
  const plate = $("cp-plate");
  if (plate) Object.assign(plate.style, { left: `${Math.min(pl.x, pr.x)}%`, width: `${Math.abs(pr.x - pl.x)}%`, top: `${pl.y}%`, right: "auto" });
}

// 3D 구장이 없을 때 (고교·해외·CDN 못 불러옴): 도트 관중석 위에 그라운드를 같은 카메라로 그림
// 지평선 아래 잔디 → 내야 흙 (홈에서 파울라인 따라 + 마운드 중심 29m 호) → 내야 잔디 → 마운드·홈 흙 → 파울라인·홈플레이트
function cpGround(g, cv) {
  const c = cv.getContext("2d");
  const W = cv.width;
  const H = cv.height;
  const at = (x, z, y) => {
    const q = cpProj(g, x, y || 0, z);
    return [(q.x * W) / 100, (q.y * H) / 100];
  };
  const fill = (pts, col) => {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  const ring = (cx, cz, r, n) => Array.from({ length: n }, (_, i) => at(cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r));
  c.imageSmoothingEnabled = true;
  const hz = at(0, -3000)[1];
  const grd = c.createLinearGradient(0, hz, 0, H);
  grd.addColorStop(0, "#1d5a30");
  grd.addColorStop(1, "#2f7d3c");
  c.fillStyle = grd;
  c.fillRect(0, hz, W, H - hz);
  const m = CP_SCENE.mound;
  const arc = [];
  for (let a = -45; a >= -135; a -= 5) arc.push(at(Math.cos((a * Math.PI) / 180) * 29, m + Math.sin((a * Math.PI) / 180) * 29));
  const b = 27.43 / Math.SQRT2;
  fill([at(0, 0), at(b + 4, -b - 4), ...arc, at(-b - 4, -b - 4)], "#b98a5c");
  fill([at(0, -3), at(b - 2.5, -b), at(0, -2 * b + 2.5), at(-b + 2.5, -b)], "#2b7438");
  fill(ring(0, m, 2.74, 24), "#c29466");
  fill(ring(0, 0, 3.96, 24), "#b98a5c");
  c.strokeStyle = "rgba(255,255,255,0.85)";
  c.lineWidth = Math.max(1, W / 360);
  for (const sx of [1, -1]) {
    c.beginPath();
    c.moveTo(...at(0, 0));
    c.lineTo(...at(sx * 120, -120));
    c.stroke();
  }
  fill([at(-0.22, 0), at(0.22, 0), at(0.22, 0.22), at(0, 0.43), at(-0.22, 0.22)], "#f4f4f4");
}

function cpPaintField(g) {
  cpLayout(g);
  const park = $("cp-park");
  if (park) {
    park.width = park.clientWidth || 360;
    park.height = park.clientHeight || 225;
    const team = g.player.team || g.player.school;
    try {
      pxParkCanvas(park, team, g.player.league, 3);
      cpGround(g, park);
    } catch (e) {
      console.error("구장 그리기 실패 (pixel-park.js)", e);
    }
    // KBO 구장이면 3D 구장을 같은 카메라로 찍어서 덮음 (못 불러오면 도트 그대로)
    if (g.player.league === "KBO" && typeof p3dShot === "function" && p3dHas(team))
      p3dShot(team, g.side === "bat" ? "cpb" : "cpp", 640, 400).then((img) => {
        if (!img || !park.isConnected) return;
        const c = park.getContext("2d");
        c.imageSmoothingEnabled = true;
        c.drawImage(img, 0, 0, park.width, park.height);
        park.classList.add("is-3d");
      });
  }
  cpPose("mound", "set");
  cpPose("box", "bat");
  const cc = $("cp-catch");
  if (cc) avSprite(cc, avLook({ name: `${g.player.team || g.player.school || ""} 포수` }), 30, avPlayerUni(g.player), "crouch");
  const uc = $("cp-ump");
  if (uc) avSprite(uc, avLook({ name: "구심" }), 45, CP_UMP_UNI, "ump");
}

function cpSay(t, keep) {
  const g = cpGame;
  g.log.push(t);
  if (keep !== false) g.lines.push(t);
  const ul = $("cp-log");
  if (ul) {
    ul.insertAdjacentHTML("beforeend", `<li>${t}</li>`);
    ul.scrollTop = ul.scrollHeight;
  }
}

// 화면 가로 위치: 타자가 왼손이면 몸쪽·바깥쪽이 거울
const cpMirror = (g) => cpLefty(g, g.side === "bat");

// 공을 날림. (u,v) 도착 존 좌표 / ms 걸리는 시간 / k 구종 (꺾임은 뒤쪽 40%에서)
// 투수 손에서 놓은 곳 → 홈까지 구장 좌표로 움직이고 카메라로 찍음. 가까우면 커지고 멀면 작아짐
function cpFly(g, u, v, ms, k, onTag, done) {
  const ball = $("cp-ball");
  const field = $("cp-field");
  if (!ball) return;
  ball.hidden = false;
  ball.className = "cp-ball";
  const mark = $("cp-mark");
  if (mark) mark.hidden = true;
  const S = CP_SCENE;
  const t0 = performance.now();
  const arm = cpArm(g);
  const E = cpZoneXYZ(g, u, v);
  const br = [arm * k.bx * 0.35, -k.by * 0.4]; // 꺾이는 양 (m): 팔 쪽으로 휨, 아래로 떨어짐
  const st = [arm * 0.45, S.relH, S.rel];
  const H = (field && field.clientHeight) || 225;
  const big = g.side === "bat" ? 1.25 : 2.2; // 멀리서 보는 중계 시점은 공을 좀 크게
  let tagged = false;
  const step = (now) => {
    if (cpGame !== g || !$("cp-ball")) return;
    const p = Math.min(1, (now - t0) / ms);
    const late = p < 0.6 ? 0 : Math.pow((p - 0.6) / 0.4, 1.8);
    const x = st[0] + (E[0] - br[0] - st[0]) * p + br[0] * late;
    const y = st[1] + (E[1] - br[1] - st[1]) * p + br[1] * late + Math.sin(Math.PI * p) * 0.18;
    const z = st[2] + (E[2] - st[2]) * p;
    const q = cpProj(g, x, y, z);
    const px = clamp(((S.ballM * q.s) / 100) * H * big, 4, 30);
    ball.style.left = `${q.x}%`;
    ball.style.top = `${q.y}%`;
    ball.style.transform = `translate(-50%, -50%) scale(${(px / 22).toFixed(3)})`;
    if (!tagged && onTag && p >= onTag.at) {
      tagged = true;
      ball.classList.add(onTag.cls);
      const tag = $("cp-tag");
      if (tag) tag.textContent = onTag.text;
    }
    if (p < 1) requestAnimationFrame(step);
    else {
      if (mark) {
        const m = cpProj(g, ...E);
        mark.hidden = false;
        mark.style.left = `${m.x}%`;
        mark.style.top = `${m.y}%`;
      }
      if (done) done();
    }
  };
  requestAnimationFrame(step);
}

// ABS 판정 글 (존 끝 근처일 때만)
function cpAbsWord(u, v, strike) {
  if (!cpEdge(u, v)) return "";
  return strike ? " (ABS: 존 끝에 걸쳤어요)" : " (ABS: 공 반 개 빠졌어요)";
}

// 위치 말
function cpWhere(u, v) {
  const hOut = v < 0 || v > 1;
  const sOut = u < 0 || u > 1;
  const h = v < 0 ? "높게" : v > 1 ? "낮게" : v < 0.34 ? "높은" : v > 0.66 ? "낮은" : "";
  const s = u < 0 ? "몸쪽" : u > 1 ? "바깥쪽" : u < 0.34 ? "몸쪽" : u > 0.66 ? "바깥쪽" : "가운데";
  if (hOut && sOut) return `${h} ${s}으로 빠진`;
  if (hOut) return `${s === "가운데" ? "" : s + " "}${v < 0 ? "높게 뜬" : "낮게 떨어진"}`;
  if (sOut) return `${h ? h + " " : ""}${u < 0 ? "몸쪽에 붙은" : "바깥쪽으로 빠진"}`;
  return `${h ? h + " " : ""}${s}`;
}

// ---------------------------------------------
// 3. 맞은 공: 타구 속도·발사각 → 결과 (KBO 트래킹처럼)
// ---------------------------------------------
// q 맞힌 질 0~1 / pow 힘 0~0.7 / v 높낮이 / err 타이밍(- 빠름 당겨침, + 늦음 밀어침) / chase 존 밖
function cpBatted(q, pow, v, err, chase) {
  const ev = round(clamp(100 + q * 52 + pow * 28 - (chase ? 14 : 0) + gauss() * 6, 70, 182), 1);
  const la = Math.round(clamp(32 - v * 34 + (q - 0.5) * 6 + gauss() * 11, -30, 70));
  const dir = err < -25 ? "당겨친" : err > 25 ? "밀어친" : "가운데로 간";
  let how;
  if (la < 8) how = Math.random() < (ev >= 155 ? 0.5 : ev >= 140 ? 0.3 : 0.12) ? "1b" : "go";
  else if (la < 26) how = Math.random() < clamp(0.45 + (ev - 135) / 60, 0.3, 0.85) ? (ev >= 158 && Math.random() < 0.4 ? "2b" : "1b") : "ld";
  else if (la < 42) {
    const hrP = ev >= 168 ? 0.85 : ev >= 160 ? 0.5 : ev >= 154 ? 0.18 : 0;
    if (Math.random() < hrP) how = "hr";
    else if (ev >= 150 && Math.random() < 0.3) how = Math.random() < 0.15 ? "3b" : "2b";
    else how = "fo";
  } else how = "pop";
  return { ev, la, dir, how, hit: ["1b", "2b", "3b", "hr"].includes(how) };
}

function cpBattedText(b, bases) {
  const data = `(타구 속도 ${b.ev}km/h · 발사각 ${b.la}°)`;
  const t = {
    hr: "큽니다! 담장을 넘어갑니다!!!",
    "3b": "외야 깊숙한 곳까지! 3루까지 갑니다!",
    "2b": `${b.dir} 타구가 외야를 가릅니다! 2루타!`,
    "1b": b.la < 8 ? `${b.dir} 땅볼이 내야를 빠져나가요! 안타!` : `${b.dir} 라인드라이브, 안타!`,
    go: pick(["유격수 앞 땅볼", "2루수 정면 땅볼", "3루수가 잡아서 1루로"]) + (bases[0] ? ", 병살 코스!" : ", 아웃"),
    ld: pick(["잘 맞았는데 2루수 정면 직선타!", "날카로운 타구, 3루수 다이빙 캐치!", "외야수 정면으로 가는 라이너"]),
    fo: bases[2] ? pick(["외야 뜬공… 얕아서 3루 주자 못 뛰어요", "중견수 앞 뜬공, 주자 그대로"]) : pick(["외야 뜬공, 잡혔어요", "펜스 앞에서 잡히는 뜬공"]),
    pop: "높이 뜬 내야 뜬공…",
  }[b.how];
  return `${t} ${data}`;
}

// ---------------------------------------------
// 4. 타자
// ---------------------------------------------
// 상대 볼 배합: 카운트·전력분석 메모 성향
function cpOppPitch(g) {
  const tend = g.choice.tend;
  const ahead = g.strikes > g.balls;
  const behind = g.balls >= 2 && g.balls > g.strikes;
  let fbP = behind ? 0.72 : ahead ? 0.35 : 0.55;
  if (tend === "fbFirst" && g.n === 0) fbP = 0.8;
  if (tend === "putaway" && g.strikes === 2) fbP = 0.15;
  if (tend === "tired") fbP += 0.1;
  const fb = Math.random() < fbP;
  const offs = g.arsenal.filter((p) => !cpIsFast(p));
  const name = fb ? "포심" : Math.random() < 0.65 || !offs.length ? g.brk : pick(offs);
  const k = cpKind(name);
  // 던지려는 곳: 불리하면 존 안, 2스트라이크면 유인구. 변화구는 낮게
  const zoneP = clamp(0.52 + (g.balls === 3 ? 0.25 : behind ? 0.12 : 0) - (g.strikes === 2 ? 0.18 : 0) + (tend === "wild" ? -0.12 : 0), 0.2, 0.85);
  let u;
  let v;
  if (Math.random() < zoneP) {
    u = 0.08 + Math.random() * 0.84;
    v = k.fb ? 0.1 + Math.random() * 0.7 : 0.35 + Math.random() * 0.6;
  } else if (!k.fb && Math.random() < 0.7) {
    u = 0.1 + Math.random() * 0.8; // 낮게 떨어지는 유인구
    v = 1.08 + Math.random() * 0.3;
  } else {
    const side = Math.random() < 0.5;
    u = side ? -0.1 - Math.random() * 0.25 : 1.1 + Math.random() * 0.25;
    v = k.fb && Math.random() < 0.4 ? -0.15 - Math.random() * 0.2 : 0.2 + Math.random() * 0.7;
  }
  const velo = round(g.velo + k.dv - Math.random() * 2 - Math.max(0, g.n - 6) * 0.3, 0);
  return { name, k, fb: !!k.fb, u, v, velo };
}

function cpPitch() {
  const g = cpGame;
  if (!g || g.busy || g.done) return;
  g.busy = true;
  for (const b of choicePanel.querySelectorAll("[data-cp]")) b.classList.toggle("on", b.dataset.cp === g.guess);
  const tag = $("cp-tag");
  if (tag) tag.textContent = "";
  const P = cpOppPitch(g);
  const ms = cpMs(P.velo);
  const swingBtn = $("cp-swing");
  setTimeout(
    () => {
      if (cpGame !== g) return;
      g.n++;
      const cnt = choicePanel.querySelector(".cp-count");
      if (cnt) cnt.outerHTML = cpCountHtml(g);
      g.fly = { t0: performance.now(), ms, ...P, inZone: cpInZone(P.u, P.v), swung: false };
      if (swingBtn) swingBtn.disabled = false;
      cpPose("mound", "throw", 320);
      cpFly(g, P.u, P.v, ms, P.k, { at: g.reveal, cls: P.fb ? "fast" : "brk", text: `${P.name}!` }, null);
      g.fly.timer = setTimeout(() => cpTake(g), ms + CP.late);
    },
    450 + Math.random() * 500,
  );
}

function cpSwing() {
  const g = cpGame;
  const f = g && g.fly;
  if (!f || f.swung) return;
  f.swung = true;
  clearTimeout(f.timer);
  const sb = $("cp-swing");
  if (sb) sb.disabled = true;
  cpPose("box", "swing", 650);
  const err = performance.now() - (f.t0 + f.ms); // - 이르면 빠름, + 늦음
  const guessOk = (g.guess === "fb") === f.fb;
  // 존 밖 공은 맞히기 어렵고, 많이 빠질수록 더
  const out = Math.max(0, -f.u, f.u - 1, -f.v, f.v - 1);
  const w = g.win * (guessOk ? 1.35 : 0.7) * (f.inZone ? 1 : clamp(0.6 - out, 0.15, 0.6));
  const a = Math.abs(err);
  const when = err < 0 ? "빨랐어요" : "늦었어요";
  const head = `${g.n}구 ${cpWhere(f.u, f.v)} ${f.name} ${f.velo}km/h`;
  g.fly = null;
  if (a > w * 1.7) return cpStrike(g, `${head}, 헛스윙! (${when}, ${Math.round(a)}ms)`, false);
  if (a > w) {
    // 아슬아슬하게 스침: 2스트라이크면 가끔 파울팁 삼진
    if (g.strikes === 2 && Math.random() < 0.18) return cpStrike(g, `${head}, 파울팁! 포수 미트에 들어가요`, false);
    return cpStrike(g, `${head}, 걷어낸 파울 (${when})`, true);
  }
  // 맞힘: 질 = 타이밍이 정확할수록 높음
  const q = clamp(1 - a / w, 0, 1) * (a <= w * CP.perfect ? 1 : 0.75);
  if (q < 0.35 && Math.random() < 0.5) return cpStrike(g, `${head}, 빗맞은 파울 (${when})`, true);
  const b = cpBatted(q, g.pow, clamp(f.v, -0.3, 1.3), err, !f.inZone);
  const text = `${head}, ${cpBattedText(b, g.bases)}`;
  cpHitShow(g, b, err, () => {
    cpSay(text);
    cpEnd(b.hit, b.hit ? b.how : "out", guessOk);
  });
}

// 안 휘두름 → ABS 판정
function cpTake(g) {
  if (cpGame !== g || !g.fly || g.fly.swung) return;
  const f = g.fly;
  g.fly = null;
  const sb = $("cp-swing");
  if (sb) sb.disabled = true;
  const head = `${g.n}구 ${cpWhere(f.u, f.v)} ${f.name} ${f.velo}km/h`;
  if (f.inZone) return cpStrike(g, `${head}, 지켜봤는데 스트라이크${cpAbsWord(f.u, f.v, true)}`, false);
  // 몸쪽으로 크게 빠지면 가끔 몸에 맞는 공
  if (f.u < -0.3 && Math.random() < 0.35) {
    cpSay(`${head}, 몸에 맞는 공!`);
    return cpWalk(g, true);
  }
  g.balls++;
  cpSay(`${head}, 볼${cpAbsWord(f.u, f.v, false)}. 잘 참았어요`);
  if (g.balls >= 4) {
    cpSay("볼넷!");
    return cpWalk(g);
  }
  cpNext(g);
}

function cpStrike(g, text, foul) {
  cpSay(text);
  if (foul && g.strikes >= 2) return cpNext(g);
  g.strikes++;
  if (g.strikes >= 3) {
    cpSay(g.side === "bat" ? "삼진…" : "삼진!!!");
    return cpEnd(g.side !== "bat", "k");
  }
  cpNext(g);
}

// 볼넷·몸에 맞는 공: 만루면 밀어내기(타자 성공·투수 실패), 아니면 다음 타자에게 넘어감 (반반보다 조금 불리)
function cpWalk(g, hbp) {
  const full = g.bases.every(Boolean);
  if (full) {
    cpSay(g.side === "bat" ? `${hbp ? "몸에 맞고 " : ""}밀어내기! 3루 주자가 걸어 들어와요` : "밀어내기… 3루 주자가 걸어 들어와요");
    return cpEnd(g.side === "bat", "bb");
  }
  const ok = Math.random() < (g.side === "bat" ? 0.42 : 0.5);
  cpSay(
    g.side === "bat"
      ? `다음 타자가 ${ok ? "적시타! 내가 만든 찬스가 살았어요" : "범타… 찬스가 날아갔어요"}`
      : `다음 타자는 ${ok ? "범타! 위기를 넘겼어요" : "적시타… 결국 점수를 줬어요"}`,
  );
  cpEnd(ok, "bb");
}

function cpNext(g) {
  cpClockStop(g);
  if (g.n >= CP.maxPitch) {
    // 너무 길어지면 마지막 공 승부
    const ok = Math.random() < 0.45;
    cpSay(ok ? "끈질긴 승부 끝에 결국 이겼어요!" : "끈질긴 승부 끝에 결국 졌어요");
    return cpEnd(ok, ok ? "1b" : "out");
  }
  const box = choicePanel.querySelector(".cp-count");
  if (box) box.outerHTML = cpCountHtml(g);
  setTimeout(() => {
    if (cpGame !== g) return;
    g.busy = false;
    const ball = $("cp-ball");
    if (ball) ball.hidden = true;
    if (g.side === "pit") cpMeterReset();
    cpClockStart();
  }, 700);
}

// ---------------------------------------------
// 5. 투수
// ---------------------------------------------
function cpMeterReset() {
  const t = $("cp-throw");
  if (t) t.disabled = true;
  for (const x of choicePanel.querySelectorAll("[data-cell]")) x.classList.remove("on");
  cpGame.meter = null;
  cpGame.cell = null;
}

function cpMeterGo() {
  const g = cpGame;
  if (g.meter) return;
  const t = $("cp-throw");
  if (t) t.disabled = false;
  g.meter = { t0: performance.now() };
  const step = (now) => {
    if (cpGame !== g || !g.meter) return;
    const k = ((now - g.meter.t0) / CP.sweep) % 2;
    g.meter.pos = (k < 1 ? k : 2 - k) * 100;
    const c = $("cp-cursor");
    if (c) c.style.left = `${g.meter.pos}%`;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 5x5 칸 → 존 좌표 (가운데 3x3 이 0~1)
const cpCellUV = ([c, r]) => [(c - 1 + 0.5) / 3, (r - 1 + 0.5) / 3];

function cpThrow() {
  const g = cpGame;
  if (!g || !g.meter || g.busy || !g.cell) return;
  const pos = g.meter.pos || 0;
  g.meter = null;
  g.busy = true;
  cpClockStop(g);
  const t = $("cp-throw");
  if (t) t.disabled = true;
  const off = Math.abs(pos - 50);
  const half = g.sweet / 2;
  const k = cpKind(g.pitch);
  const fb = !!k.fb;
  let [u, v] = cpCellUV(g.cell);
  // 빗나간 만큼 흩어짐. 크게 빠진 변화구는 가운데로 몰림 (행잉)
  let aim = "원하는 곳으로";
  const spread = off <= half ? 0.05 : off <= g.sweet ? 0.22 : 0.42;
  u += gauss() * spread;
  v += gauss() * spread;
  if (off > half && off <= g.sweet) aim = "살짝 빠졌어요";
  else if (off > g.sweet) {
    aim = "실투!";
    if (!fb && Math.random() < 0.6) {
      u = 0.35 + Math.random() * 0.3;
      v = 0.25 + Math.random() * 0.3;
      aim = "실투! 변화구가 덜 꺾여 가운데로 몰려요";
    }
  }
  const st = g.player.stats;
  const lv = g.choice.level || 58;
  let q = (fb ? ((st.velocity || 50) + (st.stuff || 50)) / 2 : st.breaking || 50) - lv;
  const tend = g.choice.tend;
  if (tend === "fbHitter") q += fb ? -8 : 6;
  if (tend === "slowBat" && fb) q += 8;
  // 같은 공 연달아 → 눈에 익음. 높은 직구 뒤 낮은 변화구 → 눈높이가 바뀌어 잘 속음
  const key = `${g.pitch}|${g.cell.join(",")}`;
  if (g.prev && g.prev.key === key) q -= 10;
  else if (g.prev && g.prev.pitch === g.pitch) q -= 5;
  const tunnel = !!(g.prev && g.prev.fb && g.prev.v < 0.4 && !fb && v > 0.75);
  if (tunnel) q += 8;
  g.prev = { key, pitch: g.pitch, fb, v };
  g.n++;
  const top = avgVelo(g.player, "pen") + 2;
  const velo = round(top + k.dv + Math.random() * 1.5 - Math.max(0, g.n - 6) * 0.4, 1); // 투구 수 늘면 구속 빠짐
  const head = `${g.n}구 ${cpWhere(u, v)} ${g.pitch} ${velo}km/h (${aim})`;
  cpPose("mound", "throw", 320);
  cpFly(g, u, v, cpMs(velo), k, null, () => cpBatterAct(g, u, v, q, head, tunnel));
}

// 타자 반응
function cpBatterAct(g, u, v, q, head, tunnel) {
  if (cpGame !== g) return;
  const tend = g.choice.tend;
  const inZ = cpInZone(u, v);
  const out = Math.max(0, -u, u - 1, -v, v - 1);
  const mid = inZ && u > 0.3 && u < 0.7 && v > 0.3 && v < 0.7;
  let sw = inZ ? (tend === "patient" ? 0.55 : tend === "hacker" ? 0.82 : 0.68) : (tend === "hacker" ? 0.5 : tend === "patient" ? 0.12 : 0.28) - out * 0.6;
  if (g.strikes === 2) sw += inZ ? 0.18 : 0.12;
  if (g.balls === 3 && g.strikes < 2) sw -= 0.2; // 3볼이면 기다림
  if (mid) sw += 0.1;
  if (tunnel) sw += 0.15;
  if (Math.random() >= clamp(sw, 0.03, 0.95)) {
    if (inZ) return cpStrike(g, `${head}, 루킹 스트라이크${cpAbsWord(u, v, true)}`, false);
    if (u < -0.3 && Math.random() < 0.3) {
      cpSay(`${head}, 몸에 맞는 공…`);
      return cpWalk(g, true);
    }
    g.balls++;
    cpSay(`${head}, 볼${cpAbsWord(u, v, false)}`);
    if (g.balls >= 4) {
      cpSay("볼넷…");
      return cpWalk(g);
    }
    return cpNext(g);
  }
  cpPose("box", "swing", 650);
  // 헛스윙: 공 질, 존 구석·밖, 떨어지는 공일수록
  const edge = inZ && !mid ? 0.08 : 0;
  const miss = clamp(0.2 + q / 90 + edge + out * 0.9 - (mid ? 0.12 : 0) - g.bCon * 0.3 + (tunnel ? 0.1 : 0), 0.04, 0.85);
  if (Math.random() < miss) return cpStrike(g, `${head}, 헛스윙!`, false);
  if (Math.random() < (inZ ? 0.42 : 0.6)) return cpStrike(g, `${head}, 파울`, true);
  // 맞음: 가운데 실투일수록 잘 맞음
  const qual = clamp(0.55 - q / 70 + (mid ? 0.25 : 0) - out * 0.8 + g.bCon * 0.4 + gauss() * 0.15, 0, 1);
  const spray = gauss() * 40;
  const b = cpBatted(qual, g.bPow, clamp(v, -0.3, 1.3), spray, !inZ);
  const text = `${head}, ${cpBattedText(b, g.bases)}`;
  cpHitShow(g, b, spray, () => {
    cpSay(text);
    cpEnd(!b.hit, b.hit ? b.how : "out");
  });
}

// ---------------------------------------------
// 6. 끝: 결과를 원래 선택지 하나로 바꿔서 answerChoice 로
// ---------------------------------------------
// ---------------------------------------------
// 맞은 뒤: 타구 카메라 (v2.2). 홈 뒤 높은 화면으로 바꾸고 공이 날아가 떨어지는 곳까지 보여 줌
// 결과(how)는 이미 정해져 있고 그림만 맞춤: 방향은 타이밍(빠르면 당겨침), 거리·높이는 결과 종류로
// 무작위는 Math.random 대신 avHash (그림 때문에 결과 난수가 바뀌지 않게)
// ---------------------------------------------
const CP_FLY = {
  // d 거리(m) / h 최고 높이(m) / t 날아가는 시간(ms) / a 방향 퍼짐(도) / word 떨어질 때 글
  hr: { d: 142, h: 34, t: 2800, a: 30, word: "홈런!!" },
  "3b": { d: 112, h: 16, t: 2200, a: 34, word: "3루타!" },
  "2b": { d: 92, h: 9, t: 1800, a: 38, word: "2루타!" },
  "1b": { d: 62, h: 4, t: 1400, a: 36, word: "안타!" },
  go: { d: 30, h: 0.6, t: 1100, a: 38, word: "땅볼 아웃" },
  ld: { d: 38, h: 2.4, t: 800, a: 34, word: "직선타 아웃" },
  fo: { d: 84, h: 26, t: 2400, a: 30, word: "뜬공 아웃" },
  pop: { d: 24, h: 34, t: 2400, a: 30, word: "내야 뜬공" },
};

// 수비 위치 9명 (m)
const CP_FIELDERS = [
  [0, -18.4],
  [0, 1],
  [17, -26],
  [9, -38],
  [-9, -38],
  [-17, -26],
  [-30, -78],
  [0, -92],
  [30, -78],
];

function cpHitShow(g, b, err, done) {
  cpClockStop(g);
  const field = $("cp-field");
  const park = $("cp-park");
  const F = CP_FLY[b.how] || CP_FLY.fo;
  if (!field || !park) return done();
  const pull = cpLefty(g, g.side === "bat") ? 1 : -1; // 우타자 당겨치면 3루 쪽 (-X)
  const seed = avHash(`${g.n}|${b.ev}|${b.la}`);
  const ang = (clamp(-err / 3, -F.a, F.a) + ((seed % 11) - 5) * 1.5) * pull; // + 면 당겨침 쪽으로
  const rad = (ang * Math.PI) / 180;
  let ex = Math.sin(rad) * F.d;
  let ez = -Math.cos(rad) * F.d;
  // 아웃이면 제일 가까운 수비수 글러브로 (땅볼은 내야수만)
  if (!b.hit) {
    const pool = CP_FIELDERS.slice(2, b.how === "go" ? 6 : 9);
    const near = pool.reduce((a, f) => (Math.hypot(f[0] - ex, f[1] - ez) < Math.hypot(a[0] - ex, a[1] - ez) ? f : a));
    [ex, ez] = near;
  }
  setTimeout(() => {
    if (cpGame !== g) return;
    g.cam = "cpw";
    field.classList.add("hit");
    for (const id of ["cp-mound", "cp-box", "cp-catch", "cp-ump", "cp-zone", "cp-plate", "cp-mark"]) {
      const el = $(id);
      if (el) el.hidden = true;
    }
    const view = field.querySelector(".cp-view");
    if (view) view.textContent = "타구 카메라";
    // 배경: 도트 관중석 + 원근 그라운드, KBO면 3D 를 같은 카메라로
    const team = g.player.team || g.player.school;
    try {
      pxParkCanvas(park, team, g.player.league, 3);
      cpGround(g, park);
      cpFielders(g, park);
    } catch (e) {
      console.error("타구 화면 그리기 실패", e);
    }
    if (g.player.league === "KBO" && typeof p3dShot === "function" && p3dHas(team))
      p3dShot(team, "cpw", 640, 400).then((img) => {
        if (!img || !park.isConnected || cpGame !== g) return;
        park.getContext("2d").drawImage(img, 0, 0, park.width, park.height);
        cpFielders(g, park);
        park.classList.add("is-3d");
      });
    const ball = $("cp-ball");
    const tag = $("cp-tag");
    if (tag) tag.textContent = "";
    if (!ball) return done();
    ball.hidden = false;
    ball.className = "cp-ball hit";
    let shadow = $("cp-shadow");
    if (!shadow) {
      shadow = document.createElement("div");
      shadow.id = "cp-shadow";
      shadow.className = "cp-shadow";
      field.appendChild(shadow);
    }
    const t0 = performance.now();
    const step = (now) => {
      if (cpGame !== g || !ball.isConnected) return;
      const p = Math.min(1, (now - t0) / F.t);
      // 땅볼·안타 땅볼은 튀면서 감, 나머지는 포물선
      const ground = b.how === "go" || (b.how === "1b" && b.la < 8);
      const y = ground ? Math.abs(Math.sin(p * Math.PI * 3)) * F.h * (1 - p) + 0.1 : 1 + 4 * F.h * p * (1 - p) - p * 0.9;
      const x = ex * p;
      const z = ez * p;
      const q = cpProj(g, x, y, z);
      const s = cpProj(g, x, 0, z);
      ball.style.left = `${q.x}%`;
      ball.style.top = `${q.y}%`;
      ball.style.transform = `translate(-50%, -50%) scale(${clamp(q.s / 30, 0.28, 0.7).toFixed(3)})`;
      shadow.style.left = `${s.x}%`;
      shadow.style.top = `${s.y}%`;
      if (p < 1) return requestAnimationFrame(step);
      if (tag) tag.textContent = F.word;
      field.classList.add(b.hit ? "hit-ok" : "hit-out");
      setTimeout(() => cpGame === g && done(), 650);
    };
    requestAnimationFrame(step);
  }, 260);
}

// 수비수 9명 점 (수비하는 팀 색). 타구 화면에서만
function cpFielders(g, cv) {
  const c = cv.getContext("2d");
  const o = g.choice.opp || {};
  const uni = g.side === "bat" ? avUni(o.team || "상대") : avPlayerUni(g.player);
  const r = Math.max(2, cv.width / 190);
  for (const [x, z] of CP_FIELDERS) {
    const q = cpProj(g, x, 0, z);
    const px = (q.x * cv.width) / 100;
    const py = (q.y * cv.height) / 100;
    // 작은 사람 모양: 바지(흰색) + 상의(팀 색) + 모자
    c.fillStyle = "#e9e9ef";
    c.fillRect(px - r * 0.8, py - r * 1.6, r * 1.6, r * 1.6);
    c.fillStyle = uni.j;
    c.fillRect(px - r, py - r * 3.2, r * 2, r * 1.7);
    c.fillStyle = uni.c;
    c.fillRect(px - r * 0.7, py - r * 4.3, r * 1.4, r * 1.1);
    c.strokeStyle = "rgba(0,0,0,0.6)";
    c.lineWidth = 1;
    c.strokeRect(px - r, py - r * 4.3, r * 2, r * 4.3);
  }
}

function cpEnd(ok, how, guessed) {
  const g = cpGame;
  if (!g || g.done) return;
  g.done = true;
  cpClockStop(g);
  document.removeEventListener("keydown", cpKey);
  const c = g.choice;
  let id;
  if (g.side === "bat") id = ok ? (how === "hr" ? "big" : g.guess === "br" && guessed ? "breakball" : g.n >= 5 ? "wait" : "first") : "wait";
  else id = ok ? (how === "k" ? (cpIsFast(g.pitch) ? "heat" : "break") : "edge") : how === "hr" ? "big" : "edge";
  const option = c.options.find((o) => o.id === id) || c.options[0];
  g.lines.push(ok ? "🏆 승부에서 이겼어요!" : "💥 승부에서 졌어요…");
  c.forced = ok;
  c.playLog = g.lines.slice(0, 16);
  setTimeout(() => {
    if (cpGame !== g) return;
    cpGame = null;
    answerChoice(g.player, c, option); // choice.js
  }, 900);
}
