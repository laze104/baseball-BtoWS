// =============================================
// owner.js : 모기업·구단주 (v1.15)
// - team.own = { biz 모기업 실적 5~95, boss 구단주 만족 0~100, hist [{y,biz,d}], rumor 매각설, owner 새 주인, btype, sold [{y,from,to}], alias {full, short} }
//   옛 저장엔 없음 → mgrOwn 이 처음 볼 때 씀씀이(MGR_TEAMS.money)로 채움 (난수 안 씀)
// - 겨울마다 실적이 바뀌고 그만큼 내년 예산이 ±6% (mgrOwnerBudget). 하한액 규정은 그대로 지킴
// - 시즌 중 한 해 한 번쯤 내 구단에 일이 생김 (mgrOwnerMonth): 긴축 통보 / 회장 격려금 / 구단주 기용 간섭 / 계열사 마케팅 / 매각설
// - 매각설 난 구단은 겨울에 팔릴 수 있음. 실제처럼 이름이 바뀜 (SK → SSG, 넥센 → 키움 같은 일)
//   새 주인은 가상 회사 (실제 기업 이름은 안 씀). 내 구단이면 새 이름을 감독에게도 물어봄
// - 바뀐 이름은 화면 글자만 바꿈 (저장 키·구단 이름표는 그대로라 옛 저장이 안 깨짐): mgrShort + 화면 글자 바꾸기 (manager-view.js)
// - 키움은 모기업 대신 메인 스폰서 (네이밍 스폰서 계약)
// =============================================

const MGR_OWN = {
  monthP: 0.14, // 달마다 일이 생길 확률 (한 시즌 한 번까지)
  budK: 0.06, // 실적 50에서 ±45 벗어나면 예산 ±6%
  cut: 0.03, // 긴축 통보: 시즌 중 예산 3% 삭감
};

// 가상 인수 기업 (type: rich 돈 많이 씀 / steady 보통 / frugal 짠물)
const MGR_BUYERS = [
  { name: "한빛그룹", brand: "한빛", type: "rich", desc: "배터리·반도체로 큰 신흥 그룹. 야구단을 그룹 얼굴로 쓰고 싶어 해요" },
  { name: "누리소프트", brand: "누리", type: "rich", desc: "게임·플랫폼 IT 기업. 데이터 야구에 돈을 아끼지 않아요", lab: 1 },
  { name: "다온금융지주", brand: "다온", type: "steady", desc: "보수적인 금융지주. 성적보다 이미지와 안정을 봐요" },
  { name: "새벽유통", brand: "새벽", type: "steady", desc: "전국 마트·편의점 체인. 관중 마케팅에 진심이에요" },
  { name: "청운건설", brand: "청운", type: "frugal", desc: "건설 경기 따라 출렁이는 회사. 지갑이 얇아요" },
  { name: "하람식품", brand: "하람", type: "frugal", desc: "식품 회사. 육성으로 버티는 '저비용 고효율'을 원해요" },
];
const MGR_BUYER_TYPE = {
  rich: { biz: 75, bud: 1.12, name: "큰손" },
  steady: { biz: 58, bud: 1.02, name: "안정형" },
  frugal: { biz: 45, bud: 0.93, name: "짠물" },
};
const MGR_NEW_MASCOTS = ["썬더스", "나이츠", "스톰즈", "블레이즈", "코메츠", "팰컨스"];

let mgrAliasMap = {}; // 구단 이름표 → { full, short } (팔려서 이름이 바뀐 구단만)

function mgrOwn(team) {
  if (!team.own) {
    const m = (MGR_TEAMS[team.name] || { money: 0.9 }).money;
    team.own = { biz: Math.round(38 + m * 20), boss: 50, hist: [], rumor: 0, sold: [] };
  }
  return team.own;
}

// 모기업 부르는 말
const mgrOwnLabel = (team) => (mgrOwn(team).owner ? mgrOwn(team).owner : team.name === "키움 히어로즈" ? "메인 스폰서" : "모기업");
const mgrBizWord = (v) => (v >= 75 ? "역대급 호황" : v >= 60 ? "호조" : v >= 42 ? "보통" : v >= 25 ? "부진" : "위기");

// 바뀐 이름 목록 다시 만들기 (불러오기·만들기·매각 뒤)
function mgrAliasSync(mgr) {
  mgrAliasMap = {};
  for (const t of mgrTeams(mgr)) if (t.own && t.own.alias) mgrAliasMap[t.name] = t.own.alias;
}

