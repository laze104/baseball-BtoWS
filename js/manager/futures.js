// =============================================
// futures.js : 퓨처스리그 (12팀, 북부·남부 6팀씩, 한 달 20경기 × 6달 = 120경기)
// 10개 구단 2군 + 상무(모든 구단 입대 선수 + 모자라면 가상 선수) + 울산 웨일즈(실제 명단 + 가상 선수)
// 1군 한 달이 끝나면 develop.js mgrDevMonth 에서 mgrFutMonth 를 부름
// mgr.fut = { y, std: { 팀키: { w, l, t, rs, ra } }, ulsan: [선수], sgFill: [상무 가상 선수], mode, rehab, pin: { bat, sp },
//             star: 올스타전, champ: 챔피언결정전, titles: 타이틀, hist: [{ y, champ, ru, n1, s1 }], picks: 올해 울산 영입 수 }
//   팀키: 1군 구단 이름 그대로, 상무는 "상무", 울산은 "울산". 울산·상무 가상 선수는 mgr.league.teams 에 없음
//   선수 칸: p.fline 올해 퓨처스 기록, p.fhist 해마다 퓨처스 기록, p.futT 퓨처스 타이틀 글,
//           p.rehab 부상 복귀 뒤 재활 경기 전, p.adj 조정 기간 (1군 부진으로 내려옴)
// =============================================

const MGR_FUT_N = ["상무", "한화 이글스", "LG 트윈스", "SSG 랜더스", "두산 베어스", "키움 히어로즈"];
const MGR_FUT_S = ["KT 위즈", "NC 다이노스", "롯데 자이언츠", "삼성 라이온즈", "KIA 타이거즈", "울산"];
const MGR_FUT_KEYS = [...MGR_FUT_N, ...MGR_FUT_S];
const MGR_FUT_NAME = { 상무: "상무 피닉스", 울산: "울산 웨일즈", "키움 히어로즈": "고양 히어로즈" };
const mgrFutName = (k) => MGR_FUT_NAME[k] || `${mgrShort(k)} 퓨처스`;
const mgrFutShort = (k) => (k === "상무" || k === "울산" ? k : k === "키움 히어로즈" ? "고양" : mgrShort(k));
const mgrFutLg = (k) => (MGR_FUT_N.includes(k) ? "북부" : "남부");

// 2군 운영 방침 (내 구단만). 유망주 출전 가산점
const MGR_FUT_MODES = {
  dev: { name: "육성 우선", desc: "유망주를 많이 뛰게 함. 빨리 크지만 2군 성적은 떨어짐", kid: 10 },
  bal: { name: "균형", desc: "잘하는 선수 위주로, 유망주도 꾸준히", kid: 3 },
  win: { name: "성적 우선", desc: "베테랑 위주로 이기는 야구. 2군 상위권이면 단장이 조금 반김", kid: -4 },
};
// 부상 복귀 (내 구단만)
const MGR_FUT_REHAB = {
  rehab: { name: "재활 경기 먼저", desc: "복귀한 달은 2군에서 뛰고 다음 달 올림" },
  direct: { name: "바로 1군", desc: "자리 있으면 바로 등록. 첫 달 컨디션이 떨어지고 다시 다칠 위험이 커짐" },
};
const MGR_FUT_TITLES = [
  { k: "AVG", name: "타격왕", bat: true, need: (l) => l.PA >= 250, fmt: (v) => fmtRate(v) },
  { k: "HR", name: "홈런왕", bat: true, fmt: (v) => `${v}개` },
  { k: "RBI", name: "타점왕", bat: true, fmt: (v) => `${v}타점` },
  { k: "ERA", name: "평균자책점왕", bat: false, low: true, need: (l) => l.outs >= 270, fmt: (v) => v.toFixed(2) },
  { k: "W", name: "다승왕", bat: false, fmt: (v) => `${v}승` },
];
const MGR_FUT_PICKS = 2; // 한 해 울산 영입 한도

// ---------------------------------------------
// 1. 팀 만들기 (울산·상무)
// ---------------------------------------------

// 울산 실제 명단 (real-players.js REAL_ULSAN). 끝 칸: "~2026" 그해까지, "~2026>KT 위즈" 다음 해 이적, "2027~" 그해부터
function mgrUlsanReal() {
  return REAL_ULSAN.split(";").map((s) => {
    const [name, pos, born, ovr, span] = s.split("/");
    const r = realParse("울산", [name, pos, born, ovr].join("/"))[0];
    const m = (span || "").match(/^(\d*)~(\d*)(?:>(.+))?$/);
    return { ...r, from: m && m[1] ? Number(m[1]) : 0, to: m && m[2] ? Number(m[2]) : 9999, next: m && m[3] };
  });
}

