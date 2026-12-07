// =============================================
// season.js : 감독의 한 시즌 진행
// 리그 만들기 → 캠프 → 4~6월 → 올스타 휴식기 → 7~9월 → 가을야구 → 결산
// 진행 버튼 한 번 = mgrAdvance 한 번
// =============================================

const MGR_ROUNDS = ["와일드카드 결정전", "준플레이오프", "플레이오프", "한국시리즈"];
const MGR_POST_NEED = [
  [1, 2], // 와일드카드: 4위는 1승, 5위는 2승이 필요
  [3, 3],
  [3, 3],
  [4, 4],
];

// ---------------------------------------------
// 1. 리그와 시즌 준비
// ---------------------------------------------

// 10개 구단 선수단 새로 만들기
function mgrNewLeague(mgr) {
  const tiers = shuffle([3, 2, 1.5, 1, 0, 0, -1, -1.5, -2, -3]);
  mgr.season = { mi: 0, camp: null };
  MGR_KBO.forEach((name, i) => (mgr.league.teams[name] = mgrMakeTeam(mgr, name, tiers[i])));
  mgrFutInit(mgr); // futures.js: 퓨처스리그 12팀
  mgrSetOutlook(mgr);
}

// 예상 전력과 단장 성향 (시즌 준비 때마다)
function mgrSetOutlook(mgr) {
  const S = mgr.season;
  S.proj = mgrProject(mgr);
  const order = Object.keys(S.proj).sort((a, b) => S.proj[b] - S.proj[a]);
  S.projRank = {};
  order.forEach((name, i) => {
    const rank = i + 1;
    S.projRank[name] = rank;
    const team = mgrTeamOf(mgr, name);
    const base = rank <= 3 ? "win" : rank <= 7 ? "contend" : "rebuild";
    // 단장 성향은 잘 안 바뀜. 전력이 달라지면 가끔 바뀜
    if (!team.gmSet || Math.random() < 0.35) team.gm = Math.random() < 0.75 ? base : pick(["win", "contend", "rebuild"]);
    team.gmSet = true;
  });
}

// 올해 구단 목표: 예상 순위 + 단장 성향
function mgrGoalFor(mgr, name) {
  const rank = mgr.season.projRank[name];
  const gm = mgrTeamOf(mgr, name).gm;
  let lv = rank <= 2 ? 3 : rank <= 5 ? 2 : rank <= 7 ? 1 : 0;
  if (gm === "win" && lv < 3) lv++;
  if (gm === "rebuild" && lv > 0 && rank >= 5) lv--;
  return ["rebuild", "mid", "post", "title"][lv];
}

