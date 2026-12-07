// =============================================
// roster.js : 감독 모드 선수단
// 선수·구단 만들기, 1군 등록과 말소, 코치 추천 라인업
// 선수 한 명 = { id, name, age, bat, pos, stats, pot, grow, pers, sal, yrs, fa, svc, frn, lv, mood, inj, il, fat, form, line, hist, mil }
//   grow(성장유형)·pers(성격)는 화면에 절대 안 보여 줌. pot(잠재력)은 스카우트 평가(mgrPotSeen)로 대충만 보임 (틀릴 수 있음)
//   frn: 0 국내, 1 외국인, 2 아시아쿼터 / lv: 1군·2군 / il: 부상자 명단 / fat: 피로 / form: 요즘 컨디션 / mil: 병역 (develop.js)
// =============================================

const mgrLevel = () => LEAGUES.KBO.level;
const mgrShort = (team) => (mgrAliasMap[team] ? mgrAliasMap[team].short : (MGR_TEAMS[team] || { short: team }).short); // 팔려서 이름 바뀐 구단 (owner.js)
const mgrTeamOf = (mgr, name) => mgr.league.teams[name];
const mgrMy = (mgr) => (mgr.team ? mgr.league.teams[mgr.team] : null);
const mgrFind = (team, id) => team.players.find((p) => p.id === id);
const mgrTeams = (mgr) => MGR_KBO.map((n) => mgr.league.teams[n]);

// 그 자리 기준 종합 능력치 (pos 안 주면 원래 포지션). 좌·중·우는 외야수로 셈
function mgrOvr(p, pos) {
  return calcOvr(p.stats, p.bat ? BATTER_STATS : PITCHER_STATS, mgrPosGroup(pos || p.pos));
}

// 외야 세분화 (v2.2)
// - p.pos 는 "외야수" 그대로 (인원 맞추기·시뮬·선수 모드 공용 표가 다 이 값 씀)
// - p.of 가 주 포지션 (좌익수/중견수/우익수). 화면에 보일 땐 mgrPos(p)
const mgrIsOF = (pos) => MGR_OF.includes(pos);
const mgrPosGroup = (pos) => (mgrIsOF(pos) ? "외야수" : pos);
const mgrPos = (p) => (p && p.of) || (p && p.pos) || "";
const mgrSamePos = (p, pos) => pos === mgrPos(p) || pos === p.pos;

// 능력치 보고 주 포지션 정함: 발·수비 좋으면 중견수, 어깨 좋으면 우익수, 나머지 좌익수
// 무작위 안 씀 (옛 저장 바꿀 때도 늘 같은 결과 나오게). id 로 비슷한 점수만 갈라 줌
function mgrPickOF(p) {
  const s = p.stats;
  const keys = Object.keys(s);
  const avg = keys.reduce((t, k) => t + s[k], 0) / keys.length;
  const tie = ((p.id || 0) * 13) % 3; // 0 중견 / 1 우익 / 2 좌익 쪽으로 1.5 더 줌
  const cf = (s.speed + s.defense) / 2 - avg + 1 + (tie === 0 ? 1.5 : 0);
  const rf = s.arm - avg + (tie === 1 ? 1.5 : 0);
  const lf = (s.power + s.contact) / 2 - avg + (tie === 2 ? 1.5 : 0); // 좌익수 = 방망이 쪽
  if (cf >= rf && cf >= lf) return "중견수";
  return rf >= lf ? "우익수" : "좌익수";
}

// ---------------------------------------------
// 1. 선수 만들기
// ---------------------------------------------

// 가상 한국 이름 하나. 실제 유명 선수와 같은 이름은 피함. used: 이미 쓴 이름 (있으면 그것도 피함)
function mgrFreshName(used) {
  let name = "";
  for (let i = 0; i < 30; i++) {
    name = pick(MGR_NAMES.last) + pick(MGR_NAMES.first);
    if (!MGR_NAME_BLOCK.includes(name) && !REAL_NAME_SET.has(name) && !(used && used[name])) break;
  }
  return name;
}

function mgrRandomName(mgr, frn) {
  if (frn === 1) return fakeName("MLB");
  if (frn === 2) return fakeName("NPB");
  const name = mgrFreshName(mgr.used);
  mgr.used[name] = 1;
  return name;
}

// 목표 OVR에 맞는 능력치 7개. 선수마다 잘하는 것 하나, 못하는 것 하나가 있음
function mgrMakeStats(bat, pos, target) {
  const names = bat ? BATTER_STATS : PITCHER_STATS;
  const keys = Object.keys(names);
  const focus = POSITION_FOCUS[pos] || [];
  const stats = {};
  for (const k of keys) stats[k] = target + randomInt(-8, 8) + (focus.includes(k) ? 3 : 0);
  const up = pick(keys);
  const down = pick(keys.filter((k) => k !== up));
  stats[up] += randomInt(4, 10);
  stats[down] -= randomInt(4, 10);
  if (pos === "포수") stats.speed -= 8;
  if (pos === "불펜") stats.stamina -= 8;
  const gap = target - calcOvr(stats, names, pos);
  for (const k of keys) stats[k] = clamp(Math.round(stats[k] + gap), 20, 99);
  return stats;
}

// 연봉 (만원). 연차 낮으면 싸고, FA 계약이면 비쌈
function mgrSalary(p) {
  const ovr = mgrOvr(p);
  let sal = 3300 + Math.pow(Math.max(0, ovr - 48), 2.6) * 36;
  // 실제 KBO 시세 기준: FA는 주전급이면 연 8억~28억 (계약금 포함 연평균), 서비스타임 짧은 선수는 잘해도 5억 안팎
  if (p.frn)
    sal = mgrFrnSalary(p, sal); // salary.js: 신규 100만 달러·재계약 상한, 아시아쿼터 20만 달러
  else if (p.fa) sal = Math.min(300000, Math.max(sal * 1.6, ovr >= 55 ? 50000 + (ovr - 55) * 12000 : 0));
  else if (p.svc < 4) sal = Math.min(50000, sal * 0.35);
  else if (p.svc < MGR_RULES.faYears) sal = Math.min(120000, sal * 0.9);
  return Math.max(MGR_RULES.minSalary, Math.round(sal / 100) * 100);
}

