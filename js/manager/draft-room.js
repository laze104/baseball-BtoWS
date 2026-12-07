// =============================================
// draft-room.js : 신인 드래프트 직접 지명 + 지명권(픽) 트레이드
// - 드래프트 방침에서 '직접 지명'을 고르면 비시즌 끝에 드래프트 룸이 열림 (그 전엔 예전처럼 자동)
// - 드래프트 풀(S.off.dc)은 모든 구단이 같이 씀. 다른 구단은 자기 스카우트 눈(오차)으로 뽑음
// - 우리 차례마다 결정 카드 dpick: 스카우트 리포트(★ 오차 있음, mgrPotSeen) 보고 고르기 / 픽 내리기 / 남은 건 맡기기
// - 지명권 소유: mgr.picks["해|원래 구단|라운드"] = 지금 가진 구단 (없으면 원래 구단). 트레이드 탭에서 주고받음
// - 실제 KBO: 11라운드, 작년 순위 역순, 지명권 트레이드 허용 (현금 낀 지명권 트레이드도 있었음)
// =============================================

const MGR_DRAFT = { extra: 25, show: 6, pickRounds: 4, worth: [80, 55, 42, 34], downGap: [2, 6] };
// extra: 풀에 지명 수보다 더 넣는 인원 / show: 카드에 보여 줄 후보 수 / pickRounds: 트레이드할 수 있는 라운드 (1~4)
// worth: 라운드별 지명권 가치 (선수 가치 mgrValue 와 같은 눈금. 주전급 30세 ≈ 150) / downGap: 픽 내리기로 몇 순번 뒤까지

// 지명권이 걸린 드래프트 해 (올겨울 드래프트가 끝났으면 내년 것)
const mgrPickYear = (mgr) => (mgr.season && mgr.season.off && mgr.season.off.dd ? mgr.year + 1 : mgr.year);
const mgrPickKey = (y, orig, rd) => `${y}|${orig}|${rd}`;

function mgrPickOwner(mgr, orig, rd, y) {
  const own = mgr.picks && mgr.picks[mgrPickKey(y === undefined ? mgrPickYear(mgr) : y, orig, rd)];
  return own || orig;
}

function mgrPickSet(mgr, orig, rd, owner, y) {
  if (!mgr.picks) mgr.picks = {};
  const yr = y === undefined ? mgrPickYear(mgr) : y;
  // 지난 해 기록은 지움
  for (const k of Object.keys(mgr.picks)) if (Number(k.split("|")[0]) < mgr.year) delete mgr.picks[k];
  mgr.picks[mgrPickKey(yr, orig, rd)] = owner;
}

// 그 구단이 지금 가진 트레이드 가능 지명권 [{ orig, rd }]
function mgrPicksOf(mgr, team) {
  const out = [];
  for (let rd = 0; rd < MGR_DRAFT.pickRounds; rd++) for (const orig of MGR_KBO) if (mgrPickOwner(mgr, orig, rd) === team.name) out.push({ orig, rd });
  return out;
}
const mgrPickName = (mgr, k) => `${mgrPickYear(mgr) + 1} ${k.rd + 1}라운드${k.orig === mgr.team ? "" : ` (${mgrShort(k.orig)})`}`;
const mgrPickCode = (k) => `${k.orig}|${k.rd}`;
function mgrPickParse(code) {
  if (!code) return null;
  const [orig, rd] = String(code).split("|");
  return MGR_KBO.includes(orig) ? { orig, rd: Number(rd) } : null;
}

// 지명권 가치: 원래 구단이 지금 약할수록 앞 순번이라 더 비쌈. 리빌딩 단장은 픽을 좋아함
function mgrPickWorth(mgr, team, k) {
  if (!k) return 0;
  let rank = 5;
  try {
    rank = mgrRank(mgr, k.orig);
  } catch {
    rank = 5;
  }
  const slotK = 0.85 + (rank - 1) * 0.04; // 꼴찌 1.21 · 1위 0.85
  const gmK = team.gm === "rebuild" ? 1.3 : team.gm === "win" ? 0.8 : 1;
  return (MGR_DRAFT.worth[k.rd] || 25) * slotK * gmK;
}

