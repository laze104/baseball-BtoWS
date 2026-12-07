// =============================================
// front.js : 프런트 (구단 제안과 계약, 경질, 단장 면담, 트레이드, 시즌 결산, 감독 은퇴)
// 감독은 선수를 직접 사 오지 못함. 단장에게 요청하고, 단장이 들어줄지는 신뢰도와 성향에 달림
// =============================================

// ---------------------------------------------
// 1. 구단 제안과 계약
// ---------------------------------------------

// 아직 어느 구단도 안 쓰는 새 감독 이름
function mgrNewBoss(mgr) {
  const used = new Set(mgrTeams(mgr).map((t) => t.mgrName));
  const pool = NEW_MANAGER_NAMES.filter((n) => !used.has(n) && n !== mgr.name);
  return pool.length ? pick(pool) : mgrFreshName();
}

// 감독 제안 만들기. first: 처음 감독이 될 때 (무조건 3곳, 꼭 하나를 골라야 함)
// 평판(rep)이 높을수록 강한 구단에서 연락이 옴
function mgrMakeOffers(mgr, first) {
  const S = mgr.season;
  const rankOf = (n) => (!first && S.final ? S.final.indexOf(n) + 1 : S.projRank[n]);
  const center = clamp(10.5 - mgr.rep * 1.5, 2, 9.5);
  const banned = mgr.lastFired ? mgr.lastTeam : "";
  const names = MGR_KBO.filter((n) => n !== banned)
    .map((n) => [n, Math.abs(rankOf(n) - center) + Math.random() * 2.5])
    .sort((a, b) => a[1] - b[1])
    .map((x) => x[0]);
  const count = first ? 3 : clamp(Math.round(mgr.rep / 2 + Math.random() * 1.5 - 0.3), 0, 3);
  const picks = names.slice(0, count);
  // 선수 시절 친정 구단 (2막)
  const home = mgr.legacy && mgr.legacy.team;
  if (home && MGR_KBO.includes(home) && home !== banned && !picks.includes(home) && (first || Math.random() < 0.4)) {
    if (picks.length >= 3) picks.pop();
    picks.unshift(home);
  }
  const offers = picks.map((team) => ({
    team,
    years: mgr.rep >= 4 ? 3 : pick([2, 2, 3]),
    sal: 20000 + mgr.rep * 6000 + randomInt(0, 4) * 1000,
  }));
  const options = offers.map((o, i) => {
    const t = mgrTeamOf(mgr, o.team);
    const info = MGR_TEAMS[o.team];
    return {
      id: `t${i}`,
      label: `${o.team} · ${o.years}년, 연봉 ${fmtMoney(o.sal)}`,
      detail: `단장 성향: ${MGR_GM_TYPES[t.gm].name} · ${first ? "전문가 예상" : "지난해"} ${rankOf(o.team)}위 · 연고지 ${info.home} · 팬 화력 ${"★".repeat(info.fans)}${o.team === home ? " · 선수 시절 친정" : ""}`,
    };
  });
  if (!first) options.push({ id: "wait", label: "해설위원으로 1년", detail: "올해는 마이크를 잡고 다음 기회를 기다려요" });
  const text = first
    ? "세 구단에서 감독 제안이 왔어요. 어느 구단의 지휘봉을 잡을까요? 강한 구단은 목표가 높고, 약한 구단은 시간이 필요해요."
    : offers.length
      ? "새 감독을 찾는 구단에서 연락이 왔어요."
      : "올겨울에는 감독 제안이 없어요. 한 해를 쉬면서 기회를 기다려요.";
  mgrAsk(mgr, "offer", first ? "감독 제안" : "새 구단 제안", text, options, { offers });
}

// 계약서에 사인. o: { team, years, sal }
function mgrHire(mgr, o) {
  const team = mgrTeamOf(mgr, o.team);
  team.mgrName = mgr.name;
  mgr.team = o.team;
  mgr.contract = { team: o.team, years: o.years, left: o.years, sal: o.sal };
  // 두 번째 구단부터는 평판에서 다시 시작
  if (mgr.hires) {
    mgr.trust = clamp(52 + mgr.rep * 2, 50, 70);
    mgr.fans = clamp(42 + mgr.rep * 3, 40, 70);
  }
  mgr.hires = (mgr.hires || 0) + 1;
  const home = mgr.legacy && mgr.legacy.team === o.team;
  if (home) mgr.fans = mgrClampStat(mgr.fans + (mgr.legacy.retiredNumber ? 18 : 12));
  for (const p of team.players) {
    p.mood = 55 + (p.mate ? 10 : 0);
    if (mgr.bg === "star") p.mood += 5;
    if (mgr.bg === "analyst" && p.age >= 32) p.mood -= 8; // 비선수 출신은 베테랑이 처음엔 잘 안 따름
    p.promise = 0;
    p.block = false;
  }
  mgrMail(
    mgr,
    `${o.team}, ${mgr.name} 감독 선임`,
    `${o.years}년 계약, 연봉 ${fmtMoney(o.sal)}.${home ? " 선수 시절을 보낸 친정으로 돌아왔어요. 팬들이 크게 반겨요." : ""}`,
    "front",
  );
  mgr.hiredFans = pickMany(MGR_FANS.hired, 2).map((t) => mgrFill(t, mgr)); // 첫 보고서에 붙일 팬 반응
}

