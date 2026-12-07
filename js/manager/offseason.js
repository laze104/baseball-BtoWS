// =============================================
// offseason.js : 비시즌 (기록 정리, 성장과 노쇠, 은퇴, FA, 외국인, 신인 드래프트, 선수단 정리)
// 결산 → mgrStartOffseason (시장 열림. 감독은 단장에게 요청만 함) → mgrEndOffseason (시장 마감, 해 넘김) → 새 시즌
// =============================================

// 구단마다 꼭 있어야 하는 자리별 인원 (방출할 때 이 밑으로는 안 내려감)
const MGR_MIN_POS = { "포수": 4, "1루수": 3, "2루수": 3, "3루수": 3, "유격수": 3, "외야수": 9, "선발": 10, "불펜": 15 };
// 68명일 때 알맞은 자리별 인원 (드래프트와 방출이 이 모양을 따라감). 타자 34 + 투수 34
const MGR_SQUAD_SHAPE = { "포수": 6, "1루수": 4, "2루수": 4, "3루수": 4, "유격수": 4, "외야수": 12, "선발": 13, "불펜": 21 };

// ---------------------------------------------
// 1. 선수 한 명의 한 해 마무리
// ---------------------------------------------

// 올해 기록을 선수 이력에 남김 (최근 8시즌만, 필요한 숫자만)
function mgrArchive(p, team, year) {
  const l = p.line;
  if (!l || !(p.bat ? l.PA : l.outs)) return;
  const base = { y: year, t: mgrShort(team.name), G: l.G, WAR: round(l.WAR, 1) };
  p.hist.push(
    p.bat
      ? { ...base, PA: l.PA, AVG: l.AVG, HR: l.HR, RBI: l.RBI, SB: l.SB, OBP: round(l.OBP, 3), SLG: round(l.SLG, 3), OPS: l.OPS, BB: l.BB, K: l.K }
      : { ...base, W: l.W, L: l.L, SV: l.SV, HLD: l.HLD || 0, outs: l.outs, ERA: l.ERA, WHIP: round(l.WHIP, 2) },
  );
  if (p.hist.length > 8) p.hist.shift();
}

// 새 리그 첫해: 다들 작년 기록이 없어서 라인업·선수단에 숫자가 안 뜸 → 지금 전력으로 작년 한 시즌(6달)을 몰래 돌려 hist 에 넣음
// 지금 시즌 기록(line)·피로·출전 비중은 그대로 돌려놓음. 기록이 하나라도 있는 팀은 안 건드림
function mgrSeedHist(mgr) {
  mgr.histSeed = 1;
  if (!mgr.season) return; // 시즌 정보가 없는 단계(은퇴 등)는 건너뜀
  for (const team of mgrTeams(mgr)) {
    if (team.players.some((p) => p.hist.length)) continue;
    const keep = team.players.map((p) => [p, p.line, p.fat, p.mpt]);
    for (const p of team.players) p.line = null;
    for (let m = 0; m < 6; m++) mgrSimTeam(mgr, team, 24, false); // team-sim.js
    for (const p of team.players) mgrArchive(p, team, mgr.year - 1);
    for (const [p, line, fat, mpt] of keep) Object.assign(p, { line, fat, mpt });
  }
}

// 한 살 더 먹음: 전성기 전에는 잠재력 쪽으로 크고, 지나면 조금씩 떨어짐
// bonus: 내 구단 육성 효과 (유망주 캠프, 육성형 감독)
function mgrAgeUp(p, bonus) {
  const names = p.bat ? BATTER_STATS : PITCHER_STATS;
  const ovr = mgrOvr(p);
  const peak = { early: 25, normal: 27, late: 29 }[p.grow] || 27;
  const played = p.line ? Math.min(1, p.bat ? p.line.PA / 450 : p.line.outs / 400) : 0;
  let d;
  if (p.age < peak) {
    // 만 25세 이하는 시즌 중에 매달 크기 때문에 (develop.js) 겨울에는 덜 큼
    const young = p.age <= MGR_DEV.age;
    d = Math.max(0, p.pot - ovr) * (young ? 0.1 + Math.random() * 0.14 : 0.18 + Math.random() * 0.22) + (young ? 0 : played * 0.8) + (p.age <= 24 ? bonus : 0);
    d = Math.min(d, 7);
    if (Math.random() < 0.12) d -= 2; // 정체기
  } else if (p.age <= peak + 3) d = gauss() * 0.8;
  else if (p.age <= 34) d = -0.6 - Math.random() * 1.4;
  else d = -1.5 - Math.random() * 2.2;
  for (const k of Object.keys(names)) {
    let v = p.stats[k] + d + gauss() * 0.7;
    if (d < 0 && (k === "speed" || k === "velocity")) v -= 0.5; // 발과 구속이 먼저 감
    p.stats[k] = clamp(Math.round(v), 20, 99);
  }
  p.age++;
  p.pot = Math.max(p.pot, mgrOvr(p));
}

// FA 계약서에 사인 (나이에 따라 계약 기간이 다름)
function mgrSignFA(p) {
  p.fa = true;
  p.yrs = p.age <= 30 ? randomInt(3, 4) : p.age <= 33 ? randomInt(2, 3) : randomInt(1, 2);
  p.sal = mgrSalary(p);
  p.faDue = false;
  p.keepNo = false;
}

// FA 선수가 부르는 연봉
const mgrAskSalary = (p) => mgrSalary({ ...p, fa: true });

