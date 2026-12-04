// =============================================
// stages.js : 단장 신뢰·팬심 단계와 단계마다 생기는 이벤트
// 매달 결산 뒤 (people.js mgrMonthReport) mgrStageEvents 가 불림
// mgr.stg = { trust: 단계 번호, fans: 단계 번호, seen: { 이벤트 id: 연도 }, prove: 도전한 달 }
//   단계 번호는 0이 제일 좋음. 같은 이벤트는 한 해 한 번만
// =============================================

const MGR_STAGES = {
  trust: [
    { min: 85, name: "전폭 신뢰", ev: "t0" },
    { min: 65, name: "신뢰", ev: "t1" },
    { min: 41, name: "보통", ev: "" },
    { min: 26, name: "의심", ev: "t3" },
    { min: 0, name: "위기", ev: "t4" },
  ],
  fans: [
    { min: 85, name: "열광", ev: "f0" },
    { min: 65, name: "응원", ev: "f1" },
    { min: 41, name: "보통", ev: "" },
    { min: 26, name: "실망", ev: "f3" },
    { min: 0, name: "분노", ev: "f4" },
  ],
};

const mgrStageIdx = (kind, v) => MGR_STAGES[kind].findIndex((s) => v >= s.min);
const mgrStage = (kind, v) => MGR_STAGES[kind][mgrStageIdx(kind, v)];

// 선수단 전체 기분
const mgrTeamMood = (my, d) => {
  for (const p of my.players) p.mood = mgrClampStat(p.mood + d);
};

