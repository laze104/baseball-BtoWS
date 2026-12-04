// =============================================
// team-korea.js : 국가대표 감독 (WBC·올림픽·프리미어12·아시안게임)
// - 대회 직전(abroad.js mgrIntlStart, develop.js mgrAsianGames) 평판이 높으면 KBO가 감독 제의 → mgr.nat
//   구단이 있으면 겸임, 야인이면 전임. 한 번 맡으면 다음 대회도 소집 (성적 나쁘면 경질)
// - 명단: 전력강화위원회 추천 명단에서 감독이 넣고 뺌 (natPick, 화면은 ui/manager-korea.js mgrNatPickHtml)
// - 경기: 강팀전·토너먼트는 감독이 선발을 고름 (natGame), 약팀전은 코치가 알아서
// - 진행 중 대회는 mgr.natT
// =============================================

// 상대 전력 (우리 대표팀 평균 능력과 같은 눈금, 대략)
const MGR_NAT_OPP = {
  미국: 79,
  도미니카: 78,
  일본: 77,
  베네수엘라: 76,
  푸에르토리코: 74,
  멕시코: 73,
  대만: 70,
  쿠바: 68,
  네덜란드: 68,
  호주: 65,
  이탈리아: 65,
  파나마: 65,
  체코: 59,
  중국: 57,
  홍콩: 42,
  태국: 38,
};
// 대회 진행. opps: 조별 상대 (다 붙음) / pool: 토너먼트 상대 후보 (하나 뽑음) / need: 조별 통과 승수 (하나 모자라면 40%로 통과)
// out: 여기서 떨어지면 순위 / final: 결승 / bronze: 떨어지면 3위 결정전
const MGR_NAT_PLAN = {
  wbc: [
    { st: "1라운드", opps: ["일본", "호주", "체코", "대만"], need: 3, out: 4 },
    { st: "8강", pool: ["미국", "도미니카", "베네수엘라", "푸에르토리코", "멕시코"], out: 3 },
    { st: "4강", pool: ["미국", "도미니카", "베네수엘라", "일본"], out: 2 },
    { st: "결승", pool: ["미국", "일본", "도미니카"], final: true },
  ],
  oly: [
    { st: "조별리그", opps: ["일본", "멕시코"], need: 1, out: 4 },
    { st: "준결승", pool: ["미국", "일본", "도미니카"], bronze: true },
    { st: "결승", pool: ["미국", "일본"], final: true },
  ],
  p12: [
    { st: "조별리그", opps: ["대만", "쿠바", "호주", "도미니카", "일본"], need: 3, out: 4 },
    { st: "슈퍼라운드", opps: ["일본", "미국", "베네수엘라"], need: 2, bronze: true },
    { st: "결승", pool: ["일본", "미국", "대만"], final: true },
  ],
  ag: [
    { st: "조별리그", opps: ["대만", "홍콩", "태국"], need: 2, out: 4 },
    { st: "슈퍼라운드", opps: ["일본", "중국"], need: 1, bronze: true },
    { st: "결승", pool: ["대만", "일본"], final: true },
  ],
};
const MGR_NAT_RANKS = {
  wbc: ["우승", "준우승", "4강", "8강", "1라운드 탈락"],
  oly: ["금메달", "은메달", "동메달", "4위", "조별리그 탈락"],
  p12: ["우승", "준우승", "3위", "4위", "조별리그 탈락"],
  ag: ["금메달", "은메달", "동메달", "4위", "조별리그 탈락"],
};
const MGR_NAT_ASK = 64; // 이 전력 이상인 상대만 감독이 선발을 고름
const MGR_NAT_AG = { 일본: 64, 대만: 67, 중국: 52 }; // 아시안게임: 일본은 사회인 위주, 대만도 젊은 선수
const mgrNatOpp = (key, opp) => (key === "ag" && MGR_NAT_AG[opp]) || MGR_NAT_OPP[opp];

const mgrNatName = (key) => (key === "ag" ? "아시안게임" : MGR_INTL[key].name);
const mgrNatSize = (key) => (key === "ag" ? 24 : MGR_INTL[key].n);
const mgrNatOn = (mgr) => !!(mgr.nat && mgr.nat.on);