// o: { pos, ovr, age, lv, frn, svc, name }
function mgrNewPlayer(mgr, o) {
  const of = mgrIsOF(o.pos) ? o.pos : null; // 실제 선수 데이터에 좌익수/중견수/우익수로 적힌 경우
  if (of) o = { ...o, pos: "외야수" };
  const bat = o.pos !== "선발" && o.pos !== "불펜";
  const ovr = clamp(Math.round(o.ovr), 35, 88);
  const age = o.age;
  const frn = o.frn || 0;
  const p = {
    id: mgr.nextId++,
    name: o.name || mgrRandomName(mgr, frn),
    age,
    bat,
    pos: o.pos,
    stats: mgrMakeStats(bat, o.pos, ovr),
    pot: age <= 26 ? clamp(ovr + randomInt(1, Math.max(3, 30 - (age - 18) * 3)), ovr, 92) : ovr + randomInt(0, 2),
    grow: pick(["early", "normal", "normal", "late"]),
    pers: pick(Object.keys(MGR_PERS)),
    sal: 0,
    yrs: 1,
    fa: false,
    svc: o.svc !== undefined ? o.svc : frn ? randomInt(0, 2) : clamp(age - randomInt(21, 25), 0, 20),
    frn,
    lv: o.lv || 2,
    mood: 55,
    inj: 0,
    il: false,
    fat: 0,
    form: 0,
    line: null,
    hist: [],
    mil: 0,
  };
  p.mil = mgrMilInit(p, Math.random()); // develop.js
  // 이미 FA 자격을 채운 선수는 FA 계약 중인 걸로 시작 (해마다 몇 명씩 시장에 나오게)
  if (!frn && p.svc >= MGR_RULES.faYears) {
    p.fa = true;
    p.yrs = randomInt(1, 4);
  }
  p.sal = mgrSalary(p);
  if (o.pos === "외야수") p.of = of || mgrPickOF(p);
  // 자리를 정해서 만든 외야수는 그 자리 색깔을 조금 입힘 (중견 = 발, 우익 = 어깨, 좌익 = 방망이)
  const tilt = { "중견수": { speed: 4, defense: 2 }, "우익수": { arm: 5 }, "좌익수": { power: 2, defense: -2 } }[of];
  if (tilt) for (const k in tilt) p.stats[k] = clamp(p.stats[k] + tilt[k], 20, 99);
  return p;
}

// ---------------------------------------------
// 2. 구단 만들기 (68명: 1군 타자 15 + 투수 14, 2군 39)
// tier: 구단 전력 차이 (-3 ~ +3)
// ---------------------------------------------
function mgrMakeTeam(mgr, name, tier) {
  const info = MGR_TEAMS[name];
  const boss = MANAGERS[name] || { name: pick(NEW_MANAGER_NAMES), style: "talk" };
  const team = {
    name,
    players: [],
    lineup: [],
    rot: [],
    closer: 0,
    setup: [],
    roles: {},
    army: [],
    w: 0,
    l: 0,
    rs: 0,
    ra: 0,
    log: "",
    mgrName: boss.name,
    mgrStyle: boss.style,
    gm: "contend",
    budget: Math.round(mgrCap(mgr.year) * info.money),
    tact: { steal: boss.style === "run" ? 2 : 1, bunt: boss.style === "run" ? 2 : 1, hook: boss.style === "pitch" ? 2 : 1 },
  };
  const g = (mean, sd) => mean + gauss() * sd;
  const prime = () => clamp(Math.round(g(28.5, 3.2)), 22, 37);
  const add = (pos, ovr, age, lv, frn) => team.players.push(mgrNewPlayer(mgr, { pos, ovr, age, lv, frn }));

  // 1군 주전 타자 9 (그중 한 자리는 외국인 타자)
  const frnSlot = pick([1, 5, 8]);
  ["포수", "1루수", "2루수", "3루수", "유격수", "좌익수", "중견수", "우익수", pick(["1루수", "외야수"])].forEach((pos, i) => {
    if (i === frnSlot) add(pos, g(69, 4), randomInt(26, 32), 1, 1);
    else add(pos, g(61 + tier, 4.5), prime(), 1);
  });
  // 1군 백업 타자 6
  ["포수", pick(["2루수", "유격수"]), pick(["3루수", "2루수"]), "중견수", "우익수", "1루수"].forEach((pos) => {
    add(pos, g(54 + tier * 0.6, 3.5), clamp(Math.round(g(27, 4)), 20, 36), 1);
  });
  // 1군 선발 5 (외국인 2)
  for (let i = 0; i < 5; i++) {
    if (i < 2) add("선발", g(69, 4), randomInt(26, 32), 1, 1);
    else add("선발", g(60 + tier, 4.5), prime(), 1);
  }
  // 1군 불펜 9 (마무리 1, 필승조 2, 아시아쿼터 1, 나머지 5)
  add("불펜", g(65 + tier, 3), prime(), 1);
  for (let i = 0; i < 2; i++) add("불펜", g(61 + tier, 3), prime(), 1);
  add("불펜", g(61, 3.5), randomInt(24, 31), 1, 2);
  for (let i = 0; i < 5; i++) add("불펜", g(55 + tier * 0.6, 3.5), clamp(Math.round(g(27, 4)), 20, 36), 1);
  // 2군 39 = 타자 19 + 투수 20 (유망주 반, 만년 2군 반)
  const farm = { "포수": 4, "1루수": 2, "2루수": 3, "3루수": 2, "유격수": 2, "외야수": 6, "선발": 8, "불펜": 12 };
  Object.keys(farm)
    .flatMap((pos) => Array(farm[pos]).fill(pos))
    .forEach((pos) => {
      if (Math.random() < 0.55) add(pos, g(47, 3.5), randomInt(19, 23), 2);
      else add(pos, g(52, 2.5), randomInt(25, 32), 2);
    });
  // 2군 하위권 일부는 육성선수 (salary.js)
  for (const p of team.players) if (p.lv === 2 && mgrOvr(p) < 47 && p.age <= 23 && Math.random() < 0.4) p.ys = 1;
  mgrRealFill(mgr, team);
  mgrPayFit(mgr, team, info.pay); // salary.js: 실제 연봉 총액 수준으로
  mgrCoachInit(mgr, team); // coach.js
  mgrCoachLineup(team);
  return team;
}

