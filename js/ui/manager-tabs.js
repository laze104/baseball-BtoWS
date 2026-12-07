// =============================================
// manager-tabs.js : 감독 화면 탭 내용 (선수단, 순위, 기록, 프런트, 메일, 커리어). 라인업 탭은 manager-lineup.js
// MGR_TABS[탭] = 화면 글 만드는 함수, MGR_ACTS[버튼] / MGR_CHANGES[고르는 칸] = 눌렀을 때 할 일 (manager-view.js)
// 잠재력·성장유형·성격은 어디에도 안 보여 줌
// =============================================

// ---------------------------------------------
// 1. 선수 한 줄, 선수 표 (여러 탭이 같이 씀)
// ---------------------------------------------

const mgrFace = (m) => (m >= 75 ? "😄" : m >= 55 ? "🙂" : m >= 40 ? "😐" : m >= 25 ? "🙁" : "😡");
const mgrNoTeam = () => mgrNoteHtml() + `<p class="empty">맡은 구단이 없어요. 진행 탭에서 한 시즌을 넘기면 비시즌에 제안이 와요.</p>`;

// 팀에서 맡은 역할 (타순, 선발 순서, 불펜 보직, 벤치 역할). 2군·부상자는 없음
function mgrRole(team, p) {
  const i = team.lineup.findIndex((s) => s.id === p.id);
  if (i >= 0) return `${i + 1}번`;
  const r = team.rot.indexOf(p.id);
  if (r >= 0) return `${r + 1}선발`;
  if (!mgrCanPlay(p)) return "";
  const key = mgrRoleKey(team, p);
  if (p.bat) return key === "sub" ? "" : MGR_BENCH_ROLES[key].name;
  return MGR_PEN_ROLES[key].name;
}

// 이름 옆 딱지 (역할, 외국인, 부상 등). own: 내 구단 선수면 속사정까지
function mgrTags(team, p, own) {
  const t = [];
  const role = mgrRole(team, p);
  if (role) t.push(`<span class="star">${role}</span>`);
  if (p.frn) t.push(`<span>${p.tmp ? "부상 대체 " : ""}${p.frn === 2 ? "아시아쿼터" : "외국인"}</span>`);
  if (p.ys) t.push("<span>육성</span>");
  if (team.cap === p.id) t.push(`<span class="good">🅲 주장</span>`);
  if (p.ban) t.push(`<span class="bad">⚖️ 출장정지 ${p.ban}달</span>`);
  if (p.il) t.push(`<span class="bad">🚑 ${Math.ceil(p.inj)}달</span>`);
  else if (p.inj > 0) t.push(`<span class="bad">🩹 잔부상</span>`);
  if (own) {
    if (!p.bat && p.fat >= 55) t.push(`<span class="bad">지침</span>`);
    if (p.rest) t.push("<span>쉬는 중</span>");
    if (p.promise) t.push(`<span class="good">🤝 주전 약속</span>`);
    if (p.faDue) t.push(`<span class="good">FA 자격</span>`);
    if (p.mate) t.push("<span>옛 동료</span>");
  }
  return t.length ? `<div class="badges">${t.join("")}</div>` : "";
}

// 올해 성적 짧게
function mgrShortLine(p) {
  const l = p.line;
  if (!l) return "-";
  if (p.bat) return l.PA ? `${fmtRate(l.AVG)} ${l.HR}홈런` : "-";
  return l.outs ? `${l.W}승${l.SV ? ` ${l.SV}세` : ""}${l.HLD ? ` ${l.HLD}홀` : ""} ${l.ERA.toFixed(2)}` : "-";
}

