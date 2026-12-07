// =============================================
// dataroom.js : 구단 데이터실 · 전력분석 미팅 (v1.15)
// - 달마다 그 달 제일 많이 만나는 상대(같으면 순위 가까운 팀) 하나를 집중 분석 → S.dr
//   가을야구는 내 시리즈마다 상대 분석 → P.dr
// - 리포트: 상대 타선 경향(컨택·파워·선구·주루, 작전 성향) + 추천 수비·투수 운용
//   데이터실 수준(team.lab 0~3)·분석가 출신·data 특성이 높을수록 추천이 맞을 확률 ↑. 틀릴 수도 있음
// - 감독이 진행 탭 상자에서 수비·투수 운용을 고름 → 그 상대 경기 승률에 반영 (mgrDrEdge)
//   맞히면 경기당 +2.5%p, 엉뚱하면 -1.2%p, 평소대로면 0. 불펜 총력은 필승조 피로가 쌓임
// - KBO는 2024년부터 수비 시프트 제한 (2루 양쪽 내야수 2명씩, 내야 흙 안). 그래서 극단 시프트는 없고 외야·한 걸음 조정만
// - 달이 끝나면 그 상대 전적 + 실제 경향 공개 (다음엔 데이터실을 믿을지 판단)
// =============================================

const MGR_DR = {
  hit: 0.025, // 맞힌 선택 하나당 경기 승률 보정
  miss: -0.012, // 엉뚱한 선택
  quickFat: 6, // 불펜 총력: 그 달 필승조 피로 +
  labCost: [0, 30000, 50000, 80000], // 데이터실 다음 단계 투자비 (만원): 1단계 3억, 2단계 5억, 3단계 8억
};

// 고를 수 있는 것 (std = 평소대로)
const MGR_DR_SHIFT = {
  std: { name: "평소 수비", desc: "정위치. 손해도 이득도 없음" },
  pull: { name: "당겨치기 대비", desc: "외야를 당겨치는 쪽으로 돌리고 내야는 규정 안에서 한 걸음씩. 거포 위주 타선에 강함" },
  in: { name: "전진 수비·주자 견제", desc: "내야 전진, 퀵모션·견제 강화. 발 빠르고 번트·도루 잦은 팀에 강함" },
};
const MGR_DR_PITCH = {
  std: { name: "평소대로", desc: "로테이션·불펜 그대로" },
  edge: { name: "유인구·코너 승부", desc: "존 밖으로 끌어내기. 잘 참지 못하는 공격적인 타선에 강함" },
  zone: { name: "정면 승부", desc: "초구 스트라이크, 볼넷 안 줌. 잘 참지만 한 방이 없는 타선에 강함" },
  quick: { name: "선발 짧게·불펜 총력", desc: "세 번째 타석 전에 끊음. 컨택 좋은 타선에 강하지만 불펜이 지침" },
};

const mgrLab = (team) => (team && team.lab !== undefined ? team.lab : 1);

// 리포트가 맞을 확률
function mgrDrAcc(mgr, my) {
  return clamp(0.55 + mgrLab(my) * 0.12 + (mgr.bg === "analyst" ? 0.1 : 0) + (mgr.traits.data || 0) * 0.05, 0.5, 0.95);
}

// 타선 평균 (선발 9명)
function mgrDrLine(team) {
  const lu = team.lineup.map((s) => mgrFind(team, s.id)).filter(Boolean);
  const avg = (k) => (lu.length ? lu.reduce((s, p) => s + p.stats[k], 0) / lu.length : 55);
  return { con: avg("contact"), pow: avg("power"), eye: avg("eye"), spd: avg("speed") };
}

// 불펜 위 5명 평균
function mgrDrPen(team) {
  const pen = mgrActive(team)
    .filter((p) => !p.bat && !team.rot.includes(p.id))
    .map((p) => mgrOvr(p))
    .sort((a, b) => b - a)
    .slice(0, 5);
  return pen.length ? pen.reduce((s, v) => s + v, 0) / pen.length : 55;
}

