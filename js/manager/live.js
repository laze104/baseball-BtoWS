// =============================================
// live.js : 경기 중 개입 (한 달에 한 경기, 6회부터 접전이면 감독이 직접 작전)
// 타석 하나씩 돌림. 경기 상황은 결정 대기 data.L 에 저장 (선수 값은 경기 시작 때 복사 → 중간에 트레이드돼도 안 깨짐)
// 공격: 강공·번트·스퀴즈·도루·히트앤런·대타·대주자 / 수비: 그대로·투수 교체·고의사구·전진 수비 / 코치에게 맡기기
// 작전 안 낼 때 투수 교체는 양쪽 다 코치 몫 (선발 투구 수, 8회 필승조, 9회 세이브 상황 마무리)
// 끝나면 실제 점수로 mgrPlayGame (team-sim.js). 연장은 승부 날 때까지 (순위표에 무승부 칸이 없어서)
// mgr.liveSet: "off" 면 예전 결정적 순간만
// =============================================

const MGR_LIVE = { from: 6, max: 4, ask: 0.6, k: 0.17, bb: 0.105, hr: 0.023, d2: 0.048, d3: 0.004, d1: 0.165, err: 0.022 };
const MGR_LIVE_TXT = {
  1: ["좌전 안타", "중전 안타", "우전 안타", "내야 안타", "좌중간 안타"],
  2: ["좌중간 2루타", "우중간 2루타", "좌익선상 2루타", "우익선상 2루타"],
  go: ["유격수 땅볼", "2루수 땅볼", "3루수 땅볼", "1루수 땅볼"],
  fo: ["좌익수 뜬공", "중견수 뜬공", "우익수 뜬공"],
  lo: ["유격수 직선타", "2루수 직선타", "포수 파울플라이", "3루수 파울플라이"],
};
// 비디오 판독. n: 경기당 기회 / bonus: 둘 다 번복되면 추가 / wrong: 접전 판정이 실제로 틀렸을 확률 / out1·safe1·steal: 접전이 나올 확률
const MGR_REV = { n: 2, bonus: 1, wrong: 0.4, out1: 0.07, safe1: 0.06, steal: 0.35 };
const MGR_LIVE_HITS = ["1", "2", "3", "hr"];

const mgrLiveOff = (L) => (L.top ? L.away : L.home);
const mgrLiveDef = (L) => (L.top ? L.home : L.away);
const mgrLiveRuns = (s) => s.line.reduce((a, v) => a + v, 0);
const mgrLiveHalfName = (L) => `${L.inn}회${L.top ? "초" : "말"}`;
const mgrLiveLimit = (pit) => (pit.role === "sp" ? 92 + (pit.st - 60) * 0.8 : 24 + (pit.st - 50) * 0.3);
const mgrLiveSteal = (r) => clamp(0.6 + (r.sp - 60) * 0.013, 0.3, 0.92);
const mgrLiveBox = (L, b) => L.box[b.id] || (L.box[b.id] = { ab: 0, h: 0, rbi: 0 });
const mgrLiveNow = (L) => `${mgrShort(L.away.k)} ${mgrLiveRuns(L.away)}:${mgrLiveRuns(L.home)} ${mgrShort(L.home.k)}`;

function mgrLiveBases(b) {
  const on = [0, 1, 2].filter((i) => b[i]).map((i) => i + 1);
  if (!on.length) return "주자 없음";
  return on.length === 3 ? "만루" : `${on.join("·")}루`;
}

// 선수 값 복사 (컨디션·기분·코치 효과 포함)
function mgrLiveBat(mgr, team, p) {
  const m = mgrMod(mgr, team, p);
  const s = p.stats;
  return { id: p.id, n: p.name, c: s.contact + m, pw: s.power + m, e: s.eye + m / 2, sp: s.speed };
}
function mgrLivePit(mgr, team, p) {
  const m = mgrMod(mgr, team, p);
  const s = p.stats;
  return { id: p.id, n: p.name, q: (s.velocity + s.stuff + s.breaking) / 3 + m, ctl: s.control + m / 2, st: s.stamina, role: mgrRoleKey(team, p) };
}

function mgrLiveSide(mgr, team, d) {
  const bat = (p) => mgrLiveBat(mgr, team, p);
  const lu = team.lineup
    .map((s) => mgrFind(team, s.id))
    .filter((p) => p && mgrCanPlay(p))
    .map(bat);
  const bench = mgrBench(team).map(bat);
  while (lu.length < 9 && bench.length) lu.push(bench.shift());
  const arms = team.players.filter((p) => !p.bat && mgrCanPlay(p));
  const rot = team.rot.map((id) => mgrFind(team, id)).filter((p) => p && mgrCanPlay(p));
  const sp = rot.length ? rot[d % rot.length] : mgrBest(arms, (p) => p.stats.stamina);
  const pen = arms.filter((p) => p !== sp && !team.rot.includes(p.id)).map((p) => mgrLivePit(mgr, team, p));
  return { k: team.name, lu: lu.slice(0, 9), bi: 0, bench, pit: { ...mgrLivePit(mgr, team, sp), role: "sp" }, pc: 0, pr: 0, pen, used: [], line: [], h: 0 };
}