// 글 속 옛 이름 → 새 이름
function mgrAliasText(text) {
  let out = text;
  for (const k in mgrAliasMap) out = out.split(k).join(mgrAliasMap[k].full);
  return out;
}

// ---------------------------------------------
// 1. 겨울: 실적 → 예산, 매각
// ---------------------------------------------

// 구단 하나 (offseason.js mgrStartOffseason, mgrBudgetYear 바로 뒤). 내 구단이면 보고서 한 줄
function mgrOwnerBudget(mgr, team) {
  const o = mgrOwn(team);
  const shock = Math.random() < 0.08 ? (Math.random() < 0.5 ? -22 : 18) : 0;
  o.biz = clamp(Math.round(o.biz * 0.6 + 20 + gauss() * 12 + shock), 5, 95);
  const before = team.budget;
  if (team.name === mgr.team && mgrCapChal(mgr)) return ""; // 캡 도전 중엔 예산 고정 (challenge.js)
  team.budget = Math.round(team.budget * (1 + ((o.biz - 50) / 45) * MGR_OWN.budK));
  team.budget = Math.max(team.budget, Math.round(mgrFloor(mgr.year + 1) * 1.15)); // 하한액은 지킴 (salary.js)
  o.hist.push({ y: mgr.year, biz: o.biz, d: team.budget - before });
  if (o.hist.length > 8) o.hist.shift();
  if (!o.rumor && o.biz <= 22 && Math.random() < 0.5) {
    o.rumor = 1;
    if (team.name !== mgr.team)
      mgrMail(mgr, `[소문] ${mgrShort(team.name)} 매각설`, `${mgrOwnLabel(team)} 실적이 바닥이라 구단을 내놓는다는 말이 돌아요.`, "news");
  }
  if (team.name !== mgr.team) return "";
  const d = team.budget - before;
  return `🏢 ${mgrOwnLabel(team)} 실적 ${mgrBizWord(o.biz)} (${o.biz}) → 내년 구단 예산 ${d >= 0 ? "+" : "-"}${fmtMoney(Math.abs(d))}${o.rumor ? " · ⚠️ 매각설이 돌고 있어요" : ""}`;
}

// 겨울 뒷정리 (mgrStartOffseason 보고서 직전): 매각, 구단주 평가
function mgrOwnerWinter(mgr) {
  const lines = [];
  const my = mgrMy(mgr);
  // 매각은 한 겨울에 한 구단까지
  const cands = mgrTeams(mgr).filter((t) => mgrOwn(t).rumor);
  for (const t of shuffle(cands)) {
    const o = mgrOwn(t);
    if (Math.random() >= clamp(0.3 + (35 - o.biz) / 100, 0.15, 0.6)) continue;
    lines.push(mgrSellTeam(mgr, t));
    break;
  }
  if (my) {
    const o = mgrOwn(my);
    const rank = mgr.season.final ? mgr.season.final.indexOf(my.name) + 1 : 5;
    o.boss = mgrClampStat(o.boss * 0.7 + 15 + (5.5 - rank) * 3 + (mgr.season.champ === my.name ? 10 : 0));
    if (o.boss <= 25) {
      mgr.trust = mgrClampStat(mgr.trust - 6);
      lines.push(`🏢 구단주가 시즌 결과에 크게 실망했대요. 단장에게 "감독 거취를 다시 보라"고 했다는 말이 돌아요. (단장 신뢰 -6)`);
    } else if (o.boss >= 75) {
      mgr.trust = mgrClampStat(mgr.trust + 4);
      lines.push(`🏢 구단주가 송년회에서 감독 이름을 직접 불렀어요. "내년에도 믿습니다." (단장 신뢰 +4)`);
    }
  }
  mgrAliasSync(mgr);
  return lines;
}

