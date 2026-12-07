// =============================================
// manager-view.js : 감독 화면 뼈대 (머리글, 탭 바꾸기, 진행 탭, 버튼 누름 처리)
// 탭 내용은 manager-tabs.js, 감독 만들기 화면은 manager-start.js
// 화면은 전부 글(html)로 다시 그림. 버튼에는 data-act 를 달고, 누르면 MGR_ACTS 에서 같은 이름을 찾아 실행함
// =============================================

const mgrScreen = $("manager-screen");
const mgrMain = $("mgr-main");

let mgrCur = null; // 지금 플레이 중인 감독
let mgrTab = "go"; // 보고 있는 탭
let mgrNote = null; // 방금 한 일의 결과 { title, text, tone }. 다음에 화면 그릴 때 한 번만 보여 줌
let mgrPick = 0; // 선수단·기록 탭에서 펼쳐 본 선수 id
let mgrView = ""; // 기록 탭에서 보고 있는 구단

const MGR_TABS = {}; // 탭 이름 → 화면 글을 만드는 함수 (manager-tabs.js 에서 채움)
const MGR_ACTS = {}; // 버튼 이름 → 할 일. "stop" 을 돌려주면 저장·다시 그리기를 안 하고, "view" 면 저장 없이 다시 그리기만 함
const MGR_CHANGES = {}; // 고르는 칸(select) 이름 → 할 일

// ---------------------------------------------
// 1. 화면 켜고 끄기
// ---------------------------------------------

// 감독 화면 보여 주기. 저장된 감독이 없으면 false
function showManager(mgr) {
  if (mgr) mgrCur = mgr;
  if (!mgrCur) mgrCur = mgrLoad();
  if (!mgrCur) return false;
  saveJSON(MGR_MODE_KEY, "manager");
  createScreen.hidden = true;
  playerScreen.hidden = true;
  retiredScreen.hidden = true;
  $("mgr-create-screen").hidden = true;
  mgrScreen.hidden = false;
  mgrSave(mgrCur);
  renderManager();
  mgrChalCard(mgrCur);
  return true;
}

// 선수 모드로 돌아가기 (감독 저장은 그대로 둠)
function mgrLeave() {
  saveJSON(MGR_MODE_KEY, "player");
  mgrScreen.hidden = true;
  $("mgr-create-screen").hidden = true;
  const saved = loadPlayer();
  if (saved) showPlayer(saved);
  else {
    renderDeckPicker();
    createScreen.hidden = false;
  }
  mgrStartButtons(); // manager-start.js: '감독 이어하기' 버튼 보이기
}

function renderManager() {
  const mgr = mgrCur;
  mgrHeader(mgr);
  for (const b of document.querySelectorAll("#mgr-tabs button")) {
    b.classList.toggle("active", b.dataset.tab === mgrTab);
    if (b.dataset.tab === "go") b.textContent = mgr.queue.length ? `진행 (${mgr.queue.length})` : "진행";
    if (b.dataset.tab === "alert") {
      const n = mgrAlertCount(mgr); // manager-alerts.js
      b.textContent = n ? `알림 (${n})` : "알림";
    }
  }
  mgrMain.innerHTML = MGR_TABS[mgrTab](mgr);
  mgrPaintParks(mgrMain); // 홈구장 그림 (pixel-park.js)
  mgrPaintReplays(mgrMain); // 비디오 판독 리플레이 (manager-replay.js)
  mgrAliasDom($("mgr-header")); // 팔려서 바뀐 구단 이름 (owner.js)
  mgrAliasDom(mgrMain);
}

// 화면 글자만 새 이름으로 (속성값·저장은 그대로)
function mgrAliasDom(root) {
  if (!root || !Object.keys(mgrAliasMap).length) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = mgrAliasText(n.nodeValue);
    if (t !== n.nodeValue) n.nodeValue = t;
  }
}

// 도트 구장을 먼저 그려 두고, 3D 가 준비되면 덮음 (park3d.js). data-v: front(프런트) · live(경기 중 개입)
function mgrPaintParks(root) {
  for (const c of root.querySelectorAll("canvas.mgr-park")) {
    const team = MGR_KBO[Number(c.dataset.k)];
    try {
      pxParkCanvas(c, team, "KBO", c.dataset.v ? 6 : 3);
    } catch (e) {
      console.error("구장 그리기 실패 (pixel-park.js)", e);
    }
    if (c.dataset.v && typeof p3dPaint === "function") p3dPaint(c, team, c.dataset.v, c.dataset.b || "");
  }
}

