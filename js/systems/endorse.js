// =============================================
// endorse.js : 광고(CF) 계약 + 에이전트 사고
// - 프로에서 팬 여론(fame)이 오르면 시즌 끝에 CF 제의 메일 (브랜드 급마다 필요한 인기가 다름)
// - 계약하면 해마다 광고료 (addMoney, 65%만 저축). 품위 조항: 팬 여론이 바닥이면 광고주가 계약 해지
// - 위험한 업종(대부업·코인 거래소)은 돈을 많이 주지만 나중에 논란이 터지기 쉬움
// - 첫 CF 제의 때 에이전트가 없으면 에이전시들이 먼저 찾아옴 (cfAgent). 개인 에이전트는 싸지만 사고가 잘 남
// - 에이전트 사고 (시즌 끝, AGENCIES[].risk): 이중 계약 위약금 / 협상 내용 유출 / 돈 빼돌림 / 설화 → agentTrouble 메일
// - 광고 목록은 player.cfs = [{ b: 브랜드 id, pay: 연 광고료, until: 마지막 해 }]
// =============================================

// tier: 급 (1 동네·2 전국·3 대기업) / fame: 필요한 팬 여론 / pay: 연 광고료 범위 (만원, 2026 물가) / risk: 해마다 논란 터질 확률
const CF_BRANDS = [
  { id: "drink", name: "번개 이온음료", cat: "스포츠음료", tier: 1, fame: 20, pay: [4000, 8000], risk: 0 },
  { id: "chicken", name: "바삭왕 치킨", cat: "치킨", tier: 1, fame: 20, pay: [5000, 9000], risk: 0 },
  { id: "gear", name: "아이언기어", cat: "스포츠용품", tier: 2, fame: 35, pay: [12000, 22000], risk: 0 },
  { id: "game", name: "드래곤 리그 모바일", cat: "모바일 게임", tier: 2, fame: 35, pay: [15000, 25000], risk: 0.02 },
  { id: "telecom", name: "한결통신", cat: "이동통신", tier: 3, fame: 55, pay: [35000, 60000], risk: 0 },
  { id: "watch", name: "로열크라운 시계", cat: "명품 시계", tier: 3, fame: 60, pay: [40000, 70000], risk: 0 },
  { id: "loan", name: "스타캐피탈", cat: "대부업", tier: 2, fame: 25, pay: [25000, 40000], risk: 0.3, shady: true },
  { id: "coin", name: "코인나우 거래소", cat: "가상자산 거래소", tier: 2, fame: 30, pay: [30000, 50000], risk: 0.35, shady: true },
];
const CF = { max: 3, offer: 0.35, low: -10 }; // 동시에 3개까지 / 제의 확률 / 이 밑으로 여론 떨어지면 해지

const cfBrand = (id) => CF_BRANDS.find((b) => b.id === id);
const cfActive = (player) => (player.cfs || []).filter((c) => c.until >= gameYear(player));