// 구단을 떠남. why: mid(시즌 중 경질), end(시즌 뒤 경질), expire(재계약 불발), leave(스스로 떠남)
function mgrFire(mgr, why) {
  const my = mgrMy(mgr);
  if (!my) return;
  mgrChalFail(mgr, why); // challenge.js
  if (why === "mid") mgrRecordSeason(mgr, my, mgrRank(mgr, my.name), "시즌 중 경질");
  const fired = why === "mid" || why === "end";
  mgr.lastTeam = my.name;
  mgr.lastFired = fired;
  if (fired) {
    mgr.career.fired++;
    mgr.rep = clamp(mgr.rep - 1, 0, 8);
  }
  my.mgrName = mgrNewBoss(mgr);
  my.mgrStyle = pick(Object.keys(MANAGER_STYLES));
  mgr.team = null;
  mgr.contract = null;
  mgr.queue = [];
  const text = {
    mid: `${my.name} 구단이 성적 부진의 책임을 물어 시즌 도중 계약을 해지했어요. 남은 연봉은 그대로 받아요.`,
    end: `시즌이 끝난 뒤 ${my.name} 구단이 계약 해지를 통보했어요.`,
    expire: `${my.name} 구단이 재계약을 하지 않기로 했어요. 계약이 끝나 팀을 떠나요.`,
    leave: `재계약 제안을 거절하고 ${my.name} 유니폼을 벗었어요.`,
  }[why];
  mgrMail(mgr, fired ? `${mgrShort(my.name)}, ${mgr.name} 감독 경질` : `${mgr.name} 감독, ${mgrShort(my.name)} 떠난다`, text, "front");
  if (mgr.report) {
    mgr.report.lines.push(`📢 ${text}`);
    if (fired) mgr.report.fans = pickMany(MGR_FANS.fired, 3).map((t) => mgrFill(t, mgr));
  }
}

// ---------------------------------------------
// 2. 올스타 휴식기 단장 면담
// ---------------------------------------------
function mgrBreakTalk(mgr) {
  const my = mgrMy(mgr);
  const me = mgrStandings(mgr).find((t) => t.name === my.name);
  const goal = MGR_GOALS[mgr.season.goal];
  const options = [
    { id: "buy", label: "즉시 전력감을 구해 달라고 한다", detail: "유망주를 내주고 베테랑을 받는 트레이드를 단장이 찾아봐요" },
    { id: "sell", label: "베테랑을 팔고 유망주를 받자고 한다", detail: "올해보다 내년 이후를 보는 선택이에요" },
    { id: "stay", label: "지금 선수단으로 끝까지 간다", detail: "선수들이 감독의 믿음을 알아요" },
  ];
  if (my.players.some((p) => p.frn === 1))
    options.splice(2, 0, {
      id: "foreign",
      label: "외국인 선수 교체를 요청한다",
      detail: "제일 부진한 외국인 선수를 바꿔요. 새 선수가 더 낫다는 보장은 없어요",
    });
  mgrAsk(
    mgr,
    "gmtalk",
    "올스타 휴식기 단장 면담",
    `단장: "전반기 ${me.w}승 ${me.l}패, ${me.rank}위입니다. 올해 목표는 ${goal.name}이고요. 후반기에 뭐가 필요합니까?"`,
    options,
    {},
  );
}