// 구단 팔기. 내 구단이면 새 이름을 물어봄
function mgrSellTeam(mgr, team) {
  const o = mgrOwn(team);
  mgr.buyers = mgr.buyers || [];
  const pool = MGR_BUYERS.filter((b) => !mgr.buyers.includes(b.name));
  const b = pick(pool.length ? pool : MGR_BUYERS);
  mgr.buyers.push(b.name);
  const T = MGR_BUYER_TYPE[b.type];
  const oldShort = mgrShort(team.name);
  o.sold.push({ y: mgr.year, from: o.owner || `${oldShort} ${mgrOwnLabel(team)}`, to: b.name });
  o.owner = b.name;
  o.btype = b.type;
  o.biz = T.biz;
  o.rumor = 0;
  o.boss = 50;
  team.budget = Math.max(Math.round(team.budget * T.bud), Math.round(mgrFloor(mgr.year + 1) * 1.15));
  if (b.lab) team.lab = Math.min(3, mgrLab(team) + 1); // dataroom.js
  const mascot = team.name.split(" ").pop();
  o.alias = { full: `${b.brand} ${mascot}`, short: b.brand };
  mgrAliasSync(mgr);
  const head = `${oldShort} 구단, ${b.name}에 팔렸어요. ${b.desc}.`;
  if (team.name !== mgr.team) {
    mgrMail(mgr, `[속보] ${oldShort} 매각 → ${o.alias.full}`, `${head} 새 이름은 '${o.alias.full}'.`, "news");
    return `📰 ${head} 새 이름은 '${o.alias.full}'.`;
  }
  // 내 구단: 단장 신뢰는 새로 시작, 선수단 술렁임, 새 이름 의견
  mgr.trust = mgrClampStat(Math.min(mgr.trust, 50) - 3);
  for (const p of team.players) p.mood = mgrClampStat(p.mood - 3);
  const names = [
    `${b.brand} ${mascot}`,
    ...shuffle(MGR_NEW_MASCOTS.slice())
      .slice(0, 2)
      .map((m) => `${b.brand} ${m}`),
  ];
  mgrAsk(
    mgr,
    "own",
    `🏢 구단 매각: 새 주인 ${b.name}`,
    `${head} 새 구단주(${T.name})가 감독실에 들러 "감독님은 일단 그대로 갑니다. 이름은 어떻게 하면 좋겠습니까?" 하고 물어요. 단장 신뢰는 새로 쌓아야 해요.`,
    [
      { id: "n0", label: `'${names[0]}'`, detail: "상징은 그대로 두고 회사 이름만. 팬들이 안심해요" },
      { id: "n1", label: `'${names[1]}'`, detail: "새 출발을 강조. 오래된 팬들은 서운해해요" },
      { id: "n2", label: `'${names[2]}'`, detail: "새 출발을 강조. 오래된 팬들은 서운해해요" },
      { id: "x", label: "구단주에게 맡긴다", detail: "의견을 내지 않아요. 구단주는 회사 이름만 바꿔요" },
    ],
    { kind: "rename", names },
  );
  mgrMail(mgr, `[구단] ${b.name} 인수 확정`, head, "front");
  return `🏢 ${head} 새 구단주 성향: ${T.name}.`;
}

