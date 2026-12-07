// =============================================
// trade.js : 감독이 먼저 거는 트레이드 (트레이드 탭), 다른 구단끼리 트레이드, 트레이드 기록
// 내 구단 단장이 먼저 보고 → 상대 구단 단장이 받거나, 역제안하거나, 거절함
// 상대 단장은 잠재력까지 보고 값을 매김. 감독 눈에는 능력 숫자와 나이만 보임
// =============================================

const MGR_TRADE = { max: 3, deadline: 3, keep: 30, tries: 3, cash: [0, 10000, 30000, 50000, 100000], ret: [0, 25, 50], cashK: 15 };
// cash: 현금 얹기 (만원, 최대 10억) / ret: 내가 내주는 선수 연봉 중 우리가 남은 시즌 대신 내 주는 % / cashK: 1억 = 선수 가치 15쯤 // 한쪽 최대 3명 / 7월(mi 3)까지 / 기록 30건 / 구단마다 기간당 제안 3번

// 트레이드 시장에 나올 수 없는 선수: 외국인, 부상자 명단, FA 자격 협상 중
const mgrTradable = (p) => !p.frn && !p.il && !p.faDue;

// 지금 트레이드가 되는지 { open, text }
// KBO 트레이드 마감은 7월 31일. 비시즌·캠프·올스타 휴식기·7월까지는 됨
function mgrTradeOpen(mgr) {
  const S = mgr.season;
  if (!mgr.team) return { open: false, text: "맡은 구단이 없어요." };
  if (["offseason", "camp", "break"].includes(mgr.phase)) return { open: true, text: "" };
  if (mgr.phase === "season") {
    if (S.played) return { open: false, text: "이번 달 경기를 다 치른 뒤에 할 수 있어요." };
    if (S.mi <= MGR_TRADE.deadline) return { open: true, text: "" };
    return { open: false, text: "7월 31일 트레이드 마감이 지났어요. 시즌이 끝난 뒤 비시즌에 다시 열려요." };
  }
  if (mgr.phase === "post") return { open: false, text: "가을야구 중에는 트레이드를 할 수 없어요." };
  return { open: false, text: "비시즌이 열리면 트레이드를 할 수 있어요." };
}

// 기간 이름 (구단마다 기간당 MGR_TRADE.tries 번까지 거절당해도 다시 제안할 수 있음)
function mgrTradeKey(mgr) {
  if (mgr.phase === "offseason") return `off${mgr.year}`;
  if (mgr.phase === "camp") return `camp${mgr.year}`;
  return `${mgr.year}-${mgr.season.mi}`;
}

// 이번 기간에 그 구단한테 거절당한 횟수 (S.tq.n). 예전 저장의 teams 목록은 다 쓴 걸로 봄
function mgrTradeTries(mgr, name) {
  const S = mgr.season;
  if (!S.tq || S.tq.key !== mgrTradeKey(mgr)) return 0;
  if (S.tq.n) return S.tq.n[name] || 0;
  return (S.tq.teams || []).includes(name) ? MGR_TRADE.tries : 0;
}
// 더는 안 받아 주는 구단인지
const mgrTradeAsked = (mgr, name) => mgrTradeTries(mgr, name) >= MGR_TRADE.tries;

function mgrTradeMark(mgr, name) {
  const S = mgr.season;
  const key = mgrTradeKey(mgr);
  if (!S.tq || S.tq.key !== key || !S.tq.n) S.tq = { key, n: {} };
  S.tq.n[name] = (S.tq.n[name] || 0) + 1;
}

// 그 구단이 보는 선수 가치. incoming: 받아 오는 선수 (자리가 모자라면 더 쳐 줌)
function mgrTradeWorth(team, p, incoming) {
  let v = mgrValue(p);
  const ovr = mgrOvr(p);
  if (team.gm === "rebuild") {
    if (p.age <= 25) v *= 1.25;
    else if (p.age >= 31) v *= 0.7;
  } else if (team.gm === "win") {
    if (p.age >= 27 && ovr >= 60) v *= 1.15;
    else if (p.age <= 23) v *= 0.85;
  }
  if (incoming) {
    const need = mgrShort1(team, p.pos); // offseason.js: 알맞은 인원보다 모자란 수
    if (need > 0) v *= 1.15;
    else if (need < -1) v *= 0.85;
  }
  if (p.fa && p.yrs >= 2 && p.age >= 32) v *= 0.85; // 나이 많은 FA 장기 계약은 부담
  return v;
}

