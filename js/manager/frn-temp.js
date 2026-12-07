// =============================================
// frn-temp.js : 부상 대체 외국인 (v1.15.4, 헌영 요청)
// KBO 규정(2024~): 외국인 선수가 6주 넘게 다치면 그 선수를 재활 명단에 두고 대체 외국인을 데려올 수 있음
//   대체 선수 몸값은 한 달 10만 달러까지. 원래 선수가 돌아오면 둘 중 하나를 고름
//   대체 선수와 정식 계약하면 외국인 교체 1번으로 셈 (원래 선수는 방출)
// 게임: 내 구단 외국인·아시아쿼터가 2달 넘게 부상자 명단 → 단장이 알아서 대체 선수를 데려옴 (8월 15일 등록 마감 전까지)
//   p.tmp = 원래 선수 id (대체 선수 쪽) / p.tmpBy = 대체 선수 id (원래 선수 쪽)
//   원래 선수 회복 → 결정 'frntmp' (원래 선수 복귀 / 대체 선수 정식 계약). 시즌 끝까지 안 돌아오면 비시즌에 같은 결정
// =============================================

const MGR_FRN_TMP = { minInj: 2, month: 14000 }; // 2달 이상 부상 / 한 달 몸값 1억 4천만 원 (10만 달러)

// 한 달 시작 (team-sim.js mgrMonthPrep, 내 구단만)
function mgrFrnTmpMonth(mgr, team, notes) {
  const S = mgr.season;
  if (!S || mgr.phase !== "season") return;
  for (const p of [...team.players]) {
    if (p.tmp && !mgrFind(team, p.tmp)) delete p.tmp; // 원래 선수가 다른 길로 나갔으면 그냥 우리 외국인
    // 1. 새로 길게 다친 외국인 → 대체 선수
    if (p.frn && !p.tmp && p.il && p.inj >= MGR_FRN_TMP.minInj && !mgrFrnTmpOf(team, p) && S.mi <= MGR_FRN_SWAP.lastMi) {
      const t = mgrFrnTmpSign(mgr, team, p);
      notes.push(
        `🛬 ${mgrJ(p.name, "이")} ${Math.ceil(p.inj)}달 넘게 빠져서 단장이 부상 대체 외국인 ${mgrJ(t.name, "을")} 데려왔어요. (${mgrPos(t)}, 만 ${t.age}세, 한 달 10만 달러) ${mgrJ(p.name, "이")} 돌아오면 둘 중 누구와 갈지 정해요.`,
      );
    }
    // 2. 원래 선수가 회복 → 고르기
    const t = mgrFrnTmpOf(team, p);
    if (t && !p.il && !(p.inj >= 1) && !p.tmpAsk) {
      p.tmpAsk = 1;
      mgrFrnTmpAsk(mgr, team, p, t, false);
    }
  }
}

const mgrFrnTmpOf = (team, p) => (p.tmpBy ? team.players.find((x) => x.id === p.tmpBy && x.tmp === p.id) : null);

// 대체 선수 데려오기: 단장이 후보 셋 중 제일 나은 선수 (외국인 시장 front.js 그대로, 몸값만 월급제)
function mgrFrnTmpSign(mgr, team, p) {
  const taken = new Set([...mgrTeams(mgr).flatMap((t) => t.players.map((x) => x.name)), ...mgrFrnGone(mgr, team)]);
  const cands = [];
  for (let i = 0; i < MGR_FRN_MARKET.cands; i++) cands.push(mgrFrnCand(mgr, p, taken, true));
  const t = mgrBest(cands, (x) => mgrOvr(x) + gauss() * MGR_FRN_MARKET.eye);
  t.tmp = p.id;
  t.sal = MGR_FRN_TMP.month * Math.max(1, 6 - mgr.season.mi);
  t.lv = mgrActive(team).length < mgrActiveLimit(mgr) ? 1 : 2; // 1군 꽉 차 있으면 2군에 두고 감독이 올림
  p.tmpBy = t.id;
  p.tmpAsk = 0;
  team.players.push(t);
  // 원래 선수 자리에 바로 넣음 (타순·로테이션·뒷문)
  for (const slot of team.lineup) if (slot.id === p.id) slot.id = t.id;
  team.rot = team.rot.map((id) => (id === p.id ? t.id : id));
  if (team.closer === p.id) team.closer = t.id;
  team.setup = team.setup.map((id) => (id === p.id ? t.id : id));
  mgrMail(
    mgr,
    `[단장실] 부상 대체 외국인 ${t.name} 영입`,
    `${mgrJ(p.name, "이")} 다쳐서 ${mgrCard(mgr, t, true)}${mgrJ(t.name, "을")} 데려왔어요. 한 달 10만 달러 단기 계약이에요.`,
    "front",
  );
  return t;
}

