// =============================================
// manager-alerts.js : 알림 탭 (지금 챙길 일 모음 + 보호선수 명단 직접 짜기)
// 보호 명단 엔진은 js/manager/offseason.js (mgrProtSet, mgrProtToggle)
// =============================================

let mgrProtKind = "p20"; // 보고 있는 명단: p20 FA 보상선수 / p35 2차 드래프트

// 지금 챙길 일 목록 [{ tone, text, tab }]. tone: bad 급함, gold 할 일, "" 참고
function mgrAlerts(mgr) {
  const my = mgrMy(mgr);
  const S = mgr.season;
  const out = [];
  if (!my || !S) return out;
  const live = ["camp", "season", "break"].includes(mgr.phase);
  if (mgr.queue.length) out.push({ tone: "gold", text: `결정할 일 ${mgr.queue.length}건이 기다려요.`, tab: "go" });
  if (live) {
    const probs = mgrLineupProblems(mgr, my);
    if (probs.length) out.push({ tone: "bad", text: `라인업: ${probs[0]}`, tab: "lineup" });
  }
  if (S.warn >= 2) out.push({ tone: "bad", text: "🚨 단장 최후통첩 중이에요. 이번 달 5할을 못 하면 경질돼요.", tab: "go" });
  else if (S.warn) out.push({ tone: "bad", text: "⚠️ 단장이 경고했어요. 성적을 끌어올리지 못하면 최후통첩이 와요.", tab: "go" });
  else if (mgr.phase === "season" && mgr.trust <= 40) out.push({ tone: "", text: `🏢 단장 신뢰도 ${mgr.trust}. 더 떨어지면 경고가 와요.` });
  if (mgrExpanded(mgr)) {
    const n = mgrActiveLimit(mgr) - mgrActive(my).length;
    if (n > 0) out.push({ tone: "", text: `📋 확대 엔트리: 1군 자리가 ${n}개 비어 있어요. 2군에서 올려 쓸 수 있어요.`, tab: "squad" });
  }
  const hurt = my.players.filter((p) => p.lv === 1 && p.inj >= 1 && !p.il).length;
  if (live && hurt) out.push({ tone: "", text: `🩹 1군에 다친 선수가 ${hurt}명 있어요.`, tab: "squad" });
  if (mgr.phase === "season" && S.mi === MGR_TRADE.deadline && !S.played)
    out.push({ tone: "gold", text: "🔁 이번 달(7월)이 트레이드 마감이에요.", tab: "trade" });
  if (live && !mgrForeignWindow(mgr) && S.mi >= MGR_FRN_SWAP.lastMi - 1)
    out.push({ tone: "gold", text: `🌏 외국인 교체 마감(8월 15일)이 다가와요. 남은 교체 ${mgrFrnMax(S) - (S.fswap || 0)}번.`, tab: "front" });
  if (mgr.phase === "offseason" && S.off) {
    const O = S.off;
    if (O.req) out.push({ tone: "gold", text: `🤝 단장 요청이 ${O.req}번 남았어요 (FA 영입·잔류·사인앤트레이드·자금 지원).`, tab: "front" });
    const due = my.players.filter((p) => p.faDue);
    if (due.length) out.push({ tone: "gold", text: `📝 우리 팀 FA 자격 선수: ${due.map((p) => p.name).join(", ")}`, tab: "front" });
    out.push({
      tone: "",
      text: `🛡️ FA 보상선수 보호 명단 ${(mgr.prot.p20 || []).length}/${MGR_PROT.p20}명 직접 지정 (빈 자리는 코치가 채워요). 아래에서 짜요.`,
    });
    if (mgrDraft2Year(mgr))
      out.push({ tone: "gold", text: `🎯 올겨울 2차 드래프트! 보호 명단 ${(mgr.prot.p35 || []).length}/${MGR_PROT.p35}명 직접 지정. 아래에서 짜요.` });
    const last = my.players.filter((p) => !p.frn && !p.mil && p.age === MGR_DEV.milAge[1]).map((p) => p.name);
    if (last.length) out.push({ tone: "gold", text: `🎖️ 상무 지원 마지막 기회: ${last.join(", ")}`, tab: "dev" });
    const go = my.players.filter((p) => !p.frn && !p.mil && p.age >= MGR_DEV.enlistAge).map((p) => p.name);
    if (go.length) out.push({ tone: "", text: `🪖 겨울이 끝나면 현역 입대: ${go.join(", ")}`, tab: "dev" });
  }
  return out;
}

