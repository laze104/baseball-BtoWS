// =============================================
// people.js : 사람 (선수 기분과 불만, 결정적 순간, 월간 보고서, 기자회견)
// 결정 대기열(mgr.queue)에 올리고, 고른 답은 mgrResolve 가 처리함
// =============================================

// 이름 + 조사: mgrJ("김민준", "이") → "김민준이"
const mgrJ = (name, j) => name + josaOf(name, j);

// day(0~143) → "5월 12일"
function mgrDate(d) {
  const per = MGR_RULES.monthGames;
  return `${MGR_RULES.months[Math.floor(d / per)]}월 ${1 + Math.floor((d % per) * 1.25)}일`;
}

// ---------------------------------------------
// 1. 선수 기분 (내 구단만, 달마다)
// 실력에 비해 못 뛰면 깎이고, 뛰면 오르고, 팀이 이기면 다 같이 오름
// ---------------------------------------------
function mgrMoodMonth(mgr, w, l) {
  const my = mgrMy(mgr);
  const fit = my.players.filter((p) => !p.il);
  const rankOf = (list) => {
    const sorted = [...list].sort((a, b) => mgrOvr(b) - mgrOvr(a));
    return (p) => sorted.indexOf(p) + 1;
  };
  const batRank = rankOf(fit.filter((p) => p.bat));
  const spRank = rankOf(fit.filter((p) => p.pos === "선발"));
  const rpRank = rankOf(fit.filter((p) => p.pos === "불펜"));
  const broken = [];
  for (const p of my.players) {
    if (p.il) continue;
    const sulk = MGR_PERS[p.pers].sulk;
    // 뛰고 있다고 느끼는 자리: 선발 타자, 선발 투수, 마무리·셋업맨·필승조
    const role = mgrRoleKey(my, p);
    const playing = p.lv === 1 && ["start", "sp", "closer", "setup", "win"].includes(role);
    let d = (w - l) / 4 + (55 - p.mood) * 0.12;
    if (playing) d += 3;
    else if (p.bat && batRank(p) <= 9)
      d -= (p.lv === 2 ? 10 : role === "semi" ? 3 : 7) * sulk; // 준주전이면 덜 서운함
    else if (p.lv === 1 && role === "mop" && p.pos === "불펜" && rpRank(p) <= 4)
      d -= 4 * sulk; // 좋은 불펜을 패전조로 쓰면 서운함
    else if (p.pos === "선발" && spRank(p) <= 5) d -= (p.lv === 2 ? 10 : 7) * sulk;
    else if (p.lv === 2 && ((p.bat && batRank(p) <= 15) || (p.pos === "선발" && spRank(p) <= 6) || (p.pos === "불펜" && rpRank(p) <= 9))) d -= 4 * sulk;
    // 주전 약속: 지키면 오르고, 어기면 크게 깎임
    if (p.promise) {
      if (playing) {
        p.promise--;
        d += 3;
      } else {
        p.promise = 0;
        d -= 25;
        broken.push(p);
      }
    }
    p.mood = mgrClampStat(p.mood + d);
  }
  for (const p of broken) {
    mgrMail(mgr, `${p.name}, "감독님이 약속을 어겼다"`, "주전으로 쓰겠다는 약속이 지켜지지 않았어요. 선수단에도 소문이 돌아요.", "people");
    for (const q of my.players) if (q !== p) q.mood = mgrClampStat(q.mood - 2);
    mgr.trust = mgrClampStat(mgr.trust - 2);
  }
  return broken;
}

