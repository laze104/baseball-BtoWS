// =============================================
// manager-owner.js : 프런트 탭 '모기업·구단주' 상자 (규칙은 js/manager/owner.js)
// =============================================

function mgrOwnerHtml(mgr, my) {
  const o = mgrOwn(my);
  const label = mgrOwnLabel(my);
  const hist = o.hist.length ? o.hist : [{ y: mgr.year, biz: o.biz, d: 0 }];
  const bars = hist
    .map((h) => `<i class="${h.biz < 35 ? "low" : h.biz >= 65 ? "high" : ""}" style="height:${Math.max(6, h.biz)}%" title="${h.y} ${h.biz}"></i>`)
    .join("");
  const lv = mgrLab(my);
  const off = mgr.phase === "offseason" && mgr.season.off;
  let html = `<div class="mgr-own"><h3>🏢 ${label === "모기업" ? "모기업" : label}·구단주 <small>${o.btype ? `${MGR_BUYER_TYPE[o.btype].name} 구단주` : ""}</small></h3>`;
  html += `<p class="small">${label} 실적 <b>${mgrBizWord(o.biz)}</b> (${o.biz}) · 해마다 실적만큼 구단 예산이 늘거나 줄어요${o.rumor ? ' · <b class="bad">⚠️ 매각설</b>' : ""}</p>`;
  html += `<div class="biz">${bars}</div><p class="small">${hist.map((h) => `${h.y} ${h.d ? `${h.d > 0 ? "+" : "-"}${fmtMoney(Math.abs(h.d))}` : "-"}`).join(" · ")}</p>`;
  html += mgrBar(`👔 구단주 만족 · ${o.boss >= 70 ? "신임" : o.boss >= 45 ? "보통" : o.boss >= 25 ? "불만" : "격노"}`, Math.round(o.boss));
  html += `<ul><li>📊 데이터실 ${lv}단계 / 3 · 전력분석 리포트 신뢰도 ${Math.round(mgrDrAcc(mgr, my) * 100)}%`;
  if (off && lv < 3) html += ` <button class="mini" data-act="labInvest"${off.lab ? " disabled" : ""}>투자 요청 (${fmtMoney(MGR_DR.labCost[lv + 1])})</button>`;
  html += `</li>`;
  for (const s of o.sold) html += `<li>🔁 ${s.y} 매각: ${s.from} → ${s.to}</li>`;
  if (o.alias) html += `<li>🏷️ 지금 이름: ${o.alias.full}</li>`;
  html += `</ul><p class="small">구단주 만족은 시즌 순위와 모기업 일에 대한 감독 대응으로 바뀌어요. 너무 낮으면 단장 신뢰가 깎여요.</p></div>`;
  return html;
}
