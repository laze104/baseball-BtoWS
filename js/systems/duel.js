// =============================================
// duel.js : 라이벌 맞대결 서사 (숙적 nemesis.js 위에 얹음)
// - 숙적 중 제일 깊은 상대 한 명이 '라이벌' (player.duelId). 나는 타자면 라이벌은 투수, 투수면 타자
// - 라이벌은 해마다 꼭 만남 (nemesisSeason 에서 먼저 뽑힘). 시즌별 맞대결 기록은 n.log 에 쌓임
// - 순위 싸움 막판(후반기 끝)에 '결전' 메일 → 직접 준비 방법을 고르고 결과가 기록·서사(n.big)에 남음
// - 가을야구 결정적 순간 상대도 라이벌이 잘 걸림 (nemesis.js clutchNemesis)
// - 통산 100타석, 라이벌 상대 첫 홈런 같은 이정표는 큰 화면
// =============================================

const DUEL = { pick: 15, event: 0.55, keepBig: 12 };
// pick: 맞대결 몇 타석부터 라이벌로 지정 / event: 후반기 끝 결전 메일 확률 / keepBig: 서사 몇 개까지

const DUEL_OPTS = {
  bat: [
    { id: "study", label: "전력분석실에서 밤샘", detail: "라이벌 투구 버릇을 파고들어요. 맞대결이 조금 유리해져요", add: 0.06, fame: [3, -2] },
    { id: "routine", label: "평소 루틴 그대로", detail: "멘탈이 강하면 이게 제일 나아요", add: 0, mental: true, fame: [3, -2] },
    { id: "talk", label: '"내일 홈런 칩니다" 공개 도발', detail: "이기면 영웅, 지면 조롱거리예요", add: -0.03, fame: [8, -6] },
  ],
  pit: [
    { id: "study", label: "전력분석실에서 밤샘", detail: "라이벌 약점 코스를 파고들어요. 맞대결이 조금 유리해져요", add: 0.06, fame: [3, -2] },
    { id: "routine", label: "평소 루틴 그대로", detail: "멘탈이 강하면 이게 제일 나아요", add: 0, mental: true, fame: [3, -2] },
    { id: "talk", label: '"삼진 세 개 잡겠습니다" 공개 도발', detail: "이기면 영웅, 지면 조롱거리예요", add: -0.03, fame: [8, -6] },
  ],
};

function duelOf(player) {
  if (!player.duelId || !player.nemeses) return null;
  return player.nemeses.find((n) => n.id === player.duelId) || null;
}

// 라이벌 정하기 (nemesisSeason 앞). 은퇴·다른 리그로 가면 새로 뽑음
function duelPick(player, league) {
  const cur = duelOf(player);
  if (cur && cur.status === "active" && cur.league === league) return cur;
  const list = (player.nemeses || []).filter((n) => n.league === league && n.status === "active" && n.tot.PA >= DUEL.pick);
  if (!list.length) return null;
  const n = list.reduce((a, b) => (b.stage * 100 + b.tot.PA > a.stage * 100 + a.tot.PA ? b : a));
  player.duelId = n.id;
  n.big = n.big || [];
  return n;
}

// 이번 시즌 맞대결 상대 목록에 라이벌을 꼭 넣음 (nemesis.js)
function duelFirst(player, list) {
  const d = duelOf(player);
  if (!d || !list.includes(d)) return list;
  return [d, ...list.filter((n) => n !== d)];
}

// 시즌 끝: 라이벌 새로 지정됐으면 기사, 이정표 (nemesis.js nemesisSeason 끝)
function duelSeason(player, report) {
  const before = player.duelId;
  const d = duelPick(player, report.league);
  if (!d) return;
  report.bigMoments = report.bigMoments || [];
  const vsBat = d.type === "pitcher";
  if (d.id !== before) {
    report.news.push(`${player.name} vs ${d.name}, 리그가 주목하는 라이벌 구도`);
    report.bigMoments.push({
      tone: "gold",
      kicker: "라이벌 탄생",
      title: `🔥 ${d.name}`,
      lines: [`${d.team} ${d.pos}`, `통산 맞대결 ${d.tot.PA}타석 ${d.tot.H}안타 ${d.tot.HR}홈런 ${d.tot.K}삼진`, "이제 해마다, 큰 경기마다 만나요"],
    });
    duelNote(d, report.year, "라이벌 구도 시작");
  }
  // 이정표
  const marks = d.marks || (d.marks = {});
  if (!marks.pa100 && d.tot.PA >= 100) {
    marks.pa100 = report.year;
    report.news.push(`${player.name}·${d.name}, 맞대결 100타석 돌파`);
    duelNote(d, report.year, "맞대결 100타석");
  }
  if (!marks.hr1 && d.tot.HR >= 1) {
    marks.hr1 = report.year;
    duelNote(d, report.year, vsBat ? `${d.name} 상대 첫 홈런` : `${d.name}에게 첫 피홈런`);
  }
}