// ---------------------------------------------
// 1. 시작과 진행
// ---------------------------------------------
function mgrLiveStart(mgr, g) {
  const home = mgrTeamOf(mgr, g.home);
  const away = mgrTeamOf(mgr, g.away);
  const me = g.home === mgr.team ? "home" : "away";
  const L = { g, me, inn: 1, top: true, outs: 0, b: [null, null, null], home: mgrLiveSide(mgr, home, g.d), away: mgrLiveSide(mgr, away, g.d) };
  Object.assign(L, { asks: 0, half: -1, auto: false, end: false, log: [], ops: [], ok: [0, 0], fx: [], box: {}, opt: {}, go: null, goP: null });
  Object.assign(L, { rev: MGR_REV.n, revOk: 0, revUsed: 0, close: null }); // 비디오 판독
  L.away.line.push(0);
  const opp = me === "home" ? away : home;
  L.title = `⚾ 경기 중 개입 · ${mgrDate(g.d)} ${mgrShort(opp.name)}전`;
  const res = mgrLiveGo(mgr, L);
  if (res) {
    // 작전 낼 상황 없이 끝난 경기
    mgrMail(mgr, `${L.title} → ${res.title}`, res.text, "decision");
    if (mgr.season.month) mgr.season.month.notes.push(`⚾ 개입 경기는 작전 낼 접전이 안 나왔어요. ${res.text}`);
  }
}

// 다음 결정까지 돌리고, 결정이 있으면 대기열에 올림. 경기가 끝나면 결과를 돌려줌
function mgrLiveGo(mgr, L) {
  const need = mgrLiveRun(L);
  if (!need) return mgrLiveFinish(mgr, L);
  mgrLiveAsk(mgr, L, need);
  return null;
}

function mgrLiveRun(L) {
  if (L.rev === undefined) Object.assign(L, { rev: MGR_REV.n, revOk: 0, revUsed: 0, close: null }); // 옛 저장
  for (let guard = 0; guard < 700; guard++) {
    if (L.close) {
      // 접전 판정: 감독이 판독 신청할지 (코치에게 맡겼으면 코치가 정함)
      if (L.auto || L.rev <= 0) {
        if (L.rev > 0 && Math.random() < (L.close.wrong ? 0.65 : 0.25)) mgrLiveReview(L, true);
        L.close = null;
      } else return "rev";
    }
    if (L.pro) {
      // 항의·벤치클리어링 시비 (protest.js). 코치가 맡았거나 감독이 퇴장당했으면 코치가 정리
      if (L.auto) mgrProAuto(L);
      else return "pro";
    }
    if (!L.end && L.outs >= 3) {
      mgrLiveEndHalf(L);
      mgrProPayback(L); // protest.js: 보복구 예고했으면 이번 수비 이닝 첫 타자
    }
    if (L.end) return null;
    const need = mgrLiveNeed(L);
    if (need) return need;
    mgrLiveAiPitch(L, mgrLiveDef(L));
    mgrLivePA(L, {});
  }
  L.end = true;
  return null;
}

function mgrLiveEndHalf(L) {
  const hs = mgrLiveRuns(L.home);
  const as = mgrLiveRuns(L.away);
  if (L.top) {
    if (L.inn >= 9 && hs > as) return (L.end = true); // 9회말 없이 끝
    L.top = false;
  } else {
    if (L.inn >= 9 && hs !== as) return (L.end = true);
    if (L.inn >= 18) {
      // 너무 길어지면 그냥 끝냄 (거의 안 나옴)
      const s = Math.random() < 0.5 ? L.home : L.away;
      s.line[s.line.length - 1]++;
      return (L.end = true);
    }
    L.inn++;
    L.top = true;
    if (L.inn > 9) L.log.push({ t: `⏱️ 연장 ${L.inn}회`, i: 1 });
  }
  L.outs = 0;
  L.b = [null, null, null];
  const off = mgrLiveOff(L);
  off.line[L.inn - 1] = off.line[L.inn - 1] || 0;
  mgrLiveInnPen(L, mgrLiveDef(L));
}

// 감독에게 물을 상황인지: 6회부터, 3점 차 안, 주자가 있거나(공격) 투수가 지쳤을 때(수비). 반 이닝에 한 번
function mgrLiveNeed(L) {
  if (L.auto || L.end) return null;
  const half = L.inn * 2 + (L.top ? 0 : 1);
  if (L.half === half || L.asks >= MGR_LIVE.max + Math.max(0, L.inn - 9)) return null;
  const diff = Math.abs(mgrLiveRuns(L.home) - mgrLiveRuns(L.away));
  if (L.inn < MGR_LIVE.from || diff > (L.inn >= 8 && !L.asks ? 4 : 3)) return null;
  const mineOff = (L.top ? "away" : "home") === L.me;
  const def = mgrLiveDef(L);
  const on = L.b.some(Boolean);
  const tired = def.pc > mgrLiveLimit(def.pit) - 8;
  if (!on && !(!mineOff && tired && L.outs === 0)) return null;
  if (!(L.inn >= 8 && L.asks < 2) && Math.random() > MGR_LIVE.ask) return null;
  return mineOff ? "off" : "def";
}