// 실제 선수 하나를 감독 모드 선수로
function mgrFutReal(mgr, r, lv) {
  const p = mgrNewPlayer(mgr, { pos: REAL_POS[r.pos] || r.pos, ovr: r.ovr, age: mgr.year - r.born, lv, frn: r.frn, name: r.name, svc: 0 });
  p.real = 1;
  if (!r.frn) p.mil = 1; // 다들 병역 끝낸 선수로 침
  return p;
}

// 울산 가상 선수 (방출·미지명 선수 출신)
function mgrUlsanFake(mgr, pos) {
  const vet = Math.random() < 0.5;
  const p = mgrNewPlayer(mgr, { pos, ovr: vet ? 49 + gauss() * 3 : 45 + gauss() * 3, age: vet ? randomInt(27, 33) : randomInt(21, 26), lv: 2, svc: 0 });
  p.mil = vet || Math.random() < 0.5 ? 1 : 0;
  return p;
}

// 울산 35명 맞춤 (타자 17 + 투수 18). 모자란 자리부터 가상 선수
function mgrUlsanTop(mgr, list) {
  const want = { "포수": 3, "1루수": 2, "2루수": 2, "3루수": 2, "유격수": 2, "외야수": 6, "선발": 7, "불펜": 11 };
  for (const pos of Object.keys(want)) {
    let n = list.filter((p) => p.pos === pos).length;
    while (n++ < want[pos]) list.push(mgrUlsanFake(mgr, pos));
  }
}

function mgrUlsanMake(mgr) {
  const list = [];
  for (const r of mgrUlsanReal()) {
    if (mgr.year - r.born > 43) continue;
    if (mgr.year < r.from) continue;
    if (mgr.year > r.to) {
      // 이미 다른 구단으로 간 선수 (최지만 → KT): 그 구단 2군에 넣어 둠
      const t = r.next && mgrTeamOf(mgr, r.next);
      if (t && !t.players.some((p) => p.name === r.name)) t.players.push(mgrFutReal(mgr, r, 2));
      continue;
    }
    list.push(mgrFutReal(mgr, r, 2));
  }
  mgrUlsanTop(mgr, list);
  return list;
}

// 상무 가상 선수: 실제 입대 선수(모든 구단 team.army)가 모자란 만큼. 1군급 선수가 많아서 늘 강함
function mgrSgFill(mgr) {
  const F = mgr.fut;
  const real = mgrTeams(mgr).flatMap(mgrSangmu);
  const all = [...real, ...F.sgFill];
  const need = (bat) => 14 - all.filter((p) => p.bat === bat).length;
  const bats = ["포수", "유격수", "2루수", "3루수", "1루수", "외야수", "외야수", "포수", "외야수", "유격수", "3루수", "외야수", "1루수", "2루수"];
  const pits = ["선발", "선발", "선발", "선발", "선발", "불펜", "불펜", "불펜", "불펜", "불펜", "불펜", "불펜", "불펜", "불펜"];
  for (let i = need(true); i > 0; i--) F.sgFill.push(mgrSgFake(mgr, bats[(14 - i) % bats.length]));
  for (let i = need(false); i > 0; i--) F.sgFill.push(mgrSgFake(mgr, pits[(14 - i) % pits.length]));
}
function mgrSgFake(mgr, pos) {
  const p = mgrNewPlayer(mgr, { pos, ovr: 56 + gauss() * 3, age: randomInt(22, 26), lv: 2 });
  p.mil = 0;
  p.sg = 1; // 상무 가상 선수 표시 (다른 구단 소속이라 침)
  return p;
}

// 퓨처스 새 시즌 (새 리그, 새 시즌, 예전 저장). 울산·상무 명단과 설정은 이어감
function mgrFutInit(mgr) {
  const old = mgr.fut || {};
  mgr.fut = {
    y: mgr.year,
    std: {},
    ulsan: old.ulsan || mgrUlsanMake(mgr),
    sgFill: old.sgFill || [],
    mode: old.mode || "bal",
    rehab: old.rehab || "rehab",
    pin: old.pin || { bat: [], sp: [] },
    star: null,
    champ: null,
    titles: [],
    hist: old.hist || [],
    picks: 0,
  };
  for (const k of MGR_FUT_KEYS) mgr.fut.std[k] = { w: 0, l: 0, t: 0, rs: 0, ra: 0 };
  mgrSgFill(mgr);
  for (const p of [...mgr.fut.ulsan, ...mgr.fut.sgFill]) {
    p.fline = null;
    p.ovr0 = mgrOvr(p);
  }
}

