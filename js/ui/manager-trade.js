// =============================================
// manager-trade.js : 트레이드 탭 (상대 구단 고르기 → 받을 선수·줄 선수 담기 → 제안 → 수락·역제안·거절)
// 엔진은 js/manager/trade.js. 담아 둔 카드는 저장 안 함 (새로 켜면 비어 있음)
// =============================================

let mgrDeal = { team: "", get: [], give: [], counter: null, cash: 0, ret: 0, pg: "", pt: "" }; // counter: { id, text } 상대가 더 달라는 내 선수 / cash +우리가 줌 -상대가 줌 / ret 연봉 보조 %
let mgrDealSide = "them"; // 아래 표: them 상대 선수단 / me 우리 선수단

function mgrDealReset(team) {
  mgrDeal = { team: team || mgrDeal.team, get: [], give: [], counter: null, cash: 0, ret: 0, pg: "", pt: "" }; // pg·pt: 주는·받는 지명권 (draft-room.js)
}

// 담은 선수 칩 하나
function mgrDealChip(mgr, p, side) {
  const own = side === "give";
  return `<span class="mgr-chip">${p.name} <small>${mgrPos(p)} · ${p.age}세 · ${mgrSeen(mgr, p, own)} · ${fmtMoney(p.sal)}</small><button class="mini secondary" data-act="dealPick" data-side="${side}" data-id="${p.id}">✕</button></span>`;
}

// 표 오른쪽 담기 버튼
function mgrDealButton(p, side) {
  if (!mgrTradable(p)) return `<small>${p.frn ? "외국인" : p.il ? "부상" : "FA"}</small>`;
  const list = mgrDeal[side];
  const on = list.includes(p.id);
  const full = !on && list.length >= MGR_TRADE.max;
  return `<button class="mini${on ? " secondary" : ""}" data-act="dealPick" data-side="${side}" data-id="${p.id}"${full ? " disabled" : ""}>${on ? "빼기" : side === "get" ? "받기" : "주기"}</button>`;
}

