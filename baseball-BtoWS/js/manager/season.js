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
  for (const team of mgrTeams(mgr)) {
    team.w = team.l = team.rs = team.ra = 0;
    team.log = "";
    for (const p of team.players) {
      p.line = null;
      p.fat = 0;
      p.form = 0;
      p.rest = false;
      p.down = undefined;
      p.mood = Math.round((p.mood + 55) / 2); // 겨울을 나면 묵은 감정은 반쯤 풀림
      if (p.il && p.inj < 1) p.il = false;
      p.fline = null;
      p.mpt = 0;
      p.ovr0 = mgrOvr(p); // 육성 탭 '올해 성장' 기준
      if (p.focus && !mgrIsProspect(p)) p.focus = undefined; // 나이가 차면 집중 육성 끝
    }
    for (const a of team.army || []) {
      a.p.fline = null;
      a.p.ovr0 = mgrOvr(a.p);
    }
    if (team.name !== mgr.team) {
      mgrAutoRoster(mgr, team);
      mgrCoachLineup(team);
    }
  }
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
  if (mgr.phase === "offseason") return "시장 마감하고 새 시즌으로";
  return "구단을 골라 주세요";
}

// 결정 하나를 내린 뒤: 결정적 순간이 다 끝났으면 그 달을 마감함
function mgrAfterDecision(mgr) {
  const S = mgr.season;
  if (mgr.phase === "season" && S && S.played && !mgr.queue.some((q) => q.key === "moment")) mgrCloseMonth(mgr);
}

// ---------------------------------------------
// 3. 올스타 휴식기
// ---------------------------------------------
function mgrStartBreak(mgr) {
  mgr.phase = "break";
  const back = mgrMilReturn(mgr); // develop.js: 군 복무 마친 선수 복귀
  mgrIntlStart(mgr, "break"); // abroad.js: 올림픽 (2028)
  const my = mgrMy(mgr);
  if (!my) return;
  if (back.length && mgr.report) mgr.report.lines.push(...back);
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
  S.post = { stage: 0, seeds: S.final.slice(0, 5), cur: S.final[4], log: [], plan: null, tired: 0, mine: null };
  const asia = mgrAsianGames(mgr); // develop.js
  const my = mgrMy(mgr);
  if (!my) return;
  if (asia.length && mgr.report) mgr.report.lines.push(...asia);
  const me = st.find((t) => t.name === my.name);
  const r = mgr.report;
  const line = `🏁 정규시즌 종료: ${me.w}승 ${me.l}패, ${me.rank}위. ${me.rank <= 5 ? "가을야구 진출!" : "가을야구에는 못 갔어요."}`;
  if (r) r.lines.unshift(line);
}

const mgrStrength = (team) => 0.5 + ((team.w + team.l ? team.w / (team.w + team.l) : 0.5) - 0.5) * 0.8;

// 시리즈 하나 치르기. 내 구단이 나가는데 운영 방침을 아직 안 정했으면 먼저 물어봄
function mgrPostRound(mgr) {
  const S = mgr.season;
  const P = S.post;
  const opp0 = (h, l) => (mgr.team === h ? l : h);
  for (let guard = 0; guard < 4 && P.stage <= 3; guard++) {
    const high = P.seeds[3 - P.stage];
    const low = P.cur;
    mgrPunditSeries(mgr, P.stage, high, low); // pundit.js: 해설위원 시리즈 예측
    const mine = mgr.team === high || mgr.team === low;
    if (mine && !P.plan) {
      const opp = mgr.team === high ? low : high;
      if (P.log.length) mgrPostReport(mgr); // 앞 시리즈 결과부터 보여 줌
      mgrSeriesAsk(mgr, opp);
      return;
    }
    let pHigh = clamp(mgrLog5(mgrStrength(mgrTeamOf(mgr, high)), mgrStrength(mgrTeamOf(mgr, low))) + 0.015, 0.2, 0.8);
    if (mine) {
      const sign = mgr.team === high ? 1 : -1;
      pHigh += sign * ((MGR_SERIES_PLAN[P.plan] || 0) - P.tired + mgrSeriesSpEdge(mgr) + (P.md && P.md.bold ? 0.01 : 0));
      P.tired = P.plan === "ace" ? 0.03 : P.plan === "pen" ? 0.02 : P.plan === "bats" ? 0.005 : 0;
    }
    const need = MGR_POST_NEED[P.stage];
    const wins = [0, 0];
    const games = [];
    while (wins[0] < need[0] && wins[1] < need[1]) {
      const hw = Math.random() < pHigh;
      wins[hw ? 0 : 1]++;
      const [ws, ls] = mgrScore();
      games.push(`${mgrShort(hw ? high : low)} ${ws}:${ls}`);
    }
    const winner = wins[0] >= need[0] ? high : low;
    const loser = winner === high ? low : high;
    P.log.push({ stage: P.stage, high, low, wins, games, winner });
    mgrPaperSeries(mgr, P.log[P.log.length - 1]); // paper.js
    if (mine) P.mine = winner === mgr.team ? (P.stage === 3 ? "한국시리즈 우승" : null) : P.stage === 3 ? "한국시리즈 준우승" : `${MGR_ROUNDS[P.stage]} 탈락`;
    if (mine) mgrSeriesAfter(mgr, winner === mgr.team, games.length, opp0(high, low));
    P.cur = winner;
    P.plan = null;
    P.sp = 0;
    P.md = null;
    P.stage++;
    if (P.stage > 3) {
      S.champ = winner;
      S.runner = loser;
    }
    // 내 구단이 떨어졌거나 안 나갔으면 남은 시리즈는 한 번에 넘김
    if (mine && winner === mgr.team && P.stage <= 3) break;
  }
  mgrPostReport(mgr);
  if (P.stage > 3) mgrSeasonReview(mgr); // front.js
}

