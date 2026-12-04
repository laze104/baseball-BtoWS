// =============================================
// abroad.js : 해외 진출(포스팅)과 국가대표 차출
// 포스팅: 1군 7시즌 + 병역 마친 스타가 겨울에 MLB 도전을 요청함. 허락하면 이적료가 구단 예산으로 들어옴
//   해외파는 mgr.abroad = [{ p, from, y, back, team, usd }] 에 두고, 돌아올 때 원소속 구단이 먼저 잡음 (보류권)
// 국가대표: WBC(3월), 올림픽(2028 LA, 올스타 휴식기), 프리미어12(11월). 아시안게임은 develop.js
// =============================================

const MGR_POST = { svc: 7, ovr: 70, age: 31 };

// MLB 계약 규모 (만 달러 단위 아님, 백만 달러). 능력 70 ≈ 500만, 75 ≈ 2천만, 80 ≈ 8천만
const mgrMlbDeal = (p) => Math.min(150, Math.round(5 * Math.pow(1.32, mgrOvr(p) - 70)));
// 포스팅 이적료 (한미 협정: 계약 2,500만 달러까지 20%, 5,000만까지 17.5%, 넘는 부분 15%) → 만원 (1달러 1,400원)
function mgrPostFee(usd) {
  const m = Math.min(usd, 25) * 0.2 + clamp(usd - 25, 0, 25) * 0.175 + Math.max(0, usd - 50) * 0.15;
  return Math.round(m * 140000);
}
// 백만 달러 → "2,000만 달러"
const mgrUsd = (m) => `${(m * 100).toLocaleString("ko-KR")}만 달러`;

function mgrPostCand(mgr, team) {
  const list = team.players.filter(
    (p) => !p.frn && !p.faDue && p.mil && p.svc >= MGR_POST.svc && p.age <= MGR_POST.age && mgrOvr(p) >= MGR_POST.ovr && p.mlbTry !== mgr.year,
  );
  return list.length ? mgrBest(list, (p) => mgrOvr(p)) : null;
}

// 선수를 해외로 보냄. 돌려주는 값: 기사 글
function mgrSendAbroad(mgr, team, p, usd, free) {
  const mlb = pick(TEAMS.MLB);
  const yrs = usd >= 40 ? randomInt(4, 6) : usd >= 12 ? randomInt(3, 4) : randomInt(1, 2);
  team.players.splice(team.players.indexOf(p), 1);
  mgrFixLineup(team); // 빈 타순·로테이션 자리 채움
  if (!mgr.abroad) mgr.abroad = [];
  mgr.abroad.push({ p, from: team.name, y: mgr.year, back: mgr.year + yrs + randomInt(0, 3), team: mlb, usd });
  p.focus = undefined;
  p.mate = false;
  const fee = free ? 0 : mgrPostFee(usd); // 해외 FA는 이적료 없음
  // 이적료는 올겨울~내년 시즌 예산에 얹음 (다음 비시즌이 열리면 빠짐: offseason.js)
  team.budget += fee;
  team.feeBack = (team.feeBack || 0) + fee;
  const text = `${p.name}, ${mlb}와 ${yrs}년 ${mgrUsd(usd)} 계약.${fee ? ` ${mgrShort(team.name)}는 이적료 ${fmtMoney(fee)}를 받아요.` : " 해외 FA라 이적료는 없어요."}`;
  mgrMail(mgr, `[MLB] ${p.name} ${mlb} 입단`, text, "news");
  return text;
}