// ---------------------------------------------
// 2. 타석 하나
// ---------------------------------------------
function mgrLivePA(L, o) {
  const off = mgrLiveOff(L);
  const def = mgrLiveDef(L);
  const bat = off.lu[off.bi % off.lu.length];
  off.bi++;
  const pit = def.pit;
  const B = MGR_SIM_LEVEL.bat;
  const P = MGR_SIM_LEVEL.pit;
  if (L.fire > 0 && off === L[L.me]) {
    // 항의·벤클로 달아오른 우리 타자 (protest.js)
    L.fire--;
    o = { ...o, hit: (o.hit || 1) * MGR_PRO.fireHit, k: (o.k || 1) * MGR_PRO.fireK };
  }
  const c = bat.c - (o.cold || 0);
  const pw = bat.pw - (o.cold || 0);
  const t = Math.max(0, (def.pc - mgrLiveLimit(pit)) / 25); // 한계 투구 수를 넘기면 맞기 시작함
  const ex = Math.exp;
  const hitM = ex((c - B) * 0.016 - (pit.q - P) * 0.012) * (1 + 0.35 * t) * (o.hit || 1);
  const rates = [
    ["k", MGR_LIVE.k * ex((pit.q - P) * 0.022 - (c - B) * 0.018) * (1 - Math.min(0.4, 0.25 * t)) * (o.k || 1)],
    ["bb", MGR_LIVE.bb * ex((bat.e - B) * 0.02 - (pit.ctl - P) * 0.022) * (1 + 0.4 * t)],
    ["hr", MGR_LIVE.hr * ex((pw - B) * 0.035 - (pit.q - P) * 0.02) * (1 + 0.5 * t) * (o.hr || 1)],
    ["3", MGR_LIVE.d3 * ex((bat.sp - 60) * 0.03)],
    ["2", MGR_LIVE.d2 * hitM * ex((pw - B) * 0.012)],
    ["1", MGR_LIVE.d1 * hitM],
  ];
  let r = Math.random();
  let ev = "out";
  for (const [k, v] of rates) {
    if (r < v) {
      ev = k;
      break;
    }
    r -= v;
  }
  if (ev === "out") {
    const x = Math.random();
    ev = x < 0.46 ? "go" : x < 0.8 ? "fo" : "lo";
  }
  def.pc += ev === "k" ? randomInt(4, 7) : ev === "bb" ? randomInt(5, 7) : randomInt(2, 5);
  const box = mgrLiveBox(L, bat);
  if (ev !== "bb") box.ab++;
  if (MGR_LIVE_HITS.includes(ev)) {
    box.h++;
    off.h++;
  }
  const before = mgrLiveRuns(off);
  const empty = !L.b.some(Boolean);
  const outs0 = L.outs;
  const txt = mgrLiveEvent(L, ev, bat, o);
  const n = mgrLiveLine(L, bat, txt, before, MGR_LIVE_HITS.includes(ev));
  if (!L.end && empty) mgrLiveClose(L, ev, bat, outs0);
  if (!L.close) mgrProRoll(L, ev, bat, txt); // protest.js: 빈볼·판정 시비
  return { ev, txt, n, bat };
}

// 점수 하나. 리드를 잡는 점수면 결승타 후보로 표시
function mgrLiveScore(L, bat) {
  const off = mgrLiveOff(L);
  const def = mgrLiveDef(L);
  const lead = mgrLiveRuns(off) - mgrLiveRuns(def);
  off.line[L.inn - 1]++;
  def.pr++;
  if (bat) mgrLiveBox(L, bat).rbi++;
  if (lead === 0) L.goP = off.k;
  if (!L.top && L.inn >= 9 && mgrLiveRuns(L.home) > mgrLiveRuns(L.away)) L.end = true; // 끝내기
}

// 플레이 한 줄 기록. 점수 난 플레이·안타는 중요 줄
function mgrLiveLine(L, bat, txt, before, hit) {
  const off = mgrLiveOff(L);
  const n = mgrLiveRuns(off) - before;
  const head = mgrLiveHalfName(L);
  const walk = L.end && !L.top && n ? " 끝내기!" : "";
  const line = `${head} ${bat.n}: ${txt}${n ? ` (${n}점 · ${mgrLiveNow(L)})${walk}` : ""}`;
  L.log.push({ t: n ? `🔥 ${line}` : line, i: n || hit ? 1 : 0 });
  if (L.goP) {
    L.go = { k: L.goP, t: `${head} ${bat.n} ${txt}` };
    L.goP = null;
  }
  return n;
}

