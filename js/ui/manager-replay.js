// =============================================
// manager-replay.js : 비디오 판독 리플레이 (도트 움짤)
// - 판독 묻는 화면(pre): 보통 속도 → 느린 화면 → 멈춤 화면을 계속 돌림. 결과는 안 보여 줌
// - 판독 결과 화면(res keep/flip): 끝에 세이프·아웃 도장 + 원심 유지·판정 번복 띠
// - 실제로 누가 먼저였는지(safe)는 live.js 판정 그대로 (c.wrong 이면 원심이 틀린 것)
// - 난수 안 씀: 발·공 도착 차이는 이름 씨앗으로 → 같은 장면이면 매번 같음
// - 그림판: 160x90 칸에 그리고 화면 캔버스로 키움 (느린 화면은 2배 확대)
// =============================================

const MGR_RP = { W: 160, H: 90, ground: 80, play: 1.6, slow: 4.2, hold: 2.6, stamp: 2.8 };

// live.js 가 부름: 판독 장면 정보 (저장되는 결정 글에 들어감)
function mgrReplayData(L, c) {
  const off = mgrLiveOff(L);
  const def = mgrLiveDef(L);
  const safe = c.kind === "safe1" ? !c.wrong : !!c.wrong; // 원심: out1·steal 은 아웃, safe1 은 세이프
  return {
    k: c.kind,
    safe: safe ? 1 : 0,
    rid: c.id || (c.r && c.r.id) || 0,
    rn: c.n,
    off: off.k,
    def: def.k,
    park: L.g.home,
    s: avHash(`${c.n}|${L.inn}|${L.outs}`) % 1000,
  };
}

function mgrReplayHtml(rp) {
  const cap = rp.res ? (rp.res === "flip" ? "판정 번복" : "원심 유지") : "느린 화면";
  return `<div class="mgr-replay"><canvas width="480" height="270" data-rp="${encodeURIComponent(JSON.stringify(rp))}" aria-label="비디오 판독 리플레이"></canvas><small>📺 ${rp.k === "steal" ? "2루 도루" : "1루 접전"} · ${cap}</small></div>`;
}

// 사람 얼굴: 감독 모드 선수 (manager-view.js mgrPlayerLook)
function mgrReplayWho(teamKey, id, pos) {
  const mgr = mgrCur;
  const team = mgr && mgr.league && mgr.league.teams[teamKey];
  const uni = avUni(teamKey);
  let p = team && id ? mgrFind(team, id) : null;
  if (!p && team && pos) {
    const slot = (team.lineup || []).find((s) => s.pos === pos);
    p = slot && mgrFind(team, slot.id);
  }
  return { look: p ? mgrPlayerLook(p) : avLook({ name: `${teamKey}${pos || ""}` }), age: p ? p.age : 28, uni };
}

// 배경: 구장 + 내야 흙 + 베이스. 한 번만 그려 둠
// 도트 구장으로 먼저 그리고, 3D 중계 카메라 그림(park3d.js)이 오면 바꿔 그림. 돌던 화면은 다음 칸부터 새 배경
function mgrReplayBg(rp) {
  const c = document.createElement("canvas");
  c.width = MGR_RP.W;
  c.height = MGR_RP.H;
  const park = pxParkCanvas(c, rp.park, "KBO", 1);
  if (!park) return c;
  mgrReplayGround(park.g, rp);
  if (typeof p3dShot === "function")
    p3dShot(rp.park, rp.k === "steal" ? "r2" : "r1", MGR_RP.W, MGR_RP.H).then((img) => {
      if (!img) return;
      c.getContext("2d").drawImage(img, 0, 0);
      mgrReplayGround(park.g, rp, true);
    });
  return c;
}

