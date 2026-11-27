// =============================================
// salary.js : 연봉 규정 (샐러리캡 제재, 외국인 몸값 상한, 비시즌 연봉 협상, 육성선수)
// 실제 KBO 규정 기준
//   샐러리캡 초과: 1회 초과분 50% 제재금 / 2회 연속 100% + 다음 드래프트 1라운드 9순위 하락 / 3회 연속부터 150% + 9순위 하락
//   외국인: 신규 계약 100만 달러 상한, 3명 합계 400만 달러 상한
//   육성선수: 정식 선수 등록은 5월 1일부터
// =============================================

const MGR_CAP_PEN = [0.5, 1, 1.5];
const MGR_FRN_CAP = { fresh: 140000, one: 252000, total: 560000 }; // 만원 (1달러 1,400원: 100만·180만·400만 달러)

// 시즌이 끝난 연봉으로 샐러리캡 확인 (mgrStartOffseason, 정산 전). 제재금을 돌려줌 → 내년 장부(team.adj)에 얹힘
function mgrCapFine(mgr, team) {
  const over = mgrPayroll(team) - MGR_RULES.cap;
  if (over <= 0) {
    team.capN = 0;
    team.capFine = 0;
    return 0;
  }
  team.capN = (team.capN || 0) + 1;
  const n = team.capN;
  const fine = Math.round(over * MGR_CAP_PEN[Math.min(n, 3) - 1]);
  team.capFine = fine;
  team.draftPen = n >= 2 ? mgr.year : 0;
  const text = `${mgr.year} 시즌 연봉 상위 40명 합계가 샐러리캡을 ${fmtMoney(over)} 넘었어요 (${n}회 연속). 제재금 ${fmtMoney(fine)}${n >= 2 ? ", 이번 신인 드래프트 1라운드 지명 순서 9단계 하락" : ""}.`;
  mgrMail(mgr, `[KBO] ${mgrShort(team.name)} 샐러리캡 초과 제재`, text, team.name === mgr.team ? "front" : "news");
  return fine;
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
const mgrFrnTotal = (team) => team.players.filter((p) => p.frn === 1).reduce((s, p) => s + p.sal, 0);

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