// 주자 없을 때 1루 접전이 났는지. 우리에게 불리한 판정만 판독 거리 (L.close)
function mgrLiveClose(L, ev, bat, outs0) {
  if (L.close) return;
  const mineOff = mgrLiveOff(L) === L[L.me];
  let kind = "";
  if (mineOff && ev === "go" && L.outs === outs0 + 1 && !L.b.some(Boolean) && Math.random() < MGR_REV.out1) kind = "out1";
  if (!mineOff && ev === "1" && L.b[0] && L.b[0].id === bat.id && !L.b[1] && !L.b[2] && Math.random() < MGR_REV.safe1) kind = "safe1";
  if (!kind) return;
  const last = L.log[L.log.length - 1];
  if (last) last.t = last.t.replace(/: [^(]*$/, kind === "out1" ? ": 내야 땅볼, 1루 접전 끝에 아웃" : ": 내야안타, 1루 접전 끝에 세이프");
  if (last) last.i = 1;
  L.close = { kind, id: bat.id, n: bat.n, sp: bat.sp, wrong: Math.random() < MGR_REV.wrong };
}

// 판독 결과 적용. coach: 코치가 신청함
function mgrLiveReview(L, coach) {
  const c = L.close;
  if (!c || L.rev <= 0) return;
  L.rev--;
  L.revUsed++;
  const who = coach ? "코치진이 " : "";
  if (!c.wrong) {
    L.log.push({ t: `📺 ${who}비디오 판독 신청 → 원심 유지`, i: 1 });
    if (!coach) {
      L.ops.push(`${mgrLiveHalfName(L)} 판독 실패`);
      if (Math.random() < 0.5) mgrProAfterReview(L, c); // protest.js: 항의할지 (반은 그냥 넘어감)
    }
    return;
  }
  L.revOk++;
  if (L.revOk === 2 && L.revUsed === 2) L.rev += MGR_REV.bonus;
  const off = mgrLiveOff(L);
  const box = mgrLiveBox(L, { id: c.id || (c.r && c.r.id) });
  let t = "";
  if (c.kind === "out1") {
    L.outs--;
    L.b[0] = { id: c.id, n: c.n, sp: c.sp };
    box.h++;
    off.h++;
    t = `${c.n} 세이프로 번복! 내야안타`;
  } else if (c.kind === "safe1") {
    L.outs++;
    L.b[0] = null;
    box.h = Math.max(0, box.h - 1);
    off.h = Math.max(0, off.h - 1);
    t = `${c.n} 아웃으로 번복!`;
  } else {
    L.outs--;
    L.b[1] = c.r;
    L.ok[0]++;
    L.ok[1] = Math.max(0, L.ok[1] - 1);
    t = `${c.n} 2루 세이프로 번복! 도루 성공`;
  }
  L.log.push({ t: `📺 ${who}비디오 판독 → ${t}`, i: 1 });
  if (!coach) L.ops.push(`${mgrLiveHalfName(L)} 판독 번복`);
}

// 결과에 따라 주자·아웃 정리
function mgrLiveEvent(L, ev, bat, o) {
  const b = L.b;
  const me = { id: bat.id, n: bat.n, sp: bat.sp };
  const run = (rbi) => mgrLiveScore(L, rbi ? bat : null);
  if (ev === "k") {
    L.outs++;
    if (o.hnr && b[0] && L.outs < 3) {
      if (Math.random() < mgrLiveSteal(b[0])) {
        b[1] = b[0];
        b[0] = null;
        return "헛스윙 삼진, 뛰던 1루 주자는 2루에 살았어요";
      }
      b[0] = null;
      L.outs++;
      return "헛스윙 삼진, 뛰던 1루 주자까지 잡혀 더블아웃";
    }
    return pick(["헛스윙 삼진", "루킹 삼진", "헛스윙 삼진"]);
  }
  if (ev === "bb") {
    if (b[0]) {
      if (b[1]) {
        if (b[2]) run(true);
        b[2] = b[1];
      }
      b[1] = b[0];
    }
    b[0] = me;
    return pick(["볼넷", "볼넷", "몸에 맞는 공"]);
  }
  if (ev === "hr") {
    const n = b.filter(Boolean).length;
    for (let i = 0; i < 4; i++) if (i === 3 || b[i]) run(true);
    L.b = [null, null, null];
    return n === 3 ? "만루 홈런!" : n ? `${n + 1}점 홈런!` : "솔로 홈런!";
  }
  if (ev === "3") {
    for (let i = 0; i < 3; i++) if (b[i]) run(true);
    L.b = [null, null, me];
    return pick(["우중간 3루타", "우익선상 3루타"]);
  }
  if (ev === "2") {
    if (b[2]) run(true);
    if (b[1]) run(true);
    const r1 = b[0];
    L.b = [null, me, null];
    if (r1) {
      if (Math.random() < 0.45 + (r1.sp - 60) * 0.012 + (L.outs === 2 ? 0.2 : 0) + (o.hnr ? 0.3 : 0)) run(true);
      else L.b[2] = r1;
    }
    return pick(MGR_LIVE_TXT[2]);
  }
  if (ev === "1") {
    if (b[2]) run(true);
    const r2 = b[1];
    const r1 = b[0];
    L.b = [me, null, null];
    if (r2) {
      if (Math.random() < 0.64 + (r2.sp - 60) * 0.012 + (L.outs === 2 ? 0.25 : 0)) run(true);
      else L.b[2] = r2;
    }
    if (r1) {
      if (!L.b[2] && Math.random() < (o.hnr ? 0.7 : 0.25) + (r1.sp - 60) * 0.01) L.b[2] = r1;
      else L.b[1] = r1;
    }
    return pick(MGR_LIVE_TXT[1]);
  }
  const where = pick(MGR_LIVE_TXT[ev]);
  if (ev === "go" && Math.random() < MGR_LIVE.err) {
    // 실책: 타자 살고 주자 한 베이스씩
    if (b[2]) run(false);
    L.b = [me, b[0], b[1]];
    return `${where.replace(" 땅볼", "")} 실책으로 출루`;
  }
  if (ev === "go") {
    if (b[0] && L.outs < 2 && !o.hnr && Math.random() < 0.42 - (bat.sp - 60) * 0.006) {
      L.outs += 2;
      b[0] = null;
      if (L.outs < 3) {
        if (b[2]) {
          run(false);
          b[2] = null;
        }
        if (b[1]) {
          b[2] = b[1];
          b[1] = null;
        }
      }
      return `${where}, 병살`;
    }
    L.outs++;
    if (L.outs >= 3) return where;
    if (b[0] && !o.hnr && Math.random() < 0.45) {
      // 선행 주자 아웃, 타자는 1루
      b[0] = null;
      if (b[1]) {
        if (b[2]) run(true);
        b[2] = b[1];
        b[1] = null;
      } else if (b[2] && Math.random() < (o.inf ? 0.15 : 0.45)) {
        run(true);
        b[2] = null;
      }
      b[0] = me;
      return `${where}, 선행 주자 아웃`;
    }
    const f2 = b[0] && b[1];
    const f3 = f2 && b[2];
    if (b[2] && (f3 || Math.random() < (o.inf ? 0.15 : 0.5))) {
      run(true);
      b[2] = null;
    }
    if (b[1] && (f2 || (!b[2] && Math.random() < 0.6))) {
      b[2] = b[1];
      b[1] = null;
    }
    if (b[0]) {
      b[1] = b[0];
      b[0] = null;
    }
    return o.inf && b[2] ? `${where}, 전진 수비에 3루 주자 묶임` : where;
  }
  L.outs++;
  if (L.outs >= 3) return where;
  if (ev === "fo") {
    if (b[2] && Math.random() < 0.66 + (b[2].sp - 60) * 0.008) {
      run(true);
      b[2] = null;
      return `${where}, 희생플라이`;
    }
    if (b[1] && !b[2] && Math.random() < 0.3) {
      b[2] = b[1];
      b[1] = null;
    }
    return where;
  }
  if (o.hnr && b[0] && Math.random() < 0.5) {
    b[0] = null;
    L.outs++;
    return `${where}, 뛰던 1루 주자 못 돌아와 더블아웃`;
  }
  return where;
}

// 보내기 번트 (3루가 빈 때)
function mgrLiveBunt(L, bat) {
  const off = mgrLiveOff(L);
  const before = mgrLiveRuns(off);
  const b = L.b;
  off.bi++;
  mgrLiveDef(L).pc += 2;
  const ok = clamp(0.78 + (bat.c - MGR_SIM_LEVEL.bat) * 0.004, 0.6, 0.92);
  const r = Math.random();
  let txt;
  L.outs++;
  if (r < ok) {
    if (b[1]) {
      b[2] = b[1];
      b[1] = null;
    }
    if (b[0]) {
      b[1] = b[0];
      b[0] = null;
    }
    txt = "보내기 번트 성공";
  } else if (r < ok + (1 - ok) * 0.6) {
    const lead = b[1] ? 1 : 0;
    b[lead] = null;
    if (lead === 1 && b[0]) b[1] = b[0];
    b[0] = { id: bat.id, n: bat.n, sp: bat.sp };
    txt = "번트가 강해 선행 주자가 아웃";
  } else txt = "번트가 떠서 잡힘, 주자는 그대로";
  mgrLiveLine(L, bat, txt, before, false);
  return { ok: r < ok, txt };
}

// 스퀴즈 (3루 주자 있을 때)
function mgrLiveSqueeze(L, bat) {
  const off = mgrLiveOff(L);
  const before = mgrLiveRuns(off);
  const b = L.b;
  off.bi++;
  mgrLiveDef(L).pc += 2;
  const ok = clamp(0.6 + (bat.c - MGR_SIM_LEVEL.bat) * 0.005 + (b[2].sp - 60) * 0.004, 0.4, 0.82);
  L.outs++;
  let txt;
  if (Math.random() < ok) {
    mgrLiveScore(L, bat);
    b[2] = null;
    if (b[1]) {
      b[2] = b[1];
      b[1] = null;
    }
    if (b[0]) {
      b[1] = b[0];
      b[0] = null;
    }
    txt = "스퀴즈 성공! 3루 주자 홈인";
  } else {
    b[2] = null;
    if (!b[0]) {
      b[0] = { id: bat.id, n: bat.n, sp: bat.sp }; // 타자는 살고 3루 주자가 아웃
    }
    txt = "번트가 빗맞아 3루 주자가 협살로 아웃";
  }
  mgrLiveLine(L, bat, txt, before, false);
  return { ok: txt.includes("성공"), txt };
}

// 1루 주자 2루 도루
function mgrLiveStealGo(L) {
  const r1 = L.b[0];
  mgrLiveDef(L).pc += 1;
  if (Math.random() < mgrLiveSteal(r1)) {
    L.b[1] = r1;
    L.b[0] = null;
    return { ok: true, txt: `${r1.n} 2루 도루 성공` };
  }
  L.b[0] = null;
  L.outs++;
  if (Math.random() < MGR_REV.steal) L.close = { kind: "steal", r: r1, n: r1.n, wrong: Math.random() < MGR_REV.wrong };
  return { ok: false, txt: `${r1.n} 2루에서 태그 아웃` };
}

// ---------------------------------------------
// 3. 코치 투수 운용 (양쪽, 작전 안 낼 때)
// ---------------------------------------------
function mgrLiveSwap(L, def, p) {
  if (!p) return;
  def.used.push({ id: def.pit.id, n: def.pit.n, pc: def.pc, role: def.pit.role });
  def.pen.splice(def.pen.indexOf(p), 1);
  L.log.push({ t: `🔄 ${mgrShort(def.k)} 투수 교체: ${def.pit.n} → ${p.n}`, i: 1 });
  def.pit = p;
  def.pc = 0;
  def.pr = 0;
}

function mgrLivePenPick(L, def) {
  const pen = def.pen;
  if (!pen.length) return null;
  const lead = mgrLiveRuns(def) - mgrLiveRuns(def === L.home ? L.away : L.home);
  let want;
  if (L.inn >= 9 && lead >= 1 && lead <= 3) want = ["closer", "setup", "win"];
  else if (L.inn >= 7 && lead >= -1 && lead <= 3) want = ["setup", "win", "chase"];
  else if (lead <= -4 || lead >= 6) want = ["mop", "long", "chase"];
  else want = ["win", "chase", "long", "setup"];
  for (const r of want) {
    const c = pen.filter((p) => p.role === r);
    if (c.length) return mgrBest(c, (p) => p.q);
  }
  const rest = pen.filter((p) => p.role !== "closer");
  return mgrBest(rest.length ? rest : pen, (p) => p.q);
}

// 타석 전: 지쳤거나 많이 맞으면 바꿈
function mgrLiveAiPitch(L, def) {
  const sp = def.pit.role === "sp";
  const pull = def.pc >= mgrLiveLimit(def.pit) + 6 || (sp ? def.pr >= 6 || (def.pr >= 4 && L.inn >= 5 && def.pc > 70) : def.pr >= 3 && def.pc > 12);
  if (pull) mgrLiveSwap(L, def, mgrLivePenPick(L, def));
}

// 이닝 시작: 9회 세이브 상황 마무리, 8회 리드면 필승조, 불펜은 보통 한 이닝
function mgrLiveInnPen(L, def) {
  const lead = mgrLiveRuns(def) - mgrLiveRuns(mgrLiveOff(L));
  const cl = def.pen.find((p) => p.role === "closer");
  if (L.inn >= 9 && lead >= 1 && lead <= 3 && cl && def.pit.role !== "closer") return mgrLiveSwap(L, def, cl);
  if (L.inn >= 8 && lead >= 0 && lead <= 3 && def.pit.role === "sp") return mgrLiveSwap(L, def, mgrLivePenPick(L, def));
  if (def.pit.role === "sp" && def.pc >= mgrLiveLimit(def.pit) - 12) return mgrLiveSwap(L, def, mgrLivePenPick(L, def));
  if (def.pit.role !== "sp" && def.pc >= 16) mgrLiveSwap(L, def, mgrLivePenPick(L, def));
}

// ---------------------------------------------
// 4. 감독 결정
// ---------------------------------------------
const mgrLiveLegs = (r) => (r.sp >= 75 ? "발이 아주 빨라요" : r.sp >= 62 ? "발이 빠른 편이에요" : "발은 느린 편이에요");

function mgrLiveBoard(L) {
  const n = Math.max(9, L.inn);
  const cols = Array.from({ length: n }, (_, i) => i);
  const row = (s) =>
    `<tr class="${s === L[L.me] ? "mine" : ""}"><td class="name">${mgrShort(s.k)}</td>${cols.map((i) => `<td>${s.line[i] !== undefined ? s.line[i] : L.end && s === L.home && i === L.inn - 1 ? "X" : ""}</td>`).join("")}<td><b>${mgrLiveRuns(s)}</b></td><td>${s.h}</td></tr>`;
  return `<div class="mgr-scroll"><table class="mgr-live-board"><tr><th></th>${cols.map((i) => `<th>${i + 1}</th>`).join("")}<th>R</th><th>H</th></tr>${row(L.away)}${row(L.home)}</table></div>`;
}

// 판독 요청 화면 (접전 판정 뒤)
function mgrLiveRevAsk(mgr, L) {
  const c = L.close;
  const mineOff = mgrLiveOff(L) === L[L.me];
  const what = {
    out1: `${c.n} 1루에서 아웃 판정. 더그아웃에서 보기엔 발이 먼저 닿은 것 같기도 해요`,
    safe1: `${c.n} 내야안타, 1루 세이프 판정. 더그아웃에서 보기엔 공이 먼저 들어간 것 같기도 해요`,
    steal: `${c.n} 2루 도루 태그 아웃 판정. 더그아웃에서 보기엔 손이 먼저 들어간 것 같기도 해요`,
  }[c.kind];
  const hint = c.wrong ? (Math.random() < 0.7 ? "번복될 것 같아요" : "반반이에요") : Math.random() < 0.6 ? "원심 유지 같아요" : "반반이에요";
  const keep = L.log.slice(-4);
  let text = `<div class="mgr-live">${mgrLiveBoard(L)}`;
  if (keep.length) text += `<ul class="mgr-live-log">${keep.map((x) => `<li>${x.t}</li>`).join("")}</ul>`;
  text += `<p class="mgr-live-now"><b>📺 ${mgrLiveHalfName(L)} 접전</b> · ${mineOff ? "🏏 우리 공격" : "🧤 우리 수비"}</p>`;
  // v2.2: 느린 화면은 신청한 뒤에만 보여 줌 (실제 KBO도 판독 센터 화면은 신청해야 나옴). 여기선 전력분석팀 말만 듣고 정함
  text += `<p>${what}. 전력분석팀: "${hint}"</p><p class="small">느린 화면은 판독을 신청해야 볼 수 있어요. 비디오 판독은 한 경기 ${MGR_REV.n}번까지 신청할 수 있어요. 두 번 다 번복되면 한 번 더 생겨요. 지금 남은 기회 ${L.rev}번.</p></div>`;
  L.log = [];
  mgrAsk(
    mgr,
    "live",
    L.title,
    text,
    [
      { id: "rv", label: `📺 비디오 판독 신청 (남은 ${L.rev}번)`, detail: "번복되면 판정이 뒤집혀요. 원심 유지면 기회만 하나 줄어요" },
      { id: "rvno", label: "그냥 간다", detail: "기회를 아껴요" },
    ],
    { L, kind: "rev" },
  );
}

// 판독 결과 화면: 리플레이 + 결과 한 줄. 누르면 경기 계속
function mgrLiveReplayAsk(mgr, L) {
  const rp = L.rp;
  L.rp = null;
  let text = `<div class="mgr-live">${mgrLiveBoard(L)}`;
  text += mgrReplayHtml(rp);
  if (L.log.length) text += `<ul class="mgr-live-log">${L.log.map((x) => `<li>${x.t}</li>`).join("")}</ul>`;
  text += `</div>`;
  mgrAsk(mgr, "live", L.title, text, [{ id: "rpok", label: "▶ 경기 계속", detail: rp.res === "flip" ? "판정이 뒤집혔어요" : "원심대로 가요" }], {
    L,
    kind: "rp",
  });
}

function mgrLiveAsk(mgr, L, kind) {
  if (kind === "rev") return mgrLiveRevAsk(mgr, L);
  if (kind === "pro") return mgrProAsk(mgr, L); // protest.js
  const off = mgrLiveOff(L);
  const def = mgrLiveDef(L);
  const bat = off.lu[off.bi % off.lu.length];
  const nxt = off.lu[(off.bi + 1) % off.lu.length];
  const box = L.box[bat.id];
  const b = L.b;
  const opts = [];
  L.opt = {};
  if (kind === "off") {
    opts.push({ id: "swing", label: "강공", detail: `${mgrJ(bat.n, "이")} 해결하길 기대해요` });
    if (b[2] && L.outs < 2) opts.push({ id: "squeeze", label: "스퀴즈 번트", detail: "3루 주자를 번트로 불러들여요. 실패하면 주자가 죽어요" });
    else if (L.outs === 0 && (b[0] || b[1])) opts.push({ id: "bunt", label: "보내기 번트", detail: "아웃 하나를 주고 주자를 한 베이스씩 보내요" });
    if (b[0] && !b[1]) {
      opts.push({ id: "steal", label: "도루", detail: `1루 주자 ${b[0].n}, ${mgrLiveLegs(b[0])}` });
      if (L.outs < 2) opts.push({ id: "hnr", label: "히트앤런", detail: "주자가 뛰고 타자는 맞혀요. 병살은 피하지만 헛치면 주자가 위험해요" });
    }
    const ph = off.bench.length ? mgrBest(off.bench, (p) => p.c + p.pw) : null;
    if (ph && ph.c + ph.pw > bat.c + bat.pw + 3) {
      L.opt.ph = ph.id;
      opts.push({ id: "ph", label: `대타 ${ph.n}`, detail: `${bat.n} 대신 쳐요. 벤치에서 바로 나오면 감이 조금 덜해요` });
    }
    const pr = off.bench.length ? mgrBest(off.bench, (p) => p.sp) : null;
    if (b[0] && !b[1] && pr && pr.id !== L.opt.ph && pr.sp >= b[0].sp + 12) {
      L.opt.pr = pr.id;
      opts.push({ id: "pr", label: `대주자 ${pr.n} + 도루`, detail: `${b[0].n} 대신 ${mgrJ(pr.n, "이")} 1루에 서서 바로 뛰어요` });
    }
  } else {
    opts.push({ id: "stay", label: `${def.pit.n} 그대로`, detail: `투구 수 ${def.pc}개${def.pc > mgrLiveLimit(def.pit) - 8 ? ", 힘이 떨어져 가요" : ""}` });
    const pen = [...def.pen].sort((x, y) => (L.inn >= 8 && y.role === "closer") - (L.inn >= 8 && x.role === "closer") || y.q - x.q);
    const roleName = (p) => (MGR_PEN_ROLES[p.role] ? MGR_PEN_ROLES[p.role].name : "불펜");
    pen.slice(0, 2).forEach((p, i) => {
      L.opt[`rp${i + 1}`] = p.id;
      opts.push({ id: `rp${i + 1}`, label: `${roleName(p)} ${p.n} 투입`, detail: p.role === "closer" ? "제일 믿는 카드예요. 일찍 쓰면 뒤가 비어요" : "" });
    });
    if (!b[0] && (b[1] || b[2]) && nxt)
      opts.push({ id: "ibb", label: `${bat.n} 거르기`, detail: `1루를 채우고 다음 타자 ${mgrJ(nxt.n, "와")} 승부해요. 병살을 노려요` });
    if (b[2] && L.outs < 2) opts.push({ id: "inf", label: "전진 수비", detail: "땅볼에 3루 주자를 묶어요. 대신 내야를 빠지는 타구가 늘어요" });
  }
  opts.push({ id: "auto", label: "코치에게 맡기기", detail: "남은 경기는 코치진이 알아서 해요" });

  const head = `${mgrLiveHalfName(L)} ${L.outs}사 ${mgrLiveBases(b)}`;
  const today = box ? `오늘 ${box.ab}타수 ${box.h}안타${box.rbi ? ` ${box.rbi}타점` : ""}` : "오늘 첫 타석";
  // 지난 결정 뒤 플레이: 중요한 줄 5개 + 마지막 3줄, 순서대로
  const keep = new Set([
    ...L.log
      .map((x, k) => (x.i ? k : -1))
      .filter((k) => k >= 0)
      .slice(-5),
    ...[0, 1, 2].map((k) => L.log.length - 1 - k).filter((k) => k >= 0),
  ]);
  const log = L.log.filter((x, k) => keep.has(k));
  let text = `<div class="mgr-live">${p3dLiveBgHtml(L)}${mgrLiveBoard(L)}`; // 홈구장 밤 경기 배경 (ui/park3d.js)
  if (log.length) text += `<ul class="mgr-live-log">${log.map((x) => `<li>${x.t}</li>`).join("")}</ul>`;
  text += `<p class="mgr-live-now"><b>${head}</b> · ${kind === "off" ? "🏏 우리 공격" : "🧤 우리 수비"}</p>`;
  text += `<p class="small">타석 ${bat.n} (${today}) · 마운드 ${def.pit.n} (투구 수 ${def.pc}개)</p></div>`;
  L.log = [];
  mgrAsk(mgr, "live", L.title, text, opts, { L, kind });
}

// 고른 작전 실행 (그 타석까지)
function mgrLiveApply(L, opt) {
  const off = mgrLiveOff(L);
  const def = mgrLiveDef(L);
  const head = mgrLiveHalfName(L);
  const mineOff = off === L[L.me];
  const idx = off.bi % off.lu.length;
  const bat = off.lu[idx];
  const note = (t, ok) => {
    L.ops.push(`${head} ${t}`);
    L.log.push({ t: `🎯 ${t}`, i: 1 });
    if (ok !== undefined) L.ok[ok ? 0 : 1]++;
  };
  const take = (id) =>
    off.bench.splice(
      off.bench.findIndex((p) => p.id === id),
      1,
    )[0];
  let o = {};
  let label = "";
  let ph = null;
  if (/^(pro|bc)_/.test(opt)) return mgrProApply(L, opt); // protest.js
  if (opt === "rpok") return; // 리플레이 보고 계속
  if (opt === "rv" || opt === "rvno") {
    if (opt === "rv") {
      L.rp = { ...mgrReplayData(L, L.close), res: L.close.wrong ? "flip" : "keep" }; // 판독 결과 리플레이 (mgrLiveReplayAsk)
      mgrLiveReview(L, false);
    } else L.log.push({ t: "📺 판독 신청 안 함. 원심대로 가요", i: 1 });
    L.close = null;
    return;
  }
  if (opt === "auto") {
    L.auto = true;
    L.ops.push(`${head} 코치에게 맡김`);
    return mgrLivePA(L, {});
  }
  if (opt === "bunt" || opt === "squeeze") {
    const r = opt === "bunt" ? mgrLiveBunt(L, bat) : mgrLiveSqueeze(L, bat);
    return note(`${opt === "bunt" ? "번트" : "스퀴즈"}: ${r.txt}`, r.ok);
  }
  if (opt === "steal" || opt === "pr") {
    if (opt === "pr" && L.opt.pr) {
      const pr = take(L.opt.pr);
      const at = off.lu.findIndex((p) => p.id === L.b[0].id);
      if (at >= 0) off.lu[at] = pr;
      note(`대주자 ${pr.n} (${L.b[0].n} 대신)`);
      L.b[0] = { id: pr.id, n: pr.n, sp: pr.sp };
    }
    const r = mgrLiveStealGo(L);
    note(`도루: ${r.txt}`, r.ok);
    if (L.outs >= 3 || L.close) return; // 접전이면 판독부터
  } else if (opt === "hnr") {
    o = { k: 0.75, hit: 1.05, hr: 0.7, hnr: true };
    label = "히트앤런";
  } else if (opt === "ph" && L.opt.ph) {
    ph = take(L.opt.ph);
    off.lu[idx] = ph;
    L.fx.push({ id: bat.id, mood: -3 });
    o = { cold: 3 };
    label = `대타 ${ph.n} (${bat.n} 대신)`;
  } else if ((opt === "rp1" || opt === "rp2") && L.opt[opt]) {
    const p = def.pen.find((x) => x.id === L.opt[opt]);
    const old = def.pit.n;
    mgrLiveSwap(L, def, p);
    label = `투수 교체 ${old} → ${p ? p.n : "?"}`;
  } else if (opt === "ibb") {
    const b = L.b;
    off.bi++;
    if (b[0]) {
      if (b[1]) b[2] = b[1];
      b[1] = b[0];
    }
    b[0] = { id: bat.id, n: bat.n, sp: bat.sp };
    def.pc += 1;
    note(`고의사구: ${mgrJ(bat.n, "을")} 거름`);
    label = "다음 타자와 승부";
  } else if (opt === "inf") {
    o = { inf: true, hit: 1.12 };
    label = "전진 수비";
  } else if (opt === "stay") label = `${def.pit.n} 그대로`;
  else label = mineOff ? "강공" : "";
  const r = mgrLivePA(L, o);
  const good = MGR_LIVE_HITS.includes(r.ev) || r.ev === "bb";
  const ok = mineOff ? r.n > 0 || good : r.n === 0 && !good;
  if (ph && MGR_LIVE_HITS.includes(r.ev)) L.fx.push({ id: ph.id, mood: 6 });
  if (label) note(`${label} → ${r.bat.n} ${r.txt}${r.n ? ` (${r.n}점)` : ""}`, ok);
}

MGR_HANDLERS.live = (mgr, item, opt) => {
  const L = item.data.L;
  L.log = [];
  if (!["rev", "pro", "rp"].includes(item.data.kind)) {
    L.asks++;
    L.half = L.inn * 2 + (L.top ? 0 : 1);
  }
  mgrLiveApply(L, opt);
  if (L.rp) {
    mgrLiveReplayAsk(mgr, L);
    mgrAskFirst(mgr);
    return { title: "📺 비디오 판독", text: "" };
  }
  const res = mgrLiveGo(mgr, L);
  if (res) return res;
  mgrAskFirst(mgr); // 다음 작전을 맨 앞에
  return { title: "작전", text: "" };
};

// ---------------------------------------------
// 5. 경기 끝
// ---------------------------------------------
function mgrLiveFinish(mgr, L) {
  const my = mgrMy(mgr);
  const home = mgrTeamOf(mgr, L.g.home);
  const away = mgrTeamOf(mgr, L.g.away);
  const hs = mgrLiveRuns(L.home);
  const as = mgrLiveRuns(L.away);
  const homeWin = hs > as;
  mgrPlayGame(mgr, home, away, homeWin, L.g.d, homeWin ? [hs, as] : [as, hs]);
  const win = (L.me === "home") === homeWin;
  if (my) {
    for (const f of L.fx) {
      const p = mgrFind(my, f.id);
      if (p) p.mood = mgrClampStat(p.mood + (f.mood < 0 && p.pers === "sensitive" ? f.mood * 2 : f.mood));
    }
    const mine = L[L.me];
    for (const u of [...mine.used, { id: mine.pit.id, pc: mine.pc, role: mine.pit.role }]) {
      const p = u.role !== "sp" && mgrFind(my, u.id);
      if (p) p.fat = clamp((p.fat || 0) + Math.round(u.pc / 3), 0, 100); // 불펜 피로
    }
  }
  mgr.trust = mgrClampStat(mgr.trust + (win ? 1 : -1));
  mgr.fans = mgrClampStat(mgr.fans + (win ? 1 : -1));
  const extra = L.inn > 9 ? ` (연장 ${L.inn}회)` : "";
  const walk = homeWin && L.end && !L.top && L.inn >= 9 ? " 끝내기" : "";
  let text = `${mgrLiveNow(L)}${extra}${walk}${win ? " 승리!" : " 패배."}`;
  const winner = homeWin ? L.home.k : L.away.k;
  if (L.go && L.go.k === winner) text += ` 결승타: ${L.go.t.replace(/!$/, "")}.`;
  const tried = L.ok[0] + L.ok[1];
  if (tried) text += ` 감독 작전 ${tried}번 중 ${L.ok[0]}번이 통했어요.`;
  if (L.revUsed) text += ` 📺 비디오 판독 ${L.revUsed}번 중 ${L.revOk}번 번복.`;
  const disc = mgrProFinish(mgr, L, my); // protest.js: 퇴장·벤클 징계
  if (disc.length) text += ` ⚖️ ${disc.join(" ")}`;
  if (L.ops.length) text += ` (${L.ops.slice(-4).join(" / ")})`;
  return { title: win ? "승리" : "패배", text, tone: win ? "good" : "bad" };
}