// 내야 흙 띠 + 베이스 (soft: 3D 위라 흙 띠 위쪽을 투명하게 섞음)
function mgrReplayGround(g, rp, soft) {
  const G = MGR_RP.ground;
  if (soft) for (let x = 0; x < g.W; x++) for (let y = G - 10; y < G - 6; y++) g.px(x, y, `rgba(194,148,102,${(0.2 + (y - G + 10) * 0.18).toFixed(2)})`);
  for (let y = G - 6; y < g.H; y++) for (let x = 0; x < g.W; x++) g.px(x, y, (x * 7 + y * 13) % 11 === 0 ? "#a37548" : y < G - 4 ? "#c29466" : "#b98a5c");
  if (!soft) for (let x = 0; x < g.W; x++) g.px(x, G - 7, "#2f7d3c"); // 잔디 경계
  // 베이스 (오른쪽)
  const bx = rp.k === "steal" ? 104 : 112;
  for (let x = bx - 4; x <= bx + 4; x++) {
    g.px(x, G - 1, "#ffffff");
    g.px(x, G, "#d9d9d9");
  }
  if (rp.k !== "steal") for (let x = 0; x < bx; x++) if (x % 2 === 0) g.px(x, G + 2, "rgba(255,255,255,0.7)"); // 1루 파울 라인
}

