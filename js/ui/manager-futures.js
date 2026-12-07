// =============================================
// manager-futures.js : 육성 탭 퓨처스리그 칸 (순위표, 우리 2군 라인업·로테이션, 기록 순위, 울산 웨일즈)
// 엔진은 js/manager/futures.js
// =============================================

// 북부·남부 순위표 하나
function mgrFutStdHtml(mgr, lg) {
  const rows = mgrFutTable(mgr, lg)
    .map(
      (t) =>
        `<tr class="${t.k === mgr.team ? "mine" : ""}${t.rank <= 2 ? " in" : ""}"><td>${t.rank}</td><td class="name">${mgrFutName(t.k)}</td><td>${t.w}</td><td>${t.l}</td><td>${t.t}</td><td>${fmtRate(t.pct)}</td><td>${t.gb || "-"}</td></tr>`,
    )
    .join("");
  return `<div><h4>${lg}리그</h4><table class="standings"><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>무</th><th>승률</th><th>차</th></tr>${rows}</table></div>`;
}

// 리그 기록 순위 (12팀 전체 5위까지)
function mgrFutTopHtml(mgr, t) {
  const rows = mgrFutLeaders(mgr, t, null, 5).map(
    (x, i) =>
      `<li class="${mgrFutMine(mgr, x.p) ? "mine" : ""}">${i + 1}. ${x.p.name} <small>${mgrFutShort(x.k)}${x.k === "상무" && mgrFutOwner(mgr, x.p) ? `·${mgrFutOwner(mgr, x.p)}` : ""}</small><b>${t.fmt(x.v)}</b></li>`,
  );
  return `<div><h4>${t.name.replace("왕", "")}</h4><ol>${rows.join("") || "<li>-</li>"}</ol></div>`;
}

// 2군 선수 상태 (재활·조정)
const mgrFutState = (p) => (p.rehab ? `<span class="bad">🩹 재활</span>` : p.adj ? "🔧 조정" : "");

function mgrFutPinBtn(mgr, p, kind) {
  const on = mgr.fut.pin[kind].includes(p.id);
  return `<button class="mini ${on ? "" : "secondary"}" data-act="futPin" data-id="${p.id}" data-k="${kind}" title="퓨처스 감독이 바꾸지 못하게 고정">${on ? "📌 고정" : "고정"}</button>`;
}

// 퓨처스 기록 칸 (올해)
const mgrFutCol = (th, f) => ({ th, td: (p) => (p.fline && (p.bat ? p.fline.PA : p.fline.outs) ? f(p.fline) : "-") });

