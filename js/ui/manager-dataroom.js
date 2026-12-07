// =============================================
// manager-dataroom.js : 진행 탭 '전력분석 미팅' 상자 (규칙은 js/manager/dataroom.js)
// 달 진행 전(캠프·시즌·휴식기)과 내 가을야구 시리즈 중에만 보임
// =============================================

// 리그 평균 대비 숫자 → 말
function mgrDrWord(v, hi, lo) {
  if (v >= 4) return `<b class="good">${hi} 리그 상위</b>`;
  if (v >= 1.5) return `${hi} 조금 높음`;
  if (v <= -4) return `<b class="bad">${lo}</b>`;
  if (v <= -1.5) return `${hi} 조금 낮음`;
  return `${hi} 리그 평균`;
}

function mgrDrHtml(mgr) {
  const dr = mgrDrNow(mgr);
  if (!dr) return "";
  const s = dr.seen;
  const conf = dr.acc >= 85 ? "확신" : dr.acc >= 70 ? "참고할 만함" : "반신반의";
  const opt = (list, cur) =>
    Object.keys(list)
      .map((k) => `<option value="${k}"${cur === k ? " selected" : ""}>${list[k].name}</option>`)
      .join("");
  const my = mgrMy(mgr);
  return `<div class="mgr-dr">
    <h3>📊 전력분석 미팅 <small>${mgrShort(dr.opp)}전 · ${dr.why}</small></h3>
    <p class="small">전력분석팀장이 ${mgrShort(dr.opp)} 타선 리포트를 가져왔어요. 데이터실 ${mgrLab(my)}단계 · 리포트 신뢰도 <b>${dr.acc}%</b> (${conf})</p>
    <ul>
      <li>컨택: ${mgrDrWord(s.con, "컨택", "컨택 약함")} · 파워: ${mgrDrWord(s.pow, "장타력", "한 방 없음")}</li>
      <li>선구: ${mgrDrWord(s.eye, "선구안", "참을성 없음 (유인구에 잘 속음)")} · 주루: ${mgrDrWord(s.spd, "주력", "발 느림")}${dr.small ? " · 번트·도루 작전 잦음" : ""}</li>
      <li>💡 추천: 수비 <b>${MGR_DR_SHIFT[dr.recS].name}</b> · 투수 <b>${MGR_DR_PITCH[dr.recP].name}</b></li>
    </ul>
    <div class="dr-sel">
      <label>🧤 수비 위치<select data-chg="drShift">${opt(MGR_DR_SHIFT, dr.shift)}</select><small class="conf">${MGR_DR_SHIFT[dr.shift].desc}</small></label>
      <label>⚾ 투수 운용<select data-chg="drPitch">${opt(MGR_DR_PITCH, dr.pitch)}</select><small class="conf">${MGR_DR_PITCH[dr.pitch].desc}</small></label>
    </div>
    <p class="small"><button class="mini secondary" data-act="drRec">리포트대로 하기</button> KBO는 수비 시프트 제한(2루 양쪽 내야수 2명씩)이 있어서 극단 시프트는 못 해요. 맞히면 ${mgrShort(dr.opp)}전마다 승률이 오르고, 엉뚱하면 조금 깎여요.</p>
  </div>`;
}

MGR_CHANGES.drShift = (mgr, d, v) => mgrDrSet(mgr, "shift", v);
MGR_CHANGES.drPitch = (mgr, d, v) => mgrDrSet(mgr, "pitch", v);
MGR_ACTS.drRec = (mgr) => {
  mgrDrSet(mgr, "rec");
  mgrNote = { title: "리포트대로 가요", text: "", tone: "" };
};
MGR_ACTS.labInvest = (mgr) => {
  const r = mgrLabInvest(mgr);
  mgrNote = { title: r.ok ? "데이터실 투자" : "투자 보류", text: r.text, tone: r.ok ? "good" : "bad" };
};
