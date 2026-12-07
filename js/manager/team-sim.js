// =============================================
// team-sim.js : 팀 단위 시뮬레이션 (한 달 = 24경기)
// 선수 한 명씩 sim.js 로 한 달 기록을 만들고, 그 WAR 합으로 팀 승률을 정한 뒤
// 일정대로 10개 구단 경기 결과를 굴림
// =============================================

// 팀 WAR 차이가 승률에 반영되는 세기 (1이면 WAR 1 = 1승)
const MGR_WAR_K = 1;

// 기록 계산에 쓰는 리그 수준. 1군 주전은 리그 평균보다 잘하는 선수들이라 기준을 올려야 리그 타율·평균자책이 실제와 비슷해짐
const MGR_SIM_LEVEL = { bat: 64, pit: 60 };

// 기록 두 번 돌려 평균 (운이 절반쯤 줄어듦)
function mgrBatLine(stats, games, pa, mod, pos) {
  const L = MGR_SIM_LEVEL.bat;
  const env = LEAGUE_ENV.KBO;
  return averageSeasons(simBattingSeason(stats, L, games, pa, mod, pos, env), simBattingSeason(stats, L, games, pa, mod, pos, env), true);
}
// hold: 홀드 상황에 나오는 비율 (불펜 보직마다 다름. 안 주면 리그 기본값)
function mgrPitLine(stats, role, games, mod, hold) {
  const L = MGR_SIM_LEVEL.pit;
  const env = hold === undefined ? LEAGUE_ENV.KBO : { ...LEAGUE_ENV.KBO, hold };
  return averageSeasons(simPitchingSeason(stats, L, role, games, mod, env), simPitchingSeason(stats, L, role, games, mod, env), false);
}

// 홈구장 (data/manager-data.js MGR_PARKS)
const mgrPark = (team) => MGR_PARKS[team.name] || { hr: 1, run: 1 };
// 구장 탓에 바뀌는 기록. 홈경기가 절반이라 효과도 절반. WAR는 구장 보정이 된 값이라 안 건드림
function mgrParkLine(line, park, isBat) {
  const hrK = (1 + park.hr) / 2 - 1;
  const runK = (1 + park.run) / 2 - 1;
  if (!hrK && !runK) return;
  const sr = (v) => Math.floor(v) + (Math.random() < v - Math.floor(v) ? 1 : 0); // 확률 반올림
  if (isBat) {
    if (!line.AB) return;
    const h0 = line.H;
    const dHR = Math.max(-line.HR, sr(line.HR * hrK));
    line.HR += dHR;
    if (dHR < 0) {
      const d2 = Math.round(-dHR * 0.4); // 담장 맞고 2루타
      line.D += d2;
      line.H -= -dHR - d2;
    } else line.H += dHR;
    const dH = sr((line.H - line.HR) * runK * 0.5);
    line.H = Math.max(line.HR, line.H + dH);
    line.RBI = Math.max(0, line.RBI + sr(line.RBI * runK) + dHR);
    line.R = Math.max(0, line.R + sr(line.R * runK) + dHR);
    line.OBP = clamp(line.OBP + (line.H - h0) / line.PA, 0, 1);
    line.AVG = line.H / line.AB;
    line.SLG = (line.H + line.D + 2 * line.T + 3 * line.HR) / line.AB;
    line.OPS = line.OBP + line.SLG;
    line.BABIP = babip(line);
  } else {
    if (!line.outs) return;
    const dHR = Math.max(-line.HR, sr(line.HR * hrK));
    line.HR += dHR;
    line.ER = Math.max(0, line.ER + sr(line.ER * runK) + dHR);
    line.R = Math.max(line.ER, line.R + sr(line.R * runK) + dHR);
    line.ERA = (line.ER * 27) / line.outs;
  }
}