// ---------------------------------------------
// 1. 제의·소집 (abroad.js mgrIntlStart, develop.js mgrAsianGames 에서 먼저 불림). 대표팀 감독 쪽으로 가면 true
// ---------------------------------------------
function mgrNatHook(mgr, key, when) {
  const ev = mgrNatName(key);
  if (mgrNatOn(mgr)) {
    mgrAsk(
      mgr,
      "natCall",
      `${mgr.year} ${ev} 대표팀 소집`,
      `국가대표 감독으로 ${ev}에 나가요. 명단부터 짜야 해요.${mgr.team ? " 소속팀 일과 겸임이라 구단 눈치도 봐야 해요." : ""}`,
      [
        { id: "go", label: "대표팀을 소집한다", detail: "명단을 짜고 대회를 치러요" },
        { id: "quit", label: "대표팀 감독에서 물러난다", detail: "이번 대회부터 다른 감독이 맡아요" },
      ],
      { key, when },
    );
    return true;
  }
  const ok = mgr.team ? mgr.rep >= 5 : mgr.rep >= 3;
  if (!ok || Math.random() > 0.55) return false;
  mgrAsk(
    mgr,
    "natOffer",
    `KBO 국가대표 감독 제의`,
    `KBO 전력강화위원회가 ${mgr.year} ${ev} 대표팀 감독을 맡아 달라고 해요.${mgr.team ? " 소속팀 감독과 겸임이에요. 대회 동안 팀을 비우고, 우리 팀 선수를 뽑을지도 직접 정해야 해요." : " 지금 맡은 구단이 없으니 전임 감독이에요."} 잘하면 이름값이 오르고, 못하면 욕을 바가지로 먹어요.`,
    [
      { id: "yes", label: "태극마크를 맡는다", detail: "명단과 경기 운영을 직접 해요" },
      { id: "no", label: "정중히 거절한다", detail: "대표팀은 다른 감독이 맡아요" },
    ],
    { key, when },
  );
  return true;
}

// 대표팀 감독을 안 맡는 길: 원래대로 (차출 질문 또는 결과만)
function mgrNatSkip(mgr, key) {
  if (key === "ag") {
    const lines = mgrAsianGamesAuto(mgr); // develop.js
    if (mgr.report) mgr.report.lines.push(...lines);
  } else mgrIntlClub(mgr, key); // abroad.js
}

// ---------------------------------------------
// 2. 명단
// ---------------------------------------------
// 뽑을 수 있는 선수 [{ p, t, mlb }]. 아시안게임은 상무 선수도
function mgrNatPool(mgr, key) {
  const all = [];
  for (const t of mgrTeams(mgr)) {
    const list = key === "ag" ? [...t.players, ...mgrSangmu(t)] : t.players;
    for (const p of list) if (!p.frn && !p.il && !p.ban && mgrOvr(p) >= 50) all.push({ p, t });
  }
  if (key === "wbc") for (const a of mgr.abroad || []) all.push({ p: a.p, t: null, mlb: a.team });
  return all;
}

const mgrNatYoung = (key, p) => key !== "ag" || p.age <= 25;

// 전력강화위원회 추천 명단 (투수 절반, 아시안게임은 만 25세 넘는 와일드카드 3명까지)
function mgrNatAuto(mgr, key) {
  const pool = mgrNatPool(mgr, key);
  const n = mgrNatSize(key);
  const score = (x) => mgrOvr(x.p) + (key === "p12" && x.p.age <= 25 ? 3 : 0) + (x.p.age >= 36 ? -4 : 0);
  const out = [];
  let wild = 0;
  for (const bat of [false, true]) {
    const want = bat ? n - Math.round(n / 2) : Math.round(n / 2);
    let list = pool.filter((x) => !!x.p.bat === bat).sort((a, b) => score(b) - score(a));
    if (bat) {
      // 포수 둘은 먼저
      const c = list.filter((x) => x.p.pos === "포수" && mgrNatYoung(key, x.p)).slice(0, 2);
      list = [...c, ...list.filter((x) => !c.includes(x))];
    }
    let k = 0;
    for (const x of list) {
      if (k >= want) break;
      if (!mgrNatYoung(key, x.p)) {
        if (wild >= 3) continue;
        wild++;
      }
      out.push(x.p.id);
      k++;
    }
  }
  return out;
}

