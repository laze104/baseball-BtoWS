// =============================================
// salary.js : 연봉 규정 (샐러리캡 제재, 외국인 몸값 상한, 비시즌 연봉 협상, 육성선수)
// 실제 KBO 규정 기준 (2025년 9월 이사회 개정)
//   샐러리캡(상한): 2025 137.1억 → 2026 143.97억 → 2027 151.17억 → 2028 158.73억 (해마다 5%). 그 뒤는 게임에서 5%씩 계속 올림
//   계산: 외국인 빼고 연봉 상위 40명 합계 (FA·다년계약은 계약금 포함 연평균)
//   초과 제재: 1회 초과분 30% / 2회 연속 50% / 3회 연속부터 100% + 다음 드래프트 1라운드 9순위 하락
//   하한액: 2027년부터 60.65억 (해마다 5%). 못 채우면 모자란 만큼 30% / 50% / 100% 유소년 발전기금
//   프랜차이즈 예외: 한 구단에서 7시즌 넘게 뛴 선수 1명은 연봉을 50%만 셈 (NBA 래리 버드 예외 본뜸)
//   외국인: 신규 계약 100만 달러 상한, 3명 합계 400만 달러 상한
//   육성선수: 정식 선수 등록은 5월 1일부터
// =============================================

const MGR_CAP_PEN = [0.3, 0.5, 1];
const MGR_FLOOR_PEN = [0.3, 0.5, 1];
const MGR_CAP_Y = { 2025: 1371165, 2026: 1439723, 2027: 1511709, 2028: 1587294 }; // 만원
const MGR_FLOOR0 = { y: 2027, v: 606538 };
const MGR_FRANCHISE_YRS = 7;

// 그해 샐러리캡 상한·하한
function mgrCap(y) {
  if (MGR_CAP_Y[y]) return MGR_CAP_Y[y];
  if (y < 2025) return MGR_CAP_Y[2025];
  return Math.round(MGR_CAP_Y[2028] * Math.pow(1.05, y - 2028));
}
const mgrFloor = (y) => (y < MGR_FLOOR0.y ? 0 : Math.round(MGR_FLOOR0.v * Math.pow(1.05, y - MGR_FLOOR0.y)));
// 지금 계약에 걸리는 시즌: 비시즌·결산 중엔 내년
const mgrCapYear = (mgr) => (["review", "offseason"].includes(mgr.phase) ? mgr.year + 1 : mgr.year);

// 이 구단에서 뛴 시즌 수. 구단이 바뀌면 0부터 (트레이드·FA·웨이버 어디서 옮기든 여기서 알아챔)
function mgrTenure(team, p) {
  if (p.club !== team.name) {
    p.tY = p.club === undefined ? (p.tY0 !== undefined ? p.tY0 : p.fa ? Math.min(p.svc, (p.id * 7) % 6) : p.svc) : 0; // 처음 보는 선수: 신인 때부터면 서비스타임만큼
    p.club = team.name;
  }
  return p.tY;
}
// 프랜차이즈 예외 선수 (구단이 제일 비싼 대상자를 지정)
function mgrFranchise(team) {
  const c = team.players.filter((p) => !p.frn && mgrTenure(team, p) >= MGR_FRANCHISE_YRS);
  return c.length ? mgrBest(c, (p) => p.sal) : null;
}
const MGR_FRN_CAP = { fresh: 140000, one: 252000, total: 560000 }; // 만원 (1달러 1,400원: 100만·180만·400만 달러)

