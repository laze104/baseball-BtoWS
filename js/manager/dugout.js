// =============================================
// dugout.js : 우천 취소·더블헤더, 주장 선임, 사건사고 징계
// - 우천: 한 달 경기 수(24)는 그대로 두고, 비로 밀린 경기는 같은 달 더블헤더나 9월 잔여 경기로 친 걸로 셈
//   효과는 그 달 승률 보정 + 투수 피로. 장마 전(5월 끝) 로테이션 방침, 8월 끝 9월 더블헤더 방침을 물음
// - 주장: 캠프 때 지명 (team.cap). 리더 성격·고참일수록 매달 선수단 기분이 오름. 빠지면 다시 뽑음
// - 징계: 달 마감 때 가끔 사건사고 → 구단 자체 징계 수위 결정. 출장정지는 p.ban (남은 달 수)
// =============================================

// 달마다 평균 우천 취소 경기 (7월 장마)
const MGR_RAIN = { 4: 0.8, 5: 1.1, 6: 1.8, 7: 3, 8: 1.8, 9: 0.6 };

function mgrPoisson(m) {
  let n = 0;
  let p = Math.exp(-m);
  let s = p;
  const u = Math.random();
  while (u > s && n < 9) {
    n++;
    p *= m / n;
    s += p;
  }
  return n;
}

// ---------------------------------------------
// 1. 우천 취소·더블헤더 (mgrPlayMonth 에서 승률 계산 뒤)
// ---------------------------------------------
function mgrRainMonth(mgr, pct) {
  const S = mgr.season;
  const m = MGR_RULES.months[S.mi];
  const my = mgrMy(mgr);
  const notes = S.month.notes;
  for (const t of mgrTeams(mgr)) {
    if (S.mi === 0) t.owed = 0;
    const R = mgrPoisson(MGR_RAIN[m] || 0);
    let dh; // 이달 더블헤더 수
    if (m === 9) {
      const all = (t.owed || 0) + Math.round(R * 0.5);
      dh = Math.min(6, all);
      t.extra = all - dh; // 넘치는 건 10월 초 예비일로
      t.owed = 0;
    } else {
      dh = Math.min(R, Math.floor(R * 0.4 + Math.random() * 0.6));
      t.owed = (t.owed || 0) + R - dh;
    }
    const mine = t === my;
    const plan = (mine && S.rainPlan) || "five";
    const dp = (mine && S.dhPlan) || "spot";
    let d = 0;
    if (plan === "ace" && R >= 2) d += Math.min(R, 4) * 0.003;
    if (plan === "six") d -= 0.003;
    d -= dh * { spot: 0.0015, pen: 0.0005, rest: 0.0025 }[dp];
    pct[t.name] = clamp(pct[t.name] + d, 0.25, 0.75);
    // 피로 (다음 달 성적에 반영)
    const sps = t.rot.map((id) => mgrFind(t, id)).filter(Boolean);
    if (plan === "ace" && R >= 2 && sps[0]) {
      sps[0].fat = clamp(sps[0].fat + R * 4, 0, 100);
      if (R >= 3) sps[0].risk = true;
    }
    if (plan === "six") for (const p of sps) p.fat = Math.max(0, p.fat - 10);
    let spot = null;
    if (dh) {
      const pen = t.players.filter((p) => p.lv === 1 && !p.bat && !t.rot.includes(p.id));
      for (const p of pen) p.fat = clamp(p.fat + { spot: 2, pen: 6, rest: 3 }[dp] * dh, 0, 100);
      if (dp === "pen" && dh >= 3) for (const p of pickMany(pen, 2)) p.risk = true;
      if (dp === "rest")
        for (const s of t.lineup) {
          const p = mgrFind(t, s.id);
          if (p) p.fat = Math.max(0, p.fat - dh * 4);
        }
      if (dp === "spot") {
        spot = mgrBest(
          t.players.filter((p) => p.lv === 2 && !p.bat && !p.il && !p.ban),
          (p) => mgrOvr(p) + (mgrIsProspect(p) ? 3 : 0),
        );
        if (spot) spot.mpt = Math.min(1, (spot.mpt || 0) + 0.15 * dh); // 1군 선발 경험
      }
    }
    if (!mine || (!R && !dh)) continue;
    let line = `☔ ${m}월 우천 취소 ${R}경기`;
    if (m === 9)
      line = `🗓️ 9월 잔여 경기 일정: 더블헤더 ${dh}번${R ? ` (이달 우천 취소 ${R}경기 포함)` : ""}${t.extra ? `, ${t.extra}경기는 10월 초 예비일에` : ""}`;
    else if (R) line += dh ? ` · 그중 ${dh}경기는 이달 더블헤더로, ${R - dh}경기는 9월로 밀림` : " · 전부 9월 잔여 경기로 밀림";
    if (dh) line += ` · 더블헤더 2차전은 ${{ spot: `대체 선발${spot ? ` ${spot.name}` : ""}`, pen: "불펜 총동원", rest: "주전 휴식 라인업" }[dp]}`;
    if (plan === "ace" && R >= 2) line += ` · 비 온 날 덕에 에이스 ${sps[0] ? sps[0].name : ""} 당겨 씀`;
    notes.push(line);
  }
}

