// =============================================
// manager-news.js : 뉴스 탭 (스포츠신문 1면 + 지난 신문)
// 신문 만드는 쪽은 js/manager/paper.js (mgr.papers)
// =============================================

let mgrPaperAt = 0; // 펼쳐 볼 신문 (0이 최신)

// 신문 사진 주인공: 사진 설명에 나온 선수 (우리 팀 먼저) → 없으면 감독. 팀 이름 나오면 그 팀 구장·유니폼
function mgrPhotoWho(mgr, np) {
  const t = `${np.photo || ""} ${np.head || ""}`;
  const teams = mgr.league && mgr.league.teams ? mgrTeams(mgr).filter(Boolean) : [];
  const my = mgrMy(mgr);
  const order = my ? [my, ...teams.filter((x) => x !== my)] : teams;
  const club = teams.find((x) => np.photo && np.photo.includes(mgrShort(x.name))) || my;
  for (const team of order) {
    const p = team.players.find((x) => x.name && x.name.length >= 2 && (np.photo || "").includes(x.name));
    if (p) return { who: { look: mgrPlayerLook(p), age: p.age, uni: avUni(team.name), team: team.name, league: "KBO", bat: !!p.bat }, name: p.name };
  }
  const team = club ? club.name : mgr.team || "";
  const name = t.includes(mgr.name) || !club || club === my ? `${mgr.name} 감독` : mgrShort(team);
  return { who: { look: mgrLook(mgr), age: mgr.age || 45, uni: team ? avUni(team) : UNI_POOL[8], team, league: "KBO", bat: true }, name };
}

function mgrPaperPic(mgr, np) {
  if (!mgr) return "";
  const pic = mgrPhotoWho(mgr, np);
  return newsPhotoUrl(mgrPhotoScene(np), pic.who, avHash(`${np.w}|${np.head}`));
}

function mgrPaperHtml(np, no, mgr) {
  const items = np.items || [];
  const url = mgrPaperPic(mgr, np);
  const cap = np.photo ? np.photo.replace(/^📸\s*/, "") : "";
  return `<article class="mgr-paper">
    <header class="mp-mast"><b>${np.paper}</b><small>${np.w} · 제${no}호</small></header>
    ${np.tag ? `<span class="mp-tag">${np.tag}</span>` : ""}
    <h2 class="mp-head">${np.head}</h2>
    ${np.sub ? `<p class="mp-sub">${np.sub}</p>` : ""}
    ${url ? `<figure class="mp-photo">${newsImg(url, "mp-pic")}${cap ? `<figcaption>📸 ${cap}</figcaption>` : ""}</figure>` : np.photo ? `<div class="mp-photo"><span>⚾</span><small>${np.photo}</small></div>` : ""}
    ${items.length ? `<div class="mp-cols">${items.map((it) => `<div class="mp-item"><h4>${it.h}</h4><p>${it.b}</p></div>`).join("")}</div>` : ""}
  </article>`;
}

// 해설위원 패널: 올해 순위 예측표, 가을야구 시리즈 예측, 해설위원 소개 (pundit.js)
function mgrPunditHtml(mgr) {
  const S = mgr.season;
  const P = mgr.pundits;
  if (!P || !P.list.length || !S || !S.pred) return "";
  let html = `<h3>🎙️ 해설위원 순위 예측 <small>${mgr.year} 시즌 개막 전</small></h3>`;
  const now = S.final ? S.final : mgrStandings(mgr).map((t) => t.name);
  const played = S.final || mgrTeams(mgr).some((t) => t.w + t.l);
  html += `<div class="mgr-scroll"><table class="mgr-table mp-pred"><tr><th>순위</th>${S.pred.map((x) => `<th>${x.name}</th>`).join("")}${played ? `<th>${S.final ? "최종" : "지금"}</th>` : ""}</tr>`;
  for (let i = 0; i < now.length; i++) {
    html += `<tr><td>${i + 1}</td>${S.pred
      .map((x) => {
        const t = x.order[i];
        const cls = [played && now[i] === t ? "hit" : "", t === mgr.team ? "me" : ""].filter(Boolean).join(" ");
        return `<td class="${cls}">${t ? mgrShort(t) : "-"}</td>`;
      })
      .join("")}${played ? `<td><b>${mgrShort(now[i])}</b></td>` : ""}</tr>`;
  }
  html += `</table></div><p class="small">초록색은 지금 순위와 딱 맞는 칸, 금색 글자는 우리 팀이에요.</p>`;

  // 가을야구 시리즈 예측
  const post = S.post && S.post.preds;
  if (post && Object.keys(post).length) {
    html += `<h3>🎙️ 가을야구 시리즈 예측</h3><ul class="mgr-list">`;
    for (const k of Object.keys(post).sort()) {
      const s = S.post.log.find((x) => x.stage === Number(k));
      const res = s ? mgrPunditSeriesCheck(mgr, s).join(" · ") : post[k].map((x) => `${x.name} ${mgrPredText(x)}`).join(" · ");
      const real = s ? ` → 실제 ${mgrShort(s.winner)} ${Math.max(...s.wins)}:${Math.min(...s.wins)}` : "";
      html += `<li><b>${MGR_ROUNDS[k]}</b>${real}<br><small>${res}</small></li>`;
    }
    html += `</ul>`;
  }

  html += `<h3>해설위원 소개</h3><ul class="mgr-list">${P.list
    .map(
      (pd) =>
        `<li><b>${pd.name}</b> <span class="pot">${MGR_PUNDIT_STYLES[pd.style].name}</span>${pd.new ? " <small>새 얼굴</small>" : ""}<br><small>${pd.bio} · ${pd.from}년부터 · 순위 딱 맞힘 ${pd.rk}팀 · 우승 적중 ${pd.ch}번 · 시리즈 승자 ${pd.sw}/${pd.sn} (스코어까지 ${pd.sx})</small></li>`,
    )
    .join("")}</ul>`;
  return html;
}

MGR_TABS.news = (mgr) => {
  const list = mgr.papers || [];
  if (!list.length) return mgrPunditHtml(mgr) || `<p class="empty">아직 나온 신문이 없어요. 개막 미디어데이나 한 달을 치르면 1면이 나와요.</p>`;
  const at = Math.min(mgrPaperAt, list.length - 1);
  let html = mgrPaperHtml(list[at], list[at].no || list.length - at, mgr);
  html += mgrPunditHtml(mgr);
  if (list.length > 1) {
    // 포털 기사 목록처럼: 썸네일 · 제목 · 신문 이름 · 댓글 수
    html += `<h3>지난 신문 <small>${list.length}부</small></h3><ul class="mp-back">${list
      .map((np, i) => {
        const url = mgrPaperPic(mgr, np);
        const n = 40 + (avHash(np.head) % 900) * (np.tag ? 2 : 1);
        return `<li class="${i === at ? "on" : ""}" data-act="paper" data-v="${i}">${url ? newsImg(url, "a-img") : ""}<span class="mp-bh"><span>${np.tag ? `<b>[${np.tag}]</b> ` : ""}${np.head}</span><small>${np.paper} · ${np.w} · 댓글 ${n.toLocaleString()}</small></span></li>`;
      })
      .join("")}</ul>`;
  }
  return html;
};

MGR_ACTS.paper = (mgr, d) => {
  mgrPaperAt = Number(d.v) || 0;
  return "view";
};
