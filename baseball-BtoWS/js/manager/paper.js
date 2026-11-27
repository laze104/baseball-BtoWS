// =============================================
// paper.js : 스포츠신문 1면 (뉴스 탭), 개막 미디어데이, 기자회견
// mgr.papers = [{ w, paper, tag, head, sub, photo, items: [{ h, b }] }] 최근 30부
// 신문 이름은 전부 가상
// =============================================

const MGR_PAPERS = ["야구일보", "베이스볼데일리", "다이아몬드스포츠"];
const MGR_PAPER_KEEP = 30;

function mgrPaperAdd(mgr, paper) {
  if (!mgr.papers) mgr.papers = [];
  mgrPaperAt = 0; // 새 신문이 나오면 뉴스 탭은 최신호부터 (manager-news.js)
  mgr.paperNo = (mgr.paperNo || 0) + 1; // 몇 호인지 (지난 신문은 30부만 남겨도 번호는 계속 감)
  mgr.papers.unshift({ w: mgrWhen(mgr), paper: pick(MGR_PAPERS), tag: "", photo: "", items: [], no: mgr.paperNo, ...paper });
  if (mgr.papers.length > MGR_PAPER_KEEP) mgr.papers.length = MGR_PAPER_KEEP;
}

// 시즌 중 리그 기록 1위 (규정 타석·이닝은 치른 경기 수 기준)
function mgrPaperLeaders(mgr) {
  const all = [];
  let gp = 0;
  for (const t of mgrTeams(mgr)) {
    gp = Math.max(gp, t.w + t.l);
    for (const p of t.players) if (p.line) all.push({ p, t });
  }
  const top = (f, s, low) => {
    const list = all.filter(f);
    if (!list.length) return null;
    return mgrBest(list, (x) => (low ? -s(x) : s(x)));
  };
  return {
    gp,
    hr: top(
      (x) => x.p.bat,
      (x) => x.p.line.HR,
    ),
    avg: top(
      (x) => x.p.bat && x.p.line.PA >= gp * 3.1,
      (x) => x.p.line.AVG,
    ),
    era: top(
      (x) => !x.p.bat && x.p.line.outs >= gp * 3,
      (x) => x.p.line.ERA,
      true,
    ),
    win: top(
      (x) => !x.p.bat,
      (x) => x.p.line.W,
    ),
    sv: top(
      (x) => !x.p.bat,
      (x) => x.p.line.SV,
    ),
    war: top(
      () => true,
      (x) => x.p.line.WAR,
    ),
  };
}

// 이번 달 우리 팀에서 제일 잘한 타자·투수 (WAR)
function mgrPaperStar(my, bat) {
  const list = my.players.filter((p) => p.line && p.bat === bat && (bat ? p.line.PA >= 30 : p.line.outs >= 30));
  return list.length ? mgrBest(list, (p) => p.line.WAR) : null;
}

const mgrQ = (t) => `'${t}'`;