// ---------------------------------------------
// 2. 월간 보고서 (team-sim.js mgrCloseMonth 에서 부름)
// ---------------------------------------------
function mgrMonthReport(mgr, month, w, l) {
  const S = mgr.season;
  const my = mgrMy(mgr);
  const per = MGR_RULES.monthGames;
  const part = my.log.slice(S.mi * per, S.mi * per + per);
  const run = (ch) => Math.max(0, ...(part.match(new RegExp(`${ch}+`, "g")) || [""]).map((s) => s.length));
  const winRun = run("W");
  const loseRun = run("L");
  const me = mgrStandings(mgr).find((t) => t.name === my.name);
  const lines = [`📅 ${month}월 ${w}승 ${l}패 · 시즌 ${me.w}승 ${me.l}패, ${me.rank}위${me.gb ? ` (선두와 ${me.gb}경기 차)` : ""}`];
  for (const s of S.month.stars) lines.push(`🌟 ${s}`);
  lines.push(...S.month.notes);

  // 눈에 띄는 경기 하나씩
  const wins = S.month.games.filter((g) => g.win).sort((a, b) => b.ws - b.ls - (a.ws - a.ls));
  const losses = S.month.games.filter((g) => !g.win).sort((a, b) => b.ws - b.ls - (a.ws - a.ls));
  if (wins.length && wins[0].ws - wins[0].ls >= 5) lines.push(`⚾ ${mgrDate(wins[0].d)} ${mgrShort(wins[0].opp)}전 ${wins[0].ws}:${wins[0].ls} 대승`);
  if (losses.length && losses[0].ws - losses[0].ls >= 6)
    lines.push(`⚾ ${mgrDate(losses[0].d)} ${mgrShort(losses[0].opp)}전 ${losses[0].ls}:${losses[0].ws} 대패`);
  if (winRun >= 5) lines.push(`🔥 ${winRun}연승`);
  if (loseRun >= 5) lines.push(`🧊 ${loseRun}연패`);

  mgrMoodMonth(mgr, w, l);

  // 단장 신뢰도: 예상 승률보다 잘했나
  const exp = S.proj[my.name];
  const loud = MGR_TEAMS[my.name].fans >= 5 ? 1.2 : 1;
  let dt = (w / per - exp) * 30;
  if (loseRun >= 8) dt -= 5;
  else if (loseRun >= 5) dt -= 2;
  if (winRun >= 6) dt += 2;
  if (dt < 0) dt *= loud;
  const young = my.lineup.filter((s) => mgrFind(my, s.id).age <= 24).length;
  if (my.gm === "rebuild" && young >= 2) dt += 1; // 리빌딩 단장은 젊은 선수 쓰면 좋아함
  if (mgr.fans < 20) dt -= 1;
  dt = Math.round(dt);
  mgr.trust = mgrClampStat(mgr.trust + dt);
  const df = Math.round((w - l) * 0.5 + (winRun >= 5 ? 2 : 0) - (loseRun >= 5 ? 3 : 0));
  mgr.fans = mgrClampStat(mgr.fans + df);
  lines.push(`🏢 단장 신뢰도 ${mgr.trust} (${dt >= 0 ? "+" : ""}${dt}) · 📣 팬심 ${mgr.fans} (${df >= 0 ? "+" : ""}${df})`);

  // 기사와 팬 반응
  const mood =
    winRun >= 6 ? "winStreak" : loseRun >= 5 ? "loseStreak" : me.rank === 1 ? "top" : me.rank === 10 ? "bottom" : w >= 14 ? "good" : w <= 10 ? "bad" : "even";
  const vars = { n: mood === "winStreak" ? winRun : loseRun, pct: fmtRate(w / per) };
  const news = [mgrFill(pick(MGR_NEWS[mood]), mgr, vars)];
  const fans = pickMany(MGR_FANS[mood], 3).map((t) => mgrFill(t, mgr, vars));
  mgrSetReport(mgr, `${month}월 결산`, lines, { news, fans });
  mgrMail(mgr, news[0], lines[0], "news");

  // 시즌 도중 경질 (FM처럼 경고 → 최후통첩 → 경질)
  const fired = mgrJobCheck(mgr, me, w / per);
  mgrPaperMonth(mgr, my, month, w, l, winRun, loseRun, fired); // paper.js: 스포츠신문 1면
  if (fired) return;
  mgrMonthEvents(mgr, winRun, loseRun);
  mgrStageEvents(mgr, w / per); // stages.js
}

// 구단 목표별로 버틸 수 있는 순위 (이보다 2계단 넘게 밀리면 위험)
const MGR_GOAL_RANK = { title: 2, post: 5, mid: 6, rebuild: 9 };

// 매달 결산 뒤 감독 자리 점검. 경질되면 true
// S.warn: 0 없음, 1 단장 경고, 2 최후통첩 (다음 달도 안 되면 경질)
function mgrJobCheck(mgr, me, pct) {
  const S = mgr.season;
  const my = mgrMy(mgr);
  const lines = mgr.report.lines;
  const firstYear = mgr.contract && mgr.contract.left === mgr.contract.years;
  // 신뢰도 바닥이면 경고 없이 바로
  if (S.mi >= 1 && mgr.trust <= 12) {
    mgrFire(mgr, "mid"); // front.js
    return true;
  }
  if (S.mi < (firstYear ? 2 : 1)) return false; // 4월만 보고는 안 자름 (첫해는 5월까지 봐줌)
  const goalRank = MGR_GOAL_RANK[S.goal] || 6;
  const bad = mgr.trust <= 32 || me.rank > goalRank + 2 || (S.goal === "rebuild" && me.rank === 10 && mgr.trust <= 40);
  const warn = S.warn || 0;
  if (!bad) {
    if (warn) {
      S.warn = warn - 1;
      lines.push(warn === 2 ? "😮‍💨 최후통첩은 거둬들였어요. 단장이 한 달 더 지켜보겠대요." : "😮‍💨 단장의 경고가 풀렸어요.");
    }
    return false;
  }
  if (warn >= 2) {
    // 최후통첩 받고도 이번 달 5할을 못 했으면 경질. 5할 넘기면 한 번 더 기회
    if (pct < 0.5 || mgr.trust <= 25) {
      mgrFire(mgr, "mid");
      return true;
    }
    lines.push(`😰 이번 달 반등(${fmtRate(pct)})으로 겨우 버텼어요. 최후통첩은 그대로예요.`);
    return false;
  }
  S.warn = warn + 1;
  const goal = MGR_GOALS[S.goal] ? MGR_GOALS[S.goal].name : "목표";
  if (S.warn === 1) {
    const text = `${me.rank}위에 단장 신뢰도 ${mgr.trust}. 구단 목표(${goal})와 거리가 멀어요. 단장이 "이대로면 곤란하다"고 했어요.`;
    lines.push(`⚠️ 단장 경고: ${text}`);
    mgrMail(mgr, `[단장실] ${mgr.name} 감독님, 이대로면 곤란합니다`, text, "front");
  } else {
    const text = `단장이 최후통첩을 했어요. 다음 달 5할 승률을 못 하거나 신뢰도가 더 떨어지면 경질이에요.`;
    lines.push(`🚨 최후통첩: ${text}`);
    mgrMail(mgr, `[단장실] 최후통첩: 다음 달이 마지막 기회`, text, "front");
    mgr.report.news = [`${mgrShort(my.name)} ${mgr.name} 감독 경질설 솔솔… 구단 "다음 달까지 지켜본다"`, ...(mgr.report.news || [])];
    mgrHotSeatAsk(mgr); // paper.js
  }
  return false;
}