// 펼쳤을 때 나오는 상세: 능력치(내 선수만), 계약, 시즌별 기록
function mgrPlayerDetail(mgr, p, own) {
  const names = p.bat ? BATTER_STATS : PITCHER_STATS;
  const home = mgrTeams(mgr).find((t) => t.players.includes(p));
  let html = mgrFaceImg(p, home, "big"); // 도트 얼굴 (avatar.js)
  if (own) {
    html += `<ul class="stats">${Object.keys(names)
      .map((k) => `<li><span>${names[k]}</span><div class="bar" style="--v:${p.stats[k]}"></div><b>${p.stats[k]}</b></li>`)
      .join("")}</ul>`;
    const left = MGR_RULES.faYears - p.svc;
    const deal =
      (p.frn ? "1년 계약" : p.fa ? `FA 계약 ${Math.max(1, p.yrs)}년 남음` : left > 0 ? `FA 자격까지 ${left}시즌` : "올겨울 FA 자격") + mgrRegText(mgr, p);
    html += `<p class="small">연봉 ${fmtMoney(p.sal)} · ${deal} · 기분 ${mgrFace(p.mood)}${p.frn ? "" : ` · 병역 ${mgrMilText(mgr, p)}`}${p.intl ? ` · 🇰🇷 국가대표 ${p.intl}회` : ""}${p.late === mgr.year ? " · ⏰ 캠프 지각 합류" : ""} ${mgrMilButtons(mgr, p)} ${mgrWaiveButton(mgr, p)}</p>`;
    html += mgrOfTrainHtml(mgr, p); // outfield.js: 외야 포지션 전환
  } else html += `<p class="small">다른 구단 선수라 세부 능력치는 볼 수 없어요. 능력 숫자는 우리 스카우트가 본 범위예요.</p>`;
  html += `<p class="small">🔭 ${own ? "전력분석팀" : "스카우트"} 잠재력 평가: ${mgrPotText(mgr, p, own)} <small>(의견일 뿐이라 틀릴 수 있어요)</small></p>`;
  if (p.futT && p.futT.length) html += `<p class="small">🏅 ${p.futT.join(" · ")}</p>`;
  // 1군 기록 + 퓨처스 기록(회색 줄). 같은 해면 1군 먼저
  const rows = [...p.hist, ...(p.fhist || []).map((h) => ({ ...h, farm: 1 }))].sort((a, b) => a.y - b.y || (a.farm || 0) - (b.farm || 0));
  const l = p.line;
  if (l && (p.bat ? l.PA : l.outs)) rows.push({ ...l, y: "올해", t: "" });
  const f = p.fline;
  if (f && (p.bat ? f.PA : f.outs) && !(p.fhist || []).some((h) => h.y === mgr.year)) rows.push({ ...f, y: "올해", t: "퓨처스", farm: 1 });
  if (!rows.length) return html + `<p class="small">1군 기록이 아직 없어요.</p>`;
  const tr = (h) => `<tr${h.farm ? ` class="farm" title="퓨처스리그"` : ""}><td>${h.y}</td><td>${h.t}${h.farm && h.t !== "퓨처스" ? " 2군" : ""}</td>`;
  if (p.bat) {
    html += `<table><tr><th>연도</th><th>팀</th><th>경기</th><th>타석</th><th>타율</th><th>홈런</th><th>타점</th><th>도루</th><th>OPS</th><th>WAR</th></tr>${rows
      .map(
        (h) =>
          `${tr(h)}<td>${h.G}</td><td>${h.PA}</td><td>${fmtRate(h.AVG)}</td><td>${h.HR}</td><td>${h.RBI}</td><td>${h.SB}</td><td>${fmtRate(h.OPS)}</td><td>${round(h.WAR, 1)}</td></tr>`,
      )
      .join("")}</table>`;
  } else {
    html += `<table><tr><th>연도</th><th>팀</th><th>경기</th><th>승</th><th>패</th><th>세</th><th>홀드</th><th>이닝</th><th>평균자책</th><th>WAR</th></tr>${rows
      .map(
        (h) =>
          `${tr(h)}<td>${h.G}</td><td>${h.W}</td><td>${h.L}</td><td>${h.SV}</td><td>${h.HLD === undefined ? "-" : h.HLD}</td><td>${fmtInnings(h.outs)}</td><td>${h.ERA.toFixed(2)}</td><td>${round(h.WAR, 1)}</td></tr>`,
      )
      .join("")}</table>`;
  }
  if (rows.some((h) => h.farm)) html += `<p class="small">회색 줄은 퓨처스리그(2군·상무·울산) 기록이에요.</p>`;
  return html;
}

// 선수 표. extra: 표 오른쪽에 붙일 칸 [{ th, td(p), lead }]. lead 면 이름 바로 옆에 붙임 (폰에서 버튼이 안 가려지게)
function mgrPlayerTable(mgr, team, list, own, extra) {
  if (!list.length) return `<p class="small">해당하는 선수가 없어요.</p>`;
  const lead = (extra || []).filter((c) => c.lead);
  const more = (extra || []).filter((c) => !c.lead);
  const cols = 5 + (own ? 1 : 0) + more.length + lead.length;
  let html = `<div class="mgr-scroll"><table class="mgr-table"><tr><th>이름</th>${lead.map((c) => `<th>${c.th}</th>`).join("")}<th>자리</th><th>나이</th><th>능력</th>${own ? "<th>기분</th>" : ""}<th>올해</th>${more.map((c) => `<th>${c.th}</th>`).join("")}</tr>`;
  for (const p of list) {
    html += `<tr class="${mgrPick === p.id ? "open" : ""}" data-act="open" data-id="${p.id}"><td class="name">${p.name}${mgrTags(team, p, own)}</td>${lead.map((c) => `<td>${c.td(p)}</td>`).join("")}<td>${mgrPos(p)}</td><td>${p.age}</td><td><b>${mgrSeen(mgr, p, own)}</b></td>${
      own ? `<td>${mgrFace(p.mood)}</td>` : ""
    }<td>${mgrShortLine(p)}</td>${more.map((c) => `<td>${c.td(p)}</td>`).join("")}</tr>`;
    if (mgrPick === p.id) html += `<tr class="mgr-detail"><td colspan="${cols}">${mgrPlayerDetail(mgr, p, own)}</td></tr>`;
  }
  return html + "</table></div>";
}