// 실제 선수 넣기 (js/data/real-players.js): 같은 자리·같은 외국인 구분의 가상 선수와 바꿈
// 1군 자리부터 채우고, 그해 은퇴했을 나이면 안 넣음. 이 선수들도 나중엔 똑같이 늙고 은퇴함
function mgrRealFill(mgr, team) {
  const list = realList("KBO").filter((r) => r.team === team.name && realActive(r, mgr.year));
  for (const r of [...list].sort((a, b) => b.ovr - a.ovr)) {
    const pos = REAL_POS[r.pos] || r.pos;
    const same = (p) => !p.real && (p.frn || 0) === r.frn;
    let pool = team.players.filter((p) => same(p) && p.pos === mgrPosGroup(pos));
    if (!pool.length) pool = team.players.filter((p) => same(p) && p.bat === r.bat);
    if (!pool.length) continue;
    // 육성선수는 2군 자리로, 나머지는 1군 자리부터
    const old = mgrBest(pool, (p) => (p.lv === (r.ys ? 2 : 1) ? 100 : 0) - Math.abs(mgrOvr(p) - r.ovr));
    const p = mgrNewPlayer(mgr, { pos, ovr: r.ovr, age: mgr.year - r.born, lv: r.ys ? 2 : old.lv, frn: r.frn, name: r.name });
    p.real = 1;
    if (r.ys) p.ys = 1;
    mgrRealDeal(mgr, p);
    team.players[team.players.indexOf(old)] = p;
  }
}

// 실제 다년 계약 (real-players.js REAL_DEALS): 연봉 = 총액 연평균, 남은 해, 프랜차이즈 연차
let mgrDealMap = null;
function mgrRealDeal(mgr, p) {
  if (!mgrDealMap) {
    mgrDealMap = {};
    for (const x of REAL_DEALS.split(";")) {
      const [name, total, yrs, end, f] = x.split("/");
      mgrDealMap[name] = { total: +total, yrs: +yrs, end: +end, f: f === "f" };
    }
  }
  const d = mgrDealMap[p.name];
  // 이름 같은 유망주·육성선수가 스타 계약을 받지 않게 (박건우·김현수 등 동명이인, v1.15c)
  if (d && (p.ys || mgrOvr(p) < 50)) return;
  if (!d || d.end < mgr.year || d.end - d.yrs + 1 > mgr.year + 1) return;
  p.sal = Math.round((d.total * 10000) / d.yrs / 100) * 100;
  p.rd = 1; // 실제 계약 (새 리그 연봉 맞출 때 안 건드림)
  p.fa = true;
  p.yrs = d.end - mgr.year + 1;
  p.tY0 = d.f ? Math.max(MGR_FRANCHISE_YRS, p.svc) : Math.max(0, mgr.year - (d.end - d.yrs + 1));
}

// ---------------------------------------------
// 3. 1군 등록·말소
// ---------------------------------------------

const mgrCanPlay = (p) => p.lv === 1 && !p.il;
const mgrActive = (team) => team.players.filter(mgrCanPlay);

// 확대 엔트리: 9월부터 가을야구까지. 그 전(캠프~8월)과 비시즌은 일반 엔트리
const mgrExpanded = (mgr) => (mgr.phase === "season" && mgr.season.mi >= 5) || mgr.phase === "post";
function mgrActiveLimit(mgr) {
  return mgrExpanded(mgr) ? MGR_RULES.activeSept : MGR_RULES.active;
}

// 등록: 성공하면 "", 안 되면 이유
function mgrPromote(mgr, team, id) {
  const p = mgrFind(team, id);
  if (!p || p.lv === 1) return "이미 1군이에요.";
  if (p.il || p.inj >= 1) return "부상 중이라 등록할 수 없어요.";
  if (p.ban) return `출장정지 중이에요. ${p.ban}달 더 쉬어야 해요.`;
  if (p.down === mgr.season.mi && mgr.phase === "season")
    return "1군에서 말소되면 10일이 지나야 다시 등록할 수 있어요. 게임은 한 달씩 진행되니 다음 달부터 올릴 수 있어요. (부상자 명단은 예외)";
  if (p.ys && !mgrYsOpen(mgr)) return "육성선수는 5월 1일부터 정식 선수로 바꿔 1군에 올릴 수 있어요.";
  if (mgrActive(team).length >= mgrActiveLimit(mgr)) return `1군 엔트리 ${mgrActiveLimit(mgr)}명이 꽉 찼어요. 먼저 한 명을 말소해 주세요.`;
  if (p.ys) mgrYsConvert(mgr, team, p);
  p.lv = 1;
  return "";
}