// ---------------------------------------------
// 2. 비시즌 시작: 시장이 열림
// ---------------------------------------------
function mgrStartOffseason(mgr) {
  const S = mgr.season;
  const my = mgrMy(mgr);
  mgr.phase = "offseason";
  mgr.fa = [];
  const O = (S.off = { req: MGR_RULES.faRequests, draft: "best" });
  const retired = [];
  const due = [];
  const ownLines = [];
  for (const team of mgrTeams(mgr)) {
    team.adj = mgrCapFine(mgr, team); // salary.js: 샐러리캡 초과·하한 미달 제재금 (없으면 0). 지난 시즌 트레이드 현금·연봉 보조 정산 끝
    if (team.feeBack) {
      team.budget -= team.feeBack; // 작년 포스팅 이적료 다 씀 (abroad.js)
      team.feeBack = 0;
    }
    mgrBudgetYear(mgr, team); // salary.js: 내년 캡 인상만큼 예산도
    const own = mgrOwnerBudget(mgr, team); // owner.js: 모기업 실적만큼 예산 ±
    if (own) ownLines.push(own);
    const mine = team === my;
    const bonus = mine ? (S.camp === "youth" ? 1 : 0) + (mgr.traits.youth || 0) * 0.3 : 0;
    for (const p of [...team.players]) {
      mgrTenure(team, p);
      p.tY++; // 이 구단에서 한 시즌 더 (프랜차이즈 예외, salary.js)
      mgrArchive(p, team, mgr.year);
      if (mgrRegFull(mgr, p)) p.svc++; // winter.js: 1군 등록 145일
      mgrAgeUp(p, bonus);
      p.inj = 0;
      p.il = false;
      p.fat = 0;
      const ovr = mgrOvr(p);
      const out = () => team.players.splice(team.players.indexOf(p), 1);
      if (p.tmp && !mine) {
        out(); // 부상 대체 외국인은 시즌 끝나면 계약 끝 (내 구단은 감독이 정함, frn-temp.js)
        continue;
      }
      if (p.frn) {
        p.frnNew = 0; // 두 번째 계약부터는 신규 상한(100만 달러) 대신 재계약 상한 (salary.js)
        // 다른 구단 외국인: 못했거나 나이 들면 바꿈. 내 구단은 감독에게 물어봄 (mgrOffseasonAsks)
        if (!mine && (ovr < (p.frn === 2 ? 57 : 63) || p.age >= 36 || Math.random() < 0.12)) mgrSwapForeign(mgr, team, p);
        else p.sal = mgrSalary(p);
        continue;
      }
      if (p.age >= 41 || (p.age >= 36 && ovr < 56 && Math.random() < 0.6) || (p.age >= 38 && Math.random() < 0.35)) {
        out();
        mgrAlumniAdd(mgr, team, p); // pundit.js: 이름난 선수는 나중에 해설위원 후보
        if (mine) retired.push(`${p.name} (${mgrPos(p)}, 만 ${p.age}세)`);
        continue;
      }
      if (p.fa) p.yrs--;
      const free = p.svc >= MGR_RULES.faYears && (!p.fa || p.yrs <= 0);
      if (!free) {
        if (!p.fa) p.sal = mgrSalary(p);
        continue;
      }
      // FA 자격: 이름값 있는 선수만 시장에 나옴. 나머지는 조용히 잔류
      if (ovr < 56) mgrSignFA(p);
      else if (mine) {
        p.faDue = true;
        due.push(p.name);
      } else if (Math.random() < 0.6 && mgrPayroll(team) - p.sal + mgrAskSalary(p) <= team.budget)
        mgrSignFA(p); // 예산 넘으면 시장으로
      else {
        out();
        mgr.fa.push({ p, from: team.name });
      }
    }
    if (!mine) {
      mgrAutoRoster(mgr, team);
      mgrCoachLineup(team);
    }
  }
  // 코치진 (coach.js), 해외 진출·복귀 (abroad.js), 육성선수 정식 계약 (salary.js)
  const extra = [...mgrCoachWinter(mgr), ...mgrAbroadWinter(mgr), ...mgrYsWinter(mgr), ...mgrFutWinter(mgr)]; // futures.js: 울산·상무 명단
  mgr.fa.sort((a, b) => mgrOvr(b.p) - mgrOvr(a.p));
  const lines = [
    `🧳 FA 시장에 ${mgr.fa.length}명이 나왔어요.${mgr.fa.length ? ` 최대어는 ${mgr.fa[0].p.name} (${mgrPos(mgr.fa[0].p)}, ${mgrShort(mgr.fa[0].from)}).` : ""}`,
  ];
  if (retired.length) lines.push(`👋 은퇴: ${retired.join(", ")}`);
  lines.push(...extra);
  if (my && my.capFine)
    lines.push(`⚠️ 샐러리캡 초과 ${my.capN}회: 제재금 ${fmtMoney(my.capFine)}${my.draftPen === mgr.year ? ", 신인 드래프트 1라운드 9단계 하락" : ""}`);
  if (my && my.floorFine) lines.push(`⚠️ 샐러리캡 하한 미달 ${my.floorN}회: 유소년 발전기금 ${fmtMoney(my.floorFine)}`);
  if (due.length) lines.push(`📝 우리 팀 FA 자격 선수: ${due.join(", ")}. 잡고 싶으면 프런트 탭에서 잔류를 요청해 주세요.`);
  if (my) {
    mgrFixLineup(my);
    lines.push(`🤝 올겨울 단장에게 영입·잔류 요청을 ${O.req}번 할 수 있어요. (프런트 탭)`);
    const pk = mgrPickSummary(mgr); // draft-room.js: 트레이드로 오간 지명권
    if (pk) lines.push(pk);
    const go = my.players.filter((p) => !p.frn && !p.mil && p.age >= MGR_DEV.enlistAge).map((p) => p.name);
    if (go.length) lines.push(`🪖 만 ${MGR_DEV.enlistAge}세 미필: ${go.join(", ")}. 겨울이 끝나면 현역으로 입대해요.`);
    const last = my.players.filter((p) => !p.frn && !p.mil && p.age === MGR_DEV.milAge[1]).map((p) => p.name);
    if (last.length) lines.push(`🎖️ 상무 지원 마지막 기회: ${last.join(", ")} (육성 탭)`);
    const plan = mgrSangmuPlan(mgr).map((p) => p.name);
    if (plan.length) lines.push(`🎖️ 겨울이 끝나면 코치진이 상무에 지원시킬 선수: ${plan.join(", ")}. 보내기 싫으면 육성 탭에서 🔒 잠가 주세요.`);
  }
  mgrArmyWinter(mgr); // develop.js: 군 복무 중인 선수도 한 살 더
  for (let i = 0; i < 3; i++) mgrAiTrade(mgr, 0.5); // trade.js: 다른 구단끼리 트레이드
  lines.push(...ownLines, ...mgrOwnerWinter(mgr)); // owner.js: 모기업 실적, 매각, 구단주 평가
  mgrSetReport(mgr, `${mgr.year} 스토브리그`, lines);
  mgrIntlStart(mgr, "off"); // abroad.js: 프리미어12
  if (my) mgrOffseasonAsks(mgr);
  else mgrMakeOffers(mgr, false); // front.js: 새 구단 제안
}