// ---------------------------------------------
// 3. 다음 달로 넘어가기 전에 감독이 정해야 할 일들 (한 달에 최대 3건)
// ---------------------------------------------
function mgrMonthEvents(mgr, winRun, loseRun) {
  const S = mgr.season;
  const my = mgrMy(mgr);
  const mi = S.mi;
  let left = 3;
  const lineup = new Set(my.lineup.map((s) => s.id));

  // 불만 면담: 기분이 제일 나쁜 선수 한 명
  const angry = my.players.filter((p) => !p.il && p.mood < 30 && (p.cmp === undefined || mi - p.cmp >= 2)).sort((a, b) => a.mood - b.mood)[0];
  if (angry && left) {
    angry.cmp = mi;
    left--;
    const why = angry.lv === 2 ? "2군에 있는 게 납득이 안 된다고" : "출전 기회가 너무 적다고";
    mgrAsk(
      mgr,
      "complaint",
      `${angry.name} 면담 요청`,
      `${mgrJ(angry.name, "이")} 감독실 문을 두드렸어요. ${why} 해요. (${mgrPos(angry)}, 만 ${angry.age}세)`,
      [
        { id: "promise", label: "다음 달부터 주전으로 쓰겠다고 약속한다", detail: "두 달 동안 약속을 지켜야 해요. 어기면 선수단 전체가 흔들려요" },
        { id: "talk", label: "팀 사정을 설명하고 설득한다", detail: "선수 성격에 따라 통할 수도, 더 상할 수도 있어요" },
        { id: "trade", label: "원하면 트레이드를 알아봐 주겠다고 한다", detail: "단장에게 트레이드를 요청해요" },
        { id: "hard", label: "그런 태도면 기회는 더 없다고 못 박는다", detail: "기강은 서지만 선수 마음은 떠나요" },
      ],
      { pid: angry.id },
    );
  }

  // 부진한 주전
  const cold = my.lineup
    .map((s) => mgrFind(my, s.id))
    .filter((p) => p && p.line && p.line.PA >= 110 && p.line.OPS < 0.63 && !p.slumpAsk)
    .sort((a, b) => a.line.OPS - b.line.OPS)[0];
  if (cold && left && Math.random() < 0.6) {
    cold.slumpAsk = true;
    left--;
    mgrAsk(
      mgr,
      "slump",
      `${cold.name} 부진`,
      `${mgrJ(cold.name, "이")} 타율 ${fmtRate(cold.line.AVG)}, OPS ${fmtRate(cold.line.OPS)}로 헤매고 있어요. 타격 코치는 감독 결정을 기다려요.`,
      [
        { id: "trust", label: "믿고 계속 내보낸다", detail: "살아날 수도 있고, 구멍이 계속될 수도 있어요" },
        { id: "rest", label: "다음 달은 쉬엄쉬엄 쓴다", detail: "출전이 줄고 컨디션을 되찾을 시간을 줘요" },
        { id: "down", label: "2군에서 재정비시킨다", detail: "한 달 동안 못 올려요. 선수는 서운해할 수 있어요" },
      ],
      { pid: cold.id },
    );
  }

  // 혹사 논란
  const tired = my.players
    .filter((p) => !p.bat && mgrCanPlay(p) && p.fat >= 55 && (p.useAsk === undefined || mi - p.useAsk >= 2))
    .sort((a, b) => b.fat - a.fat)[0];
  if (tired && left) {
    tired.useAsk = mi;
    left--;
    mgrAsk(
      mgr,
      "overuse",
      `${tired.name} 혹사 논란`,
      `${mgrJ(tired.name, "이")} 시즌 ${tired.line ? tired.line.G : 0}경기에 나왔어요. 트레이너는 팔 상태가 걱정된다고 하고, 팬 커뮤니티에도 혹사 글이 올라와요.`,
      [
        { id: "rest", label: "다음 달은 등판을 절반으로 줄인다", detail: "피로가 풀려요. 그동안 불펜이 얇아져요" },
        { id: "push", label: "본인이 괜찮다고 하니 계속 쓴다", detail: "부상 위험이 크게 올라가요" },
      ],
      { pid: tired.id },
    );
  }

  // 2군 추천 (퓨처스 감독은 따로 한 달에 2건까지: 타자 하나, 투수 하나)
  // 어린 선수는 능력이 1군 백업보다 낫거나, 나이 상관없이 퓨처스에서 불방망이·짠물투구면 추천함
  const weakest = (bat) =>
    Math.min(
      ...mgrActive(my)
        .filter((p) => p.bat === bat && !lineup.has(p.id) && !my.rot.includes(p.id) && p.id !== my.closer)
        .map((p) => mgrOvr(p)),
      99,
    );
  const hot = (p) => {
    const l = p.fline;
    if (!l) return 0;
    if (p.bat) return l.PA >= 40 ? clamp((l.OPS - 0.78) * 20, 0, 4) : 0;
    return l.outs >= 45 ? clamp((4.2 - l.ERA) * 1.5, 0, 4) : 0;
  };
  const askedRecently = (p) => p.upAsk === true || (typeof p.upAsk === "number" && mi - p.upAsk < 2);
  for (const bat of [true, false]) {
    const w = weakest(bat);
    const kid = my.players
      .filter((p) => p.bat === bat && p.lv === 2 && !p.il && !(p.inj >= 1) && !askedRecently(p) && p.down !== mi)
      .map((p) => ({ p, gap: mgrOvr(p) - w + hot(p) + (p.age <= 24 ? 1 : 0) }))
      .filter((x) => x.gap >= 1.5)
      .sort((a, b) => b.gap - a.gap)[0];
    if (!kid || Math.random() >= 0.85) continue;
    const p = kid.p;
    p.upAsk = mi;
    const farm = p.fline && mgrFarmText(p) ? `, 올해 퓨처스 ${mgrFarmText(p)}` : "";
    const say =
      hot(p) >= 2
        ? `"요즘 2군에선 상대가 안 됩니다. 지금이 올릴 때예요."`
        : p.age <= 24
          ? `"지금 올려도 1군에서 통한다"고 해요.`
          : `"재정비 끝났습니다. 1군 백업으로는 충분해요."`;
    mgrAsk(
      mgr,
      "callup",
      `2군 추천: ${p.name}`,
      `퓨처스 감독이 ${mgrJ(p.name, "을")} 추천했어요. 만 ${p.age}세 ${mgrPos(p)}${farm}. ${say}`,
      [
        { id: "up", label: "1군에 올린다", detail: "1군에서 제일 처지는 선수와 자리를 바꿔요" },
        { id: "wait", label: "아직 이르다", detail: "2군에서 더 지켜봐요. 두 달 뒤에 다시 물어봐요" },
      ],
      { pid: p.id },
    );
  }

  // 기자회견
  if (left && (loseRun >= 5 || winRun >= 7)) {
    const lose = loseRun >= 5;
    mgrAsk(
      mgr,
      "press",
      lose ? `${loseRun}연패 뒤 기자회견` : `${winRun}연승 뒤 기자회견`,
      lose ? `기자: "${loseRun}연패입니다. 원인이 뭐라고 보십니까?"` : `기자: "${winRun}연승입니다. 비결이 뭡니까?"`,
      lose
        ? [
            { id: "mine", label: '"전부 감독인 제 책임입니다"', detail: "선수들은 고마워하지만 단장은 불안해해요" },
            { id: "blame", label: '"프로답지 못한 선수가 몇 있습니다"', detail: "선수단이 싸늘해져요. 긴장감은 생겨요" },
            { id: "ump", label: '"판정이 아쉬운 경기가 많았습니다"', detail: "팬들 반응이 안 좋고 제재금이 나올 수 있어요" },
          ]
        : [
            { id: "players", label: '"선수들이 다 했습니다"', detail: "선수단 분위기가 좋아져요" },
            { id: "plan", label: '"준비한 대로 가고 있습니다"', detail: "단장이 흐뭇해해요" },
            { id: "title", label: '"목표는 우승입니다"', detail: "팬들은 열광하지만 기대치가 올라가요" },
          ],
      { lose },
    );
  }
}