function mgrDemote(mgr, team, id) {
  const p = mgrFind(team, id);
  if (!p || p.lv === 2) return "이미 2군이에요.";
  const risk = mgrRegRisk(mgr, p); // winter.js: FA 직전 선수 등록일수
  p.lv = 2;
  p.down = mgr.season.mi;
  if (risk) {
    p.mood = mgrClampStat(p.mood - 10); // FA가 1년 밀리게 됨
    p.regHurt = mgr.year;
  }
  // 시즌 중 부진해서 내려가면 조정 기간 (퓨처스에서 감 잡으면 풀림, futures.js). 본인은 좀 서운함
  const l = p.line;
  const cold = (p.form || 0) <= -2 || (l && (p.bat ? l.PA >= 30 && l.OPS < 0.62 : l.outs >= 30 && l.ERA >= 6));
  if (mgr.phase === "season" && cold && !p.adj) {
    p.adj = 1;
    p.mood = mgrClampStat(p.mood - 3);
  }
  return "";
}

// 코치가 알아서 엔트리 맞춤: 모자라면 2군에서 올리고, 넘치면 내림
// 다른 구단은 항상 이걸로, 내 구단은 '코치에게 맡기기'가 켜져 있을 때
function mgrAutoRoster(mgr, team) {
  const limit = mgrActiveLimit(mgr);
  const notes = [];
  const needPit = Math.round(limit * 0.48);
  for (let guard = 0; guard < 20; guard++) {
    const act = mgrActive(team);
    if (act.length >= limit) break;
    const pits = act.filter((p) => !p.bat).length;
    const wantBat = pits >= needPit;
    const pool = team.players.filter(
      (p) => p.lv === 2 && !p.il && !p.ban && !(p.inj >= 1) && !p.rehab && p.down !== mgr.season.mi && (!p.ys || mgrYsOpen(mgr)),
    );
    if (!pool.length) break;
    // 포수가 2명 안 되면 포수부터
    const noCatcher = act.filter((p) => p.pos === "포수").length < 2;
    let cands = pool.filter((p) => (noCatcher ? p.pos === "포수" : p.bat === wantBat));
    if (!cands.length) cands = pool;
    const up = cands.reduce((a, b) => (mgrOvr(b) > mgrOvr(a) ? b : a));
    if (up.ys) mgrYsConvert(mgr, team, up);
    up.lv = 1;
    notes.push(`${up.name} 1군 등록`);
  }
  for (let guard = 0; guard < 20; guard++) {
    const act = mgrActive(team);
    if (act.length <= limit) break;
    const used = new Set([...team.lineup.map((s) => s.id), ...team.rot, team.closer, ...team.setup]);
    const pits = act.filter((p) => !p.bat).length;
    let cands = act.filter((p) => !used.has(p.id) && !p.frn && p.bat === pits <= needPit);
    if (!cands.length) cands = act.filter((p) => !used.has(p.id) && !p.frn);
    if (!cands.length) cands = act.filter((p) => !p.frn);
    const down = cands.reduce((a, b) => (mgrOvr(b) < mgrOvr(a) ? b : a));
    down.lv = 2;
    down.down = mgr.season.mi;
    notes.push(`${down.name} 1군 말소`);
  }
  return notes;
}

// 1군 타자·투수 수가 한쪽으로 쏠려서 라인업·로테이션을 못 짜면 코치가 맞춰 줌 (v1.15b)
// 타자 10명(선발 9 + 1), 투수 9명(선발 5 + 불펜 4)은 있어야 함. 엔트리가 꽉 찼으면 남는 쪽에서 안 쓰는 선수를 말소
const MGR_MIX_MIN = { bat: 10, pit: 9 };
function mgrCoachMix(mgr, team) {
  const notes = [];
  const S = mgr.season;
  const ok2 = (p) => p.lv === 2 && !p.il && !p.ban && !(p.inj >= 1) && !p.rehab && p.down !== S.mi && (!p.ys || mgrYsOpen(mgr));
  for (let guard = 0; guard < 12; guard++) {
    const act = mgrActive(team);
    const bats = act.filter((p) => p.bat).length;
    const pits = act.length - bats;
    const needBat = bats < MGR_MIX_MIN.bat ? true : pits < MGR_MIX_MIN.pit ? false : null;
    if (needBat === null) break;
    const pool = team.players.filter((p) => ok2(p) && p.bat === needBat);
    if (!pool.length) break;
    if (act.length >= mgrActiveLimit(mgr)) {
      // 남는 쪽이 최소 인원보다 많을 때만 내림
      if (needBat ? pits <= MGR_MIX_MIN.pit : bats <= MGR_MIX_MIN.bat) break;
      const used = new Set([...team.lineup.map((s) => s.id), ...team.rot, team.closer, ...team.setup]);
      let cands = act.filter((p) => p.bat !== needBat && !used.has(p.id) && !p.frn);
      if (!cands.length) cands = act.filter((p) => p.bat !== needBat && !p.frn);
      if (!cands.length) break;
      const down = cands.reduce((a, b) => (mgrOvr(b) < mgrOvr(a) ? b : a));
      down.lv = 2;
      down.down = S.mi;
      notes.push(`${down.name} 1군 말소`);
    }
    const up = pool.reduce((a, b) => (mgrOvr(b) > mgrOvr(a) ? b : a));
    if (up.ys) mgrYsConvert(mgr, team, up);
    up.lv = 1;
    notes.push(`${up.name} 1군 등록`);
  }
  return notes;
}

// ---------------------------------------------
// 4. 코치 추천 라인업
// ---------------------------------------------