// 그 팀 퓨처스 선수 (부상자 빼고)
function mgrFutPlayers(mgr, key) {
  let list;
  if (key === "상무") list = [...mgrTeams(mgr).flatMap(mgrSangmu), ...mgr.fut.sgFill];
  else if (key === "울산") list = mgr.fut.ulsan;
  else list = mgrTeamOf(mgr, key).players.filter((p) => p.lv === 2);
  return list.filter((p) => !p.il && !p.ban);
}

// 올해 그 팀에서 퓨처스 기록이 있을 수 있는 선수 전부 (1군에 올라간 선수, 부상자 포함). 기록 순위·보관용
function mgrFutAll(mgr, key) {
  if (key === "상무") return [...mgrTeams(mgr).flatMap(mgrSangmu), ...mgr.fut.sgFill];
  if (key === "울산") return mgr.fut.ulsan;
  return mgrTeamOf(mgr, key).players;
}

// 상무 선수의 원 소속 구단 (가상 선수는 "")
function mgrFutOwner(mgr, p) {
  const t = mgrTeams(mgr).find((x) => (x.army || []).some((a) => a.p === p));
  return t ? mgrShort(t.name) : "";
}

// 어느 퓨처스 팀 선수인지 (팀키). 없으면 ""
function mgrFutKeyOf(mgr, p) {
  if (mgr.fut.ulsan.includes(p)) return "울산";
  if (mgr.fut.sgFill.includes(p) || mgrTeams(mgr).some((t) => (t.army || []).some((a) => a.p === p && a.kind === "sangmu"))) return "상무";
  const t = mgrTeams(mgr).find((x) => x.players.includes(p));
  return t && p.lv === 2 ? t.name : "";
}

// ---------------------------------------------
// 2. 2군 라인업 (퓨처스 감독이 정함. 내 구단은 고정한 선수가 먼저)
// 돌려주는 값: { bats: 출전 순, sps: 선발 5, pen: 불펜 순 }
// ---------------------------------------------
function mgrFutOrder(mgr, key) {
  const F = mgr.fut;
  const mine = key === mgr.team;
  const kid = MGR_FUT_MODES[mine ? F.mode : "bal"].kid;
  const rank = (p) => mgrOvr(p) + (p.focus ? 6 : 0) + (mgrIsProspect(p) ? kid : 0) + (p.rehab || p.adj ? 20 : 0);
  const pinned = (k, p) => (mine && F.pin[k].includes(p.id) ? 1 : 0);
  const list = mgrFutPlayers(mgr, key);
  const bats = list.filter((p) => p.bat).sort((a, b) => pinned("bat", b) - pinned("bat", a) || rank(b) - rank(a));
  const pits = list.filter((p) => !p.bat).sort((a, b) => rank(b) - rank(a));
  const sps = [...pits]
    .sort((a, b) => pinned("sp", b) - pinned("sp", a) || (b.pos === "선발") - (a.pos === "선발") || rank(b) - rank(a))
    .filter((p) => !p.rehab || pinned("sp", p)) // 재활 투수는 불펜에서 짧게
    .slice(0, 5);
  return { bats, sps, pen: pits.filter((p) => !sps.includes(p)) };
}

// ---------------------------------------------
// 3. 한 달 (20경기)
// ---------------------------------------------

// 한 팀 선수 기록. 팀 WAR 합과 이번 달 기록 [{ p, line }] 을 돌려줌
function mgrFutTeamSim(mgr, key, games) {
  const L = mgrFarmLevel();
  const env = LEAGUE_ENV.KBO2;
  const o = mgrFutOrder(mgr, key);
  const out = [];
  let war = 0;
  const put = (p, line, isBat) => {
    war += line.WAR;
    p.fline = p.fline ? addSeason(p.fline, line, isBat) : line;
    const share = isBat ? line.PA / (games * 3.6) : line.outs / (games * 1.4);
    p.mpt = Math.max(p.mpt || 0, clamp(share, 0, 1) * MGR_DEV.farmPlay);
    out.push({ p, line });
  };
  const regs = key === "상무" ? 12 : 9; // 상무는 다 1군급이라 돌아가며 뜀
  o.bats.forEach((p, i) => {
    const [share, pa] = i < regs ? [0.9, 4] : i < regs + 4 ? [0.45, 3.2] : [0.2, 2.4];
    const g = Math.max(1, Math.round(games * share * (p.inj > 0 ? 0.5 : 1)));
    put(p, simBattingSeason(p.stats, L.bat, g, pa, p.form || 0, p.pos, env), true);
  });
  for (const p of o.sps) {
    const line = simPitchingSeason(p.stats, L.pit, "starter", 4, p.form || 0, env);
    line.role = "선발";
    put(p, line, false);
  }
  // 불펜: 한 달 60번쯤 나눠 던짐. 잘하는 7명이 많이
  const w = o.pen.map((p, i) => (i < 7 ? 1 : 0.4));
  const sum = w.reduce((s, v) => s + v, 0) || 1;
  o.pen.forEach((p, i) => {
    const n = clamp(Math.round((games * 3 * w[i]) / sum), 2, 10);
    const line = simPitchingSeason(p.stats, L.pit, i === 0 ? "closer" : "setup", n, p.form || 0, env);
    line.role = i === 0 ? "마무리" : "불펜";
    put(p, line, false);
  });
  return { war, out };
}

