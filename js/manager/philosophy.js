// =============================================
// philosophy.js : 구단 육성 철학 (데이터파 / 올드스쿨 / 육성형)
// - 첫 캠프에 고름 (mgr.phil). 2년 지나면 겨울에 바꿀지 물어봄. 내 구단에만 team.phil 로 붙음
// - 코치: 이력으로 성향(sty)이 갈림. 철학이 맞는 코치는 능력 보정 +, 데이터파↔올드스쿨은 서로 안 맞음. 시장에도 맞는 코치가 더 나옴
// - 성장: 많이 크는 능력치 방향(lean)과 성장 배율, 부상 위험
// - 팬·선수: 한 달 결산 때 팬심·기분이 조금씩 (mgrPhilMonth)
// =============================================

const MGR_PHIL = {
  data: {
    name: "데이터파",
    icon: "📊",
    desc: "트래킹 데이터로 선수를 봐요. 선구안·제구 위주로 크고 부상 관리가 좋아요. 이기면 '데이터 야구', 지면 '숫자 놀음' 소리를 들어요",
    grow: 1,
    young: 1,
    safe: 0.88,
    lean: { bat: ["eye", "contact"], pit: ["control", "breaking"] },
    bios: ["전력분석원 출신", "미국 마이너 코치 출신", "트래킹 데이터 분석관 출신"],
  },
  old: {
    name: "올드스쿨",
    icon: "🔥",
    desc: "많이 던지고 많이 쳐서 몸으로 익혀요. 힘·구속·체력이 크고 성장도 빠르지만 다치기 쉬워요. 고참들은 좋아하고 어린 선수는 힘들어해요",
    grow: 1.08,
    young: 1,
    safe: 1.12,
    lean: { bat: ["power", "defense"], pit: ["velocity", "stamina"] },
    bios: ["선수 출신 지도자", "일본 연수 다녀옴", "스파르타 훈련으로 유명"],
  },
  youth: {
    name: "육성형",
    icon: "🌱",
    desc: "어린 선수에게 기회를 줘요. 만 23세 이하가 더 빨리 크고 팬들이 성적을 좀 기다려 줘요. 대신 고참들이 서운해해요",
    grow: 1,
    young: 1.15,
    safe: 1,
    lean: null,
    bios: ["2군 코치 오래 함", "유소년 대표팀 코치 출신", "육성군 총괄 출신"],
  },
};
const MGR_PHIL_KEYS = Object.keys(MGR_PHIL);
const MGR_PHIL_FIT = { good: 0.3, bad: -0.15, ask: 2 }; // 맞는 코치 능력 보정(+6 정도), 안 맞는 코치 / 몇 년마다 다시 물음

// 코치 성향: 이력으로 정함 (은퇴 선수 출신 '전 ○○'은 올드스쿨)
function mgrCoachSty(c) {
  if (!c) return "";
  if (c.sty) return c.sty;
  if (/^전 /.test(c.bio)) return "old";
  return MGR_PHIL_KEYS.find((k) => MGR_PHIL[k].bios.includes(c.bio)) || "";
}

// 코치 보정에 더할 값 (coach.js mgrCoachK)
function mgrPhilFit(team, c) {
  const ph = team.phil;
  const sty = mgrCoachSty(c);
  if (!ph || !sty) return 0;
  if (ph === sty) return MGR_PHIL_FIT.good;
  return (ph === "data" && sty === "old") || (ph === "old" && sty === "data") ? MGR_PHIL_FIT.bad : 0;
}
const mgrPhilTag = (team, c) => {
  const sty = mgrCoachSty(c);
  if (!sty) return "";
  const f = mgrPhilFit(team, c);
  return ` <span class="mgr-phil-tag${f > 0 ? " good" : f < 0 ? " bad" : ""}">${MGR_PHIL[sty].icon} ${MGR_PHIL[sty].name}${f > 0 ? " ✓" : f < 0 ? " ✗" : ""}</span>`;
};

