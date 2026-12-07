// =============================================
// pundit.js : 해설위원 패널 (매년 개막 전 순위 예측, 가을야구 시리즈 몇 대 몇 예측, 시즌 끝 성적표)
// mgr.pundits = { list: [해설위원 4명], gone: [그만둔 사람 이름] }
//   해설위원 = { id, name, bio, style, fav, from, until, rk: 순위 적중 누적, ch: 우승 적중, sw: 시리즈 승자 적중, sx: 스코어 적중, sn: 예측한 시리즈 수 }
// S.pred = [{ id, name, order: [1위~10위 구단 이름] }]  /  S.post.preds[stage] = [{ id, name, win, lose, w, l }]
// 처음엔 실제 해설위원(REAL_PUNDITS)이 앉고, 그만두면 다른 실제 해설위원 → 리그에서 은퇴한 이름난 선수(mgr.alumni) → 가상 인물 순으로 채움
// 가상 인물 이름이 실제 해설위원과 겹치지 않게 MGR_PUNDIT_BLOCK 으로 막음
// =============================================

const MGR_PUNDIT_N = 4;
const MGR_PUNDIT_BLOCK = [
  "정민철",
  "정우영",
  "이순철",
  "허구연",
  "안경현",
  "이대형",
  "박재홍",
  "양준혁",
  "이동현",
  "장성호",
  "김선우",
  "박용택",
  "이종범",
  "민훈기",
  "한명재",
  "이용철",
  "김태균",
  "윤석민",
  "손혁",
  "이병규",
  "이효봉",
  "김재현",
  "최원호",
  "봉중근",
  "유희관",
  "정근우",
  "이택근",
  "이상훈",
  "김상훈",
  "양상문",
  "심재학",
  "이광용",
  "권성욱",
  "윤희상",
  "오재원",
  "박찬호",
  "이대호",
];

// 예측 성향. noise: 예상 승률에 섞는 흔들림 / name: 화면에 보이는 별명
const MGR_PUNDIT_STYLES = {
  data: { name: "데이터파", noise: 0.012 },
  gut: { name: "감 믿는 파", noise: 0.03 },
  homer: { name: "친정팀 사랑", noise: 0.018 },
  contra: { name: "역발상", noise: 0.022 },
};

// 은퇴 선수 기록 (offseason.js 은퇴 때). 통산 WAR 12 넘는 선수만, 최근 20명
function mgrAlumniAdd(mgr, team, p) {
  const war = round(
    p.hist.reduce((s, h) => s + (h.WAR || 0), 0),
    1,
  );
  if (war < 12 || p.frn) return;
  if (!mgr.alumni) mgr.alumni = [];
  mgr.alumni.push({ name: p.name, bat: p.bat, pos: mgrPos(p), team: team.name, war, y: mgr.year });
  if (mgr.alumni.length > 20) mgr.alumni.shift();
}

function mgrPunditNew(mgr) {
  const P = mgr.pundits;
  const taken = {};
  for (const n of [...MGR_PUNDIT_BLOCK, ...P.list.map((x) => x.name), ...P.gone]) taken[n] = true;
  const id = (P.seq = (P.seq || 0) + 1);
  const tenure = 4 + Math.floor(Math.random() * 5);
  // 패널 성향이 겹치지 않게: 지금 없는 성향부터
  const have = P.list.map((x) => x.style);
  const missing = Object.keys(MGR_PUNDIT_STYLES).filter((k) => !have.includes(k));
  const style = pick(missing.length ? missing : Object.keys(MGR_PUNDIT_STYLES));
  const base = { id, style, from: mgr.year, until: mgr.year + tenure, rk: 0, ch: 0, sw: 0, sx: 0, sn: 0, new: true };
  // 1순위: 실제 해설위원 (js/data/real-players.js REAL_PUNDITS). 아직 안 나왔고 만 70세 아래인 사람
  const used = new Set([...P.list.map((x) => x.name), ...P.gone]);
  const reals = REAL_PUNDITS.map((s) => {
    const [name, bio, st, born, fav] = s.split("/");
    return { name, bio, style: st, born: Number(born), fav };
  }).filter((x) => !used.has(x.name) && mgr.year - x.born <= 70);
  const real = reals.filter((x) => x.style === style)[0] || (reals.length && Math.random() < 0.7 ? pick(reals) : null);
  if (real) return { ...base, name: real.name, bio: real.bio, style: real.style, fav: real.fav };
  // 2순위: 리그에서 은퇴한 이름난 선수 / 3순위: 가상 인물
  const alum = style !== "contra" && (mgr.alumni || []).find((a) => !taken[a.name] && mgr.year - a.y >= 1);
  if (alum)
    return {
      ...base,
      name: alum.name,
      fav: alum.team,
      bio: `${alum.bat ? "타자" : "투수"} 출신 · 前 ${mgrShort(alum.team)} ${alum.pos} (통산 WAR ${alum.war})`,
    };
  const fav = pick(MGR_KBO);
  const player =
    Math.random() < 0.5
      ? `투수 출신 · 前 ${mgrShort(fav)} (통산 ${60 + Math.floor(Math.random() * 90)}승)`
      : `타자 출신 · 前 ${mgrShort(fav)} (통산 ${80 + Math.floor(Math.random() * 200)}홈런)`;
  const bio = { data: pick(["전력분석원 출신", "前 구단 데이터팀장"]), contra: pick(["야구 전문 기자 출신", "前 독립리그 감독"]), gut: player, homer: player }[
    style
  ];
  return { ...base, name: mgrFreshName(taken), fav, bio };
}

