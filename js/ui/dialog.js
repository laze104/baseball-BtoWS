// =============================================
// dialog.js : 창(모달) 다루기 + 게임 안 확인창 + 단축키
// - 창이 열리면 첫 버튼으로 포커스, 닫히면 원래 자리로 돌아감
// - 창이 열려 있으면 Tab 이 창 안에서만 돌고, Esc 로 닫힘 (창마다 닫는 법이 다름)
// - askConfirm / showNotice : 브라우저 기본 confirm·alert 대신 쓰는 게임 안 확인창
// - 단축키 N : 다음 진행 (입력칸에 있거나 창이 열려 있으면 안 먹음)
// - term("wRC+") : 기록표 용어에 설명 말풍선 (마우스 올리기·탭·키보드 포커스)
// effects.js 뒤, 다른 ui 파일 앞에서 읽힘 (함수는 실행될 때 다른 파일 걸 부름)
// =============================================

// Esc 를 눌렀을 때 창마다 할 일. null 이면 Esc 로 못 닫음 (대화 도중 등)
const MODAL_ESC = {
  "confirm-modal": () => confirmClose(false),
  "big-modal": () => $("big-close").click(),
  "camp-modal": () => $("camp-cancel").click(),
  "talk-modal": () => {
    const done = $("talk-close"); // 면담이 끝난 뒤에만 닫힘
    if (done) done.click();
  },
};
// 여러 개가 열려 있으면 위에 있는 것부터 (확인창이 제일 위)
const MODAL_ORDER = ["confirm-modal", "big-modal", "camp-modal", "talk-modal"];

const FOCUSABLE = 'button:not([disabled]):not([hidden]), [href], input:not([disabled]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';

function topModal() {
  for (const id of MODAL_ORDER) {
    const m = $(id);
    if (m && !m.hidden) return m;
  }
  return null;
}

