// =============================================
// player-view.js : 선수 화면 (탭, 능력치, 집중 훈련 고르기, 포지션 변경)
// =============================================

// ---------------------------------------------
// 1. 탭
// ---------------------------------------------

// 통산 기록·연감·순위는 '기록' 탭 아래 하위 탭으로 묶음
const RECORD_SUBTABS = ["record", "analysis", "almanac", "rank"];
let lastRecordSub = "record";

const isPhone = () => window.innerWidth < 760; // css 28번 구역과 같은 기준

function setTab(name) {
  if (name === "records") name = lastRecordSub; // 기록 탭 누르면 마지막으로 본 하위 탭
  const inRecords = RECORD_SUBTABS.includes(name);
  if (inRecords) lastRecordSub = name;
  for (const button of document.querySelectorAll("#tabs > button")) {
    button.classList.toggle("active", button.dataset.tab === (inRecords ? "records" : name));
  }
  $("subtabs").hidden = !inRecords; // 하위 탭은 기록 탭일 때만
  for (const button of document.querySelectorAll("#subtabs button")) {
    button.classList.toggle("active", button.dataset.tab === name);
  }
  for (const tab of document.querySelectorAll(".tab")) {
    tab.hidden = tab.id !== `tab-${name}`;
  }
  // 폰: 탭 줄이 옆으로 넘어가니까 고른 탭을 가운데로
  if (isPhone()) {
    const nav = $("tabs");
    const active = nav.querySelector("button.active");
    if (active) nav.scrollTo({ left: active.offsetLeft - nav.clientWidth / 2 + active.offsetWidth / 2 });
  }
  if (currentPlayer) markTabSeen(currentPlayer, inRecords ? "records" : name);
}

// 탭을 눌렀는데 내용이 화면 위로 지나가 있으면 내용 첫 줄로 올려 줌
// PC: 가운데 내용 맨 위 / 폰: 탭 줄이 위에 붙어 있으니 그 아래로 / 태블릿: 탭 줄이 보이게
function scrollToTabTop() {
  const content = $("main-col");
  const offset = isPhone() ? $("side-nav").offsetHeight : 0;
  if (content.getBoundingClientRect().top >= offset) return;
  const anchor = window.innerWidth >= 1100 || isPhone() ? content : $("side-nav");
  window.scrollTo({ top: window.scrollY + anchor.getBoundingClientRect().top - offset - 8 });
}

// 버튼 안에 배지(span)가 있어서 눌린 곳이 span 이어도 버튼을 찾음
function onTabClick(event) {
  const button = event.target.closest("button[data-tab]");
  if (!button) return;
  if (event.currentTarget.id === "tabs" && button.closest("#subtabs")) return; // PC 에선 하위 탭이 #tabs 안에 있어서 두 번 불림 → 한 번만
  setTab(button.dataset.tab);
  scrollToTabTop();
}
$("tabs").addEventListener("click", onTabClick);
$("subtabs").addEventListener("click", onTabClick);

// PC(왼쪽 세로 메뉴): 기록 하위 탭 4칸을 '기록' 바로 밑에 끼움 / 폰·태블릿: 원래대로 탭 줄 아래
function placeSubtabs() {
  const sub = $("subtabs");
  const rec = $("tabs").querySelector('[data-tab="records"]');
  if (window.innerWidth >= 1100) {
    if (rec.nextElementSibling !== sub) rec.after(sub);
  } else if (sub.parentElement !== $("side-nav")) $("tabs").after(sub);
}
placeSubtabs();
window.addEventListener("resize", placeSubtabs);

// ---------------------------------------------
// 탭 배지: 메일은 안 읽은 수, 뉴스·반응은 지난번에 본 뒤로 새로 나온 게 있으면 점
// 본 기록은 선수 저장과 따로 (baseball-seen)
// ---------------------------------------------
const SEEN_KEY = "baseball-seen";

// 반응 탭에 띄울 시즌: 시즌 중 반응이 생겼으면 올 시즌, 아니면 지난 시즌 (layout.js 오른쪽 카드도 같은 기준)
function boardReport(player) {
  const now = player.cur && player.cur.report;
  return now && now.comments && now.comments.length ? now : player.lastReport;
}

// 배지 기준은 그 탭이 실제로 보여 주는 것과 맞춤 (뉴스 탭은 지난 시즌 기사만 보여 줌)
function feedStamp(player, tab) {
  const r = tab === "board" ? boardReport(player) : player.lastReport;
  if (!r) return "";
  if (tab === "news") return `${r.year}-${(r.news || []).length}`;
  if (tab === "board") return `${r.year}-${(r.comments || []).length}`;
  return "";
}