// ---------------------------------------------
// 1. 시즌 끝 (flow.js afterSeason)
// ---------------------------------------------
function endorseSeason(player, report) {
  if (isAmateur(report.league) || player.retired) return;
  if (!player.cfs) player.cfs = [];
  const year = report.year;
  report.bigMoments = report.bigMoments || [];
  // 광고료 받기 + 품위 조항 + 위험 업종 논란
  for (const c of cfActive(player)) {
    const b = cfBrand(c.b);
    if (!b) continue;
    if ((player.fame || 0) < CF.low) {
      c.until = year - 1;
      c.cut = true;
      report.news.push(`${b.name}, 품위 조항 들어 ${player.name}와 광고 계약 해지`);
      changeFame(player, -2);
      continue;
    }
    addMoney(player, c.pay);
    report.events.push(`광고 수입 ${fmtMoney(c.pay)} (${b.name})`);
    if (b.risk && Math.random() < b.risk) {
      c.until = year - 1;
      changeFame(player, -7);
      report.news.push(`'${b.cat} 광고' ${player.name} 뭇매… ${b.name} 피해자 모임 "모델도 책임 있다"`);
      report.bigMoments.push({
        tone: "bad",
        kicker: "광고 논란",
        title: `📺 ${b.name}`,
        lines: [`${b.cat} 광고 모델이라는 이유로 여론이 싸늘해요`, "광고는 내렸지만 꼬리표가 남았어요"],
      });
      player.cfShame = (player.cfShame || 0) + 1;
    }
  }
  agentSeason(player, report);
  // 새 제의
  if (cfActive(player).length >= CF.max || Math.random() >= CF.offer + (player.agent ? 0.15 : 0)) return;
  const fame = player.fame || 0;
  const have = new Set(cfActive(player).map((c) => c.b));
  const a = player.agent ? player.agent.id : "";
  let pool = CF_BRANDS.filter((b) => fame >= b.fame - (a === "big" ? 10 : 0) && !have.has(b.id));
  if (a === "solo")
    pool = pool.concat(pool.filter((b) => b.shady)); // 개인 에이전트는 수상한 광고를 잘 물어옴
  else if (a) pool = pool.filter((b) => !b.shady || Math.random() < 0.3); // 큰 에이전시는 거름
  if (!pool.length) return;
  const b = pick(pool);
  const pay = Math.round((b.pay[0] + Math.random() * (b.pay[1] - b.pay[0])) * priceIndex(player) * (1 + clamp(fame - b.fame, 0, 40) / 100));
  const years = b.tier === 3 ? 2 : randomInt(1, 2);
  const offer = { b: b.id, pay: Math.round(pay / 100) * 100, years };
  if (!player.agent && !player.cfAgentAsked) {
    player.cfAgentAsked = true;
    pushChoice(player, cfAgentChoice(player, offer));
    return;
  }
  pushChoice(player, cfChoice(player, offer));
}

function cfChoice(player, offer) {
  const b = cfBrand(offer.b);
  const opts = [
    {
      id: "sign",
      label: `계약한다 (${offer.years}년, 해마다 ${fmtMoney(offer.pay)})`,
      detail: b.shady ? `⚠️ ${b.cat} 광고예요. 돈은 많지만 팬들 눈이 곱지 않을 수 있어요` : `품위 조항: 팬 여론이 바닥이면 광고주가 계약을 끊어요`,
    },
  ];
  if (player.agent) opts.push({ id: "push", label: `🕴️ ${player.agent.name}에게 몸값 올려 오라고 한다`, detail: "더 받을 수도, 광고주가 돌아설 수도 있어요" });
  opts.push({ id: "no", label: "정중히 거절", detail: b.shady ? "팬들은 '돈보다 이미지'라며 좋아해요" : "야구에 집중해요" });
  return {
    key: "cf",
    offer,
    text: `📺 광고 제의! ${b.name}(${b.cat})에서 ${player.name} 선수를 모델로 쓰고 싶대요. ${offer.years}년, 해마다 ${fmtMoney(offer.pay)}.`,
    options: opts,
  };
}

// 첫 CF 제의 때 에이전트가 없으면 에이전시들이 먼저 연락 (고른 뒤 바로 그 CF 메일)
function cfAgentChoice(player, offer) {
  const b = cfBrand(offer.b);
  const list = [AGENCIES.local, AGENCIES.data, AGENCIES.solo];
  if (overseasTalent(player)) list.unshift(AGENCIES.big);
  return {
    key: "cfAgent",
    offer,
    text: `📺 ${b.name}에서 광고 제의가 왔다는 소문이 돌자 에이전시들이 연락해 왔어요. 광고·계약을 맡길 에이전트를 고를까요? (나중 FA 협상도 맡아요)`,
    options: [
      ...list.map((a) => ({ id: a.id, label: `🕴️ ${a.name}`, detail: a.desc })),
      { id: "self", label: "혼자 한다", detail: "수수료 없음 · 광고 제의는 지금처럼 직접 받아요" },
    ],
  };
}