// 원래 자리가 아닌 곳에 세우면 수비가 얼마나 깎이는지
function mgrPosFit(p, pos) {
  if (pos === "지명타자" || mgrSamePos(p, pos)) return 0;
  // 외야끼리: 코너 → 중견은 수비 범위 넓어서 많이 깎임, 중견 → 코너는 거의 그대로, 좌 → 우는 어깨 탓에 조금
  if (mgrIsOF(pos) && p.pos === "외야수") {
    if ((p.ofx || []).includes(pos)) return 1; // 전에 주 포지션이던 자리 (포지션 전환 뒤)
    const from = mgrPos(p);
    const base = pos === "중견수" ? 6 : from === "중견수" ? 1 : pos === "우익수" ? 3 : 2;
    const t = p.ofT && p.ofT.to === pos ? p.ofT : null; // 전환 훈련 중이면 익힌 만큼 덜 깎임
    return t ? Math.max(1, base * (1 - t.prog / mgrOfNeed(p, pos))) : base;
  }
  if (mgrIsOF(pos)) return (p.pos === "포수" ? 14 : 9) + (pos === "중견수" ? 3 : 0);
  if (pos === "포수") return 30;
  if (pos === "1루수") return 3;
  const inf = ["2루수", "3루수", "유격수"];
  if (inf.includes(pos) && inf.includes(p.pos)) return pos === "유격수" ? 8 : 5;
  return p.pos === "포수" ? 20 : 12;
}

const mgrHit = (p) => p.stats.contact * 0.34 + p.stats.power * 0.3 + p.stats.eye * 0.22 + p.stats.speed * 0.06 + p.stats.clutch * 0.08;

// 그 자리에 세웠을 때 가치: 타격 + 수비 (포수·유격수는 수비 비중 큼)
function mgrBatValue(p, pos) {
  const hit = mgrHit(p);
  if (pos === "지명타자") return hit;
  const w = { "포수": 0.45, "유격수": 0.4, "2루수": 0.32, "3루수": 0.28, "중견수": 0.32, "우익수": 0.24, "좌익수": 0.2, "외야수": 0.25, "1루수": 0.12 }[pos];
  const s = p.stats;
  // 중견수는 발(수비 범위), 우익수는 어깨(3루 송구)가 더 중요
  const raw = pos === "중견수" ? s.defense * 0.45 + s.speed * 0.4 + s.arm * 0.15 : pos === "우익수" ? s.defense * 0.4 + s.arm * 0.6 : (s.defense + s.arm) / 2;
  const def = raw - mgrPosFit(p, pos);
  return hit * (1 - w) + def * w;
}

const mgrBest = (list, score) => list.reduce((a, b) => (score(b) > score(a) ? b : a));

// 코치가 보는 타자 값: 능력 + 요즘 컨디션 + 올해 1군 성적 (80타석 넘으면)
function mgrCoachBat(p) {
  const l = p.line;
  const perf = l && l.PA >= 80 ? clamp((l.OPS - 0.72) * 25, -4, 4) : 0;
  return (p.form || 0) * 0.8 + perf;
}
const mgrCoachSlot = (p, pos) =>
  mgrBatValue(p, pos) + mgrCoachBat(p) - (pos !== "지명타자" && !mgrSamePos(p, pos) ? (mgrIsOF(pos) && p.pos === "외야수" ? 1.5 : 4) : 0);
const mgrObp = (p) => p.stats.eye * 0.45 + p.stats.contact * 0.4 + p.stats.speed * 0.15;
const mgrSlg = (p) => p.stats.power * 0.6 + p.stats.contact * 0.25 + p.stats.clutch * 0.15;

function mgrCoachLineup(team) {
  const bats = team.players.filter((p) => p.bat && mgrCanPlay(p));
  const used = new Set();
  const chosen = [];
  // 1) 구하기 어려운 자리부터 채움
  for (const pos of ["포수", "유격수", "중견수", "2루수", "3루수", "우익수", "좌익수", "1루수", "지명타자"]) {
    const pool = bats.filter((p) => !used.has(p.id));
    if (!pool.length) break;
    const p = mgrBest(pool, (x) => mgrCoachSlot(x, pos));
    used.add(p.id);
    chosen.push({ p, pos });
  }
  // 2) 다듬기: 벤치 선수와 바꾸거나 두 선수 자리를 맞바꿔서 합계가 오르면 바꿈
  for (let round = 0, moved = true; moved && round < 6; round++) {
    moved = false;
    for (const c of chosen)
      for (const b of bats) {
        if (used.has(b.id) || mgrCoachSlot(b, c.pos) <= mgrCoachSlot(c.p, c.pos) + 0.05) continue;
        used.delete(c.p.id);
        used.add(b.id);
        c.p = b;
        moved = true;
      }
    for (let i = 0; i < chosen.length; i++)
      for (let j = i + 1; j < chosen.length; j++) {
        const x = chosen[i];
        const y = chosen[j];
        if (mgrCoachSlot(x.p, y.pos) + mgrCoachSlot(y.p, x.pos) <= mgrCoachSlot(x.p, x.pos) + mgrCoachSlot(y.p, y.pos) + 0.05) continue;
        [x.p, y.p] = [y.p, x.p];
        moved = true;
      }
  }
  // 3) 타순 (세이버 타순): 제일 잘 치는 셋을 1·2·4번에. 4번은 그중 장타, 1번은 출루. 다음 둘은 3·5번, 나머지는 잘 치는 순
  const hit = (c) => mgrHit(c.p) + mgrCoachBat(c.p);
  const rank = [...chosen].sort((a, b) => hit(b) - hit(a));
  const top = rank.slice(0, 3);
  const order = [];
  if (top.length === 3) {
    const four = mgrBest(top, (c) => mgrSlg(c.p));
    const two = top.filter((c) => c !== four);
    const one = mgrBest(two, (c) => mgrObp(c.p));
    const mid = rank.slice(3, 5).sort((a, b) => mgrSlg(b.p) - mgrSlg(a.p));
    order.push(
      one,
      two.find((c) => c !== one),
      mid[1] || mid[0],
      four,
      mid[1] ? mid[0] : null,
    );
    order.push(...rank.slice(5));
  } else order.push(...rank);
  team.lineup = order.filter(Boolean).map((c) => ({ id: c.p.id, pos: c.pos }));

  // 투수: 선발 5 (선발 능력 + 체력 + 컨디션), 마무리 (불펜 능력 + 멘탈), 필승조 2
  const pits = team.players.filter((p) => !p.bat && mgrCanPlay(p));
  const spV = (p) => mgrOvr(p, "선발") + (p.form || 0) * 0.5 + (p.stats.stamina - 55) * 0.08 - (p.pos === "선발" ? 0 : 8);
  const rot = [...pits].sort((a, b) => spV(b) - spV(a)).slice(0, 5);
  team.rot = rot.map((p) => p.id);
  const rpV = (p) => mgrOvr(p, "불펜") + (p.form || 0) * 0.5;
  const pen = pits.filter((p) => !rot.includes(p)).sort((a, b) => rpV(b) - rpV(a));
  const close = pen.length ? mgrBest(pen.slice(0, 3), (p) => rpV(p) + (p.stats.mental || 50) * 0.06) : null;
  team.closer = close ? close.id : 0;
  team.setup = pen
    .filter((p) => p !== close)
    .slice(0, 2)
    .map((p) => p.id);
  team.setupN = 2;
  mgrAssignRoles(team, true);
}