function mgrFutHtml(mgr, my) {
  const F = mgr.fut;
  if (!F) return "";
  const me = mgrFutRankOf(mgr, my.name);
  const played = MGR_FUT_KEYS.some((k) => F.std[k].w + F.std[k].l + F.std[k].t);
  let html = `<h3>퓨처스리그 <small>${mgrFutName(my.name)} · ${mgrFutLg(my.name)}리그${played ? ` ${me.rank}위` : ""}</small></h3>`;
  html += `<p class="small">2군은 퓨처스 감독(2군 코치진)이 알아서 돌려요. 주전·선발을 📌 고정하면 그 선수는 꼭 뛰어요. 12팀이 북부·남부로 나눠 한 달 20경기씩 120경기를 치르고, 리그별 1·2위가 챔피언결정전에 나가요.</p>`;
  const sel = (name, defs, cur) =>
    `<select data-chg="${name}">${Object.keys(defs)
      .map((k) => `<option value="${k}"${cur === k ? " selected" : ""}>${defs[k].name}</option>`)
      .join("")}</select>`;
  html += `<div class="mgr-fut-set"><label>2군 운영 방침 ${sel("futMode", MGR_FUT_MODES, F.mode)}</label><small>${MGR_FUT_MODES[F.mode].desc}</small><label>부상 복귀 ${sel(
    "futRehab",
    MGR_FUT_REHAB,
    F.rehab,
  )}</label><small>${MGR_FUT_REHAB[F.rehab].desc}</small></div>`;

  // 순위표
  html += `<div class="mgr-fut-std">${mgrFutStdHtml(mgr, "북부")}${mgrFutStdHtml(mgr, "남부")}</div>`;
  if (F.star)
    html += `<p class="small">⭐ 퓨처스 올스타전: ${F.star.win} 올스타 ${F.star.ws}:${F.star.ls} 승리${F.star.mvp ? `, MVP ${F.star.mvp}` : ""}${F.star.mine.length ? ` · 우리 팀 ${F.star.mine.join(", ")}` : ""}</p>`;
  if (F.champ) {
    const c = F.champ;
    html += `<p class="small">🏆 챔피언결정전: 준결승 ${c.semi.map((g) => `${mgrFutShort(g.w)} ${g.ws}:${g.ls} ${mgrFutShort(g.l)}`).join(", ")} → 결승 <b>${mgrFutName(c.fin.w)}</b> ${c.fin.ws}:${c.fin.ls} ${mgrFutShort(c.fin.l)}${c.mvp ? ` (MVP ${c.mvp})` : ""}</p>`;
  }
  if (F.titles.length)
    html += `<p class="small">🏅 ${mgr.year} 타이틀: ${F.titles.map((t) => `${t.lg} ${t.name} ${t.pn}(${mgrFutShort(t.k)}) ${t.v}`).join(" · ")}</p>`;

  // 우리 2군
  const o = mgrFutOrder(mgr, my.name);
  html += `<h4>우리 2군 타선 <small>위에서 9명이 주전</small></h4>`;
  html += mgrPlayerTable(mgr, my, o.bats.slice(0, 13), true, [
    { th: "", td: (p) => mgrFutPinBtn(mgr, p, "bat"), lead: true },
    { th: "역할", td: (p) => `${o.bats.indexOf(p) < 9 ? "주전" : "백업"} ${mgrFutState(p)}` },
    mgrFutCol("경기", (l) => l.G),
    mgrFutCol("타율", (l) => fmtRate(l.AVG)),
    mgrFutCol("홈런", (l) => l.HR),
    mgrFutCol("타점", (l) => l.RBI),
    mgrFutCol("OPS", (l) => fmtRate(l.OPS)),
  ]);
  html += `<h4>우리 2군 마운드 <small>선발 5명 + 불펜</small></h4>`;
  html += mgrPlayerTable(mgr, my, [...o.sps, ...o.pen.slice(0, 7)], true, [
    { th: "", td: (p) => mgrFutPinBtn(mgr, p, "sp"), lead: true },
    { th: "보직", td: (p) => `${o.sps.includes(p) ? "선발" : o.pen[0] === p ? "마무리" : "불펜"} ${mgrFutState(p)}` },
    mgrFutCol("경기", (l) => l.G),
    mgrFutCol("승패", (l) => `${l.W}-${l.L}`),
    mgrFutCol("이닝", (l) => fmtInnings(l.outs)),
    mgrFutCol("평균자책", (l) => l.ERA.toFixed(2)),
    mgrFutCol("WHIP", (l) => l.WHIP.toFixed(2)),
  ]);
  html += `<p class="small">🩹 재활: 부상에서 막 돌아와 퓨처스 실전 중 · 🔧 조정: 1군에서 부진해서 내려온 선수. 2군에서 잘 치면(잘 던지면) 감을 잡고 컨디션이 올라와요.</p>`;

  // 기록 순위
  if (played)
    html += `<h4>퓨처스 기록 순위 <small>12팀 전체</small></h4><div class="mgr-leaders">${MGR_FUT_TITLES.map((t) => mgrFutTopHtml(mgr, t)).join("")}</div>`;

  // 울산 웨일즈
  const ul = F.ulsan
    .filter((p) => !p.frn)
    .sort((a, b) => (b.fline ? b.fline.WAR : -9) - (a.fline ? a.fline.WAR : -9) || mgrOvr(b) - mgrOvr(a))
    .slice(0, 8);
  html += `<h4>울산 웨일즈 눈여겨볼 선수 <small>올해 영입 ${F.picks}/${MGR_FUT_PICKS}명</small></h4>`;
  html += `<div class="mgr-scroll"><table class="mgr-table"><tr><th>이름</th><th></th><th>자리</th><th>나이</th><th>능력</th><th>퓨처스</th></tr>${ul
    .map(
      (p) =>
        `<tr><td class="name">${p.name}</td><td><button class="mini" data-act="ulsan" data-id="${p.id}">영입</button></td><td>${mgrPos(p)}</td><td>${p.age}</td><td><b>${mgrSeen(mgr, p, false)}</b></td><td>${
          p.fline && (p.bat ? p.fline.PA : p.fline.outs) ? mgrFutLineText(p.bat, p.fline) : "-"
        }</td></tr>`,
    )
    .join("")}</table></div>`;
  html += `<p class="small">울산은 방출·미지명 선수들이 재기를 노리는 시민구단이에요. 트레이드 마감(7월 말) 전과 비시즌에 데려올 수 있어요. 데려오면 2군에서 시작해요.</p>`;

  // 역대 우승
  if (F.hist.length)
    html += `<p class="small">📜 역대 퓨처스 우승: ${F.hist
      .slice(-6)
      .reverse()
      .map((h) => `${h.y} ${mgrFutShort(h.champ)}`)
      .join(" · ")}</p>`;
  return html;
}

MGR_CHANGES.futMode = (mgr, d, v) => {
  if (MGR_FUT_MODES[v]) mgr.fut.mode = v;
};
MGR_CHANGES.futRehab = (mgr, d, v) => {
  if (MGR_FUT_REHAB[v]) mgr.fut.rehab = v;
};
MGR_ACTS.futPin = (mgr, d) => {
  const err = mgrFutPin(mgr, Number(d.id), d.k);
  if (err) mgrNote = { title: "고정할 수 없어요", text: err, tone: "bad" };
};
MGR_ACTS.ulsan = (mgr, d) => {
  const my = mgrMy(mgr);
  const p = mgr.fut.ulsan.find((x) => x.id === Number(d.id));
  const cut = my && p && my.players.length >= MGR_RULES.squad ? mgrUlsanCut(mgr, my, p) : null;
  if (cut && !d.sure) {
    askConfirm({
      title: `${p.name} 영입`,
      text: `선수단 ${MGR_RULES.squad}명이 꽉 차서 2군 ${mgrPos(cut)} ${cut.name}(만 ${cut.age}세)${josaOf(cut.name, "을")} 방출해야 해요. 그래도 데려올까요?`,
      ok: "영입하기",
    }).then((ok) => {
      if (ok && mgrCur) mgrAfterAct(MGR_ACTS.ulsan(mgrCur, { ...d, sure: "1" }));
    });
    return "stop";
  }
  const r = mgrUlsanSign(mgr, Number(d.id));
  mgrNote = { title: r.ok ? "울산 선수 영입" : "영입할 수 없어요", text: r.text, tone: r.ok ? "good" : "bad" };
};
MGR_ACTS.milLock = (mgr, d) => mgrMilLock(mgr, Number(d.id));
MGR_ACTS.ofTrain = (mgr, d) => mgrOfTrainSet(mgr, Number(d.id), d.to); // outfield.js