MGR_ACTS.open = (mgr, d) => {
  mgrPick = mgrPick === Number(d.id) ? 0 : Number(d.id);
  return "view";
};

// ---------------------------------------------
// 2. 선수단 탭: 1군 등록과 말소
// ---------------------------------------------
let mgrSquadDetail = false; // 세부 기록 칸을 펼쳤는지

// 세부 기록 칸. 1군 기록이 없으면 퓨처스 기록(p.fline)을 회색으로
function mgrDetailCols(bat) {
  const get = (p) =>
    p.line && (bat ? p.line.PA : p.line.outs) ? { l: p.line, f: false } : p.fline && (bat ? p.fline.PA : p.fline.outs) ? { l: p.fline, f: true } : null;
  const col = (th, f) => ({
    th,
    td: (p) => {
      const x = get(p);
      if (!x) return "-";
      const v = f(x.l);
      return x.f ? `<small class="farm">${v}</small>` : v;
    },
  });
  const per9 = (n, outs) => (outs ? ((n * 27) / outs).toFixed(1) : "-");
  if (bat)
    return [
      col("경기", (l) => l.G),
      col("타석", (l) => l.PA),
      col("안타", (l) => l.H),
      col("2루타", (l) => l.D),
      col("3루타", (l) => l.T),
      col("홈런", (l) => l.HR),
      col("타점", (l) => l.RBI),
      col("득점", (l) => l.R),
      col("볼넷", (l) => l.BB),
      col("삼진", (l) => l.K),
      col("도루", (l) => l.SB),
      col("출루율", (l) => fmtRate(l.OBP)),
      col("장타율", (l) => fmtRate(l.SLG)),
      col("OPS", (l) => fmtRate(l.OPS)),
      col("WAR", (l) => round(l.WAR || 0, 1)),
    ];
  return [
    col("경기", (l) => l.G),
    col("이닝", (l) => fmtInnings(l.outs)),
    col("승", (l) => l.W),
    col("패", (l) => l.L),
    col("세이브", (l) => l.SV),
    col("홀드", (l) => l.HLD || 0),
    col("피안타", (l) => l.H),
    col("피홈런", (l) => l.HR),
    col("볼넷", (l) => l.BB),
    col("탈삼진", (l) => l.K),
    col("K/9", (l) => per9(l.K, l.outs)),
    col("BB/9", (l) => per9(l.BB, l.outs)),
    col("평균자책", (l) => l.ERA.toFixed(2)),
    col("WHIP", (l) => l.WHIP.toFixed(2)),
    col("WAR", (l) => round(l.WAR || 0, 1)),
  ];
}

MGR_ACTS.squadDetail = (mgr, d) => {
  mgrSquadDetail = d.v === "1";
  return "view";
};