// 라인업에서 못 뛰는 선수(부상·말소)만 갈아 끼움. 바뀐 내용을 글로 돌려줌
function mgrFixLineup(team) {
  const notes = [];
  if (team.lineup.length !== 9) {
    mgrCoachLineup(team);
    return ["코치진이 라인업을 새로 짬"];
  }
  const inLineup = () => new Set(team.lineup.map((s) => s.id));
  for (const slot of team.lineup) {
    const cur = mgrFind(team, slot.id); // 트레이드·방출로 없어진 선수면 null
    if (cur && mgrCanPlay(cur)) continue;
    const pool = team.players.filter((p) => p.bat && mgrCanPlay(p) && !inLineup().has(p.id));
    if (!pool.length) continue;
    const sub = mgrBest(pool, (x) => mgrBatValue(x, slot.pos));
    notes.push(`${cur ? `${cur.name} 대신 ` : ""}${sub.name}${josaOf(sub.name, "이")} ${slot.pos} 자리에 들어감`);
    slot.id = sub.id;
  }
  const ok = (id) => {
    const p = mgrFind(team, id);
    return p && !p.bat && mgrCanPlay(p);
  };
  team.rot = team.rot.filter(ok);
  const pits = team.players.filter((p) => !p.bat && mgrCanPlay(p));
  while (team.rot.length < 5) {
    const pool = pits.filter((p) => !team.rot.includes(p.id));
    if (!pool.length) break;
    const sps = pool.filter((p) => p.pos === "선발");
    const sub = sps.length ? mgrBest(sps, (x) => mgrOvr(x)) : mgrBest(pool, (x) => x.stats.stamina - (x.id === team.closer ? 30 : 0));
    team.rot.push(sub.id);
    notes.push(`${sub.name}${josaOf(sub.name, "이")} 선발 로테이션에 들어감`);
  }
  const pen = pits.filter((p) => !team.rot.includes(p.id)).sort((a, b) => mgrOvr(b, "불펜") - mgrOvr(a, "불펜"));
  if (!ok(team.closer) || team.rot.includes(team.closer)) {
    const sub = pen.find((p) => !team.setup.includes(p.id)) || pen[0];
    if (sub) {
      team.closer = sub.id;
      notes.push(`${sub.name}${josaOf(sub.name, "이")} 마무리를 맡음`);
    }
  }
  team.setup = team.setup.filter((id) => ok(id) && !team.rot.includes(id) && id !== team.closer);
  // 셋업맨은 감독이 정해 둔 인원(setupN, 기본 2명)까지만 채움
  const want = team.setupN === undefined ? 2 : team.setupN;
  while (team.setup.length < want) {
    const sub = pen.find((p) => p.id !== team.closer && !team.setup.includes(p.id));
    if (!sub) break;
    team.setup.push(sub.id);
  }
  mgrAssignRoles(team, false);
  return notes;
}

// ---------------------------------------------
// 5. 불펜 보직과 벤치 역할
// team.roles: 선수 id → 역할 (MGR_PEN_ROLES / MGR_BENCH_ROLES 키). 마무리·셋업맨만 team.closer / team.setup 에 따로 있음
// ---------------------------------------------

// 선수의 지금 역할. start: 선발 타자, sp: 선발 투수, 나머지는 보직 키
function mgrRoleKey(team, p) {
  const saved = team.roles && team.roles[p.id];
  if (p.bat) return team.lineup.some((s) => s.id === p.id) ? "start" : MGR_BENCH_ROLES[saved] ? saved : "sub";
  if (team.rot.includes(p.id)) return "sp";
  if (team.closer === p.id) return "closer";
  if (team.setup.includes(p.id)) return "setup";
  if (MGR_PEN_ROLES[saved] && saved !== "closer" && saved !== "setup") return saved;
  return p.pos === "선발" ? "long" : "chase"; // 정해 준 적 없으면 기본값
}

// 벤치 타자 (1군인데 선발 라인업에 없는 타자)
function mgrBench(team) {
  const ids = new Set(team.lineup.map((s) => s.id));
  return team.players.filter((p) => p.bat && mgrCanPlay(p) && !ids.has(p.id));
}