// 달 마감 때 다음 달을 위한 질문 (team-sim.js mgrCloseMonth, S.mi 올린 뒤)
function mgrRainAsks(mgr) {
  const S = mgr.season;
  const my = mgrMy(mgr);
  if (!my || mgr.phase !== "season") return;
  if (S.mi === 2)
    mgrAsk(
      mgr,
      "rainPlan",
      "장마철 로테이션 운용",
      `6~7월 장마가 다가와요. 비로 경기가 밀리면 선발 순서를 어떻게 할까요? 지금까지 9월로 밀린 경기 ${my.owed || 0}경기.`,
      [
        { id: "five", label: "5인 로테이션 그대로", detail: "코치진 추천. 순서대로 던지고 쉬는 날은 그냥 쉬어요" },
        { id: "ace", label: "비 오면 에이스 당겨 쓰기", detail: "쉬는 날이 생길 때마다 에이스가 한 번 더 던져요. 이기기는 쉽지만 에이스가 지쳐요" },
        { id: "six", label: "6인 로테이션", detail: "선발들이 푹 쉬어서 여름을 잘 버텨요. 대신 약한 6선발이 끼어요" },
      ],
      {},
    );
  if (S.mi === 5)
    mgrAsk(
      mgr,
      "dhPlan",
      "9월 잔여 경기 더블헤더",
      `비로 밀린 경기가 ${my.owed || 0}경기예요. 9월에 더블헤더로 몰아서 치러요. 확대 엔트리로 ${MGR_RULES.activeSept}명까지 쓸 수 있어요. 2차전은 어떻게 버틸까요?`,
      [
        { id: "spot", label: "2군에서 대체 선발", detail: "코치진 추천. 2군 투수가 1군 선발 경험을 쌓아요" },
        { id: "pen", label: "불펜 총동원", detail: "2차전도 이길 확률이 높지만 불펜이 지치고 다칠 수 있어요" },
        { id: "rest", label: "2차전은 주전 휴식", detail: "가을야구를 위해 주전 체력을 아껴요. 2차전은 지기 쉬워요" },
      ],
      {},
    );
}

Object.assign(MGR_HANDLERS, {
  rainPlan(mgr, item, opt) {
    mgr.season.rainPlan = opt;
    const t = { five: "순서대로 가요.", ace: "에이스가 비 오는 날을 기다려요.", six: "6선발을 2군에서 올릴 준비를 해요." }[opt];
    return { title: "장마철 운용", text: t, tone: "" };
  },
  dhPlan(mgr, item, opt) {
    mgr.season.dhPlan = opt;
    const t = { spot: "2군 투수들이 기회를 기다려요.", pen: "불펜 투수들이 각오를 다져요.", rest: "주전들이 고마워해요." }[opt];
    if (opt === "rest") for (const p of mgrMy(mgr).players.filter((x) => x.lv === 1 && x.bat)) p.mood = mgrClampStat(p.mood + 2);
    return { title: "9월 더블헤더", text: t, tone: "" };
  },
});

