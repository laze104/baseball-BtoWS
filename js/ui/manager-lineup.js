// =============================================
// manager-lineup.js : 감독 화면의 라인업 탭
// 안쪽 탭 3개: 타자(선발 9명 · 벤치) / 투수(선발 로테이션 · 불펜) / 운영 성향
// 자리 바꾸기는 두 가지: 줄을 끌어서 다른 줄 위에 놓기, 이름을 누르고 바꿀 선수 누르기 (둘 다 roster.js mgrSwapSpots)
// 줄마다 data-spot 에 자리 이름이 있음 ("L:타순 칸", "B:선수 id", "R:선발 순서", "P:선수 id")
// =============================================

let mgrLineTab = "bat"; // 보고 있는 안쪽 탭 (bat / pit / tact)
let mgrSpot = ""; // 이름을 눌러서 골라 둔 자리 (다음에 누르는 자리와 맞바꿈)

// ---------------------------------------------
// 1. 줄 하나 그리기
// ---------------------------------------------

// 타자 성적 한 줄 (타율·출루율·장타율·OPS·홈런). 개막 전이라 올해 기록이 없으면 작년 것
const fmtWar = (v) => (v === undefined || v === null ? "-" : Number(v).toFixed(1));

function mgrSlotLine(p) {
  const l = p.line && p.line.PA ? p.line : null;
  const h = l || p.hist[p.hist.length - 1];
  if (!h || !h.PA) return "";
  const os = h.OBP !== undefined ? ` · 출루 ${fmtRate(h.OBP)} · 장타 ${fmtRate(h.SLG)}` : ""; // 예전 저장의 지난 기록엔 출루·장타가 없음
  return `<span class="line">${l ? "" : "작년 "}타율 ${fmtRate(h.AVG)}${os} · OPS ${fmtRate(h.OPS)} · ${h.HR}홈런 · ${h.SB || 0}도루 · WAR ${fmtWar(h.WAR)}</span>`;
}

// 투수 성적 한 줄 (승패·ERA·WHIP·홀드·세이브). pen: 불펜이면 홀드·세이브가 0이어도 보여 줌
function mgrPitSlotLine(p, pen) {
  const l = p.line && p.line.outs ? p.line : null;
  const h = l || p.hist[p.hist.length - 1];
  if (!h || !h.outs) return "";
  const bits = [`${h.W}승 ${h.L}패`, `ERA ${h.ERA.toFixed(2)}`];
  if (h.WHIP !== undefined) bits.push(`WHIP ${h.WHIP.toFixed(2)}`); // 예전 저장의 지난 시즌 기록에는 WHIP·홀드가 없음
  if (h.HLD !== undefined && (pen || h.HLD)) bits.push(`${h.HLD}홀드`);
  if (pen || h.SV) bits.push(`${h.SV}세이브`);
  bits.push(`WAR ${fmtWar(h.WAR)}`);
  return `<span class="line">${l ? "" : "작년 "}${bits.join(" · ")}</span>`;
}

// 끌어 옮길 수 있는 줄. cls: 줄 모양(lu 타순 / rot 선발 / role 보직), head: 이름 앞 칸, tail: 이름 뒤 칸, sub: 아랫줄
function mgrSpotRow(spot, cls, p, head, tail, sub) {
  const flags = [];
  if (p) {
    if (p.il) flags.push("🚑 부상");
    else if (!mgrCanPlay(p)) flags.push("2군");
    else if (p.inj > 0) flags.push("🩹 잔부상");
    if (!p.bat && p.fat >= 55) flags.push("지침");
    if (p.rest) flags.push("쉬는 중");
  }
  const who = p
    ? `${mgrCur ? mgrFaceImg(p, mgrMy(mgrCur)) : ""}${p.name} <small>${[mgrPos(p), mgrOvr(p), ...flags].join(" · ")}</small>`
    : `<small>비어 있음</small>`;
  return `<div class="spot ${cls}${mgrSpot === spot ? " picked" : ""}" data-spot="${spot}"><span class="grip" title="끌어서 옮기기">⠿</span>${head}<span class="who" data-act="spot" data-s="${spot}">${who}</span>${tail}${
    sub ? `<small class="sub">${sub}</small>` : ""
  }</div>`;
}

// 보직 고르는 칸
const mgrRoleSelect = (chg, id, roles, cur) =>
  `<select data-chg="${chg}" data-id="${id}">${Object.keys(roles)
    .map((k) => `<option value="${k}"${k === cur ? " selected" : ""}>${roles[k].name}</option>`)
    .join("")}</select>`;