// 매달 결산 뒤 (people.js mgrMonthReport). fired: 이번 달에 경질됐나
function mgrPaperMonth(mgr, my, month, w, l, winRun, loseRun, fired) {
  const st = mgrStandings(mgr);
  const me = st.find((t) => t.name === my.name);
  const L = mgrPaperLeaders(mgr);
  const team = mgrShort(my.name);
  const S = mgr.season;
  const bat = mgrPaperStar(my, true);
  const pit = mgrPaperStar(my, false);
  const first = st[0];
  const second = st[1];
  let tag = "";
  let head;
  let sub;
  let photo = "";
  if (fired) {
    tag = "속보";
    head = `${team}, ${mgr.name} 감독 전격 경질`;
    sub = `${me.rank}위 부진 끝내 칼 빼 들어… 구단 "분위기 쇄신 필요"`;
  } else if (S.warn >= 2) {
    tag = "단독";
    head = `${mgr.name} 감독 경질설 '솔솔'… 운명의 한 달`;
    sub = `${team} ${me.rank}위 추락, 구단 고위층 "다음 달까지 지켜본다"`;
  } else if (winRun >= 7) {
    head = pick([
      `파죽의 ${winRun}연승… ${team}, 거칠 것이 없다`,
      `${mgrQ("지는 법을 잊었다")} ${team} ${winRun}연승 질주`,
      `${team} ${winRun}연승, 이게 ${mgr.name} 야구다`,
    ]);
    sub = `${month}월 ${w}승 ${l}패${me.rank === 1 ? ", 선두 굳히기" : `, ${me.rank}위까지 점프`}`;
  } else if (loseRun >= 7) {
    head = pick([
      `끝없는 추락… ${team} 어느새 ${loseRun}연패`,
      `${mgrQ("이러다 다 죽어")} ${team} ${loseRun}연패 늪`,
      `${team} ${loseRun}연패, 벤치는 속수무책`,
    ]);
    sub = `${month}월 ${w}승 ${l}패, ${me.rank}위… ${mgr.name} 감독 리더십 시험대`;
  } else if (me.rank === 1 && w >= l) {
    head = pick([
      `${team} 단독 선두 질주… ${mgrQ("올해는 다르다")}`,
      `1위 ${team}, 2위와 ${second ? Math.abs(second.gb) : 0}경기 차`,
      `독주 체제 ${team}, 적수가 안 보인다`,
    ]);
    sub = `${month}월에만 ${w}승. ${mgr.name} 감독 "아직 아무것도 이룬 게 없다"`;
  } else if (w - l >= 6) {
    head = `${team} ${month}월 ${w}승 ${l}패, ${mgrQ("미친 상승세")}`;
    sub = `${me.rank}위까지 올라서… 가을야구 판도 흔든다`;
  } else if (l - w >= 6) {
    head = `${team} ${month}월 ${w}승 ${l}패 부진… 팬심 싸늘`;
    sub = `${me.rank}위 처져, 반등 카드 절실`;
  } else if (L.hr && L.hr.p.line.HR >= L.gp * 0.28) {
    head = `${mgrQ("홈런 공장장")} ${L.hr.p.name}, 벌써 시즌 ${L.hr.p.line.HR}호`;
    sub = `${mgrShort(L.hr.t.name)} 거포, ${L.gp}경기 만에… 홈런왕 레이스 독주`;
    photo = `📸 ${mgrJ(L.hr.p.name, "이")} 홈런을 친 뒤 배트를 던지며 포효하고 있다`;
  } else {
    const prev = mgr.papers && mgr.papers.find((x) => x.lead);
    const same = prev && prev.lead === first.name;
    const chase = !second ? "독주" : second.gb === 0 ? `${mgrShort(second.name)} 승차 없이 바짝 추격` : `${mgrShort(second.name)} ${second.gb}경기 차 추격`;
    head = same
      ? pick([`${mgrShort(first.name)} 선두 수성… ${chase}`, `${mgrJ(mgrShort(first.name), "이")} 버틴다, 1위 굳히기… ${chase}`])
      : `새 주인 ${mgrShort(first.name)}, 선두 등극… ${chase}`;
    sub = `${mgrJ(team, "은")} ${month}월 ${w}승 ${l}패, ${me.rank}위`;
  }
  if (!photo) {
    const star = bat && pit ? (bat.line.WAR >= pit.line.WAR ? bat : pit) : bat || pit;
    if (star)
      photo = star.bat
        ? `📸 ${team} ${mgrJ(star.name, "이")} 적시타를 친 뒤 더그아웃을 향해 손을 들어 보이고 있다 (시즌 타율 ${fmtRate(star.line.AVG)})`
        : `📸 ${team} ${mgrJ(star.name, "이")} 이닝을 마친 뒤 주먹을 불끈 쥐고 있다 (시즌 평균자책 ${star.line.ERA.toFixed(2)})`;
  }

  const items = [];
  if (first && second) {
    const g5 = st[4] && st[5] ? st[5].gb - st[4].gb : 0;
    const five = st[5] ? ` 5위 ${mgrShort(st[4].name)}, 6위 ${mgrShort(st[5].name)}에 ${g5 ? `${g5}경기 앞섬` : "승차 없이 쫓김"}` : "";
    items.push({
      h: `${mgrShort(first.name)} ${first.w}승 ${first.l}패 1위`,
      b: `2위 ${mgrJ(mgrShort(second.name), "와")} ${second.gb ? `${second.gb}경기 차` : "승차 없음"}.${five}`,
    });
  }
  if (L.hr)
    items.push({
      h: `홈런 1위 ${L.hr.p.name}(${mgrShort(L.hr.t.name)}) ${L.hr.p.line.HR}개`,
      b: `타율 ${fmtRate(L.hr.p.line.AVG)}, OPS ${fmtRate(L.hr.p.line.OPS)}`,
    });
  if (L.avg)
    items.push({
      h: `타율 1위 ${L.avg.p.name}(${mgrShort(L.avg.t.name)}) ${fmtRate(L.avg.p.line.AVG)}`,
      b: L.avg.p.line.AVG >= 0.36 ? "꿈의 4할에 도전하나" : "타격왕 레이스 선두",
    });
  if (L.era)
    items.push({
      h: `평균자책 1위 ${L.era.p.name}(${mgrShort(L.era.t.name)}) ${L.era.p.line.ERA.toFixed(2)}`,
      b: `${L.era.p.line.W}승 ${L.era.p.line.L}패, ${fmtInnings(L.era.p.line.outs)}이닝`,
    });
  if (L.sv && L.sv.p.line.SV >= 5)
    items.push({ h: `세이브 1위 ${L.sv.p.name}(${mgrShort(L.sv.t.name)}) ${L.sv.p.line.SV}세이브`, b: "뒷문은 이 선수가 지킨다" });
  const last = st[st.length - 1];
  if (last && last.name !== my.name) items.push({ h: `꼴찌 ${mgrShort(last.name)}, 탈출구가 없다`, b: `${last.w}승 ${last.l}패. 감독 거취에 관심 쏠려` });
  const when = mgrWhen(mgr);
  for (const t of (mgr.trades || []).filter((x) => x.w === when).slice(0, 2))
    items.push({
      h: `[트레이드] ${mgrShort(t.a)}-${mgrShort(t.b)} ${t.ga.length}대${t.gb.length} 맞교환`,
      b: `${t.ga.join("·")} ↔ ${t.gb.join("·") || "현금"}`,
    });
  if (bat) items.push({ h: `${team} 이달의 타자 ${bat.name}`, b: `시즌 타율 ${fmtRate(bat.line.AVG)}, ${bat.line.HR}홈런, WAR ${round(bat.line.WAR, 1)}` });
  mgrPaperAdd(mgr, { tag, head, sub, photo, items: items.slice(0, 6), lead: first.name });
}

