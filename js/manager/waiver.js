// =============================================
// waiver.js : 웨이버 공시 (방출한 선수를 다른 구단이 순위 역순으로 데려감)
// KBO 규약: 공시하고 7일 안에 양수 신청, 순위가 낮은 구단이 먼저. 데려간 구단이 남은 계약(연봉)을 그대로 이어받음
// 아무도 안 데려가면 자유계약선수. 시즌 중이면 남은 연봉은 원래 구단이 냄 (team.adj, 샐러리캡에도 잡힘)
// 게임에서는 공시 다음 진행 버튼 때 결과가 남 (시즌 중 = 다음 달 시작, 비시즌 = 시장 마감 때)
// mgr.waiver = [{ p, from: 원래 구단 이름, ph: 공시한 때 phase, mi: 공시한 달, claim: 1 이면 내가 클레임 }]
// 아무도 안 데려간 국내 선수는 자리가 나면 울산 웨일즈로 (futures.js), 아니면 독립리그·은퇴
// =============================================

const MGR_WAIVER = { aiMonth: 0.18, ulsanMax: 40, oldAge: 36 };

// 우선순위: 시즌 중엔 지금 순위 역순, 개막 전·비시즌은 작년 최종 순위 역순
function mgrWaiverOrder(mgr) {
  const S = mgr.season;
  const live = ["season", "break"].includes(mgr.phase) && mgrTeams(mgr).some((t) => t.w + t.l > 0);
  if (live)
    return mgrStandings(mgr)
      .map((t) => t.name)
      .reverse();
  return [...((S && S.final) || mgr.lastFinal || MGR_KBO)].reverse();
}

// 지금 공시할 수 있는 때인지 (가을야구·결산 중엔 안 됨)
const mgrWaiverOpen = (mgr) => ["camp", "season", "break", "offseason"].includes(mgr.phase);

// 선수단에서 빼서 웨이버 명단에 올림 (라인업·보직·2군 고정에서도 빠짐)
function mgrWaive(mgr, team, p) {
  team.players.splice(team.players.indexOf(p), 1);
  team.lineup = team.lineup.filter((s) => s.id !== p.id);
  team.rot = team.rot.filter((id) => id !== p.id);
  team.setup = team.setup.filter((id) => id !== p.id);
  if (team.closer === p.id) team.closer = 0;
  if (team.roles) delete team.roles[p.id];
  if (mgr.fut && team.name === mgr.team) for (const k of ["bat", "sp"]) mgr.fut.pin[k] = mgr.fut.pin[k].filter((x) => x !== p.id);
  Object.assign(p, { lv: 2, focus: undefined, promise: 0, faDue: false, rest: false });
  if (!mgr.waiver) mgr.waiver = [];
  mgr.waiver.push({ p, from: team.name, ph: mgr.phase, mi: (mgr.season && mgr.season.mi) || 0, claim: 0 });
}

// 단장이 방출을 꺼리는 정도 (높을수록 안 받아 줌)와 이유. 실제로도 웨이버 신청은 구단(프런트)이 함
function mgrWaiveDoubt(mgr, my, p) {
  const why = [];
  let r = 10 - (mgr.trust - 50) * 0.6; // 신뢰가 높으면 감독 말을 들어 줌
  const dead = ["season", "break"].includes(mgr.phase) ? Math.round((p.sal * (6 - mgr.season.mi)) / 6) : p.fa && p.yrs > 0 ? p.sal : 0;
  if (dead >= 10000) {
    r += Math.min(45, (dead / 10000) * 9);
    why.push(`아직 줄 연봉이 ${fmtMoney(dead)}이나 남았어요`);
  }
  if (p.fa && p.yrs > 0) {
    r += 20;
    why.push("FA 계약이 남은 선수예요");
  }
  if (p.rk === mgr.year) {
    r += 40;
    why.push("올해 뽑은 신인이에요");
  }
  const gap = p.pot - mgrOvr(p);
  if (mgrIsProspect(p) && gap >= 8) {
    r += 20 + gap + (my.gm === "rebuild" ? 15 : 0);
    why.push("아직 클 선수라고 봐요");
  }
  const rank = [...my.players].sort((a, b) => mgrValue(b) - mgrValue(a)).indexOf(p);
  if (rank >= 0 && rank < 30) {
    r += (30 - rank) * 1.5 + (my.gm === "win" ? 8 : 0);
    why.push("팀에서 쓸 만한 전력이에요");
  }
  return { r, why, dead };
}