// ---------------------------------------------
// 1. 드래프트 풀 (올해 나온 고교·대학 선수)
// ---------------------------------------------
function mgrProspectNote(p) {
  const s = p.stats;
  if (!p.bat) {
    const v = Math.round(138 + (s.velocity - 40) * 0.35);
    if (s.velocity >= s.breaking + 4) return `최고 ${v}km/h 강속구`;
    if (s.control >= s.velocity) return `제구 안정 · 최고 ${v}km/h`;
    return `변화구 각이 좋음 · 최고 ${v}km/h`;
  }
  const top = mgrBest(["contact", "power", "speed", "defense"], (k) => s[k]);
  return { contact: "맞히는 재주", power: "장타 잠재력", speed: "발이 빠름", defense: "수비가 안정적" }[top];
}

function mgrDraftClass(mgr) {
  const n = MGR_KBO.length * MGR_RULES.draftRounds + MGR_DRAFT.extra;
  const posList = Object.keys(MGR_SQUAD_SHAPE);
  const total = posList.reduce((s, k) => s + MGR_SQUAD_SHAPE[k], 0);
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = Math.floor((i * MGR_KBO.length * MGR_RULES.draftRounds) / n);
    const rd = Math.floor(s / MGR_KBO.length);
    const order = s % MGR_KBO.length;
    const college = Math.random() < 0.35;
    let roll = Math.random() * total;
    const pos = posList.find((k) => (roll -= MGR_SQUAD_SHAPE[k]) < 0) || "불펜";
    const ovr = 46 - Math.min(rd, 4) * 1.6 - Math.max(0, rd - 4) * 0.5 - order * 0.15 + gauss() * 2.5 + (college ? 3 : -2);
    const p = mgrNewPlayer(mgr, { pos, ovr, age: college ? 22 : 18, lv: 2, svc: 0 });
    if (rd === 0) p.pot = clamp(Math.max(p.pot, mgrOvr(p) + (college ? 8 : 14)), 0, 92);
    if (Math.random() < 0.06) p.pot = clamp(p.pot + 8, 0, 92); // 숨은 원석 (늦게 철드는 선수)
    p.mil = 0;
    p.sch = college ? pick(COLLEGES).name : pick(HIGH_SCHOOLS).name;
    p.note = mgrProspectNote(p);
    out.push(p);
  }
  return out;
}

// 우리 스카우트 눈으로 본 값 (★ 오차, 능력 범위 앞자리)
function mgrScoutView(mgr, p) {
  const pot = mgrPotSeen(mgr, p, false);
  const lo = Number(mgrSeen(mgr, p, false).split("~")[0]);
  return pot.stars * 10 + lo / 4 + (p.age <= 19 ? 1 : 0);
}

// 다른 구단이 보는 값 (진짜 가치 + 그 구단 스카우트 오차 + 모자란 자리)
function mgrAiDraftView(team, p) {
  const err = (((p.id * 31 + team.name.length * 17) % 21) - 10) * 1.6;
  return mgrValue(p) + err + Math.max(0, mgrShort1(team, p.pos)) * 4;
}

// ---------------------------------------------
// 2. 드래프트 룸 진행
// ---------------------------------------------
const mgrDraftOn = (mgr) => {
  const O = mgr.season && mgr.season.off;
  return !!(O && O.draft === "direct" && !O.dd && mgrMy(mgr));
};

// 지명 순서 만들기 (작년 순위 역순 11라운드, 1라운드는 샐러리캡 제재 반영)
function mgrDraftOrder(mgr) {
  const S = mgr.season;
  const order = [...(S.final || MGR_KBO)].reverse();
  const list = [];
  for (let rd = 0; rd < MGR_RULES.draftRounds; rd++)
    (rd === 0 ? mgrCapOrder(mgr, order) : order).forEach((orig, i) => list.push({ rd, i, orig, own: mgrPickOwner(mgr, orig, rd, mgr.year) }));
  return list;
}