// ---------------------------------------------
// 4. 결정적 순간: 접전 경기 하나를 감독 결정으로 가름
// g: { d, home, away, p }  (p: 원래 내 구단이 이길 확률)
// ---------------------------------------------
function mgrMakeMoment(mgr, g) {
  const my = mgrMy(mgr);
  const L = mgrLevel();
  const opp = mgrTeamOf(mgr, g.home === my.name ? g.away : g.home);
  const when = `${mgrDate(g.d)} ${mgrShort(opp.name)}전`;
  const lu = my.lineup.map((s) => mgrFind(my, s.id)).filter(Boolean);
  const inLu = new Set(lu.map((p) => p.id));
  const bench = my.players.filter((p) => p.bat && mgrCanPlay(p) && !inLu.has(p.id));
  const sp = mgrFind(my, pick(my.rot));
  const su = mgrFind(my, my.setup[0]);
  const cl = mgrFind(my, my.closer);
  const penOvr = (p) => mgrOvr(p, "불펜");
  const kinds = [];
  if (bench.length) kinds.push("ph");
  if (sp && su && cl) kinds.push("hook");
  if (cl) kinds.push("ibb");
  kinds.push("steal");
  const kind = pick(kinds);
  const data = { g, kind, probs: {} };
  let text = "";
  let options = [];

  if (kind === "ph") {
    const bt = mgrBest(lu, (p) => -(p.stats.contact + p.stats.clutch));
    const ph = mgrBest(bench, (p) => p.stats.contact + p.stats.clutch);
    const chance = (p) => clamp(0.25 + ((p.stats.contact + p.stats.clutch) / 2 - L) * 0.011 + (p.form || 0) * 0.01, 0.1, 0.5);
    data.bt = bt.id;
    data.ph = ph.id;
    data.probs = { ph: chance(ph) - 0.02, stay: chance(bt) };
    text = `${when}. 9회말 2사 2·3루, 한 점 뒤져 있어요. 타석에는 ${bt.name}${bt.line ? ` (시즌 타율 ${fmtRate(bt.line.AVG)})` : ""}. 벤치에는 ${mgrJ(ph.name, "이")} 방망이를 들고 있어요.`;
    options = [
      { id: "ph", label: `대타 ${ph.name}`, detail: "벤치에서 바로 나와 치는 건 쉽지 않아요. 빠진 타자는 서운해해요" },
      { id: "stay", label: `${mgrJ(bt.name, "을")} 믿는다`, detail: "쳐 내면 선수가 감독을 다시 봐요" },
    ];
  } else if (kind === "hook") {
    data.sp = sp.id;
    data.su = su.id;
    data.cl = cl.id;
    data.probs = {
      stay: clamp(0.42 + ((sp.stats.mental + sp.stats.stamina) / 2 - L) * 0.012, 0.2, 0.75),
      setup: clamp(0.6 + (penOvr(su) - L) * 0.012 - su.fat / 300, 0.3, 0.85),
      closer: clamp(0.66 + (penOvr(cl) - L) * 0.012 - cl.fat / 300, 0.3, 0.9),
    };
    text = `${when}. 7회 1사 1·2루, 한 점 앞서 있어요. 선발 ${mgrJ(sp.name, "은")} 투구 수 104개. 불펜에서는 ${su.name}, ${mgrJ(cl.name, "이")} 몸을 풀고 있어요.`;
    options = [
      { id: "stay", label: `${sp.name}에게 맡긴다`, detail: "막아 내면 에이스의 자존심이 서요" },
      { id: "setup", label: `필승조 ${su.name} 투입`, detail: "정석이에요" },
      { id: "closer", label: `마무리 ${cl.name} 조기 투입`, detail: "제일 확실하지만 마무리가 많이 지쳐요" },
    ];
  } else if (kind === "ibb") {
    const ol = opp.lineup.map((s) => mgrFind(opp, s.id)).filter(Boolean);
    const ob = mgrBest(ol, (p) => p.stats.power + p.stats.clutch);
    const nb = ol[(ol.indexOf(ob) + 1) % ol.length];
    const arm = (penOvr(cl) - L) * 0.006;
    data.probs = {
      pitch: clamp(0.52 - (ob.stats.power + ob.stats.clutch - 2 * L) * 0.006 + arm, 0.2, 0.75),
      walk: clamp(0.54 - (nb.stats.contact - L) * 0.008 + arm, 0.2, 0.75),
    };
    text = `${when}. 9회 동점, 1사 2루. 타석에는 ${opp.name} 중심 타자 ${ob.name}${ob.line ? ` (${ob.line.HR}홈런)` : ""}. 다음 타자는 ${nb.name}. 마운드에는 ${mgrJ(cl.name, "이")} 있어요.`;
    options = [
      { id: "pitch", label: `${mgrJ(ob.name, "와")} 정면 승부`, detail: "" },
      { id: "walk", label: `거르고 ${mgrJ(nb.name, "와")} 승부`, detail: "병살을 노려요. 주자가 쌓이는 건 부담이에요" },
    ];
  } else {
    const rn = mgrBest(lu, (p) => p.stats.speed);
    const nx = lu[(lu.indexOf(rn) + 1) % lu.length];
    const ps = clamp(0.62 + (rn.stats.speed - L) * 0.012, 0.3, 0.9);
    data.rn = rn.id;
    data.ps = ps;
    data.probs = { steal: ps * 0.66 + (1 - ps) * 0.3, bunt: 0.52, swing: clamp(0.48 + (nx.stats.contact + nx.stats.power - 2 * L) * 0.004, 0.3, 0.7) };
    text = `${when}. 8회 동점, 무사 1루. 주자는 ${rn.name}, 타석에는 ${nx.name}. 사인을 내야 해요.`;
    options = [
      { id: "steal", label: "도루 사인", detail: `${rn.name}의 발을 믿어요. 죽으면 흐름이 끊겨요` },
      { id: "bunt", label: "보내기 번트", detail: "아웃 하나를 주고 득점권을 만들어요" },
      { id: "swing", label: "강공", detail: `${mgrJ(nx.name, "이")} 해결하길 기대해요` },
    ];
  }
  mgrAsk(mgr, "moment", `결정적 순간 · ${when}`, text, options, data);
}