// 새 시즌 시작 (캠프). 비시즌이 끝났거나 새 구단을 맡았을 때
function mgrNewSeason(mgr) {
  mgr.phase = "camp";
  mgr.season = { mi: 0, camp: null, played: false };
  mgr.regY = mgr.year; // 이 시즌부터 등록일수로 FA 시즌 셈 (옛 저장은 다음 시즌부터)
  for (const team of mgrTeams(mgr)) {
    team.w = team.l = team.rs = team.ra = 0;
    team.log = "";
    for (const p of team.players) {
      p.line = null;
      p.fat = 0;
      p.form = 0;
      p.rest = false;
      p.down = undefined;
      p.regD = 0; // 1군 등록일수 (winter.js)
      p.lvS = undefined;
      p.mood = Math.round((p.mood + 55) / 2); // 겨울을 나면 묵은 감정은 반쯤 풀림
      if (p.il && p.inj < 1) p.il = false;
      p.fline = null;
      p.mpt = 0;
      p.ovr0 = mgrOvr(p); // 육성 탭 '올해 성장' 기준
      if (p.focus && !mgrIsProspect(p)) p.focus = undefined; // 나이가 차면 집중 육성 끝
    }
    for (const a of team.army || []) {
      a.p.fline = null;
      a.p.regD = 0;
      a.p.ovr0 = mgrOvr(a.p);
    }
    if (team.name !== mgr.team) {
      mgrAutoRoster(mgr, team);
      mgrCoachLineup(team);
    }
  }
  for (const w of mgr.waiver || []) Object.assign(w.p, { line: null, fline: null, fat: 0, form: 0, mpt: 0, ovr0: mgrOvr(w.p) }); // 웨이버 대기 선수도 새 시즌
  mgrFutInit(mgr); // futures.js: 퓨처스 순위 새로
  const my = mgrMy(mgr);
  let back = [];
  if (my) {
    // 확대 엔트리 끝: 코치 자동이 꺼져 있어도 넘치는 인원은 코치가 내려 둠
    if (mgr.auto || mgrActive(my).length > mgrActiveLimit(mgr)) back = mgrAutoRoster(mgr, my).filter((n) => n.includes("말소"));
    mgrFixLineup(my);
  }
  mgrSetOutlook(mgr);
  mgrPunditSeason(mgr); // pundit.js: 해설위원 순위 예측
  if (!my) {
    mgrSetReport(mgr, "야인 생활", ["맡은 구단이 없어요. 한 시즌을 지켜본 뒤 새 제안을 기다려요."]);
    mgrIntlStart(mgr, "camp"); // abroad.js: WBC
    return;
  }
  // 지난해 평가는 반쯤만 이어짐. 새 시즌은 새로 증명해야 함
  mgr.trust = Math.round(50 + (mgr.trust - 50) * 0.75);
  mgr.fans = Math.round(50 + (mgr.fans - 50) * 0.75);
  const S = mgr.season;
  S.goal = mgrGoalFor(mgr, my.name);
  const goal = MGR_GOALS[S.goal];
  const gm = MGR_GM_TYPES[my.gm];
  mgrSetReport(mgr, `${mgr.year} 스프링캠프`, [
    `🎯 구단 목표: ${goal.name} (${goal.desc})`,
    `🧮 전문가 예상 순위: ${S.projRank[my.name]}위`,
    `🏢 단장 성향: ${gm.name}. ${gm.desc}`,
    `📝 계약: ${mgr.contract.left}년 남음`,
    ...[mgrPunditCampLine(mgr)].filter(Boolean),
    ...(back.length ? [`📋 확대 엔트리가 끝나 1군을 ${MGR_RULES.active}명으로 맞췄어요: ${back.join(", ")}`] : []),
    ...mgrCampLate(mgr, my),
  ]);
  mgrMail(mgr, `${mgr.year} 시즌 구단 목표: ${goal.name}`, `${goal.desc}. 전문가 예상은 ${S.projRank[my.name]}위예요.`, "front");
  mgrAsk(
    mgr,
    "camp",
    "스프링캠프 테마를 골라 주세요",
    "한 달 남짓한 캠프 동안 무엇에 집중할까요? 개막 엔트리와 라인업은 선수단·라인업 탭에서 고칠 수 있어요.",
    MGR_CAMPS,
    {},
  );
  mgrMediaDayAsk(mgr); // paper.js
  mgrCaptainAsk(mgr, "camp"); // dugout.js: 주장 선임
  mgrDrMonth(mgr); // dataroom.js: 4월 집중 분석 상대 리포트
  mgrPhilSync(mgr); // philosophy.js: 육성 철학 (처음이면 물어봄)
  if (!mgr.phil) mgrPhilAsk(mgr);
  mgrIntlStart(mgr, "camp"); // abroad.js: WBC (3월)
}