// 진짜 경향 (리그 평균과 비교). 불펜 총력은 우리 불펜도 봄
function mgrDrTruth(mgr, opp, my) {
  const all = mgrTeams(mgr).map(mgrDrLine);
  const lg = {};
  for (const k of ["con", "pow", "eye", "spd"]) lg[k] = all.reduce((s, x) => s + x[k], 0) / all.length;
  const o = mgrDrLine(opp);
  const d = { con: o.con - lg.con, pow: o.pow - lg.pow, eye: o.eye - lg.eye, spd: o.spd - lg.spd };
  const small = (opp.tact.steal - 1 + (opp.tact.bunt - 1)) * 1.5;
  const sc = { pull: (d.pow - d.con) / 2 + d.pow / 3, in: d.spd / 2 + small };
  const shift = Math.max(sc.pull, sc.in) < 1 ? "std" : sc.pull >= sc.in ? "pull" : "in";
  const pen = my ? mgrDrPen(my) - mgrTeams(mgr).reduce((s, t) => s + mgrDrPen(t), 0) / 10 : 0;
  const pc = { edge: -d.eye / 1.5 + d.pow / 4, zone: d.eye / 1.5 - d.pow / 3, quick: d.con / 1.5 + pen / 2 };
  const top = Object.keys(pc).sort((a, b) => pc[b] - pc[a])[0];
  return { d, shift, pitch: pc[top] < 1 ? "std" : top };
}

// 리포트 만들기 (난수는 여기서 한 번만. 저장해 두니까 다시 그려도 같음)
function mgrDrMake(mgr, opp, why) {
  const my = mgrMy(mgr);
  const T = mgrDrTruth(mgr, opp, my);
  const acc = mgrDrAcc(mgr, my);
  const fake = (truth, keys) => (Math.random() < acc ? truth : pick(keys.filter((k) => k !== truth)));
  const noise = (v) => Math.round(v + gauss() * (1 - acc) * 7);
  return {
    opp: opp.name,
    why,
    acc: Math.round(acc * 100),
    seen: { con: noise(T.d.con), pow: noise(T.d.pow), eye: noise(T.d.eye), spd: noise(T.d.spd) },
    small: opp.tact.steal + opp.tact.bunt > 2,
    recS: fake(T.shift, Object.keys(MGR_DR_SHIFT)),
    recP: fake(T.pitch, Object.keys(MGR_DR_PITCH)),
    shift: "std",
    pitch: "std",
    tS: T.shift,
    tP: T.pitch,
  };
}

// 이번 달 집중 분석 상대: 제일 많이 만나는 팀, 같으면 순위 가까운 팀
function mgrDrTarget(mgr) {
  const S = mgr.season;
  const teams = mgrTeams(mgr);
  const me = MGR_KBO.indexOf(mgr.team);
  const cnt = {};
  for (let d = S.mi * MGR_RULES.monthGames; d < (S.mi + 1) * MGR_RULES.monthGames; d++)
    for (const [h, a] of mgrPairs(d)) {
      if (h === me) cnt[a] = (cnt[a] || 0) + 1;
      if (a === me) cnt[h] = (cnt[h] || 0) + 1;
    }
  const st = mgrStandings(mgr);
  const played = st.some((t) => t.w + t.l);
  const rankOf = (name) => (played ? st.find((t) => t.name === name).rank : S.projRank ? S.projRank[name] : 5);
  const myRank = rankOf(mgr.team);
  const keys = Object.keys(cnt).map(Number);
  keys.sort((x, y) => cnt[y] - cnt[x] || Math.abs(rankOf(teams[x].name) - myRank) - Math.abs(rankOf(teams[y].name) - myRank));
  return keys.length ? { team: teams[keys[0]], n: cnt[keys[0]] } : null;
}

// 달 시작 전 리포트 (캠프 시작 · 달 마감 뒤에 부름)
function mgrDrMonth(mgr) {
  const S = mgr.season;
  if (!mgrMy(mgr) || !S || S.mi >= MGR_RULES.months.length) return;
  const t = mgrDrTarget(mgr);
  if (!t) return;
  S.dr = mgrDrMake(mgr, t.team, `${MGR_RULES.months[S.mi]}월 ${t.n}경기`);
  S.dr.mi = S.mi;
}

// 가을야구 내 시리즈 시작 (season.js mgrPostRound)
function mgrDrSeries(mgr, oppName) {
  const P = mgr.season.post;
  if (!P || !mgrMy(mgr)) return;
  P.dr = mgrDrMake(mgr, mgrTeamOf(mgr, oppName), MGR_ROUNDS[P.stage]);
}

// 지금 진행 탭에 보여 줄 리포트
function mgrDrNow(mgr) {
  const S = mgr.season;
  if (!S || !mgrMy(mgr)) return null;
  if (mgr.phase === "post") return S.post && S.post.g && S.post.dr ? S.post.dr : null;
  if (!["camp", "season", "break"].includes(mgr.phase) || S.played) return null;
  return S.dr && S.dr.mi === S.mi ? S.dr : null;
}