// 내 구단에만 철학을 붙임 (새 시즌·고를 때)
function mgrPhilSync(mgr) {
  for (const t of mgrTeams(mgr)) if (t.phil && t.name !== mgr.team) delete t.phil;
  const my = mgrMy(mgr);
  if (my && mgr.phil) my.phil = mgr.phil;
}

// 성장 (develop.js mgrGrowTeam): 배율과 많이 크는 능력치
function mgrPhilGrow(team, p) {
  const P = MGR_PHIL[team.phil];
  if (!P) return 1;
  return P.grow * (p.age <= 23 ? P.young : 1);
}
function mgrPhilLean(team, p) {
  const P = MGR_PHIL[team.phil];
  return P && P.lean ? P.lean[p.bat ? "bat" : "pit"] : null;
}
// 부상 위험 배율 (team-sim.js)
const mgrPhilSafe = (team) => (MGR_PHIL[team.phil] ? MGR_PHIL[team.phil].safe : 1);

// ---------------------------------------------
// 1. 고르기
// ---------------------------------------------
function mgrPhilAsk(mgr, again) {
  const my = mgrMy(mgr);
  if (!my || mgr.queue.some((q) => q.key === "phil")) return;
  const cur = mgr.phil;
  const opts = MGR_PHIL_KEYS.map((k) => ({
    id: k,
    label: `${MGR_PHIL[k].icon} ${MGR_PHIL[k].name}${k === cur ? " (지금 그대로)" : ""}`,
    detail: MGR_PHIL[k].desc,
  }));
  const text = again
    ? `${mgrShort(my.name)}에 ${MGR_PHIL[cur].name} 색을 입힌 지 ${mgr.year - mgr.philY + 1}년째예요. 이대로 갈지, 방향을 틀지 정해 주세요. 바꾸면 코치진과 선수들이 한동안 헷갈려해요.`
    : `단장이 구단 육성 철학을 물어요. 코치를 어떤 사람으로 채울지, 선수를 어느 쪽으로 키울지, 팬들이 우리를 어떻게 볼지가 달라져요.`;
  mgrAsk(mgr, "phil", "🧭 구단 육성 철학", text, opts, { again: !!again });
}

MGR_HANDLERS.phil = (mgr, item, opt) => {
  const my = mgrMy(mgr);
  if (!my || !MGR_PHIL[opt]) return null;
  const P = MGR_PHIL[opt];
  if (item.data.again && opt === mgr.phil) {
    mgr.philY = mgr.year;
    return { title: `${P.icon} ${P.name} 그대로`, text: "지금 방향을 밀고 가요.", tone: "" };
  }
  const changed = !!mgr.phil;
  mgr.phil = opt;
  mgr.philY = mgr.year;
  mgrPhilSync(mgr);
  if (changed) {
    mgr.trust = mgrClampStat(mgr.trust - 2);
    for (const p of my.players) p.mood = mgrClampStat(p.mood - 2);
  }
  // 맞는 코치·안 맞는 코치 수
  const cs = MGR_COACH_KEYS.map((k) => my.coaches[k]);
  const good = cs.filter((c) => mgrPhilFit(my, c) > 0).length;
  const bad = cs.filter((c) => mgrPhilFit(my, c) < 0).length;
  const fans = {
    data: "젊은 팬들은 반기고, 오래된 팬들은 '야구는 숫자가 아니다'며 지켜보겠대요.",
    old: "오래된 팬들이 '근성 야구'를 반겨요.",
    youth: "팬들이 '키워서 쓰자'며 기다려 주겠대요.",
  }[opt];
  mgrPaperAdd(mgr, {
    tag: "구단",
    head: `${mgrShort(my.name)}, '${P.name}' 선언`,
    sub: fans,
    photo: "단장과 악수하는 감독",
    items: [{ h: "코치진", b: `철학 맞는 코치 ${good}명 · 안 맞는 코치 ${bad}명` }],
  });
  return {
    title: `${P.icon} ${P.name}${changed ? "로 방향 전환" : ""}`,
    text: `${fans} 지금 코치진 중 철학이 맞는 코치 ${good}명${bad ? `, 안 맞는 코치 ${bad}명` : ""}. 프런트 탭 코치진 표에 성향이 보여요.${changed ? " 방향을 틀어서 선수단이 조금 어수선해요." : ""}`,
    tone: "good",
  };
};

