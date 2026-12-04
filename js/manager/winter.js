// =============================================
// winter.js : 겨울 훈련 (마무리 캠프, 미야자키 교육리그), 1군 등록일수
// - 마무리 캠프: 11월 젊은 선수 위주 캠프. 방향은 겨울 결정 'finCamp' → S.off.fin
// - 교육리그: 10~11월 미야자키 피닉스 교육리그. 육성 탭에서 유망주 골라 보냄 → S.off.edu (안 건드리면 코치가 고름)
// - 효과는 mgrEndOffseason 처음에 한꺼번에 (mgrWinterTrain)
// - 등록일수: 달 시작·끝에 1군이면 15일씩. 한 시즌 145일 채워야 FA 1시즌 인정 (KBO 규약)
// =============================================

// 마무리 캠프 방향. keys: 오르는 능력치 / who: bat·pit·vet·all / hard: 지옥 훈련 (부상·불만 위험)
const MGR_FINCAMP = {
  bat: { name: "타격 집중", keys: ["contact", "power", "eye"], who: "bat" },
  pit: { name: "마운드 집중", keys: ["control", "breaking", "stuff", "velocity"], who: "pit" },
  def: { name: "수비·주루 집중", keys: ["defense", "arm", "speed", "fielding", "mental"], who: "all" },
  rest: { name: "회복 위주", keys: [], who: "vet" },
  hell: { name: "지옥 훈련", keys: [], who: "all", hard: 1 },
};
// 교육리그. max: 우리 구단 파견 인원 / age: 나이 상한 / rate: 잠재력까지 남은 거리의 몇 %만큼 크는지 / inj: 다칠 확률 / ai: 다른 구단 파견 인원
const MGR_EDU = { max: 6, age: 25, rate: 0.07, inj: 0.04, ai: 4 };
const MGR_REG = { need: 145, half: 15 }; // FA 1시즌 인정 등록일수, 달 반쪽 일수

// ---------------------------------------------
// 1. 1군 등록일수
// ---------------------------------------------

// 달 시작 (mgrMonthPrep 끝): 지금 1군인지 적어 둠
function mgrRegStart(mgr) {
  for (const t of mgrTeams(mgr)) for (const p of t.players) p.lvS = p.lv === 1 ? 1 : 0;
}

// 달 끝 (mgrCloseMonth): 시작·끝 1군 여부로 15일씩
function mgrRegClose(mgr) {
  if (mgr.regY !== mgr.year) return; // 옛 저장: 이번 시즌은 예전 방식 (타석·이닝)
  for (const t of mgrTeams(mgr))
    for (const p of t.players) {
      const s = p.lvS === undefined ? p.lv === 1 : p.lvS;
      p.regD = (p.regD || 0) + (s ? MGR_REG.half : 0) + (p.lv === 1 ? MGR_REG.half : 0);
      p.lvS = undefined;
    }
}

// FA 1시즌으로 쳐 주는지 (mgrStartOffseason)
function mgrRegFull(mgr, p) {
  if (mgr.regY === mgr.year) return (p.regD || 0) >= MGR_REG.need;
  return !!(p.line && (p.bat ? p.line.PA >= 100 : p.line.outs >= 90));
}

// 지금 말소하면 올해 등록일수를 못 채우는지 (FA 직전 선수만). 못 채우면 남는 최대 일수
function mgrRegRisk(mgr, p) {
  if (mgr.phase !== "season" || mgr.regY !== mgr.year || p.frn || p.fa || p.lv !== 1) return 0;
  if (p.svc !== MGR_RULES.faYears - 1) return 0;
  const S = mgr.season;
  const later = (MGR_RULES.months.length - S.mi - 1) * 30; // 다음 달부터 다 1군이라 쳐도
  const on = p.lvS !== undefined; // 이번 달 경기가 이미 시작됐는지 (시작 전이면 한 달 통째로)
  const now = (p.regD || 0) + (on && p.lvS ? MGR_REG.half : 0);
  const stay = now + (on ? MGR_REG.half : 30) + later;
  const gone = now + later;
  return stay >= MGR_REG.need && gone < MGR_REG.need ? gone : 0;
}

// 선수 상세에 붙는 한 줄
function mgrRegText(mgr, p) {
  if (p.frn || mgr.regY !== mgr.year || !["camp", "season", "break"].includes(mgr.phase)) return "";
  const d = p.regD || 0;
  const ok = d >= MGR_REG.need;
  return ` · 1군 등록 ${d}일${ok ? " ✅" : ` (FA 1시즌 인정까지 ${MGR_REG.need - d}일)`}`;
}

// ---------------------------------------------
// 2. 마무리 캠프
// ---------------------------------------------

// 능력치 n번 +1. 잠재력까지 다 큰 선수는 잘 안 오름
function mgrCampBoost(p, keys, n) {
  const ks = keys.filter((k) => k in p.stats);
  const pool = ks.length ? ks : Object.keys(p.stats);
  for (let i = 0; i < n; i++) {
    if (mgrOvr(p) >= p.pot && Math.random() < 0.8) break;
    const k = pick(pool);
    if (p.stats[k] < 99) p.stats[k]++;
  }
  p.pot = Math.max(p.pot, mgrOvr(p));
}

