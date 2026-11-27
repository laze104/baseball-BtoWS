// =============================================
// manager-club.js : 프런트 탭 아래쪽 (홈구장, 샐러리캡·외국인 총액, 코치진, 해외파)
// 규칙은 js/manager/coach.js · abroad.js · salary.js
// =============================================

function mgrClubHtml(mgr, my) {
  const S = mgr.season;
  let html = "";

  // 홈구장
  const pk = mgrPark(my);
  const pct = (v) => (v === 1 ? "보통" : `${v > 1 ? "+" : ""}${Math.round((v - 1) * 100)}%`);
  html += `<h3>🏟️ 홈구장 <small>${pk.name}</small></h3><p class="small">${pk.note}. 홈런 ${pct(pk.hr)} · 득점 ${pct(pk.run)}. 홈경기가 절반이라 기록엔 반쯤 반영되고, WAR는 구장 보정이 된 값이에요.</p>`;

  // 샐러리캡과 외국인 총액
  const pay = mgrPayroll(my);
  const cap = MGR_RULES.cap;
  const frn = mgrFrnTotal(my);
  html += `<h3>💼 KBO 규정</h3><ul class="mgr-list">
    <li>샐러리캡 ${pay > cap ? `<b class="mgr-over">${fmtMoney(pay - cap)} 초과</b>` : `여유 ${fmtMoney(cap - pay)}`}${my.capN ? ` <small>(작년까지 ${my.capN}회 연속 초과)</small>` : ""}<br><small>시즌이 끝날 때 넘어 있으면 초과분의 50% 제재금. 2회 연속이면 100%에 신인 드래프트 1라운드 9단계 하락, 3회부터 150%.</small></li>
    <li>외국인 선수 연봉 합계 ${fmtMoney(frn)} / ${fmtMoney(MGR_FRN_CAP.total)} <small>(400만 달러)</small><br><small>새로 데려오는 외국인은 첫해 100만 달러까지, 시즌 중에 오면 남은 달만큼만. 아시아쿼터는 20만 달러.</small></li>
    <li>육성선수 ${my.players.filter((p) => p.ys).length}명 <small>2군에서만 뛰고, 5월 1일부터 정식 선수로 바꿔야 1군에 올라가요 (선수단 탭 등록 버튼).</small></li>
  </ul>`;

  // 코치진
  const shake = ["season", "break"].includes(mgr.phase) && !S.shake;
  html += `<h3>🧢 코치진${S && S.shake && ["season", "break"].includes(mgr.phase) ? ` <small>올 시즌 ${MGR_COACH_ROLES[S.shake.role === "both" ? "bat" : S.shake.role].name}${S.shake.role === "both" ? "·투수코치" : ""} 개편함</small>` : ""}</h3>`;
  html += `<div class="mgr-scroll"><table class="mgr-table"><tr><th>코치</th><th>나이</th><th>능력</th><th>이력·맡는 일</th>${shake ? "<th></th>" : ""}</tr>`;
  for (const k of MGR_COACH_KEYS) {
    const c = my.coaches[k];
    html += `<tr><td class="name">${c.name}<br><small>${MGR_COACH_ROLES[k].name}</small></td><td>${c.age}</td><td><span class="pot">${mgrCoachStars(c)}</span></td><td class="mgr-coach-bio"><small>${c.bio} · ${mgr.year - c.y + 1}년째<br>${MGR_COACH_ROLES[k].desc}</small></td>${
      shake ? `<td><button class="mini secondary" data-act="coachShake" data-v="${k}">개편</button></td>` : ""
    }</tr>`;
  }
  html += `</table></div>`;
  if (shake)
    html += `<p class="small">시즌 중 한 번 코치를 2군으로 내리고 새 얼굴을 올릴 수 있어요. 지고 있을 땐 단장이 반기고, 다음 한 달은 분위기 전환 효과가 있어요. 대신 새 코치는 대개 원래 코치보다 조금 못해요.</p>`;
  else html += `<p class="small">능력 좋은 코치는 겨울에 다른 구단이 데려가기도 하고, 수석코치는 다른 구단 감독이 되기도 해요.</p>`;

  // 비시즌 코치 시장
  const O = S && S.off;
  if (mgr.phase === "offseason" && O) {
    const pool = mgr.coachPool || [];
    html += `<h4>코치 시장 <small>영입 요청 ${O.coach || 0}번 남음</small></h4>`;
    html += `<div class="mgr-scroll"><table class="mgr-table"><tr><th>코치</th><th>나이</th><th>능력</th><th>이력</th><th></th></tr>${pool
      .map(
        (c, i) =>
          `<tr><td class="name">${c.name}<br><small>${MGR_COACH_ROLES[c.role].name}</small></td><td>${c.age}</td><td><span class="pot">${mgrCoachStars(c)}</span></td><td><small>${c.bio}</small></td><td><button class="mini" data-act="coachHire" data-v="${i}"${O.coach && !c.no ? "" : " disabled"}>${c.no ? "무산" : "영입 요청"}</button></td></tr>`,
      )
      .join("")}</table></div><p class="small">데려오면 그 보직의 지금 코치는 팀을 떠나요. 능력 좋은 코치일수록 몸값이 세서 단장이 망설여요.</p>`;
  }

  // 해외파
  const ab = mgr.abroad || [];
  if (ab.length) {
    html += `<h3>✈️ KBO 출신 해외파 <small>${ab.length}명</small></h3><ul class="mgr-list">${ab
      .map(
        (a) =>
          `<li><b>${a.p.name}</b> ${a.team} <small>(${mgrShort(a.from)} 출신, ${a.y + 1}년부터, ${a.p.pos}, 만 ${a.p.age}세${a.stat ? `, ${a.stat}` : ""})</small>${a.from === my.name ? ' <span class="pot">우리 보류권</span>' : ""}</li>`,
      )
      .join("")}</ul><p class="small">돌아올 땐 원소속 구단이 먼저 협상해요 (보류권).</p>`;
  }
  return html;
}

MGR_ACTS.coachShake = (mgr, d) => {
  const r = mgrCoachShake(mgr, d.v);
  mgrNote = { title: r.ok ? "코치진 개편" : "개편 불가", text: r.text, tone: r.ok ? "" : "bad" };
};
MGR_ACTS.coachHire = (mgr, d) => {
  const r = mgrCoachHire(mgr, Number(d.v));
  mgrNote = { title: r.ok ? "코치 영입" : "요청 무산", text: r.text, tone: r.ok ? "good" : "bad" };
};