// ---------------------------------------------
// 2. 코치 시장 (coach.js mgrCoachWinter 끝): 철학 맞는 후보를 3명은 채움
// ---------------------------------------------
function mgrPhilPool(mgr) {
  const ph = mgr.phil;
  const pool = mgr.coachPool || [];
  if (!ph || !mgr.team) return;
  let fit = pool.filter((c) => mgrCoachSty(c) === ph).length;
  for (const c of pool) {
    if (fit >= 3) break;
    if (mgrCoachSty(c) || /^전 /.test(c.bio)) continue;
    c.bio = pick(MGR_PHIL[ph].bios);
    c.sty = ph;
    fit++;
  }
}

// ---------------------------------------------
// 3. 한 달 결산 (team-sim.js mgrCloseMonth): 팬심·선수 기분. 보고서 한 줄을 돌려줌
// ---------------------------------------------
function mgrPhilMonth(mgr, w, l) {
  const my = mgrMy(mgr);
  if (!my || !mgr.phil) return "";
  const win = w > l;
  const lose = l > w + 2;
  let df = 0;
  let line = "";
  const vets = my.players.filter((p) => p.age >= 32 && p.lv === 1);
  const kids = my.players.filter((p) => p.age <= 23);
  if (mgr.phil === "data") {
    if (win) {
      df = 1;
      line = "📊 '데이터 야구가 통했다'는 기사가 났어요.";
    } else if (lose) {
      df = -1;
      line = "📊 '숫자 놀음'이라는 비판 댓글이 늘었어요.";
    }
    for (const p of vets) if (Math.random() < 0.3) p.mood = mgrClampStat(p.mood - 1);
  } else if (mgr.phil === "old") {
    for (const p of vets) p.mood = mgrClampStat(p.mood + 1);
    for (const p of kids) if (Math.random() < 0.4) p.mood = mgrClampStat(p.mood - 1);
    if (win) {
      df = 1;
      line = "🔥 오래된 팬들이 '근성 야구'에 박수를 쳐요.";
    }
  } else if (mgr.phil === "youth") {
    for (const p of kids) if (p.lv === 1) p.mood = mgrClampStat(p.mood + 1);
    for (const p of vets) if (Math.random() < 0.4) p.mood = mgrClampStat(p.mood - 1);
    if (lose) {
      df = 1; // 져도 기다려 줌 (결산 감점 일부 상쇄)
      line = "🌱 팬들이 '어린 선수들 크는 맛에 본다'며 버텨 줘요.";
    }
    if (my.gm === "rebuild") mgr.trust = mgrClampStat(mgr.trust + 1);
  }
  mgr.fans = mgrClampStat(mgr.fans + df);
  return line;
}

// 프런트 탭 (manager-club.js) 철학 상자
function mgrPhilHtml(mgr, my) {
  const P = MGR_PHIL[mgr.phil];
  if (!P) return `<h3>🧭 육성 철학</h3><p class="small">아직 안 정했어요. 캠프 때 단장이 물어봐요.</p>`;
  const cs = MGR_COACH_KEYS.map((k) => my.coaches[k]);
  const good = cs.filter((c) => mgrPhilFit(my, c) > 0).length;
  return `<h3>🧭 육성 철학 <small>${P.icon} ${P.name} · ${mgr.philY}년부터</small></h3><p class="small">${P.desc}. 철학이 맞는 코치(✓)는 능력보다 조금 더 잘하고, 안 맞는 코치(✗)는 조금 덜해요. 지금 맞는 코치 ${good}명. ${MGR_PHIL_FIT.ask}년이 지나면 겨울에 방향을 바꿀 수 있어요.</p>`;
}
