// =============================================
// park3d.js : KBO 9개 홈구장 3D (three.js, 모델 파일 없이 코드로만)
// - 쓰는 곳: 프런트 탭 홈구장(드래그로 돌려 봄) · 경기 중 개입 배경 · 비디오 판독 리플레이 배경
// - three.js 는 처음 쓸 때 CDN 에서 불러옴 (index.html 더블클릭도 됨). 못 불러오면 도트 구장(pixel-park.js) 그대로
// - 그리는 곳은 렌더러 하나(WebGL 컨텍스트 하나)를 같이 쓰고, 결과를 각 화면의 2D 캔버스로 복사
// - 구장마다 다른 건 P3D_PARKS 숫자와 build 함수뿐. 펜스·그라운드·관중석·지붕·조명탑·주변 건물은 공통 함수로 만듦
// - 좌표: 홈플레이트 (0,0,0), 중견수 쪽 -Z, 1루(우익수) 쪽 +X, 1 = 1m
// - 관중석 각도 φ: 2루 근처 C 를 중심으로 0° = 홈플레이트 뒤, +90° = 1루 쪽, 180° = 중견수 뒤
// - 난수 대신 avHash 씨앗 (매번 같은 그림)
// =============================================

const P3D = {
  ver: "0.186.0",
  C: { x: 0, z: -40 }, // 관중석 각도 중심
  base: 27.43 / Math.SQRT2, // 홈~1루 거리를 x·z 로 나눈 값
  maxWorlds: 3, // 만들어 둔 구장 몇 개까지 들고 있을지 (GPU 메모리)
  maxShots: 24,
};
// 직접 승부 카메라 (v2.2, clutch-play.js 가 같은 숫자로 선수·존 자리를 계산함). p 카메라 / t 보는 곳 / fov 세로 화각
// - cpb: 타석 = 포수 뒤 시점 (MLB The Show·컴프야 타격 시점). 홈 뒤 4.6m, 눈높이 1.55m 에서 마운드를 봄
// - cpp: 마운드 = 중계 시점 (KBO 중계 센터 카메라). 중견수 쪽 높은 곳에서 망원으로 투수 등 너머 홈을 봄
// - cpw: 맞은 뒤 타구 따라가는 넓은 화면 (중계가 타구 나면 홈 뒤 높은 카메라로 바꾸는 것처럼)
const P3D_CP = {
  cpb: { p: [0, 1.55, 4.6], t: [0, 1.0, -18.4], fov: 32 },
  cpp: { p: [1.0, 7.5, -62], t: [0, 0.9, 0], fov: 7 },
  cpw: { p: [0, 24, 46], t: [0, 0, -62], fov: 52 }, // 맞은 뒤 타구 카메라: 홈 뒤 높이서 그라운드 전체
};
const P3D_SRC = `https://cdn.jsdelivr.net/npm/three@${P3D.ver}/build/three.module.min.js`;

// 구장 숫자. fence: [좌, 좌중, 중, 우중, 우] 펜스 거리(m) / fh: 펜스 높이 / fc: 펜스 색
// back: 홈 뒤 백스톱 거리 / side: 파울 지역 폭 / foot: 바깥 외벽 모양 / poly: 펜스가 꺾인 직선 (팔각)
// cam: 프런트 탭 첫 시점 (yaw 0 = 홈 뒤, + 는 1루 쪽에서 봄)
const P3D_PARKS = {
  jamsil: {
    fence: [100, 113, 125, 113, 100],
    fh: 2.6,
    fc: "#245c44",
    back: 20,
    side: 14,
    foot: { k: "ellipse", cz: -46, rx: 136, rz: 124 },
    band: "#dcdedf",
    cam: { yaw: -32, pitch: 24, dist: 330 },
    seats: ["#d8673a", "#3d6fb0", "#4f8f5b"],
    live: { p: [0, 25, 46], t: [0, 9, -80], fov: 50 }, // 지붕 링 바로 아래: 외야 큰 스탠드 + 링 위 조명탑
    build: p3dJamsil,
  },
  gocheok: {
    fence: [99, 112, 122, 112, 99],
    fh: 3.8,
    fc: "#22386e",
    back: 19,
    side: 13,
    foot: { k: "ellipse", cz: -46, rx: 124, rz: 117 },
    band: "#c9ced4",
    turf: 1,
    cam: { yaw: 22, pitch: 22, dist: 300 },
    seats: ["#8c2b3a", "#7d838c", "#5d6470"],
    live: { p: [0, 14, 38], t: [0, 15, -80], fov: 52 }, // 낮게 올려다봄: 돔 천장 + 채광창
    build: p3dGocheok,
  },
  incheon: {
    fence: [95, 107, 120, 107, 95],
    fh: 2.4,
    fc: "#1f4d3a",
    back: 19,
    side: 13,
    foot: { k: "ellipse", cz: -44, rx: 124, rz: 114 },
    band: "#dcd8cf",
    cam: { yaw: -34, pitch: 22, dist: 400 },
    seats: ["#3f8a5c", "#c8323b", "#2f6e4a"],
    live: { p: [-26, 20, 42], t: [6, 10, -90], fov: 48 }, // 3루 쪽: 빅보드 + 좌측 그린존
    build: p3dIncheon,
  },
  suwon: {
    fence: [98, 110, 120, 110, 98],
    fh: 4,
    fc: "#25272b",
    back: 19,
    side: 13,
    band: "#2a2b2f",
    cam: { yaw: 26, pitch: 27, dist: 320 },
    seats: ["#c9343a", "#b02a31", "#3a3c41"],
    live: { p: [9, 24, 50], t: [-4, 9, -80], fov: 47 }, // 1루 쪽: 외야 너머 아파트 숲
    build: p3dSuwon,
  },
  daejeon: {
    fence: [99, 111, 122, 105, 95],
    fh: 2.6,
    fhAt: (th) => (th > 16 ? 8 : 2.6), // 오른쪽 몬스터월 8m
    fc: "#1f2a3a",
    mc: "#1f5a3b",
    back: 18,
    side: 13,
    foot: { k: "ellipse", cz: -42, rx: 118, rz: 110 },
    band: "#e6e6e3",
    cam: { yaw: 34, pitch: 24, dist: 320 },
    seats: ["#e5702a", "#2a3f63", "#e5702a"],
    live: { p: [-15, 22, 47], t: [16, 5, -80], fov: 47 }, // 3루 쪽: 우측 몬스터월 정면
    build: p3dDaejeon,
  },
  daegu: {
    fence: [99.5, 107, 122.5, 107, 99.5],
    poly: 1,
    fh: 3.2,
    fc: "#0b3d7a",
    back: 20,
    side: 14,
    foot: { k: "ngon", n: 8, cz: -48, r: 136, rot: 22.5 },
    band: "#efeee9",
    cam: { yaw: -22, pitch: 25, dist: 320 },
    seats: ["#2f64b4", "#4c86cf", "#2f64b4"],
    live: { p: [0, 32, 58], t: [0, 9, -70], fov: 50 }, // 높이서: 팔각 스탠드 각진 모서리
    build: p3dDaegu,
  },
  changwon: {
    fence: [101, 113, 122, 113, 100],
    fh: 3.3,
    fc: "#1d3a5f",
    back: 19,
    side: 13,
    foot: { k: "ellipse", cz: -40, rx: 114, rz: 106 },
    band: "#e8ebee",
    cam: { yaw: 14, pitch: 19, dist: 330 },
    seats: ["#2c4f83", "#4677b0", "#2c4f83"],
    live: { p: [0, 14, 42], t: [0, 12, -80], fov: 48 }, // 낮게: 트인 외야 + 뒷산
    build: p3dChangwon,
  },
  sajik: {
    fence: [95.8, 108, 120.5, 108, 95.8],
    fh: 6,
    fc: "#1c3f69",
    back: 20,
    side: 14,
    foot: { k: "ellipse", cz: -46, rx: 130, rz: 118 },
    band: "#c9c3b7",
    cam: { yaw: 28, pitch: 22, dist: 360 },
    seats: ["#3f6fa8", "#d06b3a", "#4f8d63"],
    live: { p: [18, 22, 48], t: [-10, 9, -80], fov: 48 }, // 1루 쪽: 6m 성벽 펜스 + 철탑
    build: p3dSajik,
  },
  gwangju: {
    fence: [99, 111, 121, 111, 99],
    fh: 3,
    fc: "#1c2633",
    back: 20,
    side: 14,
    foot: { k: "ellipse", cz: -44, rx: 126, rz: 115 },
    band: "#efeee9",
    cam: { yaw: -26, pitch: 24, dist: 320 },
    seats: ["#d0353f", "#b72a33", "#d0353f"],
    live: { p: [14, 24, 48], t: [-8, 9, -80], fov: 49 }, // 1루 쪽 높이서: 흰 지붕 링 + 상부 콘코스
    build: p3dGwangju,
  },
};

let p3dLib = null; // Promise<THREE | null>
let p3dGL = null; // { T, r }
const p3dWorlds = new Map(); // team -> world
const p3dShots = new Map(); // 찍어 둔 그림
const p3dOrbits = {}; // team -> { yaw, pitch } 프런트 탭 돌린 각도 (화면 다시 그려도 유지)

// =============================================
// 불러오기 · 렌더러
// =============================================
function p3dLoad() {
  if (!p3dLib)
    p3dLib = import(P3D_SRC).catch((e) => {
      console.warn("three.js 불러오기 실패 → 도트 구장으로 (park3d.js)", e);
      return null;
    });
  return p3dLib;
}

function p3dHas(team) {
  return !!P3D_PARKS[parkKind(team, "KBO")];
}

function p3dRenderer(T) {
  if (p3dGL) return p3dGL;
  let r;
  try {
    r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  } catch (e) {
    console.warn("WebGL 없음 → 도트 구장으로 (park3d.js)", e);
    return null;
  }
  r.setPixelRatio(1); // 크기는 그릴 캔버스 픽셀 그대로 받음
  r.toneMapping = T.NeutralToneMapping; // 흰 외벽·팀 색이 회색으로 죽지 않게
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  r.domElement.addEventListener("webglcontextlost", () => {
    p3dGL = null;
    p3dWorlds.clear();
  });
  p3dGL = { T, r };
  return p3dGL;
}

// =============================================
// 2D 도우미 (x, z 평면)
// =============================================
const p3dDir = (deg) => {
  const a = (deg * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
};

// 반직선 (cx,cz)+t(dx,dz) 이 다각형과 처음 만나는 곳. 다각형 점: { x, z, tag } (tag 는 그 점에서 다음 점으로 가는 변)
function p3dRay(cx, cz, dx, dz, poly) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const ex = q.x - p.x;
    const ez = q.z - p.z;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((p.x - cx) * ez - (p.z - cz) * ex) / den;
    const s = ((p.x - cx) * dz - (p.z - cz) * dx) / den;
    if (t > 0 && s >= 0 && s <= 1 && (!best || t < best.t)) best = { t, tag: p.tag, x: cx + dx * t, z: cz + dz * t };
  }
  return best;
}

// 펜스 점들 (좌측 폴 → 우측 폴). 홈 기준 θ: -45° 좌 ~ +45° 우
function p3dFencePts(T, P) {
  const anchors = P.fence.map((r, i) => {
    const th = ((-45 + i * 22.5) * Math.PI) / 180;
    return new T.Vector3(Math.sin(th) * r, 0, -Math.cos(th) * r);
  });
  let pts;
  if (P.poly) {
    pts = [];
    for (let i = 0; i < 4; i++) for (let k = 0; k < 12; k++) pts.push(anchors[i].clone().lerp(anchors[i + 1], k / 12));
    pts.push(anchors[4]);
  } else pts = new T.CatmullRomCurve3(anchors, false, "centripetal").getPoints(96);
  return pts.map((v) => ({ x: v.x, z: v.z }));
}

// 그라운드 경계 다각형: 펜스(f) + 파울 담장(w) + 백스톱 곡선
function p3dFieldPoly(T, P) {
  const F = p3dFencePts(T, P).map((p) => ({ ...p, tag: "f" }));
  const s2 = Math.SQRT1_2;
  const lf = F[0];
  const rf = F[F.length - 1];
  const side = P.side;
  const out = [...F];
  out[out.length - 1] = { ...rf, tag: "w" };
  out.push({ x: rf.x + s2 * side, z: rf.z + s2 * side, tag: "w" });
  out.push({ x: s2 * side + s2 * 12, z: s2 * side - s2 * 12, tag: "w" });
  for (let b = 45; b <= 135; b += 5) {
    const a = (b * Math.PI) / 180;
    out.push({ x: Math.cos(a) * P.back, z: Math.sin(a) * P.back, tag: "w" });
  }
  out.push({ x: -s2 * side - s2 * 12, z: s2 * side - s2 * 12, tag: "w" });
  out.push({ x: lf.x - s2 * side, z: lf.z + s2 * side, tag: "w" });
  return out;
}