// ---------------------------------------------
// 도트 얼굴 (avatar.js). 감독 모드 선수는 이름+번호로 얼굴이 정해짐 (저장 안 함)
// ---------------------------------------------
function mgrLook(mgr) {
  if (avValid(mgr.look)) return mgr.look; // 시작할 때 고른 얼굴
  const L = mgr.legacy;
  if (L && avValid(L.look)) return L.look; // 인생 2막: 선수 때 얼굴 그대로
  return avLook({ name: L ? L.name : mgr.name, school: L ? L.school : "" });
}
const mgrPlayerLook = (p) => avLook({ name: p.name, school: String(p.id), frn: p.frn });
// 선수 얼굴 img. team 없으면 출신 학교 색
const mgrFaceImg = (p, team, cls) => avImg(mgrPlayerLook(p), p.age, avUni(team ? team.name : p.sch || ""), cls);
const mgrBossImg = (mgr) => avImg(mgrLook(mgr), mgr.age, mgr.team ? avUni(mgr.team) : UNI_POOL[8], "big");

const mgrBar = (label, v) =>
  `<div class="mgr-bar"><span>${label}</span><i class="${v < 25 ? "low" : v >= 70 ? "high" : ""}" style="--v:${v}"></i><b>${v}</b></div>`;

function mgrHeader(mgr) {
  const my = mgrMy(mgr);
  let sub = "맡은 구단 없음";
  let bars = "";
  if (my) {
    const me = mgrStandings(mgr).find((t) => t.name === my.name);
    sub = `${my.name}${my.w + my.l ? ` · ${my.w}승 ${my.l}패 ${me.rank}위` : ""}<span>계약 ${mgr.contract.left}년 남음</span>`;
    bars = `<div class="mgr-bars">${mgrBar(`🏢 단장 신뢰 · ${mgrStage("trust", mgr.trust).name}`, mgr.trust)}${mgrBar(`📣 팬심 · ${mgrStage("fans", mgr.fans).name}`, mgr.fans)}</div>`;
  }
  $("mgr-header").innerHTML =
    `${mgrBossImg(mgr)}<h2>🧢 ${mgr.name} 감독 <small>만 ${mgr.age}세 · ${mgrWhen(mgr)}</small></h2><p class="stage">${sub}</p>${bars}`;
}

// 방금 한 일의 결과 상자 (한 번 보여 주고 지움)
function mgrNoteHtml() {
  if (!mgrNote) return "";
  const n = mgrNote;
  mgrNote = null;
  return `<div class="mgr-note ${n.tone || ""}"><b>${n.title}</b>${n.text ? `<p>${n.text}</p>` : ""}</div>`;
}

// ---------------------------------------------
// 2. 진행 탭: 결정할 일 → 진행 버튼 → 보고서
// ---------------------------------------------
// 진행 탭 맨 위 도전 시나리오 상자
function mgrChalHtml(mgr) {
  const c = mgr.chal;
  if (!c) return "";
  const C = MGR_CHAL[c.key];
  const e = c.end;
  const seasons = c.log
    .map(
      (s) => `${s.y} ${s.champ ? "🏆우승" : s.ks ? "준우승" : s.post ? `${s.rank}위·가을야구` : `${s.rank}위`}${c.key === "cap" && s.over ? " 💸캡 초과" : ""}`,
    )
    .join(" · ");
  if (!e)
    return `<div class="mgr-chal"><b>${C.icon} 도전 「${C.name}」 ${c.log.length + 1}/${C.years}시즌</b><p>목표: ${C.goal}${seasons ? `<br><small>${seasons}</small>` : ""}</p></div>`;
  return `<div class="mgr-chal done ${e.win ? "win" : "lose"}"><b>${C.icon} 도전 「${C.name}」 ${e.win ? "성공" : "실패"} · <span class="grade">${e.grade}</span> ${e.score}점</b><p>${e.why}${seasons ? `<br><small>${seasons}</small>` : ""}</p><button class="mini secondary" data-act="chalCopy">결과 복사</button></div>`;
}

MGR_ACTS.chalCopy = (mgr) => {
  const text = mgrChalShare(mgr);
  try {
    navigator.clipboard.writeText(text).catch(() => {});
    mgrNote = { title: "결과를 복사했어요", text, tone: "" };
  } catch {
    mgrNote = { title: "아래 문구를 길게 눌러 복사해 주세요", text, tone: "" };
  }
};

// 드래프트 카드 후보 얼굴 (draft-room.js 후보 목록 S.off.dc)
function mgrDraftFace(mgr, optId) {
  const O = mgr.season && mgr.season.off;
  if (!O || !O.dc || !/^p\d+$/.test(optId)) return "";
  const p = O.dc.find((x) => `p${x.id}` === optId);
  return p ? mgrFaceImg(p, null, "mid") : "";
}

