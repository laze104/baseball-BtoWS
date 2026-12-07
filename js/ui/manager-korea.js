// =============================================
// manager-korea.js : 국가대표 명단 짜기 화면 (진행 탭 natPick 결정 안), 커리어 탭 대표팀 기록
// 엔진은 js/manager/team-korea.js
// =============================================

function mgrNatPickHtml(mgr, q) {
  const T = mgr.natT;
  if (!T) return "";
  const n = mgrNatSize(T.key);
  const sq = mgrNatSquad(mgr, T.ids);
  const set = new Set(T.ids);
  const from = (x) => (x.mlb ? `🇺🇸 ${x.mlb}` : x.t ? mgrShort(x.t.name) : "-");
  const mine = (x) => (x.t && x.t.name === mgr.team ? ` class="mine"` : "");
  const wild = (x) => (T.key === "ag" && !mgrNatYoung("ag", x.p) ? " 🃏" : "");
  const row = (x, on) =>
    `<tr${mine(x)}><td class="name">${x.p.name}${wild(x)}</td><td><button class="mini${on ? " secondary" : ""}" data-act="natTog" data-id="${x.p.id}">${on ? "빼기" : "넣기"}</button></td><td>${mgrPos(x.p)}</td><td>${x.p.age}</td><td><b>${mgrOvr(x.p)}</b></td><td>${from(x)}</td></tr>`;
  const table = (list, on) =>
    `<div class="mgr-scroll"><table class="mgr-table"><tr><th>이름</th><th></th><th>자리</th><th>나이</th><th>능력</th><th>소속</th></tr>${list.map((x) => row(x, on)).join("")}</table></div>`;
  const by = (a, b) => mgrOvr(b.p) - mgrOvr(a.p);
  const pits = sq.filter((x) => !x.p.bat).sort(by);
  const bats = sq.filter((x) => x.p.bat).sort(by);
  const rest = mgrNatPool(mgr, T.key)
    .filter((x) => !set.has(x.p.id))
    .sort(by);
  const pw = mgrNatPower(sq);
  let html = q.text ? `<p class="bad">${q.text}</p>` : "";
  html += `<p>${n}명을 뽑아요. 투수는 ${Math.round(n * 0.4)}~${Math.round(n * 0.6)}명, 포수는 2명 이상${T.key === "ag" ? ", 만 25세 넘는 와일드카드(🃏)는 3명까지" : ""}. 우리 팀 선수는 밝게 표시돼요. 지금 ${sq.length}명 · 전력 ${Math.round(pw.all)}</p>`;
  html += `<h4>투수 ${pits.length}명</h4>${table(pits, true)}<h4>야수 ${bats.length}명</h4>${table(bats, true)}`;
  html += `<h4>후보</h4><p class="small">명단 밖에서 능력이 높은 선수예요. 넣으려면 먼저 한 명을 빼세요.</p>`;
  html += `${table(rest.filter((x) => !x.p.bat).slice(0, 8), false)}${table(rest.filter((x) => x.p.bat).slice(0, 8), false)}`;
  return html;
}

MGR_ACTS.natTog = (mgr, d) => {
  const err = mgrNatToggle(mgr, Number(d.id));
  if (err) mgrNote = { title: "대표팀 명단", text: err, tone: "bad" };
};

// 커리어 탭: 국가대표 감독 기록
function mgrNatCareerHtml(mgr) {
  const h = (mgr.nat && mgr.nat.hist) || [];
  if (!h.length && !mgrNatOn(mgr)) return "";
  let html = `<h3>🇰🇷 국가대표 감독 <small>${mgrNatOn(mgr) ? "지금 맡고 있음" : "물러남"}</small></h3>`;
  html += h.length
    ? `<ul class="mgr-list">${h.map((x) => `<li>${x.y} ${mgrNatName(x.key)} · <b>${x.text}</b> (${x.wl})</li>`).join("")}</ul>`
    : `<p class="small">아직 치른 대회가 없어요.</p>`;
  return html;
}