function p3dFootPoly(f) {
  if (!f) return null;
  const pts = [];
  if (f.k === "ngon") {
    for (let i = 0; i < f.n; i++) {
      const a = ((i * 360) / f.n + (f.rot || 0)) * (Math.PI / 180);
      pts.push({ x: Math.sin(a) * f.r, z: (f.cz || 0) + Math.cos(a) * f.r });
    }
  } else
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push({ x: Math.sin(a) * f.rx, z: (f.cz || 0) + Math.cos(a) * f.rz });
    }
  return pts;
}

// =============================================
// 메시 버퍼 (같은 재질끼리 한 메시로 → 그리기 호출 수 줄임)
// =============================================
const p3dBuf = () => ({ p: [], c: [], u: [], i: [] });

// 면이 보는 쪽 정하기: 그림자 normalBias 가 면 뒤로 밀리면 밝은 면이 통째로 그늘져서, 보여야 할 쪽으로 감기 방향을 맞춤
const p3dFlip = (a, b, c, pref) => {
  if (!pref) return false;
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  return nx * pref[0] + ny * pref[1] + nz * pref[2] < 0;
};

// 두 줄 A, B 사이 띠. uvs: [[uA, vA, uB, vB], ...] / pref: 보이는 쪽 방향 [x,y,z] (첫 칸 기준)
function p3dStrip(B, A, Bb, col, uvs, pref) {
  const base = B.p.length / 3;
  const mid = Math.floor((A.length - 1) / 2);
  const flip = A.length > 1 && p3dFlip(A[mid], A[mid + 1], Bb[mid], typeof pref === "function" ? pref(mid) : pref);
  for (let k = 0; k < A.length; k++) {
    B.p.push(A[k][0], A[k][1], A[k][2], Bb[k][0], Bb[k][1], Bb[k][2]);
    B.c.push(col.r, col.g, col.b, col.r, col.g, col.b);
    if (uvs) B.u.push(uvs[k][0], uvs[k][1], uvs[k][2], uvs[k][3]);
    else B.u.push(0, 0, 0, 0);
  }
  for (let k = 0; k < A.length - 1; k++) {
    const a = base + 2 * k;
    if (flip) B.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else B.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
}

function p3dTris(B, pts, tris, col, pref) {
  const base = B.p.length / 3;
  const t0 = tris[0];
  const flip = t0 && p3dFlip(pts[t0[0]], pts[t0[1]], pts[t0[2]], pref);
  for (const p of pts) {
    B.p.push(p[0], p[1], p[2]);
    B.c.push(col.r, col.g, col.b);
    B.u.push(0, 0);
  }
  for (const t of tris) if (flip) B.i.push(base + t[0], base + t[2], base + t[1]);
  else B.i.push(base + t[0], base + t[1], base + t[2]);
}

function p3dQuad(B, a, b, c, d, col, pref) {
  p3dTris(B, [a, b, c, d], [
    [0, 1, 2],
    [0, 2, 3],
  ], col, pref);
}

function p3dMesh(T, B, mat) {
  if (!B.i.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(B.p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(B.c, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(B.u, 2));
  g.setIndex(B.i);
  g.computeVertexNormals();
  const m = new T.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// =============================================
// 캔버스 텍스처
// =============================================
function p3dCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function p3dTex(T, canvas, repeat) {
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 8;
  return t;
}

// 관중석: 좌석 줄 + 관중 점 (팀 색). 1장 = 7m x 3.2m (4줄)
function p3dSeatTex(T, uni, rng, cols) {
  const c = p3dCanvas(256, 128);
  const g = c.getContext("2d");
  g.fillStyle = "#3a3f49";
  g.fillRect(0, 0, 256, 128);
  const seatCols = cols || [avMix(uni.j, "#9aa3b2", 0.45), avMix(uni.j, "#5b6577", 0.25), "#8f98a8"];
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    g.fillStyle = "#2a2e36";
    g.fillRect(0, y, 256, 6); // 통로 그림자
    for (let x = 0; x < 256; x += 8) {
      g.fillStyle = seatCols[(row + (x >> 6)) % seatCols.length];
      g.fillRect(x + 1, y + 8, 6, 18);
      if (rng() < 0.62) {
        // 관중
        const shirt = rng() < 0.45 ? uni.j : rng() < 0.5 ? uni.t : ["#f2f2f2", "#2b2b2b", "#c9c9c9"][Math.floor(rng() * 3)];
        g.fillStyle = shirt;
        g.fillRect(x + 1, y + 12, 6, 12);
        g.fillStyle = ["#f1c9a5", "#d9a77f", "#2a2420"][Math.floor(rng() * 3)];
        g.fillRect(x + 2, y + 6, 4, 5);
      }
    }
  }
  return p3dTex(T, c, [1, 1]);
}

// 조명탑 램프 (밤엔 밝게)
function p3dLampTex(T) {
  const c = p3dCanvas(128, 64);
  const g = c.getContext("2d");
  g.fillStyle = "#101318";
  g.fillRect(0, 0, 128, 64);
  for (let y = 6; y < 64; y += 13)
    for (let x = 6; x < 128; x += 13) {
      const r = g.createRadialGradient(x + 4, y + 4, 0, x + 4, y + 4, 6);
      r.addColorStop(0, "#ffffff");
      r.addColorStop(0.5, "#fff1c8");
      r.addColorStop(1, "#4a4232");
      g.fillStyle = r;
      g.fillRect(x - 2, y - 2, 12, 12);
    }
  return p3dTex(T, c);
}

// 태양광 패널
function p3dSolarTex(T) {
  const c = p3dCanvas(128, 128);
  const g = c.getContext("2d");
  g.fillStyle = "#dfe3e8";
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 2; x++) {
      g.fillStyle = "#1b2d52";
      g.fillRect(x * 64 + 2, y * 32 + 2, 60, 28);
      g.strokeStyle = "#3d5a8c";
      g.lineWidth = 1;
      for (let k = 1; k < 6; k++) {
        g.beginPath();
        g.moveTo(x * 64 + 2 + k * 10, y * 32 + 2);
        g.lineTo(x * 64 + 2 + k * 10, y * 32 + 30);
        g.stroke();
      }
    }
  return p3dTex(T, c, [1, 1]);
}

// 건물 창문. 낮: map (창 어둡게) / 밤: emissive (켜진 창)
function p3dWinTex(T, rng, base) {
  const day = p3dCanvas(64, 128);
  const night = p3dCanvas(64, 128);
  const d = day.getContext("2d");
  const n = night.getContext("2d");
  d.fillStyle = base;
  d.fillRect(0, 0, 64, 128);
  n.fillStyle = "#000000";
  n.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 16)
    for (let x = 4; x < 64; x += 16) {
      d.fillStyle = avShade(base, -0.45);
      d.fillRect(x, y, 10, 8);
      if (rng() < 0.55) {
        n.fillStyle = rng() < 0.7 ? "#ffd99a" : "#cfe3ff";
        n.fillRect(x, y, 10, 8);
      }
    }
  return { map: p3dTex(T, day), glow: p3dTex(T, night) };
}

// 그라운드 한 장: 잔디 무늬, 내야 흙, 워닝 트랙, 라인, 베이스
function p3dFieldTex(T, P, poly) {
  const S = 2048;
  const span = 200; // x -100~100, z -170~30
  const k = S / span;
  const X = (x) => (x + 100) * k;
  const Z = (z) => (z + 170) * k;
  const c = p3dCanvas(S, S);
  const g = c.getContext("2d");
  const turf = P.turf;
  const grass = turf ? "#2f8a49" : "#3b8c43";
  g.fillStyle = grass;
  g.fillRect(0, 0, S, S);
  // 잔디 깎은 무늬 (대각선 바둑판)
  g.save();
  g.translate(X(0), Z(0));
  g.rotate(Math.PI / 4);
  const band = 5.5 * k;
  for (let i = -40; i < 40; i++)
    for (let j = -40; j < 40; j++)
      if ((i + j) % 2 === 0) {
        g.fillStyle = turf ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.05)";
        g.fillRect(i * band, j * band, band, band);
      }
  g.restore();
  // 워닝 트랙 (펜스 따라)
  const fence = poly.filter((p) => p.tag === "f");
  g.strokeStyle = "#8a5a3c";
  g.lineWidth = 9 * k;
  g.lineJoin = "round";
  g.beginPath();
  fence.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))));
  g.stroke();
  // 내야 흙: 투수판 기준 29m 부채꼴
  const dirt = "#b27a4c";
  g.fillStyle = dirt;
  g.beginPath();
  g.moveTo(X(0), Z(0));
  const rub = { x: 0, z: -18.44 };
  for (let a = -48; a <= 48; a += 2) {
    const t = (a * Math.PI) / 180;
    g.lineTo(X(rub.x + Math.sin(t) * 29), Z(rub.z - Math.cos(t) * 29));
  }
  g.closePath();
  g.fill();
  // 내야 잔디 (베이스 사이)
  const b = P3D.base;
  const sq = (s) => [
    [0, -b * (1 - s)],
    [b * s, -b],
    [0, -b * (1 + s)],
    [-b * s, -b],
  ];
  g.fillStyle = grass;
  g.beginPath();
  sq(0.8).forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
  g.closePath();
  g.fill();
  const circle = (x, z, r, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(X(x), Z(z), r * k, 0, Math.PI * 2);
    g.fill();
  };
  circle(0, 0, 4, dirt); // 홈 주변
  circle(0, -18.44, 2.74, "#b98250"); // 마운드
  circle(b, -b, 2.6, dirt);
  circle(-b, -b, 2.6, dirt);
  // 흙 얼룩
  const sp = pxRng(7);
  for (let i = 0; i < 3000; i++) {
    const x = (sp() - 0.5) * 60;
    const z = -sp() * 48 + 4;
    g.fillStyle = "rgba(90,50,25,0.08)";
    g.fillRect(X(x), Z(z), 2, 2);
  }
  // 라인
  g.strokeStyle = "#f4f2ea";
  g.lineWidth = Math.max(2, 0.12 * k);
  const lf = fence[0];
  const rf = fence[fence.length - 1];
  for (const p of [lf, rf]) {
    g.beginPath();
    g.moveTo(X(0), Z(0));
    g.lineTo(X(p.x), Z(p.z));
    g.stroke();
  }
  g.strokeRect(X(-1.6), Z(-0.9), 1.2 * k, 1.8 * k); // 타석
  g.strokeRect(X(0.4), Z(-0.9), 1.2 * k, 1.8 * k);
  // 베이스·홈·투수판
  g.fillStyle = "#ffffff";
  for (const [x, z] of [
    [b, -b],
    [0, -2 * b],
    [-b, -b],
  ]) {
    g.save();
    g.translate(X(x), Z(z));
    g.rotate(Math.PI / 4);
    g.fillRect(-0.2 * k, -0.2 * k, 0.4 * k, 0.4 * k);
    g.restore();
  }
  g.fillRect(X(-0.22), Z(-0.22), 0.44 * k, 0.44 * k);
  g.fillRect(X(-0.3), Z(-18.5), 0.6 * k, 0.15 * k);
  const tex = p3dTex(T, c);
  tex.anisotropy = 16;
  return tex;
}

// 전광판 화면
function p3dBoardTex(T, team, w, h) {
  const W = 512;
  const H = Math.max(64, Math.round((512 * h) / w));
  const c = p3dCanvas(W, H);
  const g = c.getContext("2d");
  g.fillStyle = "#06080d";
  g.fillRect(0, 0, W, H);
  const uni = avUni(team);
  g.fillStyle = uni.j;
  g.fillRect(0, 0, W, Math.round(H * 0.28));
  g.fillStyle = "#ffffff";
  g.font = `900 ${Math.round(H * 0.18)}px "Pretendard Variable", "Malgun Gothic", sans-serif`;
  g.textBaseline = "middle";
  g.fillText(team, 14, H * 0.14);
  // 이닝 점수판 칸
  g.font = `700 ${Math.round(H * 0.13)}px "Pretendard Variable", sans-serif`;
  for (let i = 0; i < 9; i++) {
    const x = 20 + i * ((W - 40) / 9);
    g.fillStyle = "#3a4252";
    g.fillText(String(i + 1), x + 6, H * 0.42);
    g.fillStyle = "#ffd978";
    g.fillText("0", x + 6, H * 0.6);
    g.fillText("0", x + 6, H * 0.78);
  }
  // LED 점
  g.fillStyle = "rgba(0,0,0,0.35)";
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  for (let x = 0; x < W; x += 3) g.fillRect(x, 0, 1, H);
  return p3dTex(T, c);
}