// 선수 컨디션 보정: 요즘 폼 + 잔부상 + 피로 + (내 구단만) 기분과 캠프 효과
function mgrMod(mgr, team, p) {
  let mod = (p.form || 0) + mgrCoachMod(team, p); // coach.js: 타격·투수·배터리 코치
  if (p.inj > 0) mod -= 2;
  if (p.rehab && p.lv === 1) mod -= 1.5; // 재활 경기 없이 바로 1군 (futures.js)
  if (!p.bat) mod -= p.fat / 20;
  if (team.name === mgr.team) {
    mod += clamp((p.mood - 60) / 15, -2, 2);
    mod += mgrShakeMod(mgr, team, p) + mgrLateMod(mgr, p); // 코치 개편 효과, 연봉 협상 지각 합류 (salary.js)
    const camp = mgr.season.camp;
    if (mgr.season.mi < 2 && ((camp === "bat" && p.bat) || (camp === "arm" && !p.bat))) mod += 2;
  }
  return mod;
}

// ---------------------------------------------
// 1. 한 팀의 한 달 기록
// dry: 기록·피로를 안 남기고 WAR만 계산 (시즌 전 전력 예상용)
// 돌려주는 값: { war, pit: [{ id, W, L, SV }] (승패 맞추기용), stars: 이번 달 잘한 선수 }
// ---------------------------------------------
function mgrSimTeam(mgr, team, games, dry) {
  let war = 0;
  const pitRec = [];
  const stars = [];
  if (!dry) for (const p of team.players) p.mpt = 0; // 이번 달 출전 비중 (develop.js 성장에 씀)
  const save = (p, line, isBat) => {
    war += line.WAR;
    if (dry) return;
    mgrParkLine(line, mgrPark(team), isBat); // 홈구장 특성 (기록만 바뀌고 WAR는 그대로)
    p.line = p.line ? addSeason(p.line, line, isBat) : line;
    p.mpt = clamp(isBat ? line.PA / (games * 3.6) : line.outs / (games * 1.4), 0, 1);
    stars.push({ id: p.id, name: p.name, bat: isBat, line });
  };

  // 준주전이 있으면 같은 자리 주전(여럿이면 제일 처지는 선수)이 그만큼 쉼
  const bench = mgrBench(team);
  const spelled = new Set(); // 쉬는 날이 늘어난 타순 칸 번호
  for (const p of bench) {
    if (mgrRoleKey(team, p) !== "semi") continue;
    const slots = team.lineup.map((s, i) => ({ i, pos: s.pos, p: mgrFind(team, s.id) })).filter((x) => x.p && !spelled.has(x.i));
    const same = slots.filter((x) => mgrPosGroup(x.pos) === p.pos);
    const pool = same.length ? same : slots;
    if (pool.length) spelled.add(mgrBest(pool, (x) => -mgrOvr(x.p)).i);
  }

  // 타자: 선발 라인업
  team.lineup.forEach((slot, i) => {
    const p = mgrFind(team, slot.id);
    if (!p || !mgrCanPlay(p)) return;
    let share = slot.pos === "포수" ? 0.82 : 0.93;
    if (spelled.has(i)) share *= 0.78;
    if (p.inj > 0) share *= 0.55;
    if (p.rest) share *= 0.7;
    const g = Math.max(1, Math.round(games * share));
    const fit = mgrPosFit(p, slot.pos);
    const st = fit ? { ...p.stats, defense: p.stats.defense - fit, arm: p.stats.arm - fit / 2 } : p.stats;
    // 번갈아 쉬는 주전은 몸이 가벼워서 조금 더 잘함
    save(p, mgrBatLine(st, g, MGR_PA[i], mgrMod(mgr, team, p) + (spelled.has(i) ? 1 : 0), mgrPosGroup(slot.pos)), true);
  });
  // 타자: 벤치 (역할에 따라 나오는 경기 수와 타석 수가 다름)
  for (const p of bench) {
    const key = mgrRoleKey(team, p);
    const role = MGR_BENCH_ROLES[key];
    const catcher = p.pos === "포수";
    let share = role.g;
    let pa = role.pa;
    // 백업 포수는 주전 포수가 쉬는 날 한 경기를 통째로 뜀
    if (catcher && key === "sub") [share, pa] = [0.3, 2.6];
    if (catcher && key === "semi") share = 0.45;
    const g = Math.max(1, Math.round(games * share * (p.inj > 0 ? 0.5 : 1)));
    const line = mgrBatLine(p.stats, g, pa, mgrMod(mgr, team, p), key === "ph" ? "지명타자" : p.pos);
    if (key === "run") {
      // 대주자: 타석은 거의 없어도 도루와 득점이 붙음
      const sp = p.stats.speed;
      const tries = Math.round(g * 0.3 * clamp((sp - 45) / 40, 0, 1));
      for (let k = 0; k < tries; k++) if (Math.random() < clamp(0.6 + (sp - 64) / 100, 0.5, 0.9)) line.SB++;
      line.R += Math.round(g * 0.2);
    }
    save(p, line, true);
  }

  // 투수: 선발 로테이션
  const hook = team.tact.hook;
  const rot = team.rot.map((id) => mgrFind(team, id)).filter((p) => p && mgrCanPlay(p));
  const turn = mgr.season.mi || 0;
  let spOuts = 0;
  rot.forEach((p, i) => {
    let starts = Math.floor(games / rot.length) + ((i + turn) % rot.length < games % rot.length ? 1 : 0);
    if (p.inj > 0 || p.rest) starts = Math.ceil(starts / 2);
    if (!starts) return;
    // 빨리 바꾸면 선발은 짧고 굵게, 길게 끌면 지친 채로 던짐
    const st = hook === 1 ? p.stats : { ...p.stats, stamina: p.stats.stamina + (hook === 2 ? -14 : 10) };
    const line = mgrPitLine(st, "starter", starts, mgrMod(mgr, team, p) + (hook === 2 ? 1.5 : hook === 0 ? -1.5 : 0));
    line.role = "선발";
    spOuts += line.outs;
    pitRec.push({ id: p.id, W: line.W, L: line.L, SV: 0 });
    save(p, line, false);
    if (!dry) p.fat = clamp(p.fat + (hook === 0 ? 8 : -6), 0, 100);
  });

  // 투수: 불펜 (선발이 못 채운 이닝을 보직에 따라 나눠 던짐)
  // 마무리·셋업맨은 등판 횟수가 정해져 있고, 남는 등판을 나머지가 보직 비중(apps)대로 나눔
  const pen = team.players.filter((p) => !p.bat && mgrCanPlay(p) && !team.rot.includes(p.id));
  const apps = Math.max(0, (games * 26.5 - spOuts) / 3);
  const fixed = { closer: Math.round(games * 0.4), setup: Math.round(games * 0.46) };
  const keyOf = new Map(pen.map((p) => [p.id, mgrRoleKey(team, p)]));
  let lateCount = 0;
  let weight = 0;
  for (const key of keyOf.values()) {
    if (fixed[key]) lateCount += fixed[key];
    else weight += MGR_PEN_ROLES[key].apps;
  }
  const unit = weight ? (apps - lateCount) / weight : 0;
  for (const p of pen) {
    const key = keyOf.get(p.id);
    const role = MGR_PEN_ROLES[key];
    const closer = key === "closer";
    let n = fixed[key] || clamp(Math.round(unit * role.apps), 2, 18);
    if (p.inj > 0 || p.rest) n = Math.ceil(n / 2);
    const line = mgrPitLine(p.stats, closer ? "closer" : "setup", n, mgrMod(mgr, team, p), role.hold);
    if (key === "long") line.G = Math.ceil(n / 2); // 롱릴리프는 한 번 나오면 2이닝쯤 던짐
    line.WAR = round((line.WAR * role.lev) / 1.6, 1); // sim.js 는 불펜을 모두 1.6배로 쳐 줌. 보직의 중요도로 다시 맞춤
    line.role = role.name;
    pitRec.push({ id: p.id, W: line.W, L: line.L, SV: line.SV });
    save(p, line, false);
    // 한 달 10경기 넘게 던지면 피로가 쌓이고, 덜 던지면 풀림
    if (!dry) p.fat = clamp(p.fat + ((n / games) * 24 - 10) * 7, 0, 100);
  }
  return { war, pit: pitRec, stars };
}