MGR_TABS.squad = (mgr) => {
  const my = mgrMy(mgr);
  if (!my) return mgrNoTeam();
  const ord = (p) => {
    const i = my.lineup.findIndex((s) => s.id === p.id);
    if (i >= 0) return i;
    const r = my.rot.indexOf(p.id);
    if (r >= 0) return r;
    // 투수는 불펜 보직 순서대로, 벤치 타자는 능력 순
    const pen = Object.keys(MGR_PEN_ROLES).indexOf(mgrRoleKey(my, p));
    if (pen >= 0 && mgrCanPlay(p)) return 10 + pen * 100 - mgrOvr(p) / 100;
    return 1000 - mgrOvr(p);
  };
  const sorted = (list) => [...list].sort((a, b) => ord(a) - ord(b));
  const on = my.players.filter(mgrCanPlay);
  const farm = my.players.filter((p) => p.lv === 2 && !p.il);
  const hurt = my.players.filter((p) => p.il);
  const down = [{ th: "", td: (p) => `<button class="mini secondary" data-act="down" data-id="${p.id}">말소</button>`, lead: mgrSquadDetail }];
  const up = [{ th: "", td: (p) => `<button class="mini" data-act="up" data-id="${p.id}">등록</button>`, lead: mgrSquadDetail }];
  const more = (bat, btn) => (mgrSquadDetail ? [...btn, ...mgrDetailCols(bat)] : btn);
  let html = mgrNoteHtml();
  html += `<p class="mgr-btns"><button class="mini${mgrSquadDetail ? " secondary" : ""}" data-act="squadDetail" data-v="0">기본</button><button class="mini${mgrSquadDetail ? "" : " secondary"}" data-act="squadDetail" data-v="1">세부 기록</button></p>`;
  if (mgrSquadDetail) html += `<p class="small">표는 옆으로 밀어서 봐요. 2군 선수는 퓨처스 기록이 작은 글씨로 나와요.</p>`;
  html += `<p class="small">1군 <b>${on.length}/${mgrActiveLimit(mgr)}</b>명 · 전체 ${my.players.length}명. 이름을 누르면 능력치와 지난 기록이 나와요. 말소한 선수는 그달에는 다시 못 올려요.</p>`;
  html += `<h3>1군 타자 <small>${on.filter((p) => p.bat).length}명</small></h3>${mgrPlayerTable(mgr, my, sorted(on.filter((p) => p.bat)), true, more(true, down))}`;
  html += `<h3>1군 투수 <small>${on.filter((p) => !p.bat).length}명</small></h3>${mgrPlayerTable(mgr, my, sorted(on.filter((p) => !p.bat)), true, more(false, down))}`;
  if (hurt.length) html += `<h3>부상자 명단 <small>${hurt.length}명</small></h3>${mgrPlayerTable(mgr, my, hurt, true)}`;
  html += `<h3>2군 타자 <small>${farm.filter((p) => p.bat).length}명</small></h3>${mgrPlayerTable(mgr, my, sorted(farm.filter((p) => p.bat)), true, more(true, up))}`;
  html += `<h3>2군 투수 <small>${farm.filter((p) => !p.bat).length}명</small></h3>${mgrPlayerTable(mgr, my, sorted(farm.filter((p) => !p.bat)), true, more(false, up))}`;
  return html;
};

MGR_ACTS.up = (mgr, d) => {
  const err = mgrPromote(mgr, mgrMy(mgr), Number(d.id));
  if (err) mgrNote = { title: "등록할 수 없어요", text: err, tone: "bad" };
};

MGR_ACTS.down = (mgr, d) => {
  const my = mgrMy(mgr);
  const q = my && mgrFind(my, Number(d.id));
  const left = q && !d.sure ? mgrRegRisk(mgr, q) : 0; // winter.js
  if (left) {
    askConfirm({
      title: `${q.name} 말소`,
      text: `${mgrJ(q.name, "은")} 올해 1군 등록 ${MGR_REG.need}일을 채우면 FA 자격을 얻어요. 지금 말소하면 남은 달을 다 1군에 있어도 ${left}일밖에 못 채워서 FA가 1년 밀려요. 선수가 크게 서운해할 거예요. 그래도 말소할까요?`,
      ok: "말소하기",
      danger: true,
    }).then((ok) => {
      if (ok && mgrCur) mgrAfterAct(MGR_ACTS.down(mgrCur, { ...d, sure: "1" }));
    });
    return "stop";
  }
  const err = mgrDemote(mgr, my, Number(d.id));
  if (err) {
    mgrNote = { title: "말소할 수 없어요", text: err, tone: "bad" };
    return;
  }
  const notes = mgrFixLineup(my); // 라인업에 있던 선수면 빈자리를 채움
  if (notes.length) mgrNote = { title: "라인업 조정", text: `${notes.join(". ")}.`, tone: "" };
};

// ---------------------------------------------
// 3. 순위 탭: 순위표, 가을야구, 개인 타이틀 경쟁
// ---------------------------------------------

// 리그 전체에서 상위 5명 (개인 순위)
function mgrTopFive(mgr, title, filter, score, show) {
  const all = [];
  for (const t of mgrTeams(mgr)) for (const p of t.players) if (p.line && filter(p, t)) all.push({ p, t });
  all.sort((a, b) => score(b.p) - score(a.p));
  const rows = all
    .slice(0, 5)
    .map((x, i) => `<li class="${x.t.name === mgr.team ? "mine" : ""}">${i + 1}. ${x.p.name} <small>${mgrShort(x.t.name)}</small><b>${show(x.p)}</b></li>`);
  return `<div><h4>${title}</h4><ol>${rows.join("") || "<li>-</li>"}</ol></div>`;
}

