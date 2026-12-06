// =============================================
// coach.js : 코치진 (수석·타격·투수·배터리·트레이닝 코치, 2군 감독)
// team.coaches = { head, bat, pit, cat, fit, farm } 각 { name, age, abil, bio, y(온 해) }
// 능력 60이 리그 평균. 위아래로 컨디션·성장·부상 위험이 조금씩 달라짐 (모든 구단 같은 식)
// 비시즌엔 단장에게 영입 요청, 시즌 중엔 한 번 코치 개편(분위기 전환). 잘하는 코치는 다른 구단이 데려감
// =============================================

const MGR_COACH_ROLES = {
  head: { name: "수석코치", desc: "선수단 분위기와 경기 운영. 접전 승률에 조금" },
  bat: { name: "타격코치", desc: "1군 타자 컨디션, 젊은 타자 성장" },
  pit: { name: "투수코치", desc: "1군 투수 컨디션, 젊은 투수 성장" },
  cat: { name: "배터리코치", desc: "볼 배합과 포수 수비. 투수 전체에 조금, 포수 성장" },
  fit: { name: "트레이닝코치", desc: "부상 위험과 피로" },
  farm: { name: "2군 감독", desc: "퓨처스 선수 성장" },
};
const MGR_COACH_KEYS = Object.keys(MGR_COACH_ROLES);
const MGR_COACH = { winter: 2, poach: 70, retire: 67, pool: 8 };

// 능력 → 별 (스카우트 평가처럼 대충 보여 줌)
const mgrCoachStars = (c) => "★".repeat(clamp(Math.round((c.abil - 38) / 10), 1, 5));

// 새 코치 한 명. 은퇴한 이름난 선수(mgr.alumni)가 있으면 먼저 코치로 데려옴
function mgrCoachNew(mgr, role, mean) {
  const used = new Set();
  for (const t of Object.values(mgr.league.teams)) for (const c of Object.values(t.coaches || {})) used.add(c.name); // 리그 만드는 중엔 아직 없는 구단도 있음
  for (const c of mgr.coachPool || []) used.add(c.name);
  const abil = clamp(Math.round((mean || 59) + gauss() * 7), 40, 88);
  const al = (mgr.alumni || []).filter(
    (a) => !a.coach && !used.has(a.name) && mgr.year - a.y <= 12 && (role === "pit" ? !a.bat : role === "bat" ? a.bat : true),
  );
  if (al.length && Math.random() < 0.45) {
    const a = pick(al);
    a.coach = true;
    return {
      name: a.name,
      age: clamp(38 + (mgr.year - a.y), 38, 60),
      abil: clamp(abil + Math.round(a.war / 10), 40, 88),
      bio: `전 ${mgrShort(a.team)} ${a.pos} · 통산 WAR ${a.war}`,
      y: mgr.year,
    };
  }
  let name = mgrFreshName(mgr.used);
  if (used.has(name)) name = mgrFreshName(mgr.used);
  mgr.used[name] = 1;
  const bio = pick([
    "선수 출신 지도자",
    "2군 코치 오래 함",
    "일본 연수 다녀옴",
    "전력분석원 출신",
    "미국 마이너 코치 출신",
    "포수 출신",
    "투수 출신",
    "내야수 출신",
  ]);
  return { name, age: randomInt(40, 60), abil, bio, y: mgr.year };
}

function mgrCoachInit(mgr, team) {
  team.coaches = {};
  for (const k of MGR_COACH_KEYS) team.coaches[k] = mgrCoachNew(mgr, k);
}

// 코치 보정 세기: 능력 60 = 0, 80 = +1, 40 = -1
function mgrCoachK(team, role) {
  const c = team.coaches && team.coaches[role];
  return c ? (c.abil - 60) / 20 + mgrPhilFit(team, c) : 0; // philosophy.js: 육성 철학이 맞는 코치는 조금 더
}

// team-sim.js mgrMod 에 더하는 컨디션 보정
function mgrCoachMod(team, p) {
  if (p.bat) return mgrCoachK(team, "bat") * 0.8;
  return mgrCoachK(team, "pit") * 0.8 + mgrCoachK(team, "cat") * 0.35;
}
// develop.js 성장 배율 (2군은 2군 감독, 1군은 타격·투수 코치)
function mgrCoachGrow(team, p) {
  const k = p.lv === 2 ? mgrCoachK(team, "farm") : mgrCoachK(team, p.bat ? "bat" : "pit");
  return 1 + k * 0.12 + (p.pos === "포수" ? mgrCoachK(team, "cat") * 0.06 : 0);
}
// 부상 위험 배율
const mgrCoachSafe = (team) => clamp(1 - mgrCoachK(team, "fit") * 0.15, 0.75, 1.2);
// 승률 보정 (수석코치)
const mgrCoachWin = (team) => mgrCoachK(team, "head") * 0.004;