// 이벤트: title, text, opts[{ id, label, detail, run(mgr, my) → 결과 글 }]
const MGR_STAGE_EV = {
  t0: {
    title: "[단장실] 단장의 선물",
    text: '단장이 감독실로 찾아왔어요. "감독님 덕분에 구단 분위기가 최고입니다. 필요한 거 하나 말씀하세요. 모기업에 올려 보겠습니다."',
    opts: [
      {
        id: "scout",
        label: "전력분석 장비 (트래킹 데이터)",
        detail: "앞으로 다른 구단 선수 능력과 잠재력이 더 정확히 보여요",
        run(mgr) {
          mgr.scout = Math.max(0, (mgr.scout || 0) - 1);
          return "트랙맨·호크아이 장비가 들어왔어요. 전력분석팀 보고서가 한결 정확해졌어요.";
        },
      },
      {
        id: "money",
        label: "선수 영입 예산",
        detail: "구단 예산이 늘어요 (샐러리캡 한도 안에서)",
        run(mgr, my) {
          const add = Math.max(0, Math.min(mgrCap(mgrCapYear(mgr)) * 1.1 - my.budget, Math.round(my.budget * 0.05)));
          my.budget += add;
          return add
            ? `예산이 ${fmtMoney(add)} 늘었어요. 구단 예산 ${fmtMoney(my.budget)}.`
            : "예산은 이미 샐러리캡 끝이라 더 못 늘렸어요. 대신 단장이 고맙다고 했어요.";
        },
      },
      {
        id: "frn",
        label: "외국인 스카우트 보강",
        detail: "올 시즌 외국인 교체 기회가 한 번 더 생겨요",
        run(mgr) {
          mgr.season.fbonus = 1;
          return "해외 스카우트를 한 명 더 붙여 줬어요. 외국인 교체를 한 번 더 할 수 있어요.";
        },
      },
    ],
  },
  t1: {
    title: "[단장실] 단장과 저녁 자리",
    text: '단장이 저녁을 샀어요. "요즘 잘하고 계십니다. 하고 싶은 얘기 있으면 편하게 하세요."',
    opts: [
      {
        id: "ext",
        label: "계약 연장 얘기를 꺼낸다",
        detail: "통하면 계약이 1년 늘어요. 안 통하면 분위기가 조금 어색해져요",
        run(mgr) {
          if (mgr.contract && Math.random() < 0.35 + mgr.trust / 250) {
            mgr.contract.left++;
            mgr.contract.years++;
            return `단장이 "그렇게 하시죠" 했어요. 계약이 1년 늘어 ${mgr.contract.left}년 남았어요.`;
          }
          mgr.trust = mgrClampStat(mgr.trust - 2);
          return '단장이 "시즌 끝나고 얘기하시죠" 하며 웃어넘겼어요. 조금 이른 얘기였나 봐요.';
        },
      },
      {
        id: "team",
        label: "선수단 회식비를 부탁한다",
        detail: "선수들 기분이 좋아져요",
        run(mgr, my) {
          mgrTeamMood(my, 4);
          return "구단이 한우 회식을 쐈어요. 선수단 분위기가 좋아졌어요.";
        },
      },
      {
        id: "plan",
        label: "올해 구상을 차분히 설명한다",
        detail: "단장 신뢰가 조금 더 올라가요",
        run(mgr) {
          mgr.trust = mgrClampStat(mgr.trust + 3);
          return "단장이 고개를 끄덕였어요. 감독 구상을 믿는 눈치예요.";
        },
      },
    ],
  },
  t3: {
    title: "[단장실] 코치진 교체 요구",
    text: '단장이 굳은 얼굴로 왔어요. "타격·투수 코치를 바꿨으면 합니다. 분위기 전환이 필요합니다."',
    opts: [
      {
        id: "ok",
        label: "받아들인다 (코치 교체)",
        detail: "단장 신뢰가 오르지만 코치를 따르던 선수들이 서운해해요",
        run(mgr, my) {
          mgr.trust = mgrClampStat(mgr.trust + 6);
          mgrTeamMood(my, -3);
          mgrCoachShake(mgr, "bat", true); // coach.js
          mgrCoachShake(mgr, "pit", true);
          mgr.season.shake.role = "both";
          return "코치 두 명을 2군으로 내렸어요. 단장은 만족했지만 더그아웃이 조용해졌어요.";
        },
      },
      {
        id: "no",
        label: "거절한다 (코치는 내가 지킨다)",
        detail: "선수단은 감독을 믿게 되지만 단장 신뢰가 떨어져요",
        run(mgr, my) {
          mgr.trust = mgrClampStat(mgr.trust - 4);
          mgrTeamMood(my, 3);
          return '"코치는 제 사람입니다." 선수들은 감독을 다시 봤지만 단장은 불쾌해했어요.';
        },
      },
      {
        id: "prove",
        label: '"다음 달 성적으로 보여 드리겠습니다"',
        detail: "다음 달 5할을 넘기면 신뢰가 크게 오르고, 못 넘기면 크게 떨어져요",
        run(mgr) {
          mgr.stg.prove = mgr.season.mi;
          return '단장이 "한 달 지켜보겠습니다" 하고 나갔어요.';
        },
      },
    ],
  },
  t4: {
    title: "[구단주] 회장님 야구장 방문",
    text: '모기업 회장이 예고 없이 야구장을 찾았어요. 감독실 앞에 수행원들이 서 있어요. 회장이 "요즘 야구가 왜 이렇습니까" 하고 물어요.',
    opts: [
      {
        id: "vision",
        label: "정면으로 팀 비전을 설명한다",
        detail: "통하면 신뢰가 크게 오르고, 안 통하면 더 떨어져요",
        run(mgr) {
          const ok = Math.random() < 0.45 + (mgr.bg === "analyst" ? 0.1 : 0) + (mgr.rep || 0) / 400;
          mgr.trust = mgrClampStat(mgr.trust + (ok ? 9 : -4));
          return ok
            ? '회장이 "그래, 한번 믿어 보지" 하고 웃었어요. 단장 얼굴이 풀렸어요.'
            : '회장이 말없이 일어났어요. 단장이 "큰일 났습니다" 하고 뒤따라 나갔어요.';
        },
      },
      {
        id: "sorry",
        label: "고개 숙여 사과한다",
        detail: "신뢰는 조금 오르지만 팬들은 저자세라고 실망해요",
        run(mgr) {
          mgr.trust = mgrClampStat(mgr.trust + 3);
          mgr.fans = mgrClampStat(mgr.fans - 2);
          return '회장이 "분발하세요" 한마디 남기고 갔어요.';
        },
      },
      {
        id: "shave",
        label: "선수단과 삭발 투혼을 보인다",
        detail: "팬과 선수단이 뭉치고, 회장도 조금 누그러져요",
        run(mgr, my) {
          mgr.fans = mgrClampStat(mgr.fans + 4);
          mgr.trust = mgrClampStat(mgr.trust + 1);
          mgrTeamMood(my, 3);
          return "감독부터 바리캉을 들었어요. 다음 날 신문 1면에 까까머리 선수단 사진이 실렸어요.";
        },
      },
    ],
  },
  f0: {
    title: "[팬] 매진 행렬",
    text: "홈경기 표가 열리자마자 다 팔리고 있어요. 구단 유튜브에 감독 응원가까지 생겼어요. 팬들이 감독 사인회를 열어 달래요.",
    opts: [
      {
        id: "sign",
        label: "사인회에 나간다",
        detail: "팬심이 더 오르고 관중 수입이 늘어요",
        run(mgr, my) {
          mgr.fans = mgrClampStat(mgr.fans + 3);
          my.budget += Math.round(my.budget * 0.01);
          return "두 시간 동안 사인을 했어요. 굿즈가 동났어요.";
        },
      },
      {
        id: "focus",
        label: '"지금은 야구에 집중할 때"라며 사양한다',
        detail: "단장이 좋아해요",
        run(mgr) {
          mgr.trust = mgrClampStat(mgr.trust + 2);
          return "팬들은 아쉬워했지만 단장은 '역시 프로'라며 흐뭇해했어요.";
        },
      },
    ],
  },
  f1: {
    title: "[팬] 팬 미팅 데이",
    text: "구단이 팬 미팅 행사를 열어요. 응원단장이 감독님도 한마디 해 달래요.",
    opts: [
      {
        id: "go",
        label: "무대에 올라 응원가를 같이 부른다",
        detail: "팬심이 올라요",
        run(mgr) {
          mgr.fans = mgrClampStat(mgr.fans + 4);
          return "감독이 응원가를 불렀어요. 영상이 커뮤니티에 돌고 있어요.";
        },
      },
      {
        id: "kids",
        label: "어린이 팬 야구교실을 연다",
        detail: "팬심이 조금 오르고 선수들 기분도 좋아져요",
        run(mgr, my) {
          mgr.fans = mgrClampStat(mgr.fans + 2);
          mgrTeamMood(my, 2);
          return "선수들이 아이들과 캐치볼을 했어요. 다들 웃으면서 돌아왔어요.";
        },
      },
    ],
  },
  f3: {
    title: "[팬] 트럭 시위",
    text: '야구장 앞에 전광판 트럭이 섰어요. "프런트와 감독은 응답하라" 문구가 계속 돌아가요.',
    opts: [
      {
        id: "meet",
        label: "팬 대표를 직접 만난다",
        detail: "팬심이 많이 오르지만 단장은 '감독이 왜 나서냐'고 해요",
        run(mgr) {
          mgr.fans = mgrClampStat(mgr.fans + 6);
          mgr.trust = mgrClampStat(mgr.trust - 1);
          return '팬 대표들과 한 시간 이야기했어요. "감독님 말은 들었다, 성적으로 보여 달라"고 했어요.';
        },
      },
      {
        id: "sns",
        label: "구단 SNS에 입장문을 낸다",
        detail: "팬심이 조금 올라요",
        run(mgr) {
          mgr.fans = mgrClampStat(mgr.fans + 3);
          return "입장문에 댓글이 수천 개 달렸어요. 반응은 반반이에요.";
        },
      },
      {
        id: "skip",
        label: "프런트에 맡기고 경기에 집중한다",
        detail: "팬심은 더 떨어지지만 선수들은 흔들리지 않아요",
        run(mgr, my) {
          mgr.fans = mgrClampStat(mgr.fans - 2);
          mgrTeamMood(my, 1);
          return "트럭은 사흘 더 서 있다가 갔어요.";
        },
      },
    ],
  },
  f4: {
    title: "[팬] 근조화환·퇴진 걸개",
    text: '구단 사무실 앞에 근조화환이 줄지어 섰어요. 외야 관중석에는 "감독 퇴진" 걸개가 걸렸고 관중도 눈에 띄게 줄었어요.',
    opts: [
      {
        id: "face",
        label: "정면 돌파 인터뷰를 한다",
        detail: "통하면 팬심이 오르고, 말실수하면 더 떨어져요",
        run(mgr) {
          const ok = Math.random() < 0.5 + (mgr.bg === "star" ? 0.15 : 0);
          mgr.fans = mgrClampStat(mgr.fans + (ok ? 6 : -4));
          return ok ? '"비난은 제가 다 받겠습니다." 진심이 통했는지 걸개가 내려갔어요.' : "인터뷰 한 줄이 잘려 나가서 더 큰 논란이 됐어요.";
        },
      },
      {
        id: "cheer",
        label: "응원단장·서포터즈와 면담한다",
        detail: "팬심이 오르지만 단장은 불편해해요",
        run(mgr) {
          mgr.fans = mgrClampStat(mgr.fans + 4);
          mgr.trust = mgrClampStat(mgr.trust - 1);
          return '서포터즈가 "끝까지 응원은 하겠다"고 했어요.';
        },
      },
      {
        id: "quiet",
        label: "무시하고 선수단만 다독인다",
        detail: "팬심은 더 떨어지지만 선수단은 똘똘 뭉쳐요",
        run(mgr, my) {
          mgr.fans = mgrClampStat(mgr.fans - 3);
          mgrTeamMood(my, 3);
          return '선수들에게 "밖의 소리는 내가 막겠다"고 했어요.';
        },
      },
    ],
  },
};