// 겨울: 다른 구단 포스팅, 해외파 한 해, 복귀. 내 구단 포스팅 요청은 결정으로 물어봄
function mgrAbroadWinter(mgr) {
  const my = mgrMy(mgr);
  const lines = [];
  // 해외파: 나이 먹고, 기간이 끝났거나 기량이 떨어지면 돌아옴
  const stay = [];
  for (const a of mgr.abroad || []) {
    mgrAgeUp(a.p, 0);
    a.yrs = (a.yrs || 0) + 1;
    a.stat = mgrAbroadLine(a);
    if (mgr.year + 1 < a.back && mgrOvr(a.p) >= 64 && a.p.age <= 35) {
      stay.push(a);
      continue;
    }
    const home = mgrTeamOf(mgr, a.from);
    const p = a.p;
    p.svc = Math.max(p.svc, MGR_RULES.faYears); // 돌아오면 FA처럼 계약
    if (home === my) {
      mgrAsk(
        mgr,
        "abroadBack",
        `해외파 복귀: ${p.name}`,
        `${p.name} (${p.pos}, 만 ${p.age}세)가 ${a.team}에서 ${a.yrs}시즌 (${a.stat})을 마치고 돌아오겠대요. 보류권이 우리한테 있어서 먼저 협상할 수 있어요. 요구 연봉은 ${fmtMoney(mgrAskSalary(p))}예요.`,
        [
          { id: "sign", label: "잡는다", detail: "예산이 모자라면 단장이 막을 수 있어요" },
          { id: "pass", label: "풀어 준다", detail: "FA 시장으로 나가요. 다른 구단이 데려갈 수 있어요" },
        ],
        { a },
      );
      continue;
    }
    if (Math.random() < 0.8) {
      mgrSignFA(p);
      p.lv = 1;
      p.mood = 65;
      home.players.push(p);
      mgrMail(mgr, `${p.name}, ${mgrShort(home.name)} 복귀`, `${a.team}에서 ${a.yrs}시즌을 보내고 친정으로 돌아왔어요. (${a.stat})`, "news");
    } else mgr.fa.push({ p, from: home.name });
  }
  mgr.abroad = stay;
  for (const t of mgrTeams(mgr)) {
    if (t === my) continue;
    const p = mgrPostCand(mgr, t);
    if (!p || Math.random() >= 0.3) continue;
    p.mlbTry = mgr.year;
    if (Math.random() < clamp((mgrOvr(p) - 66) / 12, 0.15, 0.95)) mgrSendAbroad(mgr, t, p, mgrMlbDeal(p));
  }
  if (my) {
    // 포스팅을 두 번 막힌 선수는 FA가 되면 해외로 감 (해외 FA)
    for (const p of my.players.filter((x) => x.faDue && (x.mlbNo || 0) >= 2 && mgrOvr(x) >= 66 && x.age <= 33)) {
      if (Math.random() >= 0.7) continue;
      p.faDue = false;
      const usd = mgrMlbDeal(p);
      mgrSendAbroad(mgr, my, p, usd, true);
      lines.push(`✈️ ${p.name}, 해외 FA로 ${mgr.abroad.at(-1).team} 입단 (${mgrUsd(usd)}). 포스팅을 막았던 앙금이 남았나 봐요.`);
    }
    const p = mgrPostCand(mgr, my);
    if (p && (p.mlbPromise === mgr.year || Math.random() < 0.55)) mgrPostAsk(mgr, p);
  }
  return lines;
}

function mgrPostAsk(mgr, p) {
  const usd = mgrMlbDeal(p);
  const promised = p.mlbPromise === mgr.year;
  mgrAsk(
    mgr,
    "posting",
    `포스팅 요청: ${p.name}`,
    `${p.name} (${p.pos}, 만 ${p.age}세, 능력 ${mgrOvr(p)})가 ${promised ? "작년에 약속한 대로" : "면담을 신청해"} 메이저리그 도전을 말해요. 에이전트는 ${mgrUsd(usd)}쯤 받을 수 있다고 봐요 (이적료는 그 20% 안팎). 원하는 구단이 없으면 돌아와요.`,
    [
      { id: "ok", label: "허락한다 (포스팅)", detail: "계약되면 이적료가 들어오지만 주축이 빠져요" },
      { id: "wait", label: '"1년만 더 같이 하자"', detail: "내년엔 꼭 보내 준다고 약속해요. 기분이 조금 상해요" },
      { id: "no", label: "막는다", detail: "구단 동의 없이는 못 가요. 기분이 크게 상하고, FA 때 해외로 갈 수도 있어요" },
    ],
    { pid: p.id, usd },
  );
}