// 시즌이 끝난 연봉으로 샐러리캡 확인 (mgrStartOffseason, 정산 전). 제재금을 돌려줌 → 내년 장부(team.adj)에 얹힘
function mgrCapFine(mgr, team) {
  const pay = mgrPayroll(team);
  const over = pay - mgrCap(mgr.year);
  const short = mgrFloor(mgr.year) - pay;
  const kind = team.name === mgr.team ? "front" : "news";
  team.floorFine = 0;
  if (short > 0) {
    team.floorN = (team.floorN || 0) + 1;
    const n = team.floorN;
    team.floorFine = Math.round(short * MGR_FLOOR_PEN[Math.min(n, 3) - 1]);
    mgrMail(
      mgr,
      `[KBO] ${mgrShort(team.name)} 샐러리캡 하한 미달`,
      `${mgr.year} 시즌 연봉 상위 40명 합계가 하한액보다 ${fmtMoney(short)} 모자라요 (${n}회 연속). 유소년 발전기금 ${fmtMoney(team.floorFine)}을 내요.`,
      kind,
    );
  } else team.floorN = 0;
  if (over <= 0) {
    team.capN = 0;
    team.capFine = 0;
    team.draftPen = 0;
    return team.floorFine;
  }
  team.capN = (team.capN || 0) + 1;
  const n = team.capN;
  const fine = Math.round(over * MGR_CAP_PEN[Math.min(n, 3) - 1]);
  team.capFine = fine;
  team.draftPen = n >= 3 ? mgr.year : 0;
  const text = `${mgr.year} 시즌 연봉 상위 40명 합계가 샐러리캡을 ${fmtMoney(over)} 넘었어요 (${n}회 연속). 제재금 ${fmtMoney(fine)}${n >= 3 ? ", 이번 신인 드래프트 1라운드 지명 순서 9단계 하락" : n === 2 ? ". 내년에도 넘으면 드래프트 지명 순서까지 밀려요" : ""}.`;
  mgrMail(mgr, `[KBO] ${mgrShort(team.name)} 샐러리캡 초과 제재`, text, kind);
  return fine + team.floorFine;
}

// 해가 바뀔 때 예산을 캡 인상만큼 올리고, 하한액은 꼭 넘게 (모기업도 제재금은 싫어함)
function mgrBudgetYear(mgr, team) {
  const y = mgr.year;
  team.budget = Math.round(team.budget * (mgrCap(y + 1) / mgrCap(y)));
  team.budget = Math.max(team.budget, Math.round(mgrFloor(y + 1) * 1.15));
}
// 새 리그: 실제 계약(REAL_DEALS) 말고 나머지 연봉을 같은 비율로 늘리거나 줄여서 상위 40명 합계를 실제 수준(캡 × pay)에 맞춤
function mgrPayFit(mgr, team, pay) {
  if (!pay) return;
  const target = mgrCap(mgr.year) * pay;
  const free = (p) => !p.frn && !p.rd;
  for (let i = 0; i < 3; i++) {
    const now = mgrPayroll(team);
    const fixed = team.players.filter((p) => !p.frn && !free(p)).reduce((s, p) => s + p.sal, 0);
    const k = clamp((target - fixed) / Math.max(1, now - fixed), 0.3, 2.5);
    if (Math.abs(k - 1) < 0.01) break;
    for (const p of team.players) if (free(p) && p.sal > MGR_RULES.minSalary) p.sal = Math.max(MGR_RULES.minSalary, Math.round((p.sal * k) / 100) * 100);
  }
}

// ---------------------------------------------
// 단장이 샐러리캡 지키기 (v1.14 헌영 요청): 내 구단은 예산과 그 시즌 캡 중 작은 쪽까지만 씀
// 캡 도전 시나리오(challenge.js cap)는 캡 맞추는 게 감독 숙제라 예산만 봄
// ---------------------------------------------
const mgrCapChal = (mgr) => mgrChalOn(mgr) && mgr.chal.key === "cap";
function mgrSpendTop(mgr, team) {
  if (team.name !== mgr.team || mgrCapChal(mgr)) return team.budget;
  return Math.min(team.budget, mgrCap(mgrCapYear(mgr)));
}
// 연봉 add 가 늘어도 되는지. 막으면 단장 말, 괜찮으면 ""
function mgrSpendNo(mgr, team, add, who = "단장") {
  const after = mgrPayroll(team) + add;
  if (add <= 0 || after <= mgrSpendTop(mgr, team)) return "";
  if (after <= team.budget) return `${who}: "연봉이 ${fmtMoney(add)} 늘면 샐러리캡을 넘습니다. 제재금 물면서까지는 안 됩니다."`;
  return `${who}: "예산이 안 됩니다. 연봉이 ${fmtMoney(add)} 늘면 구단 한도를 넘어요."`;
}
// 모기업이 예산을 늘려 줄 수 있는 끝 (캡을 못 넘으니 캡까지. 캡 도전 중엔 110%)
const mgrBudgetTop = (mgr) => mgrCap(mgrCapYear(mgr)) * (mgrCapChal(mgr) ? 1.1 : 1);