// 같은 리그 6팀 대진 (한 바퀴 5라운드 중 r번째). 이번 달 이 짝은 2경기, 나머지는 3경기
function mgrFutShortPairs(r) {
  const pairs = [[5, r % 5]];
  for (let k = 1; k <= 2; k++) pairs.push([(r + k) % 5, (r - k + 5) % 5]);
  return pairs;
}

// 경기 하나 (12회까지 동점이면 무승부)
function mgrFutGame(F, hk, ak, pct) {
  const h = F.std[hk];
  const a = F.std[ak];
  if (Math.random() < 0.035) {
    const s = randomInt(1, 6);
    h.t++;
    a.t++;
    h.rs += s;
    h.ra += s;
    a.rs += s;
    a.ra += s;
    return;
  }
  const [ws, ls] = mgrScore();
  const [win, lose] = Math.random() < clamp(mgrLog5(pct[hk], pct[ak]) + 0.02, 0.1, 0.9) ? [h, a] : [a, h];
  win.w++;
  lose.l++;
  win.rs += ws;
  win.ra += ls;
  lose.rs += ls;
  lose.ra += ws;
}

// 이번 달 퓨처스리그. 내 구단 2군 이번 달 기록 [{ p, line }] 을 돌려줌 (develop.js 이달의 활약)
function mgrFutMonth(mgr) {
  if (!mgr.fut || mgr.fut.y !== mgr.year) mgrFutInit(mgr);
  const F = mgr.fut;
  const games = MGR_DEV.farmGames;
  const mi = mgr.season.mi || 0;
  mgrSgFill(mgr); // 올스타 휴식기에 전역한 만큼 채움
  for (const p of [...F.ulsan, ...F.sgFill, ...mgrTeams(mgr).flatMap(mgrSangmu)]) p.mpt = 0;
  const war = {};
  const res = {};
  for (const k of MGR_FUT_KEYS) {
    res[k] = mgrFutTeamSim(mgr, k, games);
    war[k] = res[k].war;
  }
  const mean = MGR_FUT_KEYS.reduce((s, k) => s + war[k], 0) / MGR_FUT_KEYS.length;
  const pct = {};
  for (const k of MGR_FUT_KEYS) pct[k] = clamp(0.5 + ((war[k] - mean) / games) * MGR_WAR_K, 0.22, 0.78);
  // 같은 리그 14경기 (5팀과 3·3·3·3·2), 다른 리그 한 팀과 6경기
  for (const lg of [MGR_FUT_N, MGR_FUT_S]) {
    const short = mgrFutShortPairs(mi);
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 6; j++) {
        const n = short.some(([a, b]) => (a === i && b === j) || (a === j && b === i)) ? 2 : 3;
        for (let g = 0; g < n; g++) mgrFutGame(F, lg[(g + mi) % 2 ? j : i], lg[(g + mi) % 2 ? i : j], pct);
      }
  }
  for (let i = 0; i < 6; i++) {
    const n = MGR_FUT_N[i];
    const s = MGR_FUT_S[(i + mi) % 6];
    for (let g = 0; g < 6; g++) mgrFutGame(F, g < 3 ? n : s, g < 3 ? s : n, pct);
  }
  // 재활 경기·조정 기간 마침 (2군에서 한 달 뛰었으면)
  const notes = [];
  for (const k of MGR_FUT_KEYS)
    for (const { p, line } of res[k].out) {
      const mine = k === mgr.team;
      if (p.rehab) {
        p.rehab = 0;
        if (mine) notes.push(`🩹 ${p.name} 퓨처스 재활 경기 마침 (${mgrFutLineText(p.bat, line)}). 1군에 올려도 괜찮아요.`);
      }
      if (p.adj) {
        const good = p.bat ? line.PA >= 20 && line.OPS >= 0.8 : line.outs >= 12 && line.ERA <= 3.6;
        if (good) {
          p.adj = 0;
          p.form = 5; // 감 잡고 올라옴 (다음 달 시작 때 반쯤 남음)
          if (mine) notes.push(`🔧 ${p.name} 2군에서 감 잡음 (${mgrFutLineText(p.bat, line)}). 다시 올릴 만해요.`);
        } else p.form = clamp((p.form || 0) + 2, -6, 6);
      }
    }
  return { mine: res[mgr.team] ? res[mgr.team].out : [], notes };
}

