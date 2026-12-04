// =============================================
// challenge.js : 도전 시나리오 (정해진 구단·조건에서 목표 달성)
// - 시작: 감독 만들기 화면 '도전 시나리오' → mgrChalCreate (제안 단계 건너뛰고 바로 부임)
// - 판정: 시즌 결산 때 mgrChalSeason (front.js mgrSeasonReview 거취 직전), 경질되면 mgrChalFail
// - 끝나면 mgr.chal.end 에 등급·점수. 그 뒤엔 보통 감독 생활 그대로 이어짐
// - 시나리오별 최고 기록은 localStorage MGR_CHAL_KEY (백업 대상)
// =============================================

const MGR_CHAL_KEY = "baseball-manager-chal";

// 시나리오. team(mgr): 맡을 구단 이름 / setup(mgr, team): 부임 직후 (시즌 준비 전) / after(mgr, team): 캠프 시작 뒤
// judge(log): 아직이면 null, 끝나면 { win, grade, why }. log 한 칸 = 한 시즌 { y, rank, result, champ, ks, post, pct, over, age }
const MGR_CHAL = {
  underdog: {
    name: "꼴찌의 반란",
    icon: "🐣",
    years: 3,
    goal: "3시즌 안에 한국시리즈 우승",
    desc: "리그에서 돈을 제일 적게 쓰는 키움. 잘 크면 포스팅·FA로 떠나는 팀으로 정상에 서 보세요.",
    team: () => "키움 히어로즈",
    judge(log) {
      const i = log.findIndex((s) => s.champ);
      if (i >= 0) return { win: true, grade: ["S", "A", "B"][i], why: `${i + 1}번째 시즌에 우승` };
      if (log.length < 3) return null;
      return { win: false, grade: log.some((s) => s.ks) ? "C" : log.some((s) => s.post) ? "D" : "F", why: `3시즌 최고 성적 ${mgrChalBest(log)}` };
    },
  },
  cap: {
    name: "샐러리캡 지옥",
    icon: "💸",
    years: 2,
    goal: "2시즌 연속 가을야구 + 두 시즌 모두 샐러리캡 안쪽으로 마감",
    desc: "연봉 합계가 캡을 10% 넘긴 채로 부임해요. 단장 예산도 캡까지뿐. 트레이드·웨이버로 몸집을 줄이면서 성적도 내야 해요.",
    team: (mgr) => mgrBest(mgrTeams(mgr), (t) => mgrPayroll(t)).name,
    setup(mgr, team) {
      mgrPayFit(mgr, team, 1.12); // salary.js
      team.budget = Math.round(mgrCap(mgr.year));
    },
    judge(log) {
      const ok = (s) => s.post && !s.over;
      const bad = log.find((s) => !ok(s));
      if (bad)
        return {
          win: false,
          grade: log.some(ok) ? "C" : bad.post ? "D" : "F",
          why: bad.over ? `${bad.y}년 연봉 합계가 샐러리캡을 넘었어요` : `${bad.y}년 가을야구 실패 (${bad.rank}위)`,
        };
      if (log.length < 2) return null;
      return {
        win: true,
        grade: log.some((s) => s.champ) ? "S" : log.some((s) => s.ks) ? "A" : "B",
        why: `두 시즌 모두 캡 아래에서 가을야구 (최고 ${mgrChalBest(log)})`,
      };
    },
  },
  exodus: {
    name: "주전 셋이 떠난 겨울",
    icon: "🧳",
    years: 1,
    goal: "첫 시즌 가을야구 진출",
    desc: "작년 상위권 팀. 그런데 부임하자마자 핵심 국내 선수 셋이 FA로 다른 팀에 갔어요. 남은 선수와 보상선수로 5강에 들어 보세요.",
    team: (mgr) => mgrChalByRank(mgr, 2),
    setup(mgr, team) {
      const top = team.players
        .filter((p) => !p.frn)
        .sort((a, b) => mgrValue(b) - mgrValue(a))
        .slice(0, 3);
      const gone = [];
      for (const p of top) {
        const to = pick(mgrTeams(mgr).filter((t) => t !== team));
        team.players.splice(team.players.indexOf(p), 1);
        mgrSignFA(p); // offseason.js
        p.mood = 55;
        p.lv = 1;
        to.players.push(p);
        const comp = mgrCompPick(to, p); // 보상선수 (정원 그대로)
        if (comp) team.players.push(comp);
        gone.push(`${p.name} → ${mgrShort(to.name)}${comp ? ` (보상선수 ${comp.name})` : ""}`);
      }
      mgr.chalNote = `🧳 떠난 선수: ${gone.join(", ")}`;
    },
    judge(log) {
      const s = log[0];
      if (!s) return null;
      if (s.post) return { win: true, grade: s.champ ? "S" : s.ks ? "A" : s.rank <= 3 ? "B" : "C", why: `${s.rank}위로 가을야구 (${s.result})` };
      return { win: false, grade: s.rank <= 6 ? "D" : "F", why: `정규시즌 ${s.rank}위` };
    },
  },
  rebuild: {
    name: "리빌딩 5년",
    icon: "🌱",
    years: 5,
    goal: "5시즌 안에 젊은 팀(주전 평균 만 28.5세 이하)으로 우승",
    desc: "하위권 예상 팀. 단장은 리빌딩 성향이라 나이 많은 FA는 안 사 줘요. 유망주를 키워서 왕조의 첫 해를 만들어 보세요.",
    team: (mgr) => mgrChalByRank(mgr, 9),
    setup(mgr, team) {
      team.gm = "rebuild";
    },
    judge(log) {
      const i = log.findIndex((s) => s.champ && s.age <= 28.5);
      if (i >= 0) return { win: true, grade: i <= 2 ? "S" : i === 3 ? "A" : "B", why: `${i + 1}년 차에 주전 평균 만 ${log[i].age}세로 우승` };
      if (log.length < 5) return null;
      const old = log.find((s) => s.champ);
      return {
        win: false,
        grade: old || log.some((s) => s.ks) ? "C" : log.some((s) => s.post) ? "D" : "F",
        why: old ? `${old.y}년에 우승했지만 주전 평균 만 ${old.age}세라 리빌딩으로 안 쳐요` : `5시즌 최고 성적 ${mgrChalBest(log)}`,
      };
    },
  },
  dynasty: {
    name: "왕조 지키기",
    icon: "👑",
    years: 3,
    goal: "3시즌 연속 한국시리즈 진출",
    desc: "전문가 예상 1위 팀. 다들 우승은 당연하다고 해요. 한 번이라도 한국시리즈에 못 가면 실패예요.",
    team: (mgr) => mgrChalByRank(mgr, 1),
    judge(log) {
      const t = log.filter((s) => s.champ).length;
      const miss = log.find((s) => !s.ks);
      if (miss) return { win: false, grade: t ? "C" : log.length > 1 ? "D" : "F", why: `${miss.y}년 한국시리즈 진출 실패 (${miss.result})` };
      if (log.length < 3) return null;
      return { win: true, grade: t === 3 ? "S" : t === 2 ? "A" : "B", why: `3년 연속 한국시리즈, 우승 ${t}번` };
    },
  },
  distrust: {
    name: "단장이 안 믿어요",
    icon: "🧊",
    years: 2,
    goal: "2시즌 동안 경질 안 당하고 가을야구 한 번 이상",
    desc: "단장이 반대했는데 구단주가 꽂은 감독. 신뢰도 20, 팬심 35에서 시작해요. 첫 달부터 지면 바로 잘려요.",
    team: (mgr) => mgrChalByRank(mgr, 6),
    after(mgr) {
      mgr.trust = 20;
      mgr.fans = 35;
    },
    judge(log) {
      if (log.length < 2) return null;
      const p = log.filter((s) => s.post).length;
      if (!p) return { win: false, grade: "D", why: "끝까지 버텼지만 가을야구는 못 갔어요" };
      return { win: true, grade: log.some((s) => s.ks) ? "S" : p === 2 ? "A" : "B", why: `살아남아서 가을야구 ${p}번 (최고 ${mgrChalBest(log)})` };
    },
  },
};