// 감독이 단장에게 방출 요청 (선수 상세 버튼). 단장이 받아 주면 웨이버 공시. { ok, text }
function mgrWaiveMine(mgr, id) {
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, id);
  if (!p) return { ok: false, text: "우리 선수가 아니에요." };
  if (!mgrWaiverOpen(mgr)) return { ok: false, text: "가을야구와 시즌 결산 중에는 방출할 수 없어요." };
  if (p.frn) return { ok: false, text: "외국인 선수는 프런트 탭 '외국인 교체'로 바꿔요." };
  if (p.faDue) return { ok: false, text: "FA 협상 중인 선수는 방출할 수 없어요." };
  const when = `${mgr.year}-${mgr.phase}-${(mgr.season && mgr.season.mi) || 0}`;
  if (p.wNo === when)
    return { ok: false, text: `단장이 ${mgr.phase === "offseason" ? "이번 겨울엔" : "이번 달엔"} ${mgrJ(p.name, "을")} 두고 다시 얘기하지 말자고 했어요.` };
  const D = mgrWaiveDoubt(mgr, my, p);
  const yes = D.r < 30 || (D.r < 60 && Math.random() < (60 - D.r) / 30);
  if (!yes) {
    p.wNo = when;
    const text = `단장: "${p.name} 방출은 안 되겠습니다. ${D.why.length ? `${D.why.slice(0, 2).join(", ")}.` : "조금 더 지켜보죠."}" 방출 요청이 거절됐어요.`;
    mgrMail(mgr, `${p.name} 방출 요청 거절`, text, "front");
    return { ok: false, no: true, text };
  }
  if (D.dead >= 20000) mgr.trust = mgrClampStat(mgr.trust - 1); // 큰돈 버리는 건 단장도 달갑지 않음
  mgrWaive(mgr, my, p);
  mgrFixLineup(my);
  const S = mgr.season;
  const dead = ["season", "break"].includes(mgr.phase) ? Math.round((p.sal * (6 - S.mi)) / 6) : 0;
  const text = `단장이 요청을 받아들여 ${mgrJ(p.name, "을")} 웨이버 공시했어요. 다음 진행 때 순위가 낮은 구단부터 데려갈지 정해요. 데려가면 연봉도 그 구단이 이어받고, 아무도 안 데려가면 자유계약선수가 돼요.${
    dead ? ` 그때는 남은 연봉 ${fmtMoney(dead)}을 우리가 내요.` : ""
  }`;
  mgrMail(mgr, `${p.name} 웨이버 공시`, text, "front");
  return { ok: true, text };
}

// 내 클레임 켜고 끄기 (트레이드 탭 웨이버 명단)
function mgrWaiverClaim(mgr, id) {
  const w = (mgr.waiver || []).find((x) => x.p.id === id);
  if (!w || w.from === mgr.team) return "클레임할 수 없는 선수예요.";
  if (!mgrWaiverOpen(mgr)) return "지금은 클레임할 수 없어요.";
  if (w.p.frn) return "외국인 선수는 외국인 선수 규정 때문에 클레임할 수 없어요.";
  w.claim = w.claim ? 0 : 1;
  return "";
}

// 다른 구단이 데려갈지: 지금 1군 언저리보다 나은 선수만, 예산 안에서
function mgrWaiverWant(mgr, t, p) {
  if (p.frn || p.age >= MGR_WAIVER.oldAge) return false;
  if (mgrPayroll(t) + p.sal > t.budget) return false;
  const vals = t.players
    .filter((x) => x.bat === p.bat && !x.frn)
    .map(mgrValue)
    .sort((a, b) => b - a);
  const bar = vals[Math.min(vals.length - 1, 13)] || 0; // 같은 쪽(타자·투수) 14번째
  return mgrValue(p) > bar && Math.random() < 0.75;
}

// 정원이 꽉 찬 구단이 데려올 때 대신 내보낼 2군 선수 (같은 쪽 가치 제일 낮은 선수)
function mgrWaiverCut(mgr, team, inc) {
  const pool = team.players.filter((x) => x.lv === 2 && !x.frn && !x.focus && !x.faDue && x.rk !== mgr.year && x.bat === inc.bat);
  return pool.length ? mgrBest(pool, (x) => -(mgrValue(x) + (x.age <= 20 ? 60 : 0))) : null;
}

// 아무도 안 데려간 선수: 울산에 자리가 있으면 울산, 아니면 독립리그·은퇴. 간 곳 글을 돌려줌
function mgrWaiverFree(mgr, p) {
  const U = mgr.fut && mgr.fut.ulsan;
  if (!U || p.frn || p.age >= MGR_WAIVER.oldAge) return p.frn ? "고국으로" : "은퇴";
  if (U.length >= MGR_WAIVER.ulsanMax) {
    const low = mgrBest(U, (x) => -mgrValue(x));
    if (mgrValue(low) >= mgrValue(p)) return "독립리그로";
    U.splice(U.indexOf(low), 1);
  }
  p.lv = 2;
  U.push(p);
  return "울산 웨일즈 입단";
}