// 여러 명 묶음 가치: 제일 좋은 선수가 거의 전부. 2·3번째는 조금씩만 더해짐 (잔챙이 셋 ≠ 주전 하나)
function mgrPackage(values) {
  return [...values].sort((a, b) => b - a).reduce((s, v, i) => s + v * [1, 0.7, 0.5][i], 0);
}

// 감독 눈에 보이는 값 (능력 숫자와 나이만. 스카우트 메모에 씀)
function mgrSeenValue(mgr, p, own) {
  const ovr = own ? mgrOvr(p) : Number(mgrSeen(mgr, p, false).split("~")[0]) + mgr.scout / 2;
  const ageK = p.age <= 24 ? 1.2 : p.age <= 29 ? 1.1 : p.age <= 32 ? 0.9 : p.age <= 35 ? 0.6 : 0.35;
  return Math.pow(Math.max(1, ovr - 42), 1.7) * ageK;
}

// 스카우트 메모 (겉으로 보이는 것만 보고 하는 말)
function mgrTradeHint(mgr, gets, gives) {
  if (!gets.length || !gives.length) return "";
  const a = mgrPackage(gets.map((p) => mgrSeenValue(mgr, p, false)));
  const b = mgrPackage(gives.map((p) => mgrSeenValue(mgr, p, true)));
  const r = b / Math.max(1, a);
  if (r < 0.7) return "겉으로 보기엔 우리가 한참 덜 주는 카드예요. 상대가 받아 줄지 모르겠어요.";
  if (r < 0.95) return "우리가 조금 덜 주는 카드예요. 상대가 하나 더 달라고 할 수도 있어요.";
  if (r <= 1.25) return "겉으로 보기엔 비슷한 카드예요. 상대가 어린 선수를 얼마나 높게 보는지가 변수예요.";
  return "우리가 더 주는 카드예요. 성사는 쉽겠지만 손해일 수 있어요.";
}

// 자리별 인원이 최소 인원 밑으로 내려가는지. 모자라는 자리 이름 (없으면 "")
function mgrTradeHole(team, outs, ins) {
  for (const pos of Object.keys(MGR_MIN_POS)) {
    const n = team.players.filter((p) => p.pos === pos).length - outs.filter((p) => p.pos === pos).length + ins.filter((p) => p.pos === pos).length;
    if (n < MGR_MIN_POS[pos]) return pos;
  }
  return "";
}

// 연봉 합계 변화 (받는 연봉 - 주는 연봉)
const mgrSalSum = (list) => list.reduce((s, p) => s + p.sal, 0);

// 현금·연봉 보조. x.cash: +면 우리가 줌, -면 상대가 줌 / x.ret: 내주는 선수 연봉 중 우리가 대신 내는 %
function mgrDealMoney(gets, gives, x) {
  const cash = (x && x.cash) || 0;
  const kept = Math.round((mgrSalSum(gives) * ((x && x.ret) || 0)) / 100);
  return {
    cash,
    kept,
    myAdd: mgrSalSum(gets) - mgrSalSum(gives) + kept, // 우리 연봉 총액 변화
    theirAdd: mgrSalSum(gives) - kept - mgrSalSum(gets), // 상대 연봉 총액 변화
    value: ((cash + kept) / 10000) * MGR_TRADE.cashK, // 상대 단장이 보는 돈의 가치 (음수면 상대가 손해)
  };
}
// 예산 여유 (현금은 여기서 나감)
const mgrRoom = (team) => team.budget - mgrPayroll(team);

// 우리 단장이 먼저 봄. 막으면 이유, 괜찮으면 ""
function mgrTradeGM(mgr, gets, gives, x) {
  const my = mgrMy(mgr);
  const m = mgrDealMoney(gets, gives, x);
  const add = m.myAdd;
  if (mgrSpendNo(mgr, my, add)) return mgrSpendNo(mgr, my, add, "우리 단장"); // salary.js: 예산·샐러리캡
  if (m.cash > 0 && mgrRoom(my) - Math.max(0, add) < m.cash) return `우리 단장: "현금 ${fmtMoney(m.cash)}까지 얹을 여유는 없습니다."`;
  const hole = mgrTradeHole(my, gives, gets);
  if (hole) return `우리 단장: "그러면 ${hole} 자리에 쓸 선수가 모자랍니다."`;
  if (mgr.phase !== "offseason" && my.players.length - gives.length + gets.length > MGR_RULES.squad + 3)
    return '우리 단장: "시즌 중에 선수단이 그렇게 늘면 자리가 없습니다."';
  const young = gives.filter((p) => p.age <= 24 && mgrValue(p) >= 60).length;
  const old = gets.filter((p) => p.age >= 31).length;
  if (my.gm === "rebuild" && young && old && Math.random() >= 0.3 + mgr.trust / 200)
    return '우리 단장: "리빌딩 중에 유망주를 내주고 노장을 데려오자는 겁니까? 이건 못 합니다."';
  const core = [...my.players]
    .filter((p) => !p.frn)
    .sort((a, b) => mgrOvr(b) - mgrOvr(a))
    .slice(0, 3);
  if (my.gm === "win" && gives.some((p) => core.includes(p)) && Math.random() >= 0.35 + mgr.trust / 200)
    return '우리 단장: "우승하자는 해에 간판선수를 내보낼 수는 없습니다."';
  return "";
}

