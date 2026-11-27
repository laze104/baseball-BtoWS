// =============================================
// develop.js : 유망주 육성 (퓨처스리그, 매달 성장, 집중 육성, 상무·현역 입대, 아시안게임 병역 혜택)
// 만 25세 이하는 매달 조금씩 큼. 경기에 많이 나갈수록, 집중 육성 선수일수록 빨리 큼
//   p.mpt: 이번 달 출전 비중 (0~1) / p.fline: 올해 퓨처스 기록 / p.ovr0: 시즌 시작 때 능력 / p.gx: 능력치별 덜 오른 몫
//   p.focus: 집중 육성 훈련 키 (MGR_DEV_FOCUS) / p.mil: 1 군필·면제, 0 미필
//   team.army: 군 복무 중인 선수 [{ p, y: 돌아오는 해, kind: sangmu(상무) | army(현역) }]. 복무 중에는 선수단 인원에 안 셈
// =============================================

// 퓨처스리그 기록 계산 수준 (1군보다 낮춤. 2군 리그 타율 .275 · OPS .75 · 평균자책 4.9 언저리가 나오게 맞춤)
const MGR_FARM_GAP = { bat: 16, pit: 10 };
const mgrFarmLevel = () => ({ bat: MGR_SIM_LEVEL.bat - MGR_FARM_GAP.bat, pit: MGR_SIM_LEVEL.pit - MGR_FARM_GAP.pit });

// 처음 만들 때 병역 (r: 0~1 난수). 외국인과 만 27세 이상은 해결된 걸로 침
function mgrMilInit(p, r) {
  if (p.frn || p.age >= 27) return 1;
  if (p.age >= 24) return r < 0.5 ? 1 : 0;
  return r < 0.08 ? 1 : 0; // 일찍 면제받은 선수 (아시안게임 등)
}

const mgrFocusSet = (p) => MGR_DEV_FOCUS[p.bat ? "bat" : "pit"];
const mgrIsProspect = (p) => !p.frn && p.age <= MGR_DEV.age;
const mgrSangmu = (team) => (team.army || []).filter((a) => a.kind === "sangmu").map((a) => a.p);

// ---------------------------------------------
// 1. 퓨처스리그 한 달 (2군 선수, 상무 선수)
// 2군 타자는 잘하는 순(집중 육성 선수 먼저) 9명이 주전, 4명은 반쯤, 나머지는 가끔
// 돌려주는 값: [{ p, line }] 이번 달 기록
// ---------------------------------------------
function mgrFarmMonth(mgr, list, regular) {
  const games = MGR_DEV.farmGames;
  const L = mgrFarmLevel();
  const env = LEAGUE_ENV.KBO2;
  const out = [];
  const rank = (p) => mgrOvr(p) + (p.focus ? 6 : 0);
  const put = (p, line, isBat) => {
    p.fline = p.fline ? addSeason(p.fline, line, isBat) : line;
    const share = isBat ? line.PA / (games * 3.6) : line.outs / (games * 1.4);
    p.mpt = Math.max(p.mpt || 0, clamp(share, 0, 1) * MGR_DEV.farmPlay);
    out.push({ p, line });
  };
  const bats = list.filter((p) => p.bat && !p.il).sort((a, b) => rank(b) - rank(a));
  bats.forEach((p, i) => {
    const [share, pa] = regular || i < 9 ? [0.9, 4] : i < 13 ? [0.45, 3.2] : [0.2, 2.4];
    const g = Math.max(1, Math.round(games * share * (p.inj > 0 ? 0.5 : 1)));
    put(p, simBattingSeason(p.stats, L.bat, g, pa, p.form || 0, p.pos, env), true);
  });
  const pits = list.filter((p) => !p.bat && !p.il).sort((a, b) => rank(b) - rank(a));
  const sps = regular ? pits.filter((p) => p.pos === "선발") : [...pits.filter((p) => p.pos === "선발"), ...pits.filter((p) => p.pos !== "선발")].slice(0, 5);
  for (const p of pits) {
    const sp = sps.includes(p);
    const n = sp ? 4 : clamp(Math.round(games * 0.3), 3, 8);
    const line = simPitchingSeason(p.stats, L.pit, sp ? "starter" : "setup", n, p.form || 0, env);
    line.role = sp ? "선발" : "불펜";
    put(p, line, false);
  }
  return out;
}