MGR_TABS.go = (mgr) => {
  let html = mgrNoteHtml() + mgrChalHtml(mgr);
  for (const q of mgr.queue) {
    html += `<div class="mgr-ask k-${q.key}"><h3>${q.title}</h3>${q.key === "live" || q.key === "dpick" ? q.text : q.key === "natPick" ? mgrNatPickHtml(mgr, q) : `<p>${q.text}</p>`}${q.options
      .map(
        (o) =>
          `<button class="choice" data-act="pick" data-q="${q.id}" data-opt="${o.id}">${q.key === "dpick" ? mgrDraftFace(mgr, o.id) : ""}${o.label}${o.detail ? `<small>${o.detail}</small>` : ""}</button>`,
      )
      .join("")}</div>`;
  }
  if (mgr.phase === "retire") html += `<button data-act="retire" data-sure="1">은퇴하고 기록 남기기</button>`;
  else if (mgr.queue.length) html += `<p class="small">위에 있는 결정을 모두 내리면 다음으로 넘어갈 수 있어요.</p>`;
  else html += `<button id="mgr-next" data-act="next">${mgrNextLabel(mgr)}</button>`;
  html += mgrDrHtml(mgr); // manager-dataroom.js: 전력분석 미팅
  if (["camp", "season", "break"].includes(mgr.phase))
    html += `<label class="mgr-live-set">⚾ 경기 중 개입 <select data-chg="liveSet"><option value="on"${mgr.liveSet !== "off" ? " selected" : ""}>한 달에 한 경기 직접 작전</option><option value="off"${mgr.liveSet === "off" ? " selected" : ""}>끄기 (결정적 순간만)</option></select></label>`;

  const r = mgr.report;
  if (r) {
    html += `<div class="mgr-report"><h3>${r.title} <small>${r.when}</small></h3><ul>${r.lines.map((l) => `<li>${l}</li>`).join("")}</ul>`;
    for (const n of r.news || []) html += `<p class="mgr-news">📰 ${n}</p>`;
    if (r.fans && r.fans.length) html += `<div class="mgr-fans">${r.fans.map((f) => `<p>💬 ${f}</p>`).join("")}</div>`;
    html += "</div>";
  }
  html += `<div class="mgr-foot">
    <button class="secondary" data-act="leave">⚾ 선수 모드로</button>
    <button class="secondary" data-act="retire">감독 은퇴하기</button>
    <button class="secondary" data-act="wipe">감독 기록 지우고 처음부터</button>
  </div>`;
  return html;
};

// ---------------------------------------------
// 3. 버튼 누름 처리
// ---------------------------------------------

// 진행하다가 큰일이 생겼으면 큰 화면으로 알림 (우승, 경질)
function mgrBigNews(mgr, hadTeam, wasPhase) {
  if (hadTeam && !mgr.team) {
    const fired = mgr.lastFired;
    showBigMoments([
      {
        kicker: "구단 발표",
        title: fired ? "경질" : "결별",
        lines: [`${hadTeam}의 지휘봉을 내려놨어요.`, "비시즌에 다른 구단의 제안을 기다려요."],
        tone: fired ? "bad" : "gold",
      },
    ]);
  } else if (mgr.phase === "review" && wasPhase !== "review" && mgr.team && mgr.season.champ === mgr.team) {
    showBigMoments([{ kicker: `${mgr.year} 한국시리즈`, title: "우승!", lines: [`${mgr.team}, ${mgr.name} 감독과 함께 정상에 섰어요.`], tone: "gold" }]);
  }
  mgrChalCard(mgr);
}

// 도전 시나리오가 방금 끝났으면 결과 카드 (challenge.js). 화면 다시 열 때도 안 본 카드면 띄움
function mgrChalCard(mgr) {
  const e = mgr.chal && mgr.chal.end;
  if (e && !e.shown) {
    e.shown = true;
    const C = MGR_CHAL[mgr.chal.key];
    showBigMoments([
      {
        kicker: `도전 시나리오 「${C.name}」`,
        title: `${e.win ? "성공!" : "실패"} ${e.grade}등급`,
        lines: [
          e.why,
          `${e.score}점${e.top ? " · 🆕 이 시나리오 최고 기록" : e.prev ? ` · 최고 기록 ${e.prev}점` : ""}`,
          "진행 탭 위쪽 결과 카드에서 공유용 문구를 복사할 수 있어요. 감독 생활은 그대로 이어져요.",
        ],
        tone: e.win ? "gold" : "bad",
      },
    ]);
  }
}

