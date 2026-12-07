// =============================================
// manager-develop.js : 육성 탭 (집중 육성, 유망주 표, 퓨처스 기록, 군 복무)
// 엔진은 js/manager/develop.js. 잠재력은 진짜 값 대신 전력분석팀 평가(mgrPotSeen, 오차 있음)만 보임
// =============================================

// 올해 성장 (+3 처럼)
function mgrGrowText(p) {
  const d = mgrOvr(p) - (p.ovr0 === undefined ? mgrOvr(p) : p.ovr0);
  return d > 0 ? `<b class="good">+${d}</b>` : d < 0 ? `<span class="bad">${d}</span>` : "-";
}

// 지난달 출전
function mgrPlayText(p) {
  const v = p.mpt || 0;
  return v >= 0.7 ? "많음" : v >= 0.35 ? "보통" : v > 0 ? "적음" : "없음";
}

function mgrMilText(mgr, p) {
  if (p.frn) return "-";
  if (p.mil) return "해결";
  if (p.age >= MGR_DEV.enlistAge) return `<span class="bad">입대 예정</span>`;
  if (p.age === MGR_DEV.milAge[1]) return `<span class="bad">미필 (상무 마지막)</span>`;
  return "미필";
}

// 퓨처스 기록 짧게
function mgrFarmShort(p) {
  const l = p.fline;
  if (!l) return "-";
  if (p.bat) return l.PA ? `${fmtRate(l.AVG)} ${l.HR}홈런` : "-";
  return l.outs ? `${l.ERA.toFixed(2)} ${fmtInnings(l.outs)}이닝` : "-";
}

// 코치 추천 방향: 지금 제일 좋은 능력치를 살리는 쪽
function mgrFocusTip(p) {
  const set = mgrFocusSet(p);
  let best = "all";
  let bestV = -1;
  for (const k of Object.keys(set)) {
    const keys = set[k].keys;
    if (!keys.length) continue;
    const v = keys.reduce((s, x) => s + p.stats[x], 0) / keys.length;
    if (v > bestV) {
      best = k;
      bestV = v;
    }
  }
  return best;
}

function mgrFocusSelect(p) {
  const set = mgrFocusSet(p);
  const tip = mgrFocusTip(p);
  const cur = set[p.focus] || set.all;
  return `<select data-chg="devFocus" data-id="${p.id}">${Object.keys(set)
    .map((k) => `<option value="${k}"${p.focus === k ? " selected" : ""}>${set[k].name}${k === tip ? " ★추천" : ""}</option>`)
    .join("")}</select><br><small>${cur.desc}</small>`;
}

// 유망주 표 오른쪽 버튼 (집중 지정, 1군 등록·말소, 상무 지원)
function mgrDevButtons(mgr, my, p) {
  const b = [];
  if (!p.focus) b.push(`<button class="mini" data-act="devFocus" data-id="${p.id}" data-v="all">집중</button>`);
  if (p.lv === 2 && !p.il) b.push(`<button class="mini secondary" data-act="up" data-id="${p.id}">등록</button>`);
  else if (p.lv === 1) b.push(`<button class="mini secondary" data-act="down" data-id="${p.id}">말소</button>`);
  if (mgr.phase === "offseason" && mgrEduOk(p)) {
    const on = mgrEduList(mgr).includes(p);
    b.push(`<button class="mini${on ? "" : " secondary"}" data-act="edu" data-id="${p.id}">${on ? "🇯🇵 파견" : "교육리그"}</button>`);
  }
  return `<span class="mgr-btns">${b.join("")}</span>`;
}