// 비시즌 진행 버튼 (season.js mgrAdvance): 드래프트 룸 열기
function mgrDraftStart(mgr) {
  const O = mgr.season.off;
  if (!O.dc) O.dc = mgrDraftClass(mgr);
  O.dq = mgrDraftOrder(mgr);
  O.di = 0;
  O.dlog = [];
  mgrMail(mgr, `${mgr.year + 1} KBO 신인 드래프트`, `드래프트 룸이 열렸어요. 우리 지명권은 ${O.dq.filter((x) => x.own === mgr.team).length}장이에요.`, "front");
  mgrDraftRun(mgr);
}

// 다음 우리 차례까지 다른 구단 지명. 우리 차례면 카드 올리고 멈춤
function mgrDraftRun(mgr) {
  const O = mgr.season.off;
  const my = mgrMy(mgr);
  while (O.di < O.dq.length) {
    const slot = O.dq[O.di];
    const team = mgrTeamOf(mgr, slot.own);
    if (team === my && !O.dAuto) return mgrDraftAsk(mgr);
    const p = team === my ? mgrBest(O.dc, (x) => mgrScoutView(mgr, x)) : mgrBest(O.dc, (x) => mgrAiDraftView(team, x));
    mgrDraftTake(mgr, team, p);
  }
  mgrDraftEnd(mgr);
}

function mgrDraftTake(mgr, team, p) {
  const O = mgr.season.off;
  const slot = O.dq[O.di];
  O.dc.splice(O.dc.indexOf(p), 1);
  p.rk = mgr.year; // 올해 뽑은 신인은 바로 방출하지 않음
  p.dr = slot.rd + 1;
  team.players.push(p);
  O.dlog.push({ rd: slot.rd, n: O.di + 1, t: team.name, name: p.name, pos: mgrPos(p), sch: p.sch, mine: team.name === mgr.team, id: p.id });
  O.di++;
}

function mgrDraftEnd(mgr) {
  const O = mgr.season.off;
  O.dd = true;
  const mine = O.dlog.filter((x) => x.mine);
  const first = O.dlog.find((x) => x.n === 1);
  O.dsum = mine.length ? `🎓 신인 지명 (직접): ${mine.map((x) => `${x.rd + 1}R ${x.name}(${x.pos})`).join(", ")}` : "🎓 올해는 지명한 신인이 없어요.";
  O.dc = null; // 남은 풀은 저장 안 함 (육성선수로 가거나 대학 진학)
  if (first) {
    mgrPaperAdd(mgr, {
      tag: "신인 드래프트",
      head: `전체 1순위 ${first.name}, ${mgrShort(first.t)} 유니폼`,
      sub: `${first.sch} ${first.pos}. ${mgr.year + 1} KBO 신인 드래프트 ${O.dlog.length}명 지명 완료`,
      photo: `모자를 쓰는 ${first.name}`,
      items: mine.slice(0, 3).map((x) => ({ h: `${mgrShort(mgr.team)} ${x.rd + 1}라운드`, b: `${x.name} (${x.sch} ${x.pos})` })),
    });
  }
  mgrMail(mgr, "신인 드래프트 끝", O.dsum, "front");
}

// 후보 줄 글 (스카우트 리포트)
function mgrProspectLine(mgr, p) {
  const pot = mgrPotSeen(mgr, p, false);
  return `${p.sch} · ${mgrPos(p)} · 만 ${p.age}세 · 능력 ${mgrSeen(mgr, p, false)} · 잠재력 ${"★".repeat(pot.stars)}${"☆".repeat(5 - pot.stars)} ${pot.label} · ${p.note}`;
}