// 올해 퓨처스 기록 한 줄
function mgrFarmText(p) {
  const l = p.fline;
  if (!l) return "";
  if (p.bat) return l.PA ? `타율 ${fmtRate(l.AVG)} ${l.HR}홈런 OPS ${fmtRate(l.OPS)}` : "";
  return l.outs ? `${l.W}승 ${l.L}패 평균자책 ${l.ERA.toFixed(2)} ${fmtInnings(l.outs)}이닝` : "";
}

// ---------------------------------------------
// 2. 매달 성장
// ---------------------------------------------

// 능력치에 성장 몫을 나눠 넣음. 집중 훈련이 있으면 절반이 그 능력치로 감
function mgrAddGrowth(p, pts) {
  const keys = Object.keys(p.bat ? BATTER_STATS : PITCHER_STATS);
  const fdef = p.focus && mgrFocusSet(p)[p.focus];
  const fk = fdef ? fdef.keys : [];
  const total = pts * keys.length;
  if (!p.gx) p.gx = {};
  for (const k of keys) {
    let inc = fk.length ? (fk.includes(k) ? (total * 0.5) / fk.length : (total * 0.5) / (keys.length - fk.length)) : pts;
    inc *= 0.6 + Math.random() * 0.8;
    const v = (p.gx[k] || 0) + inc;
    const up = Math.floor(v);
    p.gx[k] = round(v - up, 2);
    if (up) p.stats[k] = clamp(p.stats[k] + up, 20, 99);
  }
}

// 한 구단 유망주 성장. mine 이면 감독 육성 효과가 붙고 눈에 띄게 큰 선수를 돌려줌 [{ p, from, to }]
function mgrGrowTeam(mgr, team, mine) {
  const camp = mine && mgr.season.camp === "youth" ? 0.2 : 0;
  const coach = mine ? 1 + (mgr.traits.youth || 0) * 0.12 + camp : 1;
  const grown = [];
  for (const p of [...team.players, ...mgrSangmu(team)]) {
    if (!mgrIsProspect(p)) continue;
    const from = mgrOvr(p);
    const room = p.pot - from;
    if (room <= 0) continue;
    const ageK = p.age <= 21 ? 1.1 : p.age <= 23 ? 1 : 0.85;
    const pts = room * MGR_DEV.rate * (0.35 + 0.65 * (p.mpt || 0)) * ageK * coach * (p.focus ? MGR_DEV.focusK : 1) * mgrCoachGrow(team, p); // coach.js
    mgrAddGrowth(p, pts);
    const to = mgrOvr(p);
    if (to > from) grown.push({ p, from, to });
  }
  return grown;
}