MGR_TABS.trade = (mgr) => {
  const my = mgrMy(mgr);
  if (!my) return mgrNoTeam();
  const st = mgrTradeOpen(mgr);
  const others = MGR_KBO.filter((n) => n !== my.name);
  if (!others.includes(mgrDeal.team)) mgrDealReset(others[0]);
  const team = mgrTeamOf(mgr, mgrDeal.team);
  // 그사이 팀을 떠났거나 다친 선수는 빼 둠
  mgrDeal.get = mgrDeal.get.filter((id) => mgrFind(team, id) && mgrTradable(mgrFind(team, id)));
  mgrDeal.give = mgrDeal.give.filter((id) => mgrFind(my, id) && mgrTradable(mgrFind(my, id)));
  if (mgrDeal.counter && !mgrFind(my, mgrDeal.counter.id)) mgrDeal.counter = null;
  const gets = mgrDeal.get.map((id) => mgrFind(team, id));
  const gives = mgrDeal.give.map((id) => mgrFind(my, id));
  const asked = mgrTradeAsked(mgr, team.name);

  let html = mgrNoteHtml();
  html += st.open
    ? `<p class="small">상대 단장에게 카드를 직접 제안해요. 우리 단장이 먼저 예산과 구단 방향을 보고, 상대 단장은 받아 주거나, 한 명을 더 달라고 하거나, 거절해요. 한 구단에 한 달(비시즌은 한 번에)에 ${MGR_TRADE.tries}번까지 제안할 수 있고, 거절당할수록 상대가 깐깐해져요. 트레이드 마감은 7월 31일이에요.</p>`
    : `<div class="mgr-note bad"><b>🔒 지금은 트레이드를 할 수 없어요</b><p>${st.text}</p></div>`;
  html += `<label class="mgr-pickteam">상대 구단 <select data-chg="dealTeam">${others
    .map(
      (n) =>
        `<option value="${n}"${n === team.name ? " selected" : ""}>${n}${mgrTradeAsked(mgr, n) ? " (이번엔 끝)" : mgrTradeTries(mgr, n) ? ` (거절 ${mgrTradeTries(mgr, n)}번)` : ""}</option>`,
    )
    .join("")}</select></label>`;
  html += `<p class="small">${mgrShort(team.name)} 단장 성향: <b>${MGR_GM_TYPES[team.gm].name}</b> · 감독 ${team.mgrName} · 선수단 ${team.players.length}명</p>`;

  // 카드 상자
  const money = mgrDealMoney(gets, gives, mgrDeal);
  const add = money.myAdd;
  const pay = mgrPayroll(my) + add + Math.max(0, money.cash);
  html += `<div class="mgr-deal">
    <div><h4>받을 선수 <small>${gets.length}/${MGR_TRADE.max}</small></h4>${gets.map((p) => mgrDealChip(mgr, p, "get")).join("") || `<p class="small">아래 상대 선수단에서 '받기'를 눌러요.</p>`}</div>
    <div><h4>줄 선수 <small>${gives.length}/${MGR_TRADE.max}</small></h4>${gives.map((p) => mgrDealChip(mgr, p, "give")).join("") || `<p class="small">우리 선수단에서 '주기'를 눌러요.</p>`}</div>
  </div>`;
  // 현금·연봉 보조
  const cashOpts = [
    ...MGR_TRADE.cash
      .slice(1)
      .reverse()
      .map((v) => -v),
    ...MGR_TRADE.cash,
  ];
  html += `<div class="mgr-money"><label>💵 현금 <select data-chg="dealCash">${cashOpts
    .map(
      (v) =>
        `<option value="${v}"${mgrDeal.cash === v ? " selected" : ""}>${v === 0 ? "없음" : v > 0 ? `우리가 ${fmtMoney(v)} 줌` : `상대가 ${fmtMoney(-v)} 줌`}</option>`,
    )
    .join("")}</select></label><label>🤝 연봉 보조 <select data-chg="dealRet">${MGR_TRADE.ret
    .map((v) => `<option value="${v}"${mgrDeal.ret === v ? " selected" : ""}>${v ? `보내는 선수 연봉 ${v}% 우리가 냄` : "없음"}</option>`)
    .join("")}</select></label></div>`;
  // 지명권 (draft-room.js). 가진 픽만 고를 수 있음
  const myPk = mgrPicksOf(mgr, my);
  const thPk = mgrPicksOf(mgr, team);
  if (!myPk.some((k) => mgrPickCode(k) === mgrDeal.pg)) mgrDeal.pg = "";
  if (!thPk.some((k) => mgrPickCode(k) === mgrDeal.pt)) mgrDeal.pt = "";
  const pkSel = (list, cur, chg, none) =>
    `<select data-chg="${chg}"><option value="">${none}</option>${list.map((k) => `<option value="${mgrPickCode(k)}"${cur === mgrPickCode(k) ? " selected" : ""}>${mgrPickName(mgr, k)}</option>`).join("")}</select>`;
  html += `<div class="mgr-money"><label>📋 줄 지명권 ${pkSel(myPk, mgrDeal.pg, "dealPg", "없음")}</label><label>📋 받을 지명권 ${pkSel(thPk, mgrDeal.pt, "dealPt", "없음")}</label></div>`;
  if (gets.length || gives.length)
    html += `<p class="small">💰 연봉 ${add >= 0 ? "+" : "-"}${fmtMoney(Math.abs(add))}${money.cash > 0 ? ` · 현금 ${fmtMoney(money.cash)}` : money.cash < 0 ? ` · 현금 ${fmtMoney(-money.cash)} 받음` : ""} → 올해 쓰는 돈 ${fmtMoney(pay)} / 예산 ${fmtMoney(my.budget)}${pay > my.budget ? ` <b class="bad">예산 초과</b>` : ""}</p>`;
  html += `<p class="small">현금을 얹거나 보내는 선수 연봉을 보태 주면 상대 단장이 카드를 더 좋게 봐요 (1억이면 백업 선수 하나쯤). 지명권도 주고받을 수 있어요 (올겨울 드래프트 1~4라운드, 리빌딩 구단이 특히 좋아함). 돈 많은 구단에 현금을 달라고 할 수도 있어요. 보조한 연봉과 현금은 다음 비시즌 전까지 우리 예산에서 빠져요.</p>`;
  const hint = mgrTradeHint(mgr, gets, gives);
  if (hint) html += `<p class="small">🔎 스카우트 메모: ${hint}</p>`;
  if (mgrDeal.counter) {
    const c = mgrFind(my, mgrDeal.counter.id);
    html += `<div class="mgr-ask k-trade"><h3>역제안</h3><p>${mgrDeal.counter.text}</p><p class="small">${mgrCard(mgr, c, true)}</p>
      <button class="choice" data-act="dealAccept">받아들인다<small>${c.name}까지 얹어서 바로 성사돼요</small></button>
      <button class="choice" data-act="dealDecline">거절한다<small>${mgrShort(team.name)}와는 다음 기간에 다시 이야기해요</small></button></div>`;
  } else {
    const can = st.open && !asked && (gets.length || mgrDeal.pt) && (gives.length || mgrDeal.pg);
    html += `<div class="mgr-two-btn"><button data-act="dealSend"${can ? "" : " disabled"}>트레이드 제안하기</button><button class="secondary" data-act="dealClear">비우기</button></div>`;
    if (asked && st.open) html += `<p class="small">${mgrShort(team.name)} 단장은 이번에는 더 이야기를 안 하겠대요.</p>`;
  }

  // 선수 표
  const tabs = { them: `${mgrShort(team.name)} 선수단`, me: "우리 선수단", wire: `웨이버 ${(mgr.waiver || []).length}명` };
  html += `<div class="mgr-sub">${Object.keys(tabs)
    .map((k) => `<button class="mini${mgrDealSide === k ? "" : " secondary"}" data-act="dealSide" data-v="${k}">${tabs[k]}</button>`)
    .join("")}</div>`;
  if (mgrDealSide === "wire") return html + mgrWaiverHtml(mgr, my); // manager-waiver.js
  const own = mgrDealSide === "me";
  const t = own ? my : team;
  const side = own ? "give" : "get";
  const ord = (p) => (p.lv === 1 ? 0 : 100) - mgrOvr(p) / 100;
  const cols = [
    { th: "군", td: (p) => (p.lv === 1 ? "1군" : "2군") },
    { th: "잠재력", td: (p) => (p.age <= 27 ? mgrPotText(mgr, p, own) : "-") },
    { th: "연봉", td: (p) => fmtMoney(p.sal) },
    { th: "", td: (p) => mgrDealButton(p, side), lead: true },
  ];
  const list = [...t.players].sort((a, b) => ord(a) - ord(b));
  html += `<h3>타자</h3>${mgrPlayerTable(
    mgr,
    t,
    list.filter((p) => p.bat),
    own,
    cols,
  )}`;
  html += `<h3>투수</h3>${mgrPlayerTable(
    mgr,
    t,
    list.filter((p) => !p.bat),
    own,
    cols,
  )}`;
  if (!own)
    html += `<p class="small">다른 구단 선수의 능력은 우리 스카우트가 본 범위고, 잠재력도 우리 스카우트 의견이에요. 상대 단장은 자기 선수를 더 잘 알아요.</p>`;

  // 최근 트레이드 (리그 전체)
  const log = (mgr.trades || []).slice(0, 12);
  html += `<h3>최근 트레이드 <small>리그 전체</small></h3>`;
  html += log.length
    ? `<ul class="mgr-list">${log
        .map((x) => `<li class="${x.mine ? "mine" : ""}"><small>${x.w}</small> ${mgrShort(x.a)} ${x.ga.join(", ")} ↔ ${mgrShort(x.b)} ${x.gb.join(", ")}</li>`)
        .join("")}</ul>`
    : `<p class="small">아직 트레이드가 없어요.</p>`;
  return html;
};