// 웨이버 결과 내기 (달 시작 mgrMonthPrep, 비시즌 끝 mgrEndOffseason). 내 구단 소식을 돌려줌
function mgrWaiverRun(mgr) {
  const W = mgr.waiver || [];
  if (!W.length) return [];
  mgr.waiver = []; // 여기서 생기는 연쇄 방출은 다음 차례에
  const my = mgrMy(mgr);
  const order = mgrWaiverOrder(mgr);
  const news = [];
  const done = [];
  for (const w of W) {
    const p = w.p;
    let to = null;
    for (const name of order) {
      if (name === w.from) continue;
      const t = mgrTeamOf(mgr, name);
      if (t === my && w.claim && mgrSpendNo(mgr, my, p.sal)) {
        news.push(`📋 웨이버 클레임 취소: ${p.name}. ${mgrSpendNo(mgr, my, p.sal)}`); // salary.js: 예산·샐러리캡
        continue;
      }
      if (t === my ? w.claim : mgrWaiverWant(mgr, t, p)) {
        to = t;
        break;
      }
    }
    const fromShort = mgrShort(w.from);
    if (to) {
      if (to.players.length >= MGR_RULES.squad) {
        const cut = mgrWaiverCut(mgr, to, p);
        if (cut) {
          mgrWaive(mgr, to, cut);
          if (to === my) news.push(`📋 자리를 만들려고 ${mgrJ(cut.name, "을")} 웨이버 공시했어요.`);
        }
      }
      Object.assign(p, { lv: 2, mood: 60, d2: mgr.year }); // d2: 올해 데려온 선수는 겨울 정리 때 바로 안 내보냄
      to.players.push(p);
      if (to !== my) mgrCoachLineup(to);
      done.push(`${p.name} (${mgrPos(p)}) ${fromShort} → ${mgrShort(to.name)}`);
      if (my && w.from === my.name) news.push(`📋 웨이버: ${mgrJ(mgrShort(to.name), "이")} ${mgrJ(p.name, "을")} 데려갔어요. 연봉도 그쪽이 이어받아요.`);
      if (to === my) news.push(`📋 웨이버 클레임 성공: ${p.name} (${mgrPos(p)}, 만 ${p.age}세, ${fromShort} 출신) 2군 합류`);
      else if (w.claim) news.push(`📋 웨이버 클레임 실패: ${mgrJ(p.name, "은")} 순번이 앞선 ${mgrJ(mgrShort(to.name), "이")} 먼저 데려갔어요.`);
      continue;
    }
    const from = mgrTeamOf(mgr, w.from);
    const dead = ["season", "break"].includes(w.ph) ? Math.round((p.sal * (6 - w.mi)) / 6) : 0;
    if (dead && from) from.adj = (from.adj || 0) + dead;
    const dest = mgrWaiverFree(mgr, p);
    if (my && w.from === my.name)
      news.push(
        `📋 웨이버: 아무도 ${mgrJ(p.name, "을")} 안 데려가 자유계약선수가 됐어요 (${dest}).${dead ? ` 남은 연봉 ${fmtMoney(dead)}은 우리가 내요.` : ""}`,
      );
    if (w.claim) news.push(`📋 웨이버 클레임 실패: ${p.name}`);
  }
  if (done.length) mgrMail(mgr, `웨이버 공시 결과 (${done.length}명 이적)`, done.join("\n"), "news");
  return news;
}

// 다른 구단의 시즌 중 방출 (달 마감 mgrCloseMonth). 2군에서 자리만 차지하는 베테랑을 가끔 내보냄
// over: 정원 넘친 구단만 정리 (올스타 휴식기 제대 복귀 뒤)
function mgrWaiverAi(mgr, over) {
  const S = mgr.season;
  if (!S || S.mi > 5) return;
  for (const t of mgrTeams(mgr)) {
    if (t.name === mgr.team) continue;
    // 정원 넘친 구단(상무 제대 등)은 정원까지 정리, 아니면 가끔 한 명
    let n = Math.max(0, t.players.length - MGR_RULES.squad);
    if (!n && !over && Math.random() < MGR_WAIVER.aiMonth) n = 1;
    for (let i = 0; i < n; i++) {
      const pool = t.players.filter((p) => p.lv === 2 && !p.frn && !p.focus && !p.faDue && p.age >= (i ? 22 : 27) && p.rk !== mgr.year && p.d2 !== mgr.year);
      if (!pool.length) break;
      const out = mgrBest(pool, (p) => -mgrValue(p));
      mgrWaive(mgr, t, out);
    }
  }
}