// 외국인 시장: 단장이 후보 몇 명을 보고 고름. 시즌 중엔 남은 선수가 적어서 평균이 조금 낮음 (대체 외국인 구인난)
// 내보낸 외국인은 후보에서 뺌 (mgr.frnGone: { n 이름, y 해, t 구단 }). 방출한 선수가 다음 해 바로 돌아오던 버그 수정
//   keepY: 리그 전체에서 올해·작년 방출 선수 뺌 / ownY: 내보낸 구단은 4년 동안 다시 안 데려감
const MGR_FRN_MARKET = { cands: 3, mid: -2, eye: 3, keepY: 1, ownY: 4, cut: 0.85 };
function mgrFrnGone(mgr, team) {
  mgr.frnGone = (mgr.frnGone || []).filter((g) => g.y >= mgr.year - MGR_FRN_MARKET.ownY);
  return mgr.frnGone.filter((g) => g.y >= mgr.year - MGR_FRN_MARKET.keepY || g.t === team.name).map((g) => g.n);
}

// 후보 한 명. 실제 선수부터 (core/real.js): KBO를 거쳐 간 외국인, 아시아쿼터는 NPB 30대도
function mgrFrnCand(mgr, old, taken, mid) {
  const r = realForeign(old.frn, mgr.year, old.bat, old.pos, taken);
  const age = r ? mgr.year - r.born : randomInt(25, 32);
  const ovr = (r ? r.ovr - Math.max(0, age - 32) * 1.5 + gauss() * 2 : (old.frn === 2 ? 61 : 68) + gauss() * 4.5) + (mid ? MGR_FRN_MARKET.mid : 0);
  let name = r ? r.name : "";
  for (let i = 0; !r && i < 20 && (!name || taken.has(name)); i++) name = mgrRandomName(mgr, old.frn); // 가상 이름도 겹치지 않게
  const p = mgrNewPlayer(mgr, { pos: r ? REAL_POS[r.pos] || r.pos : old.pos, ovr, age, lv: 1, frn: old.frn, name });
  if (r) p.real = 1;
  // 새로 온 외국인: 첫 계약 100만 달러 상한. 시즌 중에 오면 남은 달만큼만 (salary.js)
  p.frnNew = 1;
  p.sal = mgrSalary(p);
  if (mid) p.sal = Math.max(MGR_RULES.minSalary, Math.round((p.sal * (6 - mgr.season.mi)) / 600) * 100);
  taken.add(p.name);
  return p;
}

// 외국인 선수를 새 선수로 바꿈. 바꾼 내용을 글로 돌려줌
// 단장: 후보 셋 중 400만 달러 총액 안에 들어오는 제일 나은 선수 (눈대중 오차 있음). 넘으면 85%까지 깎아서 부름
function mgrSwapForeign(mgr, team, old) {
  const S = mgr.season;
  const mid = !!S && ["season", "break"].includes(mgr.phase);
  const taken = new Set([...mgrTeams(mgr).flatMap((t) => t.players.map((p) => p.name)), ...mgrFrnGone(mgr, team)]);
  // 총액에는 남은 외국인 연봉 + 시즌 중이면 나간 선수한테 이미 준 몫까지 들어감
  const paid = mid ? Math.round((old.sal * S.mi) / 6) : 0;
  const tmp = mgrFrnTmpOf(team, old); // 부상 대체로 와 있던 선수도 같이 나감 (frn-temp.js)
  if (tmp) mgrFrnTmpLeave(mgr, team, tmp);
  const room = old.frn === 1 ? MGR_FRN_CAP.total - (mgrFrnTotal(team) - old.sal) - paid : Infinity;
  const cands = [];
  for (let i = 0; i < MGR_FRN_MARKET.cands; i++) cands.push(mgrFrnCand(mgr, old, taken, mid));
  const fit = cands.filter((p) => p.sal * MGR_FRN_MARKET.cut <= room);
  const seen = new Map(fit.map((p) => [p, mgrOvr(p) + gauss() * MGR_FRN_MARKET.eye]));
  const fresh = fit.length ? mgrBest(fit, (p) => seen.get(p)) : mgrBest(cands, (p) => -p.sal);
  if (fresh.sal > room) fresh.sal = Math.max(MGR_RULES.minSalary, Math.floor(room / 100) * 100);
  mgr.frnGone.push({ n: old.name, y: mgr.year, t: team.name });
  team.players.splice(team.players.indexOf(old), 1, fresh);
  for (const slot of team.lineup) if (slot.id === old.id) slot.id = fresh.id;
  team.rot = team.rot.map((id) => (id === old.id ? fresh.id : id));
  if (team.closer === old.id) team.closer = fresh.id;
  team.setup = team.setup.map((id) => (id === old.id ? fresh.id : id));
  if (team.roles && team.roles[old.id]) team.roles[fresh.id] = team.roles[old.id];
  const pay = `연봉 ${fmtMoney(fresh.sal)}${mid ? `, 남은 ${6 - S.mi}달치` : ""}`;
  return `${mgrJ(old.name, "을")} 내보내고 ${mgrJ(fresh.name, "을")} 데려왔어요. (${mgrPos(fresh)}, 만 ${fresh.age}세, ${pay}) 단장이 후보 ${cands.length}명을 보고 골랐어요.`;
}