// ---------------------------------------------
// 2. 시즌 중 (mgrCloseMonth, 달이 끝날 때)
// ---------------------------------------------
function mgrOwnerMonth(mgr) {
  const S = mgr.season;
  const my = mgrMy(mgr);
  if (!my || S.mi >= 5 || S.ownEv || mgr.chal) return;
  if (Math.random() >= MGR_OWN.monthP) return;
  const o = mgrOwn(my);
  const rank = mgrRank(mgr, my.name);
  const label = mgrOwnLabel(my);
  // 1군 밖에 있는 비싼 선수 (구단주가 '왜 안 쓰냐'고 할 만한)
  const used = new Set([...my.lineup.map((s) => s.id), ...my.rot]);
  const idle = my.players.filter((p) => !p.frn && !p.il && !used.has(p.id) && p.sal >= 60000).sort((a, b) => b.sal - a.sal)[0];
  let kind = "";
  if (!o.rumor && o.biz <= 30 && Math.random() < 0.6) kind = "rumor";
  else if (o.biz < 42) kind = "cut";
  else if (o.biz >= 60 && rank <= 3) kind = "bonus";
  else if (idle && Math.random() < 0.5) kind = "meddle";
  else kind = "brand";
  S.ownEv = kind;
  const ask = (title, text, opts, data) => mgrAsk(mgr, "own", title, text, opts, { kind, ...(data || {}) });
  if (kind === "cut")
    ask(
      `🏢 [${label}] 비상경영 통보`,
      `${label} 실적이 나빠 그룹 전체가 비상경영에 들어갔어요. 단장이 "올해 구단 운영비를 ${Math.round(MGR_OWN.cut * 100)}% 줄이랍니다" 하고 전해요.`,
      [
        { id: "ok", label: "받아들인다", detail: "예산이 줄어요. 구단주는 고마워해요" },
        { id: "no", label: "성적으로 보답하겠다며 버틴다", detail: "삭감은 반만. 구단주 기분은 상하지만 팬들은 좋아해요" },
        { id: "self", label: "내 연봉부터 깎아 달라고 한다", detail: "감독 연봉 10% 반납. 선수단이 감동해요" },
      ],
    );
  else if (kind === "bonus")
    ask(`🏢 [${label}] 회장 격려금`, `${label} 실적도 좋고 팀도 ${rank}위라 회장이 격려금을 보냈어요. 어떻게 쓸까요?`, [
      { id: "players", label: "선수단에 전부 나눈다", detail: "선수단 기분이 크게 올라요" },
      { id: "staff", label: "코치진·프런트와 나눈다", detail: "기분도 조금, 단장 신뢰도 조금" },
      { id: "lab", label: "데이터실 장비를 산다", detail: `데이터실이 한 단계 올라가요 (지금 ${mgrLab(my)}단계)` },
    ]);
  else if (kind === "meddle")
    ask(
      `🏢 [구단주] "${idle.name} 왜 안 씁니까?"`,
      `구단주가 단장을 통해 물어 왔어요. 연봉 ${fmtMoney(idle.sal)}짜리 ${idle.name}(${mgrPos(idle)})이 왜 경기에 안 나오냐고요. 프런트가 큰돈 들인 선수라 신경 쓰는 눈치예요.`,
      [
        { id: "obey", label: "다음 달부터 쓰겠다고 한다", detail: "구단주는 만족. 지금 주전은 서운해해요" },
        { id: "refuse", label: '"기용은 감독 몫입니다"', detail: "선수단은 감독을 믿지만 구단주는 불쾌해해요" },
        { id: "soft", label: "단장을 통해 데이터로 설명한다", detail: "통하면 무난히 넘어가요. 안 통하면 찜찜하게 남아요" },
      ],
      { pid: idle.id },
    );
  else if (kind === "brand")
    ask(
      `🏢 [${label}] 계열사 스페셜 데이`,
      `${label} 홍보팀이 다음 홈 3연전을 계열사 스페셜 데이로 열겠대요. 특별 유니폼, 경기 전 팬 사인회까지 선수들이 해 줘야 해요.`,
      [
        { id: "yes", label: "적극 협조한다", detail: "팬심·구단주 기분 ↑, 선수들은 좀 피곤해해요" },
        { id: "half", label: "유니폼만 입고 사인회는 뺀다", detail: "무난해요" },
        { id: "no", label: "순위 싸움 중이라 거절한다", detail: "구단주 기분이 상해요" },
      ],
    );
  else if (kind === "rumor") {
    o.rumor = 1;
    ask(
      `📰 매각설: "${mgrShort(my.name)} 새 주인 찾는다"`,
      `${label} 사정이 어려워 구단을 판다는 기사가 났어요. 구단은 "사실무근"이라지만 선수들이 술렁여요. 기자들이 감독 생각을 물어요.`,
      [
        { id: "calm", label: "선수단부터 다독인다", detail: "선수단 동요를 막아요. 말은 아껴요" },
        { id: "voice", label: '"구단을 지켜 주십시오" 공개 발언', detail: "팬들은 열광, 구단주는 불쾌해해요" },
        { id: "quiet", label: '"저는 야구만 합니다"', detail: "아무 일도 안 생기지만 선수들은 조금 불안해해요" },
      ],
    );
  }
}