const MGR_CHAL_GRADE_PTS = { S: 500, A: 300, B: 150, C: 50, D: 0, F: 0 };

// 전문가 예상 n위 구단
function mgrChalByRank(mgr, n) {
  const R = mgr.season.projRank;
  return MGR_KBO.reduce((a, b) => (Math.abs(R[b] - n) < Math.abs(R[a] - n) ? b : a));
}

// 가장 좋았던 시즌 한 마디
function mgrChalBest(log) {
  if (log.some((s) => s.champ)) return "우승";
  if (log.some((s) => s.ks)) return "한국시리즈 준우승";
  const s = log.reduce((a, b) => (b.rank < a.rank ? b : a));
  return s.post ? `${s.rank}위 가을야구` : `${s.rank}위`;
}

// ---------------------------------------------
// 1. 시작
// ---------------------------------------------
function mgrChalCreate(key, info) {
  const C = MGR_CHAL[key];
  const mgr = mgrCreate(info); // state.js (감독 제안이 큐에 들어 있음 → 지움)
  mgr.queue = [];
  const name = C.team(mgr);
  mgrHire(mgr, { team: name, years: C.years, sal: 30000 }); // front.js
  const team = mgrMy(mgr);
  if (C.setup) C.setup(mgr, team);
  mgrNewSeason(mgr); // season.js: 스프링캠프 (전문가 예상도 다시)
  if (C.after) C.after(mgr, team);
  mgr.chal = { key, team: name, y0: mgr.year, log: [] };
  if (mgr.report) {
    mgr.report.lines.unshift(`🏆 도전 시나리오 「${C.name}」 · 목표: ${C.goal} (${C.years}시즌)`, ...(mgr.chalNote ? [mgr.chalNote] : []));
    mgr.report.fans = mgr.hiredFans;
  }
  mgr.hiredFans = null;
  mgr.chalNote = undefined;
  return mgr;
}