// 한 달·한 시즌 기록 짧게
function mgrFutLineText(bat, l) {
  if (bat) return `타율 ${fmtRate(l.AVG)} ${l.HR}홈런 OPS ${fmtRate(l.OPS)}`;
  return `평균자책 ${l.ERA.toFixed(2)} ${fmtInnings(l.outs)}이닝`;
}

// 순위 (리그별). 승률은 무승부 빼고 계산 (KBO 방식)
function mgrFutTable(mgr, lg) {
  const F = mgr.fut;
  const list = (lg === "북부" ? MGR_FUT_N : MGR_FUT_S).map((k) => {
    const s = F.std[k];
    return { k, ...s, pct: s.w + s.l ? s.w / (s.w + s.l) : 0 };
  });
  list.sort((a, b) => b.pct - a.pct || b.rs - b.ra - (a.rs - a.ra));
  const top = list[0];
  list.forEach((t, i) => {
    t.rank = i + 1;
    t.gb = (top.w - t.w + (t.l - top.l)) / 2;
  });
  return list;
}
const mgrFutRankOf = (mgr, k) => mgrFutTable(mgr, mgrFutLg(k)).find((t) => t.k === k);

// 리그 기록 순위 (타이틀 하나). lg 없으면 12팀 전체
function mgrFutLeaders(mgr, t, lg, n) {
  const rows = [];
  for (const k of MGR_FUT_KEYS) {
    if (lg && mgrFutLg(k) !== lg) continue;
    for (const p of mgrFutAll(mgr, k)) {
      const l = p.fline;
      if (!l || p.bat !== t.bat || !(t.bat ? l.PA : l.outs) || (t.need && !t.need(l))) continue;
      rows.push({ p, k, v: l[t.k] });
    }
  }
  rows.sort((a, b) => (t.low ? a.v - b.v : b.v - a.v));
  return rows.slice(0, n);
}

// ---------------------------------------------
// 4. 올스타전 (올스타 휴식기), 시즌 끝 (타이틀, 챔피언결정전, 해마다 기록)
// ---------------------------------------------

// 내 구단 선수인지 (2군이거나 상무에 보낸 선수)
function mgrFutMine(mgr, p) {
  const my = mgrMy(mgr);
  return !!my && (my.players.includes(p) || (my.army || []).some((a) => a.p === p));
}

// 올스타 휴식기 (season.js mgrStartBreak). 내 구단 소식을 돌려줌
function mgrFutAllStar(mgr) {
  const F = mgr.fut;
  if (!F) return [];
  const pickLg = (lg) => {
    const all = [];
    for (const k of lg === "북부" ? MGR_FUT_N : MGR_FUT_S) {
      const o = mgrFutOrder(mgr, k);
      for (const p of [...o.bats, ...o.sps, ...o.pen]) if (p.fline && (p.bat ? p.fline.PA >= 60 : p.fline.outs >= 45)) all.push(p);
    }
    const bats = all
      .filter((p) => p.bat)
      .sort((a, b) => b.fline.WAR - a.fline.WAR)
      .slice(0, 12);
    const pits = all
      .filter((p) => !p.bat)
      .sort((a, b) => b.fline.WAR - a.fline.WAR)
      .slice(0, 10);
    return [...bats, ...pits];
  };
  const north = pickLg("북부");
  const south = pickLg("남부");
  const sum = (list) => list.reduce((s, p) => s + Math.max(0, p.fline.WAR), 0);
  const nWin = Math.random() < clamp(0.5 + (sum(north) - sum(south)) * 0.02, 0.3, 0.7);
  const [ws, ls] = mgrScore();
  const winners = (nWin ? north : south).filter((p) => p.bat);
  const mvp = winners.length ? pick(winners.slice(0, 6)) : null;
  const mine = [...north, ...south].filter((p) => mgrFutMine(mgr, p));
  F.star = { win: nWin ? "북부" : "남부", ws, ls, mvp: mvp ? mvp.name : "", mine: mine.map((p) => p.name) };
  const head = `퓨처스 올스타전 ${F.star.win} 올스타 ${ws}:${ls} 승리${mvp ? `, MVP ${mvp.name} (${mgrFutShort(mgrFutKeyOf(mgr, mvp))})` : ""}`;
  mgrMail(mgr, head, "1군 올스타 휴식기에 북부 올스타와 남부 올스타가 맞붙었어요.", "news");
  if (!mgrMy(mgr) || !mine.length) return [];
  for (const p of mine) p.mood = mgrClampStat(p.mood + 4);
  const mvpMine = mvp && mine.includes(mvp);
  mgrMail(
    mgr,
    `퓨처스 올스타 선정: ${F.star.mine.join(", ")}`,
    `우리 선수 ${mine.length}명이 퓨처스 올스타전에 나가요.${mvpMine ? ` ${mvp.name}${josaOf(mvp.name, "은")} MVP까지!` : ""}`,
    "front",
  );
  return [`⭐ 퓨처스 올스타: ${F.star.mine.join(", ")}${mvpMine ? ` (${mvp.name} MVP!)` : ""} · ${head}`];
}