// 감독이 겨울에 정할 일: 외국인 재계약, 드래프트 방침, 가끔 트레이드 제안
function mgrOffseasonAsks(mgr) {
  const my = mgrMy(mgr);
  if (!my) return;
  // 부상 대체 외국인 먼저: 원래 선수와 누구랑 갈지 (frn-temp.js)
  for (const t of my.players.filter((x) => x.tmp)) {
    const p = mgrFind(my, t.tmp);
    if (p) mgrFrnTmpAsk(mgr, my, p, t, true);
    else delete t.tmp;
  }
  for (const p of my.players.filter((x) => x.frn && !x.tmp)) {
    mgrAsk(
      mgr,
      "foreign",
      `${p.frn === 2 ? "아시아쿼터" : "외국인 선수"} 재계약: ${p.name}`,
      `${mgrCard(mgr, p, true)}. 내년 연봉은 ${fmtMoney(mgrSalary(p))}쯤이에요. 재계약할까요?`,
      [
        { id: "keep", label: "재계약한다", detail: "아는 선수가 제일 안전해요" },
        { id: "change", label: "새 선수를 찾는다", detail: "스카우트가 새 얼굴을 데려와요. 더 나을 수도, 못할 수도 있어요" },
      ],
      { pid: p.id },
    );
  }
  mgrAsk(
    mgr,
    "draft",
    "신인 드래프트 방침",
    `스카우트 팀장이 올해 드래프트 방침을 물어요. 구단마다 ${MGR_RULES.draftRounds}라운드까지 ${MGR_RULES.draftRounds}명씩 뽑아요.`,
    [
      {
        id: "direct",
        label: "📋 라운드마다 직접 뽑는다",
        detail: "비시즌 끝에 드래프트 룸이 열려요. 스카우트 리포트(★, 오차 있음)를 보고 고르고, 픽을 내릴 수도 있어요",
      },
      { id: "best", label: "스카우트 팀에 맡긴다", detail: "순번마다 제일 나은 선수를 뽑아요" },
      { id: "ready", label: "대졸 즉시 전력감 위주", detail: "바로 1군 백업으로 쓸 수 있지만 더 크기는 어려워요" },
      { id: "upside", label: "고졸 유망주 위주", detail: "몇 년은 2군에서 키워야 해요. 터지면 주전감이에요" },
      { id: "arms", label: "투수 위주", detail: "8라운드까지는 투수만 뽑아요" },
      { id: "bats", label: "야수 위주", detail: "8라운드까지는 야수만 뽑아요" },
    ],
    {},
  );
  if (mgrDraft2Year(mgr)) {
    mgrAsk(
      mgr,
      "draft2p",
      "2차 드래프트 보호선수 명단",
      `올겨울은 2차 드래프트가 열려요. 보호선수 ${MGR_DRAFT2.protect}명 밖 선수는 다른 구단이 데려갈 수 있어요 (입단 3년 차까지와 외국인은 자동 보호, 한 구단에서 최대 ${MGR_DRAFT2.maxLoss}명). 누구를 먼저 묶을까요?`,
      [
        { id: "", label: "코치에게 맡긴다", detail: "나이와 실력을 같이 봐서 묶어요" },
        { id: "young", label: "젊은 선수 먼저", detail: "베테랑이 풀릴 수 있어요" },
        { id: "now", label: "지금 전력 먼저", detail: "2군 유망주가 풀릴 수 있어요" },
      ],
      {},
    );
    mgrAsk(
      mgr,
      "draft2",
      "2차 드래프트 지명 방침",
      `다른 구단 보호 명단 밖 선수를 ${MGR_DRAFT2.rounds}라운드까지 뽑을 수 있어요. 양도금은 1라운드 4억, 2라운드 3억, 3라운드 2억이에요.`,
      [
        { id: "best", label: "스카우트 팀에 맡긴다", detail: "가치가 제일 높은 선수를 뽑아요" },
        { id: "vet", label: "즉시 전력 베테랑", detail: "바로 1군에서 쓸 선수를 뽑아요" },
        { id: "young", label: "묻혀 있던 유망주", detail: "다른 팀에서 기회를 못 받은 젊은 선수를 뽑아요" },
        { id: "pass", label: "지명하지 않는다", detail: "양도금을 아껴요" },
      ],
      {},
    );
  }
  mgrFinCampAsk(mgr); // winter.js: 마무리 캠프
  if (mgr.phil && mgr.year - (mgr.philY || mgr.year) >= MGR_PHIL_FIT.ask) mgrPhilAsk(mgr, true); // philosophy.js
  mgrNegoAsk(mgr); // salary.js: 연봉 협상
  if (Math.random() < 0.4) mgrTradeOffer(mgr, null);
}

// ---------------------------------------------
// 3. 단장에게 요청 (프런트 탭 버튼). 돌려주는 값: { ok, text }
// ---------------------------------------------

function mgrCanRequest(mgr) {
  const O = mgr.season && mgr.season.off;
  if (!mgr.team || mgr.phase !== "offseason" || !O) return "지금은 요청할 수 없어요.";
  if (O.req <= 0) return "올겨울 요청 횟수를 다 썼어요.";
  return "";
}