// 카드에 띄울 후보: 우리 눈 기준 상위 + 투수·타자 한 명씩은 꼭
function mgrDraftCands(mgr) {
  const O = mgr.season.off;
  const list = [...O.dc].sort((a, b) => mgrScoutView(mgr, b) - mgrScoutView(mgr, a));
  const out = list.slice(0, MGR_DRAFT.show - 2);
  const pit = list.find((p) => !p.bat && !out.includes(p));
  const bat = list.find((p) => p.bat && !out.includes(p));
  for (const p of [pit, bat]) if (p) out.push(p);
  return out;
}

// 픽 내리기 상대: 같은 라운드 2~6순번 뒤 다른 구단 픽 + 그 구단 두 라운드 뒤 픽
function mgrDraftDown(mgr) {
  const O = mgr.season.off;
  const slot = O.dq[O.di];
  if (slot.rd + 2 >= MGR_RULES.draftRounds) return null;
  for (let j = O.di + MGR_DRAFT.downGap[0]; j <= O.di + MGR_DRAFT.downGap[1] && j < O.dq.length; j++) {
    const s = O.dq[j];
    if (s.rd !== slot.rd || s.own === mgr.team) continue;
    const bonus = O.dq.findIndex((x, k) => k > j && x.rd === slot.rd + 2 && x.own === s.own);
    if (bonus >= 0) return { j, bonus, team: s.own };
  }
  return null;
}

function mgrDraftAsk(mgr) {
  const O = mgr.season.off;
  const slot = O.dq[O.di];
  const cands = mgrDraftCands(mgr);
  const recent = O.dlog.slice(-6).reverse();
  const myN = O.dlog.filter((x) => x.mine).length;
  let text = `<p>${slot.rd + 1}라운드 ${slot.i + 1}번째 (전체 ${O.di + 1}순위)${slot.orig !== mgr.team ? ` · ${mgrShort(slot.orig)}에서 받아 온 지명권` : ""} · 우리 ${myN + 1}번째 지명</p>`;
  if (recent.length)
    text += `<ul class="mgr-draft-log">${recent.map((x) => `<li>${x.n}순위 ${mgrShort(x.t)} · <b>${x.name}</b> <small>${x.sch} ${x.pos}</small></li>`).join("")}</ul>`;
  text += `<p class="small">스카우트 팀 리포트예요. ★은 우리 스카우트 의견이라 틀릴 수 있어요. 고교 선수는 몇 년 키워야 하고, 대학 선수는 빨리 올라오지만 덜 커요.</p>`;
  const opts = cands.map((p) => ({ id: `p${p.id}`, label: `${p.name} (${mgrPos(p)})`, detail: mgrProspectLine(mgr, p) }));
  const down = mgrDraftDown(mgr);
  if (down)
    opts.push({
      id: "down",
      label: `🔁 픽 내리기: ${mgrShort(down.team)}와 맞바꾸기`,
      detail: `이번 순번을 넘기고 ${O.dq[down.j].i + 1}번째로 내려가는 대신 ${mgrShort(down.team)} ${slot.rd + 3}라운드 지명권을 받아요`,
    });
  opts.push({ id: "auto", label: "🤖 남은 지명은 스카우트 팀에 맡긴다", detail: "이번 픽부터 끝까지 스카우트 팀이 우리 눈 기준 최고 선수를 뽑아요" });
  mgrAsk(mgr, "dpick", `📋 ${mgr.year + 1} 신인 드래프트 · ${slot.rd + 1}라운드`, text, opts, { di: O.di });
  mgrAskFirst(mgr);
}