// ---------------------------------------------
// 2. 판정
// ---------------------------------------------
const mgrChalOn = (mgr) => !!(mgr.chal && !mgr.chal.end);

// 시즌 결산 때. s: { rank, result, champ, ks, pct }
function mgrChalSeason(mgr, s) {
  if (!mgrChalOn(mgr)) return;
  const my = mgrMy(mgr);
  const ids = [...my.lineup.map((x) => x.id), ...my.rot];
  const regs = ids.map((id) => mgrFind(my, id)).filter(Boolean);
  const age = regs.length ? Math.round((regs.reduce((a, p) => a + p.age, 0) / regs.length) * 10) / 10 : 30;
  const c = mgr.chal;
  c.log.push({
    y: mgr.year,
    rank: s.rank,
    result: s.result,
    champ: s.champ,
    ks: s.ks,
    post: s.rank <= 5,
    pct: s.pct,
    over: mgrPayroll(my) > mgrCap(mgr.year),
    age,
  });
  const C = MGR_CHAL[c.key];
  const r = C.judge(c.log);
  if (r) mgrChalEnd(mgr, r);
  else if (mgr.report) mgr.report.lines.push(`🏆 도전 「${C.name}」 ${c.log.length}/${C.years}시즌 · 목표: ${C.goal}`);
}

// 경질·결별 (front.js mgrFire)
function mgrChalFail(mgr, why) {
  if (!mgrChalOn(mgr)) return;
  mgrChalEnd(mgr, { win: false, grade: "F", why: `${mgr.year}년 ${why === "mid" ? "시즌 도중 경질" : why === "end" ? "시즌 뒤 경질" : "구단을 떠남"}` });
}

function mgrChalScore(log, r, C) {
  let s = 0;
  for (const x of log) s += Math.round(x.pct * 400) + (x.post ? 100 : 0) + (x.ks ? 150 : 0) + (x.champ ? 300 : 0);
  if (r.win) s += 1000 + (C.years - log.length) * 250;
  return s + MGR_CHAL_GRADE_PTS[r.grade];
}

function mgrChalEnd(mgr, r) {
  const c = mgr.chal;
  const C = MGR_CHAL[c.key];
  const score = mgrChalScore(c.log, r, C);
  const best = loadJSON(MGR_CHAL_KEY, {});
  const old = best[c.key];
  const top = !old || score > old.score;
  if (top) {
    best[c.key] = { grade: r.grade, score, win: r.win, name: mgr.name, team: c.team, y: mgr.year };
    saveJSON(MGR_CHAL_KEY, best);
  }
  c.end = { win: r.win, grade: r.grade, why: r.why, score, y: mgr.year, top, prev: old ? old.score : 0, shown: false };
  const line = `🏆 도전 「${C.name}」 ${r.win ? "성공" : "실패"} · ${r.grade}등급 ${score}점 · ${r.why}${top ? " · 🆕 최고 기록" : ""}`;
  if (mgr.report) mgr.report.lines.unshift(line);
  mgrMail(mgr, `도전 시나리오 「${C.name}」 ${r.win ? "성공" : "실패"}`, `${line}\n이제부터는 보통 감독 생활로 이어져요.`, "front");
}

// 공유용 한 줄
function mgrChalShare(mgr) {
  const c = mgr.chal;
  const e = c && c.end;
  if (!e) return "";
  const C = MGR_CHAL[c.key];
  return `⚾ 야구 감독 도전 「${C.name}」 ${e.win ? "성공" : "실패"} ${e.grade}등급 (${e.score}점) · ${mgr.name} 감독, ${mgrShort(c.team)} · ${e.why}`;
}