// 해마다 퓨처스 기록 남기기 (선수 기록 표 회색 줄)
function mgrFutArchive(mgr, p, key) {
  const l = p.fline;
  if (!l || (p.bat ? l.PA < 20 : l.outs < 15)) return; // 몇 경기 안 뛴 해는 안 남김 (저장 크기)
  const base = { y: mgr.year, t: mgrFutShort(key), G: l.G, WAR: round(l.WAR, 1) };
  if (!p.fhist) p.fhist = [];
  p.fhist.push(
    p.bat
      ? { ...base, PA: l.PA, AVG: round(l.AVG, 3), HR: l.HR, RBI: l.RBI, SB: l.SB, OPS: round(l.OPS, 3) }
      : { ...base, W: l.W, L: l.L, SV: l.SV, HLD: l.HLD || 0, outs: l.outs, ERA: round(l.ERA, 2) },
  );
  if (p.fhist.length > 5) p.fhist.shift();
}

// 정규시즌 끝 (season.js mgrStartPost): 타이틀, 챔피언결정전, 기록 보관. 내 구단 소식을 돌려줌
function mgrFutEnd(mgr) {
  const F = mgr.fut;
  if (!F || F.champ) return [];
  const lines = [];
  // 타이틀 (리그별)
  for (const lg of ["북부", "남부"])
    for (const t of MGR_FUT_TITLES) {
      const top = mgrFutLeaders(mgr, t, lg, 1)[0];
      if (!top) continue;
      const name = `퓨처스 ${lg}리그 ${t.name}`;
      F.titles.push({ lg, name: t.name, pn: top.p.name, k: top.k, v: t.fmt(top.v) });
      top.p.futT = [...(top.p.futT || []), `${mgr.year} ${name}`];
      if (mgrFutMine(mgr, top.p)) {
        lines.push(`🏅 ${top.p.name} ${name} (${t.fmt(top.v)})`);
        top.p.mood = mgrClampStat(top.p.mood + 5);
      }
    }
  // 챔피언결정전: 리그별 1·2위, 준결승 (1위 홈) → 단판 결승 (고척)
  const n = mgrFutTable(mgr, "북부");
  const s = mgrFutTable(mgr, "남부");
  const str = (k) => mgrStrength(F.std[k]);
  const game = (a, b, edge) => {
    const [ws, ls] = mgrScore();
    const aWin = Math.random() < clamp(mgrLog5(str(a), str(b)) + edge, 0.15, 0.85);
    return { w: aWin ? a : b, l: aWin ? b : a, ws, ls };
  };
  const semi = [game(n[0].k, s[1].k, 0.04), game(s[0].k, n[1].k, 0.04)];
  const fin = game(semi[0].w, semi[1].w, 0);
  const champTeam = fin.w;
  const pool = mgrFutAll(mgr, champTeam).filter((p) => p.fline && p.fline.PA >= 100);
  const mvp = pool.length ? mgrBest(pool, (p) => p.fline.WAR + Math.random()) : null;
  F.champ = { semi, fin, mvp: mvp ? mvp.name : "" };
  F.hist.push({ y: mgr.year, champ: champTeam, ru: fin.l, n1: n[0].k, s1: s[0].k });
  if (F.hist.length > 30) F.hist.shift();
  const head = `${mgrFutName(champTeam)} 퓨처스리그 우승! 결승에서 ${mgrFutName(fin.l)}에 ${fin.ws}:${fin.ls}${mvp ? ` (MVP ${mvp.name})` : ""}`;
  mgrMail(
    mgr,
    head,
    `정규시즌 1위: 북부 ${mgrFutName(n[0].k)} (${n[0].w}승 ${n[0].l}패 ${n[0].t}무), 남부 ${mgrFutName(s[0].k)} (${s[0].w}승 ${s[0].l}패 ${s[0].t}무). 준결승: ${semi
      .map((g) => `${mgrFutShort(g.w)} ${g.ws}:${g.ls} ${mgrFutShort(g.l)}`)
      .join(", ")}. 결승은 고척에서 단판으로 치렀어요.`,
    "news",
  );
  // 해마다 기록
  for (const k of MGR_FUT_KEYS) for (const p of mgrFutAll(mgr, k)) mgrFutArchive(mgr, p, k);
  const my = mgrMy(mgr);
  if (!my) return lines;
  const me = mgrFutRankOf(mgr, my.name);
  lines.unshift(
    `🌾 퓨처스 ${mgrFutLg(my.name)}리그 ${me.rank}위 (${me.w}승 ${me.l}패 ${me.t}무)${champTeam === my.name ? " · 🏆 퓨처스 챔피언결정전 우승!" : ""}`,
  );
  if (champTeam === my.name) mgrMail(mgr, "퓨처스리그 우승", `2군이 퓨처스 챔피언결정전에서 우승했어요. 2군 코치진과 선수들 사기가 올라가요.`, "front");
  // 성적 우선이면 2군 성적을 단장이 따로 봄
  if (F.mode === "win") {
    const dt = me.rank <= 2 ? 2 : me.rank >= 5 ? -1 : 0;
    if (dt) {
      mgr.trust = mgrClampStat(mgr.trust + dt);
      lines.push(`🏢 단장: 2군 성적 우선 방침 ${dt > 0 ? "잘 먹혔네요 (신뢰 +2)" : "치고는 아쉽네요 (신뢰 -1)"}`);
    }
  }
  return lines;
}