// 겨울 끝 (mgrEndOffseason, 해 넘기기 전): 내년 캡을 넘으면 단장이 연봉 정리
// 주축(가치 상위 core명)·프랜차이즈·주장·올해 신인은 안 건드림. 넘친 만큼 덜어 낼 수 있는 선수 중 제일 덜 아까운 선수부터
//   1) 트레이드: 받는 구단은 예산·캡 여유 있는 곳, 돌려받는 건 싼 유망주 하나 (없으면 현금 트레이드)
//   2) 그래도 안 되면 연봉 절반 보조 얹어서 트레이드 (보조한 돈은 우리 장부 team.adj)
//   3) 다년계약 아닌 선수는 재계약 포기 (보류선수 명단 제외 → 웨이버, 비시즌이라 남는 연봉 없음)
const MGR_GM_CAP = { tries: 6, core: 6, back: 0.25, min: 10000, look: 8, ret: 0.5 };
function mgrGmCapDeal(mgr, my, p, cap, ret) {
  const kept = Math.round(p.sal * ret);
  for (const to of shuffle(mgrTeams(mgr))) {
    if (to === my || (to.gm === "rebuild" && p.age >= 32)) continue;
    const backs = to.players.filter(
      (q) =>
        mgrTradable(q) &&
        q.age <= 26 &&
        q.rk !== mgr.year &&
        q.sal <= Math.max(MGR_RULES.minSalary * 2, p.sal * MGR_GM_CAP.back) &&
        mgrValue(q) <= mgrValue(p) * 0.8,
    );
    const back = backs.length ? mgrBest(backs, mgrValue) : null;
    const add = p.sal - kept - (back ? back.sal : 0);
    if (mgrPayroll(to) + add > Math.min(to.budget, cap) || mgrTradeHole(to, back ? [back] : [], [p])) continue;
    mgrMovePlayers(mgr, my, to, [p]);
    if (back) mgrMovePlayers(mgr, to, my, [back]);
    if (kept) {
      my.adj = (my.adj || 0) + kept;
      to.adj = (to.adj || 0) - kept;
    }
    mgrCoachLineup(to);
    mgrTradeLog(mgr, my, [p.name], to, back ? [back.name] : ["현금"]);
    const how = `${back ? `${back.name} (${mgrPos(back)}, 만 ${back.age}세) 받음` : "현금 트레이드"}${kept ? `, 연봉 ${fmtMoney(kept)} 보조` : ""}`;
    return `💼 단장 샐러리캡 정리: ${p.name} (${mgrPos(p)}, 연봉 ${fmtMoney(p.sal)}) → ${mgrShort(to.name)}, ${how}`;
  }
  return "";
}
function mgrGmCapFit(mgr) {
  const my = mgrMy(mgr);
  if (!my || mgrCapChal(mgr)) return [];
  const cap = mgrCap(mgr.year + 1);
  if (mgrPayroll(my) <= cap) return [];
  const news = [];
  const keep = new Set(
    my.players
      .filter((p) => !p.frn)
      .sort((a, b) => mgrValue(b) - mgrValue(a))
      .slice(0, MGR_GM_CAP.core),
  );
  keep.add(mgrFranchise(my));
  keep.add(mgrCaptain(my));
  for (let k = 0; k < MGR_GM_CAP.tries; k++) {
    const over = mgrPayroll(my) - cap;
    if (over <= 0) break;
    const cands = my.players.filter((p) => mgrTradable(p) && !keep.has(p) && p.sal >= MGR_GM_CAP.min && p.rk !== mgr.year);
    const enough = cands.filter((p) => p.sal * (1 - MGR_GM_CAP.back) >= over);
    const order = (
      enough.length
        ? enough.sort((a, b) => mgrValue(a) - mgrValue(b))
        : cands.sort((a, b) => b.sal / Math.max(1, mgrValue(b)) - a.sal / Math.max(1, mgrValue(a)))
    ).slice(0, MGR_GM_CAP.look);
    let line = "";
    for (const ret of [0, MGR_GM_CAP.ret]) {
      for (const p of order) if (!line && !mgrTradeHole(my, [p], [])) line = mgrGmCapDeal(mgr, my, p, cap, ret);
      if (line) break;
    }
    if (!line) {
      const p = order.find((q) => !(q.fa && q.yrs > 0) && !mgrTradeHole(my, [q], []));
      if (p) {
        mgrWaive(mgr, my, p); // waiver.js
        line = `💼 단장 샐러리캡 정리: ${p.name} (${mgrPos(p)}, 연봉 ${fmtMoney(p.sal)}) 재계약 포기, 웨이버 공시`;
      }
    }
    if (!line) break;
    news.push(line);
  }
  const left = mgrPayroll(my) - cap;
  if (news.length || left > 0) {
    const tail = left > 0 ? `그래도 ${fmtMoney(left)} 넘어요. 시즌 끝까지 못 줄이면 제재금을 물어요.` : `이제 ${mgr.year + 1} 샐러리캡 안이에요.`;
    if (left > 0) news.push(`💼 단장: "더 내보낼 만한 선수가 없습니다." ${tail}`);
    mgrMail(mgr, "[단장실] 샐러리캡 맞추기", `${news.join("\n")}${left > 0 ? "" : `\n${tail}`}`, "front");
  }
  if (news.length) {
    if (mgr.auto) mgrAutoRoster(mgr, my);
    mgrFixLineup(my);
  }
  return news;
}