// 매달 결산 뒤. pct: 이번 달 승률. 바뀐 단계를 보고서에 적고, 새로 들어간 단계 이벤트를 하나 띄움
function mgrStageEvents(mgr, pct) {
  const my = mgrMy(mgr);
  if (!my) return;
  if (!mgr.stg) mgr.stg = { trust: mgrStageIdx("trust", mgr.trust), fans: mgrStageIdx("fans", mgr.fans), seen: {} };
  const G = mgr.stg;
  const lines = mgr.report ? mgr.report.lines : [];
  // "성적으로 보여 드리겠다" 결과
  if (G.prove !== undefined && G.prove !== null && mgr.season.mi > G.prove) {
    const ok = pct >= 0.5;
    mgr.trust = mgrClampStat(mgr.trust + (ok ? 8 : -8));
    lines.push(ok ? `💪 약속대로 5할(${fmtRate(pct)})을 넘겼어요. 단장 신뢰 +8` : `😓 약속한 5할을 못 했어요(${fmtRate(pct)}). 단장 신뢰 -8`);
    G.prove = null;
  }
  const evs = [];
  for (const kind of ["trust", "fans"]) {
    const now = mgrStageIdx(kind, kind === "trust" ? mgr.trust : mgr.fans);
    const was = G[kind];
    if (now === was) continue;
    G[kind] = now;
    const s = MGR_STAGES[kind][now];
    const label = kind === "trust" ? "🏢 단장 신뢰" : "📣 팬심";
    lines.push(`${label} 단계: ${MGR_STAGES[kind][was] ? MGR_STAGES[kind][was].name : "-"} → ${s.name}`);
    if (s.ev && G.seen[s.ev] !== mgr.year) evs.push({ ev: s.ev, far: Math.abs(now - 2) });
  }
  // 한 달에 이벤트 하나. 더 극단적인 단계 먼저
  const e = evs.sort((a, b) => b.far - a.far)[0];
  if (!e) return;
  G.seen[e.ev] = mgr.year;
  const ev = MGR_STAGE_EV[e.ev];
  mgrAsk(
    mgr,
    "stage",
    ev.title,
    ev.text,
    ev.opts.map((o) => ({ id: o.id, label: o.label, detail: o.detail })),
    { ev: e.ev },
  );
}

MGR_HANDLERS.stage = (mgr, item, opt) => {
  const ev = MGR_STAGE_EV[item.data.ev];
  const o = ev && ev.opts.find((x) => x.id === opt);
  const my = mgrMy(mgr);
  if (!o || !my) return { title: "지나간 일", text: "", tone: "" };
  return { title: o.label.replace(/["()]/g, ""), text: o.run(mgr, my), tone: "" };
};