MGR_TABS.rank = (mgr) => {
  const S = mgr.season;
  const st = mgrStandings(mgr);
  const played = st.some((t) => t.w + t.l > 0);
  const boss = (name) => {
    const t = mgrTeamOf(mgr, name);
    return `<small> ${t.mgrName}${mgr.rivalTeam === name && mgr.legacy && t.mgrName === mgr.legacy.rivalName ? " ⚔️" : ""}</small>`;
  };
  let html = "";
  if (!played) {
    // 개막 전: 전문가 예상
    const order = [...MGR_KBO].sort((a, b) => S.projRank[a] - S.projRank[b]);
    html += `<h3>${mgr.year} 전문가 예상 순위</h3><table class="standings"><tr><th>예상</th><th>구단</th><th>단장 성향</th></tr>${order
      .map(
        (n) =>
          `<tr class="${n === mgr.team ? "mine" : ""}${S.projRank[n] <= 5 ? " in" : ""}"><td>${S.projRank[n]}</td><td>${n}${boss(n)}</td><td>${MGR_GM_TYPES[mgrTeamOf(mgr, n).gm].name}</td></tr>`,
      )
      .join("")}</table>`;
    return html + (mgr.rivalTeam ? `<p class="small">⚔️ 는 선수 시절 라이벌이 이끄는 구단이에요.</p>` : "");
  }
  html += `<h3>${mgr.year} 정규시즌 순위</h3><div class="mgr-scroll"><table class="standings"><tr><th>#</th><th>구단</th><th>승</th><th>패</th><th>승률</th><th>차</th><th>최근 10</th><th>흐름</th></tr>`;
  for (const t of st) {
    const log = t.log.replace(/\?/g, "");
    const last = log.slice(-10);
    const w10 = (last.match(/W/g) || []).length;
    const run = mgrStreak(t.log);
    html += `<tr class="${t.name === mgr.team ? "mine" : ""}${t.rank <= 5 ? " in" : ""}"><td>${t.rank}</td><td class="name">${t.name}${boss(t.name)}</td><td>${t.w}</td><td>${t.l}</td><td>${fmtRate(t.pct)}</td><td>${t.gb || "-"}</td><td>${w10}승 ${last.length - w10}패</td><td>${
      run > 0 ? `${run}연승` : run < 0 ? `${-run}연패` : "-"
    }</td></tr>`;
  }
  html += `</table></div><p class="small">초록 줄이 그어진 5위까지 가을야구에 나가요.</p>`;
  if (S.post && S.post.log.length)
    html += `<h3>가을야구</h3><ul class="mgr-list">${mgrPostLines(mgr)
      .map((l) => `<li>${l}</li>`)
      .join("")}</ul>`;

  const games = Math.max(...st.map((t) => t.w + t.l));
  html += `<h3>개인 타이틀 경쟁</h3><div class="mgr-leaders">`;
  html += mgrTopFive(
    mgr,
    "타율",
    (p) => p.bat && p.line.PA >= games * 3.1,
    (p) => p.line.AVG,
    (p) => fmtRate(p.line.AVG),
  );
  html += mgrTopFive(
    mgr,
    "홈런",
    (p) => p.bat,
    (p) => p.line.HR,
    (p) => p.line.HR,
  );
  html += mgrTopFive(
    mgr,
    "타점",
    (p) => p.bat,
    (p) => p.line.RBI,
    (p) => p.line.RBI,
  );
  html += mgrTopFive(
    mgr,
    "도루",
    (p) => p.bat,
    (p) => p.line.SB,
    (p) => p.line.SB,
  );
  html += mgrTopFive(
    mgr,
    "평균자책",
    (p) => !p.bat && p.line.outs >= games * 3,
    (p) => -p.line.ERA,
    (p) => p.line.ERA.toFixed(2),
  );
  html += mgrTopFive(
    mgr,
    "다승",
    (p) => !p.bat,
    (p) => p.line.W,
    (p) => p.line.W,
  );
  html += mgrTopFive(
    mgr,
    "세이브",
    (p) => !p.bat,
    (p) => p.line.SV,
    (p) => p.line.SV,
  );
  html += mgrTopFive(
    mgr,
    "탈삼진",
    (p) => !p.bat,
    (p) => p.line.K,
    (p) => p.line.K,
  );
  return html + "</div>";
};