function resolveCf(player, choice, option) {
  const news = [];
  const offer = choice.offer;
  const b = cfBrand(offer.b);
  if (choice.key === "cfAgent") {
    if (option.id !== "self" && AGENCIES[option.id]) {
      const a = AGENCIES[option.id];
      player.agent = { id: a.id, name: a.name, boss: a.boss, rate: a.rate, since: gameYear(player) };
      news.push(`${player.name}, ${a.name}와 에이전트 계약`);
      if (a.id !== "solo") offer.pay = Math.round((offer.pay * (1.1 + Math.random() * 0.15)) / 100) * 100; // 에이전시가 광고료를 다시 맞춤
    } else news.push(`${player.name}, 에이전트 없이 "광고도 직접 보겠다"`);
    player.lastCf = "agent";
    pushChoiceFirst(player, cfChoice(player, offer));
    return news;
  }
  if (option.id === "no") {
    if (b.shady) changeFame(player, 3);
    player.lastCf = b.shady ? "refuseShady" : "refuse";
    return [b.shady ? `${player.name}, ${b.cat} 광고 거절 "팬들 볼 낯이 없다"` : `${player.name}, ${b.name} 광고 고사 "야구에 집중"`];
  }
  let pay = offer.pay;
  const a = agentOf(player);
  if (option.id === "push" && a) {
    const nice = a.id !== "solo" ? 0.7 : 0.45;
    if (Math.random() < nice) {
      pay = Math.round((pay * (1.15 + Math.random() * 0.2)) / 100) * 100;
      news.push(`${a.name}, ${b.name} 광고료 끌어올려`);
    } else {
      player.lastCf = "lost";
      return [`${b.name}, ${player.name} 측 요구에 광고 모델 교체… "조건이 안 맞았다"`];
    }
  }
  const fee = Math.round(pay * agentRate(player));
  if (fee) player.agentFees = (player.agentFees || 0) + fee;
  player.cfs.push({ b: b.id, pay: pay - fee, until: gameYear(player) + offer.years - 1, y: gameYear(player) });
  changeFame(player, b.shady ? -3 : 2);
  player.lastCf = b.shady ? "shady" : "sign";
  news.push(b.shady ? `${player.name}, ${b.cat} 광고 모델로… 팬들 "굳이?"` : `${player.name}, ${b.name} 광고 모델 발탁… 몸값 고공행진`);
  return news;
}

// ---------------------------------------------
// 2. 에이전트 사고 (endorseSeason 안에서)
// ---------------------------------------------
const AGENT_TROUBLES = {
  double: {
    w: 1,
    text: (p, a) => `🕴️ 사고! ${a.name}가 경쟁 브랜드 광고를 겹치게 잡아서 먼저 계약한 광고주가 위약금을 청구했어요.`,
    need: (p) => cfActive(p).length > 0,
  },
  leak: {
    w: 1,
    text: (p, a) => `🕴️ 사고! ${a.name}가 기자에게 "우리 선수는 더 큰 무대로 간다"며 협상 얘기를 흘렸어요. 구단과 팬들이 불편해해요.`,
    need: () => true,
  },
  skim: {
    w: 1,
    text: (p, a) => `🕴️ 사고! 정산서를 보니 ${a.name}가 광고료 일부를 따로 빼돌린 흔적이 있어요.`,
    need: (p) => cfActive(p).length > 0 || (p.agentFees || 0) > 0,
    solo: true,
  },
  sns: {
    w: 1,
    text: (p, a) => `🕴️ 사고! ${a.boss}가 SNS에 다른 구단 팬을 비꼬는 글을 올려서 선수 이름까지 같이 오르내려요.`,
    need: () => true,
  },
};