// 고르는 결정. winter: 비시즌 (등록 마감·교체 횟수 상관없음)
function mgrFrnTmpAsk(mgr, team, p, t, winter) {
  const S = mgr.season;
  const err = winter ? "" : mgrForeignWindow(mgr);
  const war = (x) => (x.line ? round(x.line.WAR || 0, 1) : 0);
  const games = t.line ? t.line.G || 0 : 0;
  const better = war(t) >= war(p) + 0.5 || (games >= 10 && mgrOvr(t) >= mgrOvr(p));
  const opts = [
    {
      id: "back",
      label: `${p.name} 복귀`,
      detail: winter
        ? `${mgrJ(t.name, "은")} 계약이 끝나서 떠나요. ${mgrJ(p.name, "은")} 원래대로 재계약 여부를 따로 정해요`
        : `${mgrJ(t.name, "은")} 계약이 끝나서 떠나요`,
    },
  ];
  if (!err)
    opts.push({
      id: "sign",
      label: `${t.name}와 정식 계약`,
      detail: winter
        ? `${mgrJ(p.name, "을")} 내보내고 내년에도 ${mgrJ(t.name, "와")} 가요`
        : `${mgrJ(p.name, "을")} 내보내요. 외국인 교체 1번을 써요 (${(S.fswap || 0) + 1}/${mgrFrnMax(S)})`,
    });
  const why = err ? ` 정식 계약은 안 돼요: ${err}` : "";
  mgrAsk(
    mgr,
    "frntmp",
    `부상 대체 외국인: ${p.name} vs ${t.name}`,
    `${winter ? `시즌이 끝났는데 ${mgrJ(p.name, "이")} 아직 다 낫지 않았어요.` : `${mgrJ(p.name, "이")} 다 나았어요.`} 대체로 온 ${mgrCard(mgr, t, true)}. 원래 선수 ${mgrCard(mgr, p, true)}. 단장 의견: "${better ? `${mgrJ(t.name, "이")} 더 낫습니다. 바꾸는 것도 방법이에요` : `${mgrJ(p.name, "을")} 믿고 갑시다`}"${why}`,
    opts,
    { pid: p.id, tid: t.id, winter: winter ? 1 : 0, rec: better && !err ? "sign" : "back" },
  );
  // 자동 관리: 단장 의견대로
  if (mgr.auto && !winter) {
    const item = mgr.queue.pop();
    const res = MGR_HANDLERS.frntmp(mgr, item, item.data.rec);
    if (res) mgrMail(mgr, `[단장실] ${res.title}`, res.text, "front");
  }
}

// 대체 선수 내보내기 (계약 끝)
function mgrFrnTmpLeave(mgr, team, t) {
  const at = team.players.indexOf(t);
  if (at < 0) return;
  team.players.splice(at, 1);
  team.lineup = team.lineup.filter((s) => s.id !== t.id);
  team.rot = team.rot.filter((id) => id !== t.id);
  if (team.closer === t.id) team.closer = 0;
  team.setup = team.setup.filter((id) => id !== t.id);
  if (team.roles) delete team.roles[t.id];
  mgr.frnGone = mgr.frnGone || [];
  mgr.frnGone.push({ n: t.name, y: mgr.year, t: team.name });
}

Object.assign(MGR_HANDLERS, {
  frntmp(mgr, item, opt) {
    const team = mgrMy(mgr);
    const p = team && mgrFind(team, item.data.pid);
    const t = team && mgrFind(team, item.data.tid);
    if (!team || !t) return null;
    if (opt === "sign" && p) {
      // 원래 선수 방출, 대체 선수가 그 자리를 이어받음
      if (!item.data.winter) mgr.season.fswap = (mgr.season.fswap || 0) + 1;
      delete t.tmp;
      t.sal = item.data.winter ? mgrSalary(t) : Math.max(MGR_RULES.minSalary, Math.round((mgrSalary(t) * (6 - mgr.season.mi)) / 600) * 100);
      mgr.frnGone = mgr.frnGone || [];
      mgr.frnGone.push({ n: p.name, y: mgr.year, t: team.name });
      team.players.splice(team.players.indexOf(p), 1);
      team.lineup = team.lineup.filter((s) => s.id !== p.id);
      team.rot = team.rot.filter((id) => id !== p.id);
      if (team.closer === p.id) team.closer = t.id;
      team.setup = team.setup.filter((id) => id !== p.id);
      if (mgr.auto) mgrAutoRoster(mgr, team);
      mgrFixLineup(team);
      return {
        title: "대체 외국인 정식 계약",
        text: `${mgrJ(t.name, "와")} 정식 계약했어요. 연봉 ${fmtMoney(t.sal)}. ${mgrJ(p.name, "은")} 팀을 떠나요.`,
        tone: "good",
      };
    }
    // 원래 선수 복귀: 대체 선수 자리를 원래 선수에게 돌려줌 (2군 재활 중이면 코치가 라인업 빈칸 채움)
    if (p) {
      for (const slot of team.lineup) if (slot.id === t.id) slot.id = p.id;
      team.rot = team.rot.map((id) => (id === t.id ? p.id : id));
      if (team.closer === t.id) team.closer = p.id;
      team.setup = team.setup.map((id) => (id === t.id ? p.id : id));
      delete p.tmpBy;
      delete p.tmpAsk;
    }
    mgrFrnTmpLeave(mgr, team, t);
    if (mgr.auto) mgrAutoRoster(mgr, team);
    mgrFixLineup(team);
    return { title: "대체 외국인 계약 끝", text: `${mgrJ(t.name, "이")} 떠났어요.${p ? ` 다시 ${mgrJ(p.name, "과")} 가요.` : ""}`, tone: "" };
  },
});