// ---------------------------------------------
// 시즌 중 코치 개편 (한 시즌 한 번). 타격·투수 코치를 2군으로 내리고 2군 코치를 올리는 식
// 진 팀이 하면 단장은 좋아하고, 잘나가는 팀이 하면 의아해함. 다음 달 그쪽 선수들 분위기 전환
// ---------------------------------------------
function mgrCoachShake(mgr, role, quiet) {
  const my = mgrMy(mgr);
  const S = mgr.season;
  if (!my || !my.coaches[role]) return { ok: false, text: "맡은 구단이 없어요." };
  if (!quiet) {
    if (mgr.phase !== "season" && mgr.phase !== "break") return { ok: false, text: "코치 개편은 시즌 중에만 할 수 있어요." };
    if (S.shake) return { ok: false, text: "올 시즌은 이미 코치진을 한 번 바꿨어요." };
  }
  const old = my.coaches[role];
  const fresh = mgrCoachNew(mgr, role, 57);
  my.coaches[role] = fresh;
  S.shake = { role, mi: S.played ? S.mi : S.mi - 1 }; // 다음에 치를 달에 효과
  if (quiet) return { ok: true, text: "" };
  const rank = mgrRank(mgr, my.name);
  mgr.trust = mgrClampStat(mgr.trust + (rank >= 6 ? 3 : -2));
  const grp = role === "bat" ? my.players.filter((p) => p.bat) : role === "pit" || role === "cat" ? my.players.filter((p) => !p.bat) : my.players;
  for (const p of grp) if (p.lv === 1) p.mood = mgrClampStat(p.mood - 2);
  const text = `${MGR_COACH_ROLES[role].name} ${mgrJ(old.name, "을")} 2군으로 보내고 ${mgrJ(fresh.name, "을")} 올렸어요. (${fresh.bio})${rank >= 6 ? " 단장은 책임지는 모습이라며 반겼어요." : " 잘나가는데 왜 바꾸냐는 말이 나와요."} 다음 달은 분위기 전환 효과가 있어요.`;
  mgrMail(mgr, `코치진 개편: ${MGR_COACH_ROLES[role].name} ${fresh.name}`, text, "front");
  return { ok: true, text };
}
// 개편한 쪽은 다음 한 달 컨디션 +1 (team-sim.js mgrMod)
function mgrShakeMod(mgr, team, p) {
  const s = mgr.season && mgr.season.shake;
  if (!s || team.name !== mgr.team || mgr.season.mi !== s.mi + 1) return 0;
  if (s.role === "both") return 1;
  if (s.role === "bat") return p.bat ? 1 : 0;
  if (s.role === "pit" || s.role === "cat") return p.bat ? 0 : 1;
  return 0.5;
}