// 서사 한 줄 남기기
function duelNote(d, year, t, ok) {
  d.big = d.big || [];
  d.big.push({ y: year, t, ok: ok === undefined ? null : ok });
  if (d.big.length > DUEL.keepBig) d.big.shift();
}

// ---------------------------------------------
// 1. 순위 싸움 결전 (flow.js halfBreak 후반기 끝)
// ---------------------------------------------
function duelBreak(player, ctx) {
  const r = ctx.report;
  const d = duelOf(player);
  if (!d || d.status !== "active" || d.league !== r.league || d.team === player.team) return;
  if (!r.bat && !r.pit) return;
  if (Math.random() >= DUEL.event + (d.stage >= 2 ? 0.15 : 0)) return;
  const side = d.type === "pitcher" ? "bat" : "pit";
  const s = r.standing;
  const race = s && s.seed ? "가을야구 순번이 걸린" : "순위 싸움 마지막";
  const ab = Math.max(1, d.tot.PA - d.tot.BB);
  const text =
    side === "bat"
      ? `🔥 [라이벌 결전] ${race} 3연전 마지막 날, ${d.team} 선발 예고는 ${d.name}! 통산 ${d.tot.PA}타석 ${d.tot.H}안타 ${d.tot.HR}홈런 (타율 ${fmtRate(d.tot.H / ab)}). 기자들이 벌써 '${player.name} vs ${d.name}'를 1면에 걸었어요. 어떻게 준비할까요?`
      : `🔥 [라이벌 결전] ${race} 3연전 마지막 날, 선발 등판하는데 ${d.team} 중심 타선에 ${d.name}! 통산 ${d.tot.PA}타석 피안타율 ${fmtRate(d.tot.H / ab)} ${d.tot.HR}피홈런. 기자들이 벌써 1면에 걸었어요. 어떻게 준비할까요?`;
  pushChoice(player, {
    key: "duel",
    nemId: d.id,
    side,
    year: r.year,
    text,
    options: DUEL_OPTS[side].map((o) => ({ id: o.id, label: o.label, detail: o.detail })),
  });
}

// 맞대결 한 경기 확률
function duelChance(player, d, side, opt) {
  const lg = LEAGUES[d.league];
  const mine = getOvrs(player)[side === "bat" ? "bat" : "pit"] || 50;
  const nerve = side === "bat" ? player.stats.clutch : player.stats.mental;
  let p = 0.46 + (mine - d.ovr) * 0.018 - (d.aff || 0) - (d.revenge ? 0.06 : 0) + opt.add;
  if (opt.mental) p += ((nerve || 50) - 55) / 150;
  if (hasItem(player, "analyst") && opt.id === "study") p += 0.03;
  if (lg && mine < lg.level - 6) p -= 0.05;
  return clamp(p, 0.12, 0.82);
}

function resolveDuel(player, choice, option) {
  const d = (player.nemeses || []).find((n) => n.id === choice.nemId);
  if (!d) return [];
  const side = choice.side;
  const opt = DUEL_OPTS[side].find((o) => o.id === option.id) || DUEL_OPTS[side][1];
  const ok = Math.random() < duelChance(player, d, side, opt);
  // 그날 맞대결 기록 (시즌 끝 nemesisSeason 에서 그해 기록에 합침)
  const PA = side === "bat" ? 4 : randomInt(3, 4);
  let g;
  if (side === "bat")
    g = ok
      ? { PA, H: randomInt(2, 3), HR: Math.random() < 0.55 ? 1 : 0, K: 0, BB: Math.random() < 0.3 ? 1 : 0 }
      : { PA, H: 0, HR: 0, K: randomInt(2, 3), BB: 0 };
  else g = ok ? { PA, H: 0, HR: 0, K: randomInt(2, 3), BB: 0 } : { PA, H: randomInt(2, 3), HR: Math.random() < 0.6 ? 1 : 0, K: 0, BB: 0 };
  g.H = Math.min(g.H, PA - g.BB);
  if (g.HR > g.H) g.HR = g.H;
  const pend = d.pend || (d.pend = { PA: 0, H: 0, HR: 0, K: 0, BB: 0 });
  for (const k of Object.keys(pend)) pend[k] += g[k] || 0;
  changeFame(player, ok ? opt.fame[0] : opt.fame[1]);
  d.stage = Math.max(d.stage, 2);
  if (!d.meme) d.meme = pick(NEMESIS_MEMES);
  const line =
    side === "bat"
      ? `${PA}타석 ${g.H}안타${g.HR ? ` ${g.HR}홈런` : ""}${g.K ? ` ${g.K}삼진` : ""}`
      : `${PA}타석 ${g.H}피안타${g.HR ? ` ${g.HR}피홈런` : ""} ${g.K}삼진`;
  duelNote(d, choice.year, `순위 싸움 결전: ${line}`, ok);
  d.revenge = ok; // 진 쪽이 다음 시즌에 이를 갊
  const ctx = player.cur;
  if (ctx) ctx.partMod = (ctx.partMod || 0) + (ok ? 1 : 0); // 이긴 기세로 가을야구
  const news = [];
  if (ok) {
    news.push(side === "bat" ? `${player.name}, 라이벌 ${d.name} 무너뜨렸다… ${line}` : `${player.name}, 라이벌 ${d.name} 꽁꽁… ${line}`);
    if (option.id === "talk") news.push(`'예고 ${side === "bat" ? "홈런" : "삼진"}' ${player.name}, 말한 대로 해냈다`);
    d.memory = `${choice.year}년 순위 싸움 결전, ${player.name} 완승`;
  } else {
    news.push(side === "bat" ? `${d.name}, 라이벌 ${player.name} 봉쇄… ${line}` : `${d.name}, 라이벌 ${player.name} 공략… ${line}`);
    if (option.id === "talk") news.push(`큰소리친 ${player.name}, 라이벌 앞에서 체면 구겼다`);
    d.memory = `${choice.year}년 순위 싸움 결전, ${d.name}에게 당함`;
  }
  player.lastDuel = ok ? (option.id === "talk" ? "boast" : "win") : option.id === "talk" ? "shame" : "lose";
  return news;
}