// 시즌 중 외국인 교체 (KBO 규정: 한 시즌 2번까지, 8월 15일 등록 마감. 그 뒤에 오면 가을야구 못 뜀)
// 게임에선 8월 경기를 치르기 전까지. 단장이 성적을 보고 정함
const MGR_FRN_SWAP = { max: 2, lastMi: 4 };
const mgrFrnMax = (S) => MGR_FRN_SWAP.max + (S.fbonus || 0); // 단장 선물(stages.js)로 한 번 더
function mgrForeignWindow(mgr) {
  const S = mgr.season;
  if (!mgr.team) return "맡은 구단이 없어요.";
  if (mgr.phase === "offseason") return "비시즌에는 재계약 여부를 따로 물어봐요.";
  if (!["camp", "season", "break"].includes(mgr.phase)) return "지금은 외국인 선수를 바꿀 수 없어요.";
  if (mgr.phase === "season" && (S.mi > MGR_FRN_SWAP.lastMi || (S.mi === MGR_FRN_SWAP.lastMi && S.played))) return "8월 15일 외국인 등록 마감이 지났어요.";
  if ((S.fswap || 0) >= mgrFrnMax(S)) return `올 시즌 외국인 교체 ${mgrFrnMax(S)}번을 다 썼어요.`;
  return "";
}
function mgrRequestForeign(mgr, pid) {
  const err = mgrForeignWindow(mgr);
  if (err) return { ok: false, text: err };
  const S = mgr.season;
  const my = mgrMy(mgr);
  const p = mgrFind(my, pid);
  if (!p || !p.frn) return { ok: false, text: "외국인 선수가 아니에요." };
  if (p.tmp) return { ok: false, text: "부상 대체 선수는 원래 선수가 돌아오면 같이 정해요." };
  if ((S.fask || []).includes(p.id)) return { ok: false, text: "이번 시즌엔 이미 단장이 한 번 거절한 선수예요." };
  // 성적이 나쁠수록, 단장이 감독을 믿을수록 잘 들어줌. 캠프 땐 기록이 없어서 능력만 봄
  const l = p.line;
  const war = l ? l.WAR || 0 : 0;
  const games = l ? l.G || 0 : 0;
  const pace = games >= 10 ? war / Math.max(1, S.mi) : null; // 한 달에 WAR 얼마
  const bad = pace === null ? (mgrOvr(p) < (p.frn === 2 ? 58 : 64) ? 0.25 : 0) : pace < 0 ? 0.45 : pace < 0.3 ? 0.3 : pace < 0.6 ? 0.1 : -0.25;
  const chance = clamp(0.2 + bad + (mgr.trust - 50) / 200 + (p.inj >= 6 ? 0.3 : 0), 0.05, 0.92);
  if (Math.random() >= chance) {
    S.fask = [...(S.fask || []), p.id];
    return {
      ok: false,
      text:
        pace !== null && pace >= 0.6
          ? `단장: "${p.name}는 잘하고 있는데요? 바꿀 이유가 없습니다."`
          : `단장: "${mgrJ(p.name, "은")} 조금 더 지켜봅시다. 새로 데려온다고 낫다는 보장도 없고요."`,
    };
  }
  S.fswap = (S.fswap || 0) + 1;
  const text = mgrSwapForeign(mgr, my, p);
  if (mgr.auto) mgrAutoRoster(mgr, my);
  mgrFixLineup(my);
  mgrMail(mgr, `[단장실] 외국인 교체 승인 (${S.fswap}/${mgrFrnMax(S)})`, text, "front");
  return { ok: true, text: `${text} 올 시즌 교체 ${S.fswap}/${mgrFrnMax(S)}번.` };
}

// ---------------------------------------------
// 3. 트레이드
// ---------------------------------------------

// 트레이드 시장에서 보는 선수 가치 (젊고 잘할수록 비쌈. 다른 구단도 유망주 가능성을 봄)
function mgrValue(p) {
  const ovr = mgrOvr(p);
  const ageK = p.age <= 24 ? 1.2 : p.age <= 29 ? 1.1 : p.age <= 32 ? 0.9 : p.age <= 35 ? 0.6 : 0.35;
  return Math.pow(Math.max(1, ovr - 42), 1.7) * ageK + Math.max(0, p.pot - ovr) * (p.age <= 25 ? 6 : 0);
}