// 상대 단장의 판단. { ok } / { counter: 더 달라는 내 선수 id, text } / { no: 이유 }
function mgrTradeJudge(mgr, team, gets, gives, x) {
  const m = mgrDealMoney(gets, gives, x);
  const short = mgrShort(team.name);
  const core = [...team.players]
    .filter((p) => !p.frn)
    .sort((a, b) => mgrOvr(b) - mgrOvr(a))
    .slice(0, 2);
  const inSeason = mgr.phase === "season" || mgr.phase === "break";
  if (team.gm === "win" && inSeason && gets.some((p) => core.includes(p))) return { no: `${short} 단장: "순위 싸움 중에 간판선수는 못 내줍니다."` };
  const hole = mgrTradeHole(team, gets, gives);
  if (hole) return { no: `${short} 단장: "그러면 우리 ${hole} 자리가 비어요."` };
  const add = m.theirAdd;
  if (add > 0 && mgrPayroll(team) + add > team.budget)
    return { no: `${short} 단장: "연봉을 그만큼 더 떠안을 여유가 없습니다. 연봉을 좀 보태 주시면 몰라도요."` };
  if (m.cash < 0 && mgrRoom(team) - Math.max(0, add) < -m.cash) return { no: `${short} 단장: "현금 ${fmtMoney(-m.cash)}까지는 못 드립니다."` };
  if (mgr.phase !== "offseason" && team.players.length - gets.length + gives.length > MGR_RULES.squad + 3)
    return { no: `${short} 단장: "우리 선수단에 자리가 없습니다."` };

  // 지명권은 따로 더함 (draft-room.js). 상대가 내주는 픽은 out, 받는 픽은 inc
  const pkOut = mgrPickWorth(mgr, team, mgrPickParse(x && x.pt));
  const pkIn = mgrPickWorth(mgr, team, mgrPickParse(x && x.pg));
  const out = mgrPackage(gets.map((p) => mgrTradeWorth(team, p, false) * (core.includes(p) ? 1.35 : 1))) + pkOut;
  // 돈은 선수 가치에 더함 (상대가 현금을 내면 빼고). 리빌딩 구단은 돈을 더 반김
  const inc = mgrPackage(gives.map((p) => mgrTradeWorth(team, p, true))) + m.value * (team.gm === "rebuild" ? 1.2 : 1) + pkIn;
  // 남는 장사여야 받음. 같은 기간에 거절당하고 또 오면 조금씩 더 깐깐해짐
  const need = out * (1.05 + Math.random() * 0.1 + mgrTradeTries(mgr, team.name) * 0.04);
  if (inc >= need) return { ok: true };
  // 조금 모자라면 우리 선수 한 명을 더 달라고 함 (모자란 만큼을 제일 적게 넘기는 선수)
  if (inc >= out * 0.55 && gives.length < MGR_TRADE.max) {
    const my = mgrMy(mgr);
    const pool = my.players.filter((p) => mgrTradable(p) && !gives.includes(p));
    let best = null;
    let bestV = Infinity;
    for (const p of pool) {
      const v = mgrPackage([...gives, p].map((y) => mgrTradeWorth(team, y, true))) + m.value + pkIn;
      if (v >= need && v < bestV && !mgrTradeHole(my, [...gives, p], gets)) {
        best = p;
        bestV = v;
      }
    }
    if (best)
      return { counter: best.id, text: `${short} 단장: "이대로는 어렵고, ${mgrJ(best.name, "을")} 얹어 주면 하겠습니다." (${mgrPos(best)}, 만 ${best.age}세)` };
  }
  const r = inc / Math.max(1, out);
  if (r < 0.4) return { no: `${short} 단장: "농담이시죠? 그 카드로는 대화가 안 됩니다."` };
  return { no: `${short} 단장: "생각해 봤는데, 우리가 손해 보는 카드라 어렵겠습니다."` };
}

