// =============================================
// protest.js : 항의·퇴장·벤치클리어링 (경기 중 개입 live.js 경기 안에서만)
// - 판독 결과 원심 유지 → 항의 카드. KBO 규정상 비디오 판독 결과에 항의하면 바로 퇴장
// - 판독 대상 아닌 판정(보크·주루 방해) → 항의 카드. 세게 하면 퇴장될 수 있음
//   (볼·스트라이크는 2024년부터 ABS라 항의거리 아님. 체크스윙은 2025년 8월부터 판독 대상)
// - 우리 타자 몸에 맞는 공(빈볼 의심) → 벤치클리어링 카드 / 우리 투수가 맞히면 상대가 뛰쳐나옴
// - 항의·벤클로 분위기가 달아오르면 몇 타석 동안 우리 타자 집중력 ↑ (L.fire)
// - 경기 끝나면 KBO 상벌위원회 (제재금·출장정지), 감독 퇴장 횟수 mgr.season.ej, 3번 넘으면 감독 출장정지 (다음 달 개입 경기 없음)
// - 선수 징계는 dugout.js mgrBan (출장정지)과 같은 칸 p.ban 을 씀
// =============================================

const MGR_PRO = { call: 0.005, hbp: 0.1, fire: 6, fireHit: 1.08, fireK: 0.92, ejHard: 0.5, ejSoft: 0.05, brawl: 0.12, mgrBanAt: 3, max: 1 };
// call: 판정 시비가 날 확률 (주자 있을 때 타석마다) / hbp: 몸에 맞는 공 뒤 시비 확률 / fire: 달아오른 타석 수
// ejHard·ejSoft: 판독 대상 아닌 판정에 세게·약하게 항의하면 퇴장될 확률 / brawl: 벤클 중 주먹다짐 / mgrBanAt: 시즌 감독 퇴장 몇 번이면 출장정지 / max: 경기당 시비 수

const MGR_PRO_CALLS = [
  { k: "balk", off: "상대 투수 견제 동작이 보크 같은데 그냥 넘어갔어요", def: "우리 투수 견제에 보크 판정이 나와 주자가 한 베이스씩 갔어요" },
  { k: "obs", off: "주자가 3루 가다 수비수에 걸렸는데 주루 방해를 안 줬어요", def: "우리 수비수에게 주루 방해 판정, 주자가 한 베이스 더 갔어요" },
];

const mgrProMine = (L) => mgrLiveOff(L) === L[L.me];

// 감독이 출장정지 중인지 (team-sim.js: 그 달엔 개입 경기 없음)
const mgrProBanned = (mgr) => !!(mgr.season && mgr.season.mBan && mgr.season.mBan === mgr.season.mi);

// ---------------------------------------------
// 1. 시비 생기기 (live.js mgrLivePA 끝, mgrLiveReview 원심 유지 뒤)
// ---------------------------------------------
function mgrProRoll(L, ev, bat, txt) {
  if (L.end || L.pro || (L.proN || 0) >= MGR_PRO.max) return; // 판독 뒤 항의(rv)는 따로
  const mine = mgrProMine(L);
  if (ev === "bb" && txt === "몸에 맞는 공") {
    // 점수 차가 크거나 앞 타석 홈런 뒤면 빈볼 의심
    const diff = Math.abs(mgrLiveRuns(L.home) - mgrLiveRuns(L.away));
    const hrBefore = L.log.slice(-4).some((x) => /홈런/.test(x.t));
    if (Math.random() < MGR_PRO.hbp + (hrBefore ? 0.2 : 0) + (diff >= 5 ? 0.08 : 0))
      L.pro = { kind: mine ? "hbp" : "hbpD", id: bat.id, n: bat.n, hr: hrBefore };
    return;
  }
  if (L.b.some(Boolean) && Math.random() < MGR_PRO.call) {
    const c = pick(MGR_PRO_CALLS);
    L.pro = { kind: "call", k: c.k, t: mine ? c.off : c.def, def: !mine };
    if (!mine) {
      // 우리 수비 쪽 판정이면 주자가 이미 한 베이스씩 감 (번복되면 되돌리려고 전 상태 저장)
      const b = L.b;
      L.pro.prev = [...b];
      L.pro.run = !!b[2];
      if (b[2]) mgrLiveScore(L, null);
      L.b = [null, b[0], b[1]];
      L.log.push({ t: `⚠️ ${mgrLiveHalfName(L)} ${c.k === "balk" ? "보크" : "주루 방해"} 판정 (${mgrLiveNow(L)})`, i: 1 });
      if (L.end) L.pro = null; // 그걸로 경기가 끝났으면 항의할 틈도 없음
    }
  }
}