MGR_TABS.dev = (mgr) => {
  const my = mgrMy(mgr);
  if (!my) return mgrNoTeam();
  let html = mgrNoteHtml();
  html += `<p class="small">만 ${MGR_DEV.age}세 이하 선수는 시즌 중에 매달 조금씩 커요. 1군이든 2군(퓨처스리그)이든 경기에 많이 나갈수록, 집중 육성 선수일수록 빨리 커요. '잠재력 평가'는 전력분석팀 의견이라 틀릴 수 있어요. 늦게 터지는 선수도 있어요.</p>`;

  // 집중 육성
  const focus = my.players.filter((p) => p.focus);
  html += `<h3>집중 육성 <small>${focus.length}/${MGR_DEV.max}명</small></h3>`;
  html += focus.length
    ? mgrPlayerTable(mgr, my, focus, true, [
        { th: "훈련", td: (p) => mgrFocusSelect(p), lead: true },
        { th: "잠재력 평가", td: (p) => mgrPotText(mgr, p, true) },
        { th: "올해 성장", td: mgrGrowText },
        { th: "출전", td: mgrPlayText },
        { th: "", td: (p) => `<button class="mini secondary" data-act="devFocus" data-id="${p.id}" data-v="">해제</button>`, lead: true },
      ])
    : `<p class="small">아래 유망주 표에서 '집중'을 눌러 지정해요. 집중 육성 선수는 더 빨리 크고, 고른 훈련 쪽 능력치가 더 많이 올라요. 2군에서는 경기에도 먼저 나가요.</p>`;
  if (focus.length)
    html += `<p class="small">훈련 방향을 고르면 성장 몫의 절반이 괄호 안 능력치로 가요. ★추천은 코치가 그 선수의 장점을 살리는 쪽으로 고른 거예요.</p>`;

  // 유망주
  const kids = my.players.filter(mgrIsProspect).sort((a, b) => mgrOvr(b) - mgrOvr(a));
  html += `<h3>유망주 <small>만 ${MGR_DEV.age}세 이하 ${kids.length}명</small></h3>`;
  html += mgrPlayerTable(mgr, my, kids, true, [
    { th: "군", td: (p) => (p.il ? "부상" : p.lv === 1 ? "1군" : "2군") },
    { th: "잠재력 평가", td: (p) => mgrPotText(mgr, p, true) },
    { th: "올해 성장", td: mgrGrowText },
    { th: "출전", td: mgrPlayText },
    { th: "퓨처스", td: mgrFarmShort },
    { th: "병역", td: (p) => mgrMilText(mgr, p) },
    { th: "", td: (p) => mgrDevButtons(mgr, my, p), lead: true },
  ]);
  html += `<p class="small">'출전'은 지난달 기준이에요. 1군 벤치에 앉혀 두면 거의 안 크고, 2군 주전으로 뛰면 꾸준히 커요.</p>`;
  html += mgrWinterHtml(mgr);

  html += mgrFutHtml(mgr, my); // manager-futures.js: 퓨처스리그 순위, 2군 라인업, 울산

  // 병역 미필 (만 19세 이상 국내 선수 전부)
  const mil = my.players.filter((p) => !p.frn && !p.mil && p.age >= 19).sort((a, b) => b.age - a.age || mgrOvr(b) - mgrOvr(a));
  const O = mgr.season.off;
  const plan = mgrSangmuPlan(mgr);
  html += `<h3>병역 미필 <small>${mil.length}명${mgr.phase === "offseason" && O ? ` · 올겨울 상무 지원 ${O.sangmu || 0}/${MGR_DEV.sangmu}명` : ""}</small></h3>`;
  html += mgrPlayerTable(mgr, my, mil, true, [
    { th: "병역", td: (p) => mgrMilText(mgr, p) },
    { th: "상무 합격", td: (p) => (mgrSangmuCheck(mgr, p) ? "-" : `${Math.round(mgrSangmuChance(p) * 10) * 10}% 안팎`) },
    { th: "겨울 지원", td: (p) => (plan.includes(p) ? `<b class="good">예정</b>` : p.milLock ? "🔒" : "-") },
    { th: "", td: (p) => mgrMilButtons(mgr, p), lead: true },
  ]);
  if (mgr.phase !== "offseason") html += `<p class="small">상무 지원과 현역 입대는 비시즌(시즌 결산 뒤 겨울)에 할 수 있어요.</p>`;

  // 군 복무
  const army = my.army || [];
  html += `<h3>군 복무 <small>${army.length}명</small></h3>`;
  html += army.length
    ? `<ul class="mgr-list">${army
        .map(
          (a) =>
            `<li>${a.kind === "sangmu" ? "🎖️ 상무" : "🪖 현역"} · <b>${a.p.name}</b> (${mgrPos(a.p)}, 만 ${a.p.age}세, 능력 ${mgrOvr(a.p)}) · ${a.y}년 올스타 휴식기 복귀${
              a.kind === "sangmu" && mgrFarmText(a.p)
                ? `<br><small>올해 상무 (퓨처스 북부 ${mgrFutRankOf(mgr, "상무").rank}위): ${mgrFarmText(a.p)}</small>`
                : ""
            }</li>`,
        )
        .join("")}</ul>`
    : `<p class="small">군 복무 중인 선수가 없어요.</p>`;
  html += `<p class="small">상무는 비시즌에 만 ${MGR_DEV.milAge[0]}~${MGR_DEV.milAge[1]}세 미필 선수를 ${MGR_DEV.sangmu}명까지 지원할 수 있어요. 현역 입대는 비시즌에 인원 제한 없이 보낼 수 있지만 복무 중에는 못 커요. 잘하는 선수일수록 잘 붙고, 상무에서도 퓨처스리그를 뛰면서 커요. 만 ${MGR_DEV.enlistAge}세까지 병역을 못 풀면 현역으로 가서 1년 반 동안 공을 놓아요. 아시안게임 금메달을 따면 병역 혜택이 나와요.</p><p class="small">🤖 겨울이 끝날 때 남은 상무 지원 자리는 코치진이 알아서 채워요 (나이 많은 미필부터, 1군 선수도). 보내기 싫은 선수는 🔒 잠가 두세요. 상무에 간 선수도 아시안게임에 뽑히면 금메달 병역 혜택을 받아요.</p>`;
  return html;
};