// ---------------------------------------------
// 2. 주장
// ---------------------------------------------
// 리더십 (성격은 숨김 값이라 화면엔 안 보임)
function mgrLead(team, p) {
  const base = { leader: 2, pro: 1.5, joker: 1, quiet: 0.6, ambitious: 0.4, sensitive: 0.2 }[p.pers] || 1;
  return base + (p.age >= 30 ? 0.5 : 0) + ((p.tY || 0) >= 5 ? 0.5 : 0);
}

const mgrCaptain = (team) => (team && team.cap ? mgrFind(team, team.cap) : null);

// 주장 후보: 유임, 최고참, 간판, 젊은 리더
function mgrCapCands(team, skip) {
  const pool = team.players.filter((p) => !p.frn && !p.ban && p.id !== skip && p.age >= 24);
  if (!pool.length) return [];
  const used = new Set();
  const out = [];
  const add = (key, p) => {
    if (p && !used.has(p.id)) {
      used.add(p.id);
      out.push({ key, p });
    }
  };
  const good = pool.filter((p) => mgrOvr(p) >= 55);
  add("keep", team.cap && team.cap !== skip ? mgrFind(team, team.cap) : null);
  add(
    "old",
    mgrBest(good.length ? good : pool, (p) => p.age * 2 + (p.tY || 0)),
  );
  add(
    "star",
    mgrBest(pool, (p) => mgrValue(p)),
  );
  add(
    "young",
    mgrBest(
      pool.filter((p) => p.age <= 27),
      (p) => mgrOvr(p),
    ),
  );
  return out.filter((x) => x.p && !x.p.ban);
}

function mgrCaptainAsk(mgr, why) {
  const my = mgrMy(mgr);
  if (!my) return;
  const cands = mgrCapCands(my, why === "drop" ? my.cap : 0);
  if (!cands.length) return;
  const tag = { keep: "주장 유임", old: "최고참", star: "팀 간판", young: "젊은 리더 (파격)" };
  const yrs = (p) => ((p.tY || 0) >= 1 ? `이 팀 ${p.tY + 1}년째` : "이적생");
  const opts = cands.map((c) => ({
    id: `c${c.p.id}`,
    label: `${tag[c.key]}: ${c.p.name}`,
    detail: `${mgrPos(c.p)} · 만 ${c.p.age}세 · ${yrs(c.p)}${c.key === "young" ? " · 고참들이 서운해할 수 있어요" : ""}`,
  }));
  opts.push({ id: "vote", label: "선수단 투표에 맡긴다", detail: "선수들이 직접 뽑아요. 누가 될지는 몰라요" });
  const text = {
    camp: "새 시즌 주장을 정할 때예요. 주장은 더그아웃 분위기를 이끌고, 감독과 선수 사이 다리가 돼요.",
    gone: "주장이 팀을 떠나서 완장이 비었어요. 시즌 중이라 빨리 새 주장을 정해야 해요.",
    drop: "주장을 바꾸기로 했어요. 누구에게 완장을 맡길까요?",
  }[why || "camp"];
  mgrAsk(mgr, "captain", why === "camp" || !why ? `${mgr.year} 시즌 주장 선임` : "새 주장 선임", text, opts, {});
}

function mgrSetCaptain(mgr, team, p, how) {
  const old = mgrCaptain(team);
  team.cap = p.id;
  team.capY = mgr.year;
  p.mood = mgrClampStat(p.mood + 6);
  if (old && old !== p) old.mood = mgrClampStat(old.mood - 4);
  if (how === "young")
    for (const q of team.players) {
      if (q.age >= 32 && q !== p) q.mood = mgrClampStat(q.mood - 3);
      if (q.age <= 25) q.mood = mgrClampStat(q.mood + 2);
    }
  if (how === "vote") for (const q of team.players) q.mood = mgrClampStat(q.mood + 2);
}