// ---------------------------------------------
// 4. 기록 탭: 구단별 타자·투수 기록 (다른 구단도 볼 수 있음)
// ---------------------------------------------
MGR_TABS.stats = (mgr) => {
  const name = mgrTeamOf(mgr, mgrView) ? mgrView : mgr.team || MGR_KBO[0];
  const team = mgrTeamOf(mgr, name);
  const own = name === mgr.team;
  let html = `<label class="mgr-pickteam">구단 <select data-chg="viewTeam">${MGR_KBO.map((n) => `<option${n === name ? " selected" : ""}>${n}</option>`).join("")}</select></label>`;
  html += `<p class="small">감독 ${team.mgrName} · 단장 성향 ${MGR_GM_TYPES[team.gm].name}${own ? "" : " · 다른 구단 선수의 능력은 스카우트가 본 범위로만 보여요"}</p>`;
  const bats = team.players.filter((p) => p.bat && p.line && p.line.PA).sort((a, b) => b.line.PA - a.line.PA);
  const pits = team.players.filter((p) => !p.bat && p.line && p.line.outs).sort((a, b) => b.line.outs - a.line.outs);
  const num = (th, f) => ({ th, td: (p) => f(p.line) });
  if (!bats.length && !pits.length) {
    const list = [...team.players].sort((a, b) => mgrOvr(b) - mgrOvr(a));
    return html + `<h3>선수단 <small>올해 기록은 개막 뒤에 쌓여요</small></h3>${mgrPlayerTable(mgr, team, list, own)}`;
  }
  html += `<h3>타자</h3>${mgrPlayerTable(mgr, team, bats, own, [
    num("경기", (l) => l.G),
    num("타석", (l) => l.PA),
    num("타점", (l) => l.RBI),
    num("볼넷", (l) => l.BB),
    num("삼진", (l) => l.K),
    num("도루", (l) => l.SB),
    num("출루율", (l) => fmtRate(l.OBP)),
    num("장타율", (l) => fmtRate(l.SLG)),
    num("OPS", (l) => fmtRate(l.OPS)),
    num("WAR", (l) => round(l.WAR, 1)),
  ])}`;
  html += `<h3>투수</h3>${mgrPlayerTable(mgr, team, pits, own, [
    num("경기", (l) => l.G),
    num("패", (l) => l.L),
    num("홀드", (l) => l.HLD),
    num("이닝", (l) => fmtInnings(l.outs)),
    num("볼넷", (l) => l.BB),
    num("탈삼진", (l) => l.K),
    num("피홈런", (l) => l.HR),
    num("WHIP", (l) => l.WHIP.toFixed(2)),
    num("WAR", (l) => round(l.WAR, 1)),
  ])}`;
  return html;
};

MGR_CHANGES.viewTeam = (mgr, d, v) => {
  mgrView = v;
  mgrPick = 0;
  return "view";
};

