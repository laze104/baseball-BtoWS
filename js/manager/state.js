// =============================================
// state.js : 감독 저장 데이터 (만들기, 저장·불러오기, 메일·결정 대기열)
// 선수 모드 저장(baseball-save)과 따로 baseball-manager 칸에 저장함
// mgr = { name, age, bg, legacy, traits, year, team, phase, trust, fans, rep, contract,
//         league: { teams }, season, queue, report, mails, history, career, fa, trades }
//   phase: offers(구단 고르기) → camp → season(4~9월, 한 달씩) ↔ break(올스타 휴식기) → post → review → offseason → camp …
// =============================================

const MGR_KEY = "baseball-manager";
const MGR_MODE_KEY = "baseball-mode"; // 마지막에 하던 모드 ("manager"면 켤 때 감독 화면부터)
const MGR_HALL_KEY = "baseball-manager-hall"; // 은퇴한 감독 기록

function mgrSave(mgr) {
  if (!saveJSON(MGR_KEY, mgr)) console.warn("감독 저장 실패: 브라우저 저장 공간 확인 필요");
}

function mgrLoad() {
  const mgr = loadJSON(MGR_KEY, null);
  if (!mgr || !mgr.league || !mgr.league.teams) return null;
  // 예전 저장에 없던 칸 채우기
  if (!mgr.traits) mgr.traits = {};
  if (!mgr.queue) mgr.queue = [];
  if (!mgr.mails) mgr.mails = [];
  if (!mgr.history) mgr.history = [];
  if (!mgr.fa) mgr.fa = [];
  if (!mgr.trades) mgr.trades = [];
  if (!mgr.waiver) mgr.waiver = []; // 웨이버 명단 (v1.10 전 저장)
  if (!mgr.prot) mgr.prot = { p20: [], p35: [] }; // 보호선수 명단 (알림 탭)
  for (const t of mgrTeams(mgr)) {
    if (!t.roles) mgrAssignRoles(t, true); // 불펜 보직·벤치 역할이 없던 저장
    if (!t.army) t.army = [];
    if (!t.coaches) mgrCoachInit(mgr, t); // 코치진이 없던 저장 (coach.js)
    if (t.players.length < MGR_RULES.squad - 10) mgrTrim(mgr, t); // 45명 시절 저장: 2군을 정원까지 채움 (offseason.js)
    for (const p of t.players) {
      if (p.mil === undefined) p.mil = mgrMilInit(p, ((p.id * 37) % 100) / 100); // 병역이 없던 저장
      if (p.ovr0 === undefined) p.ovr0 = mgrOvr(p);
      if (p.pos === "외야수" && !p.of) p.of = mgrPickOF(p); // v2.2 전 저장: 외야 주 포지션 정해 줌
    }
    mgrOfSlots(t); // v2.2 전 저장: 라인업 "외야수" 세 칸 → 좌·중·우
  }
  mgrOfRealSync(mgr); // outfield.js: 실제 선수는 데이터에 적힌 외야 자리로 (한 번만)
  if (!mgr.fut) mgrFutInit(mgr); // 퓨처스리그가 없던 저장 (v1.08 전): 순위는 지금부터 셈
  // 첫해라 작년 기록이 없던 저장 (v1.08 전): 한 번만 채우고 바로 저장 (다시 불러와도 숫자 안 바뀌게)
  if (!mgr.histSeed) {
    mgrSeedHist(mgr);
    mgrSave(mgr);
  }
  mgrAliasSync(mgr); // owner.js: 팔려서 바뀐 구단 이름
  return mgr;
}

// 라인업에 옛 "외야수" 칸이 남아 있으면 좌·중·우로 나눔. 제 자리 선수부터, 남는 칸은 중견수 → 우익수 → 좌익수 순
function mgrOfSlots(t) {
  const old = (t.lineup || []).filter((s) => s.pos === "외야수");
  if (!old.length) return;
  const free = MGR_OF.filter((pos) => !t.lineup.some((s) => s.pos === pos));
  for (const s of old) {
    const p = mgrFind(t, s.id);
    const own = p && free.includes(p.of) ? p.of : null;
    if (own) {
      s.pos = own;
      free.splice(free.indexOf(own), 1);
    }
  }
  for (const pos of ["중견수", "우익수", "좌익수"])
    if (free.includes(pos)) {
      const s = old.find((x) => x.pos === "외야수");
      if (s) s.pos = pos;
    }
}