// ---------------------------------------------
// 보호선수 명단 (알림 탭에서 감독이 직접 고름). mgr.prot = { p20: [id…], p35: [id…] }
// p20: FA 보상선수 (외국인 빼고 20명) / p35: 2차 드래프트 (입단 3년 차까지·외국인은 자동 보호라 빼고 35명)
// 감독이 덜 채우면 남은 자리는 코치가 가치 순으로 채움
// ---------------------------------------------
const MGR_PROT = { p20: 20, p35: 35 };
function mgrProtEligible(mgr, team, kind) {
  return team.players.filter((p) => (kind === "p35" ? !mgrDraft2Exempt(mgr, p) : !p.frn));
}
// useMine false: 코치 추천만 (알림 탭에서 비교용)
function mgrProtSet(mgr, team, kind, plan, useMine = true) {
  const max = MGR_PROT[kind];
  const pool = mgrProtEligible(mgr, team, kind);
  const mine = useMine && team.name === mgr.team && mgr.prot && mgr.prot[kind] ? mgr.prot[kind] : [];
  const out = new Set(mine.filter((id) => pool.some((p) => p.id === id)).slice(0, max));
  const key =
    plan === "young" ? (p) => mgrValue(p) + (p.age <= 25 ? 40 : 0) : plan === "now" ? (p) => mgrOvr(p) * 10 - (p.age >= 34 ? 40 : 0) : (p) => mgrValue(p);
  for (const p of [...pool].sort((a, b) => key(b) - key(a))) {
    if (out.size >= max) break;
    out.add(p.id);
  }
  return out;
}
// 감독이 직접 넣고 빼기
function mgrProtToggle(mgr, kind, id) {
  if (!mgr.prot) mgr.prot = { p20: [], p35: [] };
  const list = mgr.prot[kind];
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  else if (list.length < MGR_PROT[kind]) list.push(id);
  else return `보호선수는 ${MGR_PROT[kind]}명까지예요. 먼저 한 명을 빼 주세요.`;
  return "";
}

// 보상선수: 보호선수 20명 밖에서 제일 가치 높은 선수 (team 에서 빼서 돌려줌). 내 구단이면 내가 짠 명단 기준
function mgrCompPick(team, signed, mgr) {
  const list = team.players.filter((p) => !p.frn && p !== signed).sort((a, b) => mgrValue(b) - mgrValue(a));
  const safe = mgr && team.name === mgr.team ? mgrProtSet(mgr, team, "p20") : null;
  const comp = safe ? list.find((p) => !safe.has(p.id)) : list[20];
  if (!comp) return null;
  team.players.splice(team.players.indexOf(comp), 1);
  comp.mood = 55;
  comp.lv = 2;
  return comp;
}

// FA 영입 요청
function mgrRequestFA(mgr, pid) {
  const err = mgrCanRequest(mgr);
  if (err) return { ok: false, text: err };
  const my = mgrMy(mgr);
  const idx = mgr.fa.findIndex((f) => f.p.id === pid);
  if (idx < 0) return { ok: false, text: "시장에 없는 선수예요." };
  const f = mgr.fa[idx];
  const p = f.p;
  if (f.no) return { ok: false, text: "이미 한 번 무산된 선수예요." };
  mgr.season.off.req--;
  const ask = mgrAskSalary(p);
  let why = "";
  if (my.gm === "rebuild" && p.age >= 32) why = `단장: "리빌딩 중에 만 ${p.age}세 FA는 어렵습니다."`;
  else if (mgrSpendNo(mgr, my, ask)) why = mgrSpendNo(mgr, my, ask);
  else if (Math.random() >= 0.3 + mgr.trust / 150 + (my.gm === "win" ? 0.1 : 0)) why = '단장: "그 돈이면 다른 데 쓰는 게 낫다고 봅니다."';
  else if (Math.random() < 0.2) why = `${mgrJ(p.name, "이")} 다른 구단의 더 큰 제안을 택했어요.`;
  if (why) {
    f.no = true;
    return { ok: false, text: why };
  }
  mgr.fa.splice(idx, 1);
  mgrSignFA(p);
  p.lv = 1;
  p.mood = 65;
  my.players.push(p);
  mgr.fans = mgrClampStat(mgr.fans + 2);
  let text = `${p.name} 영입! ${p.yrs}년, 연봉 ${fmtMoney(p.sal)}.`;
  // A등급 FA면 원소속 구단이 보상선수를 데려감
  if (f.from !== my.name && mgrOvr(p) >= 62) {
    const comp = mgrCompPick(my, p, mgr);
    if (comp) {
      mgrTeamOf(mgr, f.from).players.push(comp);
      mgrFixLineup(my);
      text += ` 보상선수로 ${mgrJ(comp.name, "이")} ${mgrJ(mgrShort(f.from), "으로")} 떠났어요.`;
    }
  }
  mgrMail(mgr, `FA ${p.name} 영입`, text, "front");
  return { ok: true, text };
}

// FA 자금 지원 요청 (겨울 한 번). 모기업이 예산을 늘려 줌. 샐러리캡까지 (salary.js mgrBudgetTop)
function mgrRequestFunds(mgr) {
  const err = mgrCanRequest(mgr);
  if (err) return { ok: false, text: err };
  const O = mgr.season.off;
  if (O.fund) return { ok: false, text: "올겨울은 이미 자금 지원을 요청했어요." };
  const my = mgrMy(mgr);
  O.req--;
  O.fund = true;
  const top = mgrBudgetTop(mgr);
  if (my.budget >= top) return { ok: false, text: '단장: "이미 샐러리캡 끝까지 쓰고 있습니다. 더 쓰면 제재금을 물어요."' };
  const rank = mgr.season.final ? mgr.season.final.indexOf(my.name) + 1 : 5;
  const chance =
    0.2 +
    mgr.trust / 200 +
    (my.gm === "win" ? 0.2 : my.gm === "rebuild" ? -0.15 : 0) +
    (mgr.fans >= 70 ? 0.1 : 0) +
    (rank <= 3 ? 0.1 : 0) +
    (mgrOwn(my).biz - 50) / 200; // owner.js: 모기업 사정
  if (Math.random() >= chance) return { ok: false, text: '단장: "그룹에 올려 봤는데 올해는 어렵답니다. 있는 돈으로 해 봅시다."' };
  const add = Math.min(top - my.budget, Math.round(my.budget * (0.05 + Math.random() * 0.07)));
  my.budget += add;
  const text = `모기업이 FA 자금 ${fmtMoney(add)}를 더 풀어 줬어요. 구단 예산 ${fmtMoney(my.budget)}.`;
  mgrMail(mgr, `[단장실] FA 자금 지원 승인`, text, "front");
  return { ok: true, text };
}

