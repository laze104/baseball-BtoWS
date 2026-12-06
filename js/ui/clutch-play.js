// =============================================
// clutch-play.js : 결정적 순간 직접 승부 (미니게임)
// - 끝내기 찬스·우승 걸린 경기·9회·연장 같은 순간에만 '🎮 직접 승부' 버튼이 붙음 (clutchPlayable)
// - 타자: 노림수(직구/주무기) 고르면 공이 날아옴 → 홈플레이트 도착 순간에 스윙 (버튼, 화면 터치, 스페이스)
//   판정 폭(ms) = 컨택·클러치 능력. 노림수 맞으면 넓어지고, 틀리면 좁아짐. 존 밖 공은 더 좁음. 선구가 좋으면 구종이 일찍 보임
// - 투수: 구종·코스 고르고 → 제구 막대가 왔다 갔다 할 때 멈춤 (제구·멘탈 능력이 클수록 가운데 칸이 넓음)
//   빗나가면 한가운데 실투나 볼. 타자는 성향(전력분석 메모)대로 반응함. 같은 공 연달아 던지면 눈에 익음
// - 끝나면 choice.forced(성공 여부)·choice.playLog(중계 글)을 남기고 answerChoice (choice.js) 로 넘김 → resolveClutch 가 그 결과를 씀
// - 기존 작전 버튼은 그대로 있어서 빠른 진행 땐 그냥 누르면 됨
// =============================================

const CP = { base: 75, perfect: 0.35, late: 230, fb: 520, br: 660, zoneP: 0.56, maxPitch: 10, sweep: 900 };
// base: 기본 판정 폭(ms) / perfect: 폭 중 정타 비율 / late: 도착 뒤 이만큼 지나면 그냥 보낸 걸로 / fb·br: 직구·변화구 날아오는 시간(ms)
// zoneP: 스트라이크존 들어올 확률 / maxPitch: 한 타석 최대 공 수 / sweep: 제구 막대 한 번 가는 시간(ms)

let cpGame = null; // 진행 중인 미니게임 (저장 안 함)

function clutchPlayable(choice) {
  if (!choice || choice.key !== "clutch") return false;
  if (["seriesHero", "game7", "hsFinal"].includes(choice.kind)) return true;
  return /끝내기|9회|연장|노히트노런|사이클링/.test(choice.situation || "");
}

function clutchPlayButtonHtml() {
  return `<div class="cp-entry"><button id="cp-start" class="cp-go">🎮 직접 승부${fastMode ? " <small>(빠른 진행 중엔 아래 작전 버튼으로 결과만 봐도 돼요)</small>" : " <small>타이밍을 직접 맞춰요</small>"}</button><p class="small">또는 아래에서 작전만 고르면 예전처럼 능력치로 결과가 나와요.</p></div>`;
}

const cpIsFast = (name) => /포심|투심|커터|싱커|직구/.test(name);

// ---------------------------------------------
// 1. 시작
// ---------------------------------------------
function clutchPlayStart(player, choice) {
  const s = parseSituation(choice.situation); // broadcast.js
  const [b0, s0] = s.count === "3-2" ? [3, 2] : [1, 1];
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
  };
  if (g.side === "bat") {
    g.guess = "fb";
    g.brk = o.pitch || "슬라이더";
    g.velo = o.velo || 146;
    // 판정 폭: 컨택·클러치. 숙적 궁합이 나쁘면 좁아짐 (nemesis.js aff)
    const nem = o.nemId ? (player.nemeses || []).find((n) => n.id === o.nemId) : null;
    g.win = clamp(CP.base + ((st.contact || 50) - lv) * 1.6 + ((st.clutch || 50) - 50) * 0.6, 32, 130) * (1 - clamp(nem ? nem.aff || 0 : 0, -0.15, 0.25));
    g.reveal = clamp(0.72 - ((st.eye || 50) - 50) / 180, 0.38, 0.78); // 날아오는 길 어디쯤에서 구종이 보이는지
    g.pow = clamp(((st.power || 50) - lv) / 60 + 0.25, 0.08, 0.6);
    g.lines.push(`마운드엔 ${o.team || "상대"} ${o.name || "투수"}. 최고 ${g.velo}km/h, 주무기는 ${g.brk}.`);
  } else {
    initArsenal(player); // broadcast.js
    const list = player.arsenal && player.arsenal.length ? player.arsenal : ["포심", "슬라이더"];
    g.pitches = list.some(cpIsFast) ? list.slice(0, 4) : ["포심", ...list.slice(0, 3)];
    g.pitch = g.pitches[0];
    g.sweet = clamp(16 + ((st.control || 50) - lv) * 0.5 + ((st.mental || 50) - 50) * 0.15, 6, 34); // 제구 막대 가운데 칸 너비 %
    g.prev = null;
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
  return `<div class="cp-count"><span>B ${dots(g.balls, 3, "b")}</span><span>S ${dots(g.strikes, 2, "s")}</span><span class="cp-n">${g.n}구</span></div>`;
}