// 가을야구 시리즈 하나 끝날 때 (season.js mgrPostRound)
function mgrPaperSeries(mgr, s) {
  const win = mgrShort(s.winner);
  const lose = mgrShort(s.winner === s.high ? s.low : s.high);
  const w = s.winner === s.high ? s.wins[0] : s.wins[1];
  const l = s.winner === s.high ? s.wins[1] : s.wins[0];
  const name = MGR_ROUNDS[s.stage];
  const ks = s.stage === 3;
  const mine = s.winner === mgr.team || s.high === mgr.team || s.low === mgr.team;
  let head;
  if (ks) head = pick([`${win}, ${mgr.year} 한국시리즈 제패`, `${mgrQ("V")} ${win} 정상에 서다`, `${win} 우승! 가을의 주인공은 ${win}`]);
  else if (l === 0 && w >= 2) head = `${win}, ${lose} ${w}전 전승으로 꺾고 ${MGR_ROUNDS[s.stage + 1]} 간다`;
  else if (w + l === s.games.length && l === w - 1 && w >= 3) head = `${mgrQ("끝까지 갔다")} ${win}, 최종전 혈투 끝에 ${lose} 제압`;
  else head = `${win}, ${lose} 잡고 ${MGR_ROUNDS[s.stage + 1]} 진출`;
  const sub = `${name} ${w}승 ${l}패${mine && s.winner === mgr.team ? ` · ${mgr.name} 감독 "선수들이 해냈다"` : mine ? ` · 고개 숙인 ${mgr.name} 감독` : ""}`;
  mgrPaperAdd(mgr, {
    tag: ks ? "우승" : "",
    head,
    sub,
    photo: ks ? `📸 ${win} 선수단이 마운드로 뛰어나와 서로 얼싸안고 있다` : `📸 ${win} 선수들이 마지막 아웃을 잡은 뒤 하이파이브를 하고 있다`,
    items: [
      { h: `${name} 경기 결과`, b: s.games.join(", ") },
      ...(mgr.pundits ? [{ h: "해설위원 예측 채점", b: mgrPunditSeriesCheck(mgr, s).join(" · ") }] : []),
    ],
  });
}