// ---------------------------------------------
// 2. 진행 버튼
// 못 넘어가면 이유(글), 넘어갔으면 ""
// ---------------------------------------------
function mgrAdvance(mgr) {
  if (mgr.queue.length) return "먼저 위에 있는 결정을 내려 주세요.";
  const my = mgrMy(mgr);
  if (!my && ["camp", "season", "break", "post"].includes(mgr.phase)) {
    mgrWatchSeason(mgr);
    return "";
  }
  if (my && ["camp", "season", "break"].includes(mgr.phase)) {
    // 자동 관리 켜져 있는데 엔트리가 넘쳐 있으면 (외국인 교체·트레이드 등) 코치가 먼저 정리함
    if (mgr.auto && mgrActive(my).length > mgrActiveLimit(mgr)) mgrAutoRoster(mgr, my);
    // 자동 관리 중인데 라인업을 못 짜는 상태면 코치가 엔트리·라인업까지 고침
    if (mgr.auto && mgrLineupProblems(mgr, my).length) {
      mgrAutoRoster(mgr, my);
      mgrCoachMix(mgr, my);
      mgrFixLineup(my);
    }
    const probs = mgrLineupProblems(mgr, my);
    if (probs.length) return probs[0];
  }
  if (mgr.phase === "camp" || mgr.phase === "break") {
    mgr.phase = "season";
    mgrPlayMonth(mgr);
  } else if (mgr.phase === "season") mgrPlayMonth(mgr);
  else if (mgr.phase === "post") mgrPostRound(mgr);
  else if (mgr.phase === "review")
    mgrStartOffseason(mgr); // offseason.js
  else if (mgr.phase === "offseason" && mgrDraftOn(mgr))
    mgrDraftStart(mgr); // draft-room.js: 직접 지명
  else if (mgr.phase === "offseason") mgrEndOffseason(mgr);
  return "";
}

// 진행 버튼에 쓸 글
function mgrNextLabel(mgr) {
  const S = mgr.season;
  if (!mgr.team && ["camp", "season", "break", "post"].includes(mgr.phase)) return "한 시즌 지켜보기";
  if (mgr.phase === "camp") return "개막! 4월 진행";
  if (mgr.phase === "season") return `${MGR_RULES.months[S.mi]}월 진행`;
  if (mgr.phase === "break") return "후반기 시작! 7월 진행";
  if (mgr.phase === "post") return S.post && S.post.stage <= 3 ? `${MGR_ROUNDS[S.post.stage]} 진행` : "가을야구 진행";
  if (mgr.phase === "review") return "비시즌으로";
  if (mgr.phase === "offseason" && mgrDraftOn(mgr)) return "📋 신인 드래프트 룸 열기";
  if (mgr.phase === "offseason") return "시장 마감하고 새 시즌으로";
  return "구단을 골라 주세요";
}

// 결정 하나를 내린 뒤: 결정적 순간이 다 끝났으면 그 달을 마감함
function mgrAfterDecision(mgr) {
  const S = mgr.season;
  if (mgr.phase === "season" && S && S.played && !mgr.queue.some((q) => q.key === "moment" || q.key === "live")) mgrCloseMonth(mgr);
}

// ---------------------------------------------
// 3. 올스타 휴식기
// ---------------------------------------------
function mgrStartBreak(mgr) {
  mgr.phase = "break";
  const star = mgrFutAllStar(mgr); // futures.js: 퓨처스 올스타전 (전역 전 상무 선수도 나감)
  const back = mgrMilReturn(mgr); // develop.js: 군 복무 마친 선수 복귀
  mgrWaiverAi(mgr, true); // waiver.js: 그래서 정원 넘친 다른 구단은 웨이버로 정리
  mgrIntlStart(mgr, "break"); // abroad.js: 올림픽 (2028)
  const my = mgrMy(mgr);
  if (!my) return;
  if (mgr.report) mgr.report.lines.push(...back, ...star);
  mgrBreakTalk(mgr); // front.js: 단장 면담
  mgrHalfPressAsk(mgr); // paper.js: 전반기 결산 기자회견
  if (Math.random() < 0.45) mgrTradeOffer(mgr, null); // front.js: 다른 구단이 먼저 제안
}

// ---------------------------------------------
// 4. 가을야구 (5위까지: 와일드카드 → 준PO → PO → 한국시리즈)
// ---------------------------------------------
function mgrStartPost(mgr) {
  const st = mgrStandings(mgr);
  const S = mgr.season;
  mgr.phase = "post";
  S.final = st.map((t) => t.name);
  mgr.lastFinal = S.final; // 개막 전 웨이버 순번용 (waiver.js)
  S.post = { stage: 0, seeds: S.final.slice(0, 5), cur: S.final[4], log: [], plan: null, tired: 0, mine: null };
  const asia = mgrAsianGames(mgr); // develop.js
  const fut = mgrFutEnd(mgr); // futures.js: 퓨처스 타이틀, 챔피언결정전
  const my = mgrMy(mgr);
  if (!my) return;
  if (mgr.report) mgr.report.lines.push(...asia, ...fut);
  const me = st.find((t) => t.name === my.name);
  const r = mgr.report;
  const line = `🏁 정규시즌 종료: ${me.w}승 ${me.l}패, ${me.rank}위. ${me.rank <= 5 ? "가을야구 진출!" : "가을야구에는 못 갔어요."}`;
  if (r) r.lines.unshift(line);
}

