// =============================================
// manager-start.js : 감독 모드 들어가는 곳
// 입구 두 개: 바로 감독으로 (이름과 전직 고르기) / 인생 2막 (은퇴한 선수 → 코치 3년 → 감독)
// 어느 쪽으로 들어가도 만들어지는 감독은 같은 모양 (state.js mgrCreate)
// =============================================

const mgrCreateScreen = $("mgr-create-screen");

// 만드는 중인 감독. step: pick(입구 고르기) → coach(코치 시절, 2막만) → done(2막 마무리)
let mgrDraft = null;

const mgrCleanName = (s) =>
  String(s || "")
    .replace(/[<>&"'`]/g, "")
    .trim();

// 시작 화면의 '감독 이어하기' 버튼은 저장된 감독이 있을 때만
function mgrStartButtons() {
  $("mgr-continue-btn").hidden = !mgrLoad();
}

// 감독 만들기 화면 열기. entry: 랭킹에 있는 은퇴 선수 기록 (주면 바로 2막 코치 시절부터)
async function mgrOpenCreate(entry) {
  if (mgrLoad() && !(await askConfirm({ title: "이미 진행 중인 감독이 있어요", text: "새로 시작하면 그 감독은 사라져요.", ok: "새로 시작", danger: true })))
    return;
  mgrDraft = { step: "pick", bg: "star", name: "", look: avLook({ name: `감독${Date.now()}` }) };
  createScreen.hidden = true;
  playerScreen.hidden = true;
  retiredScreen.hidden = true;
  mgrScreen.hidden = true;
  mgrCreateScreen.hidden = false;
  if (entry) mgrStartCoach(entry);
  else mgrRenderCreate();
  window.scrollTo({ top: 0 });
}

// 2막: 코치 시절 시작
function mgrStartCoach(entry) {
  const L = mgrLegacyFrom(entry);
  if (!L) return;
  L.name = mgrCleanName(L.name) || "감독";
  mgrDraft = { step: "coach", legacy: L, events: mgrCoachEvents(), results: [], i: 0, last: null };
  mgrRenderCreate();
}

function mgrRenderCreate() {
  const D = mgrDraft;
  let html = "";
  if (D.step === "pick") {
    html += `<h2>🧢 감독 모드</h2><p class="small">구단을 맡아 라인업을 짜고, 선수와 단장 사이에서 한 시즌을 이끌어요. 선수 모드 기록과는 따로 저장돼요.</p>`;
    html += `<h3>바로 감독으로</h3><label class="mgr-name">이름 <input id="mgr-name" type="text" maxlength="10" placeholder="예: 김감독" value="${D.name}" /></label>`;
    // 감독 외모 고르기 (v1.16). 선수 만들기 화면과 같은 칸, 미리보기는 만 45세 기준
    html += `<div class="mgr-look"><canvas id="mgr-look-canvas" width="96" height="96"></canvas><div class="mgr-look-sels">${Object.keys(LOOK_LABEL)
      .map((k) => `<label>${LOOK_LABEL[k]}<select data-mlook="${k}">${AV_OPTS[k].map((t, i) => `<option value="${i}"${D.look[k] === i ? " selected" : ""}>${t}</option>`).join("")}</select></label>`)
      .join("")}<button type="button" class="secondary" data-s="mlookRand">🎲 아무렇게나</button></div></div><div class="mgr-cards">`;
    for (const key of Object.keys(MGR_BACKGROUNDS)) {
      const b = MGR_BACKGROUNDS[key];
      html += `<button type="button" class="choice${D.bg === key ? " on" : ""}" data-s="bg" data-v="${key}">${b.name}<small>${b.desc}</small></button>`;
    }
    html += `</div><button type="button" data-s="direct">이 감독으로 시작</button>`;

    // 도전 시나리오 (challenge.js). 이름·전직은 위에서 고른 그대로
    const best = loadJSON(MGR_CHAL_KEY, {});
    html += `<h3>🏆 도전 시나리오 <small>정해진 구단·조건에서 목표를 이뤄 보세요. 이름과 전직은 위에서 고른 그대로예요</small></h3>`;
    for (const key of Object.keys(MGR_CHAL)) {
      const C = MGR_CHAL[key];
      const b = best[key];
      html += `<button type="button" class="choice" data-s="chal" data-v="${key}">${C.icon} ${C.name} <small>목표: ${C.goal} · ${C.years}시즌<br>${C.desc}${
        b ? `<br>최고 기록: ${b.grade}등급 ${b.score}점 (${mgrCleanName(b.name)}, ${b.win ? "성공" : "실패"})` : ""
      }</small></button>`;
    }

    html += `<h3>인생 2막 <small>은퇴한 선수가 코치를 거쳐 감독으로</small></h3>`;
    const ranking = loadRanking();
    if (!ranking.length) html += `<p class="small">아직 은퇴한 선수가 없어요. 선수 모드에서 한 명을 은퇴까지 키우면 여기에 나와요.</p>`;
    else {
      html += `<p class="small">선수 시절 기록이 감독 시작 조건이 돼요. 이름값이 클수록 좋은 구단에서 제안이 오고, 오래 뛴 구단은 친정으로 반겨요.</p>`;
      ranking.forEach((r, i) => {
        const L = mgrLegacyFrom(r);
        html += L
          ? `<button type="button" class="choice" data-s="legacy" data-v="${i}">${mgrCleanName(r.name)} <small>${mgrLegacyText(L)}</small></button>`
          : `<button type="button" class="choice" disabled>${mgrCleanName(r.name)} ⛔<small>영구 제명된 선수는 지도자가 될 수 없어요</small></button>`;
      });
    }
    html += `<button type="button" class="secondary" data-s="back">돌아가기</button>`;
  } else if (D.step === "coach") {
    const L = D.legacy;
    const year = L.retireYear + 1 + D.i;
    html += `<h2>${L.name} 코치 ${D.i + 1}년 차 <small>${year}년</small></h2>`;
    if (D.i === 0 && !D.last)
      html += `<p>유니폼을 벗은 ${L.name}. ${L.team ? `${L.team} ` : ""}코치로 지도자 인생을 시작했어요. 감독이 되기까지 ${MGR_COACH_YEARS}년, 그동안 한 선택이 어떤 감독이 될지를 정해요.</p>`;
    const ev = D.events[D.i];
    if (D.last) {
      html += `<div class="mgr-note"><b>${D.last.label}</b><p>${D.last.text}</p></div><button type="button" data-s="nextYear">${D.i + 1 < D.events.length ? "다음 해로" : "코치 생활을 마치고"}</button>`;
    } else {
      html += `<div class="mgr-ask"><p>${ev.text}</p>${ev.options.map((o, n) => `<button type="button" class="choice" data-s="coachPick" data-v="${n}">${o.label}${o.detail ? `<small>${o.detail}</small>` : ""}</button>`).join("")}</div>`;
    }
  } else {
    const L = D.legacy;
    const info = D.info;
    const traits = Object.keys(info.traits).map((k) => `<span>${MGR_TRAIT_NAMES[k]} ${info.traits[k]}</span>`);
    html += `<h2>${L.name}, 감독이 되다 <small>${info.year}년 · 만 ${info.age}세</small></h2>`;
    html += `<p>코치 ${MGR_COACH_YEARS}년을 마쳤어요. 이제 감독 제안이 와요.</p>`;
    html += `<ul class="mgr-list"><li>선수 시절: ${mgrLegacyText(L)}</li><li>감독 평판: ${"★".repeat(info.rep)}${"☆".repeat(Math.max(0, 6 - info.rep))}</li>${
      L.rivalName ? `<li>⚔️ 선수 시절 라이벌 ${L.rivalName}도 감독이 돼 있어요</li>` : ""
    }</ul>`;
    if (traits.length) html += `<p class="chips">코치 시절에 쌓은 것: ${traits.join("")}</p>`;
    html += `<button type="button" data-s="debut">감독 데뷔</button>`;
  }
  mgrCreateScreen.innerHTML = html;
  if (D.step === "pick") mgrDrawLook();
}

function mgrDrawLook() {
  const c = $("mgr-look-canvas");
  if (c && mgrDraft && mgrDraft.look) avBust(c, mgrDraft.look, 45, UNI_POOL[8]);
}

// 새 감독으로 감독 화면 열기
function mgrBegin(info, chal) {
  const mgr = chal ? mgrChalCreate(chal, info) : mgrCreate(info);
  mgrDraft = null;
  mgrCur = null;
  mgrTab = "go";
  mgrNote = null;
  showManager(mgr);
}

mgrCreateScreen.addEventListener("change", (event) => {
  const k = event.target.dataset && event.target.dataset.mlook;
  if (!k || !mgrDraft) return;
  mgrDraft.look = { ...mgrDraft.look, [k]: Number(event.target.value) };
  mgrDrawLook();
});

mgrCreateScreen.addEventListener("input", (event) => {
  if (event.target.id === "mgr-name" && mgrDraft) mgrDraft.name = mgrCleanName(event.target.value);
});

mgrCreateScreen.addEventListener("click", (event) => {
  const el = event.target.closest("[data-s]");
  if (!el || !mgrDraft || el.disabled) return;
  const D = mgrDraft;
  const s = el.dataset.s;
  if (s === "back") {
    mgrDraft = null;
    mgrLeave(); // manager-view.js: 선수 모드 화면으로
    return;
  }
  if (s === "bg") D.bg = el.dataset.v;
  else if (s === "mlookRand") D.look = avRandomLook();
  else if (s === "direct") {
    if (!D.name) {
      $("mgr-name").focus();
      return;
    }
    mgrBegin({ name: D.name, bg: D.bg, look: D.look });
    return;
  } else if (s === "chal") {
    if (!D.name) {
      $("mgr-name").focus();
      return;
    }
    mgrBegin({ name: D.name, bg: D.bg, look: D.look }, el.dataset.v);
    return;
  } else if (s === "legacy") {
    mgrStartCoach(loadRanking()[Number(el.dataset.v)]);
    return;
  } else if (s === "coachPick") {
    const opt = D.events[D.i].options[Number(el.dataset.v)];
    const res = mgrCoachPick(opt);
    D.results.push(res);
    D.last = { label: opt.label, text: res.text };
  } else if (s === "nextYear") {
    D.last = null;
    D.i++;
    if (D.i >= D.events.length) {
      D.step = "done";
      D.info = mgrLegacyStart(D.legacy, D.results);
    }
  } else if (s === "debut") {
    mgrBegin(D.info);
    return;
  }
  mgrRenderCreate();
});

// 시작 화면, 은퇴 화면에 있는 감독 모드 버튼
$("mgr-start-btn").addEventListener("click", () => mgrOpenCreate());
$("mgr-continue-btn").addEventListener("click", () => showManager());
$("mgr-legacy-btn").addEventListener("click", () => {
  const p = currentPlayer;
  if (p && p.banned) {
    showNotice("지도자가 될 수 없어요", "영구 제명된 선수는 감독·코치를 맡을 수 없어요."); // dialog.js
    return;
  }
  // 방금 은퇴한 선수의 랭킹 기록을 찾음. 못 찾으면(50위 밖) 고르는 화면으로
  const entry = p ? loadRanking().find((r) => r.name === p.name && r.retireYear === gameYear(p) && r.retireAge === p.age) : null;
  mgrOpenCreate(entry);
});