// ---------------------------------------------
// 5. 프런트 탭: 구단 사정, 비시즌 FA 시장 (단장에게 요청)
// ---------------------------------------------
MGR_TABS.front = (mgr) => {
  const my = mgrMy(mgr);
  if (!my) return mgrNoTeam();
  const S = mgr.season;
  const gm = MGR_GM_TYPES[my.gm];
  const pay = mgrPayroll(my);
  const con = mgr.contract;
  let html = mgrNoteHtml();
  html += `<ul class="mgr-list">
    <li>🏢 단장 성향: <b>${gm.name}</b>. ${gm.desc}</li>
    ${S.goal ? `<li>🎯 올해 목표: <b>${MGR_GOALS[S.goal].name}</b>. ${MGR_GOALS[S.goal].desc}.</li>` : ""}
    <li>📝 내 계약: ${con.years}년 중 ${con.left}년 남음, 연봉 ${fmtMoney(con.sal)}</li>
    <li>💰 선수단 연봉 (상위 40명, 외국인 제외): <b>${fmtMoney(pay)}</b> / 구단 예산 ${fmtMoney(my.budget)} <small>(${mgrCapYear(mgr)} 샐러리캡 ${fmtMoney(mgrCap(mgrCapYear(mgr)))})</small></li>
    <li>👥 선수단 ${my.players.length}명 <small>(시즌 시작 전에 ${MGR_RULES.squad}명으로 정리돼요)</small></li>
  </ul>`;
  html += mgrOwnerHtml(mgr, my); // manager-owner.js: 모기업·구단주·데이터실

  if (mgr.phase === "offseason" && S.off) {
    const left = S.off.req;
    html += `<h3>스토브리그 <small>단장에게 요청 ${left}번 남음</small></h3><p class="small">감독은 선수를 직접 사 올 수 없어요. 단장에게 요청하면 단장이 예산, 구단 방향, 감독에 대한 신뢰를 보고 정해요. 요청은 성사되든 안 되든 한 번으로 쳐요.</p>`;
    html += `<p><button class="mini" data-act="fund"${left && !S.off.fund ? "" : " disabled"}>💰 FA 자금 지원 요청</button> <small>${S.off.fund ? "올겨울은 요청했어요" : "모기업에 예산을 더 풀어 달라고 해요 (겨울에 한 번, 샐러리캡까지)"}</small></p>`;
    html += `<p class="small">🛡️ 보상선수·2차 드래프트 보호선수 명단은 '알림' 탭에서 직접 짤 수 있어요.</p>`;
    const due = my.players.filter((p) => p.faDue);
    if (due.length) {
      html += `<h4>우리 팀 FA 자격 선수</h4>${mgrPlayerTable(mgr, my, due, true, [
        { th: "요구 연봉", td: (p) => fmtMoney(mgrAskSalary(p)) },
        {
          th: "",
          td: (p) =>
            `<span class="mgr-btns"><button class="mini" data-act="keep" data-id="${p.id}"${left && !p.keepNo ? "" : " disabled"}>${p.keepNo ? "무산" : "잔류 요청"}</button><button class="mini secondary" data-act="sntOut" data-id="${p.id}"${left ? "" : " disabled"}>사인앤트레이드</button></span>`,
        },
      ])}<p class="small">요청하지 않으면 단장이 알아서 정해요. 못 잡으면 시장으로 나가요. '사인앤트레이드'는 일단 계약시킨 뒤 원하는 구단에 보내고 선수 한 명을 받아 와요.</p>`;
    }
    html += `<h4>FA 시장 <small>${mgr.fa.length}명</small></h4>`;
    if (!mgr.fa.length) html += `<p class="small">올겨울 시장에 나온 선수가 없어요.</p>`;
    else {
      const by = {};
      for (const f of mgr.fa) by[f.p.id] = f;
      html += mgrPlayerTable(
        mgr,
        { lineup: [], rot: [], setup: [], closer: 0 },
        mgr.fa.map((f) => f.p),
        false,
        [
          { th: "원소속", td: (p) => mgrShort(by[p.id].from) },
          { th: "요구 연봉", td: (p) => fmtMoney(mgrAskSalary(p)) },
          {
            th: "",
            td: (p) =>
              by[p.id].no
                ? `<button class="mini" disabled>무산</button>`
                : `<span class="mgr-btns"><button class="mini" data-act="fa" data-id="${p.id}"${left ? "" : " disabled"}>영입 요청</button><button class="mini secondary" data-act="sntIn" data-id="${p.id}"${left ? "" : " disabled"}>사인앤트레이드</button></span>`,
          },
        ],
      );
      html += `<p class="small">능력 62 이상인 선수를 데려오면 원소속 구단이 보호선수 20명 밖에서 보상선수 한 명을 데려가요. '사인앤트레이드'는 원소속 구단이 먼저 계약한 뒤 우리한테 보내는 방식이라 보상선수가 없고, 대신 상대가 보호 25명 밖에서 한 명을 데려가요. 나이 많거나 시장이 식은 FA일수록 잘 돼요.</p>`;
    }
    if (mgrDraft2Year(mgr)) {
      const out = mgrDraft2Exposed(mgr, my, S.off.d2p).slice(0, 8);
      html += `<h4>2차 드래프트 <small>올겨울 · 보호 ${MGR_DRAFT2.protect}명</small></h4><p class="small">시장이 닫히면 열려요. 지금 보호 명단 밖에 있는 우리 선수예요 (능력순).</p>`;
      html += out.length ? mgrPlayerTable(mgr, my, out, true, []) : `<p class="small">명단 밖 선수가 없어요.</p>`;
    }
  } else {
    html += `<p class="small">FA 시장과 신인 드래프트는 시즌이 끝난 뒤 비시즌에 열려요. 시즌 중 전력 보강은 올스타 휴식기 단장 면담에서 요청할 수 있어요.</p>`;
  }

  // 시즌 중 외국인 교체
  if (["camp", "season", "break"].includes(mgr.phase)) {
    const frn = my.players.filter((p) => p.frn);
    const why = mgrForeignWindow(mgr);
    html += `<h3>외국인 선수 <small>교체 ${S.fswap || 0}/${mgrFrnMax(S)}번 · 8월 15일 마감</small></h3>`;
    html += mgrPlayerTable(mgr, my, frn, true, [
      { th: "구분", td: (p) => (p.frn === 2 ? "아시아쿼터" : "외국인") },
      { th: "연봉", td: (p) => fmtMoney(p.sal) },
      {
        th: "",
        td: (p) =>
          `<button class="mini secondary" data-act="frnSwap" data-id="${p.id}"${why || (S.fask || []).includes(p.id) ? " disabled" : ""}>교체 요청</button>`,
        lead: true,
      },
    ]);
    html += `<p class="small">${why ? `🔒 ${why}` : "성적이 안 나오는 외국인 선수는 단장에게 교체를 요청할 수 있어요. 성적이 나쁠수록, 단장이 나를 믿을수록 잘 들어줘요. 한 선수는 시즌에 한 번만 요청할 수 있어요."}</p>`;
  }

  html += mgrClubHtml(mgr, my); // manager-club.js: 홈구장, 규정, 코치진, 해외파
  const rich = [...my.players].sort((a, b) => b.sal - a.sal).slice(0, 10);
  html += `<h3>연봉 상위 10명</h3>${mgrPlayerTable(mgr, my, rich, true, [
    { th: "연봉", td: (p) => fmtMoney(p.sal) },
    {
      th: "계약",
      td: (p) => (p.frn ? "1년" : p.fa ? `FA ${Math.max(1, p.yrs)}년` : MGR_RULES.faYears - p.svc > 0 ? `FA까지 ${MGR_RULES.faYears - p.svc}시즌` : "FA 자격"),
    },
  ])}`;
  return html;
};