const mgrStrength = (team) => 0.5 + ((team.w + team.l ? team.w / (team.w + team.l) : 0.5) - 0.5) * 0.8;

// 시리즈 하나 치르기. 내 구단 시리즈는 한 경기씩 (경기마다 선발을 물어봄: mgrPostGameAsk)
function mgrPostRound(mgr) {
  const S = mgr.season;
  const P = S.post;
  for (let guard = 0; guard < 4 && P.stage <= 3; guard++) {
    const high = P.seeds[3 - P.stage];
    const low = P.cur;
    mgrPunditSeries(mgr, P.stage, high, low); // pundit.js: 해설위원 시리즈 예측
    const mine = mgr.team === high || mgr.team === low;
    if (mine) {
      if (P.log.length && !P.g) mgrPostReport(mgr); // 앞 시리즈 결과부터 보여 줌
      if (!P.g) {
        P.g = { high, low, wins: [0, 0], games: [] };
        P.gn = (P.gn || 0) + 2; // 시리즈 사이 이동일·휴식일
        mgrDrSeries(mgr, mgr.team === high ? low : high); // dataroom.js: 시리즈 전 전력분석
        mgrSeriesAsk(mgr, mgr.team === high ? low : high);
      }
      mgrPostGameAsk(mgr);
      return;
    }
    const pHigh = mgrPostP(mgr, high, low);
    const need = MGR_POST_NEED[P.stage];
    const wins = [0, 0];
    const games = [];
    while (wins[0] < need[0] && wins[1] < need[1]) {
      const hw = Math.random() < pHigh;
      wins[hw ? 0 : 1]++;
      const [ws, ls] = mgrScore();
      games.push(`${mgrShort(hw ? high : low)} ${ws}:${ls}`);
    }
    mgrSeriesEnd(mgr, high, low, wins, games);
  }
  mgrPostReport(mgr);
  if (P.stage > 3) mgrSeasonReview(mgr); // front.js
}

// 위 시드가 한 경기 이길 확률 (정규시즌 승률 기준 + 위 시드 이점)
const mgrPostP = (mgr, high, low) => clamp(mgrLog5(mgrStrength(mgrTeamOf(mgr, high)), mgrStrength(mgrTeamOf(mgr, low))) + 0.015, 0.2, 0.8);

// 시리즈 끝: 기록, 신문, 다음 단계로
function mgrSeriesEnd(mgr, high, low, wins, games) {
  const S = mgr.season;
  const P = S.post;
  const need = MGR_POST_NEED[P.stage];
  const winner = wins[0] >= need[0] ? high : low;
  const loser = winner === high ? low : high;
  const mine = mgr.team === high || mgr.team === low;
  P.log.push({ stage: P.stage, high, low, wins, games, winner });
  mgrPaperSeries(mgr, P.log[P.log.length - 1]); // paper.js
  if (mine) {
    P.mine = winner === mgr.team ? (P.stage === 3 ? "한국시리즈 우승" : null) : P.stage === 3 ? "한국시리즈 준우승" : `${MGR_ROUNDS[P.stage]} 탈락`;
    mgrSeriesAfter(mgr, winner === mgr.team, games.length, winner === mgr.team ? loser : winner);
  }
  P.cur = winner;
  P.g = null;
  P.md = null;
  P.stage++;
  if (P.stage > 3) {
    S.champ = winner;
    S.runner = loser;
  }
}

