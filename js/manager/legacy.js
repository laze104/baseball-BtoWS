// =============================================
// legacy.js : 인생 2막 (은퇴한 선수가 코치를 거쳐 감독이 됨)
// 선수 모드 역대 랭킹(baseball-ranking)에 남은 기록을 읽어서 감독 시작값을 정함
// 선수 시절 기록 → 평판·팬심, 친정 구단, 라이벌 / 코치 시절 선택 → 감독 성향(traits)
// =============================================

const MGR_COACH_YEARS = 3; // 코치로 보내는 햇수 (한 해에 사건 하나)

// 랭킹에 있는 은퇴 선수 → 2막 정보. 지도자가 될 수 없으면 null (영구 제명)
function mgrLegacyFrom(entry) {
  if (!entry || entry.banned) return null;
  // 친정: KBO에서 제일 오래 뛴 구단
  const count = {};
  for (const h of entry.history || []) if (h.league === "KBO" && MGR_KBO.includes(h.team)) count[h.team] = (count[h.team] || 0) + 1;
  const team = Object.keys(count).sort((a, b) => count[b] - count[a])[0] || (MGR_KBO.includes(entry.team) ? entry.team : "");
  const war = entry.WAR || 0;
  return {
    name: entry.name,
    type: entry.type,
    position: entry.position || "",
    team,
    years: count[team] || 0,
    war,
    rep: entry.hof || war >= 60 ? 5 : war >= 40 ? 4 : war >= 20 ? 3 : war >= 8 ? 2 : 1,
    hof: !!entry.hof,
    retiredNumber: Object.keys(entry.awards || {}).some((k) => k.includes("영구결번")),
    rivalName: entry.rivalName || "",
    nickname: entry.nickname || "",
    champs: entry.champs || 0,
    mvp: entry.MVP || 0,
    retireAge: entry.retireAge,
    retireYear: entry.retireYear || START_YEAR,
    look: entry.look || null, // 도트 얼굴 (avatar.js). 없으면 이름·학교로
    school: entry.school || "",
  };
}

// 선수 시절 한 줄 요약 (2막 고르는 화면)
function mgrLegacyText(L) {
  const bits = [`통산 WAR ${round(L.war, 1)}`];
  if (L.team) bits.push(L.years ? `${mgrShort(L.team)}에서 ${L.years}시즌` : `${mgrShort(L.team)} 출신`);
  if (L.mvp) bits.push(`MVP ${L.mvp}번`);
  if (L.champs) bits.push(`우승 ${L.champs}번`);
  if (L.hof) bits.push("명예의 전당");
  if (L.retiredNumber) bits.push("영구결번");
  return bits.join(" · ");
}

// 코치 시절 사건 뽑기 (한 해에 하나). {pupil} 자리에는 가르치는 선수 이름
function mgrCoachEvents() {
  return pickMany(MGR_COACH_EVENTS, MGR_COACH_YEARS).map((e) => {
    const pupil = mgrFreshName();
    return { text: e.text.replace(/\{pupil\}(이\(가\)|을\(를\))?/g, (m, j) => (j ? mgrJ(pupil, j[0]) : pupil)), options: e.options };
  });
}

// 고른 답 하나의 결과. rep: [잘 풀렸을 때, 안 풀렸을 때]
function mgrCoachPick(opt) {
  const good = Math.random() < 0.55;
  const rep = good ? opt.rep[0] : opt.rep[1];
  const same = opt.rep[0] === opt.rep[1];
  const text = same ? "묵묵히 내 일을 했어요." : good ? "결과가 좋았어요. 구단 안팎에서 이름이 오르내려요." : "뜻대로 풀리진 않았어요. 그래도 배운 게 있어요.";
  return { rep, gain: opt.gain, text: `${text} (평판 ${rep >= 0 ? "+" : ""}${rep})` };
}

// 코치 시절이 끝난 뒤 mgrCreate 에 넘길 값
function mgrLegacyStart(L, results) {
  const traits = {};
  let pts = 0;
  for (const r of results) {
    pts += r.rep;
    traits[r.gain] = (traits[r.gain] || 0) + 1;
  }
  const rep = clamp(L.rep + Math.round(pts / 4), 1, 6);
  const years = MGR_COACH_YEARS + 1;
  return {
    name: L.name,
    bg: L.rep >= 3 ? "star" : "journeyman",
    age: L.retireAge + years,
    year: L.retireYear + years,
    legacy: L,
    traits,
    rep,
    trust: 52 + rep * 2,
    fans: 42 + L.rep * 6,
  };
}

// 2막 감독의 리그 꾸미기 (state.js mgrCreate 에서 부름)
function mgrApplyLegacy(mgr) {
  const L = mgr.legacy;
  // 세월이 흘렀으니 다른 구단 감독도 새 얼굴
  if (mgr.year >= START_YEAR + 4) {
    for (const t of mgrTeams(mgr)) {
      t.mgrName = "";
      t.mgrName = mgrNewBoss(mgr);
      t.mgrStyle = pick(Object.keys(MANAGER_STYLES));
    }
  }
  // 선수 시절 라이벌이 다른 구단 감독으로 와 있음
  if (L.rivalName) {
    const t = pick(mgrTeams(mgr).filter((x) => x.name !== L.team));
    t.mgrName = L.rivalName;
    mgr.rivalTeam = t.name;
    mgrMail(mgr, `${L.rivalName}, ${mgrShort(t.name)} 감독으로`, "선수 시절 라이벌이 먼저 감독이 됐어요. 이제 더그아웃에서 다시 만나요.", "news");
  }
  // 친정 구단 고참 몇 명은 같이 뛰던 후배
  const home = L.team && mgrTeamOf(mgr, L.team);
  if (home) for (const p of shuffle(home.players.filter((x) => !x.frn && x.age >= 30)).slice(0, 3)) p.mate = true;
}