// ---------------------------------------------
// 5. 겨울 (offseason.js mgrStartOffseason): 울산·상무 가상 선수 나이 먹기, 은퇴, 다른 구단 울산 영입
// ---------------------------------------------
function mgrFutWinter(mgr) {
  const F = mgr.fut;
  if (!F) return [];
  const news = [];
  const ny = mgr.year + 1;
  const real = mgrUlsanReal();
  for (const p of [...F.ulsan]) {
    const r = p.real && real.find((x) => x.name === p.name);
    const out = () => F.ulsan.splice(F.ulsan.indexOf(p), 1);
    if (r && r.to < ny) {
      out();
      const t = r.next && mgrTeamOf(mgr, r.next);
      if (t) {
        p.svc = 0;
        p.sal = mgrSalary(p);
        t.players.push(p);
        news.push(`📰 울산 ${p.name}, ${mgrShort(t.name)} 신인 드래프트 지명`);
        if (t.name === mgr.team)
          mgrMail(mgr, `${p.name} 지명`, `울산 웨일즈에서 뛰던 ${p.name}${josaOf(p.name, "을")} 신인 드래프트에서 뽑았어요. 2군에서 시작해요.`, "front");
      } else news.push(`📰 울산 ${p.name} 은퇴`);
      continue;
    }
    mgrAgeUp(p, 0);
    if (p.age >= 39 || (p.age >= 34 && mgrOvr(p) < 46 && Math.random() < 0.5)) out();
  }
  // 울산 쿼터 등 내년부터 오는 실제 선수
  for (const r of real)
    if (r.from === ny && !F.ulsan.some((p) => p.name === r.name)) F.ulsan.push(mgrFutReal({ ...mgr, year: ny, nextId: mgr.nextId++ }, r, 2));
  // 다른 구단이 울산에서 잘한 선수를 데려감 (한 해 한 명쯤)
  const best = F.ulsan.filter((p) => !p.frn && p.age <= 33 && p.fline && p.fline.WAR >= 1.2).sort((a, b) => b.fline.WAR - a.fline.WAR)[0];
  if (best && Math.random() < 0.55) {
    const t = pick(mgrTeams(mgr).filter((x) => x.name !== mgr.team && x.players.length < MGR_RULES.squad + 2));
    if (t) {
      F.ulsan.splice(F.ulsan.indexOf(best), 1);
      best.sal = mgrSalary(best);
      t.players.push(best);
      news.push(`📰 ${mgrShort(t.name)}, 울산 ${best.name} 영입 (퓨처스 ${mgrFutLineText(best.bat, best.fline)})`);
    }
  }
  mgrUlsanTop(mgr, F.ulsan);
  // 상무 가상 선수: 1년 반 복무라 절반쯤 전역, 나이 먹음
  F.sgFill = F.sgFill.filter((p) => Math.random() < 0.5 && p.age < 27);
  for (const p of F.sgFill) mgrAgeUp(p, 0);
  for (const n of news) mgrMail(mgr, n.slice(3), "", "news");
  return news;
}