// 트레이드 제안 하나를 결정 대기열에 올림. 상대를 못 찾으면 false
// pid: 내줄 선수가 정해져 있을 때 / mode: buy(베테랑 받기), sell(유망주 받기), 없으면 다른 구단이 먼저 제안
function mgrTradeOffer(mgr, pid, mode) {
  const my = mgrMy(mgr);
  if (!my) return false;
  const free = (p) => !p.frn && !p.il;
  let give = pid ? mgrFind(my, pid) : null;
  if (give && !free(give)) return false; // 외국인·부상자는 트레이드 시장에 못 내놓음
  if (!give) {
    const mine = my.players.filter(free).sort((a, b) => mgrValue(b) - mgrValue(a));
    let cands;
    if (mode === "buy") cands = mine.filter((p) => p.age <= 24 && p.lv === 2).slice(0, 3);
    else if (mode === "sell") cands = mine.filter((p) => p.age >= 30 && mgrOvr(p) >= 58).slice(0, 3);
    else cands = mine.slice(5, 25);
    if (!cands.length) return false;
    give = pick(cands);
  }
  const v = mgrValue(give);
  let get = null;
  let from = null;
  for (const t of shuffle(mgrTeams(mgr).filter((x) => x !== my))) {
    const pool = t.players.filter(free).filter((q) => {
      const r = mgrValue(q) / v;
      if (mode === "buy") return q.age >= 28 && mgrOvr(q) >= 59 && r >= 0.55 && r <= 1.05;
      if (mode === "sell") return q.age <= 24 && r >= 0.7 && r <= 1.2;
      return r >= (pid ? 0.65 : 0.8) && r <= (pid ? 1 : 1.15) && q.pos !== give.pos;
    });
    if (!pool.length) continue;
    get = pick(pool);
    from = t;
    break;
  }
  if (!get) return false;
  const lead = pid || mode ? `단장이 ${mgrJ(mgrShort(from.name), "와")} 맞춘 카드예요.` : `${from.name}에서 먼저 연락이 왔어요.`;
  mgrAsk(
    mgr,
    "trade",
    `트레이드 제안: ${mgrShort(from.name)}`,
    `${lead} 우리가 내줄 선수는 ${mgrCard(mgr, give, true)}. 받을 선수는 ${mgrCard(mgr, get, false)}. 다른 구단 선수의 능력은 스카우트가 본 범위예요.`,
    [
      { id: "yes", label: "받아들인다", detail: `${give.name} ↔ ${get.name}` },
      { id: "no", label: "거절한다", detail: "" },
    ],
    { give: give.id, team: from.name, get: get.id },
  );
  return true;
}

// 선수 맞바꾸기 (a 구단의 pa ↔ b 구단의 pb). 1군·2군 자리는 서로 물려받음
function mgrSwap(mgr, a, pa, b, pb) {
  a.players.splice(a.players.indexOf(pa), 1, pb);
  b.players.splice(b.players.indexOf(pb), 1, pa);
  [pa.lv, pb.lv] = [pb.lv, pa.lv];
  for (const p of [pa, pb]) {
    p.mood = 55;
    p.promise = 0;
    p.block = false;
    p.down = undefined;
    p.mate = false;
  }
  for (const t of [a, b]) {
    if (t.name === mgr.team) mgrFixLineup(t);
    else {
      mgrAutoRoster(mgr, t);
      mgrCoachLineup(t);
    }
  }
}

// ---------------------------------------------
// 4. 시즌 결산
// ---------------------------------------------

// 리그 타이틀 수상자 { mvp, avg, hr, win, sv } (각각 { p, t } 또는 null)
function mgrLeaders(mgr) {
  const all = [];
  for (const t of mgrTeams(mgr)) for (const p of t.players) if (p.line) all.push({ p, t });
  const top = (filter, score) => {
    const list = all.filter(filter);
    return list.length ? mgrBest(list, score) : null;
  };
  return {
    mvp: top(
      () => true,
      (x) => x.p.line.WAR,
    ),
    avg: top(
      (x) => x.p.bat && x.p.line.PA >= MGR_RULES.games * 3.1,
      (x) => x.p.line.AVG,
    ),
    hr: top(
      (x) => x.p.bat,
      (x) => x.p.line.HR,
    ),
    win: top(
      (x) => !x.p.bat,
      (x) => x.p.line.W,
    ),
    sv: top(
      (x) => !x.p.bat,
      (x) => x.p.line.SV,
    ),
  };
}