// 우리 선발 후보: 로테이션 + 1군 선발 자원. rest = 마지막 등판 뒤 지난 경기 수 (3이면 짧은 휴식)
function mgrPostStarters(mgr) {
  const my = mgrMy(mgr);
  const P = mgr.season.post;
  const last = P.last || {};
  const ids = [...my.rot, ...my.players.filter((p) => !p.bat && p.pos === "선발" && mgrCanPlay(p)).map((p) => p.id)];
  const seen = new Set();
  const out = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const p = mgrFind(my, id);
    if (!p || !mgrCanPlay(p) || p.bat) continue;
    const rest = last[id] === undefined ? 9 : (P.gn || 0) - last[id];
    if (rest < 3) continue;
    out.push({ p, rest });
  }
  const val = (x) => mgrOvr(x.p, "선발") - (x.rest === 3 ? 6 : 0);
  return out.sort((a, b) => val(b) - val(a)).slice(0, 5);
}

// 상대 선발: 쉰 투수 중 제일 좋은 투수 (4경기 이상 쉬어야 나옴)
function mgrPostOppSp(mgr, team) {
  const P = mgr.season.post;
  const last = P.last || {};
  const rot = team.rot.map((id) => mgrFind(team, id)).filter((p) => p && mgrCanPlay(p));
  const ok = rot.filter((p) => last[p.id] === undefined || (P.gn || 0) - last[p.id] >= 4);
  return (ok.length ? ok : rot).sort((a, b) => mgrOvr(b, "선발") - mgrOvr(a, "선발"))[0] || null;
}

// 선발 한 명이 그 경기 승률에 주는 보정 (팀 상위 3선발 평균과 비교, 짧은 휴식이면 깎임)
function mgrSpEdge(team, p, rest) {
  if (!p) return -0.03;
  const top = team.rot
    .map((id) => mgrFind(team, id))
    .filter(Boolean)
    .map((x) => mgrOvr(x, "선발"))
    .sort((a, b) => b - a)
    .slice(0, 3);
  const avg = top.reduce((s, v) => s + v, 0) / Math.max(1, top.length);
  const role = p.pos === "선발" ? 0 : -0.03; // 불펜 투수 선발은 오프너라 길게 못 감
  return clamp((mgrOvr(p, "선발") - avg) * 0.006 + (p.form || 0) * 0.003 + role - (rest === 3 ? 0.04 : 0) - (p.fat || 0) / 1500, -0.08, 0.06);
}