// 해외 기록 한 줄 (지어낸 숫자)
function mgrAbroadLine(a) {
  const o = mgrOvr(a.p);
  const n = a.yrs || 1;
  if (a.p.bat) {
    const avg = clamp(0.22 + (o - 68) * 0.004 + gauss() * 0.012, 0.18, 0.32);
    return `통산 타율 ${fmtRate(avg)} ${Math.max(0, Math.round(n * (4 + (o - 68) * 0.9 + gauss() * 3)))}홈런`;
  }
  const era = clamp(4.6 - (o - 68) * 0.12 + gauss() * 0.4, 2.2, 6.5);
  return `통산 ${Math.max(0, Math.round(n * (3 + (o - 68) * 0.6)))}승 평균자책 ${era.toFixed(2)}`;
}

// ---------------------------------------------
// 국가대표 (WBC 2026·2029·… 3월 / 올림픽 2028 7월 / 프리미어12 2027·2030·… 11월)
// when: camp | break | off
// ---------------------------------------------
const MGR_INTL = {
  wbc: { name: "WBC", n: 30, mlb: true, tired: 18, mil: false },
  oly: { name: "올림픽", n: 24, mlb: false, tired: 12, mil: true },
  p12: { name: "프리미어12", n: 28, mlb: false, tired: 0, mil: false },
};
function mgrIntlKey(mgr, when) {
  const y = mgr.year;
  if (when === "camp" && (y - 2026) % 3 === 0) return "wbc";
  if (when === "break" && y === 2028) return "oly";
  if (when === "off" && (y - 2027) % 3 === 0) return "p12";
  return "";
}

// 대표팀 뽑기: 투수 절반, 야수 절반. 프리미어12는 젊은 선수에 가산점
function mgrIntlSquad(mgr, key) {
  const ev = MGR_INTL[key];
  const all = [];
  for (const t of mgrTeams(mgr)) for (const p of t.players) if (!p.frn && !p.il && mgrOvr(p) >= 58) all.push({ p, t });
  if (ev.mlb) for (const a of mgr.abroad || []) all.push({ p: a.p, t: null, mlb: a.team });
  const score = (x) => mgrOvr(x.p) + (key === "p12" && x.p.age <= 25 ? 3 : 0) + (x.p.age >= 36 ? -4 : 0);
  const half = Math.round(ev.n / 2);
  const pits = all
    .filter((x) => !x.p.bat)
    .sort((a, b) => score(b) - score(a))
    .slice(0, half);
  const bats = all
    .filter((x) => x.p.bat)
    .sort((a, b) => score(b) - score(a))
    .slice(0, ev.n - half);
  return [...pits, ...bats];
}

// 대회 결과 (전력이 좋아도 단기전이라 운이 큼). 돌려주는 값: { rank: 0 우승 ~ 4 조별 탈락, text }
function mgrIntlResult(squad, key) {
  const avg = squad.reduce((s, x) => s + mgrOvr(x.p), 0) / Math.max(1, squad.length);
  const v = (avg - 71) / 2.2 + gauss() * 1.1;
  const rank = v > 2 ? 0 : v > 1.2 ? 1 : v > 0.4 ? 2 : v > -0.5 ? 3 : 4;
  const names =
    key === "oly"
      ? ["금메달", "은메달", "동메달", "4위", "조별리그 탈락"]
      : key === "wbc"
        ? ["우승", "준우승", "4강", "8강", "1라운드 탈락"]
        : ["우승", "준우승", "3위", "슈퍼라운드 탈락", "조별리그 탈락"];
  return { rank, text: names[rank], avg: Math.round(avg) };
}

// 대회 하나 진행. 내 구단 선수가 뽑히면 먼저 물어보고, 아니면 바로 결과만
function mgrIntlStart(mgr, when) {
  const key = mgrIntlKey(mgr, when);
  if (!key) return;
  if (mgrNatHook(mgr, key, when)) return; // team-korea.js: 국가대표 감독 제의·소집
  mgrIntlClub(mgr, key);
}