// 시즌 결산 (front.js mgrSeasonReview)
function mgrPaperReview(mgr, L) {
  const S = mgr.season;
  const items = [];
  if (L.mvp) items.push({ h: `정규시즌 MVP ${L.mvp.p.name}(${mgrShort(L.mvp.t.name)})`, b: `WAR ${round(L.mvp.p.line.WAR, 1)}` });
  if (L.hr) items.push({ h: `홈런왕 ${L.hr.p.name}`, b: `${L.hr.p.line.HR}개` });
  if (L.avg) items.push({ h: `타격왕 ${L.avg.p.name}`, b: fmtRate(L.avg.p.line.AVG) });
  if (L.win) items.push({ h: `다승왕 ${L.win.p.name}`, b: `${L.win.p.line.W}승` });
  const my = mgrMy(mgr);
  if (my) {
    const rank = S.final.indexOf(my.name) + 1;
    items.push({ h: `${mgrShort(my.name)} 최종 ${rank}위`, b: S.post.mine || (rank <= 5 ? "가을야구 진출" : "가을야구 실패") });
  }
  mgrPaperAdd(mgr, {
    tag: "결산",
    head: `${mgr.year} KBO 리그 결산… ${S.champ ? `왕좌는 ${mgrShort(S.champ)}` : "시즌 끝"}`,
    sub: L.mvp ? `MVP는 ${L.mvp.p.name}, ${mgrQ("올해의 얼굴")}` : "",
    items,
  });
}

// ---------------------------------------------
// 개막 미디어데이 (season.js mgrNewSeason, 캠프 테마 다음에 물어봄)
// ---------------------------------------------
function mgrMediaDayAsk(mgr) {
  const my = mgrMy(mgr);
  const S = mgr.season;
  if (!my) return;
  const fav = Object.keys(S.projRank).sort((a, b) => S.projRank[a] - S.projRank[b])[0];
  const favText =
    fav === my.name
      ? `다른 감독들 절반이 우리 ${mgrJ(mgrShort(my.name), "를")} 우승 후보로 꼽았어요.`
      : `다른 감독들은 우승 후보로 ${mgrJ(mgrShort(fav), "를")} 많이 꼽았어요.`;
  mgrAsk(
    mgr,
    "mediaDay",
    `${mgr.year} KBO 미디어데이`,
    `개막을 앞두고 10개 구단 감독과 대표 선수들이 한자리에 모였어요. ${favText} 사회를 맡은 ${pick(REAL_CASTERS)} 캐스터가 묻네요. "${mgr.name} 감독님, 올 시즌 각오 한마디 부탁드립니다."`,
    [
      { id: "title", label: '"목표는 우승입니다"', detail: "팬들이 열광해요. 대신 3위 밖이면 거센 역풍이 불어요" },
      { id: "post", label: '"가을야구는 기본으로 가겠습니다"', detail: "팬심이 조금 올라요. 5위 밖이면 말이 나와요" },
      { id: "young", label: '"젊은 선수들이 크는 한 해로 만들겠습니다"', detail: "리빌딩 단장은 좋아하고, 팬들은 조금 실망해요" },
      { id: "dance", label: '"우승하면 팬들 앞에서 막춤 추겠습니다"', detail: "웃음이 터지고 팬심이 올라요. 우승하면 공약을 지켜야 해요" },
    ],
    {},
  );
}