// 운영 성향이 타선과 맞는지 (작은 보정)
function mgrTactMod(team) {
  const lu = team.lineup.map((s) => mgrFind(team, s.id)).filter(Boolean);
  if (!lu.length) return 0;
  const avg = (key) => lu.reduce((s, p) => s + p.stats[key], 0) / lu.length;
  return (team.tact.steal - 1) * (avg("speed") - 56) * 0.0006 + (team.tact.bunt - 1) * (58 - avg("power")) * 0.0005;
}

// 벤치 카드가 갖춰졌는지 (작은 보정). 전문 대타·대수비·대주자 자리에 맞는 선수가 있으면 접전에서 이득, 비워 두면 손해
function mgrBenchMod(team) {
  const bench = mgrBench(team);
  const top = (key, score) => {
    const list = bench.filter((p) => mgrRoleKey(team, p) === key).map(score);
    return list.length ? Math.max(...list) : 45;
  };
  const part = (v, base, k) => clamp((v - base) * k, -0.004, 0.006);
  return (
    part(top("ph", mgrHit), 58, 0.0004) +
    part(
      top("def", (p) => (p.stats.defense + p.stats.arm) / 2),
      60,
      0.0003,
    ) +
    part(
      top("run", (p) => p.stats.speed),
      62,
      0.0003,
    )
  );
}