// 이번 달 퓨처스 경기와 성장 (mgrPlayMonth 에서 1군 기록을 만든 뒤에 불림). 내 구단 소식을 S.month.notes 에 붙임
function mgrDevMonth(mgr) {
  const S = mgr.season;
  for (const team of mgrTeams(mgr)) {
    const mine = team.name === mgr.team;
    const farm = mgrFarmMonth(
      mgr,
      team.players.filter((p) => p.lv === 2),
      false,
    );
    mgrFarmMonth(mgr, mgrSangmu(team), true);
    const grown = mgrGrowTeam(mgr, team, mine);
    if (!mine || !S.month) continue;
    const bats = farm.filter((x) => x.p.bat && x.line.PA >= 50);
    const pits = farm.filter((x) => !x.p.bat && x.line.outs >= 30);
    const hot = [];
    if (bats.length) {
      const b = mgrBest(bats, (x) => x.line.WAR);
      hot.push(`${b.p.name} 타율 ${fmtRate(b.line.AVG)} ${b.line.HR}홈런`);
    }
    if (pits.length) {
      const q = mgrBest(pits, (x) => x.line.WAR);
      hot.push(`${q.p.name} 평균자책 ${q.line.ERA.toFixed(2)}`);
    }
    if (hot.length) S.month.notes.push(`🌾 퓨처스 이달의 활약: ${hot.join(" · ")}`);
    const top = grown
      .filter((x) => !mgrSangmu(team).includes(x.p))
      .sort((a, b) => b.to - b.from - (a.to - a.from))
      .slice(0, 3);
    if (top.length) S.month.notes.push(`🌱 성장: ${top.map((x) => `${x.p.name} ${x.from}→${x.to}`).join(", ")}`);
  }
}

// ---------------------------------------------
// 3. 집중 육성 지정 (육성 탭). 문제 있으면 이유, 괜찮으면 ""
// ---------------------------------------------
function mgrSetFocus(mgr, id, key) {
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, id);
  if (!p) return "우리 선수가 아니에요.";
  if (!key) {
    p.focus = undefined;
    return "";
  }
  if (!mgrIsProspect(p)) return `집중 육성은 만 ${MGR_DEV.age}세 이하 국내 선수만 할 수 있어요.`;
  if (!mgrFocusSet(p)[key]) return "없는 훈련이에요.";
  if (!p.focus && my.players.filter((x) => x.focus).length >= MGR_DEV.max) return `집중 육성은 ${MGR_DEV.max}명까지예요. 먼저 한 명을 풀어 주세요.`;
  if (!p.focus) p.mood = mgrClampStat(p.mood + 5); // 구단이 밀어준다는 걸 앎
  p.focus = key;
  return "";
}

// ---------------------------------------------
// 4. 병역 (상무 지원, 현역 입대, 복귀, 아시안게임)
// ---------------------------------------------

// 상무에 지원할 수 있는지. 안 되면 이유
function mgrSangmuCheck(mgr, p) {
  const [lo, hi] = MGR_DEV.milAge;
  if (p.frn || p.mil) return "병역을 이미 해결한 선수예요.";
  if (p.age < lo || p.age > hi) return `상무는 만 ${lo}~${hi}세만 지원할 수 있어요.`;
  if (p.faDue) return "FA 협상 중인 선수는 지원할 수 없어요.";
  if (p.milNo === mgr.year) return "올겨울 이미 떨어졌어요.";
  return "";
}

// 상무 합격 확률 (상무는 퓨처스에서 잘하는 선수를 뽑음)
const mgrSangmuChance = (p) => clamp(0.25 + (mgrOvr(p) - 50) * 0.04, 0.15, 0.85);

// 입대: 선수단에서 빼서 군 복무 명단으로 (돌아오는 해 올스타 휴식기에 복귀)
function mgrEnlist(mgr, team, p, kind) {
  team.players.splice(team.players.indexOf(p), 1);
  if (!team.army) team.army = [];
  p.focus = undefined;
  p.lv = 2;
  p.promise = 0;
  p.fline = null;
  team.army.push({ p, y: mgr.year + 2, kind });
}