// 매달 (mgrMonthPrep 끝): 주장 효과, 주장이 사라졌으면 다시 뽑기
function mgrCaptainMonth(mgr, notes) {
  const my = mgrMy(mgr);
  if (!my || !my.cap) return;
  const c = mgrCaptain(my);
  if (!c) {
    my.cap = 0;
    notes.push("🅲 주장이 팀을 떠나 완장이 비었어요. 새 주장을 정해 주세요.");
    mgrCaptainAsk(mgr, "gone");
    return;
  }
  if (c.lv !== 1 || c.ban) return; // 2군에 있으면 더그아웃을 못 이끎
  const L = mgrLead(my, c);
  const up = L >= 2.5 ? 2 : L >= 1.5 ? 1 : 0;
  if (up) for (const p of my.players) p.mood = mgrClampStat(p.mood + up);
  if (L < 1 && Math.random() < 0.35) {
    for (const p of my.players) if (p.age >= 30) p.mood = mgrClampStat(p.mood - 1);
    notes.push(`🅲 주장 ${c.name}, 고참들을 잘 못 휘어잡는다는 말이 나와요.`);
  } else if (up >= 2 && Math.random() < 0.3) notes.push(`🅲 주장 ${mgrJ(c.name, "이")} 선수단 미팅을 열어 분위기를 다잡았어요.`);
}

// 주장 완장 부담 (6월 마감, 주장이 부진할 때 가끔)
function mgrCaptainSlump(mgr) {
  const my = mgrMy(mgr);
  const c = mgrCaptain(my);
  if (!c || c.lv !== 1 || mgr.season.mi !== 3) return;
  const l = c.line;
  const bad = (c.form || 0) <= -2 || (l && (c.bat ? l.PA >= 120 && l.OPS < 0.65 : l.outs >= 90 && l.ERA >= 5.5));
  if (!bad || Math.random() > 0.5) return;
  mgrAsk(
    mgr,
    "capSlump",
    `주장 ${c.name}의 고민`,
    `${mgrJ(c.name, "이")} 면담을 요청했어요. "제 성적이 이런데 주장까지 하려니 힘듭니다." 완장을 내려놓고 싶어 해요.`,
    [
      { id: "keep", label: "격려하며 계속 맡긴다", detail: "믿어 주면 힘을 낼 수도, 더 무너질 수도 있어요" },
      { id: "drop", label: "완장을 내려놓게 한다", detail: "부담은 덜지만 자존심이 상할 수 있어요. 새 주장을 뽑아요" },
    ],
    { pid: c.id },
  );
}