// 내 구단만: 선수단 분위기와 감독 성향 보정
function mgrMyMod(mgr, team) {
  const act = mgrActive(team);
  const mood = act.reduce((s, p) => s + p.mood, 0) / Math.max(1, act.length);
  let m = ((mood - 55) / 45) * 0.012;
  if (mgr.bg === "analyst") m += 0.004;
  m += (mgr.traits.data || 0) * 0.002 + (mgr.traits.fire || 0) * 0.001;
  return m;
}

// 시즌 전 전력 예상: 144경기를 기록 없이 돌려서 구단별 예상 승률
function mgrProject(mgr) {
  const wars = {};
  for (const t of mgrTeams(mgr)) wars[t.name] = mgrSimTeam(mgr, t, MGR_RULES.games, true).war;
  const mean = Object.values(wars).reduce((s, v) => s + v, 0) / 10;
  const proj = {};
  for (const name of MGR_KBO) proj[name] = clamp(0.5 + ((wars[name] - mean) / MGR_RULES.games) * MGR_WAR_K, 0.3, 0.7);
  return proj;
}

// ---------------------------------------------
// 2. 일정과 경기 결과
// ---------------------------------------------

// day번째 날 대진 5경기 [[홈, 원정], ...] (9일이면 한 바퀴, 16바퀴 = 144경기)
function mgrPairs(day) {
  const r = day % 9;
  const flip = Math.floor(day / 9) % 2;
  const arr = [0];
  for (let i = 0; i < 9; i++) arr.push(1 + ((i + r) % 9));
  const out = [];
  for (let i = 0; i < 5; i++) {
    const a = arr.at(i);
    const b = arr.at(9 - i);
    out.push((i + flip) % 2 ? [a, b] : [b, a]);
  }
  return out;
}

const mgrLog5 = (a, b) => (a * (1 - b)) / (a * (1 - b) + b * (1 - a));

// 점수 만들기 (이긴 쪽, 진 쪽)
function mgrScore() {
  const lose = pick([0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7]);
  return [lose + pick([1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 5, 6, 8]), lose];
}

// 경기 하나 기록. day 자리의 '?'(결정 대기)를 채울 때도 씀
// score: [이긴 팀 점수, 진 팀 점수] (경기 중 개입 live.js 는 실제 점수), 없으면 아무렇게나
function mgrPlayGame(mgr, home, away, homeWin, day, score) {
  const [ws, ls] = score || mgrScore();
  const win = homeWin ? home : away;
  const lose = homeWin ? away : home;
  win.w++;
  lose.l++;
  win.rs += ws;
  win.ra += ls;
  lose.rs += ls;
  lose.ra += ws;
  const put = (t, ch) => (t.log = t.log.slice(0, day) + ch + t.log.slice(day + 1));
  put(win, "W");
  put(lose, "L");
  const mine = home.name === mgr.team ? home : away.name === mgr.team ? away : null;
  if (mine && mgr.season.month) {
    const opp = mine === home ? away : home;
    mgr.season.month.games.push({ d: day, opp: opp.name, home: mine === home, win: mine === win, ws, ls });
  }
}