// 트레이드 기록 한 줄 남김. a 구단이 ga 를 주고 b 구단이 gb 를 줌 (이름 목록)
function mgrTradeLog(mgr, a, ga, b, gb) {
  if (!mgr.trades) mgr.trades = [];
  mgr.trades.unshift({ w: mgrWhen(mgr), a: a.name, b: b.name, ga, gb, mine: a.name === mgr.team || b.name === mgr.team });
  if (mgr.trades.length > MGR_TRADE.keep) mgr.trades.length = MGR_TRADE.keep;
}

// 선수 옮기기 (몇 대 몇이든). 받은 구단의 1군 자리가 남으면 1군 그대로, 꽉 찼으면 2군
function mgrMovePlayers(mgr, from, to, list) {
  for (const p of list) {
    from.players.splice(from.players.indexOf(p), 1);
    to.players.push(p);
    p.mood = 55;
    p.promise = 0;
    p.block = false;
    p.down = undefined;
    p.mate = false;
    p.focus = undefined;
    if (p.lv === 1 && mgrActive(to).length > mgrActiveLimit(mgr)) p.lv = 2;
  }
}

// 감독이 건 트레이드 성사. gets: 상대 선수, gives: 내 선수. 결과 글을 돌려줌
function mgrTradeDo(mgr, team, gets, gives, x) {
  const my = mgrMy(mgr);
  const m = mgrDealMoney(gets, gives, x);
  const top = (t) =>
    [...t.players]
      .filter((p) => !p.frn)
      .sort((a, b) => mgrOvr(b) - mgrOvr(a))
      .slice(0, 3);
  const myTop = top(my);
  const star = gives.some((p) => myTop.includes(p));
  const big = gets.some((p) => top(team).includes(p));
  mgrMovePlayers(mgr, my, team, gives);
  mgrMovePlayers(mgr, team, my, gets);
  const pk = mgrPickMove(mgr, team, x); // draft-room.js: 지명권
  // 연봉 보조는 다음 비시즌 전까지 장부에만 남김 (mgrPayroll 이 team.adj 를 더함). 현금은 그해 예산에서 한 번 나감
  if (m.kept) {
    my.adj = (my.adj || 0) + m.kept;
    team.adj = (team.adj || 0) - m.kept;
  }
  if (m.cash) {
    my.adj = (my.adj || 0) + m.cash;
    team.adj = (team.adj || 0) - m.cash;
  }
  if (mgr.auto) mgrAutoRoster(mgr, my);
  mgrFixLineup(my);
  mgrAutoRoster(mgr, team);
  mgrCoachLineup(team);
  const money = m.cash > 0 ? [`현금 ${fmtMoney(m.cash)}`] : [];
  const back = m.cash < 0 ? [`현금 ${fmtMoney(-m.cash)}`] : [];
  mgrTradeLog(mgr, my, [...gives.map((p) => p.name), ...pk.give, ...money], team, [...gets.map((p) => p.name), ...pk.get, ...back]);
  if (star) mgr.fans = mgrClampStat(mgr.fans - 3);
  if (big) mgr.fans = mgrClampStat(mgr.fans + 2);
  const names = (l) => l.map((p) => `${p.name}(${mgrPos(p)})`).join(", ");
  const gl = [names(gets), ...pk.get].filter(Boolean).join(", ");
  const gv = [names(gives), ...pk.give].filter(Boolean).join(", ");
  let text = `${mgrShort(team.name)}에서 ${gl || "없음"} 받고, ${gv || "없음"} 넘김.`;
  if (m.cash > 0) text += ` 현금 ${fmtMoney(m.cash)}을 얹었어요.`;
  if (m.cash < 0) text += ` 현금 ${fmtMoney(-m.cash)}도 받았어요.`;
  if (m.kept) text += ` 보낸 선수 연봉 중 ${fmtMoney(m.kept)}는 올해 우리가 내 줘요.`;
  if (star) text += " 팀의 간판을 내줬다는 팬들의 원성이 있어요.";
  else if (big) text += " 팬들이 대형 트레이드에 들떴어요.";
  const down = gets.filter((p) => p.lv === 2);
  if (down.length) text += ` 1군 엔트리가 꽉 차서 일단 2군에 둔 선수: ${names(down)}.`;
  mgrMail(mgr, `트레이드: ${mgrShort(my.name)} ↔ ${mgrShort(team.name)}`, text, "front");
  return text;
}