// 고른 것이 맞았는지 → 경기 승률 보정 (내 쪽 기준)
function mgrDrScore(dr) {
  if (!dr) return 0;
  const one = (k, truth) => (k === "std" ? 0 : k === truth ? MGR_DR.hit : MGR_DR.miss);
  return one(dr.shift, dr.tS) + one(dr.pitch, dr.tP);
}

// 정규시즌 경기 하나: 홈팀 기준 보정 (team-sim.js mgrPlayMonth)
function mgrDrEdge(mgr, home, away) {
  const dr = mgr.season && mgr.season.dr;
  if (!dr || dr.mi !== mgr.season.mi) return 0;
  if (home.name === mgr.team && away.name === dr.opp) return mgrDrScore(dr);
  if (away.name === mgr.team && home.name === dr.opp) return -mgrDrScore(dr);
  return 0;
}

// 가을야구 한 경기 (season.js mgrPostGamePlay)
function mgrDrPostEdge(mgr, oppName) {
  const P = mgr.season.post;
  return P && P.dr && P.dr.opp === oppName ? mgrDrScore(P.dr) : 0;
}

// 달 마감: 그 상대 전적, 진짜 경향 공개, 불펜 총력 피로 (team-sim.js mgrCloseMonth)
function mgrDrClose(mgr) {
  const S = mgr.season;
  const dr = S.dr;
  const my = mgrMy(mgr);
  if (!dr || dr.mi !== S.mi || !my || !S.month) return null;
  const g = S.month.games.filter((x) => x.opp === dr.opp);
  const w = g.filter((x) => x.win).length;
  if (dr.pitch === "quick")
    for (const id of [my.closer, ...my.setup]) {
      const p = mgrFind(my, id);
      if (p) p.fat = clamp(p.fat + MGR_DR.quickFat, 0, 100);
    }
  const said = (k, truth, names) => (k === "std" ? "" : `${names[k].name} ${k === truth ? "✅" : "❌"}`);
  const picks = [said(dr.shift, dr.tS, MGR_DR_SHIFT), said(dr.pitch, dr.tP, MGR_DR_PITCH)].filter(Boolean);
  const right = dr.recS === dr.tS && dr.recP === dr.tP;
  dr.done = { w, l: g.length - w };
  return `📊 데이터실: ${mgrShort(dr.opp)}전 ${w}승 ${g.length - w}패${picks.length ? ` (${picks.join(", ")})` : " (평소대로)"}. 실제로 맞는 답은 수비 '${MGR_DR_SHIFT[dr.tS].name}', 투수 '${MGR_DR_PITCH[dr.tP].name}'${right ? ". 리포트가 정확했어요" : ". 리포트가 일부 빗나갔어요"}.`;
}

// 고르기 (ui/manager-dataroom.js)
function mgrDrSet(mgr, key, v) {
  const dr = mgrDrNow(mgr);
  if (!dr) return;
  if (key === "shift" && MGR_DR_SHIFT[v]) dr.shift = v;
  if (key === "pitch" && MGR_DR_PITCH[v]) dr.pitch = v;
  if (key === "rec") {
    dr.shift = dr.recS;
    dr.pitch = dr.recP;
  }
}

// 데이터실 투자 (비시즌 프런트 탭, 겨울에 한 번). 구단 예산에서 나감. 모기업 사정 좋으면 잘 됨 (owner.js)
function mgrLabInvest(mgr) {
  const my = mgrMy(mgr);
  const O = mgr.season.off;
  if (!my || !O || mgr.phase !== "offseason") return { ok: false, text: "비시즌에만 할 수 있어요." };
  if (O.lab) return { ok: false, text: "올겨울은 이미 요청했어요." };
  const lv = mgrLab(my);
  if (lv >= 3) return { ok: false, text: "데이터실은 이미 리그 최고 수준이에요." };
  O.lab = true;
  const cost = MGR_DR.labCost[lv + 1];
  const biz = mgrOwn(my).biz;
  const chance = clamp(0.35 + mgr.trust / 250 + (biz - 50) / 120 + (mgr.bg === "analyst" ? 0.15 : 0), 0.1, 0.9);
  if (Math.random() >= chance) return { ok: false, text: '단장: "그룹 결재가 안 났습니다. 장비 예산은 내년에 다시 올려 보죠."' };
  my.lab = lv + 1;
  my.budget -= cost;
  const text = `데이터실 ${lv + 1}단계 투자 승인 (${fmtMoney(cost)}, 선수단 예산에서 빠짐). 트래킹 장비와 분석원이 늘어 리포트가 더 정확해져요.`;
  mgrMail(mgr, "[데이터실] 투자 승인", text, "front");
  return { ok: true, text };
}