// 대표팀 감독이 아닐 때: 우리 선수가 뽑혔으면 차출 질문, 아니면 결과만
function mgrIntlClub(mgr, key) {
  const when = { wbc: "camp", oly: "break", p12: "off" }[key];
  const squad = mgrIntlSquad(mgr, key);
  const mine = squad.filter((x) => x.t && x.t.name === mgr.team);
  if (!mine.length) {
    mgrIntlFinish(mgr, key, squad);
    return;
  }
  const ev = MGR_INTL[key];
  const ace = mine.filter((x) => !x.p.bat).sort((a, b) => mgrOvr(b.p) - mgrOvr(a.p))[0];
  const opts = [{ id: "go", label: "기꺼이 보낸다", detail: "팬과 선수가 좋아해요. 다녀오면 지쳐 있을 수 있어요" }];
  if (ace && ev.tired) opts.push({ id: "ace", label: `${ace.p.name}는 빼 달라고 요청`, detail: "부상 걱정은 덜지만 팬들이 곱게 보지 않아요" });
  mgrAsk(
    mgr,
    "intl",
    `${mgr.year} ${ev.name} 대표팀 차출`,
    `대표팀 ${ev.n}명 명단이 나왔어요. 우리 팀에서 ${mine.map((x) => x.p.name).join(", ")} (${mine.length}명)이 뽑혔어요.${ev.mil ? " 메달을 따면 미필 선수는 병역 혜택을 받아요." : ""}${when === "camp" ? " 캠프 중간에 빠져서 시즌 초반 컨디션이 걱정이에요." : ""}`,
    opts,
    { key, ids: squad.map((x) => x.p.id), ace: ace ? ace.p.id : 0 },
  );
}

// 결과 처리: 피로·부상 위험, 기분, 병역 혜택, 신문
// r: 대표팀 감독으로 치른 결과 (team-korea.js). 없으면 굴려서 정함
function mgrIntlFinish(mgr, key, squad, r0) {
  const ev = MGR_INTL[key];
  const r = r0 || mgrIntlResult(squad, key);
  const my = mgrMy(mgr);
  const mine = squad.filter((x) => x.t && x.t === my).map((x) => x.p);
  const freed = [];
  for (const x of squad) {
    const p = x.p;
    p.intl = (p.intl || 0) + 1;
    if (x.t) {
      if (!p.bat && ev.tired) p.fat = clamp((p.fat || 0) + ev.tired, 0, 100);
      if (ev.tired && Math.random() < 0.25) p.risk = true; // 다음 달 부상 위험 3배 (team-sim.js)
      p.mood = mgrClampStat(p.mood + (r.rank <= 2 ? 6 : 2));
    }
    if (ev.mil && r.rank <= 2 && !p.mil) {
      p.mil = 1;
      if (x.t === my) freed.push(p.name);
    }
  }
  const text = `${mgr.year} ${ev.name} 대한민국 ${r.text}. 대표팀 평균 능력 ${r.avg}.${mine.length ? ` 우리 팀: ${mine.map((p) => p.name).join(", ")}.` : ""}${freed.length ? ` ${freed.join(", ")} 병역 혜택!` : ""}`;
  mgrMail(mgr, `${ev.name} ${r.text}`, text, "news");
  if (my) {
    if (r.rank <= 1) mgr.fans = mgrClampStat(mgr.fans + 2); // 야구 붐
    const star = mgrBest(squad, (x) => mgrOvr(x.p) + Math.random() * 6);
    mgrPaperAdd(mgr, {
      tag: "국가대표",
      head: r.rank === 0 ? `대한민국, ${ev.name} 정상!` : r.rank <= 2 ? `${ev.name} ${r.text}, 그래도 빛났다` : `${ev.name} ${r.text}… 한국 야구 위기론`,
      sub: `${star.p.name}${star.mlb ? ` (${star.mlb})` : star.t ? ` (${mgrShort(star.t.name)})` : ""}${josaOf(star.p.name, "이")} 공수에서 이끌었어요.`,
      photo: `태극마크를 단 ${star.p.name}`,
      items: [
        { h: "명단", b: `${squad.length}명 · 평균 능력 ${r.avg}${mine.length ? ` · 우리 팀 ${mine.length}명` : ""}` },
        ...(freed.length ? [{ h: "병역 혜택", b: freed.join(", ") }] : []),
      ],
    });
    if (mgr.report) mgr.report.lines.push(`🇰🇷 ${text}`);
  }
}