// 한 시즌을 감독 통산 기록에 남김
function mgrRecordSeason(mgr, team, rank, result, extra) {
  const c = mgr.career;
  c.w += team.w;
  c.l += team.l;
  c.seasons++;
  mgr.history.push({ year: mgr.year, team: team.name, w: team.w, l: team.l, rank, result, ...(extra || {}) });
}

function mgrSeasonReview(mgr) {
  const S = mgr.season;
  const my = mgrMy(mgr);
  mgr.phase = "review";
  const L = mgrLeaders(mgr);
  const tag = (x) => `${x.p.name}(${mgrShort(x.t.name)})`;
  const awards = [];
  if (L.mvp) awards.push(`🏅 정규시즌 MVP: ${tag(L.mvp)}`);
  const kings = [];
  if (L.avg) kings.push(`타격왕 ${tag(L.avg)} ${fmtRate(L.avg.p.line.AVG)}`);
  if (L.hr) kings.push(`홈런왕 ${tag(L.hr)} ${L.hr.p.line.HR}개`);
  if (L.win) kings.push(`다승왕 ${tag(L.win)} ${L.win.p.line.W}승`);
  if (L.sv) kings.push(`세이브왕 ${tag(L.sv)} ${L.sv.p.line.SV}개`);
  if (kings.length) awards.push(`👑 ${kings.join(" · ")}`);
  const post = mgr.report && mgr.report.title.includes("가을야구") ? mgr.report.lines : [];
  mgrPaperReview(mgr, L); // paper.js
  mgrPunditReview(mgr); // pundit.js: 해설위원 순위 예측 성적표

  // 맡은 구단 없이 지켜본 해
  if (!my) {
    if (!mgr.history.some((h) => h.year === mgr.year)) mgr.history.push({ year: mgr.year, team: "", result: "야인" });
    mgrSetReport(mgr, `${mgr.year} 시즌 결산`, ["밖에서 한 시즌을 지켜봤어요.", ...post, ...awards]);
    return;
  }

  const rank = S.final.indexOf(my.name) + 1;
  const champ = S.champ === my.name;
  const ks = champ || S.runner === my.name;
  const result = S.post.mine || (rank <= 5 ? "가을야구 진출" : `정규시즌 ${rank}위`);
  const pct = my.w / Math.max(1, my.w + my.l);
  // 목표 달성 정도: 2 넘김, 1 달성, 0 미달, -1 크게 미달
  let lv;
  if (S.goal === "title") lv = champ ? 2 : ks ? 1 : rank <= 5 ? 0 : -1;
  else if (S.goal === "post") lv = ks ? 2 : rank <= 5 ? 1 : rank <= 7 ? 0 : -1;
  else if (S.goal === "mid") lv = rank <= 5 ? 2 : rank <= 6 || pct >= 0.48 ? 1 : rank <= 8 ? 0 : -1;
  else lv = rank <= 6 ? 2 : rank <= 9 ? 1 : 0;
  let dt = [-20, -11, 6, 15][lv + 1] + (champ ? 10 : 0);
  const df = [-15, -8, 5, 12][lv + 1] + (champ ? 15 : ks ? 5 : 0);
  // 리빌딩 단장은 젊은 선수를 얼마나 썼는지도 봄
  const young = [...my.lineup.map((s) => s.id), ...my.rot].map((id) => mgrFind(my, id)).filter((p) => p && p.age <= 24).length;
  if (my.gm === "rebuild" && young >= 3) dt += 5;
  mgr.trust = mgrClampStat(mgr.trust + dt);
  mgr.fans = mgrClampStat(mgr.fans + df);

  const c = mgr.career;
  mgrRecordSeason(mgr, my, rank, result, { goal: MGR_GOALS[S.goal].name, met: lv >= 1 });
  if (rank <= 5) c.post++;
  if (champ) c.titles++;
  mgr.rep = clamp(mgr.rep + (champ ? 2 : ks || lv === 2 ? 1 : lv === -1 ? -1 : 0), 0, 8);
  const best = champ || (lv === 2 && rank <= 2);
  if (best) c.awards.push(`${mgr.year} KBO 감독상`);
  for (const key of ["mvp", "avg", "hr", "win", "sv"]) {
    const x = L[key];
    if (x && x.t === my) x.p.mood = mgrClampStat(x.p.mood + 8);
  }

  const con = mgr.contract;
  con.left--;
  c.earn = (c.earn || 0) + con.sal;
  const lines = [
    `📊 ${my.w}승 ${my.l}패, 정규시즌 ${rank}위${result.startsWith("정규시즌") ? "" : ` · ${result}`}`,
    `🎯 구단 목표 (${MGR_GOALS[S.goal].name}): ${["크게 못 미침", "미달", "달성", "초과 달성"][lv + 1]}`,
    `🏢 단장 신뢰도 ${mgr.trust} (${dt >= 0 ? "+" : ""}${dt}) · 📣 팬심 ${mgr.fans} (${df >= 0 ? "+" : ""}${df})`,
    ...post,
    ...awards,
  ];
  if (best) lines.push(`🎖️ ${mgr.name} 감독, KBO 감독상 수상`);
  if (my.gm === "rebuild" && young >= 3) lines.push("🌱 단장이 젊은 선수 기용을 높게 평가했어요.");
  const rival = mgr.rivalTeam && mgrTeamOf(mgr, mgr.rivalTeam);
  if (rival && rival !== my && rival.mgrName === mgr.legacy.rivalName)
    lines.push(`⚔️ 선수 시절 라이벌 ${rival.mgrName} 감독의 ${mgrShort(rival.name)}: ${S.final.indexOf(rival.name) + 1}위`);
  lines.push(con.left > 0 ? `📝 계약 ${con.left}년 남음` : "📝 계약이 끝났어요.");
  lines.push(...mgrMediaDayCheck(mgr, rank, champ)); // paper.js
  const fans = pickMany(MGR_FANS[champ ? "champ" : lv >= 1 ? "good" : "bad"], 3).map((t) => mgrFill(t, mgr, { pct: fmtRate(pct) }));
  mgrSetReport(mgr, `${mgr.year} 시즌 결산`, lines, { fans });
  mgrMail(mgr, `${mgr.year} 시즌 결산: ${result}`, lines.slice(0, 3).join("\n"), "front");

  mgrChalSeason(mgr, { rank, result, champ, ks, pct }); // challenge.js: 도전 시나리오 판정 (경질 전에)

  // 거취
  if (mgr.trust < 22 || (lv === -1 && mgr.trust < 34)) mgrFire(mgr, "end");
  else if (con.left <= 0) {
    if (mgr.trust < 50) mgrFire(mgr, "expire");
    else {
      const years = mgr.trust >= 75 ? 3 : 2;
      const sal = Math.round((con.sal * (1.1 + lv * 0.1 + (champ ? 0.2 : 0))) / 1000) * 1000;
      mgrAsk(
        mgr,
        "renew",
        "재계약 제안",
        `단장: "계약이 끝났습니다. ${years}년 더 같이 갑시다." 연봉 ${fmtMoney(sal)} (지금 ${fmtMoney(con.sal)}).`,
        [
          { id: "yes", label: "재계약한다", detail: `${years}년, 연봉 ${fmtMoney(sal)}` },
          { id: "no", label: "팀을 떠난다", detail: "비시즌에 다른 구단 제안을 기다려요" },
        ],
        { years, sal },
      );
    }
  }
}