// 보직 설명 (칸 아래 작은 글)
const mgrRoleGuide = (roles) =>
  `<p class="small guide">${Object.keys(roles)
    .map((k) => `<b>${roles[k].name}</b> ${roles[k].desc}`)
    .join(" · ")}</p>`;

// ---------------------------------------------
// 2. 안쪽 탭 내용
// ---------------------------------------------

// 타자: 선발 9명 | 벤치
function mgrLineupBat(my) {
  const spots = [...new Set(MGR_FIELD)];
  let left = "";
  my.lineup.forEach((s, i) => {
    const p = mgrFind(my, s.id);
    const posOpts = spots.map((x) => `<option${x === s.pos ? " selected" : ""}>${x}</option>`).join("");
    const off = p && s.pos !== "지명타자" && !mgrSamePos(p, s.pos) ? `<span class="warn">원래 ${mgrPos(p)}</span>` : "";
    const sub = [p ? mgrSlotLine(p) : "", off].filter(Boolean).join(" ");
    left += mgrSpotRow(`L:${i}`, "lu", p, `<b>${i + 1}</b><select data-chg="slotPos" data-i="${i}">${posOpts}</select>`, "", sub);
  });
  const bench = mgrBench(my).sort((a, b) => mgrOvr(b) - mgrOvr(a));
  const right = bench
    .map((p) => mgrSpotRow(`B:${p.id}`, "role", p, "", mgrRoleSelect("benchRole", p.id, MGR_BENCH_ROLES, mgrRoleKey(my, p)), mgrSlotLine(p)))
    .join("");
  return `<div class="mgr-two">
    <div><h3>선발 <small>타순 · 수비 위치</small></h3><div class="mgr-lineup">${left}</div></div>
    <div><h3>벤치 <small>${bench.length}명</small></h3><div class="mgr-lineup">${right || `<p class="small">벤치에 타자가 없어요.</p>`}</div>
    ${mgrRoleGuide(MGR_BENCH_ROLES)}<p class="small">준주전을 두면 같은 자리 주전이 쉬는 날이 늘어요. 전문 대타·대수비·대주자 자리에 맞는 선수가 있으면 접전에서 조금 유리해요.</p></div>
  </div>`;
}

// 투수: 선발 로테이션 | 불펜
function mgrLineupPit(my) {
  let left = "";
  for (let i = 0; i < 5; i++) {
    const p = mgrFind(my, my.rot[i]);
    left += mgrSpotRow(`R:${i}`, "rot", p, `<b>${i + 1}선발</b>`, "", p ? mgrPitSlotLine(p, false) : "");
  }
  // 불펜은 보직 순서대로 (마무리 → 패전조), 같은 보직끼리는 능력 순
  const order = Object.keys(MGR_PEN_ROLES);
  const pen = my.players
    .filter((p) => !p.bat && mgrCanPlay(p) && !my.rot.includes(p.id))
    .map((p) => ({ p, key: mgrRoleKey(my, p) }))
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key) || mgrOvr(b.p, "불펜") - mgrOvr(a.p, "불펜"));
  const right = pen
    .map((x) => mgrSpotRow(`P:${x.p.id}`, "role", x.p, "", mgrRoleSelect("penRole", x.p.id, MGR_PEN_ROLES, x.key), mgrPitSlotLine(x.p, true)))
    .join("");
  const count = order.map((k) => `${MGR_PEN_ROLES[k].name} ${pen.filter((x) => x.key === k).length}`).join(" · ");
  const noCloser = pen.length && !pen.some((x) => x.key === "closer") ? `<p class="small warn">마무리가 비어 있어요. 이대로 넘어가면 코치가 정해요.</p>` : "";
  return `<div class="mgr-two">
    <div><h3>선발 로테이션</h3><div class="mgr-lineup">${left}</div></div>
    <div><h3>불펜 <small>${pen.length}명</small></h3><p class="small">${count}</p>${noCloser}<div class="mgr-lineup">${right}</div>
    ${mgrRoleGuide(MGR_PEN_ROLES)}<p class="small">위쪽 보직일수록 중요한 순간에 던져서, 그 투수의 성적이 팀 승패에 더 크게 반영돼요.</p></div>
  </div>`;
}

// 운영 성향
function mgrLineupTact(my) {
  let html = "";
  for (const key of Object.keys(MGR_TACTICS)) {
    const t = MGR_TACTICS[key];
    html += `<div class="mgr-seg"><span>${t.name}</span>${t.opts.map((o, n) => `<button class="mini${my.tact[key] === n ? "" : " secondary"}" data-act="tact" data-k="${key}" data-n="${n}">${o}</button>`).join("")}</div><p class="small">${t.desc}</p>`;
  }
  return html;
}