Object.assign(MGR_HANDLERS, {
  captain(mgr, item, opt) {
    const my = mgrMy(mgr);
    if (!my) return null;
    let p;
    let how = "pick";
    if (opt === "vote") {
      const pool = mgrCapCands(my, 0).map((c) => c.p);
      p = mgrBest(pool, (x) => mgrLead(my, x) * 3 + x.age / 5 + Math.random() * 2);
      how = "vote";
    } else {
      p = mgrFind(my, Number(opt.slice(1)));
      if (p && p.age <= 27 && !(my.cap === p.id)) how = "young";
    }
    if (!p) return null;
    mgrSetCaptain(mgr, my, p, how);
    const note =
      how === "vote"
        ? "선수단 투표 결과예요. 선수들이 직접 뽑은 주장이라 다들 잘 따라요."
        : how === "young"
          ? "파격 선임에 몇몇 고참들 표정이 굳었어요."
          : "선수단이 박수로 맞았어요.";
    return { title: `주장 ${p.name}`, text: `${mgrJ(p.name, "이")} 완장을 찼어요. ${note}`, tone: "" };
  },
  capSlump(mgr, item, opt) {
    const my = mgrMy(mgr);
    const c = my && mgrFind(my, item.data.pid);
    if (!c) return null;
    if (opt === "keep") {
      const ok = Math.random() < 0.55 + (mgrLead(my, c) - 1) * 0.1;
      c.mood = mgrClampStat(c.mood + (ok ? 6 : -3));
      c.form = (c.form || 0) + (ok ? 2 : -1);
      return {
        title: "주장 유지",
        text: ok ? `${mgrJ(c.name, "이")} 감독의 믿음에 고개를 끄덕였어요.` : `${mgrJ(c.name, "은")} 여전히 어깨가 무거워 보여요.`,
        tone: ok ? "good" : "",
      };
    }
    c.mood = mgrClampStat(c.mood - (c.pers === "sensitive" || c.pers === "ambitious" ? 8 : 2));
    c.form = (c.form || 0) + 1; // 부담은 덜음
    mgrCaptainAsk(mgr, "drop");
    return { title: "주장 교체", text: `${mgrJ(c.name, "이")} 완장을 내려놨어요. 새 주장을 골라 주세요.`, tone: "" };
  },
});

// ---------------------------------------------
// 3. 사건사고 징계
// ---------------------------------------------
// kbo: KBO 징계 출장정지 (달) / w: 나올 비중 / news: 기사가 바로 나는지
const MGR_INCIDENTS = {
  drunk: {
    name: "음주운전 적발",
    w: 1,
    kbo: 3,
    news: true,
    text: "{p}가 새벽에 음주운전으로 적발됐어요. 면허 정지 수준이라 KBO 규약(품위손상행위)에 따라 70경기 출장정지와 제재금이 나와요. 구단 자체 징계를 어떻게 할까요?",
  },
  sns: {
    name: "SNS 막말 논란",
    w: 3,
    kbo: 0,
    news: true,
    text: "{p}가 개인 SNS에 팬을 깎아내리는 글을 올렸다가 지웠어요. 캡처가 커뮤니티에 퍼져서 기사가 났어요.",
  },
  ump: {
    name: "심판에게 욕설",
    w: 2,
    kbo: 0,
    news: true,
    text: "{p}가 삼진 판정에 심판에게 욕설을 하고 퇴장당했어요. KBO 상벌위원회가 출장정지 5경기와 제재금을 매겼어요.",
  },
  curfew: {
    name: "원정 숙소 무단 이탈",
    w: 3,
    kbo: 0,
    news: false,
    text: "{p}가 원정 숙소에서 새벽에 몰래 나갔다가 매니저에게 들켰어요. 아직 기사는 안 났어요.",
  },
};

const MGR_INCIDENT_OPTS = {
  drunk: [
    { id: "cut", label: "계약 해지", detail: "구단 이미지를 지켜요. 선수를 잃어요" },
    { id: "season", label: "KBO 징계 + 시즌 아웃", detail: "올 시즌은 못 뛰게 해요. 단장과 팬은 단호하다고 봐요" },
    { id: "kbo", label: "KBO 징계만 따른다", detail: "70경기 뒤 돌아와요. 솜방망이라는 비판이 나와요" },
  ],
  sns: [
    { id: "farm", label: "2군행 + 자체 출장정지 한 달", detail: "팬 여론은 가라앉지만 선수가 크게 서운해해요" },
    { id: "sorry", label: "공개 사과 + 벌금", detail: "흔한 마무리예요. 사과문이 어떻게 받아들여질지는 몰라요" },
    { id: "cover", label: "선수를 감싼다", detail: '"오해가 있었다." 선수는 고마워하지만 팬들이 화나요' },
  ],
  ump: [
    { id: "fine", label: "구단 벌금 추가", detail: "기강을 잡아요. 선수 기분은 좀 상해요" },
    { id: "sorry", label: "감독이 직접 심판실에 사과", detail: "감독이 고개를 숙여요. 선수는 미안해해요" },
    { id: "cover", label: "판정이 먼저 문제였다고 감싼다", detail: "선수단은 똘똘 뭉치지만 KBO와 단장 눈치가 보여요" },
  ],
  curfew: [
    { id: "farm", label: "2군행", detail: "다음 달까지 2군에서 반성하게 해요" },
    { id: "quiet", label: "벌금만 조용히", detail: "밖으로 안 새면 그만이에요. 새면 일이 커져요" },
    { id: "warn", label: "선수단 미팅에서 공개 경고", detail: "다른 선수들에게도 경고가 돼요" },
  ],
};