// 탭 이름 옆 숫자 (급하거나 할 일인 것만)
const mgrAlertCount = (mgr) => mgrAlerts(mgr).filter((a) => a.tone).length;

MGR_TABS.alert = (mgr) => {
  const my = mgrMy(mgr);
  if (!my) return mgrNoTeam();
  let html = mgrNoteHtml();
  const list = mgrAlerts(mgr);
  html += `<h3>지금 챙길 일</h3>`;
  html += list.length
    ? `<ul class="mgr-alerts">${list
        .map((a) => `<li class="${a.tone}">${a.text}${a.tab ? ` <button class="mini secondary" data-act="goTab" data-v="${a.tab}">가기</button>` : ""}</li>`)
        .join("")}</ul>`
    : `<p class="small">지금은 급한 일이 없어요.</p>`;

  // 보호선수 명단
  const kinds = { p20: `FA 보상선수 (${MGR_PROT.p20}명)`, p35: `2차 드래프트 (${MGR_PROT.p35}명)` };
  const kind = mgrProtKind;
  const max = MGR_PROT[kind];
  const mine = (mgr.prot[kind] || []).filter((id) => mgrFind(my, id));
  mgr.prot[kind] = mine;
  const coach = mgrProtSet(mgr, my, kind, "", false);
  const used = mgrProtSet(mgr, my, kind);
  html += `<h3>🛡️ 보호선수 명단 <small>직접 ${mine.length}/${max}명</small></h3>`;
  html += `<div class="mgr-sub two">${Object.keys(kinds)
    .map((k) => `<button class="mini${kind === k ? "" : " secondary"}" data-act="protKind" data-v="${k}">${kinds[k]}</button>`)
    .join("")}</div>`;
  html +=
    kind === "p20"
      ? `<p class="small">다른 구단 FA를 데려오면 원소속 구단이 이 명단 밖에서 보상선수 한 명을 데려가요 (외국인은 빼고). 직접 고른 선수가 먼저 묶이고, 빈 자리는 코치가 가치 순으로 채워요.</p>`
      : `<p class="small">홀수 해 겨울 2차 드래프트 때 이 명단 밖 선수는 다른 구단이 데려갈 수 있어요. 입단 3년 차까지와 외국인은 자동 보호라 명단에 안 들어가요.${mgrDraft2Year(mgr) ? " <b>올겨울에 열려요.</b>" : " 올해는 안 열려요. 미리 짜 둘 수 있어요."}</p>`;
  html += `<div class="mgr-two-btn"><button class="secondary" data-act="protFill">코치 추천대로 채우기</button><button class="secondary" data-act="protClear">비우기</button></div>`;
  const pool = mgrProtEligible(mgr, my, kind).sort((a, b) => mgrOvr(b) - mgrOvr(a));
  html += mgrPlayerTable(mgr, my, pool, true, [
    {
      th: "보호",
      td: (p) =>
        `<button class="mini${mine.includes(p.id) ? "" : " secondary"}" data-act="prot" data-id="${p.id}">${mine.includes(p.id) ? "🛡️ 지정" : used.has(p.id) ? "코치 보호" : "보호"}</button>`,
      lead: true,
    },
    { th: "코치 의견", td: (p) => (coach.has(p.id) ? "보호" : `<span class="bad">풀어도 됨</span>`) },
    { th: "잠재력 평가", td: (p) => mgrPotText(mgr, p, true) },
  ]);
  const open = pool.filter((p) => !used.has(p.id)).slice(0, 5);
  if (open.length) html += `<p class="small">지금 명단 밖에서 능력이 제일 좋은 선수: ${open.map((p) => `${p.name}(${mgrOvr(p)})`).join(", ")}</p>`;
  return html;
};

MGR_ACTS.goTab = (mgr, d) => {
  mgrTab = d.v;
  mgrPick = 0;
  return "view";
};
MGR_ACTS.protKind = (mgr, d) => {
  mgrProtKind = d.v;
  mgrPick = 0;
  return "view";
};
MGR_ACTS.prot = (mgr, d) => {
  const err = mgrProtToggle(mgr, mgrProtKind, Number(d.id));
  if (err) mgrNote = { title: "명단이 꽉 찼어요", text: err, tone: "bad" };
};
MGR_ACTS.protFill = (mgr) => {
  const my = mgrMy(mgr);
  if (my) mgr.prot[mgrProtKind] = [...mgrProtSet(mgr, my, mgrProtKind, "", false)];
};
MGR_ACTS.protClear = (mgr) => {
  mgr.prot[mgrProtKind] = [];
};