// 순위 예측 하나: 예상 승률(S.proj)에 성향만큼 흔들림을 섞어 정렬
function mgrPunditOrder(mgr, pd) {
  const S = mgr.season;
  const st = MGR_PUNDIT_STYLES[pd.style] || MGR_PUNDIT_STYLES.gut;
  const v = {};
  for (const name of Object.keys(S.proj)) {
    v[name] = S.proj[name] + (Math.random() * 2 - 1) * st.noise;
    if (pd.style === "homer" && name === pd.fav) v[name] += 0.03;
  }
  const order = Object.keys(v).sort((a, b) => v[b] - v[a]);
  // 역발상: 예상 4~6위 중 한 팀을 우승 후보로
  if (pd.style === "contra" && order.length >= 6) {
    const dark = order.splice(3 + Math.floor(Math.random() * 3), 1)[0];
    order.unshift(dark);
  }
  return order;
}

// 개막 전 (season.js mgrNewSeason, mgrSetOutlook 뒤). 해설위원 교체 → 순위 예측 → 신문
function mgrPunditSeason(mgr) {
  if (!mgr.pundits) mgr.pundits = { list: [], gone: [] };
  const P = mgr.pundits;
  const S = mgr.season;
  const bye = [];
  for (const pd of [...P.list]) {
    if (pd.until > mgr.year) continue;
    P.list.splice(P.list.indexOf(pd), 1);
    P.gone.push(pd.name);
    if (P.gone.length > 40) P.gone.shift();
    bye.push(pd);
  }
  for (const pd of P.list) pd.new = false;
  const first = !P.list.length && !bye.length;
  while (P.list.length < MGR_PUNDIT_N) {
    const pd = mgrPunditNew(mgr);
    if (first) pd.until = mgr.year + 2 + P.list.length * 2 + Math.floor(Math.random() * 3); // 처음엔 한꺼번에 안 바뀌게 계약을 엇갈리게
    P.list.push(pd);
  }
  S.pred = P.list.map((pd) => ({ id: pd.id, name: pd.name, order: mgrPunditOrder(mgr, pd) }));

  // 신문: 우승 후보 몰표 or 춘추전국
  const votes = {};
  for (const x of S.pred) votes[x.order[0]] = (votes[x.order[0]] || 0) + 1;
  const top = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
  const head =
    votes[top] >= 3
      ? `해설위원 ${votes[top]}명 "올해 우승은 ${mgrShort(top)}"`
      : votes[top] === 2
        ? `${mgrShort(top)} 우승 후보 1순위… 해설위원 예측은 엇갈려`
        : "우승 후보 춘추전국… 해설위원 4인 예측 제각각";
  const items = S.pred.map((x) => {
    const pd = P.list.find((y) => y.id === x.id);
    return {
      h: `${x.name} (${MGR_PUNDIT_STYLES[pd.style].name})`,
      b: `1위 ${mgrShort(x.order[0])} · 2위 ${mgrShort(x.order[1])} · 3위 ${mgrShort(x.order[2])} · 꼴찌 ${mgrShort(x.order[x.order.length - 1])}`,
    };
  });
  for (const pd of bye)
    items.push({
      h: `${pd.name} 해설위원, 마이크 내려놓는다`,
      b: `${pd.from}년부터 ${mgr.year - pd.from}시즌. 순위 적중 ${pd.rk}팀, 시리즈 적중 ${pd.sw}/${pd.sn}`,
    });
  for (const pd of P.list.filter((y) => y.new && !first)) items.push({ h: `새 얼굴 ${pd.name} 해설위원 합류`, b: pd.bio });
  mgrPaperAdd(mgr, { tag: "예측", head, sub: `${mgr.year} 시즌 개막 전 해설위원 순위 예측`, items });
}