// 다른 구단 비FA 다년계약 (겨울 끝, mgrEndOffseason). 예산이 남는 구단은 FA 앞둔 주축을 미리 묶음 (실제로 노시환 11년 307억 같은 계약)
// 하한액에 못 미치는 구단은 기준을 낮춰서라도 채움
function mgrAiExtend(mgr) {
  for (const t of mgrTeams(mgr)) {
    if (t.name === mgr.team) continue;
    const floor = mgrFloor(mgr.year + 1) * 1.05;
    for (let k = 0; k < 3; k++) {
      const room = t.budget - mgrPayroll(t);
      const under = mgrPayroll(t) < floor;
      if (!under && (room < 50000 || k >= 2)) break;
      const pool = t.players.filter((p) => !p.frn && !p.fa && !p.faDue && p.svc >= 4 && p.age <= 31 && mgrOvr(p) >= (under ? 58 : 64));
      if (!pool.length) break;
      const p = mgrBest(pool, mgrValue);
      const ask = Math.round(mgrAskSalary(p) * 0.92);
      if (!under && ask - p.sal > room) break;
      p.fa = true;
      p.yrs = p.age <= 27 ? randomInt(5, 7) : randomInt(4, 5);
      p.sal = Math.round(ask / 100) * 100;
      p.ext = mgr.year; // 비FA 다년계약 (FA 자격 생겨도 계약 끝날 때까지 안 나옴)
      if (p.sal >= 100000)
        mgrMail(
          mgr,
          `${mgrShort(t.name)}, ${p.name} 비FA 다년계약`,
          `${mgrJ(t.name, "이")} ${mgrJ(p.name, "와")} ${p.yrs}년 총액 ${fmtMoney(p.sal * p.yrs)}에 비FA 다년계약을 맺었어요.`,
          "news",
        );
    }
  }
}