MGR_ACTS.fa = (mgr, d) => {
  const r = mgrRequestFA(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "영입 성사" : "요청 무산", text: r.text, tone: r.ok ? "good" : "bad" };
};
MGR_ACTS.sntIn = (mgr, d) => {
  const r = mgrSignTradeIn(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "사인앤트레이드 성사" : "요청 무산", text: r.text, tone: r.ok ? "good" : "bad" };
};
MGR_ACTS.sntOut = (mgr, d) => {
  const r = mgrSignTradeOut(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "사인앤트레이드 성사" : "요청 무산", text: r.text, tone: r.ok ? "good" : "bad" };
};
MGR_ACTS.fund = (mgr) => {
  const r = mgrRequestFunds(mgr);
  mgrNote = { title: r.ok ? "자금 지원 승인" : "요청 무산", text: r.text, tone: r.ok ? "good" : "bad" };
};
MGR_ACTS.frnSwap = (mgr, d) => {
  const r = mgrRequestForeign(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "외국인 교체" : "요청 무산", text: r.text, tone: r.ok ? "good" : "bad" };
};
MGR_ACTS.keep = (mgr, d) => {
  const r = mgrRequestKeep(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "잔류 성사" : "요청 무산", text: r.text, tone: r.ok ? "good" : "bad" };
};

// ---------------------------------------------
// 6. 메일 탭, 커리어 탭
// ---------------------------------------------
MGR_TABS.mail = (mgr) => {
  if (!mgr.mails.length) return `<p class="empty">받은 메일이 없어요.</p>`;
  return mgr.mails.map((m) => `<div class="mgr-mail"><b>${m.t}</b><small>${m.w}</small>${m.b ? `<p>${m.b.replace(/\n/g, "<br>")}</p>` : ""}</div>`).join("");
};

const MGR_TRAIT_NAMES = { youth: "육성", bond: "선수 신뢰", data: "분석", fire: "승부사" };

MGR_TABS.career = (mgr) => {
  const c = mgr.career;
  const L = mgr.legacy;
  const pct = c.w + c.l ? fmtRate(c.w / (c.w + c.l)) : "-";
  let html = `<h3>${mgr.name} 감독</h3>`;
  html += `<p class="small">${L ? `선수 출신 (인생 2막) · ${mgrLegacyText(L)}` : MGR_BACKGROUNDS[mgr.bg].name}</p>`;
  const traits = Object.keys(mgr.traits)
    .filter((k) => MGR_TRAIT_NAMES[k])
    .map((k) => `<span>${MGR_TRAIT_NAMES[k]} ${mgr.traits[k]}</span>`);
  if (traits.length) html += `<p class="chips">코치 시절에 쌓은 것: ${traits.join("")}</p>`;
  html += `<ul class="mgr-list">
    <li>통산 <b>${c.seasons}시즌 ${c.w}승 ${c.l}패</b> (승률 ${pct})</li>
    <li>🏆 한국시리즈 우승 ${c.titles}번 · 가을야구 ${c.post}번 · 경질 ${c.fired}번</li>
    <li>💰 감독으로 번 돈 ${fmtMoney(c.earn || 0)}</li>
  </ul>`;
  if (c.awards.length) html += `<p class="chips awards">${c.awards.map((a) => `<span>${a}</span>`).join("")}</p>`;
  if (mgr.history.length) {
    html += `<h3>시즌별 기록</h3><div class="mgr-scroll"><table><tr><th>연도</th><th>구단</th><th>승</th><th>패</th><th>순위</th><th>결과</th><th>구단 목표</th></tr>${mgr.history
      .map(
        (h) =>
          `<tr><td>${h.year}</td><td>${h.team ? mgrShort(h.team) : "-"}</td><td>${h.team ? h.w : "-"}</td><td>${h.team ? h.l : "-"}</td><td>${h.rank || "-"}</td><td>${h.result}</td><td>${h.goal ? `${h.goal} ${h.met ? "✅" : "❌"}` : "-"}</td></tr>`,
      )
      .join("")}</table></div>`;
  } else html += `<p class="small">아직 치른 시즌이 없어요.</p>`;
  html += mgrNatCareerHtml(mgr); // manager-korea.js
  const hall = mgrLoadHall();
  if (hall.length) {
    html += `<h3>감독 명예의 전당 <small>은퇴한 감독들</small></h3><div class="mgr-scroll"><table><tr><th>이름</th><th>시즌</th><th>승</th><th>패</th><th>우승</th><th>가을야구</th><th>은퇴</th></tr>${hall
      .map((e) => `<tr><td>${e.name}</td><td>${e.seasons}</td><td>${e.w}</td><td>${e.l}</td><td>${e.titles}</td><td>${e.post}</td><td>${e.to}년</td></tr>`)
      .join("")}</table></div>`;
  }
  return html;
};