// 캠프 보고서 한 줄: 해설위원들이 본 우리 팀 순위
function mgrPunditCampLine(mgr) {
  const S = mgr.season;
  if (!S.pred || !mgr.team) return "";
  return `🎙️ 해설위원 예측: ${S.pred.map((x) => `${x.name} ${x.order.indexOf(mgr.team) + 1}위`).join(" · ")}`;
}

// 가을야구 시리즈 예측 (season.js mgrPostRound, 시리즈 치르기 전)
function mgrPunditSeries(mgr, stage, high, low) {
  const P = mgr.season.post;
  if (!P.preds) P.preds = {};
  if (P.preds[stage] || !mgr.pundits) return P.preds[stage] || [];
  const need = MGR_POST_NEED[stage];
  const base = mgrLog5(mgrStrength(mgrTeamOf(mgr, high)), mgrStrength(mgrTeamOf(mgr, low))) + 0.015;
  P.preds[stage] = mgr.pundits.list.map((pd) => {
    const st = MGR_PUNDIT_STYLES[pd.style] || MGR_PUNDIT_STYLES.gut;
    let p = base + (Math.random() * 2 - 1) * st.noise * 4;
    if (pd.style === "homer" && pd.fav === high) p += 0.15;
    if (pd.style === "homer" && pd.fav === low) p -= 0.15;
    if (pd.style === "contra") p = 1 - p;
    const hi = p >= 0.5;
    const win = hi ? high : low;
    const lose = hi ? low : high;
    const w = hi ? need[0] : need[1];
    const maxL = (hi ? need[1] : need[0]) - 1;
    const margin = Math.abs(p - 0.5);
    const l = clamp(Math.round(maxL * (1 - margin * 5) + (Math.random() - 0.5)), 0, maxL);
    return { id: pd.id, name: pd.name, win, lose, w, l };
  });
  return P.preds[stage];
}

const mgrPredText = (x) => `${mgrShort(x.win)} ${x.w}:${x.l}`;

// 시리즈 뒤: 적중 기록. 신문·보고서용 글 목록을 돌려줌
function mgrPunditSeriesCheck(mgr, s) {
  const preds = (mgr.season.post.preds || {})[s.stage] || [];
  const w = s.winner === s.high ? s.wins[0] : s.wins[1];
  const l = s.winner === s.high ? s.wins[1] : s.wins[0];
  return preds.map((x) => {
    const pd = mgr.pundits && mgr.pundits.list.find((y) => y.id === x.id);
    const hit = x.win === s.winner;
    const exact = hit && x.l === l && x.w === w;
    if (pd && !x.done) {
      pd.sn++;
      if (hit) pd.sw++;
      if (exact) pd.sx++;
    }
    x.done = true;
    return `${exact ? "🎯" : hit ? "✅" : "❌"} ${x.name} ${mgrPredText(x)}`;
  });
}

// 시즌 결산 (front.js mgrSeasonReview): 순위 예측 성적표 신문
function mgrPunditReview(mgr) {
  const S = mgr.season;
  if (!S.pred || !S.final || !mgr.pundits) return;
  const rows = S.pred.map((x) => {
    const pd = mgr.pundits.list.find((y) => y.id === x.id);
    let err = 0;
    let exact = 0;
    x.order.forEach((t, i) => {
      const real = S.final.indexOf(t);
      err += Math.abs(real - i);
      if (real === i) exact++;
    });
    const champ = x.order[0] === S.champ;
    if (pd) {
      pd.rk += exact;
      if (champ) pd.ch++;
    }
    return { x, pd, err, exact, champ };
  });
  rows.sort((a, b) => a.err - b.err);
  const best = rows[0];
  const worst = rows[rows.length - 1];
  mgrPaperAdd(mgr, {
    tag: "성적표",
    head: `'족집게' ${best.x.name}, 올해 예측 1위… ${mgrJ(worst.x.name, "은")} "할 말이 없다"`,
    sub: `${mgr.year} 해설위원 순위 예측 채점 (작을수록 정확한 오차 합)`,
    items: rows.map((r) => ({
      h: `${r.x.name}: 오차 합 ${r.err}, 순위 딱 맞힘 ${r.exact}팀`,
      b: `우승 예측 ${mgrShort(r.x.order[0])} ${r.champ ? "✅ 적중" : "❌"}${r.pd ? ` · 시리즈 적중 통산 ${r.pd.sw}/${r.pd.sn}` : ""}`,
    })),
  });
}