// 내부 FA 잔류 요청
function mgrRequestKeep(mgr, pid) {
  const err = mgrCanRequest(mgr);
  if (err) return { ok: false, text: err };
  const my = mgrMy(mgr);
  const p = mgrFind(my, pid);
  if (!p || !p.faDue) return { ok: false, text: "FA 자격 선수가 아니에요." };
  if (p.keepNo) return { ok: false, text: "단장이 이미 거절한 선수예요." };
  mgr.season.off.req--;
  const ask = mgrAskSalary(p);
  const old = my.gm === "rebuild" && p.age >= 32;
  if (mgrSpendNo(mgr, my, ask - p.sal) || Math.random() >= 0.45 + mgr.trust / 200 + (my.gm === "win" ? 0.2 : 0) - (old ? 0.25 : 0)) {
    p.keepNo = true;
    return { ok: false, text: `단장: "${p.name}의 요구액 ${fmtMoney(ask)}는 못 맞춥니다. 시장에 나가면 다른 구단이 채 갈 수도 있어요."` };
  }
  mgrSignFA(p);
  p.mood = mgrClampStat(p.mood + 12);
  const text = `${p.name} FA 잔류! ${p.yrs}년, 연봉 ${fmtMoney(p.sal)}.`;
  mgrMail(mgr, `${p.name} FA 잔류`, text, "front");
  return { ok: true, text };
}

// 사인앤트레이드 (들여오기): 원소속 구단이 FA와 먼저 계약하고 우리한테 트레이드
// 보상선수(보호 20명 밖) 대신 상대가 보호 25명 밖에서 한 명 고름. 시장이 식은 FA일수록 잘 됨
function mgrSignTradeIn(mgr, pid) {
  const err = mgrCanRequest(mgr);
  if (err) return { ok: false, text: err };
  const my = mgrMy(mgr);
  const idx = mgr.fa.findIndex((f) => f.p.id === pid);
  if (idx < 0) return { ok: false, text: "시장에 없는 선수예요." };
  const f = mgr.fa[idx];
  const p = f.p;
  if (f.no) return { ok: false, text: "이미 한 번 무산된 선수예요." };
  const from = mgrTeamOf(mgr, f.from);
  mgr.season.off.req--;
  const ask = mgrAskSalary(p);
  let why = "";
  if (my.gm === "rebuild" && p.age >= 32) why = `단장: "리빌딩 중에 만 ${p.age}세 FA는 어렵습니다."`;
  else if (mgrSpendNo(mgr, my, ask)) why = mgrSpendNo(mgr, my, ask);
  else if (Math.random() >= 0.35 + (p.age >= 32 ? 0.2 : 0) + (from.gm === "rebuild" ? 0.15 : 0) + mgr.trust / 300)
    why = `${mgrShort(f.from)} 단장: "사인앤트레이드까지 해 줄 이유가 없습니다. 시장에서 데려가세요."`;
  if (why) {
    f.no = true;
    return { ok: false, text: why };
  }
  const pool = my.players.filter((x) => !x.frn && x.rk !== mgr.year).sort((a, b) => mgrValue(b) - mgrValue(a));
  const back = pool[25];
  mgr.fa.splice(idx, 1);
  mgrSignFA(p);
  p.lv = 1;
  p.mood = 62;
  my.players.push(p);
  let text = `${mgrShort(f.from)}가 ${mgrJ(p.name, "와")} ${p.yrs}년 ${fmtMoney(p.sal)}에 계약한 뒤 바로 우리한테 보냈어요.`;
  if (back) {
    my.players.splice(my.players.indexOf(back), 1);
    back.lv = 2;
    back.mood = 55;
    from.players.push(back);
    text += ` 대가로 ${mgrJ(back.name, "이")} (${mgrPos(back)}, 만 ${back.age}세) ${mgrJ(mgrShort(f.from), "으로")} 갔어요. 보상선수는 없어요.`;
  }
  mgrFixLineup(my);
  mgrTradeLog(mgr, from, [p.name], my, back ? [back.name] : []);
  mgrMail(mgr, `사인앤트레이드: ${p.name} 영입`, text, "front");
  return { ok: true, text };
}

// 사인앤트레이드 (내보내기): 못 잡는 우리 FA를 일단 계약시킨 뒤 원하는 구단에 보내고 선수 한 명을 받아 옴
function mgrSignTradeOut(mgr, pid) {
  const err = mgrCanRequest(mgr);
  if (err) return { ok: false, text: err };
  const my = mgrMy(mgr);
  const p = mgrFind(my, pid);
  if (!p || !p.faDue) return { ok: false, text: "FA 자격 선수가 아니에요." };
  mgr.season.off.req--;
  const ask = mgrAskSalary(p);
  const cands = mgrTeams(mgr).filter((t) => t !== my && mgrPayroll(t) + ask <= t.budget && !(t.gm === "rebuild" && p.age >= 32));
  if (!cands.length || Math.random() < 0.3) return { ok: false, text: `${mgrJ(p.name, "을")} 그 연봉(${fmtMoney(ask)})에 데려가겠다는 구단이 없었어요.` };
  const to = pick(cands);
  const worth = mgrValue(p) * 0.55;
  const top = [...to.players].sort((a, b) => mgrOvr(b) - mgrOvr(a)).slice(0, 3);
  const offer = to.players.filter((x) => mgrTradable(x) && !top.includes(x) && mgrValue(x) <= worth).sort((a, b) => mgrValue(b) - mgrValue(a))[0];
  if (!offer) return { ok: false, text: `${mgrShort(to.name)}가 관심을 보였지만 내줄 카드가 안 맞았어요.` };
  mgrSignFA(p);
  mgrMovePlayers(mgr, my, to, [p]); // trade.js
  mgrMovePlayers(mgr, to, my, [offer]);
  p.lv = 1;
  mgrFixLineup(my);
  mgrTradeLog(mgr, my, [p.name], to, [offer.name]);
  const text = `${mgrJ(p.name, "와")} ${p.yrs}년 ${fmtMoney(p.sal)}에 계약한 뒤 ${mgrJ(mgrShort(to.name), "으로")} 보냈어요. 받아 온 선수: ${offer.name} (${mgrPos(offer)}, 만 ${offer.age}세, 능력 ${mgrOvr(offer)}).`;
  mgrMail(mgr, `사인앤트레이드: ${p.name} → ${mgrShort(to.name)}`, text, "front");
  return { ok: true, text };
}