function markTabSeen(player, tab) {
  if (tab !== "news" && tab !== "board") return;
  const seen = loadJSON(SEEN_KEY, {});
  seen[tab] = feedStamp(player, tab);
  saveJSON(SEEN_KEY, seen);
  refreshTabBadges(player);
}

function refreshTabBadges(player) {
  const seen = loadJSON(SEEN_KEY, {});
  const mails = unreadMails(player).filter((c) => c.key !== "clutch").length;
  for (const button of document.querySelectorAll("#tabs > button")) {
    const old = button.querySelector(".tab-badge");
    if (old) old.remove();
    const tab = button.dataset.tab;
    let badge = "";
    if (tab === "mail" && mails) badge = `<span class="tab-badge" aria-label="안 읽은 메일 ${mails}통">${mails}</span>`;
    if ((tab === "news" || tab === "board") && !button.classList.contains("active")) {
      const stamp = feedStamp(player, tab);
      if (stamp && seen[tab] !== stamp) badge = `<span class="tab-badge dot" aria-label="새 소식"></span>`;
    }
    if (badge) button.insertAdjacentHTML("beforeend", badge);
  }
}

// ---------------------------------------------
// 2. 화면 그리기
// ---------------------------------------------

function ovrClass(ovr) {
  if (ovr >= 70) return "ovr legend";
  if (ovr >= 60) return "ovr high";
  return "ovr";
}

function statListHtml(title, stats, statNames, ovr, gains) {
  let html = `<h3>${title} <span class="${ovrClass(ovr)}">OVR ${ovr}</span></h3><ul class="stats">`;
  for (const [key, label] of Object.entries(statNames)) {
    const value = stats[key];
    const gain = gains[key] || 0;
    let gainHtml = "";
    if (gain > 0) gainHtml = `<span class="gain">+${gain}</span>`;
    if (gain < 0) gainHtml = `<span class="loss">${gain}</span>`;
    html += `<li><span>${label}</span><span class="bar" style="--v:${value}"></span><b>${value}${gainHtml}</b></li>`;
  }
  return html + "</ul>";
}

function stageText(player) {
  if (player.league === "HS") {
    return player.age >= 19 ? `${player.school} 졸업` : `${player.school} ${player.age - 15}학년`;
  }
  if (player.league === "COLLEGE") {
    return player.age >= 23 ? `${player.college} 졸업` : `${player.college} ${player.age - 18}학년`;
  }
  return `${LEAGUES[player.league].name} · ${player.team}`;
}

function showPlayer(player) {
  currentPlayer = player;
  // +·- 숫자는 지난 시즌 동안 바뀐 만큼. 시즌 중엔 헷갈리니까 안 보여 줌 (캠프 변화는 시즌 결과 탭에)
  const gains = player.lastReport && !player.cur ? player.lastReport.gains || {} : {};
  const hasGains = Object.values(gains).some((g) => g);
  const ovrs = getOvrs(player);
  // 비시즌엔 나이·연도가 벌써 다음 해라서 '준비'라고 붙임
  const yearText = player.cur ? `${gameYear(player)}년 시즌 중` : player.lastReport ? `${gameYear(player)}년 시즌 준비` : `${gameYear(player)}년`;

  const fame = player.fame || 0;
  $("player-header").innerHTML = `${avCanvasHtml("av-head", 96)}
    <h2>${player.number !== undefined ? `<span class="jersey">${player.number}</span>` : ""}${player.name}${player.nickname ? ` <span class="nick">'${player.nickname}'</span>` : ""} <small>${koreanAge(player.age)}세 · ${player.position} · ${player.hand}</small></h2>
    <p class="stage">${yearText} · ${stageText(player)}<span>💰 ${fmtMoney(player.money)}</span></p>
    <p class="badges"><span class="${fame >= 30 ? "good" : fame <= -10 ? "bad" : ""}">팬 여론 ${fameLabel(fame)} (${fame})</span>${
      isFranchiseHere(player) ? `<span class="star">★ ${player.team} 프랜차이즈 스타</span>` : ""
    }${militaryBadge(player)}${player.married ? "<span>💍 기혼</span>" : player.dating ? "<span>💕 열애 중</span>" : ""}${
      player.kids ? `<span>👶 자녀 ${player.kids}</span>` : ""
    }${player.pet ? "<span>🐶 반려견</span>" : ""}${player.trainee ? "<span>육성선수 출신</span>" : ""}</p>${chantHtml(player)}`;
  avPaintPlayer($("player-header").querySelector("canvas.av-head"), player); // 도트 캐릭터 (avatar.js)

  let card = "";
  const [pos1, pos2] = player.position.split(" 겸 ");
  if (fogWidth(player)) {
    // 아마추어: 스카우트 리포트 범위로만 보여줌 (saber.js)
    if (ovrs.bat !== null) card += fogStatListHtml(player, "타자 능력치", BATTER_STATS, pos2 || pos1, gains);
    if (ovrs.pit !== null) card += fogStatListHtml(player, "투수 능력치", PITCHER_STATS, pos1, gains);
    card += fogNote(player);
  } else {
    if (ovrs.bat !== null) card += statListHtml("타자 능력치", player.stats, BATTER_STATS, ovrs.bat, gains);
    if (ovrs.pit !== null) card += statListHtml("투수 능력치", player.stats, PITCHER_STATS, ovrs.pit, gains);
  }
  if (hasGains) card += `<p class="small gain-note">능력치 옆 +·− 숫자는 지난 시즌 동안 바뀐 만큼이에요</p>`;
  // 지난 메일은 메일 탭에서 봄. 성장유형·숨은 특성은 끝까지 비밀
  $("player-card").innerHTML = deckHtml(player) + upcomingMilesHtml(player) + scoutHtml(player) + card;

  showFocusChoices(player);
  showPositionPanel(player);
  showChoice(player);
  if (player.cur)
    $("tab-result").innerHTML = phaseProgressHtml(player); // 시즌 진행 중 (phases.js)
  else showSeasonResult(player.lastReport);
  showBoard(player, boardReport(player));
  showAnalysis(player); // 분석실 (analysis.js)
  showNews(player); // 뉴스 탭 (news.js)
  showRecord(player);
  showStandings(player); // 역대 순위 (standings-tab.js)
  showAlmanac(player); // 연감 (almanac.js)
  showNemesis(player); // 숙적 카드 (nemesis.js)
  showLocker(player); // 동료 탭 (locker.js)
  showMail(player); // 메일 탭 (mail.js)
  showMoney(player);
  showAchievements($("tab-ach"));
  showSideFeed(player); // PC 오른쪽 피드 (layout.js)
  refreshTabBadges(player); // 메일 수, 뉴스·반응 새 소식 점

  retireButton.hidden = player.age < 33 || !!player.cur; // 시즌 중엔 은퇴 버튼 숨김
  createScreen.hidden = true;
  retiredScreen.hidden = true;
  playerScreen.hidden = false;
}