MGR_CHANGES.dealTeam = (mgr, d, v) => {
  mgrDealReset(v);
  mgrDeal.team = v;
  mgrDealSide = "them";
  mgrPick = 0;
  return "view";
};

MGR_CHANGES.dealCash = (mgr, d, v) => {
  mgrDeal.cash = Number(v) || 0;
  mgrDeal.counter = null;
  return "view";
};
MGR_CHANGES.dealPg = (mgr, d, v) => {
  mgrDeal.pg = v || "";
  mgrDeal.counter = null;
  return "view";
};
MGR_CHANGES.dealPt = (mgr, d, v) => {
  mgrDeal.pt = v || "";
  mgrDeal.counter = null;
  return "view";
};
MGR_CHANGES.dealRet = (mgr, d, v) => {
  mgrDeal.ret = Number(v) || 0;
  mgrDeal.counter = null;
  return "view";
};

MGR_ACTS.dealSide = (mgr, d) => {
  mgrDealSide = d.v;
  mgrPick = 0;
  return "view";
};

MGR_ACTS.dealPick = (mgr, d) => {
  const list = mgrDeal[d.side];
  const id = Number(d.id);
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  else if (list.length < MGR_TRADE.max) list.push(id);
  mgrDeal.counter = null;
  return "view";
};

MGR_ACTS.dealClear = () => {
  mgrDealReset();
  return "view";
};

// 결과 처리 (제안, 역제안 수락 공통)
function mgrDealResult(r, title) {
  if (r.counter) {
    mgrDeal.counter = { id: r.counter, text: r.text };
    return;
  }
  mgrNote = { title: r.ok ? "트레이드 성사" : title, text: r.text, tone: r.ok ? "good" : "bad" };
  if (r.ok) mgrDealReset();
  else mgrDeal.counter = null;
}

MGR_ACTS.dealSend = (mgr) => {
  mgrDealResult(mgrProposeTrade(mgr, mgrDeal.team, mgrDeal.get, mgrDeal.give, mgrDeal), "제안 거절");
};

MGR_ACTS.dealAccept = (mgr) => {
  if (!mgrDeal.counter) return "view";
  mgrDealResult(mgrAcceptCounter(mgr, mgrDeal.team, mgrDeal.get, mgrDeal.give, mgrDeal.counter.id, mgrDeal), "무산");
};

MGR_ACTS.dealDecline = (mgr) => {
  mgrDeclineCounter(mgr, mgrDeal.team);
  mgrDeal.counter = null;
  mgrNote = { title: "역제안 거절", text: `${mgrShort(mgrDeal.team)}와는 다음에 다시 이야기하기로 했어요.`, tone: "" };
};