// 코치가 고르는 방향: 득점·실점 중 리그에서 더 처지는 쪽
function mgrFinCampTip(mgr, team) {
  const ts = mgrTeams(mgr);
  const rs = ts.reduce((s, t) => s + t.rs, 0) / ts.length;
  const ra = ts.reduce((s, t) => s + t.ra, 0) / ts.length;
  return rs - team.rs >= team.ra - ra ? "bat" : "pit";
}

// 한 구단 마무리 캠프. 돌려주는 값 { up: [{p,from,to}], hurt: [p] }
function mgrFinCamp(mgr, team, key) {
  const C = MGR_FINCAMP[key] || MGR_FINCAMP.def;
  const out = { up: [], hurt: [] };
  for (const p of team.players) {
    if (p.frn || p.faDue || p.inj >= 1) continue;
    const from = mgrOvr(p);
    if (C.who === "vet") {
      // 베테랑은 쉬면서 몸 만들고, 젊은 선수는 가볍게
      if (p.age >= 30) {
        p.mood = mgrClampStat(p.mood + 6);
        if (Math.random() < 0.5) mgrCampBoost(p, [], 1);
      } else if (p.age <= 28) mgrCampBoost(p, [], 1);
    } else {
      if (p.age > 28) continue; // 마무리 캠프는 젊은 선수 위주
      const hit = C.who === "all" || (C.who === "bat") === !!p.bat;
      const n = C.hard ? randomInt(3, 5) : hit ? randomInt(2, 3) : 1;
      mgrCampBoost(p, hit ? C.keys : [], n);
      if (C.hard) {
        p.mood = mgrClampStat(p.mood - 4);
        if (Math.random() < 0.07) {
          p.inj = randomInt(1, 2);
          p.il = true;
          p.lv = 2;
          out.hurt.push(p);
        }
      }
    }
    const to = mgrOvr(p);
    if (to > from) out.up.push({ p, from, to });
  }
  return out;
}

// ---------------------------------------------
// 3. 미야자키 교육리그
// ---------------------------------------------

const mgrEduOk = (p) => !p.frn && p.age <= MGR_EDU.age && !(p.inj >= 1) && !p.faDue;

// 코치가 고르는 명단: 2군 유망주 중 능력 높은 순
function mgrEduAuto(team, n) {
  return team.players
    .filter(mgrEduOk)
    .sort((a, b) => (a.lv === 1) - (b.lv === 1) || mgrOvr(b) - mgrOvr(a) || a.age - b.age)
    .slice(0, n);
}

// 우리 구단 파견 명단 (O.edu 를 안 건드렸으면 코치 명단)
function mgrEduList(mgr) {
  const my = mgrMy(mgr);
  const O = mgr.season && mgr.season.off;
  if (!my || !O) return [];
  if (!O.edu) return mgrEduAuto(my, MGR_EDU.max);
  return O.edu.map((id) => mgrFind(my, id)).filter((p) => p && mgrEduOk(p));
}

// 육성 탭 버튼. 문제 있으면 이유, 괜찮으면 ""
function mgrEduToggle(mgr, id) {
  const my = mgrMy(mgr);
  const O = mgr.season && mgr.season.off;
  if (mgr.phase !== "offseason" || !O) return "교육리그는 비시즌에만 보낼 수 있어요.";
  const p = my && mgrFind(my, id);
  if (!p) return "우리 선수가 아니에요.";
  if (!O.edu) O.edu = mgrEduList(mgr).map((x) => x.id);
  if (O.edu.includes(id)) {
    O.edu = O.edu.filter((x) => x !== id);
    return "";
  }
  if (!mgrEduOk(p)) return `교육리그는 만 ${MGR_EDU.age}세 이하 국내 선수만 갈 수 있어요. (다친 선수, FA 선수 제외)`;
  if (O.edu.length >= MGR_EDU.max) return `교육리그 파견은 ${MGR_EDU.max}명까지예요. 먼저 한 명을 빼 주세요.`;
  O.edu.push(id);
  return "";
}

// 교육리그 3주치 기록 (보고서용 한 줄)
function mgrEduLine(p) {
  const o = mgrOvr(p);
  if (p.bat) {
    const avg = clamp(0.21 + (o - 40) * 0.004 + gauss() * 0.035, 0.12, 0.42);
    const hr = Math.max(0, Math.round((p.stats.power - 40) / 14 + gauss()));
    return `타율 ${fmtRate(avg)} ${hr}홈런`;
  }
  const era = clamp(5.6 - (o - 40) * 0.09 + gauss() * 1.1, 0.5, 9.9);
  return `평균자책 ${era.toFixed(2)}`;
}