// ---------------------------------------------
// 결정 처리
// ---------------------------------------------
Object.assign(MGR_HANDLERS, {
  posting(mgr, item, opt) {
    const my = mgrMy(mgr);
    const p = my && mgrFind(my, item.data.pid);
    if (!p) return null;
    p.mlbTry = mgr.year;
    if (opt === "wait") {
      p.mlbPromise = mgr.year + 1;
      p.mood = mgrClampStat(p.mood - 8);
      return { title: "1년 뒤 약속", text: `${p.name}: "알겠습니다. 내년엔 꼭 보내 주셔야 해요."`, tone: "" };
    }
    if (opt === "no") {
      p.mlbNo = (p.mlbNo || 0) + 1;
      p.mood = mgrClampStat(p.mood - (p.mlbPromise === mgr.year ? 35 : 25));
      p.mlbPromise = 0;
      return {
        title: "포스팅 불허",
        text: `${mgrJ(p.name, "이")} 실망한 채 짐을 풀었어요. ${p.mlbNo >= 2 ? "FA가 되면 미련 없이 해외로 갈 것 같아요." : ""}`,
        tone: "bad",
      };
    }
    if (Math.random() >= clamp((mgrOvr(p) - 66) / 12, 0.15, 0.95)) {
      p.mood = mgrClampStat(p.mood + 5);
      mgrMail(mgr, `${p.name} 포스팅 불발`, "30일 협상 기간 안에 계약한 구단이 없었어요.", "news");
      return {
        title: "포스팅 불발",
        text: `메이저리그 구단들 반응이 미지근했어요. ${mgrJ(p.name, "은")} 구단이 길을 열어 준 데 고마워하며 돌아왔어요.`,
        tone: "",
      };
    }
    const text = mgrSendAbroad(mgr, my, p, item.data.usd);
    mgrFixLineup(my);
    mgr.fans = mgrClampStat(mgr.fans - 2);
    return { title: "MLB 진출", text: `${text} 팬들은 아쉬워하면서도 응원을 보내요.`, tone: "good" };
  },

  abroadBack(mgr, item, opt) {
    const my = mgrMy(mgr);
    const a = item.data.a;
    const p = a && a.p;
    if (!my || !p) return null;
    const ask = mgrAskSalary(p);
    if (opt === "sign" && mgrPayroll(my) + ask <= my.budget) {
      mgrSignFA(p);
      p.lv = 1;
      p.mood = 70;
      my.players.push(p);
      mgr.fans = mgrClampStat(mgr.fans + 4);
      mgrFixLineup(my);
      return { title: `${p.name} 복귀`, text: `${p.yrs}년 ${fmtMoney(p.sal)}에 친정 유니폼을 다시 입었어요. 팬들이 반겨요.`, tone: "good" };
    }
    mgr.fa.push({ p, from: my.name });
    return {
      title: opt === "sign" ? "복귀 무산" : "풀어 줌",
      text:
        opt === "sign"
          ? `단장: "요구액 ${fmtMoney(ask)}는 예산 밖입니다." ${mgrJ(p.name, "은")} FA 시장으로 나갔어요.`
          : `${mgrJ(p.name, "은")} FA 시장으로 나갔어요.`,
      tone: "",
    };
  },

  intl(mgr, item, opt) {
    const key = item.data.key;
    const ids = new Set(item.data.ids);
    const squad = [];
    for (const t of mgrTeams(mgr)) for (const p of t.players) if (ids.has(p.id)) squad.push({ p, t });
    for (const a of mgr.abroad || []) if (ids.has(a.p.id)) squad.push({ p: a.p, t: null, mlb: a.team });
    let extra = "";
    if (opt === "ace") {
      const i = squad.findIndex((x) => x.p.id === item.data.ace);
      if (i >= 0 && Math.random() < 0.6) {
        extra = `${mgrJ(squad[i].p.name, "은")} 대표팀에서 빠졌어요. `;
        squad.splice(i, 1);
      } else extra = "협회가 요청을 거절했어요. ";
      mgr.fans = mgrClampStat(mgr.fans - 4);
    } else mgr.fans = mgrClampStat(mgr.fans + 1);
    mgrIntlFinish(mgr, key, squad);
    const ev = MGR_INTL[key];
    const last = mgr.mails[0];
    return { title: `${ev.name} 결과`, text: `${extra}${last ? last.b : ""}`, tone: "" };
  },
});