MGR_ACTS.next = (mgr) => {
  const hadTeam = mgr.team;
  const wasPhase = mgr.phase;
  const err = mgrAdvance(mgr);
  if (err) mgrNote = { title: "아직 넘어갈 수 없어요", text: `${err} (선수단·라인업 탭에서 고치거나, 라인업 탭의 '코치 추천'을 눌러 주세요)`, tone: "bad" };
  else {
    mgrBigNews(mgr, hadTeam, wasPhase);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};

MGR_ACTS.pick = (mgr, d) => {
  const q = mgr.queue.find((x) => x.id === Number(d.q));
  if (!q) return;
  const hadTeam = mgr.team;
  const wasPhase = mgr.phase;
  const res = mgrResolve(mgr, q.id, d.opt);
  if (!res) return;
  // 결정적 순간은 큰 화면으로, 나머지는 위쪽 상자로
  if (q.key === "moment" || q.key === "natGame" || (q.key === "live" && res.text))
    showBigMoments([{ kicker: q.title, title: res.title, lines: [res.text], tone: res.tone || "gold" }]);
  else if (res.text) mgrNote = res;
  mgrBigNews(mgr, hadTeam, wasPhase);
  window.scrollTo({ top: 0, behavior: "smooth" });
};

MGR_CHANGES.liveSet = (mgr, d, v) => {
  if (["on", "off"].includes(v)) mgr.liveSet = v; // live.js
};

MGR_ACTS.leave = () => {
  mgrSave(mgrCur);
  mgrLeave();
  return "stop";
};

// 은퇴: 기록을 감독 명예의 전당에 남기고 저장을 지움
MGR_ACTS.retire = (mgr, d) => {
  // 게임 안 확인창 (dialog.js). 예 누르면 sure 붙여서 다시 부름
  if (!d.sure) {
    askConfirm({ title: "정말 감독 생활을 끝낼까요?", text: "통산 기록이 감독 명예의 전당에 남고, 지금 감독은 사라져요.", ok: "은퇴하기", danger: true }).then(
      (ok) => {
        if (ok && mgrCur) mgrAfterAct(MGR_ACTS.retire(mgrCur, { sure: "1" }));
      },
    );
    return "stop";
  }
  const e = mgrRetire(mgr);
  mgrCur = null;
  mgrTab = "go";
  showBigMoments([
    {
      kicker: "감독 은퇴",
      title: `${e.name} 감독`,
      lines: [
        `통산 ${e.seasons}시즌 ${e.w}승 ${e.l}패`,
        `한국시리즈 우승 ${e.titles}번 · 가을야구 ${e.post}번`,
        e.awards.length ? e.awards.join(", ") : "수고하셨어요.",
      ],
      tone: "gold",
    },
  ]);
  mgrLeave();
  return "stop";
};

MGR_ACTS.wipe = (mgr, d) => {
  if (!d.sure) {
    askConfirm({
      title: "감독 기록을 지우고 처음부터 할까요?",
      text: "지금 감독은 사라지고, 명예의 전당에도 안 남아요.",
      ok: "지우고 처음부터",
      danger: true,
    }).then((ok) => {
      if (ok && mgrCur) mgrAfterAct(MGR_ACTS.wipe(mgrCur, { sure: "1" }));
    });
    return "stop";
  }
  try {
    localStorage.removeItem(MGR_KEY);
  } catch {
    // 저장소를 못 쓰는 환경이면 그냥 넘어감
  }
  mgrCur = null;
  mgrTab = "go";
  mgrLeave();
  return "stop";
};

function mgrAfterAct(result) {
  if (result === "stop" || !mgrCur) return;
  if (result !== "view") mgrSave(mgrCur);
  renderManager();
}

mgrMain.addEventListener("click", (event) => {
  const el = event.target.closest("[data-act]");
  if (!el || !mgrCur || el.tagName === "SELECT") return;
  const fn = MGR_ACTS[el.dataset.act];
  if (fn) mgrAfterAct(fn(mgrCur, el.dataset));
});

mgrMain.addEventListener("change", (event) => {
  const el = event.target;
  const fn = el.dataset && MGR_CHANGES[el.dataset.chg];
  if (fn && mgrCur) mgrAfterAct(fn(mgrCur, el.dataset, el.value));
});

$("mgr-tabs").addEventListener("click", (event) => {
  const tab = event.target.dataset.tab;
  if (!tab || !mgrCur) return;
  mgrTab = tab;
  mgrPick = 0;
  renderManager();
});