// 시점 t(0~1) 장면. 발이 tf, 공이 tb 에 베이스 도착
function mgrReplayScene(w, rp, P, t) {
  const g = w.getContext("2d");
  g.drawImage(P.bg, 0, 0);
  const px = (x, y, col) => {
    if (!col) return;
    g.fillStyle = col;
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const G = MGR_RP.ground;
  const steal = rp.k === "steal";
  const bx = steal ? 104 : 112;
  // 수비수: 베이스 위 (왼쪽 보고)
  const fp = steal ? "tag" : "reach";
  avSpriteDraw(px, bx - 6, G - 26, P.fi.look, P.fi.age, P.fi.uni, fp, true);
  // 주자
  const x0 = 10;
  const xe = bx - 18; // 앞발(스프라이트 오른쪽 끝)이 베이스 왼쪽 끝에 닿는 x
  const ft = Math.min(1, t / P.tf);
  const rx = x0 + (xe - x0) * ft + (t > P.tf ? (t - P.tf) * 20 : 0);
  const slideNow = steal && ft > 0.78;
  const pose = slideNow ? "slide" : Math.floor(t * 26) % 2 ? "run1" : "run2";
  avSpriteDraw(px, rx, G - 26 + (slideNow ? 2 : 0), P.ru.look, P.ru.age, P.ru.uni, pose, false);
  if (slideNow) for (let i = 0; i < 10; i++) px(rx - 2 - i * 1.5, G - 3 - ((i * 7 + P.s) % 4), "rgba(205,170,120,0.8)"); // 흙먼지
  // 공: 왼쪽 위에서 글러브로 (도루면 포수 송구라 낮게)
  const glove = steal ? { x: bx - 5, y: G - 9 } : { x: bx - 5, y: G - 14 };
  const b0 = steal ? { x: -4, y: G - 20 } : { x: 20, y: -4 };
  const bt = Math.min(1, t / P.tb);
  if (bt < 1) {
    const bxp = b0.x + (glove.x - b0.x) * bt;
    const byp = b0.y + (glove.y - b0.y) * bt - Math.sin(bt * Math.PI) * (steal ? 4 : 8);
    for (let i = 1; i <= 3; i++) px(bxp - (glove.x - b0.x) * 0.02 * i, byp - (glove.y - b0.y) * 0.02 * i, `rgba(255,255,255,${0.5 - i * 0.12})`);
    px(bxp, byp, "#ffffff");
    px(bxp + 1, byp, "#e8e8e8");
  } else {
    px(glove.x, glove.y, "#ffffff");
    px(glove.x + 1, glove.y, "#e8e8e8");
  }
  return { foot: { x: rx + 14, y: G - 3 }, glove };
}

// 캔버스 하나 돌리기
function mgrReplayRun(cv) {
  let rp;
  try {
    rp = JSON.parse(decodeURIComponent(cv.dataset.rp));
  } catch {
    return;
  }
  const gap = 0.012 + (rp.s % 5) * 0.006; // 발·공 차이 (아주 근소)
  const base = 0.8;
  const P = {
    bg: mgrReplayBg(rp),
    ru: mgrReplayWho(rp.off, rp.rid),
    fi: mgrReplayWho(rp.def, 0, rp.k === "steal" ? "유격수" : "1루수"),
    tf: rp.safe ? base - gap : base + gap,
    tb: rp.safe ? base + gap : base - gap,
    s: rp.s,
  };
  const world = document.createElement("canvas");
  world.width = MGR_RP.W;
  world.height = MGR_RP.H;
  const ctx = cv.getContext("2d");
  const W = cv.width;
  const H = cv.height;
  const R = MGR_RP;
  const loop = R.play + R.slow + R.hold + (rp.res ? R.stamp : 0);
  const start = performance.now();
  const meet = Math.max(P.tf, P.tb);
  const frame = (now) => {
    if (!cv.isConnected) return; // 화면 바뀌면 멈춤
    const sec = ((now - start) / 1000) % loop;
    let t;
    let zoom = 1;
    let label = "▶ REPLAY";
    let phase = "play";
    let fr = 0;
    if (sec < R.play) t = (sec / R.play) * 1.1;
    else if (sec < R.play + R.slow) {
      phase = "slow";
      const k = (sec - R.play) / R.slow;
      t = 0.55 + (meet + 0.03 - 0.55) * k;
      zoom = 1 + Math.min(1, k * 3);
      label = "◀◀ x0.1 느린 화면";
    } else {
      phase = "hold";
      // 멈춤: 발 닿는 칸 ↔ 공 들어오는 칸을 번갈아 (프레임 넘기기)
      fr = Math.floor((sec - R.play - R.slow) * 2.5) % 2;
      t = fr ? P.tf : P.tb;
      zoom = 2;
      label = fr ? "❚❚ 발이 닿는 순간" : "❚❚ 공이 들어오는 순간";
    }
    const hit = mgrReplayScene(world, rp, P, t);
    // 확대: 베이스 쪽 가운데로
    const cx = rp.k === "steal" ? 96 : 104;
    const cy = MGR_RP.ground - 16;
    const sw = R.W / zoom;
    const sh = R.H / zoom;
    const sx = Math.max(0, Math.min(R.W - sw, cx - sw / 2));
    const sy = Math.max(0, Math.min(R.H - sh, cy - sh / 2));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(world, sx, sy, sw, sh, 0, 0, W, H);
    const map = (p) => ({ x: ((p.x - sx) / sw) * W, y: ((p.y - sy) / sh) * H });
    if (phase === "hold") {
      const p = map(fr ? hit.foot : hit.glove);
      ctx.strokeStyle = "#ffe066";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 중계 화면 느낌: 주사선, 테두리 글자
    ctx.fillStyle = "rgba(0,0,0,0.13)";
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    ctx.font = "bold 15px monospace";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(8, 8, ctx.measureText(label).width + 30, 22);
    ctx.fillStyle = Math.floor(sec * 2) % 2 ? "#ff4d4d" : "#7a1f1f";
    ctx.beginPath();
    ctx.arc(19, 19, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, 28, 24);
    const tc = `00:0${Math.floor(t * 4)}:${String(Math.floor((t * 4 * 30) % 30)).padStart(2, "0")}`;
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillText(tc, W - 100, H - 12);
    if (!rp.res && phase === "hold") {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(W / 2 - 92, H - 40, 184, 26);
      ctx.fillStyle = "#ffe066";
      ctx.fillText("판독 신청할까요?", W / 2 - 66, H - 22);
    }
    // 결과 도장
    if (rp.res && sec >= R.play + R.slow + R.hold) {
      const word = rp.safe ? "SAFE" : "OUT";
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(0, H / 2 - 44, W, 88);
      ctx.font = "bold 54px monospace";
      ctx.fillStyle = rp.safe ? "#4ade80" : "#ff5d5d";
      ctx.fillText(word, W / 2 - ctx.measureText(word).width / 2, H / 2 + 12);
      ctx.font = "bold 18px monospace";
      const band = rp.res === "flip" ? "판정 번복!" : "원심 유지";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(band, W / 2 - ctx.measureText(band).width / 2, H / 2 + 36);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// 화면 그린 뒤 (manager-view.js renderManager)
function mgrPaintReplays(root) {
  for (const cv of root.querySelectorAll(".mgr-replay canvas")) {
    if (cv.dataset.on) continue;
    cv.dataset.on = "1";
    try {
      mgrReplayRun(cv);
    } catch (e) {
      console.error("리플레이 그리기 실패 (manager-replay.js)", e);
    }
  }
}