// 시즌 결산 때 미디어데이 발언 결과. 보고서 줄을 돌려줌
function mgrMediaDayCheck(mgr, rank, champ) {
  const md = mgr.season.md;
  const out = [];
  if (md === "title") {
    if (champ) {
      mgr.fans = mgrClampStat(mgr.fans + 5);
      out.push("🎤 미디어데이 우승 공언을 지켰어요. 팬들이 '말한 대로 됐다'며 감격했어요. 팬심 +5");
    } else if (rank > 3) {
      mgr.fans = mgrClampStat(mgr.fans - 6);
      mgr.trust = mgrClampStat(mgr.trust - 2);
      out.push("🎤 미디어데이에서 우승을 외쳤는데 3위 밖이에요. 그 영상이 다시 돌고 있어요. 팬심 -6, 단장 신뢰 -2");
    }
  } else if (md === "post" && rank > 5) {
    mgr.fans = mgrClampStat(mgr.fans - 4);
    out.push("🎤 '가을야구는 기본'이라던 미디어데이 발언이 발목을 잡았어요. 팬심 -4");
  } else if (md === "dance" && champ) {
    mgr.fans = mgrClampStat(mgr.fans + 6);
    out.push("🕺 우승 축승회에서 막춤 공약을 지켰어요. 영상 조회수가 폭발했어요. 팬심 +6");
    mgrPaperAdd(mgr, {
      tag: "포토",
      head: `공약 지킨 ${mgr.name} 감독, 우승 막춤 화제`,
      sub: "축승회 무대서 '흥' 폭발… 팬들 '역대급 공약 이행'",
      photo: `📸 ${mgr.name} 감독이 축승회 무대에서 막춤을 추고 있다`,
    });
  }
  return out;
}

// 전반기 결산 기자회견 (season.js mgrStartBreak)
function mgrHalfPressAsk(mgr) {
  const my = mgrMy(mgr);
  if (!my) return;
  const me = mgrStandings(mgr).find((t) => t.name === my.name);
  mgrAsk(
    mgr,
    "pressHalf",
    "전반기 결산 기자회견",
    `올스타 휴식기를 맞아 기자들이 모였어요. 전반기 ${me.w}승 ${me.l}패, ${me.rank}위. 기자: "전반기에 점수를 매기신다면요?"`,
    [
      { id: "good", label: '"80점 주고 싶습니다"', detail: me.rank <= 5 ? "선수들이 뿌듯해해요" : "성적에 비해 후하다고 팬들이 비꼬아요" },
      { id: "low", label: '"50점입니다. 후반기에 채우겠습니다"', detail: "선수들 긴장감이 올라가요. 기분은 조금 떨어져요" },
      { id: "front", label: '"보강이 필요합니다" (프런트 압박)', detail: "단장은 불편해하지만 트레이드 제안이 들어올 수도 있어요" },
    ],
    { rank: me.rank },
  );
}

// 경질설 기자회견 (people.js mgrJobCheck 최후통첩 때)
function mgrHotSeatAsk(mgr) {
  mgrAsk(
    mgr,
    "pressHot",
    "경질설 기자회견",
    '기자: "구단이 최후통첩을 했다는 보도가 나왔습니다. 거취를 어떻게 보십니까?"',
    [
      { id: "calm", label: '"자리에 연연하지 않겠습니다"', detail: "팬들은 의연하다고 보지만 단장은 '포기했나' 해요" },
      { id: "trust", label: '"선수들을 믿습니다. 반드시 반등합니다"', detail: "선수단 기분이 올라요" },
      { id: "front", label: '"프런트와 충분히 소통하고 있습니다"', detail: "단장 신뢰가 조금 올라요" },
    ],
    {},
  );
}