// 지금 연승(+)·연패(-)
function mgrStreak(log) {
  const s = log.replace(/\?/g, "");
  if (!s) return 0;
  const last = s[s.length - 1];
  let n = 0;
  for (let i = s.length - 1; i >= 0 && s[i] === last; i--) n++;
  return last === "W" ? n : -n;
}

// 순위표 (승률순, 같으면 득실차)
function mgrStandings(mgr) {
  const list = mgrTeams(mgr).map((t) => ({ name: t.name, w: t.w, l: t.l, pct: t.w + t.l ? t.w / (t.w + t.l) : 0, diff: t.rs - t.ra, log: t.log }));
  list.sort((a, b) => b.pct - a.pct || b.diff - a.diff);
  const top = list[0];
  list.forEach((t, i) => {
    t.rank = i + 1;
    t.gb = (top.w - t.w + (t.l - top.l)) / 2;
  });
  return list;
}
const mgrRank = (mgr, name) => mgrStandings(mgr).find((t) => t.name === name).rank;

// ---------------------------------------------
// 3. 한 달 진행
// ---------------------------------------------

// 달 시작: 부상 회복·새 부상·컨디션, 엔트리와 라인업 정리. 내 구단 소식을 글로 돌려줌
function mgrMonthPrep(mgr) {
  const notes = mgrWaiverRun(mgr); // waiver.js: 지난번 공시 결과 먼저
  for (const team of mgrTeams(mgr)) {
    const my = team.name === mgr.team;
    const safe = my && mgr.season.camp === "body" ? 0.65 : 1;
    for (const p of team.players) {
      p.form = clamp(Math.round((p.form || 0) * 0.4 + gauss() * 2.2), -6, 6);
      if (p.inj > 0) {
        p.inj = Math.max(0, p.inj - 1);
        if (p.il && p.inj < 1) {
          p.il = false;
          p.inj = 0;
          p.lv = 2; // 부상자 명단에서 풀리면 일단 2군. 올리는 건 감독(코치) 몫
          p.rehab = 1; // 퓨처스 재활 경기 전 (futures.js)
          if (my && mgr.fut && mgr.fut.rehab === "direct") {
            const err = mgrPromote(mgr, team, p.id);
            notes.push(
              err
                ? `🩹 ${p.name} 부상 회복. 1군 자리가 없어 2군에서 재활 경기부터 뛰어요.`
                : `🩹 ${p.name} 부상 회복, 바로 1군 등록. 재활 경기를 건너뛰어 이번 달은 감이 덜 올라왔어요.`,
            );
          } else if (my) notes.push(`🩹 ${p.name} 부상 회복. 이번 달은 퓨처스에서 재활 경기를 뛰어요.`);
        }
        continue;
      }
      if (p.lv !== 1) continue;
      let risk = (p.bat ? 0.02 : 0.026) + p.fat / 1500;
      if (p.risk) risk *= 3; // 무리해서 쓴 선수 (people.js 혹사), 국가대표 다녀온 선수 (abroad.js)
      risk *= mgrCoachSafe(team) * mgrPhilSafe(team); // 트레이닝코치, 육성 철학 (philosophy.js)
      p.risk = false;
      if (Math.random() >= risk * safe) continue;
      const roll = Math.random();
      const part = pick(p.bat ? MGR_INJURIES.bat : MGR_INJURIES.pit);
      if (roll < 0.5) {
        p.inj = 0.5;
        if (my) notes.push(`🩹 ${p.name} ${part}. 이번 달은 절반만 뛰어요.`);
      } else {
        p.inj = roll < 0.85 ? randomInt(1, 2) : randomInt(3, 7);
        p.il = true;
        if (my)
          notes.push(
            `🚑 ${p.name} ${part}${josaOf(part, "으로")} 부상자 명단. ${p.inj >= 3 ? "시즌 안에 돌아오기 어려울 수도 있어요" : `${p.inj}달쯤 걸려요`}.`,
          );
      }
    }
    if (my) mgrFrnTmpMonth(mgr, team, notes); // frn-temp.js: 부상 대체 외국인
    if (!my || mgr.auto) {
      const moved = mgrAutoRoster(mgr, team);
      if (my) notes.push(...moved.map((n) => `📋 ${n} (코치진)`));
    }
    if (my) notes.push(...mgrFixLineup(team).map((n) => `📋 ${n}`));
    else mgrCoachLineup(team);
  }
  return notes;
}