// 시리즈 운영 방침별 승률 보정
const MGR_SERIES_PLAN = { normal: 0, ace: 0.035, pen: 0.035, bats: 0.02 };

// 내 시리즈 앞: 미디어데이(몇 차전에서 끝낼지 손가락) → 1차전 선발 → 운영 방침 순으로 물음
function mgrSeriesAsk(mgr, opp) {
  const P = mgr.season.post;
  const my = mgrMy(mgr);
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
  const rot = (my ? my.rot : []).map((id) => mgrFind(my, id)).filter((p) => p && mgrCanPlay(p));
  const sps = [...rot].sort((a, b) => mgrOvr(b, "선발") - mgrOvr(a, "선발")).slice(0, 3);
  if (sps.length >= 2)
    mgrAsk(
      mgr,
      "seriesSp",
      `${name} 1차전 선발`,
      `1차전 선발은 시리즈 흐름을 정해요. 누구를 낼까요?`,
      sps.map((p, i) => ({
        id: String(p.id),
        label: `${p.name} (선발 ${mgrOvr(p, "선발")})`,
        detail: `${p.line && p.line.outs ? `올해 평균자책 ${p.line.ERA.toFixed(2)}` : "올해 1군 기록 적음"}${p.form >= 3 ? ", 요즘 공이 좋음" : p.form <= -3 ? ", 요즘 공이 안 좋음" : ""}${i === 0 ? ", 에이스" : ""}`,
      })),
      {},
    );
  mgrAsk(
    mgr,
    "series",
    `${name}: ${mgrShort(opp)}전 운영 방침`,
    `${name} 상대는 ${opp}. 이번 시리즈를 어떻게 치를까요?`,
    [
      { id: "normal", label: "순리대로 간다", detail: "로테이션 순서를 지켜요. 다음 시리즈에 부담이 없어요" },
      { id: "ace", label: "에이스를 당겨쓴다", detail: "이번 시리즈 승률이 오르지만 다음 시리즈에 지쳐요" },
      { id: "pen", label: "불펜 총력전", detail: "이번 시리즈 승률이 오르고 불펜 피로가 쌓여요" },
      { id: "bats", label: "작전 야구 (번트·도루·대타 적극)", detail: "승률이 조금 오르고 피로는 거의 없어요" },
    ],
    {},
  );
}

// 1차전 선발 보정: 고른 투수가 로테이션 상위 셋 평균보다 좋으면 +, 나쁘면 -
function mgrSeriesSpEdge(mgr) {
  const P = mgr.season.post;
  const my = mgrMy(mgr);
  const sp = P.sp && my && mgrFind(my, P.sp);
  if (!sp) return 0;
  const top = my.rot
    .map((id) => mgrFind(my, id))
    .filter(Boolean)
    .map((p) => mgrOvr(p, "선발"))
    .sort((a, b) => b - a)
    .slice(0, 3);
  const avg = top.reduce((s, v) => s + v, 0) / Math.max(1, top.length);
  return clamp((mgrOvr(sp, "선발") - avg) * 0.004 + (sp.form || 0) * 0.002, -0.03, 0.03);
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