// 드래프트 1라운드 순서: 2회 연속 초과 구단은 9단계 밑으로
function mgrCapOrder(mgr, order) {
  const out = [...order];
  for (const name of order) {
    const t = mgrTeamOf(mgr, name);
    if (t.draftPen !== mgr.year) continue;
    const i = out.indexOf(name);
    out.splice(i, 1);
    out.splice(Math.min(out.length, i + 9), 0, name);
  }
  return out;
}

// 외국인 연봉 상한 (roster.js mgrSalary 에서 씀). frnNew: 올해 새로 온 선수
function mgrFrnSalary(p, sal) {
  if (p.frn === 2) return Math.min(sal, 28000); // 아시아쿼터 20만 달러
  return clamp(sal * 1.2, 40000, p.frnNew ? MGR_FRN_CAP.fresh : MGR_FRN_CAP.one);
}
const mgrFrnTotal = (team) => team.players.filter((p) => p.frn === 1 && !p.tmp).reduce((s, p) => s + p.sal, 0); // 부상 대체 외국인(월급제)은 빼고

// ---------------------------------------------
// 비시즌 연봉 협상 (내 구단만). 작년에 잘한 선수는 구단 제시액보다 많이 부름
// 협상이 길어지면 스프링캠프에 늦게 합류(4월 컨디션 -), 끝까지 안 되면 KBO 연봉조정신청
// ---------------------------------------------
function mgrNegoCases(mgr, team) {
  const out = [];
  for (const p of team.players) {
    if (p.frn || p.fa || p.faDue || p.svc < 2) continue;
    const h = p.hist.at(-1);
    if (!h || h.y !== mgr.year || h.WAR < 2) continue;
    const offer = p.sal;
    const ask = Math.round((offer * (1.12 + Math.min(h.WAR, 7) * 0.05 + (p.mood < 50 ? 0.08 : 0))) / 100) * 100;
    out.push({ pid: p.id, offer, ask, war: h.WAR });
  }
  return out.sort((a, b) => b.ask - b.offer - (a.ask - a.offer)).slice(0, 3);
}

function mgrNegoAsk(mgr) {
  const my = mgrMy(mgr);
  const cases = my ? mgrNegoCases(mgr, my) : [];
  if (!cases.length) return;
  const list = cases.map((c) => `${mgrFind(my, c.pid).name} (WAR ${c.war}): 구단 ${fmtMoney(c.offer)} · 선수 ${fmtMoney(c.ask)}`).join(" / ");
  mgrAsk(
    mgr,
    "nego",
    "연봉 협상 난항",
    `운영팀장: "재계약 대상자 대부분은 도장을 찍었는데 몇 명이 버티고 있습니다." ${list}. 캠프 출발 전까지 안 되면 늦게 합류하고, 끝까지 안 되면 연봉조정신청까지 갈 수 있어요.`,
    [
      { id: "hold", label: "구단 제시액을 고수한다", detail: "돈은 아끼지만 몇 명은 캠프에 늦게 오고 기분이 상해요" },
      { id: "mid", label: "중간에서 합의한다", detail: "서로 조금씩 양보해요. 그래도 한두 명은 늦을 수 있어요" },
      { id: "pay", label: "요구액을 들어준다", detail: "선수들이 좋아해요. 예산이 모자라면 단장이 막아요" },
    ],
    { cases },
  );
}

// 캠프 보고서 한 줄
function mgrCampLate(mgr, team) {
  const late = team.players.filter((p) => p.late === mgr.year).map((p) => p.name);
  return late.length ? [`⏰ 연봉 협상이 늦어 캠프에 늦게 합류: ${late.join(", ")}. 4월엔 몸이 덜 올라와 있어요.`] : [];
}