// ---------------------------------------------
// 4-1. 2차 드래프트 (홀수 해 겨울. 2023년에 부활한 실제 규정대로)
// 보호선수 35명 밖에서 3라운드. 입단 3년 안 된 선수·외국인·군 복무 중인 선수는 대상 아님
// 한 구단에서 최대 4명까지만 빠져나감. 양도금 1R 4억 · 2R 3억 · 3R 2억 (지명한 구단이 냄)
// ---------------------------------------------
const MGR_DRAFT2 = { protect: 35, rounds: 3, maxLoss: 4, fee: [40000, 30000, 20000] };
const mgrDraft2Year = (mgr) => mgr.year % 2 === 1;
// 지명 대상이 아닌 선수 (보호 명단 자리도 안 씀)
const mgrDraft2Exempt = (mgr, p) => !!p.frn || (p.rk !== undefined ? mgr.year - p.rk < 3 : p.svc === 0 && p.age <= 21);

// 보호선수 35명. plan: young (어린 선수 먼저), now (지금 잘하는 선수 먼저), 나머지는 코치가 가치대로
function mgrDraft2Protect(mgr, team, plan) {
  return mgrProtSet(mgr, team, "p35", plan); // 내 구단은 알림 탭에서 짠 명단이 먼저
}

// 보호 명단 밖 우리 선수 (프런트 탭에 보여 줌)
function mgrDraft2Exposed(mgr, team, plan) {
  const safe = mgrDraft2Protect(mgr, team, plan);
  return team.players.filter((p) => !mgrDraft2Exempt(mgr, p) && !safe.has(p.id)).sort((a, b) => mgrOvr(b) - mgrOvr(a));
}

// 2차 드래프트 진행. 작년 순위 역순으로 지명. 내 구단 소식 목록을 돌려줌
function mgrDraft2(mgr, order) {
  const my = mgrMy(mgr);
  const O = mgr.season.off || {};
  const teams = order.map((n) => mgrTeamOf(mgr, n));
  const safe = {};
  const lost = {};
  for (const t of teams) {
    safe[t.name] = mgrDraft2Protect(mgr, t, t === my ? O.d2p : "");
    lost[t.name] = 0;
  }
  const news = [];
  const all = [];
  for (let rd = 0; rd < MGR_DRAFT2.rounds; rd++) {
    for (const team of teams) {
      const mine = team === my;
      if (mine && O.d2 === "pass") continue;
      const pool = [];
      for (const t of teams) {
        if (t === team || lost[t.name] >= MGR_DRAFT2.maxLoss) continue;
        for (const p of t.players) if (!mgrDraft2Exempt(mgr, p) && !safe[t.name].has(p.id) && !p.d2) pool.push({ p, t });
      }
      if (!pool.length) continue;
      const score = ({ p }) =>
        (mine && O.d2 === "vet" ? mgrOvr(p) * 12 - (p.age >= 36 ? 60 : 0) : mine && O.d2 === "young" ? mgrValue(p) + (p.age <= 25 ? 50 : -30) : mgrValue(p)) +
        Math.max(0, mgrShort1(team, p.pos)) * 8;
      const best = mgrBest(pool, score);
      // 다른 구단은 양도금이 아까우면 건너뜀 (뒤 라운드일수록)
      if (!mine && mgrOvr(best.p) < 52 + rd * 2 && Math.random() < 0.5) continue;
      const { p, t } = best;
      t.players.splice(t.players.indexOf(p), 1);
      team.players.push(p);
      lost[t.name]++;
      p.d2 = mgr.year; // 올해 데려온 선수는 바로 방출 안 함
      p.lv = 2;
      p.mood = 60;
      p.focus = undefined;
      p.mate = false;
      all.push(`${rd + 1}R ${mgrShort(team.name)} ← ${p.name} (${mgrShort(t.name)})`);
      if (mine)
        news.push(`🎯 2차 드래프트 ${rd + 1}라운드: ${p.name} (${mgrPos(p)}, 만 ${p.age}세, ${mgrShort(t.name)}) · 양도금 ${fmtMoney(MGR_DRAFT2.fee[rd])}`);
      else if (my && t === my)
        news.push(
          `😢 2차 드래프트로 ${p.name} (${mgrPos(p)}, 만 ${p.age}세) ${mgrJ(mgrShort(team.name), "이")} 지명해 갔어요 · 양도금 ${fmtMoney(MGR_DRAFT2.fee[rd])} 받음`,
        );
    }
  }
  mgrMail(mgr, `${mgr.year} KBO 2차 드래프트 결과 (${all.length}명)`, all.join("\n") || "지명된 선수가 없어요.", "news");
  return news;
}

// ---------------------------------------------
// 4. 신인 드래프트와 선수단 정리
// ---------------------------------------------

// 그 자리가 알맞은 인원보다 몇 명 모자란지 (남으면 음수)
const mgrShort1 = (team, pos) => MGR_SQUAD_SHAPE[pos] - team.players.filter((p) => p.pos === pos).length;

