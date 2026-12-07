// =============================================
// outfield.js : 외야 포지션 전환 훈련 + 실제 선수 외야 자리 맞추기 (v2.2)
// - 선수 상세에서 "중견수로 전환" 누르면 p.ofT = { to, prog }. 달마다 prog 쌓이고 다 차면 주 포지션 바뀜
//   1군에서 그 자리로 선발 출전 1 / 1군 다른 자리·벤치 0.5 / 2군 0.75 (퓨처스에서 그 자리 뜀). 겨울 마무리 캠프 1
//   중견수는 4달, 코너는 3달. 발(중견)·어깨(우익)가 모자라면 느림
// - 끝나면 예전 자리는 p.ofx 에 남아서 거의 안 깎이고 뜀 (실제로도 원래 자리는 계속 봄)
// - 전환 중엔 그 자리 수비 감점이 익힌 만큼 줄어듦 (roster.js mgrPosFit)
// - 예전 저장 (v2.2 전) 실제 선수는 능력치로 자리가 정해져 있어서 real-players.js 에 적힌 자리로 한 번 다시 맞춤 (mgr.ofReal)
// =============================================

const MGR_OF_TRAIN = { need: { "중견수": 4, "좌익수": 3, "우익수": 3 }, start: 1, bench: 0.5, farm: 0.75, winter: 1 };

// 다 익히는 데 걸리는 달 수
const mgrOfNeed = (p, pos) => MGR_OF_TRAIN.need[pos] || 3;

// 몸이 따라 주는 정도 (0.5~1): 중견수는 발, 우익수는 어깨
function mgrOfApt(p, pos) {
  if (pos === "중견수") return clamp((p.stats.speed - 30) / 25, 0.5, 1);
  if (pos === "우익수") return clamp((p.stats.arm - 30) / 25, 0.5, 1);
  return 1;
}

// 전환 훈련 시작·취소 (선수 상세 버튼)
function mgrOfTrainSet(mgr, id, to) {
  const my = mgrMy(mgr);
  const p = my && mgrFind(my, id);
  if (!p || p.pos !== "외야수") return;
  if (!to || to === p.of) delete p.ofT;
  else if (MGR_OF.includes(to)) p.ofT = { to, prog: 0, y: mgr.year };
}

// 한 칸 쌓음. 다 차면 바꾸고 알림 글 돌려줌
function mgrOfTick(p, add) {
  const t = p.ofT;
  t.prog = round(Math.min(mgrOfNeed(p, t.to), t.prog + add * mgrOfApt(p, t.to)), 2);
  if (t.prog < mgrOfNeed(p, t.to)) return "";
  const from = p.of;
  p.ofx = [...new Set([...(p.ofx || []), from])].filter((x) => x !== t.to);
  p.of = t.to;
  delete p.ofT;
  return `🔄 ${p.name} ${from} → ${t.to} 전환 완료. 이제 주 포지션이 ${t.to}예요 (${from}도 계속 볼 수 있어요)`;
}

// 달마다 (team-sim.js mgrPlayMonth). 내 구단만
function mgrOfTrainMonth(mgr, notes) {
  const my = mgrMy(mgr);
  if (!my) return;
  const slot = new Map(my.lineup.map((s) => [s.id, s.pos]));
  for (const p of my.players) {
    if (!p.ofT || p.pos !== "외야수") continue;
    if (p.il) continue; // 부상자 명단에 있으면 못 함 (군 복무 중인 선수는 team.army 라 여기 없음)
    const add = p.lv === 1 ? (slot.get(p.id) === p.ofT.to ? MGR_OF_TRAIN.start : MGR_OF_TRAIN.bench) : MGR_OF_TRAIN.farm;
    const done = mgrOfTick(p, add);
    if (done) notes.push(done);
  }
}

// 겨울 마무리 캠프 (offseason.js mgrEndOffseason)
function mgrOfTrainWinter(mgr) {
  const my = mgrMy(mgr);
  if (!my) return [];
  return my.players
    .filter((p) => p.ofT && p.pos === "외야수")
    .map((p) => mgrOfTick(p, MGR_OF_TRAIN.winter))
    .filter(Boolean);
}

// 선수 상세 한 줄 (내 외야수만)
function mgrOfTrainHtml(mgr, p) {
  if (p.pos !== "외야수" || !p.of) return "";
  const extra = (p.ofx || []).length ? ` · 예전 자리 ${p.ofx.join("·")}도 가능` : "";
  if (p.ofT) {
    const need = mgrOfNeed(p, p.ofT.to);
    const slow = mgrOfApt(p, p.ofT.to) < 1 ? (p.ofT.to === "중견수" ? " · 발이 느려서 더디게 익혀요" : " · 어깨가 약해서 더디게 익혀요") : "";
    return `<p class="small">🔄 ${p.of} → <b>${p.ofT.to}</b> 전환 훈련 중 ${round(p.ofT.prog, 1)}/${need}달${slow}${extra} <span class="mgr-btns"><button class="mini secondary" data-act="ofTrain" data-id="${p.id}" data-to="">그만두기</button></span></p>`;
  }
  const btns = MGR_OF.filter((x) => x !== p.of)
    .map((x) => `<button class="mini secondary" data-act="ofTrain" data-id="${p.id}" data-to="${x}">${x} 전환</button>`)
    .join("");
  return `<p class="small">🧤 주 포지션 ${p.of}${extra}. 다른 외야 자리 연습: <span class="mgr-btns">${btns}</span> <small>(그 자리로 1군 선발 나가면 빨리 익혀요. 중견수 4달 · 코너 3달)</small></p>`;
}

// 예전 저장의 실제 선수 외야 자리 → real-players.js 기준으로 (한 번만)
function mgrOfRealSync(mgr) {
  if (mgr.ofReal) return;
  mgr.ofReal = 1;
  const byName = new Map(
    realList("KBO")
      .filter((r) => MGR_OF.includes(r.pos))
      .map((r) => [r.name, r.pos]),
  );
  for (const t of mgrTeams(mgr))
    for (const p of t.players) {
      const pos = p.real && p.pos === "외야수" ? byName.get(p.name) : null;
      if (!pos || pos === p.of || p.ofT) continue;
      p.of = pos;
    }
}