MGR_TABS.lineup = (mgr) => {
  const my = mgrMy(mgr);
  if (!my) return mgrNoTeam();
  let html = mgrNoteHtml();
  const probs = mgrLineupProblems(mgr, my);
  if (probs.length) html += `<div class="mgr-note bad"><b>고칠 곳이 있어요</b>${probs.map((p) => `<p>${p}</p>`).join("")}</div>`;
  html += `<div class="mgr-row"><button data-act="coach">코치 추천 라인업</button><button class="secondary" data-act="auto">엔트리 자동 관리: ${mgr.auto ? "켜짐" : "꺼짐"}</button></div>`;
  html += `<p class="small">자동 관리를 켜 두면 달마다 코치진이 부상자 자리를 채우고 1군 인원을 맞춰요. 내가 짠 타순과 보직은 그대로 두고, 못 뛰는 선수 자리만 바꿔요.</p>`;
  const tabs = { bat: "타자", pit: "투수", tact: "운영 성향" };
  html += `<div class="mgr-sub">${Object.keys(tabs)
    .map((k) => `<button class="mini${mgrLineTab === k ? "" : " secondary"}" data-act="lineTab" data-v="${k}">${tabs[k]}</button>`)
    .join("")}</div>`;
  if (mgrLineTab === "tact") return html + mgrLineupTact(my);
  html += mgrSpot
    ? `<p class="small hint on">바꿀 선수를 눌러 주세요. 같은 선수를 다시 누르면 취소돼요.</p>`
    : `<p class="small hint">⠿ 손잡이를 끌어서 다른 선수 위에 놓으면 자리가 바뀌어요. 이름을 누른 다음 바꿀 선수를 눌러도 돼요.</p>`;
  return html + (mgrLineTab === "pit" ? mgrLineupPit(my) : mgrLineupBat(my));
};

// ---------------------------------------------
// 3. 버튼·고르는 칸
// ---------------------------------------------
MGR_ACTS.lineTab = (mgr, d) => {
  mgrLineTab = d.v;
  mgrSpot = "";
  return "view";
};
MGR_ACTS.coach = (mgr) => {
  mgrSpot = "";
  const my = mgrMy(mgr);
  // 1군이 넘치면 코치 추천이 말소까지 해 줌 (안내 문구가 '코치 추천'을 누르라고 해서)
  const moved = [];
  if (my && mgrActive(my).length > mgrActiveLimit(mgr)) moved.push(...mgrAutoRoster(mgr, my));
  // 타자나 투수가 모자라서 못 짜면 2군에서 올림 (꽉 찼으면 남는 쪽 말소)
  if (my && ["camp", "season", "break", "post"].includes(mgr.phase)) moved.push(...mgrCoachMix(mgr, my));
  mgrCoachLineup(my);
  const more = moved.length ? ` 엔트리도 손봤어요: ${moved.join(", ")}.` : "";
  mgrNote = { title: "코치 추천 라인업", text: `코치진이 지금 1군 선수로 타순, 투수 보직, 벤치 역할을 새로 짰어요.${more}`, tone: "" };
};
MGR_ACTS.auto = (mgr) => {
  mgr.auto = !mgr.auto;
};
MGR_ACTS.tact = (mgr, d) => {
  mgrMy(mgr).tact[d.k] = Number(d.n);
};

// 이름 누르기: 처음 누르면 고르고, 다른 자리를 누르면 둘을 맞바꿈
MGR_ACTS.spot = (mgr, d) => {
  if (!mgrSpot || mgrSpot === d.s) {
    mgrSpot = mgrSpot ? "" : d.s;
    return "view";
  }
  const from = mgrSpot;
  mgrSpot = "";
  return MGR_ACTS.swap(mgr, { a: from, b: d.s });
};
// 두 자리 맞바꾸기 (끌어다 놓았을 때도 이걸 부름). 못 바꾸는 조합이면 화면만 다시 그림
MGR_ACTS.swap = (mgr, d) => {
  mgrSpot = "";
  if (!mgrSwapSpots(mgrMy(mgr), d.a, d.b)) return "view";
};

// 수비 위치를 바꿈. 그 자리에 있던 선수와 위치를 맞바꿈
MGR_CHANGES.slotPos = (mgr, d, v) => {
  const lu = mgrMy(mgr).lineup;
  const i = Number(d.i);
  const old = lu[i].pos;
  const need = MGR_FIELD.filter((x) => x === v).length;
  const others = lu.filter((s, k) => k !== i && s.pos === v);
  if (others.length >= need) others[0].pos = old;
  lu[i].pos = v;
};
MGR_CHANGES.penRole = (mgr, d, v) => {
  mgrSetPenRole(mgrMy(mgr), Number(d.id), v);
};
MGR_CHANGES.benchRole = (mgr, d, v) => {
  mgrSetBenchRole(mgrMy(mgr), Number(d.id), v);
};