MGR_HANDLERS.dpick = (mgr, item, opt) => {
  const O = mgr.season && mgr.season.off;
  if (!O || !O.dq || O.di !== item.data.di) return null;
  const my = mgrMy(mgr);
  let res;
  if (opt === "auto") {
    O.dAuto = true;
    res = { title: "스카우트 팀에 맡김", text: "남은 지명은 스카우트 팀이 해요.", tone: "" };
  } else if (opt === "down") {
    const d = mgrDraftDown(mgr);
    if (!d) return null;
    const cur = O.dq[O.di];
    const later = O.dq[d.j];
    [cur.own, later.own] = [later.own, cur.own];
    const b = O.dq[d.bonus];
    b.own = my.name;
    mgrPickSet(mgr, cur.orig, cur.rd, cur.own, mgr.year);
    mgrPickSet(mgr, later.orig, later.rd, later.own, mgr.year);
    mgrPickSet(mgr, b.orig, b.rd, my.name, mgr.year);
    mgrTradeLog(mgr, my, [`${cur.rd + 1}R ${O.di + 1}순위 지명권`], mgrTeamOf(mgr, d.team), [`${cur.rd + 1}R ${d.j + 1}순위`, `${b.rd + 1}R 지명권`]);
    res = { title: "픽 내리기", text: `${mgrShort(d.team)}와 순번을 바꿨어요. ${b.rd + 1}라운드 지명권을 하나 더 얻었어요.`, tone: "good" };
  } else {
    const p = O.dc.find((x) => `p${x.id}` === opt);
    if (!p) return null;
    const n = O.di + 1;
    mgrDraftTake(mgr, my, p);
    const real = mgrPotSeen(mgr, p, true); // 데려와서 다시 보니 (우리 선수는 덜 틀림)
    res = {
      title: `${n}순위 지명: ${p.name}`,
      text: `${p.sch} ${mgrPos(p)}. 스카우트 코멘트: "${p.note}". 입단하면 우리 코치진이 다시 봐요 (지금 평가 ${real.text}).`,
      tone: "good",
    };
  }
  mgrDraftRun(mgr);
  return res;
};

// ---------------------------------------------
// 3. 지명권 트레이드 (trade.js mgrTradeJudge·mgrTradeDo 에서 부름). x.pg: 우리가 주는 픽 코드, x.pt: 받는 픽 코드
// ---------------------------------------------
function mgrPickDealOk(mgr, team, x) {
  const my = mgrMy(mgr);
  const g = mgrPickParse(x && x.pg);
  const t = mgrPickParse(x && x.pt);
  if (g && mgrPickOwner(mgr, g.orig, g.rd) !== my.name) return "우리가 가진 지명권이 아니에요.";
  if (t && mgrPickOwner(mgr, t.orig, t.rd) !== team.name) return `${mgrShort(team.name)}가 가진 지명권이 아니에요.`;
  if ((g || t) && mgrDraftOn(mgr) && mgr.season.off.dq) return "드래프트 진행 중에는 지명권을 못 옮겨요.";
  return "";
}

function mgrPickMove(mgr, team, x) {
  const my = mgrMy(mgr);
  const g = mgrPickParse(x && x.pg);
  const t = mgrPickParse(x && x.pt);
  const out = { give: [], get: [] };
  if (g) {
    mgrPickSet(mgr, g.orig, g.rd, team.name);
    out.give.push(`${mgrPickName(mgr, g)} 지명권`);
  }
  if (t) {
    mgrPickSet(mgr, t.orig, t.rd, my.name);
    out.get.push(`${mgrPickName(mgr, t)} 지명권`);
  }
  return out;
}

// 다른 구단이 가진 우리 원래 지명권 (알림·프런트 탭 한 줄)
function mgrPickSummary(mgr) {
  const my = mgrMy(mgr);
  if (!my) return "";
  const have = mgrPicksOf(mgr, my);
  const extra = have.filter((k) => k.orig !== my.name);
  const gone = [];
  for (let rd = 0; rd < MGR_DRAFT.pickRounds; rd++)
    if (mgrPickOwner(mgr, my.name, rd) !== my.name) gone.push(`${rd + 1}R→${mgrShort(mgrPickOwner(mgr, my.name, rd))}`);
  if (!extra.length && !gone.length) return "";
  return `📋 ${mgrPickYear(mgr) + 1} 드래프트 지명권:${extra.length ? ` 받아 온 것 ${extra.map((k) => `${k.rd + 1}R(${mgrShort(k.orig)})`).join(", ")}` : ""}${gone.length ? ` · 내준 것 ${gone.join(", ")}` : ""}`;
}