// ---------------------------------------------
// 5. 감독 은퇴: 기록을 명예의 전당 칸에 남기고 저장을 지움
// ---------------------------------------------
const mgrLoadHall = () => loadJSON(MGR_HALL_KEY, []);

function mgrRetire(mgr) {
  const c = mgr.career;
  const entry = {
    name: mgr.name,
    bg: mgr.legacy ? "선수 출신 (인생 2막)" : MGR_BACKGROUNDS[mgr.bg].name,
    to: mgr.year,
    age: mgr.age,
    w: c.w,
    l: c.l,
    seasons: c.seasons,
    titles: c.titles,
    post: c.post,
    fired: c.fired,
    awards: c.awards,
    history: mgr.history,
  };
  const hall = mgrLoadHall();
  hall.push(entry);
  hall.sort((a, b) => b.titles - a.titles || b.w - a.w);
  saveJSON(MGR_HALL_KEY, hall.slice(0, 30));
  try {
    localStorage.removeItem(MGR_KEY);
  } catch {
    // 저장소를 못 쓰는 환경이면 그냥 넘어감
  }
  return entry;
}

// ---------------------------------------------
// 6. 결정 처리 (people.js MGR_HANDLERS 에 이어 붙임)
// ---------------------------------------------
Object.assign(MGR_HANDLERS, {
  offer(mgr, item, opt) {
    if (opt === "wait") {
      if (mgr.phase === "offers") mgrNewSeason(mgr);
      return { title: "해설위원", text: "올해는 중계석에서 야구를 봐요. 내년 겨울에 다시 제안을 기다려요.", tone: "" };
    }
    const o = item.data.offers[Number(opt.slice(1))];
    mgrHire(mgr, o);
    if (mgr.phase === "offers") {
      mgrNewSeason(mgr);
      if (mgr.report) mgr.report.fans = mgr.hiredFans;
      mgr.hiredFans = null;
    } else mgrOffseasonAsks(mgr); // offseason.js: 비시즌 도중에 부임하면 남은 겨울 일을 이어서 함
    return { title: `${mgrShort(o.team)} 감독 부임`, text: `${o.team}와 ${o.years}년 계약을 맺었어요.`, tone: "good" };
  },

  gmtalk(mgr, item, opt) {
    const my = mgrMy(mgr);
    if (opt === "stay") {
      for (const p of my.players) p.mood = mgrClampStat(p.mood + 3);
      return { title: "현 전력 유지", text: '단장: "알겠습니다. 감독님을 믿겠습니다." 선수단에도 이야기가 전해졌어요.', tone: "" };
    }
    if (opt === "foreign") {
      const olds = my.players.filter((p) => p.frn === 1);
      const old = mgrBest(olds, (p) => (p.il ? 5 : 0) - (p.line ? p.line.WAR : 0));
      if (Math.random() >= 0.35 + mgr.trust / 200) {
        mgr.trust = mgrClampStat(mgr.trust - 1);
        return { title: "교체 거절", text: '단장: "대체 선수 시장에 마땅한 선수가 없습니다. 지금 선수로 갑시다."', tone: "bad" };
      }
      const text = mgrSwapForeign(mgr, my, old);
      // 다친 선수 대신 온 새 외국인은 바로 1군이라 엔트리가 넘칠 수 있음 → 넘치면 코치가 말소 (v1.15b)
      if (mgr.auto || mgrActive(my).length > mgrActiveLimit(mgr)) mgrAutoRoster(mgr, my);
      mgrFixLineup(my);
      return { title: "외국인 교체", text: `단장이 움직였어요. ${text}`, tone: "good" };
    }
    const buy = opt === "buy";
    const no = buy ? my.gm === "rebuild" : my.gm === "win";
    if (Math.random() >= (no ? 0.15 : 0.35 + mgr.trust / 200)) {
      mgr.trust = mgrClampStat(mgr.trust - 1);
      return {
        title: "요청 거절",
        text: buy ? '단장: "유망주는 못 내줍니다. 구단의 미래입니다."' : '단장: "올해를 포기하자는 말씀입니까? 그건 안 됩니다."',
        tone: "bad",
      };
    }
    const found = mgrTradeOffer(mgr, null, opt);
    return found
      ? { title: "단장이 움직임", text: "단장이 카드를 맞춰 왔어요. 아래 트레이드 제안을 확인해 주세요.", tone: "" }
      : { title: "카드 불발", text: "단장이 여러 구단에 전화를 돌렸지만 맞는 카드가 없었어요.", tone: "" };
  },

  trade(mgr, item, opt) {
    const my = mgrMy(mgr);
    const from = mgrTeamOf(mgr, item.data.team);
    const give = my && mgrFind(my, item.data.give);
    const get = from && mgrFind(from, item.data.get);
    if (!give || !get) return { title: "무산", text: "그사이 선수단 사정이 바뀌어 트레이드가 없던 일이 됐어요.", tone: "" };
    if (opt === "no") {
      if (give.block) give.mood = mgrClampStat(give.mood - 6);
      return { title: "거절", text: "트레이드 제안을 거절했어요.", tone: "" };
    }
    const star = my.players.filter((p) => mgrOvr(p) > mgrOvr(give)).length < 3;
    if (star) mgr.fans = mgrClampStat(mgr.fans - 3);
    mgrSwap(mgr, my, give, from, get);
    mgrTradeLog(mgr, my, [give.name], from, [get.name]); // trade.js
    return {
      title: "트레이드 성사",
      text: `${mgrJ(give.name, "이")} ${mgrJ(mgrShort(from.name), "으로")} 가고, ${mgrJ(get.name, "이")} 왔어요.${star ? " 팀의 간판을 내줬다는 팬들의 원성이 있어요." : ""}`,
      tone: "good",
    };
  },

  renew(mgr, item, opt) {
    const my = mgrMy(mgr);
    if (opt === "no") {
      mgrFire(mgr, "leave");
      return { title: "결별", text: "박수 받을 때 떠나기로 했어요.", tone: "" };
    }
    mgr.contract = { team: my.name, years: item.data.years, left: item.data.years, sal: item.data.sal };
    return { title: "재계약", text: `${my.name}와 ${item.data.years}년 더 함께해요. 연봉 ${fmtMoney(item.data.sal)}.`, tone: "good" };
  },
});