// 결정적 순간 결과도 라이벌 서사에 남김 (ui/moments.js → nemesis.js clutchNemesisResult 에서 부름)
function duelClutchNote(player, n, ok, choice) {
  if (!n || n.id !== player.duelId) return;
  const year = player.lastReport ? player.lastReport.year : gameYear(player);
  duelNote(n, year, `${choice.stage}: ${ok ? "내가 이김" : "라이벌이 이김"}`, ok);
}

// ---------------------------------------------
// 2. 숙적 탭 맨 위 라이벌 상자 (nemesis.js showNemesis)
// ---------------------------------------------
function duelHtml(player) {
  const d = duelOf(player);
  if (!d) return "";
  const vsBat = d.type === "pitcher";
  const rate = (t) => fmtRate(t.H / Math.max(1, t.PA - t.BB));
  const by = {};
  for (const l of d.log) {
    const y = by[l.year] || (by[l.year] = { PA: 0, H: 0, HR: 0, K: 0, BB: 0 });
    for (const k of Object.keys(y)) y[k] += l[k] || 0;
  }
  const rows = Object.keys(by)
    .sort()
    .map(
      (y) => `<tr><td>${y}</td><td>${by[y].PA}</td><td>${by[y].H}</td><td>${by[y].HR}</td><td>${by[y].K}</td><td>${by[y].BB}</td><td>${rate(by[y])}</td></tr>`,
    )
    .join("");
  const big = (d.big || [])
    .slice()
    .reverse()
    .map((b) => `<li>${b.ok === true ? "🏆" : b.ok === false ? "💢" : "📌"} ${b.y} · ${b.t}</li>`)
    .join("");
  return `<div class="duel-box">
    <h4>🔥 라이벌 ${vsBat ? "투수" : "타자"} <b>${d.name}</b> <small>${d.team} · ${d.pos}${d.status !== "active" ? ` · ${d.status === "retired" ? "은퇴" : d.status === "teammate" ? "지금 동료" : "감독"}` : ""}</small></h4>
    <p class="small">통산 ${d.tot.PA}타석 ${d.tot.H}안타 ${d.tot.HR}홈런 ${d.tot.K}삼진 ${d.tot.BB}볼넷 · ${vsBat ? "타율" : "피안타율"} <b>${rate(d.tot)}</b>${d.revenge ? " · 🔥 이번 시즌 복수 다짐" : ""}</p>
    <div class="table-wrap"><table class="duel-table"><tr><th>해</th><th>타석</th><th>안타</th><th>홈런</th><th>삼진</th><th>볼넷</th><th>${vsBat ? "타율" : "피안타율"}</th></tr>${rows}</table></div>
    ${big ? `<ul class="duel-big">${big}</ul>` : ""}
  </div>`;
}

Object.assign(FAN, {
  duelWin: ["라이벌전은 역시 {name}", "상대 오늘 잠 못 잔다 ㅋㅋ", "이 맛에 라이벌전 본다", "1면 각이다 진짜"],
  duelBoast: ["말한 대로 해버리네 ㄷㄷ", "예고 홈런 낭만 미쳤다", "이게 스타지 ㅋㅋ", "도발하고 이기면 그냥 영웅이지"],
  duelLose: ["걔한테는 왜 안 되냐", "라이벌한테 또 졌네", "다음엔 꼭 이겨라", "아 오늘 상대가 미쳤던데"],
  duelShame: ["입은 왜 털었냐 ㅋㅋㅋ", "도발 박제 완료", "상대 표정 봤냐 ㅋㅋ", "큰소리 치더니 꼴좋다"],
});