// ---------------------------------------------
// 비시즌: 코치 나이·은퇴, 다른 구단 코치 교체, 우리 코치 빼 가기, 시장(후보 명단)
// mgrStartOffseason 에서 불림. 내 구단 소식 목록을 돌려줌
// ---------------------------------------------
function mgrCoachWinter(mgr) {
  const my = mgrMy(mgr);
  const lines = [];
  const final = (mgr.season && mgr.season.final) || MGR_KBO;
  for (const t of mgrTeams(mgr)) {
    if (!t.coaches) mgrCoachInit(mgr, t);
    const rank = final.indexOf(t.name) + 1;
    for (const k of MGR_COACH_KEYS) {
      const c = t.coaches[k];
      c.age++;
      if (c.age >= MGR_COACH.retire || (c.age >= 62 && Math.random() < 0.25)) {
        t.coaches[k] = mgrCoachNew(mgr, k);
        if (t === my) lines.push(`👋 ${MGR_COACH_ROLES[k].name} ${c.name} 은퇴. 후임은 ${t.coaches[k].name}`);
        continue;
      }
      if (t === my) continue;
      // 다른 구단: 성적 나쁘면 타격·투수 코치부터 바꿈
      const out = (rank >= 8 && (k === "bat" || k === "pit") ? 0.45 : 0.12) + (c.abil < 52 ? 0.2 : 0);
      if (Math.random() < out) t.coaches[k] = mgrCoachNew(mgr, k);
    }
  }
  // 우리 코치 빼 가기: 능력 좋은 코치는 다른 구단이 더 좋은 자리를 줌
  if (my) {
    for (const k of MGR_COACH_KEYS) {
      const c = my.coaches[k];
      if (c.abil < MGR_COACH.poach || Math.random() >= 0.18 + (c.abil - MGR_COACH.poach) * 0.02) continue;
      const to = pick(mgrTeams(mgr).filter((t) => t !== my));
      const role = k === "head" ? "head" : Math.random() < 0.5 ? "head" : k;
      to.coaches[role] = { ...c, y: mgr.year };
      my.coaches[k] = mgrCoachNew(mgr, k, 56);
      lines.push(
        `😢 ${MGR_COACH_ROLES[k].name} ${mgrJ(c.name, "이")} ${mgrShort(to.name)} ${MGR_COACH_ROLES[role].name}로 옮겼어요. 빈자리는 ${my.coaches[k].name} (${mgrCoachStars(my.coaches[k])})`,
      );
      mgrMail(mgr, `${c.name} 코치, ${mgrShort(to.name)}행`, `${mgrShort(to.name)}가 ${MGR_COACH_ROLES[role].name} 자리를 주고 데려갔어요.`, "news");
    }
  }
  // 시장: 이번 겨울 영입할 수 있는 코치 후보
  const pool = (mgr.coachPool || []).filter((c) => c.age < MGR_COACH.retire - 1 && mgr.year - c.y <= 2);
  while (pool.length < MGR_COACH.pool) {
    const role = pick(MGR_COACH_KEYS);
    pool.push({ ...mgrCoachNew(mgr, role, 62), role });
  }
  pool.sort((a, b) => b.abil - a.abil);
  mgr.coachPool = pool.slice(0, MGR_COACH.pool + 2);
  mgrPhilPool(mgr); // philosophy.js: 철학 맞는 후보 채움
  if (mgr.season && mgr.season.off) mgr.season.off.coach = MGR_COACH.winter;
  return lines;
}

// 다른 구단 새 감독: 우리 수석코치가 능력 좋으면 감독으로 빼 감 (offseason.js 감독 교체 때)
function mgrCoachToBoss(mgr, team) {
  const my = mgrMy(mgr);
  const c = my && my.coaches && my.coaches.head;
  if (!c || c.abil < 68 || Math.random() >= 0.35) return "";
  my.coaches.head = mgrCoachNew(mgr, "head", 57);
  mgrMail(
    mgr,
    `${c.name} 수석코치, ${mgrShort(team.name)} 감독으로`,
    `우리 수석코치가 ${team.name} 지휘봉을 잡았어요. 새 수석코치는 ${my.coaches.head.name}.`,
    "news",
  );
  return c.name;
}

// 비시즌 코치 영입 요청 (프런트 탭). 돌려주는 값: { ok, text }
function mgrCoachHire(mgr, idx) {
  const my = mgrMy(mgr);
  const O = mgr.season && mgr.season.off;
  if (!my || mgr.phase !== "offseason" || !O) return { ok: false, text: "코치 영입은 비시즌에만 할 수 있어요." };
  if (!O.coach) return { ok: false, text: "올겨울 코치 영입 요청을 다 썼어요." };
  const c = (mgr.coachPool || [])[idx];
  if (!c) return { ok: false, text: "없는 후보예요." };
  if (c.no) return { ok: false, text: "이미 무산된 후보예요." };
  O.coach--;
  const role = c.role;
  const old = my.coaches[role];
  // 비싼(능력 좋은) 코치일수록 단장이 망설임. 리빌딩 구단은 2군 감독엔 돈을 씀
  const fit = mgr.phil && mgrCoachSty(c) === mgr.phil ? 0.1 : 0; // philosophy.js: 철학이 맞으면 오고 싶어함
  const chance = clamp(0.95 - Math.max(0, c.abil - 62) * 0.03 + (mgr.trust - 50) / 120 + (my.gm === "rebuild" && role === "farm" ? 0.15 : 0) + fit, 0.2, 0.95);
  if (Math.random() >= chance) {
    c.no = true;
    return { ok: false, text: `단장: "${c.name} 코치는 몸값이 너무 셉니다. 지금 ${MGR_COACH_ROLES[role].name}로 가 봅시다."` };
  }
  mgr.coachPool.splice(idx, 1);
  my.coaches[role] = { name: c.name, age: c.age, abil: c.abil, bio: c.bio, y: mgr.year };
  if (c.sty) my.coaches[role].sty = c.sty;
  const text = `${MGR_COACH_ROLES[role].name}에 ${mgrJ(c.name, "을")} 앉혔어요 (${c.bio}). ${old.name} 코치는 팀을 떠났어요.`;
  mgrMail(mgr, `${MGR_COACH_ROLES[role].name} ${c.name} 선임`, text, "front");
  return { ok: true, text };
}