function mgrResolveMoment(mgr, item, opt) {
  const D = item.data;
  const my = mgrMy(mgr);
  const win = Math.random() < D.probs[opt];
  const home = mgrTeamOf(mgr, D.g.home);
  const away = mgrTeamOf(mgr, D.g.away);
  mgrPlayGame(mgr, home, away, win === (home === my), D.g.d);
  const name = (id) => (mgrFind(my, id) || { name: "" }).name;
  const bump = (id, d) => {
    const p = mgrFind(my, id);
    if (p) p.mood = mgrClampStat(p.mood + d);
  };
  const tire = (id, d) => {
    const p = mgrFind(my, id);
    if (p) p.fat = clamp(p.fat + d, 0, 100);
  };
  let text = "";
  if (D.kind === "ph") {
    if (opt === "ph") {
      bump(D.bt, mgrFind(my, D.bt).pers === "sensitive" ? -8 : -4);
      if (win) bump(D.ph, 6);
      text = win
        ? `대타 ${mgrJ(name(D.ph), "이")} 초구를 받아쳐 우중간을 갈랐어요. 주자 둘이 모두 들어와 끝내기 승리!`
        : `대타 ${mgrJ(name(D.ph), "은")} 풀카운트 끝에 헛스윙 삼진. 경기는 그대로 끝났어요.`;
    } else {
      if (win) bump(D.bt, 10);
      text = win
        ? `${mgrJ(name(D.bt), "이")} 끈질기게 파울로 버티다 좌전 적시타! 끝내기 승리예요. 더그아웃에서 감독을 향해 주먹을 쥐어 보였어요.`
        : `${mgrJ(name(D.bt), "은")} 2루 땅볼로 물러났어요. 벤치의 대타 카드는 써 보지도 못했어요.`;
    }
  } else if (D.kind === "hook") {
    if (opt === "stay") {
      if (win) bump(D.sp, 6);
      text = win
        ? `${mgrJ(name(D.sp), "이")} 병살타를 끌어내고 포효했어요. 팀은 한 점 차를 지켜 이겼어요.`
        : `${mgrJ(name(D.sp), "이")} 던진 110번째 공이 담장을 넘어갔어요. 역전 3점 홈런. 교체가 늦었다는 말이 나와요.`;
    } else {
      tire(opt === "setup" ? D.su : D.cl, opt === "setup" ? 6 : 14);
      const who = name(opt === "setup" ? D.su : D.cl);
      text = win ? `${mgrJ(who, "이")} 삼진 두 개로 불을 껐어요. 한 점 차 승리!` : `${mgrJ(who, "이")} 올라오자마자 적시타를 맞았어요. 역전패예요.`;
    }
  } else if (D.kind === "ibb") {
    text =
      opt === "pitch"
        ? win
          ? "몸쪽 승부구로 삼진! 위기를 넘기고 연장에서 결승점을 뽑았어요."
          : "한가운데 몰린 공이 끝내기 안타가 됐어요. 왜 승부했냐는 말이 나와요."
        : win
          ? "고의사구 뒤 초구 땅볼, 6-4-3 병살! 계산대로 됐고 연장에서 이겼어요."
          : "거른 뒤 다음 타자에게 끝내기 안타를 맞았어요. 주자를 쌓은 게 독이 됐어요.";
  } else {
    text =
      opt === "steal"
        ? win
          ? `${mgrJ(name(D.rn), "이")} 2루를 훔쳤고, 이어진 적시타로 결승점을 냈어요.`
          : `${mgrJ(name(D.rn), "이")} 2루에서 잡혔어요. 흐름이 끊겼고 9회에 결승점을 내줬어요.`
        : opt === "bunt"
          ? win
            ? "번트로 주자를 보냈고 희생플라이로 결승점. 한 점을 지켜 이겼어요."
            : "번트는 댔지만 후속타가 안 나왔어요. 9회에 결승점을 내줬어요."
          : win
            ? "강공이 통했어요. 우익선상 2루타로 결승점!"
            : "병살타. 기회가 사라졌고 9회에 결승점을 내줬어요.";
  }
  mgr.trust = mgrClampStat(mgr.trust + (win ? 1 : -1));
  mgr.fans = mgrClampStat(mgr.fans + (win ? 1 : -1));
  return { title: win ? "승리" : "패배", text, tone: win ? "good" : "bad" };
}