// 하늘 (위→아래 그라데이션, 360도 배경)
function p3dSkyTex(T, cols) {
  const c = p3dCanvas(4, 256);
  const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, cols[0]);
  gr.addColorStop(0.42, cols[1]);
  gr.addColorStop(0.5, cols[2]);
  gr.addColorStop(1, cols[3]);
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 256);
  const t = p3dTex(T, c);
  t.mapping = T.EquirectangularReflectionMapping;
  return t;
}

// =============================================
// 구장 조립 도구 (ctx). 구장별 build 함수가 이걸로 짓는다
// =============================================
function p3dCtx(T, P, team, kind) {
  const C = P3D.C;
  const rng = pxRng(avHash(`p3d${kind}${team}`));
  const uni = avUni(team);
  const poly = p3dFieldPoly(T, P);
  const foot = p3dFootPoly(P.foot);
  const col = (h) => new T.Color(h);
  const group = new T.Group();
  const B = { st: p3dBuf(), seat: p3dBuf(), solar: p3dBuf(), glass: p3dBuf(), dome: p3dBuf() };
  const beams = { w: [], g: [], k: [], s: [], d: [] }; // 흰 철골 · 회색 철골 · 검은 철골 · 은색 · 돔 갈빗대(그림자 없음)
  const heads = []; // 조명 판 {p, to, w, h}
  const blds = { apt: [], tower: [], low: [] };
  const hills = [];
  const emis = []; // 밤에 켜지는 재질 [재질, 낮 세기, 밤 세기]
  const tex = [];
  const keep = []; // 주변 건물 피할 원 [x, z, r]
  const fhAt = (th) => (P.fhAt ? P.fhAt(th) : P.fh);

  const ctx = {
    T,
    P,
    team,
    uni,
    rng,
    group,
    B,
    beams,
    heads,
    emis,
    tex,
    keep,
    col,
    poly,
    footR(deg) {
      const [dx, dz] = p3dDir(deg);
      const h = foot && p3dRay(C.x, C.z, dx, dz, foot);
      return h ? h.t : 0;
    },
    rinAt(deg) {
      const [dx, dz] = p3dDir(deg);
      const h = p3dRay(C.x, C.z, dx, dz, poly);
      return h ? h.t : 100;
    },
    beam(a, b, w, m) {
      beams[m || "g"].push([a, b, w]);
    },
    // 관중석 한 구역. S: { a, b (각도), n (층 수), top (높이), seatTop, depth (없으면 외벽 모양까지), kind, ext: [[아래끝 비율, 색], ...], band }
    sec(S) {
      const step = 1.5;
      const N = Math.max(2, Math.ceil((S.b - S.a) / step));
      const rows = [];
      for (let i = 0; i <= N; i++) {
        const deg = S.a + ((S.b - S.a) * i) / N;
        const [dx, dz] = p3dDir(deg);
        const hit = p3dRay(C.x, C.z, dx, dz, poly);
        const rin = (hit ? hit.t : 100) + 0.6;
        const f = S.depth ? 0 : ctx.footR(deg);
        const rout = S.depth ? rin + S.depth : Math.max(f, rin + (S.min || 14));
        rows.push({ deg, dx, dz, rin, rout });
      }
      const prof = p3dProfile(S);
      const at = (row, t, y) => {
        const r = row.rin + t * (row.rout - row.rin);
        return [C.x + row.dx * r, y, C.z + row.dz * r];
      };
      const kcol = (k) =>
        k === "band"
          ? col(S.band || P.band)
          : k === "floor"
            ? col("#8b8f96")
            : k === "grass"
              ? col("#4f9a4a")
              : k.startsWith("x:")
                ? col(k.slice(2))
                : col("#999999");
      // 보이는 쪽: 바깥벽은 밖, 계단 앞면은 그라운드 쪽, 나머지는 위
      const out = (i) => [rows[i].dx, 0, rows[i].dz];
      const inw = (i) => [-rows[i].dx, 0.3, -rows[i].dz];
      for (let j = 1; j < prof.length; j++) {
        const p0 = prof[j - 1];
        const p1 = prof[j];
        const A = rows.map((r) => at(r, p0.t, p0.y));
        const Bb = rows.map((r) => at(r, p1.t, p1.y));
        const vert = Math.abs(p1.t - p0.t) < 1e-6;
        const pref = !vert ? [0, 1, 0] : p1.k.startsWith("x:") || p0.t >= 0.999 ? out : inw;
        if (p1.k === "seat") {
          let u = 0;
          const uvs = A.map((a, i) => {
            if (i) u += Math.hypot(a[0] - A[i - 1][0], a[2] - A[i - 1][2]) / 7;
            const v = Math.hypot(Bb[i][0] - a[0], Bb[i][1] - a[1], Bb[i][2] - a[2]) / 3.2;
            return [u, 0, u, v];
          });
          p3dStrip(B.seat, A, Bb, col("#ffffff"), uvs, pref);
        } else p3dStrip(B.st, A, Bb, kcol(p1.k), null, pref);
      }
      // 양 끝 막음
      if (S.cap !== false)
        for (const [row, sgn] of [
          [rows[0], -1],
          [rows[rows.length - 1], 1],
        ]) {
          const c2 = [];
          for (const p of prof) {
            const r = row.rin + p.t * (row.rout - row.rin);
            const last = c2[c2.length - 1];
            if (!last || Math.abs(last.x - r) > 0.01 || Math.abs(last.y - p.y) > 0.01) c2.push(new T.Vector2(r, p.y));
          }
          if (c2.length > 2 && c2[0].distanceTo(c2[c2.length - 1]) < 0.01) c2.pop();
          if (c2.length < 3) continue;
          const tris = T.ShapeUtils.triangulateShape(c2, []);
          p3dTris(
            B.st,
            c2.map((v) => [C.x + row.dx * v.x, v.y, C.z + row.dz * v.x]),
            tris,
            col(S.band || P.band),
            [sgn * row.dz, 0, -sgn * row.dx],
          );
        }
      return { S, rows, prof, at, top: S.top };
    },
    // 지붕. c: { a, b (구역 안 각도), t0, t1 (안쪽·바깥 끝 비율, 1 넘으면 처마), dy0, dy1 (구역 꼭대기 위 높이), th (두께), color, solar, truss, lights, cols (기둥) }
    canopy(sec, c) {
      const rows = sec.rows.filter((r) => (c.a == null || r.deg >= c.a - 0.01) && (c.b == null || r.deg <= c.b + 0.01));
      if (rows.length < 2) return;
      const y0 = sec.top + c.dy0;
      const y1 = sec.top + c.dy1;
      const th = c.th || 1;
      const A = rows.map((r) => sec.at(r, c.t0, y0));
      const Bb = rows.map((r) => sec.at(r, c.t1, y1));
      const A2 = A.map((p) => [p[0], p[1] - th, p[2]]);
      const B2 = Bb.map((p) => [p[0], p[1] - th, p[2]]);
      const cc = col(c.color);
      if (c.solar) {
        let u = 0;
        const uvs = A.map((a, i) => {
          if (i) u += Math.hypot(a[0] - A[i - 1][0], a[2] - A[i - 1][2]) / 6;
          const v = Math.hypot(Bb[i][0] - a[0], Bb[i][2] - a[2]) / 6;
          return [u, 0, u, v];
        });
        p3dStrip(B.solar, A, Bb, col("#ffffff"), uvs, [0, 1, 0]);
      } else p3dStrip(B.st, A, Bb, cc, null, [0, 1, 0]);
      p3dStrip(B.st, A2, B2, cc, null, [0, -1, 0]);
      p3dStrip(B.st, A, A2, cc, null, (i) => [-rows[i].dx, 0, -rows[i].dz]);
      p3dStrip(B.st, Bb, B2, cc, null, (i) => [rows[i].dx, 0, rows[i].dz]);
      const every = c.every || 4;
      rows.forEach((r, i) => {
        if (i % every && i !== rows.length - 1) return;
        const pa = A[i];
        const pb = Bb[i];
        if (c.truss) {
          // 위로 솟은 삼각 트러스
          const tm = (c.t0 + c.t1) / 2;
          const pm = sec.at(r, tm, (y0 + y1) / 2 + (c.trussH || 4.5));
          const m = c.truss;
          ctx.beam(pa, pm, 0.45, m);
          ctx.beam(pm, pb, 0.45, m);
          const q1 = sec.at(r, c.t0 + (tm - c.t0) * 0.5, y0 + (y1 - y0) * 0.25);
          const q2 = sec.at(r, tm + (c.t1 - tm) * 0.5, y0 + (y1 - y0) * 0.75);
          ctx.beam(q1, pm, 0.25, m);
          ctx.beam(q2, pm, 0.25, m);
          ctx.beam(sec.at(r, tm, (y0 + y1) / 2), pm, 0.25, m);
        }
        if (c.cols !== false && c.t1 >= 0.95) ctx.beam(sec.at(r, Math.min(1, c.t1) - 0.02, sec.top), [pb[0], pb[1] - th, pb[2]], 0.6, c.colM || "g");
        if (c.lights && i % (every * 2) === 0) heads.push({ p: [pa[0], pa[1] - th - 1.2, pa[2]], to: [0, 0, -40], w: 6, h: 2.2 });
      });
      // 트러스 가로대
      if (c.truss)
        for (let i = 0; i < rows.length - 1; i += every) {
          const j = Math.min(rows.length - 1, i + every);
          const tm = (c.t0 + c.t1) / 2;
          const yy = (y0 + y1) / 2 + (c.trussH || 4.5);
          ctx.beam(sec.at(rows[i], tm, yy), sec.at(rows[j], tm, yy), 0.3, c.truss);
        }
    },
    // 조명탑. lattice: 격자 철탑 / 아니면 기둥 하나
    tower(x, z, y0, h, o = {}) {
      const top = y0 + h;
      const m = o.m || "g";
      if (o.lattice) {
        const w0 = o.w || 3.4;
        const w1 = 1.4;
        const segs = Math.max(3, Math.round(h / 4.5));
        const corner = (y, k) => {
          const f = (y - y0) / h;
          const w = (w0 + (w1 - w0) * f) / 2;
          const s = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ][k % 4];
          return [x + s[0] * w, y, z + s[1] * w];
        };
        for (let k = 0; k < 4; k++) ctx.beam(corner(y0, k), corner(top, k), 0.32, m);
        for (let j = 0; j < segs; j++) {
          const ya = y0 + (h * j) / segs;
          const yb = y0 + (h * (j + 1)) / segs;
          for (let k = 0; k < 4; k++) {
            ctx.beam(corner(yb, k), corner(yb, k + 1), 0.16, m);
            ctx.beam(corner(ya, k), corner(yb, k + 1), 0.12, m);
            ctx.beam(corner(ya, k + 1), corner(yb, k), 0.12, m);
          }
        }
      } else ctx.beam([x, y0, z], [x, top, z], o.pw || 1.1, m);
      heads.push({ p: [x, top + 2.4, z], to: [0, 0, -40], w: o.hw || 10, h: o.hh || 4.8 });
      ctx.beam([x - (o.hw || 10) / 2, top + 0.2, z], [x + (o.hw || 10) / 2, top + 0.2, z], 0.4, m);
    },
    // 구역 위(또는 지붕 위) 조명탑
    towerOn(sec, deg, t, h, o = {}) {
      const row = sec.rows.reduce((a, r) => (Math.abs(r.deg - deg) < Math.abs(a.deg - deg) ? r : a));
      const p = sec.at(row, t, 0);
      ctx.tower(p[0], p[2], sec.top + (o.dy || 0), h, o);
    },
    // 땅에 선 조명탑 (각도 φ, 중심에서 거리 r)
    towerAt(deg, r, h, o = {}) {
      const [dx, dz] = p3dDir(deg);
      ctx.tower(C.x + dx * r, C.z + dz * r, 0, h, o);
    },
    // 전광판: 각도 φ, 중심에서 거리 r, 아래끝 높이 y
    board(deg, r, y, w, h, base) {
      const [dx, dz] = p3dDir(deg);
      const x = C.x + dx * r;
      const z = C.z + dz * r;
      const g = new T.Group();
      const frame = new T.Mesh(new T.BoxGeometry(w + 1.6, h + 1.6, 1.4), new T.MeshStandardMaterial({ color: "#1a1d24", roughness: 0.8 }));
      frame.castShadow = true;
      const st = p3dBoardTex(T, team, w, h);
      tex.push(st);
      const sm = new T.MeshStandardMaterial({ color: "#000000", emissive: "#ffffff", emissiveMap: st, emissiveIntensity: 1, roughness: 0.6 });
      emis.push([sm, 0.9, 1.6]);
      const screen = new T.Mesh(new T.PlaneGeometry(w, h), sm);
      screen.position.z = 0.75;
      g.add(frame, screen);
      g.position.set(x, y + h / 2, z);
      g.lookAt(0, y + h / 2, -10);
      group.add(g);
      if (base) {
        // 전광판 아래 건물 (문학 빅보드처럼 받침 건물 위에 얹힘)
        const bm = new T.Mesh(new T.BoxGeometry(w * base.w, y, base.d), new T.MeshStandardMaterial({ color: base.color || "#e4e1da", roughness: 0.85 }));
        bm.position.set(x, y / 2, z);
        bm.lookAt(0, y / 2, -10);
        bm.castShadow = bm.receiveShadow = true;
        group.add(bm);
        if (base.band) {
          const bb = new T.Mesh(new T.BoxGeometry(w * base.w + 0.2, 2.2, base.d + 0.2), new T.MeshStandardMaterial({ color: base.band, roughness: 0.7 }));
          bb.position.set(x, y - 1.4, z);
          bb.lookAt(0, y - 1.4, -10);
          group.add(bb);
        }
      } else
        for (const s of [-1, 1]) {
          const lx = x + Math.cos(Math.atan2(dx, dz)) * s * w * 0.35;
          const lz = z - Math.sin(Math.atan2(dx, dz)) * s * w * 0.35;
          ctx.beam([lx, 0, lz], [lx, y, lz], 1.2, "k");
        }
      keep.push([x, z, w]);
    },
    // 외벽 핀 (고척 은색)
    fins(deg0, deg1, every, h, depth, m, y0, w) {
      for (let d = deg0; d < deg1; d += every) {
        const r = ctx.footR(d);
        const [dx, dz] = p3dDir(d);
        const x = C.x + dx * (r + depth / 2);
        const z = C.z + dz * (r + depth / 2);
        ctx.beam([x, y0 || 0, z], [x, h, z], w || 0.7, m || "s");
      }
    },
    // 외벽 둘레 가로 띠 (난간·콘코스 바닥). y 높이, out 바깥으로 나온 정도, th 두께
    ring(deg0, deg1, y, out, th, color) {
      const A = [];
      const Bb = [];
      const A2 = [];
      const B2 = [];
      for (let d = deg0; d <= deg1 + 0.01; d += 2) {
        const r = ctx.footR(d);
        const [dx, dz] = p3dDir(d);
        A.push([C.x + dx * (r - 0.5), y, C.z + dz * (r - 0.5)]);
        Bb.push([C.x + dx * (r + out), y, C.z + dz * (r + out)]);
        A2.push([C.x + dx * (r - 0.5), y - th, C.z + dz * (r - 0.5)]);
        B2.push([C.x + dx * (r + out), y - th, C.z + dz * (r + out)]);
      }
      const c = col(color);
      p3dStrip(B.st, A, Bb, c, null, [0, 1, 0]);
      p3dStrip(B.st, A2, B2, c, null, [0, -1, 0]);
      p3dStrip(B.st, Bb, B2, c, null, (i) => {
        const [dx, dz] = p3dDir(deg0 + i * 2);
        return [dx, 0, dz];
      });
    },
    // 돔 (고척). y0: 가장자리 높이, h: 솟는 높이, sky: 가운데 채광창 비율
    dome(y0, h, o = {}) {
      const K = 14;
      const sky = o.sky || 0.16;
      const N = 120;
      const rings = [];
      for (let k = 0; k <= K; k++) {
        const f = 1 - (k / K) * (1 - sky);
        const y = y0 + (h * Math.sqrt(Math.max(0, 1 - f * f))) / Math.sqrt(1 - sky * sky);
        const row = [];
        for (let i = 0; i <= N; i++) {
          const deg = (i / N) * 360;
          const [dx, dz] = p3dDir(deg);
          const r = ctx.footR(deg) * f;
          row.push([C.x + dx * r, y, C.z + dz * r]);
        }
        rings.push(row);
      }
      for (let k = 0; k < K; k++) p3dStrip(B.dome, rings[k], rings[k + 1], col(o.color || "#dfe3e8"), null, [0, 1, 0]);
      // 갈빗대 (케이블 돔)
      const rib = o.ribs || 30;
      for (let i = 0; i < N; i += Math.round(N / rib)) for (let k = 0; k < K; k++) ctx.beam(rings[k][i], rings[k + 1][i], 0.9, "d");
      for (const k of [Math.round(K / 3), Math.round((2 * K) / 3), K])
        for (let i = 0; i < N; i++) ctx.beam(rings[k][i], rings[k][i + 1], 0.7, "d");
      // 채광창
      const top = rings[K];
      const cy = top[0][1];
      const pts = [[C.x, cy + 0.6, C.z], ...top.map((p) => [p[0], p[1] + 0.3, p[2]])];
      const tris = [];
      for (let i = 1; i < pts.length - 1; i++) tris.push([0, i, i + 1]);
      p3dTris(B.glass, pts, tris, col("#ffffff"));
      // 돔 안 조명 (천장 링)
      for (let i = 0; i < N; i += 6) {
        const p = rings[3][i];
        heads.push({ p: [p[0] * 0.92 + C.x * 0.08, p[1] - 2, p[2] * 0.92 + C.z * 0.08], to: [0, 0, -40], w: 5, h: 2 });
      }
    },
    // 다른 경기장 (종합운동장·문학경기장). o: { x, z, rx, rz, h, rot, arch, track, color }
    stadium(o) {
      const g = new T.Group();
      const prof = [
        [0.6, 0],
        [0.6, 0.06],
        [0.64, 0.1],
        [0.94, 0.86],
        [0.97, 1],
        [1, 1],
        [1.0, 0],
      ].map(([r, y]) => new T.Vector2(r, y));
      const mat = new T.MeshStandardMaterial({ color: o.color || "#d4d2cc", roughness: 0.9, side: T.DoubleSide });
      const bowl = new T.Mesh(new T.LatheGeometry(prof, 72), mat);
      bowl.scale.set(o.rx, o.h, o.rz);
      bowl.castShadow = bowl.receiveShadow = true;
      const fieldM = new T.MeshStandardMaterial({ color: "#3f8f46", roughness: 1 });
      const fld = new T.Mesh(new T.CircleGeometry(0.6, 48), fieldM);
      fld.rotation.x = -Math.PI / 2;
      fld.scale.set(o.rx, o.rz, 1);
      fld.position.y = 0.25;
      fld.receiveShadow = true;
      g.add(bowl, fld);
      if (o.track) {
        const tr = new T.Mesh(new T.RingGeometry(0.47, 0.6, 64), new T.MeshStandardMaterial({ color: "#a8473a", roughness: 1 }));
        tr.rotation.x = -Math.PI / 2;
        tr.scale.set(o.rx, o.rz, 1);
        tr.position.y = 0.3;
        tr.receiveShadow = true;
        g.add(tr);
      }
      if (o.arch) {
        // 아치 지붕 (문학경기장): 긴 축 따라 아치 두 개 + 지붕 막
        const am = new T.MeshStandardMaterial({ color: "#f1f2f3", roughness: 0.5, metalness: 0.2 });
        for (const s of [-1, 1]) {
          const pts = [];
          for (let i = 0; i <= 24; i++) {
            const u = i / 24;
            pts.push(new T.Vector3((-1 + 2 * u) * o.rx * 1.08, o.h + o.archH * Math.sin(Math.PI * u), s * o.rz * 0.62));
          }
          const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 48, 1.8, 8), am);
          tube.castShadow = true;
          g.add(tube);
        }
        const mem = [
          [0.74, 1.12],
          [1.04, 1.02],
        ].map(([r, y]) => new T.Vector2(r, y));
        const roof = new T.Mesh(new T.LatheGeometry(mem, 72), new T.MeshStandardMaterial({ color: "#eef0f2", roughness: 0.6, side: T.DoubleSide }));
        roof.scale.set(o.rx, o.h, o.rz);
        roof.castShadow = true;
        g.add(roof);
      }
      if (o.tent) {
        // 텐트 막 지붕 (문학경기장): 지붕 링 위로 뾰족한 흰 막 + 마스트
        const tm = new T.MeshStandardMaterial({ color: "#f3f3f1", roughness: 0.55 });
        const mm = new T.MeshStandardMaterial({ color: "#d8dadd", roughness: 0.5, metalness: 0.3 });
        const ring = new T.Mesh(new T.LatheGeometry([new T.Vector2(0.8, 1.0), new T.Vector2(1.03, 1.0)], 72), tm);
        ring.scale.set(o.rx, o.h, o.rz);
        ring.material.side = T.DoubleSide;
        g.add(ring);
        const n = o.tent;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const cx = Math.cos(a) * o.rx * 0.92;
          const cz = Math.sin(a) * o.rz * 0.92;
          const cone = new T.Mesh(new T.ConeGeometry(o.rx * 0.11, o.tentH, 4), tm);
          cone.position.set(cx, o.h + o.tentH / 2, cz);
          cone.rotation.y = -a + Math.PI / 4;
          cone.castShadow = true;
          const mast = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, o.tentH * 0.45, 6), mm);
          mast.position.set(cx, o.h + o.tentH + o.tentH * 0.2, cz);
          g.add(cone, mast);
        }
      }
      if (o.wave) {
        // 종합운동장 지붕 끝 곡선
        const pts = [];
        for (let i = 0; i <= 96; i++) {
          const a = (i / 96) * Math.PI * 2;
          pts.push(new T.Vector3(Math.cos(a) * o.rx * 1.0, o.h * (1.02 + 0.16 * Math.abs(Math.sin(a))), Math.sin(a) * o.rz * 1.0));
        }
        const rim = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 192, 1.4, 6, true), new T.MeshStandardMaterial({ color: "#f4f3ef", roughness: 0.5 }));
        g.add(rim);
      }
      g.position.set(o.x, 0, o.z);
      g.rotation.y = o.rot || 0;
      group.add(g);
      keep.push([o.x, o.z, Math.max(o.rx, o.rz) + 25]);
    },
    // 체육관 돔
    gym(o) {
      const g = new T.Group();
      const m = new T.MeshStandardMaterial({ color: o.color || "#d9dbde", roughness: 0.7 });
      const body = new T.Mesh(new T.CylinderGeometry(o.r, o.r, o.h, 64), m);
      body.position.y = o.h / 2;
      const capM = new T.MeshStandardMaterial({ color: o.cap || "#b9c3cc", roughness: 0.4, metalness: 0.3 });
      const cap = new T.Mesh(new T.SphereGeometry(o.r, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2), capM);
      cap.scale.y = o.capH / o.r;
      cap.position.y = o.h;
      body.castShadow = cap.castShadow = true;
      body.receiveShadow = true;
      g.add(body, cap);
      g.scale.x = o.sx || 1;
      g.position.set(o.x, 0, o.z);
      group.add(g);
      keep.push([o.x, o.z, o.r * (o.sx || 1) + 20]);
    },
    // 강
    river(z0, z1, color) {
      const w = 6000;
      const m = new T.MeshStandardMaterial({ color: color || "#2c5a77", roughness: 0.12, metalness: 0.35 });
      const pl = new T.Mesh(new T.PlaneGeometry(w, Math.abs(z1 - z0)), m);
      pl.rotation.x = -Math.PI / 2;
      pl.position.set(0, 0.35, (z0 + z1) / 2);
      pl.receiveShadow = true;
      group.add(pl);
      return (x, z) => z > Math.max(z0, z1) + 25 || z < Math.min(z0, z1) - 25;
    },
    // 주변 건물. o: { kind: apt|tower|low, n, r0, r1, h0, h1, a, b (각도 범위), ok(x,z) }
    city(o) {
      let tries = 0;
      let made = 0;
      while (made < o.n && tries++ < o.n * 30) {
        const deg = (o.a ?? -180) + rng() * ((o.b ?? 180) - (o.a ?? -180));
        const r = o.r0 + rng() * (o.r1 - o.r0);
        const [dx, dz] = p3dDir(deg);
        const x = C.x + dx * r;
        const z = C.z + dz * r;
        if (keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr)) continue;
        if (o.ok && !o.ok(x, z)) continue;
        const k = o.kind;
        const hh = o.h0 + rng() * (o.h1 - o.h0);
        const w = k === "apt" ? 46 + rng() * 10 : k === "tower" ? 24 + rng() * 6 : 18 + rng() * 22;
        const d = k === "apt" ? 13 + rng() * 3 : k === "tower" ? 24 + rng() * 6 : 16 + rng() * 20;
        const h = hh;
        // 프런트 탭 카메라 길 막는 건물 빼기: 가장 낮게 돌린 카메라(8°)에서 구장 가운데로 가는 시선보다 높으면 안 세움
        // (카메라 원 바깥 건물은 카메라 뒤라 상관없음)
        {
          const cd = P.cam.dist;
          const rc = cd * Math.cos(0.1396); // 8°
          const yc = 10 + cd * Math.sin(0.1396);
          const R = Math.hypot(x, z - (P.foot ? P.foot.cz : -45)) - Math.max(w, d) * 0.75;
          if (R < rc + 30 && h > 6 + ((yc - 6) * Math.max(0, R)) / rc - 4) continue;
        }
        const rot = k === "low" ? rng() * Math.PI : Math.atan2(dx, dz) + (rng() - 0.5) * 0.5;
        if (blds[k].some((q) => Math.hypot(q.x - x, q.z - z) < Math.max(w, q.w) * 0.75)) continue;
        blds[k].push({ x, z, w, d, h, rot });
        made++;
      }
    },
    // 산 (납작한 구를 겹침)
    hills(o) {
      for (let i = 0; i < o.n; i++) {
        const deg = o.a + rng() * (o.b - o.a);
        const r = o.r0 + rng() * (o.r1 - o.r0);
        const [dx, dz] = p3dDir(deg);
        const rad = o.s0 + rng() * (o.s1 - o.s0);
        hills.push({ x: C.x + dx * r, z: C.z + dz * r, rad, h: o.h0 + rng() * (o.h1 - o.h0) });
      }
    },
  };

  // 그라운드 경계 담장 (펜스 + 파울 담장)
  ctx.walls = () => {
    const hAt = (p) => {
      if (p.tag !== "f") return 1.3;
      const th = (Math.atan2(p.x, -p.z) * 180) / Math.PI;
      return fhAt(th);
    };
    const pad = col(P.fc);
    const C0 = { x: 0, z: -35 };
    const yellow = col("#f0c419");
    const foul = col("#2a3446");
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      if (p.tag === "f") {
        const hp = hAt(p);
        const hq = hAt(q.tag === "f" ? q : p);
        const th = (Math.atan2(p.x, -p.z) * 180) / Math.PI;
        const c = P.mc && th > 16 ? col(P.mc) : pad;
        const f = [C0.x - p.x, 0, C0.z - p.z];
        p3dQuad(B.st, [p.x, 0, p.z], [q.x, 0, q.z], [q.x, hq - 0.3, q.z], [p.x, hp - 0.3, p.z], c, f);
        p3dQuad(B.st, [p.x, hp - 0.3, p.z], [q.x, hq - 0.3, q.z], [q.x, hq, q.z], [p.x, hp, p.z], yellow, f);
      } else p3dQuad(B.st, [p.x, 0, p.z], [q.x, 0, q.z], [q.x, 1.3, q.z], [p.x, 1.3, p.z], foul, [C0.x - p.x, 0, C0.z - p.z]);
    }
    // 파울 폴
    const F = poly.filter((p) => p.tag === "f");
    for (const p of [F[0], poly[F.length - 1]]) ctx.beam([p.x, 0, p.z], [p.x, 26, p.z], 0.5, "y");
    // 덕아웃 (1·3루 쪽 지붕 낮은 상자)
    for (const s of [-1, 1]) {
      const x = s * 22;
      const z = -4;
      p3dQuad(B.st, [x - s * 6, 1.4, z + 8], [x + s * 6, 1.4, z - 8], [x + s * 8, 1.4, z - 6], [x - s * 4, 1.4, z + 10], col("#20262f"));
    }
  };
  beams.y = [];
  ctx.blds = blds;
  ctx.hillsList = hills;
  return ctx;
}