// 이번 달 경기를 돌림. 내 구단 접전 한두 경기는 결정 대기(결정적 순간)로 남김
function mgrPlayMonth(mgr) {
  const S = mgr.season;
  const games = MGR_RULES.monthGames;
  const teams = mgrTeams(mgr);
  const notes = mgrMonthPrep(mgr);
  mgrCaptainMonth(mgr, notes); // dugout.js: 주장 효과
  mgrRegStart(mgr); // winter.js: 등록일수용 달 시작 1군 여부
  const wars = {};
  S.pit = {};
  S.month = { games: [], pend: [], notes, stars: [] };
  for (const t of teams) {
    const r = mgrSimTeam(mgr, t, games, false);
    wars[t.name] = r.war;
    S.pit[t.name] = r.pit;
    if (t.name === mgr.team) S.month.stars = mgrPickStars(r.stars);
  }
  mgrDevMonth(mgr); // develop.js: 퓨처스리그와 유망주 성장
  mgrOfTrainMonth(mgr, S.month.notes); // outfield.js: 외야 포지션 전환 훈련
  const mean = Object.values(wars).reduce((s, v) => s + v, 0) / teams.length;
  const pct = {};
  for (const t of teams) {
    pct[t.name] = clamp(
      0.5 + ((wars[t.name] - mean) / games) * MGR_WAR_K + mgrTactMod(t) + mgrBenchMod(t) + mgrCoachWin(t) + (t.name === mgr.team ? mgrMyMod(mgr, t) : 0),
      0.25,
      0.75,
    );
  }
  mgrRainMonth(mgr, pct); // dugout.js: 우천 취소·더블헤더
  for (let d = S.mi * games; d < (S.mi + 1) * games; d++) {
    for (const [h, a] of mgrPairs(d)) {
      const home = teams[h];
      const away = teams[a];
      const p = clamp(mgrLog5(pct[home.name], pct[away.name]) + 0.02 + mgrDrEdge(mgr, home, away), 0.1, 0.9); // dataroom.js: 전력분석
      const mine = home.name === mgr.team || away.name === mgr.team;
      home.log += "?";
      away.log += "?";
      if (mine && S.month.pend.length < 2 && Math.random() < 0.08) {
        S.month.pend.push({ d, home: home.name, away: away.name, p: home.name === mgr.team ? p : 1 - p });
        continue;
      }
      mgrPlayGame(mgr, home, away, Math.random() < p, d);
    }
  }
  S.played = true;
  // 첫 경기는 경기 중 개입 (live.js), 나머지는 결정적 순간 (people.js)
  S.month.pend.forEach((g, i) => (i === 0 && mgr.liveSet !== "off" && !mgrProBanned(mgr) ? mgrLiveStart(mgr, g) : mgrMakeMoment(mgr, g)));
  if (!mgr.queue.length) mgrCloseMonth(mgr);
}

// 이번 달 잘한 타자·투수 한 명씩 (보고서용 글)
function mgrPickStars(list) {
  const out = [];
  const bats = list.filter((s) => s.bat && s.line.PA >= 40);
  const pits = list.filter((s) => !s.bat && s.line.outs >= 24);
  if (bats.length) {
    const b = mgrBest(bats, (s) => s.line.WAR);
    out.push(`${b.name} 타율 ${fmtRate(b.line.AVG)} ${b.line.HR}홈런 ${b.line.RBI}타점`);
  }
  if (pits.length) {
    const p = mgrBest(pits, (s) => s.line.WAR);
    out.push(`${p.name} ${p.line.W}승 ${p.line.L}패${p.line.SV ? ` ${p.line.SV}세이브` : ""} 평균자책 ${p.line.ERA.toFixed(2)}`);
  }
  return out;
}