// 판독 원심 유지 뒤 (감독이 신청했을 때만)
function mgrProAfterReview(L, c) {
  if (L.pro || L.end) return;
  L.pro = { kind: "rv", n: c.n };
}

// 코치에게 맡겼거나 감독이 퇴장당한 뒤 생긴 시비: 코치가 조용히 넘김. 벤클은 선수들끼리 잠깐
function mgrProAuto(L) {
  const p = L.pro;
  L.pro = null;
  if (p.kind === "hbp" || p.kind === "hbpD") {
    L.log.push({ t: `😠 ${p.n} 몸에 맞는 공, 양 팀 선수들이 잠깐 모였다가 흩어졌어요`, i: 1 });
    L.fire = Math.max(L.fire || 0, 2);
  }
}

// ---------------------------------------------
// 2. 결정 카드
// ---------------------------------------------
function mgrProAsk(mgr, L) {
  const p = L.pro;
  L.proN = (L.proN || 0) + 1;
  const keep = L.log.slice(-4);
  let text = `<div class="mgr-live">${p3dLiveBgHtml(L)}${mgrLiveBoard(L)}`; // 홈구장 밤 경기 배경 (ui/park3d.js)
  if (keep.length) text += `<ul class="mgr-live-log">${keep.map((x) => `<li>${x.t}</li>`).join("")}</ul>`;
  L.log = [];
  let head;
  let body;
  let opts;
  if (p.kind === "rv") {
    head = "📺 판독 결과 원심 유지";
    body = `${p.n} 판정이 그대로예요. 더그아웃이 술렁여요. KBO 규정상 비디오 판독 결과에 항의하면 바로 퇴장이에요.`;
    opts = [
      { id: "pro_hard", label: "🗣️ 그래도 나가서 항의한다", detail: "바로 퇴장이에요. 대신 선수단이 달아올라요 (몇 타석 동안 타자 집중력 ↑)" },
      { id: "pro_no", label: "받아들인다", detail: "감정은 삼키고 경기에 집중해요" },
    ];
  } else if (p.kind === "call") {
    head = `⚠️ 판정 시비 · ${p.k === "balk" ? "보크" : "주루 방해"}`;
    body = `${p.t}. 판독 대상이 아닌 판정이라 심판 재량이에요.`;
    opts = [
      { id: "pro_hard", label: "🗣️ 더그아웃 박차고 나가 거세게 항의", detail: `판정은 거의 안 바뀌어요. 퇴장될 수도 있지만 선수단이 달아올라요` },
      { id: "pro_soft", label: "🙋 나가서 설명만 듣는다", detail: "4심 합의로 가끔 바로잡히기도 해요. 퇴장 걱정은 거의 없어요" },
      { id: "pro_no", label: "참는다", detail: "그냥 넘어가요" },
    ];
  } else if (p.kind === "hbp") {
    head = `😡 ${p.n} 몸에 맞는 공`;
    body = `${p.hr ? "앞 타석 홈런 뒤라 " : ""}고의 빈볼이 의심돼요. ${mgrJ(p.n, "이")} 마운드를 노려보고, 더그아웃이 들썩여요.`;
    opts = [
      { id: "bc_go", label: "🔥 다 같이 뛰어나간다 (벤치클리어링)", detail: "선수단이 뭉치고 팬들은 열광해요. 몸싸움이 나면 퇴장·출장정지가 나올 수 있어요" },
      { id: "bc_hold", label: "✋ 선수들을 말린다", detail: "기강은 지키지만 맞은 선수는 서운해해요" },
      { id: "bc_pay", label: "🎯 다음 이닝에 갚아 준다 (보복구 사인)", detail: "우리 투수가 퇴장되고 KBO 징계가 나와요. 기사도 나요" },
    ];
  } else {
    head = `😡 우리 투수 공에 ${p.n} 맞음`;
    body = `상대 타자가 마운드 쪽으로 걸어 나오고, 상대 더그아웃이 쏟아져 나와요.`;
    opts = [
      { id: "bc_go", label: "🔥 우리도 나간다 (벤치클리어링)", detail: "동료를 지켜요. 몸싸움이 나면 징계가 나올 수 있어요" },
      { id: "bc_hold", label: "🙇 투수에게 모자 벗고 사과하라고 한다", detail: "불은 꺼지지만 우리 선수들은 기가 죽어요" },
    ];
  }
  text += `<p class="mgr-live-now"><b>${head}</b> · ${mgrLiveHalfName(L)}</p><p>${body}</p></div>`;
  mgrAsk(mgr, "live", L.title, text, opts, { L, kind: "pro" });
}