// 관중석 단면 (안쪽 t=0 → 바깥 t=1). 점: { t, y, k } k 는 앞 점에서 이 점까지 면 종류
function p3dProfile(S) {
  const n = S.n || 1;
  const top = S.top;
  const seatTop = S.seatTop || top - 1.4;
  const front = S.front ?? 1.2;
  const kind = S.kind || "seat";
  const gap = S.gap || 2.4;
  const pts = [
    { t: 0, y: 0 },
    { t: 0, y: front, k: "band" },
  ];
  const span = 0.92 / n;
  const rise = (seatTop - front - (n - 1) * gap) / n;
  let y = front;
  for (let k = 0; k < n; k++) {
    const t0 = 0.01 + k * span;
    const t1 = t0 + span - (k < n - 1 ? 0.04 : 0);
    if (k > 0) {
      pts.push({ t: t0, y, k: "floor" });
      pts.push({ t: t0, y: y + gap, k: "band" });
      y += gap;
    }
    y += rise;
    pts.push({ t: t1, y, k: kind });
  }
  pts.push({ t: 0.94, y: top, k: "band" });
  pts.push({ t: 1, y: top, k: "floor" });
  const ext = S.ext || [[0, S.band || "#cfd2d6"]];
  for (const [f, c] of ext) pts.push({ t: 1, y: top * f, k: `x:${c}` });
  return pts;
}