MGR_HANDLERS.own = (mgr, item, opt) => {
  const my = mgrMy(mgr);
  if (!my) return null;
  const o = mgrOwn(my);
  const D = item.data;
  const mood = (d) => {
    for (const p of my.players) p.mood = mgrClampStat(p.mood + d);
  };
  const boss = (d) => (o.boss = mgrClampStat(o.boss + d));
  if (D.kind === "rename") {
    const name = opt === "x" ? D.names[0] : D.names[Number(opt.slice(1))];
    o.alias = { full: name, short: name.split(" ")[0] };
    mgrAliasSync(mgr);
    if (opt === "n0") mgr.fans = mgrClampStat(mgr.fans + 3);
    if (opt === "n1" || opt === "n2") mgr.fans = mgrClampStat(mgr.fans - 3);
    if (opt !== "x") boss(4);
    return { title: `새 이름 '${name}'`, text: `${o.owner} 시대가 열렸어요. 내년 시즌부터 '${name}'으로 뛰어요.`, tone: "good" };
  }
  if (D.kind === "cut") {
    const cut = Math.round(my.budget * MGR_OWN.cut);
    if (opt === "ok") {
      my.budget -= cut;
      boss(8);
      mgr.trust = mgrClampStat(mgr.trust + 2);
      return { title: "긴축 수용", text: `구단 예산이 ${fmtMoney(cut)} 줄었어요. 구단주가 "어려울 때 함께해 줘서 고맙다"고 했대요.`, tone: "" };
    }
    if (opt === "no") {
      my.budget -= Math.round(cut / 2);
      boss(-8);
      mgr.fans = mgrClampStat(mgr.fans + 3);
      return { title: "반만 삭감", text: `삭감은 ${fmtMoney(Math.round(cut / 2))}로 줄었지만 구단주 표정이 굳었대요. 이제 성적으로 말해야 해요.`, tone: "" };
    }
    mgr.contract.sal = Math.round(mgr.contract.sal * 0.9);
    mood(4);
    boss(6);
    return {
      title: "감독 연봉 반납",
      text: "감독이 먼저 연봉 10%를 내놓자 구단은 선수단 운영비는 손대지 않기로 했어요. 라커룸 분위기가 좋아요.",
      tone: "good",
    };
  }
  if (D.kind === "bonus") {
    if (opt === "players") mood(7);
    else if (opt === "staff") {
      mood(3);
      mgr.trust = mgrClampStat(mgr.trust + 3);
    } else my.lab = Math.min(3, mgrLab(my) + 1);
    boss(4);
    return {
      title: "격려금",
      text: opt === "lab" ? `데이터실이 ${mgrLab(my)}단계가 됐어요. 다음 리포트부터 더 정확해져요.` : "선수단 표정이 밝아졌어요.",
      tone: "good",
    };
  }
  if (D.kind === "meddle") {
    const p = mgrFind(my, D.pid);
    if (opt === "obey") {
      boss(8);
      if (p) p.mood = mgrClampStat(p.mood + 10);
      for (const s of my.lineup.slice(0, 3)) {
        const q = mgrFind(my, s.id);
        if (q) q.mood = mgrClampStat(q.mood - 4);
      }
      return {
        title: "구단주 뜻대로",
        text: `${p ? p.name : "그 선수"}에게 기회를 주기로 했어요. 라인업은 라인업 탭에서 직접 바꿔 주세요. 주전들 눈치가 보여요.`,
        tone: "",
      };
    }
    if (opt === "refuse") {
      boss(-10);
      mood(2);
      return { title: "기용은 감독 몫", text: "선수들은 감독 편이라는 걸 알았어요. 구단주는 '두고 보자'고 했대요.", tone: "" };
    }
    const ok = Math.random() < 0.45 + (mgr.bg === "analyst" ? 0.2 : 0) + mgrLab(my) * 0.05;
    boss(ok ? 0 : -5);
    return {
      title: ok ? "설명이 통했어요" : "찜찜하게 남았어요",
      text: ok ? "데이터실 자료를 본 구단주가 고개를 끄덕였대요." : "구단주가 자료는 안 보고 '알겠다'고만 했대요.",
      tone: ok ? "good" : "",
    };
  }
  if (D.kind === "brand") {
    if (opt === "yes") {
      mgr.fans = mgrClampStat(mgr.fans + 3);
      boss(6);
      for (const p of mgrActive(my)) p.fat = clamp((p.fat || 0) + 3, 0, 100);
    } else if (opt === "half") boss(2);
    else boss(-6);
    return { title: "스페셜 데이", text: opt === "no" ? "홍보팀이 서운해한대요." : "특별 유니폼이 팬들 사이에서 화제예요.", tone: opt === "no" ? "" : "good" };
  }
  if (D.kind === "rumor") {
    if (opt === "calm") return { title: "선수단 다독이기", text: '"우리는 야구만 하자." 라커룸이 조용해졌어요.', tone: "" };
    if (opt === "voice") {
      mgr.fans = mgrClampStat(mgr.fans + 6);
      boss(-10);
      return { title: "공개 발언", text: "팬들이 SNS에서 '구단 지키기' 운동을 시작했어요. 구단주 쪽은 불쾌해한대요.", tone: "" };
    }
    mood(-3);
    return { title: "말 아끼기", text: "선수들이 불안한 눈치예요.", tone: "" };
  }
  return null;
};