// ---------------------------------------------
// 6. 감독 결정: 울산 영입, 2군 라인업 고정, 운영 방침
// ---------------------------------------------

// 정원이 꽉 찼을 때 대신 내보낼 2군 선수 (같은 타자·투수 중 가치 제일 낮은 선수). 없으면 null
function mgrUlsanCut(mgr, my, inc) {
  const pool = my.players.filter((p) => p.lv === 2 && !p.frn && !p.focus && !p.faDue && p.rk !== mgr.year && p.d2 !== mgr.year && p.bat === inc.bat);
  return pool.length ? mgrBest(pool, (p) => -(mgrValue(p) + (p.age <= 20 ? 60 : 0))) : null;
}

// 울산 선수 데려오기 (시즌 중엔 트레이드 마감 전까지, 비시즌 언제나). 정원이 차 있으면 2군 한 명을 방출 (그 선수는 울산으로). { ok, text }
function mgrUlsanSign(mgr, id) {
  const my = mgrMy(mgr);
  const F = mgr.fut;
  const p = F && F.ulsan.find((x) => x.id === id);
  if (!my || !p) return { ok: false, text: "울산 선수가 아니에요." };
  if (p.frn) return { ok: false, text: "외국인·아시아 선수는 외국인 선수 규정 때문에 데려올 수 없어요." };
  if (["post", "review"].includes(mgr.phase) || (mgr.phase === "season" && mgr.season.mi > MGR_TRADE.deadline))
    return { ok: false, text: "7월 말이 지나면 새 선수를 등록할 수 없어요. 비시즌에 다시 알아봐요." };
  if (F.picks >= MGR_FUT_PICKS) return { ok: false, text: `올해 울산 영입은 ${MGR_FUT_PICKS}명까지예요.` };
  const cut = my.players.length >= MGR_RULES.squad ? mgrUlsanCut(mgr, my, p) : null;
  if (my.players.length >= MGR_RULES.squad && !cut) return { ok: false, text: `선수단이 ${MGR_RULES.squad}명으로 꽉 찼는데 내보낼 2군 선수가 없어요.` };
  if (cut) {
    my.players.splice(my.players.indexOf(cut), 1);
    for (const k of ["bat", "sp"]) F.pin[k] = F.pin[k].filter((x) => x !== cut.id);
    cut.lv = 2;
    F.ulsan.push(cut); // 방출된 선수는 울산에서 재기를 노림
  }
  F.ulsan.splice(F.ulsan.indexOf(p), 1);
  F.picks++;
  p.lv = 2;
  p.svc = p.svc || 0;
  p.sal = mgrSalary(p);
  p.mood = 70; // 다시 프로 유니폼
  my.players.push(p);
  mgrUlsanTop(mgr, F.ulsan);
  const text = `${p.name} (${mgrPos(p)}, 만 ${p.age}세) 영입. 단장이 연봉 ${fmtMoney(p.sal)}에 계약했어요. 2군에서 시작해요.${cut ? ` 자리를 만들려고 ${cut.name}${josaOf(cut.name, "을")} 방출했고, 울산이 데려갔어요.` : ""}`;
  mgrMail(mgr, `울산 웨일즈 ${p.name} 영입`, text, "front");
  return { ok: true, text };
}

// 2군 주전·선발 고정 켜고 끄기. 문제 있으면 이유
function mgrFutPin(mgr, id, kind) {
  const F = mgr.fut;
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, id);
  if (!p) return "우리 선수가 아니에요.";
  const list = F.pin[kind];
  const i = list.indexOf(id);
  if (i >= 0) {
    list.splice(i, 1);
    return "";
  }
  // 이제 2군에 없는 선수는 고정 목록에서 뺌
  F.pin[kind] = list.filter((x) => {
    const q = mgrFind(my, x);
    return q && q.lv === 2;
  });
  const max = kind === "bat" ? 9 : 5;
  if (F.pin[kind].length >= max) return `${kind === "bat" ? "주전 타자" : "선발"} 고정은 ${max}명까지예요.`;
  F.pin[kind].push(id);
  return "";
}