// 투수 승·패·세이브 합계를 팀 성적에 맞춤 (한 달 치)
function mgrFitPitchers(team, rec, w, l) {
  const fit = (key, target) => {
    const total = rec.reduce((s, r) => s + r[key], 0);
    if (total === target) return;
    // 비율대로 다시 나누고, 남는 건 원래 많던 순서로 하나씩
    const raw = rec.map((r) => (total ? (r[key] * target) / total : target / rec.length));
    const base = raw.map(Math.floor);
    let left = target - base.reduce((s, v) => s + v, 0);
    const order = raw.map((v, i) => [v - base[i], i]).sort((a, b) => b[0] - a[0]);
    for (const [, i] of order) {
      if (left <= 0) break;
      base[i]++;
      left--;
    }
    rec.forEach((r, i) => {
      const p = mgrFind(team, r.id);
      if (p && p.line) p.line[key] = Math.max(0, (p.line[key] || 0) + base[i] - r[key]);
    });
  };
  fit("W", w);
  fit("L", l);
  const sv = rec.reduce((s, r) => s + r.SV, 0);
  if (sv > Math.round(w * 0.6)) fit("SV", Math.round(w * 0.6));
}

// 달 마감: 결정 대기 경기가 다 끝난 뒤에 불림
function mgrCloseMonth(mgr) {
  const S = mgr.season;
  const games = MGR_RULES.monthGames;
  const from = S.mi * games;
  for (const t of mgrTeams(mgr)) {
    const part = t.log.slice(from, from + games);
    const w = (part.match(/W/g) || []).length;
    mgrFitPitchers(t, S.pit[t.name] || [], w, games - w);
  }
  S.pit = null;
  mgrRegClose(mgr); // winter.js: 1군 등록일수
  if (S.mi < 5) mgrWaiverAi(mgr); // waiver.js: 다른 구단 시즌 중 방출
  for (const t of mgrTeams(mgr)) for (const p of t.players) p.rest = false; // 휴식은 한 달만
  const month = MGR_RULES.months[S.mi];
  const my = mgrMy(mgr);
  if (my) {
    const part = my.log.slice(from, from + games);
    const w = (part.match(/W/g) || []).length;
    mgrMonthReport(mgr, month, w, games - w); // people.js: 기분, 신뢰도, 기사, 다음 결정거리
    const ph = mgrPhilMonth(mgr, w, games - w); // philosophy.js
    if (ph && mgr.report) mgr.report.lines.push(ph);
    const dr = mgrDrClose(mgr); // dataroom.js: 집중 분석 상대 결과
    if (dr && mgr.report) mgr.report.lines.push(dr);
    mgrOwnerMonth(mgr); // owner.js: 모기업·구단주 일
  }
  mgrBanMonth(mgr); // dugout.js: 출장정지 한 달 끝
  if (mgr.team && S.mi < 5) mgrIncidentRoll(mgr); // dugout.js: 사건사고
  if (mgr.team) mgrCaptainSlump(mgr); // dugout.js: 6월 주장 부담
  S.mi++;
  if (mgr.team) mgrRainAsks(mgr); // dugout.js: 장마 전·9월 전 방침
  if (mgr.team) mgrDrMonth(mgr); // dataroom.js: 다음 달 상대 리포트
  S.played = false;
  S.month = null;
  if (S.mi <= MGR_TRADE.deadline + 1) mgrAiTrade(mgr, 0.25); // trade.js: 7월이 끝날 때까지 다른 구단끼리 트레이드
  if (S.mi === 5 && mgrMy(mgr) && mgr.report)
    mgr.report.lines.push(`📋 9월 확대 엔트리: 가을야구까지 1군 ${MGR_RULES.activeSept}명까지 올릴 수 있어요 (평소 ${MGR_RULES.active}명).`);
  if (S.mi === 3)
    mgrStartBreak(mgr); // season.js
  else if (S.mi >= MGR_RULES.months.length) mgrStartPost(mgr);
}
