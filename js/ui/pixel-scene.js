// =============================================
// pixel-scene.js : 이벤트 컷신 한 장 (데뷔 · 끝내기 · 우승 헹가래 · 은퇴식)
// - 큰 화면 알림(moments.js)에 m.scene = { kind } 를 붙이면 맨 위에 그림이 나옴
// - 배경은 그 팀 홈구장 (pixel-park.js), 사람은 avatar.js 전신 도트
// - 동료 얼굴은 이름 대신 번호로 정함 (매번 같은 얼굴)
// =============================================

const SCENE_W = 320;
const SCENE_H = 168;

// who: { look, age, uni, team, league, bat } (선수 모드는 sceneWho(player))
function sceneWho(player) {
  return {
    look: avLook(player),
    age: player.age,
    uni: avPlayerUni(player),
    team: player.team || player.school,
    league: player.league,
    bat: player.type !== "pitcher",
  };
}

function pxScene(canvas, kind, who) {
  const park = pxParkCanvas(canvas, who.team, who.league, 3);
  if (!park) return;
  const { g } = park;
  const { W, H } = g;
  const rnd = pxRng(avHash(kind + who.team));
  const usa = ["MLB", "MILB"].includes(who.league); // 미국 무대 동료만 수염
  const npb = who.league === "NPB";
  const mate = (i) => ({
    skin: [0, 1, 1, 2, 3][i % 5],
    hair: (i * 3) % 5,
    hc: i % 3,
    eye: (i * 7) % 5,
    mouth: 2,
    beard: usa ? (i * 2) % 5 : 0,
    fb: usa || npb ? 1 : 0,
    eth: usa ? ["w", "l", "b", "w", "l"][i % 5] : npb ? "jp" : "kr", // 동료 출신 (avatar.js avEth)
    ic: usa && i % 5 === 0 ? 2 : 0,
  });
  const draw = (x, y, look, pose, flip, rot) => avSpriteDraw(g.px, Math.round(x), Math.round(y), look, who.age, who.uni, pose, flip, rot);
  const confetti = (n, cols) => {
    for (let i = 0; i < n; i++) {
      const x = Math.floor(rnd() * W);
      const y = Math.floor(rnd() * (H - 30));
      const c = cols[i % cols.length];
      g.px(x, y, c);
      if (rnd() < 0.5) g.px(x + 1, y, c);
    }
  };
  const ground = H - 27; // 사람 발이 닿는 높이
  const sp = W / 160; // 옆 사람 간격 (칸이 커서 좁힘)

  if (kind === "debut") {
    // 조명 한 줄기 아래 혼자
    for (let y = 0; y < ground + 26; y++) {
      const half = 4 + y * 0.28;
      for (let x = Math.round(W / 2 - half); x <= W / 2 + half; x++) if ((x + y) % 3 === 0) g.px(x, y, "rgba(255,233,168,0.35)");
    }
    draw(W / 2 - 8, ground, who.look, who.bat ? "bat" : "set", false);
  } else if (kind === "walkoff") {
    confetti(40, ["#ffffff", "#9fd3ff"]); // 물세례
    draw(W / 2 - 8, ground - 8, who.look, "cheer", false);
    [-46, -28, 26, 44].forEach((dx, i) => draw(W / 2 + dx * sp * 1.2 - 8, ground, mate(i + 1), "cheer", dx > 0));
    // 물통 물줄기
    for (let i = 0; i < 14; i++) g.px(Math.round(W / 2 - 22 + i * 1.5), ground - 14 - Math.round(Math.sin(i / 4) * 8), "#9fd3ff");
  } else if (kind === "champ") {
    confetti(80, ["#ffd978", "#f0b83c", who.uni.t, "#ffffff"]);
    [-44, -24, -4, 16, 36].forEach((dx, i) => draw(W / 2 + dx * sp * 1.3 - 6, ground, mate(i + 3), "cheer", i % 2 === 1));
    draw(W / 2 - 13, ground - 22, who.look, "set", false, true); // 하늘로 던져진 주인공
  } else if (kind === "retire") {
    // 불꽃놀이
    for (const [cx, cy, c] of [
      [W * 0.25, 12, "#ffd978"],
      [W * 0.72, 9, "#ff7b72"],
      [W * 0.5, 18, "#9fd3ff"],
    ])
      for (let a = 0; a < 12; a++) for (const r of [3, 5]) g.px(Math.round(cx + Math.cos(a / 1.9) * r), Math.round(cy + Math.sin(a / 1.9) * r), c);
    [-54, -38, 38, 54].forEach((dx, i) => draw(W / 2 + dx * sp * 1.1 - 8, ground, mate(i + 7), "set", dx > 0));
    draw(W / 2 - 8, ground, who.look, "cheer", false);
    // 꽃다발
    for (const [dx, dy, c] of [
      [0, 0, "#ff7bac"],
      [1, 0, "#ffd978"],
      [2, 0, "#ff7bac"],
      [0, 1, "#ffd978"],
      [1, 1, "#ff5d5d"],
      [2, 1, "#ffd978"],
      [1, 2, "#3f8a46"],
      [1, 3, "#3f8a46"],
    ])
      g.px(W / 2 + 2 + dx, ground + 9 + dy, c);
  }
}

// 큰 화면 알림 안에 넣을 캔버스
const sceneHtml = () => `<canvas class="px-scene" width="${SCENE_W}" height="${SCENE_H}" aria-hidden="true"></canvas>`;

// 캔버스 찾아서 그리기 (실패해도 알림은 뜨게)
function paintScene(root, kind, who) {
  const c = root && root.querySelector("canvas.px-scene");
  if (!c || !who) return;
  try {
    pxScene(c, kind, who);
  } catch (e) {
    console.error("컷신 그리기 실패 (pixel-scene.js)", e);
  }
}