function cpRender() {
  const g = cpGame;
  if (!g) return;
  const o = g.choice.opp || {};
  let ctrl;
  if (g.side === "bat") {
    const pct = Math.round(g.win);
    ctrl = `<p class="cp-q">어떤 공을 노릴까요? 고르면 바로 공이 날아와요.</p>
      <div class="cp-row"><button class="cp-pick${g.guess === "fb" ? " on" : ""}" data-cp="fb">직구 노림</button><button class="cp-pick${g.guess === "br" ? " on" : ""}" data-cp="br">${g.brk} 노림</button></div>
      <button id="cp-swing" class="cp-act" disabled>스윙!</button>
      <p class="small">공이 홈플레이트(아래 금색 줄)에 닿는 순간 스윙. 초록 칸을 눌러도 되고, PC는 스페이스. 존 밖 공은 참는 게 나아요. 판정 폭 약 ${pct}ms (컨택·클러치) · 노림수가 맞으면 더 넓어요.</p>`;
  } else {
    const spots = [
      ["inH", "몸쪽 높게"],
      ["outH", "바깥 높게"],
      ["mid", "한가운데"],
      ["inL", "몸쪽 낮게"],
      ["outL", "바깥 낮게"],
      ["chase", "유인구 (존 밖)"],
    ];
    ctrl = `<p class="cp-q">구종과 코스를 고르면 제구 막대가 움직여요. 가운데 칸에서 멈추면 원하는 곳으로 들어가요.</p>
      <div class="cp-row">${g.pitches.map((p) => `<button class="cp-pick${g.pitch === p ? " on" : ""}" data-cpp="${p}">${p}</button>`).join("")}</div>
      <div class="cp-grid">${spots.map(([k, t]) => `<button class="cp-spot" data-spot="${k}">${t}</button>`).join("")}</div>
      <div class="cp-meter" id="cp-meter"><div class="cp-sweet" style="width:${g.sweet}%;left:${50 - g.sweet / 2}%"></div><div class="cp-cursor" id="cp-cursor"></div></div>
      <button id="cp-throw" class="cp-act" disabled>던진다!</button>
      <p class="small">가운데 칸 너비 ${Math.round(g.sweet)}% (제구·멘탈). 같은 공을 같은 곳에 연달아 던지면 타자 눈에 익어요.</p>`;
  }
  const html = `<div class="cp-game" id="cp-game">
    <div class="cp-head"><b>🎮 직접 승부 · ${g.side === "bat" ? "타석" : "마운드"}</b> <span>vs ${o.name || "상대"}</span></div>
    ${cpCountHtml(g)}
    <div class="cp-field${g.side === "pit" ? " pit" : ""}" id="cp-field"><div class="cp-zone"></div><div class="cp-plate"></div><div class="cp-ball" id="cp-ball" hidden></div><div class="cp-tag" id="cp-tag"></div></div>
    <ul class="cp-log" id="cp-log">${g.log.map((t) => `<li>${t}</li>`).join("")}</ul>
    ${ctrl}
  </div>`;
  choicePanel.innerHTML = html;
  const box = $("cp-game");
  if (box && box.scrollIntoView) box.scrollIntoView({ block: "start" });
  const field = $("cp-field");
  if (g.side === "bat") {
    for (const b of choicePanel.querySelectorAll("[data-cp]"))
      b.addEventListener("click", () => {
        if (g.busy) return;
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
    for (const b of choicePanel.querySelectorAll("[data-spot]"))
      b.addEventListener("click", () => {
        if (g.busy) return;
        g.spot = b.dataset.spot;
        for (const x of choicePanel.querySelectorAll("[data-spot]")) x.classList.toggle("on", x === b);
        cpMeterGo();
      });
    $("cp-throw").addEventListener("click", cpThrow);
    field.addEventListener("pointerdown", () => {
      const t = $("cp-throw");
      if (t && !t.disabled) cpThrow();
    });
  }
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

// 공을 날림. from·to: 가로 위치 % / ms: 걸리는 시간 / brk: 꺾이는 공이면 뒤에서 꺾임
function cpFly(to, ms, brk, onTag, done) {
  const ball = $("cp-ball");
  if (!ball) return;
  ball.hidden = false;
  ball.className = "cp-ball";
  const t0 = performance.now();
  const g = cpGame;
  let tagged = false;
  const step = (now) => {
    if (cpGame !== g || !$("cp-ball")) return;
    const k = Math.min(1, (now - t0) / ms);
    const fake = 50 + (to - 50) * 0.25;
    const x = brk ? (k < 0.6 ? 50 + (fake - 50) * (k / 0.6) : fake + (to - fake) * Math.pow((k - 0.6) / 0.4, 1.6)) : 50 + (to - 50) * k;
    ball.style.left = `${x}%`;
    ball.style.top = `${4 + k * 82}%`;
    ball.style.transform = `translate(-50%, -50%) scale(${0.45 + k * 0.75})`;
    if (!tagged && onTag && k >= onTag.at) {
      tagged = true;
      ball.classList.add(onTag.cls);
      const tag = $("cp-tag");
      if (tag) tag.textContent = onTag.text;
    }
    if (k < 1) requestAnimationFrame(step);
    else if (done) done();
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------
// 3. 타자
// ---------------------------------------------
function cpPitch() {
  const g = cpGame;
  g.busy = true;
  for (const b of choicePanel.querySelectorAll("[data-cp]")) b.classList.toggle("on", b.dataset.cp === g.guess);
  const tag = $("cp-tag");
  if (tag) tag.textContent = "";
  // 상대 볼 배합: 2스트라이크면 주무기, 아니면 직구 조금 더. 전력분석 메모 성향 따라감 (boxscore.js)
  const tend = g.choice.tend;
  let fbP = g.strikes === 2 ? 0.35 : 0.58;
  if (tend === "fbFirst" && g.n === 0) fbP = 0.75;
  if (tend === "putaway" && g.strikes === 2) fbP = 0.15;
  if (tend === "tired") fbP += 0.1;
  const fb = Math.random() < fbP;
  let zoneP = CP.zoneP + (g.balls === 3 ? 0.2 : 0) - (g.strikes === 2 ? 0.12 : 0) + (tend === "wild" ? -0.12 : 0);
  const inZone = Math.random() < zoneP;
  const to = inZone ? 50 + (Math.random() - 0.5) * 30 : Math.random() < 0.5 ? 20 + Math.random() * 8 : 72 + Math.random() * 8;
  const ms = (fb ? CP.fb : CP.br) * (fb ? clamp(148 / g.velo, 0.9, 1.1) : 1);
  const name = fb ? "직구" : g.brk;
  const v = fb ? g.velo - randomInt(0, 2) : g.velo - randomInt(10, 18);
  const swingBtn = $("cp-swing");
  setTimeout(
    () => {
      if (cpGame !== g) return;
      g.n++;
      const cnt = choicePanel.querySelector(".cp-count");
      if (cnt) cnt.outerHTML = cpCountHtml(g);
      g.fly = { t0: performance.now(), ms, fb, inZone, name, v, swung: false };
      if (swingBtn) swingBtn.disabled = false;
      cpFly(to, ms, !fb, { at: g.reveal, cls: fb ? "fast" : "brk", text: `${name}!` }, null);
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
  const err = performance.now() - (f.t0 + f.ms); // - 이르면 빠름, + 늦음
  const guessOk = (g.guess === "fb") === f.fb;
  let w = g.win * (guessOk ? 1.35 : 0.7) * (f.inZone ? 1 : 0.55);
  const a = Math.abs(err);
  const when = err < 0 ? "빨랐어요" : "늦었어요";
  const head = `${g.n}구 ${f.name} ${f.v}km/h`;
  g.fly = null;
  if (a <= w * CP.perfect) {
    // 정타
    const hr = Math.random() < g.pow * (f.inZone ? 1 : 0.5);
    const two = !hr && Math.random() < 0.35;
    cpSay(`${head}, 정타!! ${hr ? "큽니다! 넘어갑니다!!!" : two ? "외야를 가르는 장타!" : "깨끗한 안타!"} (${Math.round(a)}ms 차이)`);
    return cpEnd(true, hr ? "hr" : two ? "2b" : "1b", guessOk);
  }
  if (a <= w) {
    const r = Math.random();
    if (r < 0.42 + (guessOk ? 0.08 : 0)) {
      cpSay(`${head}, 빗맞았지만 코스가 좋아요! 내야를 빠져나가는 안타! (${when}, ${Math.round(a)}ms)`);
      return cpEnd(true, "1b", guessOk);
    }
    if (r < 0.7) return cpStrike(g, `${head}, 파울 (${when})`, true);
    cpSay(`${head}, ${pick(["유격수 정면 땅볼", "높이 뜬 내야 뜬공", "중견수 정면 뜬공"])}… (${when})`);
    return cpEnd(false, "out", guessOk);
  }
  if (a <= w * 1.7) return cpStrike(g, `${head}, 걷어낸 파울 (${when})`, true);
  cpStrike(g, `${head}, 헛스윙! (${when}, ${Math.round(a)}ms)`, false);
}

// 안 휘두름
function cpTake(g) {
  if (cpGame !== g || !g.fly || g.fly.swung) return;
  const f = g.fly;
  g.fly = null;
  const sb = $("cp-swing");
  if (sb) sb.disabled = true;
  const head = `${g.n}구 ${f.name} ${f.v}km/h`;
  if (f.inZone) return cpStrike(g, `${head}, 지켜봤는데 스트라이크`, false);
  g.balls++;
  cpSay(`${head}, 볼. 잘 참았어요`);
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

// 볼넷: 만루면 밀어내기(타자 성공·투수 실패), 아니면 다음 타자에게 넘어감 (반반보다 조금 불리)
function cpWalk(g) {
  const full = g.bases.every(Boolean);
  if (full) {
    cpSay(g.side === "bat" ? "밀어내기! 3루 주자가 걸어 들어와요" : "밀어내기… 3루 주자가 걸어 들어와요");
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
  }, 500);
}

// ---------------------------------------------
// 4. 투수
// ---------------------------------------------
function cpMeterReset() {
  const t = $("cp-throw");
  if (t) t.disabled = true;
  for (const x of choicePanel.querySelectorAll("[data-spot]")) x.classList.remove("on");
  cpGame.meter = null;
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

const CP_SPOT = { inH: [30, "c"], outH: [70, "c"], inL: [32, "c"], outL: [68, "c"], mid: [50, "m"], chase: [80, "o"] };

function cpThrow() {
  const g = cpGame;
  if (!g || !g.meter || g.busy) return;
  const pos = g.meter.pos;
  g.meter = null;
  g.busy = true;
  const t = $("cp-throw");
  if (t) t.disabled = true;
  const off = Math.abs(pos - 50);
  const half = g.sweet / 2;
  let kind = CP_SPOT[g.spot][1]; // c 구석 / m 가운데 / o 존 밖
  let aim = "원하는 곳으로";
  if (off > half && off <= g.sweet) {
    aim = "살짝 빠졌어요";
    if (kind === "c") kind = Math.random() < 0.5 ? "m" : "o";
    else if (kind === "o") kind = Math.random() < 0.5 ? "c" : "o";
  } else if (off > g.sweet) {
    aim = "실투!";
    kind = Math.random() < 0.6 ? "m" : "o";
  }
  const to = kind === "m" ? 50 + (Math.random() - 0.5) * 10 : kind === "c" ? CP_SPOT[g.spot][0] : Math.random() < 0.5 ? 16 : 84;
  const fb = cpIsFast(g.pitch);
  const st = g.player.stats;
  const lv = g.choice.level || 58;
  let q = (fb ? ((st.velocity || 50) + (st.stuff || 50)) / 2 : st.breaking || 50) - lv;
  const tend = g.choice.tend;
  if (tend === "fbHitter") q += fb ? -8 : 6;
  if (tend === "slowBat" && fb) q += 8;
  const key = `${g.pitch}|${g.spot}`;
  if (g.prev === key) q -= 10;
  else if (g.prev && g.prev.split("|")[0] === g.pitch) q -= 5;
  g.prev = key;
  g.n++;
  const v = fb ? round(avgVelo(g.player, "pen") + 2 + Math.random() * 2, 1) : round(avgVelo(g.player, "pen") - 12 + Math.random() * 3, 1);
  const head = `${g.n}구 ${g.pitch} ${v}km/h (${aim})`;
  cpFly(to, fb ? 420 : 520, !fb, null, () => cpBatterAct(g, kind, q, head));
}

// 타자 반응
function cpBatterAct(g, kind, q, head) {
  if (cpGame !== g) return;
  const tend = g.choice.tend;
  const inZ = kind !== "o";
  let sw = inZ ? (tend === "patient" ? 0.55 : tend === "hacker" ? 0.82 : 0.68) : tend === "hacker" ? 0.5 : tend === "patient" ? 0.12 : 0.28;
  if (g.strikes === 2) sw += inZ ? 0.15 : 0.1;
  if (Math.random() >= sw) {
    if (inZ) return cpStrike(g, `${head}, 루킹 스트라이크`, false);
    g.balls++;
    cpSay(`${head}, 볼`);
    if (g.balls >= 4) {
      cpSay("볼넷…");
      return cpWalk(g);
    }
    return cpNext(g);
  }
  const miss = clamp(0.22 + q / 90 + (kind === "c" ? 0.1 : 0) + (kind === "o" ? 0.3 : 0) - (kind === "m" ? 0.12 : 0), 0.05, 0.78);
  if (Math.random() < miss) return cpStrike(g, `${head}, 헛스윙!`, false);
  if (Math.random() < (kind === "o" ? 0.6 : 0.45)) return cpStrike(g, `${head}, 파울`, true);
  const hit = clamp(0.3 - q / 120 + (kind === "m" ? 0.18 : 0) - (kind === "c" ? 0.08 : 0) - (kind === "o" ? 0.18 : 0), 0.05, 0.72);
  if (Math.random() < hit) {
    const hr = kind === "m" && Math.random() < 0.38;
    cpSay(`${head}, 맞았어요… ${hr ? "큽니다, 넘어갑니다. 통한의 피홈런" : "외야로 빠지는 적시타"}`);
    return cpEnd(false, hr ? "hr" : "1b");
  }
  cpSay(`${head}, ${pick(["힘없는 내야 땅볼, 아웃!", "높이 뜬 공, 잡았습니다!", "빗맞은 뜬공, 아웃!"])}`);
  cpEnd(true, "out");
}

// ---------------------------------------------
// 5. 끝: 결과를 원래 선택지 하나로 바꿔서 answerChoice 로
// ---------------------------------------------
function cpEnd(ok, how, guessed) {
  const g = cpGame;
  if (!g || g.done) return;
  g.done = true;
  document.removeEventListener("keydown", cpKey);
  const c = g.choice;
  let id;
  if (g.side === "bat") id = ok ? (how === "hr" ? "big" : g.guess === "br" && guessed ? "breakball" : g.n >= 5 ? "wait" : "first") : "wait";
  else id = ok ? (how === "k" ? (cpIsFast(g.pitch) ? "heat" : "break") : "edge") : how === "hr" ? "big" : "edge";
  const option = c.options.find((o) => o.id === id) || c.options[0];
  g.lines.push(ok ? "🏆 승부에서 이겼어요!" : "💥 승부에서 졌어요…");
  c.forced = ok;
  c.playLog = g.lines.slice(0, 14);
  setTimeout(() => {
    if (cpGame !== g) return;
    cpGame = null;
    answerChoice(g.player, c, option); // choice.js
  }, 900);
}