// =============================================
// 구장별 모양
// =============================================

// 잠실: 흰 외벽 층 띠, 한 바퀴 청회색 지붕 링, 지붕 위 조명탑, 한강, 옆 종합운동장
function p3dJamsil(ctx) {
  const ext = [
    [0.74, "#f3f2ee"],
    [0.68, "#7e8ea3"],
    [0.42, "#f3f2ee"],
    [0.36, "#7e8ea3"],
    [0, "#e9e8e3"],
  ];
  const inf = ctx.sec({ a: -122, b: 122, n: 2, top: 27, ext });
  // 외야: 지붕 없는 낮은 스탠드 (헌영 사진 기준). 뒤로 문 모양 조명탑 두 개 + 가운데 큰 전광판
  ctx.sec({ a: 122, b: 238, n: 1, top: 11, ext: [[0, "#3b4250"]], band: "#4a5262" });
  const roof = { t0: 0.58, t1: 1.04, dy0: 3.4, dy1: 1.6, th: 1.3, color: "#6c7f93", every: 5 };
  ctx.canopy(inf, roof);
  // 내야 조명탑: 지붕 링 위에 굵은 기둥 + 큰 조명판 (멀리서도 보이게)
  for (const d of [-38, 38, -96, 96]) ctx.towerOn(inf, d, 0.86, 28, { dy: 3, hw: 15, hh: 6.5, pw: 2.4 });
  for (const d of [148, 212]) p3dGateTower(ctx, d, ctx.rinAt(d) + 30);
  p3dBigBoard(ctx, 180, ctx.rinAt(180) + 26);
  const ok = ctx.river(-330, -1300, "#2f6286"); // 한강: 외야 뒤 올림픽대로 너머 바로
  ctx.stadium({ x: 400, z: -60, rx: 128, rz: 98, h: 32, track: 1, wave: 1, color: "#d9d7d0" }); // 종합운동장
  ctx.city({ kind: "low", n: 50, r0: 210, r1: 520, h0: 8, h1: 24, ok });
  ctx.city({ kind: "apt", n: 40, r0: 380, r1: 900, h0: 40, h1: 75, a: -100, b: 100, ok });
}