// 보직 정리. all: 코치가 전부 새로 정함 (다른 구단, 코치 추천 버튼) / 아니면 팀을 떠난 선수만 지움
function mgrAssignRoles(team, all) {
  if (!team.roles) all = true; // 보직이 없던 예전 저장
  if (!all) {
    for (const id of Object.keys(team.roles)) if (!mgrFind(team, Number(id))) delete team.roles[id];
    return;
  }
  const roles = (team.roles = {});
  // 불펜: 제일 좋은 둘은 필승조, 선발 요원(없으면 체력 좋은 투수)은 롱릴리프, 제일 처지는 투수는 패전조, 나머지는 추격조
  const late = new Set([...team.rot, team.closer, ...team.setup]);
  const pen = team.players.filter((p) => !p.bat && mgrCanPlay(p) && !late.has(p.id)).sort((a, b) => mgrOvr(b, "불펜") - mgrOvr(a, "불펜"));
  const longMan = pen.length >= 4 ? pen.find((p) => p.pos === "선발") || mgrBest(pen.slice(2), (p) => p.stats.stamina) : null;
  const rest = pen.filter((p) => p !== longMan);
  const mops = rest.length >= 7 ? 2 : rest.length >= 4 ? 1 : 0;
  rest.forEach((p, i) => (roles[p.id] = i < 2 ? "win" : i >= rest.length - mops ? "mop" : "chase"));
  if (longMan) roles[longMan.id] = "long";
  // 벤치: 제일 잘 치는 타자는 대타, 수비 좋은 선수는 대수비, 발 빠른 선수는 대주자. 포수는 백업으로 둠
  const bench = mgrBench(team).filter((p) => p.pos !== "포수");
  const give = (key, score, min) => {
    const pool = bench.filter((p) => !roles[p.id]);
    if (!pool.length) return;
    const p = mgrBest(pool, score);
    if (score(p) >= min) roles[p.id] = key;
  };
  give("ph", mgrHit, 0);
  give("def", (p) => (p.stats.defense + p.stats.arm) / 2, 0);
  give("run", (p) => p.stats.speed, 62);
}

// 불펜 투수 한 명의 보직을 바꿈. 마무리는 1명, 셋업맨은 2명까지라 넘치면 원래 있던 투수가 필승조로 감
function mgrSetPenRole(team, id, key) {
  if (!MGR_PEN_ROLES[key] || team.rot.includes(id)) return;
  if (!team.roles) mgrAssignRoles(team, true);
  if (team.closer === id) team.closer = 0;
  team.setup = team.setup.filter((x) => x !== id);
  delete team.roles[id];
  if (key === "closer") {
    if (team.closer) team.roles[team.closer] = "win";
    team.closer = id;
  } else if (key === "setup") {
    team.setup.push(id);
    while (team.setup.length > 2) team.roles[team.setup.shift()] = "win";
  } else team.roles[id] = key;
  team.setupN = team.setup.length;
}

// 벤치 타자 한 명의 역할을 바꿈
function mgrSetBenchRole(team, id, key) {
  if (!MGR_BENCH_ROLES[key]) return;
  if (!team.roles) mgrAssignRoles(team, true);
  team.roles[id] = key;
}

// 라인업 탭에서 두 자리를 맞바꿈 (끌어다 놓기, 눌러서 바꾸기 공통). 바꿨으면 true
// 자리 이름: "L:타순 칸" 선발 타자, "B:선수 id" 벤치 타자, "R:선발 순서" 선발 투수, "P:선수 id" 불펜 투수
// 타자끼리, 투수끼리만 바꿀 수 있음
function mgrSwapSpots(team, a, b) {
  if (a === b) return false;
  if (!team.roles) mgrAssignRoles(team, true);
  const roles = team.roles;
  const kinds = a[0] + b[0];
  const va = Number(a.slice(2));
  const vb = Number(b.slice(2));
  // 불펜 보직에서 빼기 (마무리·셋업맨 포함)
  const strip = (id) => {
    if (team.closer === id) team.closer = 0;
    team.setup = team.setup.filter((x) => x !== id);
    delete roles[id];
  };

  // 타순 맞바꾸기 (수비 위치도 같이 따라감)
  if (kinds === "LL") {
    const lu = team.lineup;
    if (!lu[va] || !lu[vb]) return false;
    [lu[va], lu[vb]] = [lu[vb], lu[va]];
    return true;
  }
  // 벤치 타자가 선발 자리에 들어감. 빠진 주전은 벤치에서 백업부터
  if (kinds === "LB" || kinds === "BL") {
    const slot = team.lineup[a[0] === "L" ? va : vb];
    const p = mgrFind(team, a[0] === "B" ? va : vb);
    if (!slot || !p || !p.bat || !mgrCanPlay(p) || team.lineup.some((s) => s.id === p.id)) return false;
    delete roles[slot.id];
    delete roles[p.id];
    slot.id = p.id;
    return true;
  }
  // 벤치끼리는 역할을 맞바꿈
  if (kinds === "BB") {
    const [ra, rb] = [roles[va], roles[vb]];
    if (ra === rb) return false;
    for (const [id, r] of [
      [va, rb],
      [vb, ra],
    ]) {
      if (r) roles[id] = r;
      else delete roles[id];
    }
    return true;
  }
  // 선발 순서 맞바꾸기
  if (kinds === "RR") {
    const rot = team.rot;
    if (va >= rot.length || vb >= rot.length) return false;
    [rot[va], rot[vb]] = [rot[vb], rot[va]];
    return true;
  }
  // 불펜 투수가 선발 자리에 들어감. 빠진 선발은 불펜 기본 보직으로 (마무리가 선발로 가면 마무리 자리는 빔)
  if (kinds === "RP" || kinds === "PR") {
    const i = a[0] === "R" ? va : vb;
    const p = mgrFind(team, a[0] === "P" ? va : vb);
    if (!p || p.bat || !mgrCanPlay(p) || team.rot.includes(p.id)) return false;
    strip(p.id);
    if (i < team.rot.length) {
      delete roles[team.rot[i]];
      team.rot[i] = p.id;
    } else team.rot.push(p.id);
    return true;
  }
  // 불펜끼리는 보직을 맞바꿈
  if (kinds === "PP") {
    const [pa, pb] = [mgrFind(team, va), mgrFind(team, vb)];
    if (!pa || !pb || pa.bat || pb.bat) return false;
    const [ra, rb] = [mgrRoleKey(team, pa), mgrRoleKey(team, pb)];
    if (ra === rb || ra === "sp" || rb === "sp") return false;
    strip(va);
    strip(vb);
    for (const [id, key] of [
      [va, rb],
      [vb, ra],
    ]) {
      if (key === "closer") team.closer = id;
      else if (key === "setup") team.setup.push(id);
      else roles[id] = key;
    }
    return true;
  }
  return false;
}