// 신인 한 명. rd: 라운드 0~10, order: 지명 순서 (0 = 작년 꼴찌). 모자란 자리일수록 잘 뽑힘
function mgrRookie(mgr, team, rd, order, plan) {
  const isPit = (pos) => pos === "선발" || pos === "불펜";
  const all = Object.keys(MGR_SQUAD_SHAPE);
  const lack = (pit) => all.filter((pos) => isPit(pos) === pit).reduce((s, pos) => s + mgrShort1(team, pos), 0);
  const pitcher = plan === "arms" ? rd < 8 : plan === "bats" ? rd >= 8 : Math.random() < clamp(0.5 + (lack(true) - lack(false)) * 0.08, 0.15, 0.85);
  const cands = all.filter((x) => isPit(x) === pitcher);
  const weights = cands.map((x) => Math.max(0.3, mgrShort1(team, x) + 1.5));
  let roll = Math.random() * weights.reduce((s, v) => s + v, 0);
  let pos = cands[0];
  for (let i = 0; i < cands.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      pos = cands[i];
      break;
    }
  }
  const college = plan === "ready" ? Math.random() < 0.85 : plan === "upside" ? Math.random() < 0.1 : Math.random() < 0.35;
  const ovr = 46 - Math.min(rd, 4) * 1.6 - Math.max(0, rd - 4) * 0.5 - order * 0.15 + gauss() * 2 + (college ? 3 : -2);
  const p = mgrNewPlayer(mgr, { pos, ovr, age: college ? 23 : 19, lv: 2, svc: 0 });
  if (rd === 0) p.pot = clamp(Math.max(p.pot, mgrOvr(p) + (college ? 8 : 14)), 0, 92); // 1라운더는 기대치가 있음
  return p;
}

// 정원(68명)에 맞춤: 빈 자리는 육성선수로 채우고, 넘치면 가치 낮은 선수부터 방출 (남는 자리 선수부터). 방출 명단을 돌려줌
function mgrTrim(mgr, team) {
  const cut = [];
  const count = (pos) => team.players.filter((p) => p.pos === pos).length;
  // 빈자리는 육성선수로 채움 (salary.js: 5월부터 정식 전환)
  const fill = (pos) => team.players.push({ ...mgrNewPlayer(mgr, { pos, ovr: 47 + gauss() * 2, age: randomInt(22, 27), lv: 2 }), ys: 1 });
  for (const pos of Object.keys(MGR_MIN_POS)) while (count(pos) < MGR_MIN_POS[pos]) fill(pos);
  // 지킬 가치: 시장 가치 + 어린 선수·FA 계약 중인 선수는 잘 안 내보냄 + 사람이 남는 자리는 먼저 정리
  const keep = (p) => mgrValue(p) + (p.age <= 20 ? 60 : 0) + (p.fa && p.yrs > 0 ? 80 : 0) + Math.min(0, mgrShort1(team, p.pos)) * 15;
  for (let guard = 0; guard < 80 && team.players.length > MGR_RULES.squad; guard++) {
    const pool = team.players.filter((p) => !p.frn && !p.faDue && p.rk !== mgr.year && p.d2 !== mgr.year && count(p.pos) > MGR_MIN_POS[p.pos]);
    if (!pool.length) break;
    const out = mgrBest(pool, (p) => -keep(p));
    mgrWaive(mgr, team, out); // waiver.js: 웨이버 공시 → 다음 달 시작 때 결과
    cut.push(out.name);
  }
  while (team.players.length < MGR_RULES.squad) fill(mgrBest(Object.keys(MGR_SQUAD_SHAPE), (pos) => mgrShort1(team, pos)));
  return cut;
}