// 출장정지 중이면 등록·출전 안 됨 (roster.js mgrPromote, mgrAutoRoster, futures.js)
function mgrBan(p, months) {
  p.ban = Math.max(p.ban || 0, months);
  p.lv = 2;
}

// 달 마감 (mgrCloseMonth): 한 달 다 쉬었으면 출장정지 한 달 줄어듦
function mgrBanMonth(mgr) {
  const my = mgrMy(mgr);
  const notes = mgr.report ? mgr.report.lines : [];
  for (const t of mgrTeams(mgr))
    for (const p of t.players)
      if (p.ban > 0) {
        p.ban--;
        p.lv = 2;
        if (!p.ban && t === my) notes.push(`⚖️ ${p.name} 출장정지가 끝났어요. 다음 달부터 1군에 올릴 수 있어요.`);
      }
}

// 달 마감 (mgrCloseMonth, S.mi 올리기 전): 우리 팀 사건 → 결정, 다른 구단은 기사만
function mgrIncidentRoll(mgr) {
  const my = mgrMy(mgr);
  const S = mgr.season;
  if (Math.random() < 0.025) {
    const t = pick(mgrTeams(mgr).filter((x) => x !== my));
    const p = pick(t.players.filter((x) => !x.frn && x.lv === 1));
    if (p) {
      mgrBan(p, MGR_INCIDENTS.drunk.kbo);
      mgrMail(
        mgr,
        `[KBO] ${mgrShort(t.name)} ${p.name}, 음주운전으로 70경기 출장정지`,
        `${t.name} ${mgrJ(p.name, "이")} 음주운전으로 적발돼 KBO 상벌위원회에서 70경기 출장정지와 제재금 징계를 받았어요.`,
        "news",
      );
    }
  }
  if (!my || mgr.queue.some((q) => q.key === "incident") || Math.random() > 0.06) return;
  const pool = my.players.filter((p) => !p.frn && p.age >= 20 && !p.ban);
  if (!pool.length) return;
  const keys = Object.keys(MGR_INCIDENTS);
  let r = Math.random() * keys.reduce((s, k) => s + MGR_INCIDENTS[k].w, 0);
  const key = keys.find((k) => (r -= MGR_INCIDENTS[k].w) < 0) || "sns";
  const I = MGR_INCIDENTS[key];
  const p = pick(pool);
  if (I.kbo) mgrBan(p, I.kbo);
  if (I.news) mgr.fans = mgrClampStat(mgr.fans - 2);
  mgrFixLineup(my);
  mgrAsk(mgr, "incident", `⚖️ ${I.name}: ${p.name}`, I.text.replace("{p}가", mgrJ(p.name, "이")), MGR_INCIDENT_OPTS[key], {
    key,
    pid: p.id,
    mi: S.mi,
  });
}