// ---------------------------------------------
// 3. 고른 대로
// ---------------------------------------------
function mgrProEject(L, why) {
  L.out = true;
  L.auto = true;
  L.ej = (L.ej || 0) + 1;
  L.ops.push(`${mgrLiveHalfName(L)} 감독 퇴장`);
  L.log.push({ t: `🟥 감독 퇴장 (${why}). 남은 경기는 수석코치가 맡아요`, i: 1 });
}

// 우리 선수 한 명 퇴장: 대신 벤치 선수가 들어감
function mgrProSendOff(L, side, id) {
  const s = L[side];
  const at = s.lu.findIndex((b) => b.id === id);
  if (at < 0) return null;
  const out = s.lu[at];
  if (s.bench.length) s.lu[at] = s.bench.shift();
  for (const i of [0, 1, 2]) if (L.b[i] && L.b[i].id === id) L.b[i] = { id: s.lu[at].id, n: s.lu[at].n, sp: s.lu[at].sp };
  return out;
}

function mgrProApply(L, opt) {
  const p = L.pro;
  L.pro = null;
  if (!p) return;
  const head = mgrLiveHalfName(L);
  const note = (t) => {
    L.ops.push(`${head} ${t}`);
    L.log.push({ t: `🗣️ ${t}`, i: 1 });
  };
  if (!L.disc) L.disc = [];
  if (p.kind === "rv" || p.kind === "call") {
    if (opt === "pro_no") return note("판정을 받아들임");
    L.fire = Math.max(L.fire || 0, opt === "pro_hard" ? MGR_PRO.fire : 2);
    L.fxAll = (L.fxAll || 0) + (opt === "pro_hard" ? 2 : 1);
    if (p.kind === "rv") return mgrProEject(L, "판독 결과 항의");
    // 판정 번복은 드묾. 주루 방해·보크 놓친 건 가끔 4심 합의로 바로잡힘
    if (Math.random() < (opt === "pro_soft" ? 0.15 : 0.06)) {
      note("4심 합의 끝에 판정 번복!");
      if (p.def && p.prev) {
        L.b = p.prev;
        const s = mgrLiveOff(L);
        if (p.run && s.line[L.inn - 1] > 0) s.line[L.inn - 1]--;
      }
      return;
    }
    if (Math.random() < (opt === "pro_hard" ? MGR_PRO.ejHard : MGR_PRO.ejSoft)) return mgrProEject(L, "판정 항의");
    return note(opt === "pro_hard" ? "거센 항의, 판정은 그대로지만 선수들이 달아올랐어요" : "설명을 듣고 들어옴");
  }
  // 벤치클리어링
  const mine = L[L.me];
  const oppS = L.me === "home" ? L.away : L.home;
  if (opt === "bc_hold") {
    if (p.kind === "hbp") L.fx.push({ id: p.id, mood: -3 });
    else L.fxAll = (L.fxAll || 0) - 1;
    L.disc.push({ k: "hold" });
    return note(p.kind === "hbp" ? "선수들을 말림" : "투수가 모자 벗고 사과");
  }
  if (opt === "bc_go") {
    L.fire = Math.max(L.fire || 0, MGR_PRO.fire + 2);
    L.fxAll = (L.fxAll || 0) + 3;
    L.log.push({ t: `🔥 ${head} 벤치클리어링! 양 팀 선수단이 그라운드로 쏟아져 나왔어요`, i: 1 });
    L.ops.push(`${head} 벤치클리어링`);
    const d = { k: "bc", who: [] };
    if (Math.random() < MGR_PRO.brawl) {
      // 몸싸움: 우리 쪽 한 명, 상대 쪽 한 명 퇴장
      const cand = mine.lu.filter((b) => b.id !== p.id);
      const b = pick(cand.length ? cand : mine.lu);
      const out = mgrProSendOff(L, L.me, b.id);
      if (out) {
        d.who.push({ id: out.id, n: out.n });
        L.log.push({ t: `🟥 몸싸움으로 ${out.n} 퇴장 (상대 선수도 함께)`, i: 1 });
      }
      const ob = pick(oppS.lu);
      mgrProSendOff(L, L.me === "home" ? "away" : "home", ob.id);
    } else L.log.push({ t: "잠깐의 신경전 끝에 별다른 충돌 없이 정리됐어요", i: 0 });
    L.disc.push(d);
    return;
  }
  if (opt === "bc_pay") {
    L.pay = true;
    L.fxAll = (L.fxAll || 0) + 1;
    return note("보복을 예고함");
  }
}