// 다음 경기 선발 묻기
function mgrPostGameAsk(mgr) {
  const P = mgr.season.post;
  const g = P.g;
  const my = mgrMy(mgr);
  const opp = mgrTeamOf(mgr, mgr.team === g.high ? g.low : g.high);
  const meHigh = mgr.team === g.high;
  const n = g.games.length + 1;
  const myW = g.wins[meHigh ? 0 : 1];
  const opW = g.wins[meHigh ? 1 : 0];
  const osp = mgrPostOppSp(mgr, opp);
  const name = MGR_ROUNDS[P.stage];
  const status = n === 1 ? "" : ` 지금 ${myW}승 ${opW}패${myW > opW ? "로 앞서 있어요" : myW < opW ? "로 밀리고 있어요" : "로 팽팽해요"}.`;
  const opts = mgrPostStarters(mgr).map((x) => ({
    id: String(x.p.id),
    label: `${x.p.name} (선발 ${mgrOvr(x.p, "선발")})`,
    detail: [
      x.p.line && x.p.line.outs ? `올해 평균자책 ${x.p.line.ERA.toFixed(2)}` : "올해 1군 기록 적음",
      x.rest === 3 ? "⚠️ 3일 쉬고 등판 (구위 떨어짐)" : x.rest < 9 ? "휴식 충분" : "",
      x.p.form >= 3 ? "요즘 공이 좋음" : x.p.form <= -3 ? "요즘 공이 안 좋음" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  if (!opts.length) {
    // 쉰 선발이 하나도 없으면 불펜 데이
    const pen = my.players.filter((p) => !p.bat && mgrCanPlay(p));
    opts.push({ id: pen.length ? String(mgrBest(pen, (p) => mgrOvr(p)).id) : "0", label: "불펜 데이", detail: "선발이 다 지쳐서 불펜으로 이어 던져요" });
  }
  mgrAsk(
    mgr,
    "postGame",
    `${name} ${n}차전 선발`,
    `${mgrShort(opp.name)}전 ${n}차전.${status} 상대 선발은 ${osp ? `${osp.name} (선발 ${mgrSeen(mgr, osp, false)})` : "미정"}. 우리는 누구를 낼까요?`,
    opts,
    { osp: osp ? osp.id : 0 },
  );
}

// 한 경기 치르기 (postGame 결정). 시리즈가 안 끝났으면 다음 경기 선발을 또 물어봄
function mgrPostGamePlay(mgr, spId, ospId) {
  const P = mgr.season.post;
  const g = P.g;
  const my = mgrMy(mgr);
  if (!g || !my) return null;
  const opp = mgrTeamOf(mgr, mgr.team === g.high ? g.low : g.high);
  const meHigh = mgr.team === g.high;
  if (!P.last) P.last = {};
  const sp = mgrFind(my, spId);
  const osp = mgrFind(opp, ospId);
  const rest = sp && P.last[sp.id] !== undefined ? P.gn - P.last[sp.id] : 9;
  const bullpen = sp && my.rot.includes(sp.id) ? 0 : sp && sp.pos !== "선발" ? 1 : 0;
  let pMe = meHigh ? mgrPostP(mgr, g.high, g.low) : 1 - mgrPostP(mgr, g.high, g.low);
  pMe += mgrSpEdge(my, sp, rest) - mgrSpEdge(opp, osp, 9) + (P.md && P.md.bold ? 0.01 : 0) + mgrDrPostEdge(mgr, opp.name); // dataroom.js
  pMe = clamp(pMe, 0.15, 0.85);
  const win = Math.random() < pMe;
  if (sp) P.last[sp.id] = P.gn;
  if (osp) P.last[osp.id] = P.gn;
  P.gn++;
  g.wins[win === meHigh ? 0 : 1]++;
  const [ws, ls] = mgrScore();
  const n = g.games.length + 1;
  g.games.push(`${mgrShort(win ? my.name : opp.name)} ${ws}:${ls}`);
  // 선발 성적 한 줄 (이기면 대체로 잘 던짐)
  const ip = clamp(Math.round((win ? 6 : 4.5) + gauss() * 1.2 - (rest === 3 ? 1 : 0) - bullpen * 3), 1, 8);
  const er = clamp(Math.round((win ? ls : ws) * (ip / 9) + gauss() * 0.6), 0, 9);
  const line = sp ? `${sp.name} ${ip}이닝 ${er}실점` : "불펜 데이";
  const need = MGR_POST_NEED[P.stage];
  const name = MGR_ROUNDS[P.stage];
  const done = g.wins[0] >= need[0] || g.wins[1] >= need[1];
  const myW = g.wins[meHigh ? 0 : 1];
  const opW = g.wins[meHigh ? 1 : 0];
  const text = `${win ? ws : ls}:${win ? ls : ws}. 선발 ${line}${osp ? ` · 상대 ${osp.name}` : ""}. 시리즈 ${myW}승 ${opW}패.`;
  if (mgr.report) mgr.report.lines.push(`${win ? "🔥" : "💧"} ${name} ${n}차전 ${win ? "승" : "패"}: ${text}`);
  if (done) {
    mgrSeriesEnd(mgr, g.high, g.low, g.wins, g.games);
    mgrPostReport(mgr);
    if (mgr.season.post.stage > 3) mgrSeasonReview(mgr);
  } else mgrPostGameAsk(mgr);
  return {
    title: `${name} ${n}차전 ${win ? "승리!" : "패배"}`,
    text: done ? `${text} ${myW > opW ? (name === "한국시리즈" ? "🏆 한국시리즈 우승!" : `${name} 통과!`) : "시리즈가 끝났어요."}` : text,
    tone: win ? "good" : "bad",
  };
}

// 내 시리즈 앞: 미디어데이 (몇 차전에서 끝낼지 손가락). 선발은 경기마다 mgrPostGameAsk 로 물음
function mgrSeriesAsk(mgr, opp) {
  const P = mgr.season.post;
  const name = MGR_ROUNDS[P.stage];
  const need = MGR_POST_NEED[P.stage];
  const meNeed = mgr.team === P.seeds[3 - P.stage] ? need[0] : need[1];
  const max = need[0] + need[1] - 1;
  const games = [];
  for (let n = meNeed; n <= max; n++) games.push(n);
  mgrAsk(
    mgr,
    "seriesMd",
    `${name} 미디어데이`,
    `${name}를 앞두고 미디어데이가 열려요. ${pick(REAL_CASTERS)} 캐스터가 "몇 차전에서 끝내실 건가요? 손가락으로 보여 주세요" 하고 물어요. 상대 ${mgrShort(opp)} 감독은 웃으면서 손가락을 펴 보였어요.${
      (P.preds || {})[P.stage] ? ` 해설위원 예측: ${P.preds[P.stage].map((x) => `${x.name} ${mgrPredText(x)}`).join(", ")}.` : ""
    }`,
    [
      ...games.map((n, i) => ({
        id: String(n),
        label: `손가락 ${n}개 (${n}차전)`,
        detail:
          i === 0
            ? n === 1
              ? "첫 판에 끝낸다. 선수들 기가 살지만 지면 말이 나와요"
              : "스윕 선언. 선수들 기가 살지만 지면 망신이에요"
            : i === games.length - 1
              ? "끝까지 가는 혈투를 예상해요. 무난해요"
              : "맞히면 팬들이 좋아해요",
      })),
      { id: "0", label: '"말보다 경기로 보여 드리겠습니다"', detail: "손가락은 안 펴요. 아무 일도 안 생겨요" },
    ],
    { min: meNeed },
  );
}

// 시리즈 뒤: 미디어데이 손가락 결과 (맞히면 팬심, 큰소리치고 지면 망신)
function mgrSeriesAfter(mgr, won, n, opp) {
  const md = mgr.season.post.md;
  if (!md || !md.n) return;
  const name = MGR_ROUNDS[mgr.season.post.stage];
  if (won && n === md.n) {
    mgr.fans = mgrClampStat(mgr.fans + 3);
    mgrMail(mgr, "손가락 예언 적중", `${name} 미디어데이에서 편 손가락 ${md.n}개 그대로 ${n}차전에서 끝냈어요. 팬들이 "돗자리 깔아라"며 난리예요.`, "fan");
  } else if (!won && md.bold) {
    mgr.fans = mgrClampStat(mgr.fans - 3);
    mgr.trust = mgrClampStat(mgr.trust - 1);
    mgrMail(
      mgr,
      "큰소리치더니…",
      `${name} 미디어데이에서 ${md.n}차전에 끝내겠다고 했는데 ${mgrShort(opp)}에 졌어요. 그 손가락 사진이 커뮤니티에 돌아요.`,
      "fan",
    );
  }
}

// 지금까지 치른 시리즈 결과 (보고서, 순위 탭)
function mgrPostLines(mgr) {
  const P = mgr.season.post;
  const lines = P.log.map((s) => {
    const w = s.winner === s.high ? s.wins[0] : s.wins[1];
    const l = s.winner === s.high ? s.wins[1] : s.wins[0];
    return `${s.winner === mgr.team ? "🔥" : "⚾"} ${MGR_ROUNDS[s.stage]}: ${mgrShort(s.winner)} ${w}승 ${l}패로 ${mgrShort(s.winner === s.high ? s.low : s.high)} 꺾음 (${s.games.join(", ")})`;
  });
  if (mgr.season.champ) lines.push(`🏆 ${mgr.year} 한국시리즈 우승: ${mgr.season.champ}`);
  return lines;
}

function mgrPostReport(mgr) {
  mgrSetReport(mgr, `${mgr.year} 가을야구`, mgrPostLines(mgr));
}

// ---------------------------------------------
// 5. 맡은 구단이 없을 때: 한 시즌을 통째로 넘김
// ---------------------------------------------
function mgrWatchSeason(mgr) {
  const S = mgr.season;
  if (mgr.phase === "camp" || mgr.phase === "break") mgr.phase = "season";
  for (let guard = 0; guard < 8 && mgr.phase === "season"; guard++) {
    mgrPlayMonth(mgr);
    if (mgr.phase === "break") mgr.phase = "season";
  }
  if (mgr.phase === "post") mgrPostRound(mgr);
  if (S.champ) mgrMail(mgr, `${mgr.year} 한국시리즈 우승은 ${S.champ}`, "밖에서 지켜본 시즌이 끝났어요.", "news");
}