function agentSeason(player, report) {
  const a = agentOf(player);
  if (!a || Math.random() >= (a.risk || 0.05)) return;
  const keys = Object.keys(AGENT_TROUBLES).filter((k) => AGENT_TROUBLES[k].need(player) && (!AGENT_TROUBLES[k].solo || a.id === "solo" || Math.random() < 0.2));
  if (!keys.length) return;
  const k = pick(keys);
  const T = AGENT_TROUBLES[k];
  const loss = Math.round(
    (k === "double" ? 0.6 : k === "skim" ? 0.35 : 0) * cfActive(player).reduce((s, c) => s + c.pay, 0) + (k === "skim" ? (player.agentFees || 0) * 0.5 : 0),
  );
  if (loss) player.money = Math.max(0, (player.money || 0) - Math.round(loss * 0.65));
  if (k === "leak" || k === "sns") changeFame(player, -3);
  report.news.push(
    k === "leak" ? `${player.name} 에이전트 '해외행' 발언 파문` : k === "sns" ? `${player.name} 에이전트 SNS 설화` : `${player.name} 에이전트 금전 사고`,
  );
  const opts = [
    { id: "fire", label: "계약 해지", detail: "에이전트와 끝내요. FA·광고는 다시 혼자 하거나 나중에 새로 구해요" },
    { id: "keep", label: "한 번은 감싼다", detail: "관계는 지키지만 또 사고가 날 수 있어요" },
  ];
  if (k === "skim") opts.unshift({ id: "sue", label: "소송한다", detail: "돈 일부는 돌려받지만 시끄러워져요" });
  pushChoice(player, {
    key: "agentTrouble",
    kind: k,
    loss,
    text: `${T.text(player, a)}${loss ? ` 손해 ${fmtMoney(loss)}.` : ""} 어떻게 할까요?`,
    options: opts,
  });
}

function resolveAgentTrouble(player, choice, option) {
  const a = player.agent;
  if (!a) return [];
  player.lastAgent = option.id;
  if (option.id === "sue") {
    const back = Math.round(choice.loss * 0.5);
    player.money = (player.money || 0) + Math.round(back * 0.65);
    player.agent = null;
    changeFame(player, 1);
    return [`${player.name}, 전 에이전트 상대 소송… ${fmtMoney(back)} 돌려받아`];
  }
  if (option.id === "fire") {
    player.agent = null;
    changeFame(player, 2);
    return [`${player.name}, 사고 친 ${a.name}와 결별`];
  }
  changeFame(player, -1);
  return [`${player.name} "${a.boss}와는 계속 간다"… 감싸기 논란`];
}

// 팬 반응 (flow.js sidePool)
function endorsePool(player, key, id) {
  if (key === "agentTrouble") return id === "keep" ? FAN.agentKeep : FAN.agentFire;
  if (key === "cfAgent") return FAN.contract;
  return { sign: FAN.cfSign, shady: FAN.cfShady, refuseShady: FAN.cfRefuse, refuse: FAN.good, lost: FAN.cfLost }[player.lastCf] || FAN.good;
}

// 재산 탭 (money-tab.js)
function endorseHtml(player) {
  const list = cfActive(player);
  const old = (player.cfs || []).filter((c) => c.until < gameYear(player)).length;
  if (!list.length && !old) return "";
  return `<p class="small">📺 광고: ${list.length ? list.map((c) => `${cfBrand(c.b).name} (${fmtMoney(c.pay)}/년, ${c.until}년까지)`).join(", ") : "지금은 없음"}${old ? ` · 지난 광고 ${old}개` : ""}</p>`;
}

Object.assign(FAN, {
  cfSign: ["광고 찍는 거 보니 이제 스타네", "{name} 광고 나오면 그거 산다", "CF 각 나왔다 ㅋㅋ", "광고에서도 야구 잘하는 척 ㅋㅋ"],
  cfShady: ["그 광고는 좀…", "돈이 그렇게 급했냐", "이미지 관리 안 하냐", "에이전트 뭐 하냐 진짜"],
  cfRefuse: ["거절한 거 멋있다", "개념 선수 인정", "이게 맞지", "돈보다 이미지 ㅇㅈ"],
  cfLost: ["욕심부리다 날렸네", "에이전트가 일을 망쳤네", "아깝다 그 광고"],
  agentFire: ["잘 잘랐다", "에이전트 리스크 무섭네", "사람 잘 골라라 진짜"],
  agentKeep: ["그 사람 또 사고 친다", "의리는 좋은데…", "선수 이미지 망치는 중"],
});

ACHIEVEMENTS.push({ id: "cfStar", group: "인생", name: "광고 모델", desc: "광고 계약 3개 동시에", check: (p) => cfActive(p).length >= 3 });