// 광고판 그림 (가상 회사만)
const P3D_ADS = [
  ["#0d2a4a", "#ffffff", "한빛전자", "NEW 스마트워치"],
  ["#f2f2f0", "#d62b2b", "새벽우유", "아침 한 잔"],
  ["#101418", "#ffd24a", "번개택배", "오늘 주문 내일 도착"],
  ["#1d5a3a", "#ffffff", "푸른은행", "야구 적금"],
  ["#2a1d4f", "#9fd0ff", "별빛통신", "5G 무제한"],
  ["#f6c343", "#1b1b1b", "황금치킨", "직관엔 치킨"],
];
function p3dAdTex(T, i) {
  const [bg, fg, name, sub] = P3D_ADS[i % P3D_ADS.length];
  const c = p3dCanvas(128, 256);
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = fg;
  g.globalAlpha = 0.18;
  g.beginPath();
  g.arc(64, 110, 48, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = '900 24px "Pretendard Variable", "Malgun Gothic", sans-serif';
  g.fillText(name, 64, 200);
  g.font = '700 13px "Pretendard Variable", sans-serif';
  g.fillText(sub, 64, 228);
  g.fillRect(34, 92, 60, 36);
  return p3dTex(T, c);
}

// 문 모양 조명탑 (잠실 외야): 기둥 둘 + 위 가로대 조명 + 사이에 세로 광고판 둘 + 밤엔 하늘로 빛줄기
function p3dGateTower(ctx, deg, r) {
  const { T } = ctx;
  const [dx, dz] = p3dDir(deg);
  const x = P3D.C.x + dx * r;
  const z = P3D.C.z + dz * r;
  const H = 44;
  const half = 9;
  // 홈 쪽을 보게: 가로 방향 = 홈 방향에 수직
  const fx = -x;
  const fz = -10 - z;
  const fl = Math.hypot(fx, fz);
  const tx = -fz / fl;
  const tz = fx / fl;
  const P = (s, y) => [x + tx * s, y, z + tz * s];
  for (const s of [-half, half]) ctx.beam(P(s, 0), P(s, H), 1.6, "w");
  ctx.beam(P(-half - 1, H), P(half + 1, H), 2.2, "w");
  ctx.beam(P(-half, H - 4), P(half, H - 4), 0.6, "w");
  for (let k = 0; k < 4; k++) {
    const s = -half + 2.3 + k * ((2 * half - 4.6) / 3);
    ctx.heads.push({ p: P(s, H + 2.4), to: [0, 0, -40], w: 4.2, h: 3.2 });
  }
  // 광고판 둘
  const g = new T.Group();
  for (const [i, s] of [
    [0, -3.6],
    [1, 3.6],
  ]) {
    const tex = p3dAdTex(T, Math.round(Math.abs(deg)) + i);
    ctx.tex.push(tex);
    const m = new T.MeshStandardMaterial({ color: "#ffffff", map: tex, emissive: "#ffffff", emissiveMap: tex, roughness: 0.6 });
    ctx.emis.push([m, 0.05, 0.9]);
    const pl = new T.Mesh(new T.PlaneGeometry(6.4, 13), m);
    pl.position.set(s, 24, 0.3);
    g.add(pl);
  }
  const back = new T.Mesh(new T.BoxGeometry(2 * half, 15, 0.5), new T.MeshStandardMaterial({ color: "#1b1f27", roughness: 0.8 }));
  back.position.set(0, 24, 0);
  back.castShadow = true;
  g.add(back);
  g.position.set(x, 0, z);
  g.lookAt(0, 0, -10);
  ctx.group.add(g);
  // 밤 빛줄기 (낮엔 안 보임: 검은색 + 더하기 섞기)
  const bm = new T.MeshStandardMaterial({ color: "#000000", emissive: "#9fb8ff", emissiveIntensity: 0, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  ctx.emis.push([bm, 0, 0.55]);
  for (const s of [-6, 6]) {
    const L = 260;
    const cone = new T.Mesh(new T.CylinderGeometry(9, 1.2, L, 12, 1, true), bm);
    const p = P(s, H + 3 + L / 2);
    cone.position.set(p[0] + dx * L * 0.06, p[1], p[2] + dz * L * 0.06); // 아래 끝이 조명판에 붙게
    cone.rotation.set(dz * 0.12, 0, -dx * 0.12 + s * 0.006);
    cone.castShadow = false;
    ctx.group.add(cone);
  }
  ctx.keep.push([x, z, 20]);
}

// 잠실 큰 전광판: 넓은 화면 + 아래 글씨 띠, 검은 받침 건물
function p3dBigBoard(ctx, deg, r) {
  const { T } = ctx;
  ctx.board(deg, r, 17, 44, 19, { w: 1.15, d: 10, color: "#22262e", band: "#2c3340" });
  const [dx, dz] = p3dDir(deg);
  const x = P3D.C.x + dx * r;
  const z = P3D.C.z + dz * r;
  const c = p3dCanvas(512, 48);
  const g = c.getContext("2d");
  g.fillStyle = "#0b0d12";
  g.fillRect(0, 0, 512, 48);
  g.fillStyle = "#f4f1e6";
  g.font = '900 30px "Pretendard Variable", "Malgun Gothic", sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("1등 야구방송  ·  스포츠 채널", 256, 25);
  const tex = p3dTex(T, c);
  ctx.tex.push(tex);
  const m = new T.MeshStandardMaterial({ color: "#000000", emissive: "#ffffff", emissiveMap: tex, roughness: 0.6 });
  ctx.emis.push([m, 0.7, 1.3]);
  const strip = new T.Mesh(new T.PlaneGeometry(30, 3), m);
  const gg = new T.Group();
  strip.position.set(0, 0, 5.4);
  gg.add(strip);
  gg.position.set(x, 12, z);
  gg.lookAt(0, 12, -10);
  ctx.group.add(gg);
}

// 고척: 케이블 돔 갈빗대, 가운데 둥근 채광창, 은색 외벽 핀, 4층 관중석
function p3dGocheok(ctx) {
  const ext = [[0, "#b8bfc7"]];
  ctx.sec({ a: -126, b: 126, n: 4, top: 31, ext, band: "#c9ced4" });
  ctx.sec({ a: 126, b: 234, n: 2, top: 31, seatTop: 17, ext, band: "#c9ced4" });
  ctx.fins(0, 360, 3, 30, 2.4);
  ctx.ring(0, 360, 9, 3.5, 0.8, "#aeb6bf");
  ctx.dome(31.5, 26, { sky: 0.17, ribs: 30, color: "#dde2e8" });
  ctx.city({ kind: "low", n: 70, r0: 190, r1: 560, h0: 10, h1: 34 });
  ctx.city({ kind: "apt", n: 34, r0: 360, r1: 850, h0: 40, h1: 80 });
}

// 문학: 좌측 외야 그린존, 큰 전광판, 옆 문학경기장 (아치 지붕)
function p3dIncheon(ctx) {
  // 헌영 사진 기준: 회색 콘크리트 + 아래층 연분홍 판, 위층을 받치는 굵은 경사 기둥, 흰 막 지붕 + 마스트
  const ext = [
    [0.86, "#bdb9b2"],
    [0.8, "#ce0e2d"],
    [0.4, "#c9c5be"],
    [0, "#e9bcac"],
  ];
  const inf = ctx.sec({ a: -122, b: 122, n: 2, top: 24, ext });
  const rf = ctx.sec({ a: 122, b: 160, n: 1, top: 14, ext });
  ctx.sec({ a: 200, b: 238, n: 1, top: 6, depth: 30, kind: "grass", ext: [[0, "#cfcabe"]] }); // 그린존
  ctx.board(180, ctx.rinAt(180) + 30, 16, 72, 22, { w: 1.12, d: 14, band: "#ce0e2d" }); // 빅보드: 중앙 외야 정가운데, 받침 건물 위에 크게
  {
    // 빅보드 오른쪽 굴뚝 탑
    const [dx, dz] = p3dDir(168);
    const r = ctx.rinAt(168) + 44;
    ctx.beam([dx * r, 0, -40 + dz * r], [dx * r, 46, -40 + dz * r], 4, "g");
  }
  ctx.canopy(inf, { a: -96, b: 96, t0: 0.42, t1: 1.05, dy0: 7, dy1: 4, th: 0.6, color: "#f3f4f5", truss: "w", trussH: 7, every: 4 }); // 흰 막 지붕 + 위로 솟은 마스트·케이블
  // 위층 받치는 굵은 경사 기둥 (바닥 바깥 → 위층 끝)
  for (let d = -118; d <= 118; d += 7) {
    const [dx, dz] = p3dDir(d);
    const r = ctx.footR(d);
    const at = (rr, y) => [P3D.C.x + dx * rr, y, P3D.C.z + dz * rr];
    ctx.beam(at(r + 7, 0), at(r + 0.6, 23), 2.2, "g");
    ctx.beam(at(r + 7, 0), at(r + 7, 3), 2.6, "g");
  }
  for (const d of [-40, 40, -100, 100]) ctx.towerOn(inf, d, 0.92, 20, { hw: 10 });
  ctx.towerOn(rf, 135, 0.9, 18);
  ctx.ring(-122, 122, 11, 2.6, 0.7, "#ce0e2d"); // 중간층 빨간 난간 띠
  ctx.towerAt(214, ctx.rinAt(214) + 40, 38, { lattice: 1 });
  ctx.stadium({ x: 330, z: -270, rx: 140, rz: 112, h: 32, tent: 14, tentH: 16, track: 1, rot: -0.6, color: "#cfccc4" }); // 문학경기장: 우측 외야 너머, 텐트 막 지붕
  ctx.hills({ n: 10, a: 120, b: 240, r0: 650, r1: 950, s0: 120, s1: 220, h0: 60, h1: 110 });
  ctx.city({ kind: "apt", n: 50, r0: 330, r1: 900, h0: 45, h1: 85 });
  ctx.city({ kind: "low", n: 50, r0: 200, r1: 560, h0: 8, h1: 22 });
}

// 수원: 도심형 외벽 띠 (검정·빨강), 1·3루 스탠드, 아파트로 둘러싼 도심
function p3dSuwon(ctx) {
  const ext = [
    [0.86, "#1b1c1f"],
    [0.8, "#e0262f"],
    [0.56, "#1b1c1f"],
    [0.51, "#e0262f"],
    [0, "#2a2b2f"],
  ];
  const inf = ctx.sec({ a: -122, b: 122, n: 2, top: 21, depth: 34, ext, band: "#3a3c41" });
  ctx.sec({ a: 124, b: 236, n: 1, top: 4, depth: 16, kind: "grass", front: 1, ext: [[0, "#2a2b2f"]], band: "#3a3c41" });
  for (const d of [-34, 34, -98, 98]) ctx.towerOn(inf, d, 0.9, 20, { hw: 10 });
  for (const d of [150, 210]) ctx.towerAt(d, ctx.rinAt(d) + 24, 34, { lattice: 1 });
  ctx.board(180, ctx.rinAt(180) + 22, 6, 30, 11);
  ctx.city({ kind: "apt", n: 150, r0: 210, r1: 700, h0: 45, h1: 85 });
  ctx.city({ kind: "low", n: 40, r0: 170, r1: 320, h0: 8, h1: 20 });
}

// 대전: 내야 위 태양광 지붕 + 흰 트러스, 외야 격자 조명탑, 좌측 외야 바깥 전광판, 옆 체육관 돔, 시가지
function p3dDaejeon(ctx) {
  const ext = [
    [0.88, "#ff6600"],
    [0.82, "#f2f2f0"],
    [0, "#d9dadc"],
  ];
  const inf = ctx.sec({ a: -122, b: 122, n: 2, top: 24, ext });
  ctx.sec({ a: 124, b: 172, n: 1, top: 11, depth: 22, ext });
  ctx.sec({ a: 186, b: 236, n: 1, top: 9, depth: 22, ext });
  ctx.canopy(inf, { a: -72, b: 72, t0: 0.22, t1: 1.02, dy0: 9, dy1: 5, th: 0.7, color: "#e9ecef", solar: 1, truss: "w", every: 4 });
  for (const d of [138, 162, 198, 222]) ctx.towerAt(d, ctx.rinAt(d) + 30, 42, { lattice: 1, m: "w" });
  for (const d of [-100, 100]) ctx.towerOn(inf, d, 0.9, 18, { m: "w" });
  ctx.board(232, ctx.rinAt(232) + 46, 6, 32, 12); // 좌측 외야 바깥
  ctx.gym({ x: 300, z: 140, r: 66, h: 14, capH: 24, cap: "#c2ccd6" });
  ctx.city({ kind: "low", n: 120, r0: 200, r1: 700, h0: 10, h1: 38 });
  ctx.city({ kind: "apt", n: 30, r0: 500, r1: 950, h0: 40, h1: 70 });
}

// 라팍: 팔각 외벽, 흰 위층 · 베이지 아래층, 처마, 지붕 위 격자 조명탑
function p3dDaegu(ctx) {
  // 헌영 사진 기준: 흰 외벽이 위로 갈수록 밖으로 기울어 덮고, 가운데 큰 창(어두운 틈 사이로 스탠드 밑면), 아래는 밝은 회색 + 유리 로비
  const ext = [
    [0.76, "#f4f4f1"],
    [0.42, "#2a303b"], // 큰 창 (안쪽 그늘)
    [0.17, "#e3e4e2"],
    [0, "#6f9c96"], // 1층 유리 로비
  ];
  const inf = ctx.sec({ a: -125, b: 125, n: 3, top: 28, ext, band: "#efeee9" });
  const of = ctx.sec({ a: 125, b: 235, n: 1, top: 18, ext: [[0.6, "#f4f4f1"], [0, "#e3e4e2"]], band: "#efeee9" });
  // 위로 갈수록 밖으로 기운 흰 껍데기 (처마가 아래로 꺾여 내려옴)
  const shell = { t0: 0.84, t1: 1.16, dy0: 2.5, dy1: -6.5, th: 1.6, color: "#f6f6f3", cols: false, every: 6 };
  ctx.canopy(inf, shell);
  ctx.canopy(of, { t0: 0.86, t1: 1.09, dy0: 2, dy1: 1.2, th: 0.9, color: "#f2f2ee", cols: false, every: 6 });
  ctx.fins(-125, 126, 9, 21.3, 2.2, "w", 11.5, 3.6); // 큰 창 사이 흰 기둥
  ctx.ring(-125, 125, 11.8, 2.4, 1.2, "#f4f4f1"); // 창 아래 흰 턱
  for (const d of [-45, 45, -108, 108]) ctx.towerOn(inf, d, 0.95, 24, { lattice: 1, dy: 2, m: "w" });
  for (const d of [160, 200]) ctx.towerOn(of, d, 0.95, 22, { lattice: 1, dy: 2, m: "w" });
  ctx.board(180, ctx.footR(180) - 6, 18, 36, 12);
  p3dBlueTower(ctx, 236, ctx.rinAt(236) + 12); // 좌측 폴 옆 파란 탑 (사진 속 큰 파란 기둥)
  ctx.city({ kind: "low", n: 60, r0: 220, r1: 620, h0: 8, h1: 26 });
  ctx.city({ kind: "apt", n: 50, r0: 420, r1: 950, h0: 40, h1: 80 });
  ctx.hills({ n: 9, a: 195, b: 265, r0: 330, r1: 520, s0: 150, s1: 240, h0: 50, h1: 85 }); // 좌측 외야 뒤 야산
  ctx.hills({ n: 8, a: -180, b: 180, r0: 1100, r1: 1400, s0: 200, s1: 320, h0: 80, h1: 140 });
}

// 라팍 파란 탑: 위가 기울어진 큰 파란 판 + 흰 둥근 마크 (로고 대신)
function p3dBlueTower(ctx, deg, r) {
  const { T } = ctx;
  const [dx, dz] = p3dDir(deg);
  const x = P3D.C.x + dx * r;
  const z = P3D.C.z + dz * r;
  const c = p3dCanvas(128, 320);
  const g = c.getContext("2d");
  g.fillStyle = "#1f5fb0";
  g.fillRect(0, 0, 128, 320);
  g.fillStyle = "#2f74c8";
  g.fillRect(0, 0, 128, 40);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 9;
  g.beginPath();
  g.arc(64, 150, 40, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = '900 20px "Pretendard Variable", sans-serif';
  g.textAlign = "center";
  g.fillText("PARK", 64, 250);
  const tex = p3dTex(T, c);
  ctx.tex.push(tex);
  const m = new T.MeshStandardMaterial({ color: "#ffffff", map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.05, roughness: 0.6 });
  ctx.emis.push([m, 0.05, 0.6]);
  const side = new T.MeshStandardMaterial({ color: "#1d4f93", roughness: 0.7 });
  const box = new T.Mesh(new T.BoxGeometry(13, 40, 4), [side, side, side, side, m, side]);
  box.position.set(x, 20, z);
  box.lookAt(0, 20, -10);
  box.rotateZ(-0.09);
  box.castShadow = true;
  ctx.group.add(box);
  ctx.keep.push([x, z, 14]);
}

// 창원: 흰 캔틸레버 지붕, 트인 외야, 흰 격자 조명탑, 뒷산
function p3dChangwon(ctx) {
  const ext = [
    [0.72, "#e9ecee"],
    [0.66, "#9fb4c9"],
    [0, "#c9ced3"],
  ];
  const inf = ctx.sec({ a: -124, b: 124, n: 2, top: 24, ext });
  ctx.sec({ a: 127, b: 233, n: 1, top: 3, depth: 14, kind: "grass", front: 1, ext: [[0, "#c9ced3"]] }); // 트인 외야
  // 캔틸레버 지붕: 위층 뒤쪽만 덮는 얇은 차양 (뒤 기둥에서 안쪽으로 뻗음). 아래 트러스 보이게
  ctx.canopy(inf, { a: -82, b: 82, t0: 0.5, t1: 1.02, dy0: 6.5, dy1: 3.2, th: 0.35, color: "#eef1f3", truss: "w", trussH: -2.4, every: 3 });
  for (const d of [-118, 118]) ctx.towerAt(d, ctx.footR(d) + 6, 42, { lattice: 1, m: "w" });
  for (const d of [152, 208]) ctx.towerAt(d, ctx.rinAt(d) + 22, 40, { lattice: 1, m: "w" });
  ctx.board(180, ctx.rinAt(180) + 24, 5, 30, 11);
  ctx.hills({ n: 16, a: 125, b: 235, r0: 420, r1: 760, s0: 160, s1: 280, h0: 90, h1: 190 }); // 뒷산
  ctx.hills({ n: 10, a: -120, b: 120, r0: 900, r1: 1200, s0: 200, s1: 320, h0: 60, h1: 120 });
  ctx.city({ kind: "low", n: 60, r0: 200, r1: 520, h0: 8, h1: 22, a: -110, b: 110 });
  ctx.city({ kind: "apt", n: 30, r0: 380, r1: 800, h0: 40, h1: 70, a: -100, b: 100 });
  ctx.city({ kind: "tower", n: 14, r0: 360, r1: 620, h0: 110, h1: 175, a: 228, b: 285 }); // 좌측 너머 초고층
}

// 사직: 타원 콘크리트 외벽, 높은 격자 조명탑, 고층 아파트, 옆 실내체육관, 산
function p3dSajik(ctx) {
  const ext = [
    [0.9, "#c4beb2"],
    [0.86, "#9d978a"],
    [0.5, "#bdb7ab"],
    [0.47, "#9d978a"],
    [0, "#b8b2a6"],
  ];
  ctx.sec({ a: -122, b: 122, n: 2, top: 26, ext, band: "#c9c3b7" });
  ctx.sec({ a: 122, b: 238, n: 1, top: 19, ext, band: "#c9c3b7" });
  ctx.fins(0, 360, 4, 25, 1.6, "g", 0, 1.4); // 타원 외벽 콘크리트 기둥 (사직 특유 세로 줄)
  ctx.ring(0, 360, 12.5, 2.4, 1, "#a59f92"); // 중간층 콘코스 띠
  for (const d of [-35, 35, -95, 95, -152, 152]) ctx.towerAt(d, ctx.footR(d) + 8, 56, { lattice: 1, w: 4 });
  ctx.board(180, ctx.footR(180) - 8, 19, 34, 11);
  ctx.gym({ x: -300, z: -290, r: 64, h: 18, capH: 16, sx: 1.3, cap: "#3b78c4" }); // 사직실내체육관: 좌측 외야 너머 파란 지붕
  ctx.city({ kind: "tower", n: 60, r0: 360, r1: 900, h0: 90, h1: 160 });
  ctx.city({ kind: "low", n: 50, r0: 200, r1: 450, h0: 10, h1: 28 });
  ctx.hills({ n: 14, a: 120, b: 260, r0: 900, r1: 1300, s0: 220, s1: 360, h0: 150, h1: 280 });
}

// 광주: 흰 외벽에 빨강·노랑 띠, 한 바퀴 흰 지붕 링 + 트러스, 지붕 조명
function p3dGwangju(ctx) {
  const ext = [
    [0.86, "#f4f3ef"],
    [0.81, "#e1262d"],
    [0.76, "#f6c343"],
    [0, "#efeee9"],
  ];
  const inf = ctx.sec({ a: -122, b: 122, n: 2, top: 28, ext, gap: 5 }); // 층 사이 넓은 상부 콘코스
  const of = ctx.sec({ a: 122, b: 238, n: 1, top: 19, ext });
  ctx.ring(-122, 122, 14, 3.2, 0.9, "#3b3f46"); // 바깥에서 보이는 콘코스 바닥 (어두운 띠)
  ctx.fins(-120, 121, 4, 14, 2.4, "w", 0, 0.8);
  const roof = { t0: 0.55, t1: 1.04, dy0: 4.5, dy1: 2, th: 0.9, color: "#f5f5f2", truss: "w", lights: 1, every: 4, trussH: 3.5 };
  ctx.canopy(inf, roof);
  ctx.canopy(of, roof);
  ctx.board(180, ctx.footR(180) - 8, 21, 34, 11);
  ctx.city({ kind: "low", n: 70, r0: 210, r1: 620, h0: 8, h1: 26 });
  ctx.city({ kind: "apt", n: 50, r0: 420, r1: 950, h0: 40, h1: 80 });
}

// =============================================
// 세상 만들기 (구장 + 땅 + 하늘 + 빛)
// =============================================
function p3dBuildWorld(T, team) {
  const kind = parkKind(team, "KBO");
  const P = P3D_PARKS[kind];
  if (!P) return null;
  const ctx = p3dCtx(T, P, team, kind);
  const scene = new T.Scene();
  scene.add(ctx.group);
  const G = ctx.group;
  const keepTex = [];

  // 땅
  const ground = new T.Mesh(new T.CircleGeometry(3000, 64), new T.MeshStandardMaterial({ color: "#5d6656", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  G.add(ground);
  const plazaR = (P.foot ? Math.max(P.foot.rx || P.foot.r, P.foot.rz || P.foot.r) : 150) + 45;
  const plaza = new T.Mesh(new T.CircleGeometry(plazaR, 64), new T.MeshStandardMaterial({ color: "#9a9890", roughness: 1 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0, P.foot ? P.foot.cz : -45);
  plaza.receiveShadow = true;
  G.add(plaza);
  ctx.keep.push([0, P.foot ? P.foot.cz : -45, plazaR + 10]);

  // 그라운드
  const ft = p3dFieldTex(T, P, ctx.poly);
  keepTex.push(ft);
  // 경계 다각형 모양 그대로 (네모 판이면 관중석 없는 곳에 잔디 모서리가 삐져나옴). 텍스처 좌표는 p3dFieldTex 와 같은 200m 판
  const fg = new T.BufferGeometry();
  {
    const c2 = ctx.poly.map((p) => new T.Vector2(p.x, p.z));
    const tris = T.ShapeUtils.triangulateShape(c2, []);
    const pos = [];
    const uv = [];
    for (const p of ctx.poly) {
      pos.push(p.x, 0.05, p.z);
      uv.push((p.x + 100) / 200, 1 - (p.z + 170) / 200);
    }
    const idx = [];
    for (const t of tris) idx.push(t[0], t[2], t[1]);
    fg.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    fg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    fg.setAttribute("normal", new T.Float32BufferAttribute(ctx.poly.flatMap(() => [0, 1, 0]), 3));
    fg.setIndex(idx);
  }
  const field = new T.Mesh(fg, new T.MeshStandardMaterial({ map: ft, roughness: 0.95, side: T.DoubleSide }));
  field.receiveShadow = true;
  G.add(field);
  // 마운드 볼록
  const mound = new T.Mesh(new T.SphereGeometry(2.74, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: "#b98250", roughness: 1 }));
  mound.scale.y = 0.1;
  mound.position.set(0, 0.05, -18.44);
  mound.receiveShadow = true;
  G.add(mound);

  ctx.walls();
  P.build(ctx);

  // 버퍼 → 메시
  const seatTex = p3dSeatTex(T, ctx.uni, ctx.rng, P.seats);
  const solarTex = p3dSolarTex(T);
  keepTex.push(seatTex, solarTex);
  const stM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide });
  const seatM = new T.MeshStandardMaterial({ map: seatTex, vertexColors: true, roughness: 0.9, side: T.DoubleSide });
  const solarM = new T.MeshStandardMaterial({ map: solarTex, roughness: 0.35, metalness: 0.4, side: T.DoubleSide });
  const glassM = new T.MeshStandardMaterial({ color: "#cfe6ff", emissive: "#bfe0ff", emissiveIntensity: 0.4, transparent: true, opacity: 0.75, side: T.DoubleSide });
  ctx.emis.push([glassM, 0.4, 0.9]);
  // 돔 막: 프런트 탭(밖에서 봄)은 반투명이라 안이 보임, 경기 화면(안에서 봄)은 불투명 + 밤엔 천장이 조명 받은 회색
  const domeM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide, emissive: "#cfd6de", emissiveIntensity: 0 });
  ctx.emis.push([domeM, 0, 0.42]);
  for (const [b, m, noCast] of [
    [ctx.B.st, stM],
    [ctx.B.seat, seatM],
    [ctx.B.solar, solarM],
    [ctx.B.glass, glassM, 1],
    [ctx.B.dome, domeM, 1], // 돔은 그림자 안 드리움 (안 그러면 그라운드가 통째로 어두워짐)
  ]) {
    const mesh = p3dMesh(T, b, m);
    if (!mesh) continue;
    if (noCast) mesh.castShadow = false;
    G.add(mesh);
  }

  // 철골 (한 색에 한 번 그리기)
  const unit = new T.BoxGeometry(1, 1, 1);
  const beamMat = {
    w: new T.MeshStandardMaterial({ color: "#f2f3f4", roughness: 0.5, metalness: 0.2 }),
    g: new T.MeshStandardMaterial({ color: "#6f7782", roughness: 0.6, metalness: 0.3 }),
    k: new T.MeshStandardMaterial({ color: "#23262c", roughness: 0.7 }),
    s: new T.MeshStandardMaterial({ color: "#c9d0d8", roughness: 0.3, metalness: 0.7 }),
    d: new T.MeshStandardMaterial({ color: "#c9d0d8", roughness: 0.3, metalness: 0.7 }),
    y: new T.MeshStandardMaterial({ color: "#f0c419", roughness: 0.5 }),
  };
  const o = new T.Object3D();
  const up = new T.Vector3(0, 1, 0);
  const va = new T.Vector3();
  const vb = new T.Vector3();
  const vd = new T.Vector3();
  for (const key of Object.keys(ctx.beams)) {
    const list = ctx.beams[key];
    if (!list.length) continue;
    const im = new T.InstancedMesh(unit, beamMat[key], list.length);
    list.forEach(([a, b, w], i) => {
      va.set(a[0], a[1], a[2]);
      vb.set(b[0], b[1], b[2]);
      vd.subVectors(vb, va);
      const len = Math.max(0.01, vd.length());
      o.position.addVectors(va, vb).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(up, vd.normalize());
      o.scale.set(w, len, w);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.castShadow = key !== "d";
    im.receiveShadow = true;
    G.add(im);
  }

  // 조명 판
  const lampTex = p3dLampTex(T);
  keepTex.push(lampTex);
  const headM = new T.MeshStandardMaterial({ color: "#2a2f38", emissive: "#fff2d6", emissiveMap: lampTex, emissiveIntensity: 0.3, roughness: 0.5 });
  ctx.emis.push([headM, 0.25, 4]);
  if (ctx.heads.length) {
    const im = new T.InstancedMesh(unit, headM, ctx.heads.length);
    ctx.heads.forEach((h, i) => {
      o.position.set(h.p[0], h.p[1], h.p[2]);
      o.scale.set(1, 1, 1);
      o.quaternion.identity();
      o.lookAt(h.to[0], h.to[1], h.to[2]);
      o.scale.set(h.w, h.h, 0.7);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    G.add(im);
  }

  // 주변 건물
  const bclass = {
    apt: { base: "#d9d6cf", rep: [8, 18] },
    tower: { base: "#b9c2cc", rep: [4, 40] },
    low: { base: "#bdb6aa", rep: [5, 5] },
  };
  const bgeo = new T.BoxGeometry(1, 1, 1);
  bgeo.translate(0, 0.5, 0);
  for (const k of Object.keys(ctx.blds)) {
    const list = ctx.blds[k];
    if (!list.length) continue;
    const wt = p3dWinTex(T, ctx.rng, bclass[k].base);
    for (const t of [wt.map, wt.glow]) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(bclass[k].rep[0], bclass[k].rep[1]);
      keepTex.push(t);
    }
    const m = new T.MeshStandardMaterial({ map: wt.map, emissive: "#ffffff", emissiveMap: wt.glow, emissiveIntensity: 0, roughness: 0.8 });
    ctx.emis.push([m, 0, 1.1]);
    const im = new T.InstancedMesh(bgeo, m, list.length);
    list.forEach((b, i) => {
      o.position.set(b.x, 0, b.z);
      o.quaternion.setFromAxisAngle(up, b.rot);
      o.scale.set(b.w, b.h, b.d);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    G.add(im);
  }
  // 산
  if (ctx.hillsList.length) {
    const hm = new T.MeshStandardMaterial({ color: "#3b5a3e", roughness: 1, flatShading: true });
    const im = new T.InstancedMesh(new T.SphereGeometry(1, 20, 10), hm, ctx.hillsList.length);
    ctx.hillsList.forEach((h, i) => {
      o.position.set(h.x, -h.h * 0.2, h.z);
      o.quaternion.identity();
      o.scale.set(h.rad, h.h, h.rad * 0.8);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.receiveShadow = true;
    G.add(im);
  }

  // 주자 표시 (경기 중 개입 화면)
  const runM = new T.MeshStandardMaterial({ color: "#ffd978", emissive: "#f0b83c", emissiveIntensity: 1.6 });
  const runners = [
    [P3D.base, -P3D.base],
    [0, -2 * P3D.base],
    [-P3D.base, -P3D.base],
  ].map(([x, z]) => {
    const m = new T.Mesh(new T.OctahedronGeometry(1.3), runM);
    m.position.set(x, 2.2, z);
    m.scale.y = 1.5;
    m.visible = false;
    G.add(m);
    return m;
  });

  // 빛
  const hemi = new T.HemisphereLight("#bcd3ee", "#6b5a44", 1);
  const sun = new T.DirectionalLight("#ffffff", 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -220;
  sc.right = 220;
  sc.top = 220;
  sc.bottom = -220;
  sc.near = 10;
  sc.far = 900;
  sc.updateProjectionMatrix();
  sun.shadow.normalBias = 0.6;
  sun.shadow.bias = -0.0004;
  sun.target.position.set(0, 0, -45);
  const fill = new T.DirectionalLight("#9fc0ff", 0.4);
  fill.position.set(200, 120, -300);
  scene.add(hemi, sun, sun.target, fill);

  const skies = {
    day: p3dSkyTex(T, ["#2f63a3", "#8fbbe3", "#f3d2a6", "#a9a495"]),
    night: p3dSkyTex(T, ["#02040a", "#0a1530", "#22355a", "#0b0f18"]),
  };
  keepTex.push(skies.day, skies.night);

  const fogs = { day: new T.Fog("#e6d6bd", 700, 2600), night: new T.Fog("#0c1628", 700, 2600) };
  const cams = {};
  const W = {
    T,
    team,
    kind,
    P,
    scene,
    keepTex,
    mode(m) {
      const night = m === "night";
      scene.background = night ? skies.night : skies.day;
      scene.fog = night ? fogs.night : fogs.day;
      hemi.color.set(night ? "#3a5180" : "#c5daf2");
      hemi.groundColor.set(night ? "#1c1a16" : "#6b5a44");
      hemi.intensity = night ? 0.55 : 1.1;
      // 낮: 늦은 오후 해 / 밤: 조명탑 빛을 위에서 내리꽂는 빛 하나로
      if (night) sun.position.set(40, 300, 60);
      else sun.position.set(-250, 190, 170);
      sun.color.set(night ? "#fff4e2" : "#ffdcae");
      sun.intensity = night ? 2.4 : 2.9;
      fill.intensity = night ? 0.35 : 0.45;
      for (const [mat, d, n] of ctx.emis) mat.emissiveIntensity = night ? n : d;
      W.night = night;
    },
    // 밖에서 볼 때 돔 반투명 (고척만 해당)
    see(out) {
      domeM.transparent = !!out;
      domeM.opacity = out ? 0.2 : 1;
      domeM.depthWrite = !out;
      domeM.needsUpdate = true;
      beamMat.d.transparent = !!out;
      beamMat.d.opacity = out ? 0.55 : 1;
      beamMat.d.needsUpdate = true;
    },
    bases(s) {
      runners.forEach((m, i) => (m.visible = !!s && s[i] === "1"));
    },
    camera(view, orb) {
      const cam = cams[view] || (cams[view] = new T.PerspectiveCamera(40, 16 / 9, 1, 6000));
      const b = P3D.base;
      if (view === "front") {
        const c = P.cam;
        const yaw = ((orb && orb.yaw != null ? orb.yaw : c.yaw) * Math.PI) / 180;
        const pitch = ((orb && orb.pitch != null ? orb.pitch : c.pitch) * Math.PI) / 180;
        const tz = P.foot ? P.foot.cz : -45;
        cam.fov = 30;
        cam.position.set(Math.sin(yaw) * Math.cos(pitch) * c.dist, Math.sin(pitch) * c.dist + 10, tz + Math.cos(yaw) * Math.cos(pitch) * c.dist);
        cam.lookAt(0, 6, tz);
      } else if (view === "live") {
        // 구장마다 특징(몬스터월·빅보드·돔 천장·뒷산)이 보이는 자리. 다이아몬드(주자 표시)는 항상 화면 안
        const L = P.live || {};
        const p = L.p || [0, 24, 50];
        const t = L.t || [0, 4, -62];
        cam.fov = L.fov || 46;
        cam.position.set(p[0], p[1], p[2]);
        cam.lookAt(t[0], t[1], t[2]);
      } else if (P3D_CP[view]) {
        const c = P3D_CP[view];
        cam.fov = c.fov;
        cam.position.set(c.p[0], c.p[1], c.p[2]);
        cam.lookAt(c.t[0], c.t[1], c.t[2]);
      } else if (view === "r1") {
        // 1루 접전: 1루 쪽 파울 지역에서 3루 쪽을 봄 (홈이 왼쪽, 1루가 오른쪽)
        const a = [b * 0.82, -b * 0.82];
        cam.fov = 40;
        cam.position.set(a[0] + Math.SQRT1_2 * 10, 1.5, a[1] + Math.SQRT1_2 * 10);
        cam.lookAt(a[0], 3.2, a[1]);
      } else {
        // 2루 도루: 우중간 쪽에서 홈 쪽을 봄 (1루가 왼쪽, 2루가 오른쪽)
        const a = [b * 0.2, -b * 1.8];
        cam.fov = 40;
        cam.position.set(a[0] + Math.SQRT1_2 * 10, 1.5, a[1] - Math.SQRT1_2 * 10);
        cam.lookAt(a[0], 3.2, a[1]);
      }
      cam.updateProjectionMatrix();
      return cam;
    },
    dispose() {
      scene.traverse((ch) => {
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) for (const m of [ch.material].flat()) m.dispose();
      });
      for (const t of keepTex) t.dispose();
      for (const t of ctx.tex) t.dispose();
    },
  };
  // 고정된 물체는 행렬 한 번만 계산
  scene.traverse((ch) => {
    if (ch !== sun && ch !== sun.target && !runners.includes(ch)) {
      ch.updateMatrix();
      ch.matrixAutoUpdate = false;
    }
  });
  scene.updateMatrixWorld(true);
  return W;
}

function p3dWorld(T, team) {
  if (p3dWorlds.has(team)) {
    const w = p3dWorlds.get(team);
    p3dWorlds.delete(team); // 최근 쓴 걸 뒤로
    p3dWorlds.set(team, w);
    return w;
  }
  const t0 = performance.now();
  const w = p3dBuildWorld(T, team);
  if (!w) return null;
  p3dWorlds.set(team, w);
  while (p3dWorlds.size > P3D.maxWorlds) {
    const [k, old] = p3dWorlds.entries().next().value;
    old.dispose();
    p3dWorlds.delete(k);
  }
  if (window.P3D_DEBUG) console.log(`구장 3D ${team} ${Math.round(performance.now() - t0)}ms`);
  return w;
}

// 렌더러로 그리고 그 캔버스 돌려줌 (곧바로 복사해서 써야 함)
function p3dDraw(gl, W, cam, w, h) {
  const r = gl.r;
  const sz = r.getSize(new gl.T.Vector2());
  if (sz.x !== w || sz.y !== h) r.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  r.toneMappingExposure = W.night ? 1.05 : 1.0;
  r.render(W.scene, cam);
  return r.domElement;
}

// =============================================
// 밖에서 부르는 것
// =============================================

// 그림 한 장 (캐시). view: front(낮) · live(밤, extra = 주자 "101") · r1 · r2 (판독, 밤) · cpb · cpp (직접 승부, 밤)
async function p3dShot(team, view, w, h, extra) {
  const key = `${team}|${view}|${w}|${h}|${extra || ""}`;
  if (p3dShots.has(key)) return p3dShots.get(key);
  if (!p3dHas(team)) return null;
  const T = await p3dLoad();
  if (!T) return null;
  const gl = p3dRenderer(T);
  if (!gl) return null;
  let out = null;
  try {
    const W = p3dWorld(T, team);
    if (!W) return null;
    W.mode(view === "front" ? "day" : "night");
    W.see(view === "front");
    W.bases(view === "live" ? extra : "");
    const ss = view === "r1" || view === "r2" ? 2 : 1; // 작은 그림은 크게 그려서 줄임 (계단 줄이기)
    const src = p3dDraw(gl, W, W.camera(view), w * ss, h * ss);
    out = p3dCanvas(w, h);
    const g = out.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.drawImage(src, 0, 0, w, h);
  } catch (e) {
    console.error("구장 3D 그리기 실패 (park3d.js)", e);
    return null;
  }
  p3dShots.set(key, out);
  while (p3dShots.size > P3D.maxShots) p3dShots.delete(p3dShots.keys().next().value);
  return out;
}

// 화면 캔버스에 3D 구장 (도트 그림 위에 덮음). 프런트 탭이면 드래그로 돌림
function p3dPaint(cv, team, view, extra) {
  if (!p3dHas(team)) return;
  p3dShot(team, view, cv.width, cv.height, extra).then((img) => {
    if (!img || !cv.isConnected) return;
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.drawImage(img, 0, 0, cv.width, cv.height);
    cv.classList.add("is-3d");
    if (view === "front") p3dOrbit(cv, team);
  });
}

// 프런트 탭: 드래그로 돌려 보기 + 천천히 저절로 돔 (움직임 줄이기 설정이면 안 돎)
function p3dOrbit(cv, team) {
  if (cv.dataset.orbit) return;
  cv.dataset.orbit = "1";
  const gl = p3dGL;
  if (!gl) return;
  const P = P3D_PARKS[parkKind(team, "KBO")];
  const st = p3dOrbits[team] || (p3dOrbits[team] = { yaw: P.cam.yaw, pitch: P.cam.pitch });
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx2 = cv.getContext("2d");
  let drag = null;
  let idleAt = 0;
  let seen = true;
  let last = performance.now();
  let dirty = false;
  const draw = () => {
    const W = p3dWorlds.get(team) || p3dWorld(gl.T, team);
    if (!W) return;
    W.mode("day");
    W.see(true);
    W.bases("");
    const src = p3dDraw(gl, W, W.camera("front", st), cv.width, cv.height);
    ctx2.drawImage(src, 0, 0);
  };
  cv.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, y: e.clientY };
    cv.setPointerCapture(e.pointerId);
    cv.classList.add("is-drag");
  });
  cv.addEventListener("pointermove", (e) => {
    if (!drag) return;
    st.yaw -= (e.clientX - drag.x) * 0.35;
    st.pitch = Math.max(8, Math.min(62, st.pitch + (e.clientY - drag.y) * 0.2));
    drag = { x: e.clientX, y: e.clientY };
    dirty = true;
  });
  const end = () => {
    drag = null;
    idleAt = performance.now();
    cv.classList.remove("is-drag");
  };
  cv.addEventListener("pointerup", end);
  cv.addEventListener("pointercancel", end);
  cv.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: 6, ArrowRight: -6 }[e.key];
    if (!k) return;
    e.preventDefault();
    st.yaw += k;
    dirty = true;
    idleAt = performance.now();
  });
  if ("IntersectionObserver" in window) new IntersectionObserver(([en]) => (seen = en.isIntersecting)).observe(cv);
  const tick = (now) => {
    if (!cv.isConnected) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!calm && !drag && seen && !document.hidden && now - idleAt > 4000) {
      st.yaw += dt * 3; // 1초에 3도
      dirty = true;
    }
    if (dirty && seen) {
      dirty = false;
      draw();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// 경기 중 개입 배경 캔버스 (live.js)
function p3dLiveBgHtml(L) {
  const k = MGR_KBO.indexOf(L.g.home);
  if (k < 0) return "";
  const b = (L.b || []).map((x) => (x ? 1 : 0)).join("");
  return `<canvas class="mgr-park mgr-live-bg" width="960" height="400" data-k="${k}" data-v="live" data-b="${b}" aria-hidden="true"></canvas>`;
}