// id → { p, t, mlb }
function mgrNatSquad(mgr, ids) {
  const set = new Set(ids);
  return mgrNatPool(mgr, mgr.natT ? mgr.natT.key : "wbc").filter((x) => set.has(x.p.id));
}

// 명단 검사. 문제 있으면 이유
function mgrNatCheck(mgr, T) {
  const sq = mgrNatSquad(mgr, T.ids);
  const n = mgrNatSize(T.key);
  const pit = sq.filter((x) => !x.p.bat).length;
  if (sq.length !== n) return `명단은 ${n}명이어야 해요. 지금 ${sq.length}명이에요.`;
  if (pit < Math.round(n * 0.4) || pit > Math.round(n * 0.6)) return `투수가 ${pit}명이에요. ${Math.round(n * 0.4)}~${Math.round(n * 0.6)}명으로 맞춰 주세요.`;
  if (sq.filter((x) => x.p.pos === "포수").length < 2) return "포수가 2명은 있어야 해요.";
  if (T.key === "ag" && sq.filter((x) => !mgrNatYoung("ag", x.p)).length > 3) return "아시안게임은 만 25세를 넘는 와일드카드가 3명까지예요.";
  return "";
}

// 명단에 넣고 빼기 (manager-view.js 버튼)
function mgrNatToggle(mgr, id) {
  const T = mgr.natT;
  if (!T || T.si !== -1) return "지금은 명단을 바꿀 수 없어요.";
  const i = T.ids.indexOf(id);
  if (i >= 0) {
    T.ids.splice(i, 1);
    return "";
  }
  if (T.ids.length >= mgrNatSize(T.key)) return `명단이 ${mgrNatSize(T.key)}명으로 꽉 찼어요. 먼저 한 명을 빼 주세요.`;
  const x = mgrNatPool(mgr, T.key).find((q) => q.p.id === id);
  if (!x) return "뽑을 수 없는 선수예요.";
  if (T.key === "ag" && !mgrNatYoung("ag", x.p) && mgrNatSquad(mgr, T.ids).filter((q) => !mgrNatYoung("ag", q.p)).length >= 3)
    return "와일드카드 3명이 다 찼어요.";
  T.ids.push(id);
  return "";
}

function mgrNatBegin(mgr, key, when) {
  mgr.natT = { key, when, ids: mgrNatAuto(mgr, key), si: -1, gi: 0, sw: 0, opps: [], games: [], used: {}, bronze: false };
  mgrNatPickAsk(mgr, "");
}

function mgrNatPickAsk(mgr, err) {
  const T = mgr.natT;
  mgrAsk(
    mgr,
    "natPick",
    `🇰🇷 ${mgr.year} ${mgrNatName(T.key)} 대표팀 명단`,
    err,
    [
      { id: "ok", label: "이 명단으로 확정", detail: "대회를 시작해요" },
      { id: "auto", label: "전력강화위원회 추천 명단으로", detail: "능력 순으로 뽑은 명단으로 되돌리고 바로 확정해요" },
    ],
    {},
  );
}

// ---------------------------------------------
// 3. 경기
// ---------------------------------------------
function mgrNatPower(sq) {
  const top = (list, n) => list.slice(0, n).reduce((s, x) => s + mgrOvr(x.p), 0) / Math.max(1, Math.min(n, list.length));
  const bats = sq.filter((x) => x.p.bat).sort((a, b) => mgrOvr(b.p) - mgrOvr(a.p));
  const pits = sq.filter((x) => !x.p.bat).sort((a, b) => mgrOvr(b.p) - mgrOvr(a.p));
  return { all: (top(bats, 9) + top(pits, 8)) / 2, pit: top(pits, 8) };
}