// 집중 능력치 체크박스 (지난 시즌 선택을 기억함)
function showFocusChoices(player) {
  const last = player.lastFocus || [];
  focusList.innerHTML = "";
  for (const [key, label] of Object.entries(getStatNames(player.type))) {
    const checked = last.includes(key) ? "checked" : "";
    focusList.innerHTML += `<label><input type="checkbox" value="${key}" ${checked}>${label}</label>`;
  }
  refreshSeasonButton();
}

// 시즌 진행 버튼: 집중 능력치 2개 + 남은 선택지가 없어야 눌림
// 4구간 시즌 중이면 집중 훈련은 캠프 때 고른 걸로 감 (phases.js)
function refreshSeasonButton() {
  const p = currentPlayer;
  const waiting = p && p.pendingChoice;
  const inSeason = !!(p && p.cur);
  seasonPanel.classList.toggle("in-season", inSeason);
  $("phase-panel").innerHTML = inSeason
    ? phaseStepsHtml(p) +
      `<p class="small">집중 훈련: ${(p.cur.focusKeys || []).map((k) => getStatNames(p.type)[k]).join(", ")} · 캠프 때 고른 대로 시즌 끝까지 가요</p>`
    : "";
  const picked = getCheckedFocus().length;
  const needFocus = !inSeason && picked !== 2;
  seasonButton.disabled = waiting || needFocus;
  // 못 누를 땐 왜 못 누르는지 버튼에 바로 적음
  if (waiting) seasonButton.textContent = "선택지를 먼저 골라 주세요";
  else if (needFocus) seasonButton.textContent = `집중 훈련 2개를 골라 주세요 (${picked}/2)`;
  else seasonButton.textContent = p ? phaseButtonText(p) : "시즌 진행";
  refreshGoBar();
}

// ---------------------------------------------
// 폰 아래쪽 진행 바: 진행 버튼과 같은 글자. 못 넘어갈 땐 왜 못 가는지 + 해결하러 데려감
// ---------------------------------------------
function goBarState() {
  const p = currentPlayer;
  if (!p) return null;
  if (p.pendingChoice) return { label: pendingLabel(p), go: "choice" };
  if (!p.cur && getCheckedFocus().length !== 2) return { label: `집중 훈련 2개를 골라 주세요 (${getCheckedFocus().length}/2)`, go: "focus" };
  return { label: phaseButtonText(p), go: "play" };
}

function refreshGoBar() {
  const s = goBarState();
  if (!s) return;
  const button = $("go-button");
  button.textContent = s.label;
  button.classList.toggle("todo", s.go !== "play"); // 진행이 아니라 '하러 가기'일 땐 조용한 모양
}