// 트레이드 제안 보내기 (트레이드 탭). 돌려주는 값: { ok, text } / { counter, text }
function mgrProposeTrade(mgr, name, getIds, giveIds, x) {
  const st = mgrTradeOpen(mgr);
  if (!st.open) return { ok: false, text: st.text };
  const my = mgrMy(mgr);
  const team = mgrTeamOf(mgr, name);
  if (!team || team === my) return { ok: false, text: "상대 구단을 골라 주세요." };
  if (mgrTradeAsked(mgr, name))
    return {
      ok: false,
      text: `${mgrShort(name)} 단장이 이번에만 ${MGR_TRADE.tries}번 거절했어요. 더는 이야기를 안 하겠대요. 다음 달(비시즌이면 캠프)에 다시 해 보세요.`,
    };
  const gets = getIds.map((id) => mgrFind(team, id)).filter(Boolean);
  const gives = giveIds.map((id) => mgrFind(my, id)).filter(Boolean);
  const pg = mgrPickParse(x && x.pg);
  const pt = mgrPickParse(x && x.pt);
  if ((!gets.length && !pt) || (!gives.length && !pg)) return { ok: false, text: "받을 것과 줄 것(선수나 지명권)을 하나 이상씩 골라 주세요." };
  const pkErr = mgrPickDealOk(mgr, team, x); // draft-room.js
  if (pkErr) return { ok: false, text: pkErr };
  if (gets.length > MGR_TRADE.max || gives.length > MGR_TRADE.max) return { ok: false, text: "한쪽에 3명까지만 넣을 수 있어요." };
  if (![...gets, ...gives].every(mgrTradable)) return { ok: false, text: "외국인 선수, 부상자, FA 협상 중인 선수는 트레이드할 수 없어요." };
  const gm = mgrTradeGM(mgr, gets, gives, x);
  if (gm) return { ok: false, text: gm };
  const r = mgrTradeJudge(mgr, team, gets, gives, x);
  if (r.ok) return { ok: true, text: mgrTradeDo(mgr, team, gets, gives, x) };
  if (r.counter) return { ok: false, counter: r.counter, text: r.text };
  mgrTradeMark(mgr, name);
  const left = MGR_TRADE.tries - mgrTradeTries(mgr, name);
  return { ok: false, text: `${r.no}${left > 0 ? ` (이번 기간에 ${left}번 더 제안할 수 있어요)` : ""}` };
}

// 역제안을 거절함 (그 구단은 이번 기간에 더 안 받아 줌)
const mgrDeclineCounter = (mgr, name) => mgrTradeMark(mgr, name);

// 역제안을 받아들임 (상대가 고른 선수를 하나 더 얹어서 바로 성사)
function mgrAcceptCounter(mgr, name, getIds, giveIds, addId, x) {
  const r = mgrProposeTrade(mgr, name, getIds, [...giveIds, addId], x);
  if (r.counter) {
    mgrTradeMark(mgr, name);
    return { ok: false, text: `${mgrShort(name)} 단장이 그사이 마음을 바꿨어요.` };
  }
  return r;
}

// ---------------------------------------------
// 다른 구단끼리 트레이드 (남는 자리 선수 ↔ 모자란 자리 선수, 가치가 비슷하면)
// chance: 한 번 시도할 확률. 성사된 글을 돌려줌 (없으면 "")
// ---------------------------------------------
function mgrAiTrade(mgr, chance) {
  if (Math.random() >= chance) return "";
  const teams = shuffle(mgrTeams(mgr).filter((t) => t.name !== mgr.team));
  for (let i = 0; i + 1 < teams.length; i += 2) {
    const a = teams[i];
    const b = teams[i + 1];
    const extra = (t, other) =>
      t.players.filter((p) => mgrTradable(p) && mgrShort1(t, p.pos) < 0 && mgrShort1(other, p.pos) >= 0 && mgrOvr(p) >= 50 && p.rk !== mgr.year);
    const fromA = extra(a, b);
    const fromB = extra(b, a);
    for (const pa of shuffle(fromA)) {
      const pb = fromB.find((q) => {
        const close = mgrValue(q) / Math.max(1, mgrValue(pa));
        return close >= 0.8 && close <= 1.25;
      });
      if (!pb) continue;
      mgrSwap(mgr, a, pa, b, pb); // front.js
      mgrTradeLog(mgr, a, [pa.name], b, [pb.name]);
      const text = `${mgrShort(a.name)} ${pa.name}(${mgrPos(pa)}) ↔ ${mgrShort(b.name)} ${pb.name}(${mgrPos(pb)})`;
      if (Math.max(mgrOvr(pa), mgrOvr(pb)) >= 60) mgrMail(mgr, `트레이드 소식: ${mgrShort(a.name)} ↔ ${mgrShort(b.name)}`, `${text} 맞트레이드.`, "news");
      return text;
    }
  }
  return "";
}
