// =============================================
// board.js : 반응 탭 (커뮤니티 댓글창)
// =============================================

function commentHtml(c, best) {
  const who = c.ip ? `${c.nick}<span class="ip">(${c.ip})</span>` : `<b class="fixed">${c.nick}</b>${c.lv ? `<span class="lv">Lv.${c.lv}</span>` : ""}`;
  return `<li class="${best ? "best" : ""}">
    <div class="c-head">${best ? `<span class="best-tag">${c.lv ? "포텐" : "BEST"}</span>` : ""}${who}<span class="c-time">${c.time}</span></div>
    <div class="c-body">${c.text}</div>
    <div class="c-foot"><span class="up">▲ ${c.likes}</span><span class="down">▼ ${c.dislikes}</span></div>
    ${!best && c.replies && c.replies.length ? `<ul class="replies">${c.replies.map((r) => `<li><div class="c-head">${r.ip ? `${r.nick}<span class="ip">(${r.ip})</span>` : `<b class="fixed">${r.nick}</b>`}${r.op ? '<span class="op">글쓴이</span>' : ""}<span class="c-time">${r.time}</span></div><div class="c-body">${r.text}</div></li>`).join("")}</ul>` : ""}
  </li>`;
}

// 게시판 글 목록 한 줄 (번호 · 제목[댓글] · 글쓴이 · 조회 · 추천)
function boardRowHtml(r) {
  return `<tr class="${r.on ? "on" : ""}">
    <td class="b-no">${r.on ? "▶" : r.no}</td>
    <td class="b-t">${r.head ? `<span class="b-head">${r.head}</span>` : ""}${r.hot ? '<span class="b-hot">★</span>' : ""}${r.pic ? '<span class="b-pic">🖼</span>' : ""}${r.title}${r.c ? ` <span class="b-c">[${r.c}]</span>` : ""}</td>
    <td class="b-w">${r.who}</td><td class="b-n">${r.v.toLocaleString()}</td><td class="b-n">${r.up}</td>
  </tr>`;
}

// 목록에 같이 보이는 다른 글들: 기사 퍼온 글 + 댓글 쓴 사람들이 따로 올린 글 (제목으로 수 정해서 매번 같음)
function boardOtherRows(report, fm) {
  const rows = [];
  const h = (t) => avHash(`${report.year}|${t}`);
  for (const t of (report.news || []).slice(1, 4))
    rows.push({ head: fm ? "기사" : "", title: `${fm ? "" : "기사) "}${t}`, who: "ㅇㅇ", c: 3 + (h(t) % 60), v: 300 + (h(t) % 4000), up: h(t) % 40 });
  for (const c of (report.comments || []).slice(0, 7)) {
    const text = c.text.length > 26 ? `${c.text.slice(0, 26)}…` : c.text;
    const k = h(c.text);
    rows.push({
      head: fm ? ["야구", "잡담", "질문"][k % 3] : "",
      title: text,
      who: c.ip ? `${c.nick}<span class="ip">(${c.ip})</span>` : c.nick,
      c: k % 30,
      v: 80 + (k % 1500),
      up: k % 25,
      hot: c.likes >= 50,
    });
  }
  rows.sort((a, b) => (h(a.title) % 97) - (h(b.title) % 97));
  return rows;
}

function showBoard(player, report) {
  const box = $("tab-board");
  if (!report || !report.comments) {
    box.innerHTML = "<p class='empty'>아직 반응이 없어요.</p>";
    return;
  }
  const comments = report.comments;
  const best = [...comments]
    .filter((c) => c.likes >= 50)
    .sort((a, b) => b.likes - a.likes)
    .slice(0, 2);
  const views = 1000 + comments.length * randomInt(300, 900);
  // 갤러리형(dc) / 커뮤형(fm) 게시판 (news.js applySkin)
  const fm = report.skin === "fm";
  // 시즌 중엔 글 제목이 아직 없음 (makePost 는 시즌 끝에). 기사 링크도 뉴스 탭(지난 시즌)과 안 맞아서 뺌
  const live = report !== player.lastReport;
  const post =
    report.post && report.post.title
      ? report.post
      : { ...(report.post || {}), title: report.news[0] || `${report.year} 시즌 중간 점검`, body: "이번 시즌 어떻게 봄?" };
  const link = !live && report.news[0] ? `<p class="post-link" onclick="openArticle(0)">📰 [기사] ${report.news[0]}</p>` : "";
  let html = fandomHtml(player) + memeHtml(player) + `<div class="board ${fm ? "fm" : ""}">`; // 팬심·밈 (fandom.js, meme.js)
  const rec = randomInt(10, 300);
  // 본문 짤: 시즌 끝이면 대표 기사 사진, 시즌 중이면 경기 장면 (news-photo.js)
  const art = !live && report.articles && report.news[0] ? report.articles[report.news[0]] : null;
  const scene = art ? newsScene(art) : "action";
  const picUrl = newsPhotoUrl(scene, sceneWho(player), avHash(art ? art.title : `${report.year}-live`));
  const author = post.author
    ? post.author.lv
      ? `${post.author.nick} <span class="lv">Lv.${post.author.lv}</span>`
      : `ㅇㅇ<span class="ip">(${post.author.ip})</span>`
    : "ㅇㅇ";
  const rows = [
    { on: true, no: 0, head: fm ? "야구" : "", title: post.title, who: author, c: comments.length, v: views, up: rec, pic: !!picUrl, hot: true },
    ...boardOtherRows(report, fm),
  ];
  const no0 = 480000 + (avHash(`${player.name}${report.year}`) % 400000);
  let no = no0;
  rows.forEach((r, i) => {
    if (i) no -= 2 + (avHash(r.title) % 9);
    r.no = no;
  });
  html += `
    <div class="board-title">${fm ? "⚾ 야구 게시판 <small>인기글</small>" : "⚾ 야구 갤러리 <small>개념글</small>"}</div>
    <div class="b-tabs"><span class="on">${fm ? "인기" : "개념글"}</span><span>전체글</span><span>공지</span></div>
    <table class="b-list"><tr><th>번호</th><th>제목</th><th>글쓴이</th><th>조회</th><th>추천</th></tr>${rows.map(boardRowHtml).join("")}</table>
    <div class="post">
      <div class="post-title">${fm ? '<span class="b-head">야구</span>' : ""}${post.title}</div>
      <div class="post-meta">${author} · 조회 ${views.toLocaleString()} · 추천 ${rec} · 댓글 ${comments.length}</div>
      <div class="post-body">${picUrl ? newsImg(picUrl, "post-pic") : ""}<p>${post.body}</p>${link}</div>
      <div class="post-rec"><span>👍 개추 <b>${rec}</b></span><span>👎 비추 <b>${Math.floor(rec / 9)}</b></span></div>
    </div>
    <div class="comment-count">전체 댓글 <b>${comments.length}</b>개</div>
    <ul class="comments">${best.map((c) => commentHtml(c, true)).join("")}${comments.map((c) => commentHtml(c, false)).join("")}</ul>
  </div>`;
  box.innerHTML = html;
}