function focusablesIn(el) {
  return [...el.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
}

// 창이 열리고 닫히는 걸 지켜봄: 열리면 포커스 옮기고, 닫히면 돌려놓음
const modalReturn = {};
for (const id of MODAL_ORDER) {
  const modal = $(id);
  if (!modal) continue;
  new MutationObserver(() => {
    if (!modal.hidden) {
      if (!modalReturn[id]) modalReturn[id] = document.activeElement;
      // 내용이 그려진 다음에 포커스 (big-modal 은 열린 뒤 글이 채워짐)
      setTimeout(() => {
        if (modal.hidden || modal.contains(document.activeElement)) return;
        const first = modal.querySelector("[data-autofocus]") || focusablesIn(modal)[0];
        if (first) first.focus({ preventScroll: true });
      }, 0);
    } else {
      const back = modalReturn[id];
      modalReturn[id] = null;
      if (back && document.contains(back) && !topModal()) back.focus({ preventScroll: true });
    }
  }).observe(modal, { attributes: true, attributeFilter: ["hidden"] });
}

document.addEventListener("keydown", (event) => {
  const modal = topModal();
  if (modal) {
    if (event.key === "Escape") {
      event.preventDefault();
      MODAL_ESC[modal.id]();
      return;
    }
    // Tab 이 창 밖으로 안 나가게
    if (event.key === "Tab") {
      const list = focusablesIn(modal);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (!modal.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    return;
  }
  // 단축키 N: 다음 진행 (한글 자판이어도 같은 자리 키, event.code)
  if (event.code !== "KeyN" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  const t = event.target;
  if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
  if (typeof playerScreen === "undefined" || playerScreen.hidden || !currentPlayer) return;
  event.preventDefault();
  advanceOrGuide();
});

// ---------------------------------------------
// 게임 안 확인창
// askConfirm({ title, text, ok, cancel, danger, extra: { label, run } }) → Promise<true|false>
// extra 버튼은 창을 닫지 않고 일만 함 (예: 지우기 전에 저장 내보내기)
// ---------------------------------------------
let confirmResolve = null;

function askConfirm(opt) {
  const modal = $("confirm-modal");
  if (confirmResolve) confirmClose(false); // 혹시 이전 창이 남아 있으면 취소로 닫음
  $("confirm-title").textContent = opt.title || "";
  $("confirm-text").textContent = opt.text || "";
  $("confirm-text").hidden = !opt.text;
  const actions = modal.querySelector(".confirm-actions");
  actions.innerHTML = "";
  const add = (label, cls, onClick, focus) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (cls) b.className = cls;
    if (focus) b.dataset.autofocus = "";
    b.addEventListener("click", onClick);
    actions.appendChild(b);
    return b;
  };
  if (opt.extra) add(opt.extra.label, "secondary", opt.extra.run);
  // 위험한 일이면 '취소'에 먼저 포커스 (엔터 한 번에 지워지지 않게)
  if (opt.cancel !== null) add(opt.cancel || "취소", "secondary", () => confirmClose(false), !!opt.danger);
  add(opt.ok || "확인", opt.danger ? "danger" : "", () => confirmClose(true), !opt.danger);
  modal.hidden = false;
  return new Promise((resolve) => {
    confirmResolve = resolve;
  });
}

function confirmClose(result) {
  $("confirm-modal").hidden = true;
  const r = confirmResolve;
  confirmResolve = null;
  if (r) r(result);
}

// 알림 한 줄 (확인 버튼 하나)
function showNotice(title, text) {
  return askConfirm({ title, text, ok: "알겠어요", cancel: null });
}

$("confirm-modal").addEventListener("click", (event) => {
  if (event.target.id === "confirm-modal") confirmClose(false); // 바깥 누르면 취소
});

// ---------------------------------------------
// PC 오른쪽 피드 카드: 키보드로도 열리게 (div 라서 Enter·Space 를 직접 받음)
// ---------------------------------------------
$("side-col").addEventListener("keydown", (event) => {
  const box = event.target.closest && event.target.closest(".side-box.click");
  if (!box || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  box.click();
});

// 움직임 줄이기 설정이면 숫자 올라가는 연출도 바로 끝 숫자로 (effects.js runCountUps)
const reduceMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

// ---------------------------------------------
// 기록 용어 설명: 표 머리에 term("wRC+") 로 쓰면 점선 밑줄 + 말풍선
// 표가 옆으로 스크롤되는 상자 안에 있어서, 말풍선은 화면 기준(fixed) 하나만 씀
// ---------------------------------------------
const STAT_TERMS = {
  OPS: "출루율 + 장타율. 타자 실력을 한 숫자로 볼 때 가장 많이 써요. .800이면 좋은 타자, .900이 넘으면 리그 정상급",
  WAR: "대체 선수(2군에서 바로 올릴 수 있는 선수)보다 팀에 몇 승을 더 벌어 줬는지. 2 이상 주전, 5 이상 올스타급",
  BABIP: "삼진·홈런을 빼고 공이 그라운드 안에 떨어졌을 때 안타가 된 비율. 보통 .300 근처, 너무 높거나 낮으면 운이 섞인 것",
  피BABIP: "투수가 맞은 공 중 안타가 된 비율 (홈런 제외). 보통 .300 근처라, 크게 벗어나면 운이나 수비 탓일 때가 많아요",
  "wRC+": "리그 평균 타자를 100으로 놓은 득점 생산력. 150이면 평균보다 50% 더 만들어 낸 것. 구장·리그 차이를 걸러서 비교하기 좋아요",
  wOBA: "볼넷·단타·장타에 각각 다른 무게를 줘서 잰 출루 능력. 출루율과 비슷한 눈금으로 읽어요 (.320 평균, .400 정상급)",
  ISO: "순수 장타력 = 장타율 - 타율. .200이 넘으면 거포",
  "K%": "타석(투수는 상대한 타자) 중 삼진 비율",
  "BB%": "타석(투수는 상대한 타자) 중 볼넷 비율",
  "BB/K": "삼진 하나당 볼넷 몇 개. 1에 가까울수록 선구안이 좋아요",
  WHIP: "이닝마다 내보낸 주자 수 (피안타 + 볼넷). 1.20 아래면 좋은 투수",
  FIP: "수비를 빼고 투수 혼자 책임지는 것(삼진·볼넷·홈런)만으로 본 평균자책. 평균자책보다 낮으면 불운했던 것",
  "K-BB%": "삼진 비율 - 볼넷 비율. 투수의 지배력을 가장 짧게 보여 줘요. 20%가 넘으면 에이스급",
  "K/9": "9이닝당 삼진 수",
  "BB/9": "9이닝당 볼넷 수",
  "HR/9": "9이닝당 맞은 홈런 수",
};

function term(name) {
  return STAT_TERMS[name] ? `<abbr class="term" tabindex="0" data-term="${name}">${name}</abbr>` : name;
}

let termTip = null;
function showTermTip(el) {
  const text = STAT_TERMS[el.dataset.term];
  if (!text) return;
  if (!termTip) {
    termTip = document.createElement("div");
    termTip.id = "term-tip";
    termTip.setAttribute("role", "tooltip");
    document.body.appendChild(termTip);
  }
  termTip.innerHTML = `<b>${el.dataset.term}</b> ${text}`;
  termTip.hidden = false;
  const r = el.getBoundingClientRect();
  const w = termTip.offsetWidth;
  const h = termTip.offsetHeight;
  const left = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8);
  const top = r.bottom + 6 + h > window.innerHeight ? r.top - h - 6 : r.bottom + 6;
  termTip.style.left = `${left}px`;
  termTip.style.top = `${top}px`;
}
function hideTermTip() {
  if (termTip) termTip.hidden = true;
}
document.addEventListener("mouseover", (e) => {
  const el = e.target.closest && e.target.closest("abbr.term");
  if (el) showTermTip(el);
});
document.addEventListener("mouseout", (e) => {
  if (e.target.closest && e.target.closest("abbr.term")) hideTermTip();
});
document.addEventListener("focusin", (e) => {
  if (e.target.matches && e.target.matches("abbr.term")) showTermTip(e.target);
  else hideTermTip();
});
document.addEventListener("focusout", hideTermTip);
// 폰: 글자가 작아서 칸(th) 아무 데나 눌러도 뜨게, 다른 데 누르면 닫힘
document.addEventListener("click", (e) => {
  const cell = e.target.closest && e.target.closest("th");
  const el = (e.target.closest && e.target.closest("abbr.term")) || (cell && cell.querySelector("abbr.term"));
  if (el) showTermTip(el);
  else hideTermTip();
});
document.addEventListener("scroll", hideTermTip, true);