// 지금 선발로 쓸 수 있는 투수 (직전 두 경기에 선발로 나왔으면 쉼)
function mgrNatStarters(mgr) {
  const T = mgr.natT;
  const g = T.games.length;
  return mgrNatSquad(mgr, T.ids)
    .filter((x) => !x.p.bat && !(T.used[x.p.id] !== undefined && g - T.used[x.p.id] <= 2))
    .sort((a, b) => mgrOvr(b.p) - mgrOvr(a.p));
}

function mgrNatStage(mgr, si) {
  const T = mgr.natT;
  const S = MGR_NAT_PLAN[T.key][si];
  T.si = si;
  T.gi = 0;
  T.sw = 0;
  const fresh = S.pool ? S.pool.filter((o) => !T.games.some((g) => g.opp === o)) : [];
  T.opps = S.opps ? [...S.opps] : [pick(fresh.length ? fresh : S.pool)];
}

// 한 경기. sp: 선발 id (0이면 불펜 데이)
function mgrNatPlay(mgr, opp, sp) {
  const T = mgr.natT;
  const sq = mgrNatSquad(mgr, T.ids);
  const pw = mgrNatPower(sq);
  const s = sq.find((x) => x.p.id === sp);
  const spAdj = s ? (mgrOvr(s.p) - pw.pit) * 0.35 : -1.5;
  const diff = pw.all - mgrNatOpp(T.key, opp) + spAdj;
  const win = Math.random() < 1 / (1 + Math.exp(-diff / 5)); // 단기전이라 운이 큼
  const [a, b] = mgrScore(); // team-sim.js
  if (s) T.used[s.p.id] = T.games.length;
  const st = T.bronze ? "3위 결정전" : MGR_NAT_PLAN[T.key][T.si].st;
  const g = { opp, st, win, s: win ? `${a}:${b}` : `${b}:${a}`, sp: s ? s.p.name : "불펜 데이" };
  T.games.push(g);
  T.gi++;
  if (win) T.sw++;
  return g;
}

const mgrNatLine = (g) => `${g.st} ${g.opp}전 ${g.win ? "승" : "패"} ${g.s} (선발 ${g.sp})`;

// 다음 경기로: 약팀전은 코치가 치르고, 감독이 고를 경기에서 멈춤. 대회가 끝나면 결과
function mgrNatNext(mgr, lines) {
  const T = mgr.natT;
  for (let guard = 0; guard < 30; guard++) {
    const plan = MGR_NAT_PLAN[T.key];
    const S = plan[T.si];
    if (T.gi >= T.opps.length) {
      // 단계 끝
      if (T.bronze) return mgrNatFinish(mgr, T.games[T.games.length - 1].win ? 2 : 3, lines);
      if (S.opps) {
        let pass = T.sw >= S.need;
        if (!pass && T.sw === S.need - 1) {
          pass = Math.random() < 0.4;
          lines.push(`${S.st} 동률. 실점률(TQB)을 따져서 ${pass ? "통과!" : "탈락…"}`);
        }
        if (!pass) {
          if (S.bronze) {
            T.bronze = true;
            T.opps = [pick(S.opps)];
            T.gi = 0;
            lines.push(`${S.st} ${T.sw}승. 3위 결정전으로 가요.`);
            continue;
          }
          return mgrNatFinish(mgr, S.out, lines);
        }
        lines.push(`✅ ${S.st} ${T.sw}승 ${T.opps.length - T.sw}패로 통과`);
      } else {
        const g = T.games[T.games.length - 1];
        if (!g.win) {
          if (S.final) return mgrNatFinish(mgr, 1, lines);
          if (S.bronze) {
            T.bronze = true;
            T.opps = [pick(plan[T.si + 1].pool.filter((o) => o !== g.opp))];
            T.gi = 0;
            continue;
          }
          return mgrNatFinish(mgr, S.out, lines);
        }
        if (S.final) return mgrNatFinish(mgr, 0, lines);
      }
      mgrNatStage(mgr, T.si + 1);
      continue;
    }
    const opp = T.opps[T.gi];
    const big = mgrNatOpp(T.key, opp) >= MGR_NAT_ASK || !S.opps || T.bronze;
    if (big) return mgrNatGameAsk(mgr, opp, lines);
    // 약팀전: 코치가 덜 좋은 선발로
    const sps = mgrNatStarters(mgr);
    const g = mgrNatPlay(mgr, opp, sps.length ? sps[Math.min(sps.length - 1, 3)].p.id : 0);
    lines.push(mgrNatLine(g));
  }
  return mgrNatFinish(mgr, 4, lines);
}