// 한 구단 교육리그. 돌려주는 값 [{ p, from, to, line, hurt }]
function mgrEduRun(team, list) {
  return list.map((p) => {
    const from = mgrOvr(p);
    const room = Math.max(0, p.pot - from);
    mgrAddGrowth(p, room * MGR_EDU.rate * (0.6 + Math.random() * 0.8)); // develop.js
    p.mood = mgrClampStat(p.mood + 3); // 기회 받았다고 느낌
    const line = mgrEduLine(p);
    let hurt = false;
    if (Math.random() < MGR_EDU.inj) {
      p.inj = 1;
      p.il = true;
      p.lv = 2;
      hurt = true;
    }
    return { p, from, to: mgrOvr(p), line, hurt };
  });
}

// ---------------------------------------------
// 4. 겨울 훈련 한꺼번에 (mgrEndOffseason 처음). 내 구단 소식 줄을 돌려줌
// ---------------------------------------------
function mgrWinterTrain(mgr) {
  const O = (mgr.season && mgr.season.off) || {};
  const my = mgrMy(mgr);
  const news = [];
  const myEdu = my ? mgrEduList(mgr) : [];
  for (const team of mgrTeams(mgr)) {
    const mine = team === my;
    // 교육리그 먼저 (10월), 그다음 마무리 캠프 (11월)
    const sent = mine ? myEdu : Math.random() < 0.6 ? mgrEduAuto(team, MGR_EDU.ai) : [];
    const edu = mgrEduRun(team, sent);
    const key = mine ? O.fin || mgrFinCampTip(mgr, team) : pick(["bat", "pit", "def", "def"]);
    const camp = mgrFinCamp(mgr, team, key);
    if (!mine) continue;
    if (edu.length)
      news.push(
        `🇯🇵 미야자키 교육리그: ${edu.map((x) => `${x.p.name} ${x.line}${x.to > x.from ? ` (${x.from}→${x.to})` : ""}${x.hurt ? " 🩹부상 귀국" : ""}`).join(", ")}`,
      );
    else news.push("🇯🇵 올가을엔 교육리그에 선수를 보내지 않았어요.");
    const top = camp.up.sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, 4);
    let line = `🏕️ 마무리 캠프 (${MGR_FINCAMP[key].name}${O.fin ? "" : ", 코치진이 정함"}): `;
    line += top.length ? `눈에 띄게 큰 선수 ${top.map((x) => `${x.p.name} ${x.from}→${x.to}`).join(", ")}` : "큰 변화는 없지만 기본기를 다졌어요";
    if (key === "rest") line += ". 베테랑들이 푹 쉬어서 표정이 밝아요";
    if (key === "hell") line += ". 선수들 사이에선 너무 힘들었다는 말이 나와요";
    if (camp.hurt.length) line += `. 🩹 훈련 중 부상: ${camp.hurt.map((p) => p.name).join(", ")} (개막 전후로 돌아와요)`;
    news.push(line);
  }
  return news;
}

MGR_HANDLERS.finCamp = (mgr, item, opt) => {
  const O = mgr.season.off;
  if (!O) return null;
  const my = mgrMy(mgr);
  const key = opt === "coach" ? mgrFinCampTip(mgr, my) : opt;
  O.fin = opt === "coach" ? "" : key;
  const C = MGR_FINCAMP[key];
  return {
    title: `마무리 캠프: ${C.name}`,
    text: `${opt === "coach" ? `코치진은 ${C.name} 쪽으로 가겠대요. ` : ""}캠프 결과는 새 시즌 보고서에 나와요.${C.hard ? " 선수들 표정이 벌써 어두워요." : ""}`,
    tone: "",
  };
};

// 겨울 결정에 붙이는 마무리 캠프 질문 (mgrOffseasonAsks)
function mgrFinCampAsk(mgr) {
  const tip = MGR_FINCAMP[mgrFinCampTip(mgr, mgrMy(mgr))].name;
  mgrAsk(
    mgr,
    "finCamp",
    "마무리 캠프 방향",
    "11월 마무리 캠프가 열려요. 주전 베테랑은 빠지고 젊은 선수 위주로 3주 동안 훈련해요. 어디에 힘을 줄까요?",
    [
      { id: "coach", label: "코치진에 맡긴다", detail: `올해 약했던 쪽으로 가요 (지금은 ${tip})` },
      { id: "bat", label: "타격 집중", detail: "젊은 야수 컨택·파워·선구" },
      { id: "pit", label: "마운드 집중", detail: "젊은 투수 제구·변화구·구위" },
      { id: "def", label: "수비·주루 집중", detail: "수비·송구·주루, 투수는 수비·멘탈" },
      { id: "rest", label: "회복 위주", detail: "베테랑은 쉬면서 몸 만들기, 젊은 선수는 가볍게. 기분이 좋아져요" },
      { id: "hell", label: "지옥 훈련", detail: "젊은 선수 전부 많이 크지만 불만이 생기고 다칠 수도 있어요" },
    ],
    {},
  );
}