// 다음으로: 갈 수 있으면 진행, 아니면 해야 할 곳(선택지·집중 훈련)으로 데려감
// 폰 진행 바, 시즌 결과 탭 버튼, 단축키 N 이 다 이걸 씀
function advanceOrGuide() {
  const s = goBarState();
  if (!s) return;
  if (s.go === "play") {
    seasonButton.click();
    return;
  }
  setTab("train");
  const target = s.go === "choice" ? choicePanel : $("season-panel");
  target.scrollIntoView({ behavior: "smooth", block: "start" }); // 위에 붙은 탭 줄 높이는 css scroll-margin 으로 비켜 감
}
$("go-button").addEventListener("click", advanceOrGuide);

// 기다리는 선택지 이름: 결정적 순간(타석)과 메일을 구분
function pendingLabel(player) {
  return player.pendingChoice && player.pendingChoice.key === "clutch" ? "⚾ 결정적 순간, 선택을 기다려요" : "📬 답할 메일이 있어요";
}

function getCheckedFocus() {
  return Array.from(focusList.querySelectorAll("input:checked")).map((input) => input.value);
}

focusList.addEventListener("change", (event) => {
  if (getCheckedFocus().length > 2) event.target.checked = false;
  refreshSeasonButton();
});

function militaryBadge(player) {
  const m = player.military;
  if (m === "done") return "<span>🎖️ 군필</span>";
  if (m === "exempt") return "<span>🎖️ 병역 특례</span>";
  if (m && m.left) return `<span>🪖 복무 중 (남은 ${m.left}년)</span>`;
  if (player.age >= 23 && player.league !== "HS") return "<span>🪖 미필</span>";
  return "";
}

// 포지션 변경 (비시즌마다 1번)
function showPositionPanel(player) {
  const box = $("position-panel");
  if (isServing(player)) {
    box.innerHTML = "";
    return;
  }
  let html = `<details><summary>포지션 변경 <small>(지금: ${player.position} · 비시즌마다 1번)</small></summary><ul class="positions">`;
  for (const pos of positionOptions(player)) {
    const block = positionBlock(player, pos);
    const ovr = ovrAt(player, pos);
    html += `<li><span>${pos}</span><b class="${ovrClass(ovr)}">${fogOvrText(player, ovr, pos)}</b>
      <button data-pos="${pos}" ${block ? "disabled" : ""}>${block || "바꾸기"}</button></li>`;
  }
  html += `</ul><p class="small">새 수비 위치는 첫 시즌 적응 기간(컨디션 -2)이 있어요. 지명타자는 수비 능력치가 OVR에서 빠지지만 WAR 보정이 낮아요.</p></details>`;
  html += meetingHtml(player);
  if (canRetireNational(player)) {
    html += `<p class="national-retire">🇰🇷 국가대표 ${player.awards["국가대표"]}회 <button class="secondary" data-nretire="1">국가대표 은퇴 선언</button></p>`;
  } else if (player.nationalRetired) {
    html += `<p class="national-retire small">🇰🇷 국가대표 은퇴 (${player.awards["국가대표"] || 0}회 출전)</p>`;
  }
  box.innerHTML = html;
}

$("position-panel").addEventListener("click", async (event) => {
  if (event.target.dataset.wish) {
    openMeetingTalk(currentPlayer, event.target.dataset.wish); // 1대1 대화 팝업 (talk.js)
    return;
  }
  if (event.target.dataset.nretire) {
    if (!(await askConfirm({ title: "국가대표에서 은퇴할까요?", text: "앞으로 대표팀에 뽑히지 않아요.", ok: "대표팀 은퇴", danger: true }))) return;
    const line = retireNational(currentPlayer);
    addReaction(currentPlayer, currentPlayer.lastReport, [line], FAN.nationalRetire, {});
    savePlayer(currentPlayer);
    showPlayer(currentPlayer);
    showBigMoments([{ tone: "good", kicker: "국가대표 은퇴", title: "🇰🇷 태극마크 반납", lines: [line] }]);
    return;
  }
  const pos = event.target.dataset.pos;
  if (!pos) return;
  if (
    !(await askConfirm({
      title: `${currentPlayer.position} → ${pos}(으)로 바꿀까요?`,
      text: "포지션은 비시즌마다 한 번만 바꿀 수 있어요.",
      ok: "포지션 바꾸기",
    }))
  )
    return;
  const line = changePosition(currentPlayer, pos, false);
  addReaction(currentPlayer, currentPlayer.lastReport, [line], pos === "지명타자" ? FAN.dh : FAN.position, {});
  savePlayer(currentPlayer);
  showPlayer(currentPlayer);
  $("position-panel").querySelector("details").open = true;
});