// 캠프 지각 합류: 새 시즌 4월 컨디션 -2.5 (team-sim.js mgrMod)
const mgrLateMod = (mgr, p) => (p.late === mgr.year && mgr.season && mgr.season.mi === 0 ? -2.5 : 0);

// ---------------------------------------------
// 육성선수 (p.ys). 2군에서만 뛰고, 5월부터 정식 선수로 바꿔야 1군에 올라감
// ---------------------------------------------
const mgrYsOpen = (mgr) => mgr.phase === "season" && mgr.season.mi >= 1;
function mgrYsConvert(mgr, team, p) {
  p.ys = 0;
  p.sal = Math.max(p.sal, MGR_RULES.minSalary);
  if (team.name === mgr.team) mgrMail(mgr, `${p.name} 정식 선수 전환`, `육성선수 ${mgrJ(p.name, "이")} 정식 선수로 등록됐어요.`, "front");
}
// 겨울: 2군에서 큰 육성선수는 정식 계약 (모든 구단)
function mgrYsWinter(mgr) {
  const lines = [];
  for (const t of mgrTeams(mgr))
    for (const p of t.players.filter((x) => x.ys && mgrOvr(x) >= 51)) {
      p.ys = 0;
      if (t.name === mgr.team) lines.push(`📄 육성선수 ${p.name} 정식 계약 (능력 ${mgrOvr(p)})`);
    }
  return lines;
}

Object.assign(MGR_HANDLERS, {
  nego(mgr, item, opt) {
    const my = mgrMy(mgr);
    if (!my) return null;
    const cases = item.data.cases.map((c) => ({ ...c, p: mgrFind(my, c.pid) })).filter((c) => c.p);
    let mode = opt;
    let note = "";
    if (mode === "pay") {
      const add = cases.reduce((s, c) => s + c.ask - c.p.sal, 0);
      if (mgrPayroll(my) + add > my.budget) {
        mode = "mid";
        note = "단장이 예산 초과라며 막아서 결국 중간에서 합의했어요. ";
      }
    }
    const signed = [];
    const late = [];
    const arb = [];
    for (const c of cases) {
      const p = c.p;
      if (mode === "pay") {
        p.sal = c.ask;
        p.mood = mgrClampStat(p.mood + 8);
        signed.push(p.name);
        continue;
      }
      const mid = Math.round((c.offer + c.ask) / 200) * 100;
      const holdout = Math.random() < (mode === "hold" ? 0.55 : 0.25);
      p.sal = mode === "hold" ? c.offer : mid;
      if (!holdout) {
        p.mood = mgrClampStat(p.mood + (mode === "hold" ? -6 : 2));
        signed.push(p.name);
        continue;
      }
      p.late = mgr.year + 1;
      p.mood = mgrClampStat(p.mood - (mode === "hold" ? 15 : 8));
      // 고수했는데 끝까지 안 되면 연봉조정신청. 조정위원회는 대개 구단 손을 들어줌
      if (mode === "hold" && c.war >= 3.5 && Math.random() < 0.4) {
        const win = Math.random() < 0.25;
        p.sal = win ? c.ask : c.offer;
        p.mood = mgrClampStat(p.mood - (win ? -5 : 10));
        arb.push(`${p.name} ${win ? "승리 (요구액 그대로)" : "패배 (구단 제시액)"}`);
      } else late.push(`${p.name} ${fmtMoney(p.sal)}`);
    }
    const parts = [];
    if (signed.length) parts.push(`계약: ${signed.join(", ")}`);
    if (late.length) parts.push(`캠프 출발 뒤 늦게 도장: ${late.join(", ")} (4월 컨디션 저하)`);
    if (arb.length) parts.push(`⚖️ KBO 연봉조정위원회: ${arb.join(", ")}`);
    if (arb.length) mgrMail(mgr, "연봉조정 결과", arb.join("\n"), "front");
    return { title: item.options.find((o) => o.id === opt).label, text: note + parts.join(". "), tone: late.length + arb.length ? "bad" : "good" };
  },
});