// 지금이 언제인지 (메일·보고서 머리글)
function mgrWhen(mgr) {
  const names = { offers: "비시즌", camp: "스프링캠프", break: "올스타 휴식기", post: "가을야구", review: "시즌 결산", offseason: "비시즌" };
  if (mgr.phase === "season" && mgr.season) return `${mgr.year}년 ${MGR_RULES.months[Math.min(mgr.season.mi, 5)]}월`;
  return `${mgr.year}년 ${names[mgr.phase] || ""}`;
}

// 메일함에 한 통 (최근 80통만 보관)
function mgrMail(mgr, title, body, kind) {
  mgr.mails.unshift({ w: mgrWhen(mgr), t: title, b: body || "", k: kind || "" });
  if (mgr.mails.length > 80) mgr.mails.length = 80;
}

// 결정 대기열에 하나 추가. 대기열이 비어야 다음으로 진행할 수 있음
// options: [{ id, label, detail }]
function mgrAsk(mgr, key, title, text, options, data) {
  mgr.queue.push({ id: mgr.qid++, key, title, text, options, data: data || {} });
}

// 방금 올린 결정을 맨 앞으로 (이어지는 결정: 경기 중 개입 다음 작전, 대표팀 다음 경기 등)
function mgrAskFirst(mgr) {
  mgr.queue.unshift(mgr.queue.pop());
}

// 진행 탭에 보여 줄 보고서
function mgrSetReport(mgr, title, lines, extra) {
  mgr.report = { when: mgrWhen(mgr), title, lines, news: (extra && extra.news) || [], fans: (extra && extra.fans) || [] };
}

const mgrClampStat = (v) => clamp(Math.round(v), 0, 100);

// 문구 속 {team} {mgr} 등을 채움
function mgrFill(text, mgr, vars) {
  const v = { team: mgr.team ? mgrShort(mgr.team) : "", mgr: mgr.name, ...(vars || {}) };
  return text.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
}

// ---------------------------------------------
// 새 감독 만들기
// info: { name, bg, age, year, legacy, traits, trust, fans, rep }
// ---------------------------------------------
// 바로 감독으로 시작할 때 첫 시즌: 지금 날짜 기준. 11월부터는 시즌이 끝났으니 다음 해 시즌부터 (최소 2026)
function mgrNowYear() {
  const d = new Date();
  return Math.max(START_YEAR, d.getFullYear() + (d.getMonth() >= 10 ? 1 : 0));
}

function mgrCreate(info) {
  const b = MGR_BACKGROUNDS[info.bg] || MGR_BACKGROUNDS.star;
  const mgr = {
    v: 1,
    name: info.name,
    age: info.age || 45,
    bg: info.bg,
    legacy: info.legacy || null,
    traits: info.traits || {},
    year: info.year || mgrNowYear(), // 인생 2막은 info.year (은퇴한 해 기준)
    team: null,
    lastTeam: null,
    phase: "offers",
    trust: info.trust !== undefined ? info.trust : b.trust,
    fans: info.fans !== undefined ? info.fans : b.fans,
    scout: b.scout,
    rep: info.rep !== undefined ? info.rep : b.rep,
    auto: true,
    contract: null,
    league: { teams: {} },
    nextId: 1,
    used: {},
    season: null,
    queue: [],
    qid: 1,
    report: null,
    mails: [],
    history: [],
    career: { w: 0, l: 0, seasons: 0, titles: 0, post: 0, fired: 0, awards: [] },
    fa: [],
    trades: [],
    waiver: [],
    prot: { p20: [], p35: [] },
    ofReal: 1, // 새 리그는 실제 선수 외야 자리가 처음부터 맞음 (outfield.js)
  };
  if (info.look) mgr.look = info.look; // 감독 외모 (v1.16, 고른 경우만. 없으면 이름으로)
  mgrNewLeague(mgr); // season.js
  mgrSeedHist(mgr); // offseason.js: 작년 기록 (라인업 칸 숫자)
  if (mgr.legacy) mgrApplyLegacy(mgr); // legacy.js: 라이벌 감독, 옛 동료
  mgrMakeOffers(mgr, true); // front.js
  mgrAliasSync(mgr); // owner.js: 새 리그라 바뀐 이름 없음
  return mgr;
}