function mgrNatGameAsk(mgr, opp, lines) {
  const T = mgr.natT;
  const st = T.bronze ? "3위 결정전" : MGR_NAT_PLAN[T.key][T.si].st;
  const sq = mgrNatSquad(mgr, T.ids);
  const pw = mgrNatPower(sq);
  const gap = Math.round(pw.all - mgrNatOpp(T.key, opp));
  const sps = mgrNatStarters(mgr).slice(0, 3);
  const opts = sps.map((x, i) => ({
    id: `s${x.p.id}`,
    label: `선발 ${x.p.name}`,
    detail: `${x.t ? mgrShort(x.t.name) : x.mlb} · 능력 ${mgrOvr(x.p)}${i === 0 ? " · 지금 쓸 수 있는 에이스" : ""}${x.t && x.t.name === mgr.team ? " · 우리 팀 선수" : ""}`,
  }));
  opts.push({ id: "pen", label: "불펜 데이", detail: "투수를 짧게 끊어 던지게 해요. 선발을 아끼지만 조금 불리해요" });
  const rec = T.games.length ? `<br><small>지금까지: ${T.games.map((g) => `${g.opp} ${g.win ? "승" : "패"}`).join(" · ")}</small>` : "";
  const more = lines.length ? ` (${lines.join(" / ")})` : "";
  const text = `${st} 상대는 ${opp}. 전력은 ${gap >= 2 ? "우리가 앞서요" : gap <= -2 ? `${mgrJ(opp, "이")} 앞서요` : "비슷해요"}${opp === "일본" ? ". 한일전이라 온 나라가 지켜봐요" : ""}. 선발은 누구로 갈까요?${more}${rec}`;
  mgrAsk(mgr, "natGame", `🇰🇷 ${mgrNatName(T.key)} ${st} · ${opp}전`, text, opts, { opp });
  return null;
}

// ---------------------------------------------
// 4. 대회 끝
// ---------------------------------------------
function mgrNatFinish(mgr, rank, lines) {
  const T = mgr.natT;
  const key = T.key;
  const name = mgrNatName(key);
  const text = MGR_NAT_RANKS[key][rank];
  const sq = mgrNatSquad(mgr, T.ids);
  const wl = `${T.games.filter((g) => g.win).length}승 ${T.games.filter((g) => !g.win).length}패`;
  if (key === "ag")
    mgrAsianGamesFinish(mgr, sq, rank === 0, text); // develop.js: 금메달이면 병역 혜택
  else mgrIntlFinish(mgr, key, sq, { rank, text, avg: Math.round(mgrNatPower(sq).all) }); // abroad.js
  if (!mgr.nat.hist) mgr.nat.hist = [];
  mgr.nat.hist.push({ y: mgr.year, key, rank, text, wl });
  const d = [6, 4, 2, 0, -4][rank];
  mgr.fans = mgrClampStat(mgr.fans + d);
  if (rank === 0) {
    mgr.rep = clamp(mgr.rep + 1, 0, 8);
    mgr.career.awards.push(`${mgr.year} ${name} ${text} (국가대표 감독)`);
  }
  let out = `${name} ${text} (${wl}).`;
  if (rank >= 4 || (rank === 3 && Math.random() < 0.4)) {
    if (Math.random() < 0.6) {
      mgr.nat.on = false;
      mgr.rep = clamp(mgr.rep - 1, 0, 8);
      out += " 성적 부진의 책임을 지고 대표팀 감독에서 물러났어요.";
    } else out += " 경질론이 나왔지만 KBO는 한 번 더 믿어 보기로 했어요.";
  }
  mgrMail(mgr, `🇰🇷 대표팀 감독 ${mgr.name}: ${name} ${text}`, `${out}\n${T.games.map(mgrNatLine).join("\n")}`, "news");
  if (mgr.report) mgr.report.lines.push(`🇰🇷 국가대표 감독: ${out}`);
  mgr.natT = null;
  return { title: `${name} ${text}`, text: [...lines, out].join(" "), tone: rank <= 1 ? "good" : rank >= 3 ? "bad" : "" };
}