// 다음 우리 수비 이닝 첫 타자에게 보복구 (live.js mgrLiveEndHalf 뒤)
function mgrProPayback(L) {
  if (!L.pay || L.end || mgrProMine(L)) return;
  L.pay = false;
  const off = mgrLiveOff(L);
  const def = mgrLiveDef(L);
  const bat = off.lu[off.bi % off.lu.length];
  off.bi++;
  const b = L.b;
  b[0] = { id: bat.id, n: bat.n, sp: bat.sp };
  const pit = def.pit;
  L.log.push({ t: `🎯 ${mgrLiveHalfName(L)} ${pit.n}의 초구가 ${bat.n} 등에 꽂혔어요. 주심이 바로 퇴장을 선언해요`, i: 1 });
  L.disc.push({ k: "pay", id: pit.id, n: pit.n });
  L.ops.push(`${mgrLiveHalfName(L)} 보복구 → ${pit.n} 퇴장`);
  mgrLiveSwap(L, def, mgrLivePenPick(L, def));
}

// ---------------------------------------------
// 4. 경기 뒤: KBO 상벌위원회, 감독 퇴장 누적, 신문
// ---------------------------------------------
function mgrProFinish(mgr, L, my) {
  const out = [];
  const S = mgr.season;
  if (L.fxAll && my) for (const q of my.players) if (q.lv === 1) q.mood = mgrClampStat(q.mood + L.fxAll);
  if (L.ej) {
    S.ej = (S.ej || 0) + 1;
    mgr.ejAll = (mgr.ejAll || 0) + 1;
    mgr.fans = mgrClampStat(mgr.fans + 1);
    mgr.trust = mgrClampStat(mgr.trust - 1);
    let t = `감독 퇴장 (시즌 ${S.ej}번째). KBO 제재금 50만 원.`;
    if (S.ej >= MGR_PRO.mgrBanAt && S.mBan === undefined) {
      S.mBan = S.mi + 1; // 다음 달 개입 경기 없음 (수석코치 대행)
      mgr.trust = mgrClampStat(mgr.trust - 3);
      t += ` 퇴장이 쌓여 KBO 상벌위원회가 감독 출장정지 처분을 내렸어요. 다음 달 개입 경기는 수석코치가 지휘해요.`;
    }
    out.push(t);
  }
  for (const d of L.disc || []) {
    if (d.k === "bc") {
      mgr.fans = mgrClampStat(mgr.fans + 2);
      mgr.trust = mgrClampStat(mgr.trust - 1);
      let t = "벤치클리어링: KBO가 양 구단에 제재금 500만 원씩.";
      for (const w of d.who) {
        const p = my && mgrFind(my, w.id);
        if (p) {
          mgrBan(p, 1); // dugout.js: 출장정지
          t += ` 몸싸움한 ${mgrJ(p.name, "은")} 10경기 출장정지 (구단 방침으로 이달 끝까지 2군).`;
        }
      }
      out.push(t);
      if (d.who.length && my) mgrFixLineup(my); // 빠진 선수 자리 채움 (dugout.js 징계와 같게)
      mgrPaperAdd(mgr, {
        tag: "벤치클리어링",
        head: `${mgrShort(L.home.k)}-${mgrShort(L.away.k)} 벤치클리어링`,
        sub: d.who.length ? `몸싸움 끝에 퇴장자 발생. 상벌위 징계 불가피` : "빈볼 시비에 양 팀 선수단 쏟아져 나와",
        photo: "그라운드에 뒤엉킨 양 팀 선수들",
        items: [{ h: "KBO", b: "양 구단 제재금 500만 원" }],
      });
    } else if (d.k === "pay") {
      const p = my && mgrFind(my, d.id);
      mgr.trust = mgrClampStat(mgr.trust - 3);
      mgr.fans = mgrClampStat(mgr.fans - 1);
      if (p) {
        p.fat = clamp((p.fat || 0) + 30, 0, 100); // 출장정지 5경기 = 선발 한 번 거름
        p.mood = mgrClampStat(p.mood - 2);
      }
      out.push(
        `보복구: KBO 상벌위원회가 ${d.n}에게 5경기 출장정지·제재금 200만 원, 감독에게 제재금 100만 원을 매겼어요. "스포츠맨십에 어긋난다"는 기사가 나왔어요.`,
      );
      mgrPaperAdd(mgr, {
        tag: "징계",
        head: `${mgrShort(mgr.team)} ${d.n}, 보복구 퇴장·5경기 출장정지`,
        sub: "빈볼에 빈볼로 맞선 감독에게도 제재금",
        photo: `퇴장 선언에 마운드를 내려오는 ${d.n}`,
        items: [{ h: "KBO 상벌위", b: "출장정지 5경기 · 제재금 200만 원" }],
      });
    } else if (d.k === "hold") mgr.trust = mgrClampStat(mgr.trust + 1);
  }
  if (out.length) mgrMail(mgr, "[KBO] 상벌위원회 결과", out.join(" "), "news");
  return out;
}