// ---------------------------------------------
// 5. 비시즌 끝: 시장 마감 → 드래프트 → 선수단 정리 → 해 넘김 → 새 시즌
// ---------------------------------------------
function mgrEndOffseason(mgr) {
  const S = mgr.season;
  const O = S.off;
  const my = mgrMy(mgr);
  const teams = mgrTeams(mgr);
  const news = mgrWaiverRun(mgr); // 새 시즌 보고서에 붙일 겨울 소식 (내 구단 것만). 웨이버 결과 먼저 (waiver.js)
  news.push(...mgrWinterTrain(mgr)); // winter.js: 교육리그, 마무리 캠프
  news.push(...mgrOfTrainWinter(mgr)); // outfield.js: 외야 전환 훈련도 캠프에서 한 칸

  // 안 잡은 내부 FA: 단장이 알아서 잡거나 시장으로
  if (my) {
    for (const p of my.players.filter((x) => x.faDue)) {
      const stay = Math.random() < (p.keepNo ? 0.2 : my.gm === "rebuild" && p.age >= 32 ? 0.25 : 0.55);
      if (stay) {
        mgrSignFA(p);
        news.push(`📝 ${p.name} FA 잔류 (${p.yrs}년)`);
      } else {
        p.faDue = false;
        p.keepNo = false;
        my.players.splice(my.players.indexOf(p), 1);
        mgr.fa.push({ p, from: my.name });
      }
    }
  }

  // 시장에 남은 FA: 다른 구단이 데려가거나 원소속 구단에 남음
  for (const f of [...mgr.fa].sort((a, b) => mgrOvr(b.p) - mgrOvr(a.p))) {
    const p = f.p;
    const ask = mgrAskSalary(p);
    const cands = teams.filter((t) => t !== my && t.name !== f.from && mgrPayroll(t) + ask <= t.budget && !(t.gm === "rebuild" && p.age >= 32));
    const to = cands.length && Math.random() < 0.7 ? pick(cands) : mgrTeamOf(mgr, f.from);
    mgrSignFA(p);
    p.lv = 1;
    p.mood = 55;
    to.players.push(p);
    if (my && f.from === my.name) {
      if (to === my) news.push(`📝 ${p.name}, 시장을 둘러보고 잔류 (${p.yrs}년)`);
      else {
        news.push(`💸 ${p.name}, ${mgrJ(mgrShort(to.name), "으로")} FA 이적`);
        const comp = mgrOvr(p) >= 62 ? mgrCompPick(to, p) : null;
        if (comp) {
          my.players.push(comp);
          news.push(`🔁 보상선수 ${comp.name} (${mgrPos(comp)}, 만 ${comp.age}세) 합류`);
        }
      }
    }
  }
  mgr.fa = [];

  news.push(...mgrMilWinter(mgr)); // develop.js: 현역 입대, 다른 구단 상무 지원

  // 2차 드래프트 (홀수 해), 그다음 신인 드래프트: 작년 순위 역순으로 11라운드
  const order = [...(S.final || MGR_KBO)].reverse();
  if (mgrDraft2Year(mgr)) news.push(...mgrDraft2(mgr, order));
  const picked = [];
  // 직접 지명으로 이미 뽑았으면 건너뜀 (draft-room.js). 지명권은 트레이드로 주인이 바뀌었을 수 있음
  for (let rd = 0; !O.dd && rd < MGR_RULES.draftRounds; rd++) {
    (rd === 0 ? mgrCapOrder(mgr, order) : order).forEach((name, i) => {
      const team = mgrTeamOf(mgr, mgrPickOwner(mgr, name, rd, mgr.year));
      const p = mgrRookie(mgr, team, rd, i, team === my && O.draft !== "direct" ? O.draft : "best");
      p.rk = mgr.year; // 올해 뽑은 신인은 바로 방출하지 않음
      team.players.push(p);
      if (team === my) picked.push(`${p.name} (${mgrPos(p)}, 만 ${p.age}세)`);
    });
  }
  if (picked.length) news.push(`🎓 신인 지명: ${picked.join(", ")}`);
  if (O.dsum) news.push(O.dsum);

  // 선수단 정리, 다른 구단 감독 교체
  for (const team of teams) {
    const cut = mgrTrim(mgr, team);
    if (team === my && cut.length) news.push(`✂️ 웨이버 공시 (정원 정리): ${cut.join(", ")}. 개막 전에 다른 구단이 데려갈 수도 있어요.`);
    for (const p of team.players) {
      p.slumpAsk = p.upAsk = false;
      p.cmp = p.useAsk = undefined;
      if (!p.sal) p.sal = mgrSalary(p);
    }
    const rank = S.final ? S.final.indexOf(team.name) + 1 : 5;
    if (team !== my && team.mgrName !== mgr.name && rank >= 8 && Math.random() < 0.35) {
      const coach = mgrCoachToBoss(mgr, team); // coach.js: 우리 수석코치를 감독으로 데려가기도 함
      if (coach) news.push(`😢 수석코치 ${mgrJ(coach, "이")} ${mgrShort(team.name)} 감독으로 떠났어요. 새 수석코치는 ${my.coaches.head.name}`);
      team.mgrName = coach || mgrNewBoss(mgr);
      team.mgrStyle = pick(Object.keys(MANAGER_STYLES));
      mgrMail(mgr, `${mgrShort(team.name)}, 새 감독에 ${team.mgrName}`, `지난해 ${rank}위에 그친 ${team.name}가 감독을 바꿨어요.`, "news");
    }
  }

  mgrAiExtend(mgr); // salary.js: 다른 구단 비FA 다년계약
  news.push(...mgrGmCapFit(mgr)); // salary.js: 내 구단 캡 넘으면 단장이 연봉 정리
  mgr.year++;
  mgr.age++;
  if (mgr.age >= MGR_RULES.retireAge) {
    // 정년: 화면에서 은퇴 버튼만 남김
    mgr.phase = "retire";
    mgrSetReport(mgr, "지도자 인생의 끝", [
      `만 ${mgr.age}세. 이제 유니폼을 벗을 때가 됐어요. 통산 ${mgr.career.w}승 ${mgr.career.l}패, 우승 ${mgr.career.titles}번.`,
    ]);
    return;
  }
  mgrNewSeason(mgr);
  if (mgr.report) {
    mgr.report.lines.push(...news);
    if (mgr.hiredFans) mgr.report.fans = mgr.hiredFans;
  }
  mgr.hiredFans = null;
}

// ---------------------------------------------
// 6. 결정 처리
// ---------------------------------------------
Object.assign(MGR_HANDLERS, {
  foreign(mgr, item, opt) {
    const my = mgrMy(mgr);
    const p = my && mgrFind(my, item.data.pid);
    if (!p) return null;
    if (opt === "keep") {
      let sal = mgrSalary(p);
      // 외국인 3명 합계 400만 달러 상한 (salary.js). 넘으면 깎아서 제시하고, 많이 깎이면 선수가 떠남
      const room = p.frn === 1 ? MGR_FRN_CAP.total - (mgrFrnTotal(my) - p.sal) : sal;
      if (sal > room) {
        if (room < sal * 0.85) {
          const text = mgrSwapForeign(mgr, my, p);
          return { title: "재계약 불발", text: `외국인 총액 상한(400만 달러) 때문에 ${fmtMoney(room)}밖에 못 불렀더니 떠났어요. ${text}`, tone: "bad" };
        }
        sal = Math.floor(room / 100) * 100;
      }
      p.sal = sal;
      p.mood = mgrClampStat(p.mood + 5);
      return { title: "재계약", text: `${mgrJ(p.name, "와")} 한 해 더 함께해요. 연봉 ${fmtMoney(p.sal)}.`, tone: "" };
    }
    const text = mgrSwapForeign(mgr, my, p);
    return { title: "외국인 교체", text, tone: "" };
  },

  draft(mgr, item, opt) {
    mgr.season.off.draft = opt;
    return { title: item.options.find((o) => o.id === opt).label, text: "", tone: "" };
  },

  draft2p(mgr, item, opt) {
    mgr.season.off.d2p = opt;
    const out = mgrDraft2Exposed(mgr, mgrMy(mgr), opt).slice(0, 4);
    return {
      title: `보호 명단: ${item.options.find((o) => o.id === opt).label}`,
      text: out.length ? `명단 밖 주요 선수: ${out.map((p) => `${p.name}(${mgrOvr(p)})`).join(", ")}` : "",
      tone: "",
    };
  },

  draft2(mgr, item, opt) {
    mgr.season.off.d2 = opt;
    return { title: `2차 드래프트: ${item.options.find((o) => o.id === opt).label}`, text: "", tone: "" };
  },
});