MGR_HANDLERS.mediaDay = (mgr, item, opt) => {
  const my = mgrMy(mgr);
  mgr.season.md = opt;
  const team = my ? mgrShort(my.name) : "";
  if (opt === "title") mgr.fans = mgrClampStat(mgr.fans + 5);
  else if (opt === "post") mgr.fans = mgrClampStat(mgr.fans + 2);
  else if (opt === "young") {
    mgr.fans = mgrClampStat(mgr.fans - 2);
    if (my && my.gm === "rebuild") mgr.trust = mgrClampStat(mgr.trust + 3);
  } else mgr.fans = mgrClampStat(mgr.fans + 3);
  const heads = {
    title: [`${mgr.name} 감독 "목표는 우승" 출사표`, `${team}, 미디어데이서 우승 선언… 다른 감독들 '견제'`],
    post: [`${mgr.name} 감독 "가을야구는 기본"`, `${team} "올해는 5강 그 이상"`],
    young: [`${mgr.name} 감독 "젊은 선수들이 크는 해"`, `리빌딩 선언한 ${team}, 팬심은 반반`],
    dance: [`${mgr.name} 감독 "우승하면 막춤" 공약에 미디어데이 웃음바다`, `${mgrQ("막춤 공약")} ${mgr.name} 감독, 미디어데이 신스틸러`],
  };
  mgrPaperAdd(mgr, {
    tag: "미디어데이",
    head: pick(heads[opt]),
    sub: `${mgr.year} KBO 미디어데이… 10개 구단 사령탑 출사표`,
    photo: `📸 10개 구단 감독과 대표 선수들이 우승 트로피를 가운데 두고 포즈를 취하고 있다`,
  });
  const texts = {
    title: "기자들 플래시가 터졌어요. 기대치도 같이 올라갔어요.",
    post: "무난한 출사표였어요.",
    young: "리빌딩 방향을 분명히 했어요.",
    dance: "행사장이 웃음바다가 됐어요.",
  };
  return { title: "미디어데이 출사표", text: texts[opt], tone: "" };
};

MGR_HANDLERS.pressHalf = (mgr, item, opt) => {
  const my = mgrMy(mgr);
  if (!my) return { title: "기자회견", text: "", tone: "" };
  if (opt === "good") {
    if (item.data.rank <= 5) {
      mgrTeamMood(my, 3);
      return { title: "80점", text: "선수들이 감독 말에 힘을 얻었어요.", tone: "good" };
    }
    mgr.fans = mgrClampStat(mgr.fans - 3);
    return { title: "80점", text: '팬들이 "그 성적에 80점?"이라며 비꼬고 있어요.', tone: "bad" };
  }
  if (opt === "low") {
    mgrTeamMood(my, -2);
    mgr.trust = mgrClampStat(mgr.trust + 2);
    return { title: "50점", text: "선수단에 긴장감이 돌아요. 단장은 냉정한 평가를 좋게 봤어요.", tone: "" };
  }
  mgr.trust = mgrClampStat(mgr.trust - 2);
  const found = Math.random() < 0.6 && mgrTradeOffer(mgr, null);
  return {
    title: "보강 요청",
    text: found ? "단장이 떨떠름해하면서도 트레이드 제안 하나를 들고 왔어요." : "단장이 '언론 앞에서 할 얘기는 아니었다'며 불쾌해했어요.",
    tone: "",
  };
};

MGR_HANDLERS.pressHot = (mgr, item, opt) => {
  const my = mgrMy(mgr);
  if (opt === "calm") {
    mgr.fans = mgrClampStat(mgr.fans + 2);
    mgr.trust = mgrClampStat(mgr.trust - 1);
    return { title: "의연한 답변", text: "팬들은 담담한 태도를 좋게 봤어요.", tone: "" };
  }
  if (opt === "trust") {
    if (my) mgrTeamMood(my, 4);
    return { title: "선수들을 믿는다", text: "라커룸 분위기가 조금 살아났어요.", tone: "good" };
  }
  mgr.trust = mgrClampStat(mgr.trust + 2);
  return { title: "소통 중", text: "단장이 '그렇게 말해 줘서 고맙다'고 했어요.", tone: "" };
};
