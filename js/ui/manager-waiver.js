// =============================================
// manager-waiver.js : 웨이버 공시 화면 (트레이드 탭 아래 명단·클레임, 선수 상세 방출 버튼)
// 엔진은 js/manager/waiver.js
// =============================================

// 선수 상세에 붙는 방출 버튼 (내 선수만)
function mgrWaiveButton(mgr, p) {
  if (!mgrWaiverOpen(mgr) || p.frn || p.faDue) return "";
  return `<button class="mini secondary" data-act="waive" data-id="${p.id}" title="단장에게 웨이버 공시를 요청해요. 다른 구단이 순위 역순으로 데려갈 수 있어요">방출 요청</button>`;
}

// 트레이드 탭 아래 웨이버 명단
function mgrWaiverHtml(mgr, my) {
  const W = mgr.waiver || [];
  const order = mgrWaiverOrder(mgr);
  const live = ["season", "break"].includes(mgr.phase) && mgrTeams(mgr).some((t) => t.w + t.l > 0);
  let html = `<h3>웨이버 공시 <small>지금 ${W.length}명 · 우리 순번 ${order.indexOf(my.name) + 1}번째</small></h3>`;
  html += `<p class="small">방출된 선수는 다음 진행 때 ${live ? "지금 순위" : "작년 순위"}가 낮은 구단부터 데려갈지 정해요. 데려간 구단이 남은 연봉을 이어받고, 아무도 안 데려가면 자유계약선수가 돼요. 외국인 선수는 클레임할 수 없어요.</p>`;
  if (!W.length) return html + `<p class="small">지금 공시된 선수가 없어요.</p>`;
  const list = [...W].sort((a, b) => b.claim - a.claim || mgrValue(b.p) - mgrValue(a.p));
  const shown = list.slice(0, 15);
  const open = mgrWaiverOpen(mgr);
  const btn = (w) => {
    if (w.from === my.name) return "<small>우리가 공시</small>";
    if (w.p.frn) return "<small>외국인</small>";
    if (!open) return "-";
    return `<button class="mini${w.claim ? "" : " secondary"}" data-act="claim" data-id="${w.p.id}">${w.claim ? "✋ 신청함" : "클레임"}</button>`;
  };
  html += `<div class="mgr-scroll"><table class="mgr-table"><tr><th>이름</th><th></th><th>자리</th><th>나이</th><th>능력</th><th>연봉</th><th>원소속</th></tr>${shown
    .map(
      (w) =>
        `<tr class="${w.claim ? "mine" : ""}"><td class="name">${w.p.name}</td><td>${btn(w)}</td><td>${mgrPos(w.p)}</td><td>${w.p.age}</td><td><b>${mgrSeen(mgr, w.p, w.from === my.name)}</b></td><td>${fmtMoney(w.p.sal)}</td><td>${mgrShort(w.from)}</td></tr>`,
    )
    .join("")}</table></div>`;
  if (list.length > shown.length) html += `<p class="small">그 밖에 ${list.length - shown.length}명은 눈여겨볼 만한 선수가 아니라 줄였어요.</p>`;
  if (W.some((w) => w.claim))
    html += `<p class="small">✋ 클레임한 선수는 우리보다 순번이 앞선 구단이 안 데려가면 우리 2군으로 와요. 선수단 ${MGR_RULES.squad}명이 꽉 차 있으면 2군에서 가치가 제일 낮은 선수를 대신 공시해요.</p>`;
  return html;
}

MGR_ACTS.waive = (mgr, d) => {
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, Number(d.id));
  if (!p) return;
  if (!d.sure) {
    const dead = ["season", "break"].includes(mgr.phase) ? Math.round((p.sal * (6 - mgr.season.mi)) / 6) : 0;
    askConfirm({
      title: `${p.name} 방출 요청`,
      text: `단장에게 ${p.name} 웨이버 공시를 요청할까요? 웨이버 신청은 구단이 하는 거라 단장이 연봉·나이·잠재력을 보고 거절할 수도 있어요. 공시되면 다른 구단이 데려갈 수 있고, 그러면 다시 못 데려와요.${dead ? ` 아무도 안 데려가면 남은 연봉 ${fmtMoney(dead)}은 우리가 내요.` : ""}`,
      ok: "요청하기",
      danger: true,
    }).then((ok) => {
      if (ok && mgrCur) mgrAfterAct(MGR_ACTS.waive(mgrCur, { ...d, sure: "1" }));
    });
    return "stop";
  }
  const r = mgrWaiveMine(mgr, p.id);
  if (r.ok) mgrPick = 0;
  mgrNote = { title: r.ok ? "웨이버 공시" : r.no ? "방출 요청 거절" : "방출할 수 없어요", text: r.text, tone: r.ok ? "" : "bad" };
};

MGR_ACTS.claim = (mgr, d) => {
  const err = mgrWaiverClaim(mgr, Number(d.id));
  if (err) mgrNote = { title: "클레임할 수 없어요", text: err, tone: "bad" };
};