// 라인업이 규칙에 맞는지 (내 구단용). 문제 없으면 빈 목록
function mgrLineupProblems(mgr, team) {
  const out = [];
  const act = mgrActive(team).length;
  const limit = mgrActiveLimit(mgr);
  if (act > limit) out.push(`1군 등록 인원이 ${act}명이에요. ${act - limit}명을 말소해 주세요. (엔트리 ${limit}명)`);
  if (team.lineup.length !== 9) out.push("선발 라인업 9명을 채워 주세요.");
  const ids = team.lineup.map((s) => s.id);
  if (new Set(ids).size !== ids.length) out.push("같은 선수가 라인업에 두 번 들어가 있어요.");
  const need = [...MGR_FIELD].sort().join();
  if (
    team.lineup.length === 9 &&
    team.lineup
      .map((s) => s.pos)
      .sort()
      .join() !== need
  )
    out.push("수비 위치가 겹치거나 빈 자리가 있어요. (포수·1루·2루·3루·유격·좌익·중견·우익·지명타자 각 1명)");
  for (const s of team.lineup) {
    const p = mgrFind(team, s.id);
    if (!p || !mgrCanPlay(p)) out.push(`${p ? p.name + josaOf(p.name, "은") : "빠진 선수가 있어서"} 지금 뛸 수 없어요. 라인업에서 바꿔 주세요.`);
  }
  if (team.rot.length < 5) out.push("선발 로테이션 5명을 채워 주세요.");
  return out;
}

// 감독 눈에 보이는 종합 능력치. 내 선수는 정확히, 다른 구단 선수는 범위로 (mgr.scout: 범위 폭)
function mgrSeen(mgr, p, own) {
  const ovr = mgrOvr(p);
  if (own) return String(ovr);
  const lo = ovr - ((p.id * 7) % (mgr.scout + 1));
  return `${lo}~${lo + mgr.scout}`;
}

// 올해 성적 한 줄
function mgrLineText(p) {
  const l = p.line;
  if (!l) return "";
  if (p.bat) return l.PA ? `타율 ${fmtRate(l.AVG)} ${l.HR}홈런 ${l.RBI}타점` : "";
  return l.outs ? `${l.W}승 ${l.L}패${l.SV ? ` ${l.SV}세이브` : ""} 평균자책 ${l.ERA.toFixed(2)}` : "";
}

// 선수 소개 한 줄 (트레이드·FA 문구용)
// 스카우트·전력분석관이 보는 잠재력 (별 다섯 개 등급). 진짜 값이 아니라 오차가 섞인 의견
// 오차는 선수마다 정해져 있어서 볼 때마다 안 바뀜. 우리 선수는 매일 보니 덜 틀리고, 분석가 출신 감독(scout 2)이면 더 정확
const MGR_POT_GRADES = [
  [76, 5, "리그 스타감"],
  [69, 4, "주전감"],
  [63, 3, "주전 경쟁"],
  [57, 2, "1군 백업감"],
  [0, 1, "2군 자원"],
];
function mgrPotSeen(mgr, p, own) {
  const E = own ? 2 + mgr.scout / 2 : 4 + mgr.scout;
  const err = ((p.id * 13 + 7) % (2 * E + 1)) - E;
  const est = p.pot + err;
  const [, stars, label] = MGR_POT_GRADES.find((g) => est >= g[0]);
  const done = p.age >= 28 || est <= mgrOvr(p) + 1;
  return { stars, label, done, text: `${"★".repeat(stars)}${"☆".repeat(5 - stars)} ${label}${done ? " · 거의 다 큼" : ""}` };
}
const mgrPotText = (mgr, p, own) => `<span class="pot">${mgrPotSeen(mgr, p, own).text}</span>`;

function mgrCard(mgr, p, own) {
  const line = mgrLineText(p);
  return `${p.name} (${mgrPos(p)}, 만 ${p.age}세, 능력 ${mgrSeen(mgr, p, own)}${line ? `, ${line}` : ""})`;
}

// 연봉 상위 40명 합계 (샐러리캡 계산용)
function mgrPayroll(team) {
  // adj: 트레이드 현금·연봉 보조 (비시즌이 열리면 0으로). 프랜차이즈 예외 선수는 절반만 (salary.js)
  const fr = mgrFranchise(team);
  return (
    (team.adj || 0) +
    team.players
      .filter((p) => !p.frn)
      .map((p) => (p === fr ? Math.round(p.sal / 2) : p.sal))
      .sort((a, b) => b - a)
      .slice(0, 40)
      .reduce((s, v) => s + v, 0)
  );
}