MGR_HANDLERS.incident = (mgr, item, opt) => {
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, item.data.pid);
  if (!p) return null;
  const key = item.data.key;
  const I = MGR_INCIDENTS[key];
  const S = mgr.season;
  const live = ["season", "break"].includes(mgr.phase);
  const left = live ? Math.max(1, MGR_RULES.months.length - S.mi) : 1;
  const set = { trust: 0, fans: 0, mood: 0, team: 0, text: "" };
  if (key === "drunk") {
    if (opt === "cut") {
      my.players.splice(my.players.indexOf(p), 1);
      if (my.cap === p.id) my.cap = 0;
      Object.assign(set, { trust: 4, fans: 6, text: `${mgrJ(p.name, "과")} 계약을 해지했어요. 구단이 단호했다는 평가가 나와요.` });
    } else if (opt === "season") {
      mgrBan(p, Math.max(I.kbo, left));
      Object.assign(set, { trust: 2, fans: 3, mood: -10, text: `${mgrJ(p.name, "은")} 올 시즌 더는 못 뛰어요. 팬들은 납득하는 분위기예요.` });
    } else Object.assign(set, { trust: -2, fans: -6, mood: -3, text: `KBO 징계 70경기만 따르기로 했어요. "제 식구 감싸기"라는 기사가 나왔어요.` });
  } else if (key === "sns") {
    if (opt === "farm") {
      mgrBan(p, 1);
      Object.assign(set, { trust: 1, fans: 3, mood: -8, text: `${mgrJ(p.name, "은")} 한 달 동안 자체 출장정지예요. 여론이 조금 가라앉았어요.` });
    } else if (opt === "sorry") {
      const ok = Math.random() < 0.6;
      Object.assign(set, { fans: ok ? 1 : -3, mood: -3, text: ok ? "사과문이 진정성 있다는 반응이 많아요." : "사과문이 성의 없다며 2차 논란이 났어요." });
    } else Object.assign(set, { trust: -2, fans: -7, mood: 6, team: 1, text: `선수는 감독에게 고마워하지만, 팬들은 "감독도 똑같다"며 등을 돌렸어요.` });
  } else if (key === "ump") {
    if (opt === "fine") Object.assign(set, { trust: 1, mood: -5, text: "구단 벌금까지 더해졌어요. 선수단 기강이 바로 섰어요." });
    else if (opt === "sorry") Object.assign(set, { fans: 1, mood: 2, text: `감독이 직접 심판실을 찾았어요. ${mgrJ(p.name, "이")} 많이 미안해해요.` });
    else Object.assign(set, { trust: -2, fans: 2, mood: 5, team: 2, text: "선수단은 감독이 편을 들어 줬다며 뭉쳤어요. KBO는 감독 발언도 주시하고 있어요." });
  } else if (key === "curfew") {
    if (opt === "farm") {
      p.lv = 2;
      p.down = live ? S.mi : undefined;
      Object.assign(set, { trust: 1, mood: -6, text: `${mgrJ(p.name, "은")} 2군에서 반성의 시간을 가져요. 이달엔 다시 못 올려요.` });
    } else if (opt === "quiet") {
      const leak = Math.random() < 0.4;
      Object.assign(
        set,
        leak
          ? { fans: -4, trust: -2, mood: -2, text: "벌금으로 덮으려 했는데 기사가 났어요. 은폐 논란까지 붙었어요." }
          : { mood: -2, text: "조용히 넘어갔어요." },
      );
    } else Object.assign(set, { mood: -4, team: 1, text: "공개 경고에 선수단이 긴장했어요. 통금 위반은 다시 없을 거래요." });
  }
  mgr.trust = mgrClampStat(mgr.trust + set.trust);
  mgr.fans = mgrClampStat(mgr.fans + set.fans);
  if (my.players.includes(p)) p.mood = mgrClampStat(p.mood + set.mood);
  if (set.team) for (const q of my.players) q.mood = mgrClampStat(q.mood + set.team);
  mgrFixLineup(my);
  if (I.news)
    mgrPaperAdd(mgr, {
      tag: "사건사고",
      head: `${mgrShort(my.name)} ${p.name} ${I.name}`,
      sub: set.text,
      photo: `고개 숙인 ${p.name}`,
      items: [{ h: "구단 조치", b: MGR_INCIDENT_OPTS[key].find((o) => o.id === opt).label }],
    });
  return { title: `${I.name}: 구단 조치`, text: set.text, tone: set.fans < 0 ? "bad" : "" };
};