// ---------------------------------------------
// 4. 끌어서 옮기기 (마우스·손가락 공통, pointer 이벤트)
// 손가락은 ⠿ 손잡이를 잡아야 시작함 (줄 전체를 잡게 하면 화면 스크롤이 안 됨). 마우스는 줄 아무 데나 잡아도 됨
// ---------------------------------------------
let mgrDrag = null; // 끄는 중인 것 { spot, row, x, y, pid, ghost, over, cy }
let mgrDragEnd = false; // 방금 끌기가 끝났는지 (놓자마자 따라오는 click 한 번을 무시하려고)

const mgrSpotKind = (spot) => (spot[0] === "L" || spot[0] === "B" ? "bat" : "pit");

function mgrDragStop() {
  const d = mgrDrag;
  mgrDrag = null;
  if (!d || !d.ghost) return;
  d.ghost.remove();
  d.row.classList.remove("dragging");
  if (d.over) d.over.classList.remove("drop");
  mgrMain.classList.remove("drag-on");
  mgrDragEnd = true;
  setTimeout(() => (mgrDragEnd = false), 0);
}

// 끄는 동안 화면 위아래 끝에 가까우면 스크롤
function mgrDragScroll() {
  const d = mgrDrag;
  if (!d || !d.ghost) return;
  if (d.cy < 70) window.scrollBy(0, -12);
  else if (d.cy > window.innerHeight - 70) window.scrollBy(0, 12);
  requestAnimationFrame(mgrDragScroll);
}

mgrMain.addEventListener("pointerdown", (event) => {
  if (mgrTab !== "lineup" || event.button > 0) return;
  const row = event.target.closest(".spot[data-spot]");
  if (!row) return;
  const grip = event.target.closest(".grip");
  if (!grip && (event.pointerType !== "mouse" || event.target.closest("select, button"))) return;
  mgrDrag = { spot: row.dataset.spot, row, x: event.clientX, y: event.clientY, pid: event.pointerId, ghost: null, over: null, cy: event.clientY };
});

document.addEventListener("pointermove", (event) => {
  const d = mgrDrag;
  if (!d || event.pointerId !== d.pid) return;
  if (!d.ghost) {
    if (Math.hypot(event.clientX - d.x, event.clientY - d.y) < 6) return; // 살짝 움직인 건 그냥 누른 것
    d.ghost = document.createElement("div");
    d.ghost.className = "mgr-ghost";
    d.ghost.textContent = d.row.querySelector(".who").textContent;
    document.body.appendChild(d.ghost);
    d.row.classList.add("dragging");
    mgrMain.classList.add("drag-on");
    requestAnimationFrame(mgrDragScroll);
  }
  event.preventDefault();
  d.cy = event.clientY;
  d.ghost.style.transform = `translate(${event.clientX + 10}px, ${event.clientY - 16}px)`;
  // 지금 손가락 아래에 있는 줄 (타자는 타자끼리, 투수는 투수끼리만)
  const el = document.elementFromPoint(event.clientX, event.clientY);
  let over = el && el.closest(".spot[data-spot]");
  if (over && (over === d.row || mgrSpotKind(over.dataset.spot) !== mgrSpotKind(d.spot))) over = null;
  if (over !== d.over) {
    if (d.over) d.over.classList.remove("drop");
    if (over) over.classList.add("drop");
    d.over = over;
  }
});

document.addEventListener("pointerup", (event) => {
  const d = mgrDrag;
  if (!d || event.pointerId !== d.pid) return;
  const to = d.ghost && d.over ? d.over.dataset.spot : "";
  mgrDragStop();
  if (to && mgrCur) mgrAfterAct(MGR_ACTS.swap(mgrCur, { a: d.spot, b: to }));
});
document.addEventListener("pointercancel", mgrDragStop);
// 마우스로 끄는 동안 글자가 선택되지 않게
document.addEventListener("selectstart", (event) => {
  if (mgrDrag) event.preventDefault();
});

// 끌고 난 직후의 click 은 버림 (놓은 자리의 이름이 눌린 걸로 처리되지 않게)
mgrMain.addEventListener(
  "click",
  (event) => {
    if (mgrDragEnd) {
      event.stopPropagation();
      event.preventDefault();
    }
  },
  true,
);