// ---------------------------------------------
// 5. 결정 처리: 고른 답에 따라 결과를 돌려줌 { title, text, tone }
// ---------------------------------------------
function mgrResolve(mgr, qid, opt) {
  const idx = mgr.queue.findIndex((q) => q.id === qid);
  if (idx < 0) return null;
  const item = mgr.queue[idx];
  mgr.queue.splice(idx, 1);
  const handler = MGR_HANDLERS[item.key];
  const res = (handler && handler(mgr, item, opt)) || { title: item.title, text: "", tone: "" };
  if (res.text) mgrMail(mgr, `${item.title} → ${res.title}`, res.text, "decision");
  mgrAfterDecision(mgr); // season.js
  return res;
}

const MGR_HANDLERS = {
  moment: mgrResolveMoment,

  camp(mgr, item, opt) {
    mgr.season.camp = opt;
    const c = MGR_CAMPS.find((x) => x.id === opt);
    return { title: c.label, text: `올해 캠프는 ${c.label}로 치러요. ${c.detail}.`, tone: "" };
  },

  complaint(mgr, item, opt) {
    const my = mgrMy(mgr);
    const p = mgrFind(my, item.data.pid);
    if (!p) return null;
    if (opt === "promise") {
      p.promise = 2;
      p.mood = mgrClampStat(p.mood + 20);
      return { title: "주전 약속", text: `${mgrJ(p.name, "은")} 표정이 풀려서 나갔어요. 다음 달 라인업에 넣어야 해요.`, tone: "" };
    }
    if (opt === "talk") {
      const ok = Math.random() < MGR_PERS[p.pers].talk + (mgr.bg === "journeyman" ? 0.15 : 0) + (mgr.traits.bond || 0) * 0.05;
      p.mood = mgrClampStat(p.mood + (ok ? 14 : -8));
      return ok
        ? { title: "설득 성공", text: `${mgrJ(p.name, "이")} 고개를 끄덕였어요. "기회 올 때까지 준비하겠습니다."`, tone: "good" }
        : { title: "설득 실패", text: `${mgrJ(p.name, "은")} 말없이 듣다가 나갔어요. 납득한 얼굴은 아니에요.`, tone: "bad" };
    }
    if (opt === "trade") {
      p.block = true;
      p.mood = mgrClampStat(p.mood + 6);
      const found = mgrTradeOffer(mgr, p.id); // front.js: 그 선수를 내주는 제안을 단장이 찾아봄
      return found
        ? { title: "트레이드 추진", text: `단장이 ${mgrJ(p.name, "을")} 원하는 구단을 찾아왔어요. 아래 제안을 확인해 주세요.`, tone: "" }
        : { title: "트레이드 불발", text: `단장이 알아봤지만 ${mgrJ(p.name, "을")} 데려가겠다는 구단이 없었어요.`, tone: "" };
    }
    p.mood = mgrClampStat(p.mood - 15);
    const lead = p.pers === "leader";
    for (const q of my.players) if (q !== p) q.mood = mgrClampStat(q.mood + (lead ? -3 : 1));
    return {
      title: "엄하게 대응",
      text: lead
        ? `${mgrJ(p.name, "은")} 라커룸에서 따르는 후배가 많은 선수였어요. 선수단 분위기가 가라앉았어요.`
        : `${mgrJ(p.name, "은")} 굳은 얼굴로 나갔어요. 다른 선수들은 긴장하는 눈치예요.`,
      tone: lead ? "bad" : "",
    };
  },

  slump(mgr, item, opt) {
    const my = mgrMy(mgr);
    const p = mgrFind(my, item.data.pid);
    if (!p) return null;
    if (opt === "trust") {
      p.mood = mgrClampStat(p.mood + 6);
      const back = Math.random() < 0.5;
      p.form = back ? 4 : -2;
      return { title: "믿음", text: `${p.name}에게 "네 자리는 네 거다"라고 말해 줬어요.`, tone: "" };
    }
    if (opt === "rest") {
      p.rest = true;
      p.form = 3;
      return { title: "휴식", text: `${mgrJ(p.name, "은")} 다음 달 출전이 줄어요. 타격 코치와 영상을 다시 보기로 했어요.`, tone: "" };
    }
    mgrDemote(mgr, my, p.id);
    p.mood = mgrClampStat(p.mood - (p.pers === "pro" ? 3 : 10));
    p.form = 5;
    const notes = mgr.auto ? mgrAutoRoster(mgr, my) : [];
    mgrFixLineup(my);
    return { title: "2군행", text: `${mgrJ(p.name, "을")} 2군으로 보냈어요.${notes.length ? ` ${notes.join(", ")}.` : ""}`, tone: "" };
  },

  overuse(mgr, item, opt) {
    const my = mgrMy(mgr);
    const p = mgrFind(my, item.data.pid);
    if (!p) return null;
    if (opt === "rest") {
      p.rest = true;
      p.fat = Math.max(0, p.fat - 30);
      mgr.fans = mgrClampStat(mgr.fans + 1);
      return { title: "휴식", text: `${p.name}의 등판을 줄이기로 했어요. 팬들은 다행이라는 반응이에요.`, tone: "" };
    }
    p.risk = true;
    mgr.fans = mgrClampStat(mgr.fans - 4);
    return { title: "강행", text: mgrFill(pick(MGR_FANS.overuse), mgr, { name: p.name }) + " 같은 댓글이 달려요.", tone: "bad" };
  },

  callup(mgr, item, opt) {
    const my = mgrMy(mgr);
    const p = mgrFind(my, item.data.pid);
    if (!p || opt !== "up") return { title: "보류", text: "2군에서 더 지켜보기로 했어요.", tone: "" };
    const used = new Set([...my.lineup.map((s) => s.id), ...my.rot, my.closer, ...my.setup]);
    const pool = mgrActive(my).filter((q) => q.bat === p.bat && !used.has(q.id) && !q.frn);
    let out = "";
    if (mgrActive(my).length >= mgrActiveLimit(mgr) && pool.length) {
      const down = mgrBest(pool, (q) => -mgrOvr(q));
      mgrDemote(mgr, my, down.id);
      out = ` 대신 ${mgrJ(down.name, "이")} 내려갔어요.`;
    }
    const err = mgrPromote(mgr, my, p.id);
    if (err) return { title: "등록 실패", text: err, tone: "bad" };
    p.mood = mgrClampStat(p.mood + 12);
    mgr.fans = mgrClampStat(mgr.fans + 1);
    return { title: "1군 등록", text: `${mgrJ(p.name, "이")} 1군에 올라왔어요.${out} 라인업에 넣을지는 감독이 정해요.`, tone: "good" };
  },

  press(mgr, item, opt) {
    const my = mgrMy(mgr);
    const all = (d) => my.players.forEach((p) => (p.mood = mgrClampStat(p.mood + d)));
    const set = { trust: 0, fans: 0, mood: 0, text: "" };
    if (opt === "mine") Object.assign(set, { trust: -1, fans: 2, mood: 3, text: '선수들이 기사를 돌려 봤어요. 주장이 "감독님한테 미안하다"고 했대요.' });
    if (opt === "blame") Object.assign(set, { trust: 1, fans: 0, mood: -5, text: "라커룸이 조용해졌어요. 누구를 말한 건지 다들 눈치를 봐요." });
    if (opt === "ump") Object.assign(set, { trust: -1, fans: -2, mood: 2, text: "KBO가 제재금 100만 원을 매겼어요. 핑계라는 댓글이 많아요." });
    if (opt === "players") Object.assign(set, { trust: 0, fans: 1, mood: 4, text: "선수들이 인터뷰 영상을 단체방에 올렸대요." });
    if (opt === "plan") Object.assign(set, { trust: 2, fans: 0, mood: 0, text: "단장이 기사를 보고 흐뭇해했다는 후문이에요." });
    if (opt === "title") {
      Object.assign(set, { trust: 0, fans: 4, mood: 1, text: "팬 커뮤니티가 달아올랐어요. 대신 이제 가을야구로는 만족 못 할 거예요." });
      if (mgr.season.goal === "post") mgr.season.goal = "title";
    }
    all(set.mood);
    mgr.trust = mgrClampStat(mgr.trust + set.trust);
    mgr.fans = mgrClampStat(mgr.fans + set.fans);
    const names = { mine: "내 책임", blame: "선수 질책", ump: "판정 불만", players: "선수들 덕", plan: "계획대로", title: "우승 선언" };
    return { title: names[opt], text: set.text, tone: "" };
  },

  // 가을야구 한 경기 (season.js mgrPostGamePlay)
  postGame(mgr, item, opt) {
    return mgrPostGamePlay(mgr, Number(opt), item.data.osp) || { title: "경기 없음", text: "", tone: "" };
  },

  // 예전 저장에 남은 운영 방침·1차전 선발 질문 (v32부터 안 물어봄)
  series(mgr, item, opt) {
    mgr.season.post.plan = opt;
    const names = { normal: "순리대로", ace: "에이스 당겨쓰기", pen: "불펜 총력전", bats: "작전 야구" };
    return { title: names[opt], text: "", tone: "" };
  },

  seriesMd(mgr, item, opt) {
    const n = Number(opt);
    mgr.season.post.md = { n, bold: n > 0 && n === item.data.min };
    if (!n) return { title: "말보다 경기로", text: "담담한 각오만 밝혔어요.", tone: "" };
    return {
      title: `손가락 ${n}개`,
      text: n === item.data.min ? "기자들 플래시가 터졌어요. 선수들도 기가 살았어요." : `${n}차전 승부를 예상했어요.`,
      tone: "",
    };
  },

  seriesSp(mgr, item, opt) {
    mgr.season.post.sp = Number(opt);
    const my = mgrMy(mgr);
    const p = my && mgrFind(my, Number(opt));
    return { title: "1차전 선발 발표", text: p ? `1차전 선발은 ${p.name}.` : "", tone: "" };
  },
};