// ---------------------------------------------
// 5. 결정 처리
// ---------------------------------------------
Object.assign(MGR_HANDLERS, {
  natOffer(mgr, item, opt) {
    const { key, when } = item.data;
    if (opt === "no") {
      mgrNatSkip(mgr, key);
      return { title: "대표팀 감독 고사", text: "정중히 거절했어요. 대표팀은 다른 감독이 맡아요.", tone: "" };
    }
    mgr.nat = { on: true, from: mgr.year, hist: (mgr.nat && mgr.nat.hist) || [] };
    if (mgr.team) mgr.trust = mgrClampStat(mgr.trust - 2); // 구단은 겸임이 반갑지만은 않음
    mgr.fans = mgrClampStat(mgr.fans + 3);
    mgrNatBegin(mgr, key, when);
    mgrAskFirst(mgr);
    return { title: "국가대표 감독 선임", text: `${mgr.name} 감독이 태극마크를 달았어요. 이제 ${mgrNatName(key)} 명단을 짜요.`, tone: "good" };
  },
  natCall(mgr, item, opt) {
    const { key, when } = item.data;
    if (opt === "quit") {
      mgr.nat.on = false;
      mgrNatSkip(mgr, key);
      return { title: "대표팀 감독 사퇴", text: "대표팀 감독에서 물러났어요.", tone: "" };
    }
    mgrNatBegin(mgr, key, when);
    mgrAskFirst(mgr);
    return { title: "대표팀 소집", text: "명단을 짜 주세요.", tone: "" };
  },
  natPick(mgr, item, opt) {
    const T = mgr.natT;
    if (!T) return null;
    if (opt === "auto") T.ids = mgrNatAuto(mgr, T.key);
    const err = mgrNatCheck(mgr, T);
    if (err) {
      mgrNatPickAsk(mgr, err);
      mgrAskFirst(mgr);
      return { title: "명단을 다시 봐 주세요", text: err, tone: "bad" };
    }
    // 우리 팀 선수를 많이 뽑으면 구단이 걱정함
    const my = mgrMy(mgr);
    const mine = my ? mgrNatSquad(mgr, T.ids).filter((x) => x.t === my) : [];
    const myArms = mine.filter((x) => !x.p.bat && my.rot.includes(x.p.id)).length;
    if (myArms >= 2) mgr.trust = mgrClampStat(mgr.trust - myArms);
    mgrNatStage(mgr, 0);
    const res = mgrNatNext(mgr, []);
    if (res) return res;
    mgrAskFirst(mgr);
    const note = myArms >= 2 ? ` 우리 팀 선발 ${myArms}명을 뽑아서 단장이 걱정해요.` : "";
    return { title: "명단 확정", text: `${mgrNatSize(T.key)}명 명단을 발표했어요.${mine.length ? ` 우리 팀에서 ${mine.length}명.` : ""}${note}`, tone: "" };
  },
  natGame(mgr, item, opt) {
    const T = mgr.natT;
    if (!T) return null;
    const g = mgrNatPlay(mgr, item.data.opp, opt === "pen" ? 0 : Number(opt.slice(1)));
    const lines = [];
    const res = mgrNatNext(mgr, lines);
    const head = `${g.opp}전 ${g.win ? "승리!" : "패배."} ${g.s} (선발 ${g.sp})`;
    if (g.opp === "일본") mgr.fans = mgrClampStat(mgr.fans + (g.win ? 2 : -1));
    if (res) return { title: res.title, text: `${head} ${res.text}`, tone: res.tone };
    mgrAskFirst(mgr);
    return { title: g.win ? "대표팀 승리" : "대표팀 패배", text: `${head}${lines.length ? ` ${lines.join(" / ")}` : ""}`, tone: g.win ? "good" : "bad" };
  },
});