// 상무 지원 (비시즌, 육성 탭). { ok, text }
function mgrApplySangmu(mgr, id) {
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, id);
  const O = mgr.season.off;
  if (mgr.phase !== "offseason" || !O) return { ok: false, text: "상무 지원은 비시즌에만 할 수 있어요." };
  if (!p) return { ok: false, text: "우리 선수가 아니에요." };
  const err = mgrSangmuCheck(mgr, p);
  if (err) return { ok: false, text: err };
  O.sangmu = O.sangmu || 0;
  if (O.sangmu >= MGR_DEV.sangmu) return { ok: false, text: `올겨울 상무 지원은 ${MGR_DEV.sangmu}명까지예요.` };
  O.sangmu++;
  if (Math.random() >= mgrSangmuChance(p)) {
    p.milNo = mgr.year;
    return { ok: false, text: `${p.name} 상무 불합격. 내년에 다시 지원할 수 있어요. 만 ${MGR_DEV.enlistAge}세까지 못 가면 현역으로 입대해요.` };
  }
  mgrEnlist(mgr, my, p, "sangmu");
  mgrFixLineup(my);
  const text = `${p.name} 상무 최종 합격! ${mgr.year + 2}년 올스타 휴식기에 돌아와요. 상무에서 퓨처스리그를 뛰면서 계속 커요.`;
  mgrMail(mgr, `${p.name} 상무 합격`, text, "front");
  return { ok: true, text };
}

// 현역 입대 보내기 (비시즌). 상무보다 실력이 안 붙지만 인원 제한·합격 걱정 없이 바로 병역을 시작함. { ok, text }
function mgrSendArmy(mgr, id) {
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, id);
  if (mgr.phase !== "offseason" || !mgr.season.off) return { ok: false, text: "입대는 비시즌에만 보낼 수 있어요." };
  if (!p) return { ok: false, text: "우리 선수가 아니에요." };
  if (p.frn || p.mil) return { ok: false, text: "병역을 이미 해결한 선수예요." };
  if (p.faDue) return { ok: false, text: "FA 협상 중인 선수는 보낼 수 없어요." };
  if (p.age < 19) return { ok: false, text: "아직 입대할 나이가 아니에요." };
  mgrEnlist(mgr, my, p, "army");
  mgrFixLineup(my);
  p.mood = 55;
  const text = `${p.name} 현역 입대. ${mgr.year + 2}년 올스타 휴식기에 돌아와요. 복무 중에는 공을 거의 못 만져서 감각이 조금 떨어져요.`;
  mgrMail(mgr, `${p.name} 현역 입대`, text, "front");
  return { ok: true, text };
}

// 병역 버튼 (육성 탭 병역 표, 선수 상세). 비시즌에만
function mgrMilButtons(mgr, p) {
  if (mgr.phase !== "offseason" || p.frn || p.mil || p.faDue) return "";
  const b = [];
  if (!mgrSangmuCheck(mgr, p)) b.push(`<button class="mini" data-act="sangmu" data-id="${p.id}">상무 지원</button>`);
  b.push(`<button class="mini secondary" data-act="army" data-id="${p.id}">현역 입대</button>`);
  return `<span class="mgr-btns">${b.join("")}</span>`;
}

// 코치에게 맡기기가 켜져 있으면 남은 상무 지원 자리를 코치가 채움 (나이 많은 미필부터, 1군 주축은 빼고)
function mgrAutoSangmu(mgr) {
  const my = mgrMy(mgr);
  const O = mgr.season && mgr.season.off;
  if (!my || !mgr.auto || !O) return [];
  const core = new Set([...my.lineup.map((s) => s.id), ...my.rot, my.closer, ...my.setup]);
  const cands = my.players.filter((p) => !mgrSangmuCheck(mgr, p) && !core.has(p.id)).sort((a, b) => b.age - a.age || mgrOvr(b) - mgrOvr(a));
  const news = [];
  for (const p of cands) {
    if ((O.sangmu || 0) >= MGR_DEV.sangmu) break;
    const r = mgrApplySangmu(mgr, p.id);
    news.push(r.ok ? `🎖️ ${p.name} 상무 합격 (코치진이 지원, ${mgr.year + 2}년 여름 복귀)` : `🎖️ ${p.name} 상무 불합격 (코치진이 지원)`);
  }
  return news;
}

