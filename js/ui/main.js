// =============================================
// main.js : 버튼 연결 + 시작
// index.html 에서 맨 마지막에 읽힘
// =============================================

// ---------------------------------------------
// 버튼 연결
// ---------------------------------------------

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const player = createPlayer({
    name: $("name").value.trim(),
    type: typeSelect.value,
    position: positionSelect.value,
    hand: $("hand").value,
    school: schoolSelect.value,
    style: styleSelect.value,
    look: { ...lookNow }, // 생김새 (create.js, avatar.js)
  });
  // 등번호, 서포트 카드
  const num = parseInt($("number").value, 10);
  player.number = Number.isNaN(num) ? randomInt(1, 99) : clamp(num, 0, 99);
  player.wantNumber = player.number;
  player.numberLog = [{ team: player.team, num: player.number }];
  setDeck(player, pickedDeck());
  savePlayer(player);
  showPlayer(player);
  setTab("train");
  window.scrollTo(0, 0); // 만들기 화면 아래쪽에서 눌러도 새 선수 화면은 맨 위부터
});

seasonButton.addEventListener("click", () => {
  if (currentPlayer.pendingChoice) {
    // 혹시 모를 경우 한 번 더 막음
    choicePanel.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (usesPhases(currentPlayer)) {
    phaseStep(currentPlayer); // 스프링캠프 → 전반기 → 후반기 → 가을야구
    return;
  }
  const report = runSeason(currentPlayer, getCheckedFocus());
  currentPlayer.lastReport = report;
  savePlayer(currentPlayer);
  showPlayer(currentPlayer);
  setTab("result");
  window.scrollTo({ top: 0, behavior: "smooth" });
  showBigMoments(seasonBigMoments(report)); // 수상하면 큰 화면으로
  showToasts(report.toasts); // 작은 기록은 토스트 (effects.js)
});

retireButton.addEventListener("click", async () => {
  const ok = await askConfirm({ title: "정말 은퇴할까요?", text: "통산 기록이 랭킹에 올라가고, 이 선수로는 더 뛸 수 없어요.", ok: "은퇴하기", danger: true });
  if (!ok) return;
  retirePlayer(currentPlayer);
  localStorage.removeItem(SAVE_KEY);
  showRetired(currentPlayer);
});

// 빠른 진행 켜기·끄기 (effects.js)
$("fast-button").textContent = fastLabel();
$("fast-button").classList.toggle("on", fastMode);
$("fast-button").setAttribute("aria-pressed", String(fastMode));
$("fast-button").addEventListener("click", toggleFast);

// 저장 관리 (훈련 탭 아래 접힌 메뉴): 내보내기 / 지우고 처음부터
$("save-export").addEventListener("click", exportBackup); // backup.js

$("reset-button").addEventListener("click", async () => {
  const name = currentPlayer ? currentPlayer.name : "지금 선수";
  const ok = await askConfirm({
    title: `${name} 선수를 지우고 처음부터 할까요?`,
    text: "지운 선수는 되돌릴 수 없어요. 혹시 모르니 저장 파일을 먼저 내보내 두세요. (역대 랭킹·명예의 전당은 그대로 남아요)",
    ok: "지우고 처음부터",
    danger: true,
    extra: { label: "먼저 내보내기", run: exportBackup },
  });
  if (!ok) return;
  localStorage.removeItem(SAVE_KEY);
  playerScreen.hidden = true;
  renderDeckPicker();
  createScreen.hidden = false;
  window.scrollTo(0, 0);
});

$("new-player-button").addEventListener("click", () => {
  retiredScreen.hidden = true;
  mgrStartButtons();
  renderDeckPicker(); // 방금 은퇴한 선수가 레전드 카드로 나올 수 있음
  createScreen.hidden = false;
  window.scrollTo(0, 0);
});

// ---------------------------------------------
// 시작
// ---------------------------------------------

// 시작할 때 저장된 선수가 있으면 바로 보여줌. 마지막에 감독 모드를 하고 있었으면 감독 화면부터
// 파일 맨 끝에 둬야 함 (위에서 const 로 만든 PS_NAMES 등이 다 준비된 뒤에 실행)
const saved = loadPlayer();
mgrStartButtons(); // manager-start.js
if (!(loadJSON(MGR_MODE_KEY, "") === "manager" && showManager()) && saved) showPlayer(saved);