// 비시즌: 교육리그 파견 명단, 마무리 캠프 방향 (winter.js)
function mgrWinterHtml(mgr) {
  if (mgr.phase !== "offseason" || !mgr.season.off) return "";
  const O = mgr.season.off;
  const list = mgrEduList(mgr);
  let html = `<h3>🇯🇵 미야자키 교육리그 <small>${list.length}/${MGR_EDU.max}명${O.edu ? "" : " · 코치진 명단"}</small></h3>`;
  html += list.length
    ? `<ul class="mgr-list">${list.map((p) => `<li><b>${p.name}</b> (${mgrPos(p)}, 만 ${p.age}세, 능력 ${mgrOvr(p)}, ${p.lv === 1 ? "1군" : "2군"}) <button class="mini secondary" data-act="edu" data-id="${p.id}">빼기</button></li>`).join("")}</ul>`
    : `<p class="small">보낼 선수가 없어요.</p>`;
  html += `<p class="small">일본 미야자키 피닉스 교육리그에서 NPB 2군·사회인 팀과 3주 동안 실전을 뛰어요. 만 ${MGR_EDU.age}세 이하 국내 선수를 ${MGR_EDU.max}명까지 보낼 수 있고, 잠재력이 많이 남은 선수일수록 크게 커요. 위 유망주 표의 '교육리그' 버튼으로 넣고 빼요. 안 건드리면 코치진이 2군 유망주 위주로 골라요. 드물게 다쳐서 돌아오기도 해요.</p>`;
  const key = O.fin;
  const asked = mgr.queue.some((q) => q.key === "finCamp");
  html += `<p class="small">🏕️ 마무리 캠프: ${asked ? "결정 대기 중 (진행 탭)" : key ? MGR_FINCAMP[key].name : "코치진에 맡김"} · 교육리그와 마무리 캠프 결과는 새 시즌 보고서에 나와요.</p>`;
  return html;
}

MGR_ACTS.edu = (mgr, d) => {
  const err = mgrEduToggle(mgr, Number(d.id));
  if (err) mgrNote = { title: "교육리그", text: err, tone: "bad" };
};

const mgrDevFocusSet = (mgr, d, v) => {
  const err = mgrSetFocus(mgr, Number(d.id), v);
  if (err) mgrNote = { title: "지정할 수 없어요", text: err, tone: "bad" };
};
MGR_ACTS.devFocus = (mgr, d) => mgrDevFocusSet(mgr, d, d.v);
MGR_CHANGES.devFocus = (mgr, d, v) => mgrDevFocusSet(mgr, d, v);

MGR_ACTS.army = (mgr, d) => {
  const r = mgrSendArmy(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "현역 입대" : "입대", text: r.text, tone: r.ok ? "" : "bad" };
};
MGR_ACTS.sangmu = (mgr, d) => {
  const r = mgrApplySangmu(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "상무 합격" : "상무 지원", text: r.text, tone: r.ok ? "good" : "bad" };
};