// 겨울 끝 (mgrEndOffseason): 만 28세 미필은 현역 입대, 다른 구단은 유망주 몇 명을 상무에 보냄. 내 구단 소식을 돌려줌
function mgrMilWinter(mgr) {
  const news = mgrAutoSangmu(mgr);
  const [lo, hi] = MGR_DEV.milAge;
  for (const team of mgrTeams(mgr)) {
    const mine = team.name === mgr.team;
    for (const p of team.players.filter((x) => !x.frn && !x.mil && x.age >= MGR_DEV.enlistAge)) {
      mgrEnlist(mgr, team, p, "army");
      if (mine) news.push(`🪖 ${p.name} 현역 입대 (${mgr.year + 2}년 여름 복귀)`);
    }
    // 다른 구단은 2군 미필 선수를 일찍 보냄 (만 25세 넘으면 더 서두름). 상무에 못 붙으면 현역
    if (!mine)
      for (const p of team.players.filter((x) => !x.frn && !x.mil && x.age >= lo && x.age <= hi && x.lv === 2)) {
        if (Math.random() >= (p.age >= 25 ? 0.5 : 0.25)) continue;
        mgrEnlist(mgr, team, p, Math.random() < mgrSangmuChance(p) + 0.1 ? "sangmu" : "army");
      }
  }
  return news;
}

// 군 복무 중인 선수 한 해 (mgrStartOffseason): 나이 먹고, 상무 선수는 크고, 현역은 그대로
function mgrArmyWinter(mgr) {
  for (const team of mgrTeams(mgr))
    for (const a of team.army || []) {
      if (a.kind === "sangmu") mgrAgeUp(a.p, 0);
      else a.p.age++;
    }
}

// 복귀 (올스타 휴식기). 돌아온 선수는 2군에서 시작. 현역 다녀온 선수는 감각이 조금 떨어져 있음
function mgrMilReturn(mgr) {
  const lines = [];
  for (const team of mgrTeams(mgr)) {
    if (!team.army || !team.army.length) continue;
    const back = team.army.filter((a) => a.y <= mgr.year);
    team.army = team.army.filter((a) => a.y > mgr.year);
    for (const a of back) {
      const p = a.p;
      p.mil = 1;
      p.lv = 2;
      p.mood = 62;
      if (a.kind === "army") for (const k of Object.keys(p.stats)) p.stats[k] = clamp(p.stats[k] - 2, 20, 99);
      team.players.push(p);
      if (team.name === mgr.team) lines.push(`🎖️ ${p.name} ${a.kind === "sangmu" ? "상무" : "현역"} 전역, 2군 합류 (${p.pos}, 능력 ${mgrOvr(p)})`);
    }
  }
  return lines;
}

// 아시안게임 (4년마다, 2026년부터). 만 25세 이하 국내 선수 중 잘하는 24명이 나가고, 금메달이면 미필 선수 병역 혜택
// 시즌이 끝날 때 (mgrStartPost) 불림. 내 구단 소식을 돌려줌
function mgrAsianGames(mgr) {
  if ((mgr.year - 2026) % 4 !== 0) return [];
  const all = [];
  for (const t of mgrTeams(mgr)) for (const p of t.players) if (mgrIsProspect(p) && !p.il) all.push({ p, t });
  all.sort((a, b) => mgrOvr(b.p) - mgrOvr(a.p));
  const squad = all.slice(0, 24);
  const gold = Math.random() < 0.75;
  const mine = squad.filter((x) => x.t.name === mgr.team);
  const freed = [];
  if (gold)
    for (const x of squad) {
      if (x.p.mil) continue;
      x.p.mil = 1;
      if (x.t.name === mgr.team) freed.push(x.p.name);
    }
  if (!mine.length) return [];
  const lines = [
    `🇰🇷 ${mgr.year} 아시안게임 대표팀 ${gold ? "금메달" : "금메달 실패"}. 우리 팀에서 ${mine.map((x) => x.p.name).join(", ")} 출전.${freed.length ? ` ${freed.join(", ")} 병역 혜택!` : ""}`,
  ];
  mgrMail(mgr, `아시안게임 ${gold ? "금메달" : "결과"}`, lines[0], "news");
  return lines;
}
