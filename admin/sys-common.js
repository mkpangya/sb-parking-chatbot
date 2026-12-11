"use strict";
/* ───────────────────────────────────────────────────────────────
   공통 메뉴·권한 (시스템 관리)
   - 취약점점검솔루션(VULN-HUB)·거주자주차 프로그램과 같은 구성:
     메뉴 코드 M##_## · 대분류 NAV_L1 › 중분류 NAV_L2 › 화면 · 표준 역할 · 행위 8종
     · 권한 신청→승인(본인 승인 불가) · 권한 변경 이력(해시 체인) · 계정 정책 · 공통코드 · 사용자 의견
   - 기준: 개발가이드라인 v1.0 제3장(권한·메뉴관리 공통 설계), 제4장(공통코드), 제5장(화면 표준)
   - 이 파일은 정적 시험판입니다. 값은 작업 DB(브라우저 임시 저장)에만 기록되며
     실제 접근 통제·위변조 방지는 Python + PostgreSQL 서버 전환 때 서버에서 처리해야 합니다.
   ─────────────────────────────────────────────────────────────── */

const SYS_ACTS = [["read", "조회"], ["create", "등록"], ["update", "수정"], ["delete", "삭제"],
                  ["download", "다운로드"], ["print", "출력"], ["unmask", "원문조회"], ["approve", "결재"]];
const SYS_ACT_NAME = Object.fromEntries(SYS_ACTS);

// 화면 메뉴: 코드, 기본 이름, 화면(view), 개인정보 처리 여부, 기본 중분류, 순서, 설명
const SYS_MENUS = [
  ["M01_01", "대시보드",              "dash",     0, "L2_DASH",    10, "FAQ 현황과 확인이 필요한 항목을 한눈에 봅니다. 숫자를 누르면 해당 목록으로 이동합니다."],
  ["M02_01", "FAQ 관리",              "faq",      0, "L2_FAQ",     10, "챗봇이 안내할 질문과 답변을 등록·수정합니다. 답변 내용은 이 화면에서 다룹니다."],
  ["M02_02", "정확도 관리",           "qa",       0, "L2_FAQ",     20, "질문이 올바른 답 하나를 찾아가는지 시험하고, 연결 낱말과 품질을 계속 다듬습니다."],
  ["M02_03", "할인·감면",             "disc",     0, "L2_DATA",    10, "챗봇이 안내하는 할인·감면 유형과 확인 방법을 관리합니다."],
  ["M03_01", "센터·문의처",           "contact",  0, "L2_INFO",    10, "챗봇 하단에 표시되는 센터 연락처와 문의처를 관리합니다."],
  ["M03_02", "DB 불러오기·내보내기",  "out",      0, "L2_PUB",     10, "작업 DB를 불러오고, 내부 보관용·공개용 DB를 내려받습니다."],
  ["M09_01", "직원 계정 관리",        "acc",      1, "L2_ACCOUNT", 10, "1인 1계정 원칙입니다. 계정을 만든 뒤 역할은 '권한 신청·승인'에서 부여합니다. 모든 변경은 권한 변경 이력에 남습니다."],
  ["M09_02", "권한 신청·승인",        "preq",     0, "L2_ACCOUNT", 20, "본인 권한도 신청할 수 있지만, 신청한 사람과 대상자는 승인할 수 없습니다. 특수권한은 최대 365일까지만 줍니다."],
  ["M09_03", "메뉴·권한표 관리",      "matrix",   0, "L2_ACCOUNT", 30, "역할별로 메뉴에서 할 수 있는 일(조회·등록·수정·삭제·다운로드·출력·원문조회·결재)을 정합니다. 바꿀 때는 사유와 결재 문서번호가 필요합니다."],
  ["M09_06", "권한 변경 이력 조회",   "phist",    0, "L2_ACCOUNT", 40, "계정 생성·수정·잠금 해제, 역할 부여·말소, 권한표·메뉴·정책·공통코드 변경 내역입니다. 수정·삭제할 수 없고 3년 이상 보관합니다."],
  ["M09_07", "계정 정책",             "policy",   0, "L2_POLICY",  10, "비밀번호 규칙, 인증 실패 잠금, 무작업 자동 로그아웃 기준입니다. 내부관리계획의 기준과 같거나 더 엄격하게 정하세요."],
  ["M09_04", "공통코드",              "codes",    0, "L2_POLICY",  20, "센터·분류·상태처럼 여러 화면이 함께 쓰는 값 목록입니다. 쓰이고 있는 코드는 이름을 바꾸거나 사용 중지할 수 없습니다."],
  ["M09_09", "메뉴 구성 관리",        "navcfg",   0, "L2_POLICY",  30, "좌측 메뉴의 대분류·중분류 이름과 순서, 각 화면의 표시 이름과 위치를 정합니다. 권한은 바뀌지 않습니다(권한은 '메뉴·권한표 관리')."],
  ["M09_05", "접속기록 조회",         "log",      0, "L2_AUDIT",   10, "로그인·로그아웃·권한 저장 같은 접속기록과 데이터 변경 이력입니다. 접속기록은 2년 이상 보관합니다."],
  ["M09_08", "사용자 의견",           "feedback", 0, "L2_AUDIT",   20, "화면마다 오른쪽 아래 '의견 보내기'로 들어온 의견입니다. 처리 상태를 기록합니다."]
];
const SYS_NAV_L1 = [["L1_DASH", "대시보드", 10], ["L1_ANS", "답변 관리", 20], ["L1_BASE", "기준정보·공개", 30], ["L1_SYS", "시스템 관리", 90]];
const SYS_NAV_L2 = [["L2_DASH", "현황", "L1_DASH", 10], ["L2_FAQ", "FAQ·정확도", "L1_ANS", 10], ["L2_DATA", "안내 자료", "L1_ANS", 20],
                    ["L2_INFO", "기준정보", "L1_BASE", 10], ["L2_PUB", "공개 반영", "L1_BASE", 20],
                    ["L2_ACCOUNT", "계정·권한", "L1_SYS", 10], ["L2_POLICY", "정책·기준정보", "L1_SYS", 20], ["L2_AUDIT", "보안감사", "L1_SYS", 30]];
// 꼭 있어야 하는 메뉴 (사용 중지 불가: 다시 켤 수 없게 되는 것을 막음)
const SYS_REQUIRED_MENUS = ["M01_01", "M09_03", "M09_09"];

// 표준 역할 (가이드라인 3-2): 코드, 이름, 설명, 특수권한, 최대 기간(일), 권한표 고정
const SYS_ROLES = [
  ["SUPER_ADMIN", "최고관리자", "모든 기능. 설치 계정(계정 구분 '최고관리자')만 가지며 신청·승인으로는 줄 수 없음", 1, 365, 1],
  ["SYS_ADMIN",   "시스템관리자", "업무 전체 + 계정·메뉴·정책 관리 + 권한 승인. 처리 사유 필수", 1, 365, 1],
  ["BIZ_MGR",     "업무관리자(팀장)", "FAQ 전체 관리, 권한 승인, 접속기록 월간 점검 확인", 1, 365, 0],
  ["STAFF",       "업무 담당자", "자기 센터 FAQ·정확도 관리, 권한 신청", 0, 0, 0],
  ["VIEWER",      "조회 전용", "현황·FAQ 조회만", 0, 0, 0],
  ["AUDITOR",     "접속기록 점검자", "접속기록·권한 이력 점검(확인은 다른 사람)", 1, 365, 0]
];
const SYS_ROLE = Object.fromEntries(SYS_ROLES.map(r => [r[0], { code: r[0], name: r[1], desc: r[2], priv: !!r[3], max: r[4], locked: !!r[5] }]));
// 전체 센터 범위로 일하는 역할 (나머지는 자기 센터만)
const SYS_GLOBAL_ROLES = ["SUPER_ADMIN", "SYS_ADMIN", "BIZ_MGR"];

// 공통코드 그룹: 코드, 이름, 설명, 화면에서 수정 가능
const SYS_CODE_GROUPS = [
  ["NAV_L1", "메뉴 대분류", "좌측 메뉴 대분류. '메뉴 구성 관리'에서 수정", 0],
  ["NAV_L2", "메뉴 중분류", "좌측 메뉴 중분류. '메뉴 구성 관리'에서 수정", 0],
  ["CENTER", "센터 구분", "FAQ 담당 센터. 계정의 담당 센터·FAQ 권한 범위에 쓰여 화면에서 바꿀 수 없음", 0],
  ["FAQ_STATUS", "FAQ 상태", "확정·조건부·문의. 대시보드 집계 규칙에 쓰여 화면에서 바꿀 수 없음", 0],
  ["FAQ_CAT", "FAQ 분류", "FAQ 분류 목록", 1],
  ["LOT_TYPE", "주차장 구분", "관련 주차장의 노상·노외·부설 구분", 1],
  ["FB_STATUS", "의견 처리 상태", "사용자 의견 처리 단계", 1]
];

// 계정 정책 (VULN-HUB AccountPolicy와 같은 항목·기본값). applied=이 시험판에서 실제로 적용되는지
const SYS_POLICY = [
  ["min_length", "비밀번호 최소 길이", 8, 8, 20, 1],
  ["max_length", "비밀번호 최대 길이", 20, 12, 64, 1],
  ["min_char_types", "문자 종류(대·소·숫자·특수) 최소 개수", 3, 2, 4, 1],
  ["password_max_age_days", "비밀번호 변경 주기(일)", 90, 30, 180, 1],
  ["password_history", "재사용 금지 이전 비밀번호 수", 3, 0, 10, 1],
  ["max_failed_logins", "인증 실패 허용 횟수", 5, 3, 10, 1],
  ["lock_minutes", "잠금 시간(분, 0=관리자 해제)", 0, 0, 60, 0],
  ["idle_timeout_minutes", "무작업 자동 로그아웃(분)", 30, 5, 60, 1],
  ["inactive_disable_days", "장기 미사용 비활성(일)", 90, 30, 365, 0],
  ["allow_concurrent_sessions", "중복 로그인 허용 (0=불허, 1=허용)", 0, 0, 1, 0],
  ["privileged_review_days", "특수권한 재검토 주기(일)", 90, 30, 180, 0]
];
const SYS_HIST_TYPES = {
  SEED: "초기 설정", ACCOUNT_CREATE: "계정 생성", ACCOUNT_UPDATE: "계정 수정", ACCOUNT_DELETE: "계정 삭제",
  ACCOUNT_UNLOCK: "잠금 해제", PW_RESET: "임시 비밀번호 지정", REQ: "권한 신청", GRANT: "역할 부여", REVOKE: "역할 말소",
  REJECT: "신청 반려", MATRIX: "권한표 변경", MENU: "메뉴 변경", POLICY: "정책 변경", CODE: "공통코드 변경"
};

/* ───── 저장 구조 (작업 DB 전용, 공개용 DB에는 넣지 않음) ───── */
const SYS_TABLES = ["sys_code_group", "sys_code", "sys_menu", "sys_perm", "sys_grant", "sys_perm_req", "sys_hist", "sys_policy", "sys_pw_hist", "sys_feedback"];
function sysSchema() {
  db.run("CREATE TABLE IF NOT EXISTS sys_code_group (grp TEXT PRIMARY KEY, name TEXT, descr TEXT, editable INTEGER)");
  db.run("CREATE TABLE IF NOT EXISTS sys_code (grp TEXT, code TEXT, name TEXT, parent TEXT, sort INTEGER, active INTEGER DEFAULT 1, PRIMARY KEY (grp, code))");
  db.run("CREATE TABLE IF NOT EXISTS sys_menu (code TEXT PRIMARY KEY, name TEXT, l2 TEXT, sort INTEGER, active INTEGER DEFAULT 1)");
  db.run("CREATE TABLE IF NOT EXISTS sys_perm (role TEXT, menu TEXT, acts TEXT, PRIMARY KEY (role, menu))");
  db.run(`CREATE TABLE IF NOT EXISTS sys_grant (id INTEGER PRIMARY KEY AUTOINCREMENT, login_id TEXT, role TEXT,
    valid_from TEXT, valid_to TEXT, granted_by TEXT, granted_at TEXT, req_id INTEGER, revoked_at TEXT, revoked_by TEXT)`);
  db.run(`CREATE TABLE IF NOT EXISTS sys_perm_req (id INTEGER PRIMARY KEY AUTOINCREMENT, requested_at TEXT, requester TEXT,
    target TEXT, role TEXT, rtype TEXT, valid_to TEXT, reason TEXT, status TEXT DEFAULT 'PENDING', approver TEXT, decided_at TEXT, note TEXT)`);
  db.run(`CREATE TABLE IF NOT EXISTS sys_hist (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, actor TEXT, target TEXT, ctype TEXT,
    role TEXT, menu TEXT, before TEXT, after TEXT, reason TEXT, doc_no TEXT, prev_hash TEXT, hash TEXT)`);
  db.run("CREATE TABLE IF NOT EXISTS sys_policy (k TEXT PRIMARY KEY, v INTEGER)");
  db.run("CREATE TABLE IF NOT EXISTS sys_pw_hist (id INTEGER PRIMARY KEY AUTOINCREMENT, login_id TEXT, salt TEXT, hash TEXT, iter INTEGER, at TEXT)");
  db.run(`CREATE TABLE IF NOT EXISTS sys_feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, who TEXT, screen TEXT, body TEXT,
    status TEXT DEFAULT '접수', note TEXT, done_by TEXT, done_at TEXT)`);
}
async function sysSeed() {
  const empty = t => rows(`SELECT COUNT(*) AS n FROM ${t}`)[0].n === 0;
  if (empty("sys_code_group")) SYS_CODE_GROUPS.forEach(g => db.run("INSERT INTO sys_code_group VALUES (?,?,?,?)", g));
  if (empty("sys_code")) {
    const put = (grp, list) => list.forEach((x, i) => db.run("INSERT INTO sys_code (grp,code,name,parent,sort,active) VALUES (?,?,?,?,?,1)",
      [grp, x[0], x[1], x[2] || "", x[3] || (i + 1) * 10]));
    put("NAV_L1", SYS_NAV_L1.map(x => [x[0], x[1], "", x[2]]));
    put("NAV_L2", SYS_NAV_L2.map(x => [x[0], x[1], x[2], x[3]]));
    put("CENTER", CENTERS.map((c, i) => ["C" + pad(i + 1), c]));
    put("FAQ_STATUS", STATUS.map((c, i) => ["S" + pad(i + 1), c]));
    put("FAQ_CAT", CATS.map((c, i) => ["K" + pad(i + 1), c]));
    put("LOT_TYPE", LOTS.map((c, i) => ["P" + pad(i + 1), c]));
    put("FB_STATUS", ["접수", "검토 중", "반영", "보류"].map((c, i) => ["F" + pad(i + 1), c]));
  }
  if (empty("sys_menu")) SYS_MENUS.forEach(m => db.run("INSERT INTO sys_menu (code,name,l2,sort,active) VALUES (?,?,?,?,1)", [m[0], m[1], m[4], m[5]]));
  if (empty("sys_perm")) {
    const d = sysDefaultMatrix();
    Object.entries(d).forEach(([role, mm]) => Object.entries(mm).forEach(([menu, acts]) =>
      db.run("INSERT INTO sys_perm (role,menu,acts) VALUES (?,?,?)", [role, menu, acts.join(",")])));
  }
  if (empty("sys_policy")) SYS_POLICY.forEach(p => db.run("INSERT INTO sys_policy VALUES (?,?)", [p[0], p[2]]));
  if (empty("sys_grant")) {
    // 기존 사업장 관리자 계정은 '업무 담당자' 역할로 옮김 (최고관리자는 계정 구분으로 자동 부여)
    const now = nowStamp();
    rows("SELECT login_id, role FROM admin_account").filter(a => a.role !== "super").forEach(a =>
      db.run("INSERT INTO sys_grant (login_id,role,valid_from,valid_to,granted_by,granted_at) VALUES (?,?,?,?,?,?)",
        [a.login_id, "STAFF", now.slice(0, 10), "", "system(초기 이관)", now]));
  }
  if (empty("sys_hist")) await sysHist({ type: "SEED", after: "공통 메뉴·역할·권한표·정책 기본값 설정", reason: "공통 메뉴 도입(개발가이드라인 v1.0 제3장)", actor: "system" });
}
function sysDefaultMatrix() {
  const ALL = SYS_ACTS.map(a => a[0]), m = {};
  SYS_ROLES.forEach(r => m[r[0]] = {});
  const base = code => ALL.filter(a => (a !== "unmask" || sysMenuPii(code)) && a !== "approve");
  SYS_MENUS.forEach(([c]) => {
    m.SUPER_ADMIN[c] = base(c).concat(["M09_02", "M09_05"].includes(c) ? ["approve"] : []);
    m.SYS_ADMIN[c] = base(c).concat(["M09_02", "M09_05"].includes(c) ? ["approve"] : []);
  });
  Object.assign(m.BIZ_MGR, { M01_01: ["read"], M02_01: ["read", "create", "update", "delete", "download"], M02_02: ["read", "create", "update", "delete"],
    M02_03: ["read", "create", "update", "delete"], M03_01: ["read"], M03_02: ["read"], M09_02: ["read", "create", "approve"],
    M09_05: ["read", "approve"], M09_06: ["read"], M09_08: ["read", "update"], M09_04: ["read"] });
  Object.assign(m.STAFF, { M01_01: ["read"], M02_01: ["read", "create", "update"], M02_02: ["read", "create", "update", "delete"],
    M02_03: ["read", "update"], M09_02: ["read", "create"] });
  Object.assign(m.VIEWER, { M01_01: ["read"], M02_01: ["read"], M02_02: ["read"], M02_03: ["read"] });
  Object.assign(m.AUDITOR, { M01_01: ["read"], M09_05: ["read", "create", "download"], M09_06: ["read", "download"] });
  return m;
}
const sysMenuDef = code => SYS_MENUS.find(m => m[0] === code);
const sysMenuPii = code => !!(sysMenuDef(code) || [])[3];
const sysMenuOfView = v => (SYS_MENUS.find(m => m[2] === v) || [])[0];
const sysViewOfMenu = c => (sysMenuDef(c) || [])[2];

/* ───── 화면 시작 시 (DB를 읽은 뒤 한 번) ───── */
async function sysAfterLoad() {
  sysSchema();
  await sysSeed();
  sysApplyCodes();
  sysRuleText();
}
function sysApplyCodes() {
  const names = grp => rows("SELECT name FROM sys_code WHERE grp=? AND active=1 ORDER BY sort, code", [grp]).map(r => r.name);
  const set = (arr, grp) => { const n = names(grp); if (n.length) arr.splice(0, arr.length, ...n); };
  set(CATS, "FAQ_CAT"); set(LOTS, "LOT_TYPE");
}

/* ───── 권한 판단 ───── */
const sysToday = () => nowStamp().slice(0, 10);
function sysRolesOf(loginId) {
  if (!db || !loginId) return [];
  const a = accounts.find(x => x.loginId === loginId), s = new Set();
  if (a && a.role === "super") s.add("SUPER_ADMIN");
  const t = sysToday();
  rows(`SELECT role FROM sys_grant WHERE login_id=? AND revoked_at IS NULL AND (valid_from IS NULL OR valid_from<=?)
        AND (valid_to IS NULL OR valid_to='' OR valid_to>=?)`, [loginId, t, t]).forEach(r => s.add(r.role));
  return [...s];
}
const sysMyRoles = () => me ? sysRolesOf(me.loginId) : [];
const sysHasRole = (...rs) => sysMyRoles().some(r => rs.includes(r));
const sysGlobal = () => sysHasRole(...SYS_GLOBAL_ROLES);
function sysActs(role, menu) {
  if (SYS_ROLE[role] && SYS_ROLE[role].locked) return (sysDefaultMatrix()[role][menu] || []);
  const r = rows("SELECT acts FROM sys_perm WHERE role=? AND menu=?", [role, menu])[0];
  return r && r.acts ? r.acts.split(",") : [];
}
function sysMenuActive(code) { const r = rows("SELECT active FROM sys_menu WHERE code=?", [code])[0]; return !r || !!r.active; }
function sysCan(menu, act = "read") {
  if (!me || !db || !menu) return false;
  if (!sysMenuActive(menu)) return false;
  return sysMyRoles().some(r => sysActs(r, menu).includes(act));
}
function sysFirstView() {
  const m = sysNavModel().flatMap(b => b.groups.flatMap(g => g.items)).find(it => sysCan(it.code));
  return m ? sysViewOfMenu(m.code) : null;
}

/* ───── 권한 변경 이력 (추가만, 해시 체인) ───── */
async function sysSha256(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return bytesToHex(new Uint8Array(b));
}
const sysHistRow = r => [r.at, r.actor, r.target, r.ctype, r.role, r.menu, r.before, r.after, r.reason, r.doc_no].map(v => v ?? "").join("|");
async function sysHist(o) {
  const prev = rows("SELECT hash FROM sys_hist ORDER BY id DESC LIMIT 1")[0];
  const r = { at: nowStamp(), actor: o.actor || (me ? me.loginId : "system"), target: o.target || "", ctype: o.type, role: o.role || "",
    menu: o.menu || "", before: o.before || "", after: o.after || "", reason: o.reason || "", doc_no: o.doc || "" };
  const p = prev ? prev.hash : "GENESIS";
  const h = await sysSha256(p + "|" + sysHistRow(r));
  db.run("INSERT INTO sys_hist (at,actor,target,ctype,role,menu,before,after,reason,doc_no,prev_hash,hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    [r.at, r.actor, r.target, r.ctype, r.role, r.menu, r.before, r.after, r.reason, r.doc_no, p, h]);
}
async function sysVerifyChain() {
  let p = "GENESIS", n = 0;
  for (const r of rows("SELECT * FROM sys_hist ORDER BY id")) {
    if (r.prev_hash !== p || (await sysSha256(p + "|" + sysHistRow(r))) !== r.hash) return { ok: false, at: r.id, n };
    p = r.hash; n++;
  }
  return { ok: true, n, last: p };
}

/* ───── 계정 정책 ───── */
function sysPolicy() {
  const o = Object.fromEntries(SYS_POLICY.map(p => [p[0], p[2]]));
  if (db) { try { rows("SELECT k, v FROM sys_policy").forEach(r => o[r.k] = Number(r.v)); } catch (e) { /* 표가 아직 없음 */ } }
  return o;
}
function sysRuleText() {
  const P = sysPolicy(), el = $("#pw_rule"); if (!el) return;
  el.innerHTML = `<b>비밀번호 작성 규칙</b> (계정 정책 화면 기준)
    <ul><li><b>${P.min_length}~${P.max_length}자</b>, 영문 대문자·소문자·숫자·특수문자 중 <b>${P.min_char_types}종류 이상</b></li>
    <li>아이디 포함 불가 · 연속 문자(abc, 123) 불가 · 같은 문자 3번 연속 불가 · 공백 불가</li>
    <li>최근 ${P.password_history}개 비밀번호와 초기 비밀번호는 다시 쓸 수 없음 · ${P.password_max_age_days}일마다 변경</li></ul>`;
}
function sysPwExpired(a) {
  const d = sysPolicy().password_max_age_days;
  if (!a || !a.pwChangedAt || !d) return false;
  return (Date.now() - new Date(a.pwChangedAt.replace(" ", "T")).getTime()) / 86400000 > d;
}
async function sysPwReused(a, pw) {
  const n = sysPolicy().password_history; if (!n) return false;
  for (const h of rows("SELECT * FROM sys_pw_hist WHERE login_id=? ORDER BY id DESC LIMIT ?", [a.loginId, n]))
    if ((await hashPw(pw, h.salt, h.iter)) === h.hash) return true;
  return false;
}
function sysPwRemember(a) {
  if (a && a.pw) db.run("INSERT INTO sys_pw_hist (login_id,salt,hash,iter,at) VALUES (?,?,?,?,?)", [a.loginId, a.pw.salt, a.pw.hash, a.pw.iter, nowStamp()]);
}
// 무작업 자동 로그아웃
let SYS_LAST_ACT = Date.now();
["click", "keydown", "mousemove", "scroll", "touchstart"].forEach(ev => document.addEventListener(ev, () => { SYS_LAST_ACT = Date.now(); }, { passive: true }));
setInterval(() => {
  if (!me) return;
  const m = sysPolicy().idle_timeout_minutes;
  if (m && Date.now() - SYS_LAST_ACT > m * 60000) {
    accessLog("자동 로그아웃", me.loginId, "무작업 " + m + "분"); persist();
    logout();
    msg("lmsg", `무작업 ${m}분이 지나 자동으로 로그아웃했습니다. 다시 로그인하세요.`, "warn");
  }
}, 30000);

/* ───── 좌측 메뉴 (대분류 › 중분류 › 화면) ───── */
function sysNavModel(all) {
  const l1 = rows("SELECT * FROM sys_code WHERE grp='NAV_L1' ORDER BY sort, code");
  const l2 = rows("SELECT * FROM sys_code WHERE grp='NAV_L2' ORDER BY sort, code");
  const ms = rows("SELECT * FROM sys_menu ORDER BY sort, code");
  return l1.filter(b => all || b.active).map(b => ({ ...b, groups: l2.filter(g => g.parent === b.code && (all || g.active)).map(g => ({
    ...g, items: ms.filter(m => m.l2 === g.code && (all || m.active)) })) }));
}
const SYS_NAV_ICON = { L1_DASH: "chart", L1_ANS: "chat", L1_BASE: "clipboard", L1_SYS: "gear" };
const SYS_NAV_KEY = "vh.nav.open";   // 펼침 상태(이 브라우저에만 저장, 개인정보 없음) — VULN-HUB nav.js 와 같은 키
function sysRenderNav() {
  const nav = $("nav.vh-side"); if (!nav || !db) return;
  let saved = null; try { saved = JSON.parse(localStorage.getItem(SYS_NAV_KEY) || "null"); } catch (e) { /* 무시 */ }
  let h = "", n = 0;
  sysNavModel().forEach(b => {
    let gh = "";
    b.groups.forEach(g => {
      const its = g.items.filter(m => sysCan(m.code));
      if (!its.length) return;
      gh += `<li class="vh-side__label" aria-hidden="true">${esc(g.name)}</li>` + its.map(m => `<li><a href="#" class="vh-ni" data-v="${sysViewOfMenu(m.code)}" onclick="show('${sysViewOfMenu(m.code)}');return false">${esc(m.name)}${sysMenuPii(m.code) ? '<span class="vh-pii" title="개인정보 처리 화면"><span class="ui-sr">(개인정보 처리 화면)</span></span>' : ""}</a></li>`).join("");
    });
    if (!gh) return;
    n++;
    const key = b.code, open = saved ? saved.indexOf(key) >= 0 : true;
    h += `<li><button type="button" class="ui-sidenav__btn" data-key="${esc(key)}" aria-expanded="${open}" aria-controls="nav-${esc(key)}" onclick="sysNavToggle(this)">
      <svg class="ui-ico" aria-hidden="true"><use href="#i-${SYS_NAV_ICON[key] || "clipboard"}"/></svg><span>${esc(b.name)}</span><svg class="ui-ico ui-chev" aria-hidden="true"><use href="#i-chev"/></svg></button>
      <ul class="ui-sidenav__sub" id="nav-${esc(key)}"${open ? "" : " hidden"}>${gh}</ul></li>`;
  });
  nav.innerHTML = `<button type="button" class="vh-home" onclick="show('dash')"><svg class="ui-ico" aria-hidden="true"><use href="#i-home"/></svg>처음 화면</button>`
    + (n ? `<button type="button" class="vh-side__all" id="navall" onclick="sysNavAll()">모두 펼치기</button>` : "")
    + `<ul class="ui-sidenav__group">${h || '<li><p class="vh-side__empty">부여된 메뉴가 없습니다. 권한을 신청하세요.</p></li>'}</ul>`
    + `<p class="vh-side__foot"><span class="vh-pii" aria-hidden="true"></span> 개인정보 처리 화면</p>`;
  sysNavLabel(); if (typeof cur !== "undefined" && cur) sysNavMark(cur);
}
const sysNavBtns = () => [...$$(".vh-side .ui-sidenav__btn")];
function sysNavSet(b, open) { b.setAttribute("aria-expanded", String(open)); const s = document.getElementById(b.getAttribute("aria-controls")); if (s) s.hidden = !open; }
function sysNavSave() {
  try { localStorage.setItem(SYS_NAV_KEY, JSON.stringify(sysNavBtns().filter(b => b.getAttribute("aria-expanded") === "true").map(b => b.dataset.key))); } catch (e) { /* 무시 */ }
  sysNavLabel();
}
function sysNavToggle(b) { sysNavSet(b, b.getAttribute("aria-expanded") !== "true"); sysNavSave(); }
const sysNavAllOpen = () => sysNavBtns().every(b => b.getAttribute("aria-expanded") === "true");
function sysNavLabel() { const a = $("#navall"); if (a) a.textContent = sysNavAllOpen() ? "모두 접기" : "모두 펼치기"; }
function sysNavAll() {
  const open = !sysNavAllOpen();
  sysNavBtns().forEach(b => { const s = document.getElementById(b.getAttribute("aria-controls")); sysNavSet(b, open || !!(s && s.querySelector("[aria-current=page]"))); });   // 접을 때도 현재 화면 가지는 열어 둠
  sysNavSave();
}
function sysNavMark(v) {
  $$(".vh-side [data-v]").forEach(a => { if (a.dataset.v === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  const a = $(`.vh-side a[data-v="${v}"]`), s = a && a.closest(".ui-sidenav__sub");
  if (s && s.hidden) { const b = $(`[aria-controls="${s.id}"]`); if (b) sysNavSet(b, true); }
}

/* NAV-07 메뉴 찾기(Ctrl+K): 권한 있는 메뉴(좌측 메뉴에 그려진 것)만 대상 */
(function () {
  let sel = 0, shown = [];
  const items = () => [...$$(".vh-side a.vh-ni")].map(a => {
    const sub = a.closest(".ui-sidenav__sub"), btn = sub && $(`[aria-controls="${sub.id}"] span`);
    let lab = a.parentElement.previousElementSibling;
    while (lab && !lab.classList.contains("vh-side__label")) lab = lab.previousElementSibling;
    return { name: a.childNodes[0].textContent.trim(), v: a.dataset.v, path: (btn ? btn.textContent : "") + (lab ? " › " + lab.textContent : "") };
  });
  function go(it) { $("#cmdk").close(); show(it.v); }
  function render() {
    const q = $("#cmdk-q"), list = $("#cmdk-list"), t = q.value.trim();
    shown = items().filter(it => !t || (it.name + it.path).indexOf(t) >= 0).slice(0, 30);
    if (sel >= shown.length) sel = 0;
    list.innerHTML = "";
    if (!shown.length) { list.innerHTML = '<li class="vh-cmdk-empty">찾는 화면이 없습니다.</li>'; return; }
    shown.forEach((it, i) => {
      const li = document.createElement("li");
      li.className = "ui-cmdk__item"; li.setAttribute("role", "option"); li.id = "cmdk-o" + i; li.setAttribute("aria-selected", String(i === sel));
      const b = document.createElement("span"); b.textContent = it.name;
      const s = document.createElement("small"); s.textContent = it.path;
      li.appendChild(b); li.appendChild(s); li.addEventListener("click", () => go(it)); list.appendChild(li);
    });
    q.setAttribute("aria-activedescendant", "cmdk-o" + sel);
  }
  function open() { const d = $("#cmdk"); if (!d || typeof d.showModal !== "function" || !me || d.open) return; $("#cmdk-q").value = ""; sel = 0; render(); d.showModal(); $("#cmdk-q").focus(); }
  function ready(f) { if (document.readyState !== "loading") f(); else document.addEventListener("DOMContentLoaded", f); }
  ready(() => {
    const d = $("#cmdk"), q = $("#cmdk-q"), trig = $("#cmdk-open");
    if (trig) trig.addEventListener("click", open);
    document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); open(); } });
    if (q) {
      q.addEventListener("input", () => { sel = 0; render(); });
      q.addEventListener("keydown", e => {
        if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); render(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(sel - 1, 0); render(); }
        else if (e.key === "Enter" && shown[sel]) { e.preventDefault(); go(shown[sel]); }
        else if (e.key === "Escape") { e.preventDefault(); d.close(); if (trig) trig.focus(); }
      });
    }
    if (d) d.addEventListener("click", e => { if (e.target === d) d.close(); });
    /* 화면 밝기 바꾸기 (VULN-HUB 와 같은 키 vh.theme) */
    const tt = $("#theme-toggle");
    const tl = () => { if (tt) tt.setAttribute("aria-label", document.documentElement.getAttribute("data-theme") === "dark" ? "밝은 화면으로 바꾸기" : "어두운 화면으로 바꾸기"); };
    if (tt) { tl(); tt.addEventListener("click", () => {
      const dark = document.documentElement.getAttribute("data-theme") !== "dark";
      if (dark) document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
      try { localStorage.setItem("vh.theme", dark ? "dark" : "light"); } catch (e) { /* 무시 */ }
      tl(); }); }
  });
})();

/* ───── 제목 영역 ───── */
const SYS_PAGE_BTNS = {
  dash: [["go", "M02_02"], ["add", "NEWFAQ"]],
  faq: [["back", "M01_01"], ["go", "M02_02"], ["add", "NEWFAQ"]],
  qa: [["back", "M01_01"], ["go", "M02_01"]],
  disc: [["back", "M01_01"]], contact: [["back", "M01_01"], ["go", "M03_02"]], out: [["back", "M01_01"]],
  acc: [["back", "M01_01"], ["go", "M09_02"], ["go", "M09_06"]],
  preq: [["back", "M09_01"], ["go", "M09_03"], ["go", "M09_06"]],
  matrix: [["go", "M09_09"], ["go", "M09_06"]], phist: [["back", "M09_01"]],
  policy: [["go", "M09_06"]], codes: [["go", "M09_09"]], navcfg: [["go", "M09_03"], ["go", "M09_04"]],
  log: [["go", "M09_06"]], feedback: [["back", "M01_01"]]
};
function sysMenuRow(code) { return rows("SELECT * FROM sys_menu WHERE code=?", [code])[0]; }
function pageHead(v) {
  const code = sysMenuOfView(v); if (!code || !db) return;
  const m = sysMenuRow(code) || { name: sysMenuDef(code)[1], l2: sysMenuDef(code)[4] };
  const g = rows("SELECT * FROM sys_code WHERE grp='NAV_L2' AND code=?", [m.l2])[0];
  const b = g ? rows("SELECT * FROM sys_code WHERE grp='NAV_L1' AND code=?", [g.parent])[0] : null;
  $("#pcrumb").innerHTML = `<li><a href="#" onclick="show('dash');return false">홈</a></li>` + [b && b.name, g && g.name].filter(Boolean).map(x => `<li>${esc(x)}</li>`).join("") + `<li aria-current="page">${esc(m.name)}</li>`;
  $("#ptitle").textContent = m.name;
  $("#pdesc").textContent = sysMenuDef(code)[6];
  $("#pbtns").innerHTML = (SYS_PAGE_BTNS[v] || []).filter(([, t]) => t === "NEWFAQ" ? sysCan("M02_01", "create") : sysCan(t)).map(([k, t]) => {
    if (t === "NEWFAQ") return `<button class="btn add" onclick="show('faq');openFaq('NEW')">+ 새 FAQ 등록</button>`;
    const r = sysMenuRow(t);
    return `<button class="btn ${k}" onclick="show('${sysViewOfMenu(t)}')">${esc(r ? r.name : t)}</button>`;
  }).join("");
  document.title = m.name + " · AI 쳇봇 관리자 (시험용)";
}
const sysRoleBadges = login => sysRolesOf(login).map(r => `<span class="tag">${esc(SYS_ROLE[r] ? SYS_ROLE[r].name : r)}</span>`).join(" ") || '<span class="tag n">역할 없음</span>';
const sysReasonOk = s => (s || "").trim().length >= 5;

/* ───── 권한 신청·승인 (M09_02) ───── */
function sysCanApprove(r) {
  if (!sysCan("M09_02", "approve") || !me) return false;
  if (r.requester === me.loginId || r.target === me.loginId) return false;
  if (r.role === "SYS_ADMIN") return sysHasRole("SUPER_ADMIN");
  if (SYS_ROLE[r.role] && SYS_ROLE[r.role].priv) return sysHasRole("SUPER_ADMIN", "SYS_ADMIN");
  return true;
}
function sysRenderPreq() {
  const box = $("#preq_box"), canReq = sysCan("M09_02", "create");
  const tgtOpts = (sysCan("M09_01") ? accounts : accounts.filter(a => a.loginId === me.loginId))
    .map(a => `<option value="${esc(a.loginId)}" ${a.loginId === me.loginId ? "selected" : ""}>${esc(a.loginId)} · ${esc(a.label)}</option>`).join("");
  const roleOpts = SYS_ROLES.filter(r => r[0] !== "SUPER_ADMIN").map(r => `<option value="${r[0]}">${esc(r[1])}${r[3] ? " (특수권한)" : ""}</option>`).join("");
  const pend = rows("SELECT * FROM sys_perm_req WHERE status='PENDING' ORDER BY id DESC");
  const done = rows("SELECT * FROM sys_perm_req WHERE status<>'PENDING' ORDER BY id DESC LIMIT 30");
  const t = sysToday();
  const grants = rows("SELECT * FROM sys_grant WHERE revoked_at IS NULL ORDER BY login_id, role");
  const rn = c => esc(SYS_ROLE[c] ? SYS_ROLE[c].name : c);
  box.innerHTML = `
  ${canReq ? `<div class="card"><h2>권한 신청</h2>
    <div class="two kvbox">
      <div><label for="pr_t">대상 계정</label><select id="pr_t" class="w">${tgtOpts}</select></div>
      <div><label for="pr_r">역할</label><select id="pr_r" class="w">${roleOpts}</select></div>
      <div><label for="pr_k">구분</label><select id="pr_k" class="w"><option value="GRANT">부여</option><option value="REVOKE">말소</option></select></div>
      <div><label for="pr_d">사용 기한 (특수권한은 필수, 최대 365일)</label><input id="pr_d" type="date" class="w"></div>
    </div>
    <label for="pr_why">신청 사유 (5자 이상)</label><input id="pr_why" class="w" maxlength="150" placeholder="예: 공영주차센터 FAQ 담당 배정(2026.12 인사발령)">
    <div class="row"><button class="btn p" onclick="sysReqSubmit()">신청</button></div>
    <div id="pr_msg"></div></div>` : ""}
  <div class="card"><h2>승인 대기 <span class="muted" style="font-weight:400">${pend.length}건</span></h2>
    <div class="scroll"><table><thead><tr><th>신청일시</th><th>신청자</th><th>대상</th><th>역할</th><th>구분</th><th>기한</th><th>사유</th><th>처리</th></tr></thead><tbody>
    ${pend.map(r => `<tr><td>${esc(r.requested_at)}</td><td>${esc(r.requester)}</td><td>${esc(r.target)}</td><td>${rn(r.role)}</td>
      <td>${r.rtype === "GRANT" ? "부여" : "말소"}</td><td>${esc(r.valid_to || "-")}</td><td>${esc(r.reason)}</td>
      <td>${sysCanApprove(r) ? `<div class="row" style="margin:0"><input id="pd_${r.id}" placeholder="의견(필수)" style="width:130px">
        <button class="btn p" onclick="sysReqDecide(${r.id},true)">승인</button><button class="btn" onclick="sysReqDecide(${r.id},false)">반려</button></div>`
        : (r.requester === me.loginId || r.target === me.loginId) ? '<span class="tag w">본인 관련 · 다른 승인자 필요</span>' : '<span class="muted">승인 권한 없음</span>'}</td></tr>`).join("")
      || '<tr><td colspan="8" class="muted">대기 중인 신청이 없습니다.</td></tr>'}</tbody></table></div>
    <div id="pd_msg"></div></div>
  <div class="card"><h2>현재 부여된 역할</h2>
    <div class="info">최고관리자는 계정 구분이 '최고관리자'인 설치 계정에 자동으로 붙습니다. 기한이 지난 역할은 다음 날부터 자동으로 효력이 없어집니다.</div>
    <div class="scroll"><table><thead><tr><th>계정</th><th>역할</th><th>시작</th><th>기한</th><th>부여자</th><th>상태</th></tr></thead><tbody>
    ${accounts.filter(a => a.role === "super").map(a => `<tr><td>${esc(a.loginId)}</td><td>${rn("SUPER_ADMIN")}</td><td>-</td><td>-</td><td>설치 계정</td><td><span class="tag">유효</span></td></tr>`).join("")}
    ${grants.map(g => { const exp = g.valid_to && g.valid_to < t;
      return `<tr><td>${esc(g.login_id)}</td><td>${rn(g.role)}</td><td>${esc(g.valid_from || "-")}</td><td>${esc(g.valid_to || "없음")}</td><td>${esc(g.granted_by)}</td>
      <td>${exp ? '<span class="tag r">기한 지남</span>' : '<span class="tag">유효</span>'}</td></tr>`; }).join("")}</tbody></table></div></div>
  <div class="card"><h2>최근 처리</h2>
    <div class="scroll"><table><thead><tr><th>처리일시</th><th>대상</th><th>역할</th><th>구분</th><th>결과</th><th>승인자</th><th>의견</th></tr></thead><tbody>
    ${done.map(r => `<tr><td>${esc(r.decided_at)}</td><td>${esc(r.target)}</td><td>${rn(r.role)}</td><td>${r.rtype === "GRANT" ? "부여" : "말소"}</td>
      <td>${r.status === "APPROVED" ? '<span class="tag">승인</span>' : '<span class="tag r">반려</span>'}</td><td>${esc(r.approver)}</td><td>${esc(r.note)}</td></tr>`).join("")
      || '<tr><td colspan="7" class="muted">없음</td></tr>'}</tbody></table></div></div>`;
}
async function sysReqSubmit() {
  const target = $("#pr_t").value, role = $("#pr_r").value, rtype = $("#pr_k").value, to = $("#pr_d").value, why = $("#pr_why").value.trim();
  const R = SYS_ROLE[role], e = [];
  if (!sysCan("M09_02", "create")) e.push("권한 신청 권한이 없습니다.");
  if (!sysReasonOk(why)) e.push("신청 사유를 5자 이상 적으세요.");
  e.push(...piiCheck("신청 사유", why));
  if (rtype === "GRANT") {
    if (R.priv && !to) e.push("특수권한은 사용 기한이 있어야 합니다.");
    if (to && to < sysToday()) e.push("사용 기한이 오늘보다 앞입니다.");
    if (R.priv && to && (new Date(to) - new Date(sysToday())) / 86400000 > R.max) e.push(`특수권한 기한은 최대 ${R.max}일입니다.`);
    if (sysRolesOf(target).includes(role)) e.push("이미 가진 역할입니다.");
  } else if (!rows("SELECT 1 FROM sys_grant WHERE login_id=? AND role=? AND revoked_at IS NULL", [target, role]).length) e.push("말소할 역할이 없습니다.");
  if (rows("SELECT 1 FROM sys_perm_req WHERE status='PENDING' AND target=? AND role=?", [target, role]).length) e.push("같은 대상·역할의 신청이 이미 대기 중입니다.");
  if (e.length) return msg("pr_msg", e.map(x => "· " + x).join("\n"), "err");
  db.run("INSERT INTO sys_perm_req (requested_at,requester,target,role,rtype,valid_to,reason,status) VALUES (?,?,?,?,?,?,?,'PENDING')",
    [nowStamp(), me.loginId, target, role, rtype, to, why]);
  await sysHist({ type: "REQ", target, role, after: (rtype === "GRANT" ? "부여 신청" : "말소 신청") + (to ? " · 기한 " + to : ""), reason: why });
  persist(); sysRenderPreq();
  msg("pd_msg", "신청했습니다. 신청자·대상자가 아닌 승인자가 처리해야 반영됩니다.", "ok");
}
async function sysReqDecide(id, ok) {
  const r = rows("SELECT * FROM sys_perm_req WHERE id=?", [id])[0];
  const note = ($("#pd_" + id).value || "").trim();
  if (!r || r.status !== "PENDING") return;
  if (!sysCanApprove(r)) return msg("pd_msg", "이 신청을 처리할 권한이 없습니다(본인 관련이거나 승인 권한 부족).", "err");
  if (note.length < 2) return msg("pd_msg", "의견을 2자 이상 적으세요.", "err");
  const now = nowStamp();
  db.run("UPDATE sys_perm_req SET status=?, approver=?, decided_at=?, note=? WHERE id=?", [ok ? "APPROVED" : "REJECTED", me.loginId, now, note, id]);
  if (ok && r.rtype === "GRANT") {
    db.run("INSERT INTO sys_grant (login_id,role,valid_from,valid_to,granted_by,granted_at,req_id) VALUES (?,?,?,?,?,?,?)",
      [r.target, r.role, now.slice(0, 10), r.valid_to || "", me.loginId, now, id]);
    await sysHist({ type: "GRANT", target: r.target, role: r.role, after: "기한 " + (r.valid_to || "없음") + " · 신청 " + r.requester, reason: note });
  } else if (ok) {
    db.run("UPDATE sys_grant SET revoked_at=?, revoked_by=? WHERE login_id=? AND role=? AND revoked_at IS NULL", [now, me.loginId, r.target, r.role]);
    await sysHist({ type: "REVOKE", target: r.target, role: r.role, after: "신청 " + r.requester, reason: note });
  } else await sysHist({ type: "REJECT", target: r.target, role: r.role, after: r.rtype, reason: note });
  persist(); sysRenderNav(); show("preq");
  msg("pd_msg", ok ? "승인해 반영했습니다." : "반려했습니다.", ok ? "ok" : "warn");
}

/* ───── 메뉴·권한표 관리 (M09_03) ───── */
let SYS_SEL = null;
function sysRenderMatrix() {
  const box = $("#matrix_box"), d = sysDefaultMatrix(), canU = sysCan("M09_03", "update");
  const menus = sysNavModel(true).flatMap(b => b.groups.flatMap(g => g.items));
  const short = { read: "조", create: "등", update: "수", delete: "삭", download: "다", print: "출", unmask: "원", approve: "결" };
  box.innerHTML = `
  <div class="info"><span class="tag w">변경</span> 표시는 기본 권한표와 다른 칸입니다. 최고관리자·시스템관리자 열은 바꿀 수 없습니다(기본값 고정). 칸을 누르면 아래에서 바꿀 수 있습니다.
    약자: ${SYS_ACTS.map(a => short[a[0]] + "=" + a[1]).join(", ")}</div>
  <div class="scroll"><table class="matrix"><thead><tr><th>메뉴</th>${SYS_ROLES.map(r => `<th>${esc(r[1])}</th>`).join("")}</tr></thead><tbody>
  ${menus.map(m => `<tr><td class="nowrap"><b>${m.code}</b> ${esc(m.name)}${sysMenuPii(m.code) ? '<span class="pii-dot"></span>' : ""}${m.active ? "" : ' <span class="tag n">사용 중지</span>'}</td>
    ${SYS_ROLES.map(([rc]) => { const a = sysActs(rc, m.code), def = (d[rc][m.code] || []).slice().sort().join(","), chg = a.slice().sort().join(",") !== def;
      const sel = SYS_SEL && SYS_SEL.menu === m.code && SYS_SEL.role === rc;
      return `<td class="cell${sel ? " sel" : ""}" onclick="sysPickCell('${m.code}','${rc}')" title="${esc(a.map(x => SYS_ACT_NAME[x]).join("·") || "권한 없음")}">${a.map(x => short[x]).join("·") || '<span class="muted">-</span>'}${chg ? ' <span class="tag w">변경</span>' : ""}</td>`; }).join("")}</tr>`).join("")}
  </tbody></table></div>
  <div id="mx_panel"></div>`;
  if (SYS_SEL) sysRenderCellPanel(canU);
}
function sysPickCell(menu, role) { SYS_SEL = { menu, role }; sysRenderMatrix(); $("#mx_panel").scrollIntoView({ behavior: "smooth", block: "nearest" }); }
function sysRenderCellPanel(canU) {
  const { menu, role } = SYS_SEL, R = SYS_ROLE[role], m = sysMenuRow(menu), a = sysActs(role, menu), def = sysDefaultMatrix()[role][menu] || [];
  const hist = rows("SELECT * FROM sys_hist WHERE menu=? AND ctype IN ('MATRIX','MENU') ORDER BY id DESC LIMIT 5", [menu]);
  $("#mx_panel").innerHTML = `<div class="card"><h2>${esc(menu)} ${esc(m.name)} · ${esc(R.name)} 권한</h2>
    ${R.locked ? `<div class="msg warn">이 역할은 기본 권한표로 고정되어 있습니다: ${a.map(x => SYS_ACT_NAME[x]).join(" · ") || "-"}</div>` : canU ? `
      <div class="row">${SYS_ACTS.map(([k, l]) => `<label class="chk" style="margin:0 12px 0 0"><input type="checkbox" name="mx_act" value="${k}" ${a.includes(k) ? "checked" : ""}> ${l}${def.includes(k) ? ' <span class="muted">(기본)</span>' : ""}</label>`).join("")}</div>
      <div class="two"><div><label for="mx_doc">결재 문서번호</label><input id="mx_doc" class="w" maxlength="40"></div>
        <div><label for="mx_why">변경 사유 (5자 이상)</label><input id="mx_why" class="w" maxlength="150"></div></div>
      <div class="row"><button class="btn p" onclick="sysSaveCell(false)">권한 저장</button><button class="btn" onclick="sysSaveCell(true)">기본값으로</button></div>
      <div class="info">조회 없이 다른 권한만 줄 수 없고, 결재는 업무관리자만, 조회 전용은 조회만, 접속기록 점검자는 점검 메뉴만 가질 수 있습니다.</div>`
      : `<p>${a.map(x => SYS_ACT_NAME[x]).join(" · ") || "-"}</p>`}
    <h3 style="font-size:15px;margin:14px 0 6px">메뉴 설정</h3>
    ${canU ? `<div class="row"><label class="chk" style="margin:0"><input type="checkbox" id="mx_on" ${m.active ? "checked" : ""} ${SYS_REQUIRED_MENUS.includes(menu) ? "disabled" : ""}> 메뉴 사용</label>
      ${SYS_REQUIRED_MENUS.includes(menu) ? '<span class="muted">꼭 필요한 메뉴라 끌 수 없습니다.</span>' : `<input id="mx_on_why" placeholder="변경 사유 (5자 이상)" style="min-width:240px"><button class="btn" onclick="sysSaveMenuOn()">메뉴 설정 저장</button>`}</div>`
      : `<p>사용: ${m.active ? "예" : "아니오"}</p>`}
    <div id="mx_msg"></div>
    <h3 style="font-size:15px;margin:14px 0 6px">최근 변경</h3>
    ${hist.map(h => `<div class="muted">${esc(h.at)} · ${esc(h.actor)} · ${esc(SYS_HIST_TYPES[h.ctype])} ${esc(h.role)} · ${esc(h.after)} · ${esc(h.reason)}</div>`).join("") || '<div class="muted">없음</div>'}
  </div>`;
}
async function sysSaveCell(reset) {
  const { menu, role } = SYS_SEL, doc = $("#mx_doc").value.trim(), why = $("#mx_why").value.trim();
  const acts = reset ? (sysDefaultMatrix()[role][menu] || []) : [...$$('input[name="mx_act"]:checked')].map(x => x.value);
  const e = [];
  if (!sysCan("M09_03", "update") || SYS_ROLE[role].locked) e.push("바꿀 수 없는 칸입니다.");
  if (doc.length < 3) e.push("결재 문서번호를 3자 이상 적으세요.");
  if (!sysReasonOk(why)) e.push("변경 사유를 5자 이상 적으세요.");
  if (acts.length && !acts.includes("read")) e.push("조회 없이 다른 권한만 줄 수 없습니다.");
  if (role === "VIEWER" && acts.some(a => a !== "read")) e.push("조회 전용은 조회만 가질 수 있습니다.");
  if (acts.includes("approve") && role !== "BIZ_MGR") e.push("결재는 업무관리자(팀장)만 가질 수 있습니다.");
  if (role === "AUDITOR" && acts.length && !["M01_01", "M09_05", "M09_06"].includes(menu)) e.push("접속기록 점검자는 점검 메뉴만 가질 수 있습니다.");
  if (acts.includes("unmask") && !sysMenuPii(menu)) e.push("개인정보 처리 메뉴가 아니어서 원문조회를 줄 수 없습니다.");
  if (e.length) return msg("mx_msg", e.map(x => "· " + x).join("\n"), "err");
  const before = sysActs(role, menu).join(",");
  db.run("INSERT OR REPLACE INTO sys_perm (role,menu,acts) VALUES (?,?,?)", [role, menu, acts.join(",")]);
  await sysHist({ type: "MATRIX", role, menu, before, after: acts.join(",") || "(없음)", reason: why, doc });
  persist(); sysRenderNav(); sysRenderMatrix();
  msg("mx_msg", "권한표를 저장했습니다. 권한 변경 이력에 기록했습니다.", "ok");
}
async function sysSaveMenuOn() {
  const { menu } = SYS_SEL, on = $("#mx_on").checked, why = $("#mx_on_why").value.trim();
  if (!sysReasonOk(why)) return msg("mx_msg", "변경 사유를 5자 이상 적으세요.", "err");
  db.run("UPDATE sys_menu SET active=? WHERE code=?", [on ? 1 : 0, menu]);
  await sysHist({ type: "MENU", menu, after: on ? "사용" : "사용 중지", reason: why });
  persist(); sysRenderNav(); sysRenderMatrix();
  msg("mx_msg", "메뉴 설정을 저장했습니다.", "ok");
}

/* ───── 권한 변경 이력 (M09_06) ───── */
let SYS_PH = [];
function sysRenderPhist() {
  const box = $("#phist_box");
  if (!box.dataset.ready) {
    box.innerHTML = `<div class="cond"><div class="ct">조회 조건</div><div class="row">
      <span class="fl">대상 계정</span><input id="ph_u" oninput="sysPhistList()" style="width:160px">
      <span class="fl">구분</span><select id="ph_t" onchange="sysPhistList()"><option value="">전체</option>${Object.entries(SYS_HIST_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div></div>
      <div class="card"><h2 style="display:flex;gap:8px;align-items:center"><span style="flex:1">권한 변경 이력 <span class="muted" id="ph_n" style="font-weight:400"></span></span>
        <button class="btn" onclick="sysPhistVerify()">위·변조 확인 (해시 체인)</button>${sysCan("M09_06", "download") ? '<button class="btn" onclick="sysPhistCsv()">CSV 받기</button>' : ""}</h2>
      <div id="ph_msg"></div>
      <div class="scroll"><table><thead><tr><th>일시</th><th>처리자</th><th>대상</th><th>구분</th><th>역할·메뉴</th><th>변경 전</th><th>변경 후</th><th>사유</th><th>문서번호</th></tr></thead><tbody id="ph_tb"></tbody></table></div>
      <div class="info">이 시험판은 브라우저에 저장하므로 파일을 직접 고치는 것까지 막지는 못합니다. 위·변조 확인으로 고친 흔적은 찾을 수 있으며, 수정·삭제 차단은 서버 전환 때 DB 권한으로 적용합니다.</div></div>`;
    box.dataset.ready = "1";
  }
  sysPhistList();
}
function sysPhistList() {
  const u = ($("#ph_u").value || "").trim(), t = $("#ph_t").value;
  SYS_PH = rows("SELECT * FROM sys_hist ORDER BY id DESC LIMIT 2000").filter(r => (!u || (r.target || "").includes(u)) && (!t || r.ctype === t));
  $("#ph_n").textContent = SYS_PH.length + "건";
  $("#ph_tb").innerHTML = SYS_PH.map(r => `<tr><td class="nowrap">${esc(r.at)}</td><td>${esc(r.actor)}</td><td>${esc(r.target || "-")}</td><td>${esc(SYS_HIST_TYPES[r.ctype] || r.ctype)}</td>
    <td>${esc([r.role && (SYS_ROLE[r.role] ? SYS_ROLE[r.role].name : r.role), r.menu].filter(Boolean).join(" · ") || "-")}</td><td class="muted">${esc(r.before)}</td><td>${esc(r.after)}</td><td>${esc(r.reason)}</td><td>${esc(r.doc_no)}</td></tr>`).join("")
    || '<tr><td colspan="9" class="muted">이력이 없습니다.</td></tr>';
}
async function sysPhistVerify() {
  const v = await sysVerifyChain();
  msg("ph_msg", v.ok ? `위·변조 없음: ${v.n}건 확인. 마지막 해시 ${v.last.slice(0, 16)}… (월간 점검 결재 문서에 적어 두세요)` : `${v.at}번 기록부터 해시가 맞지 않습니다. 기록이 고쳐졌을 수 있습니다. 시스템관리자에게 알리세요.`, v.ok ? "ok" : "err");
}
function sysPhistCsv() {
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["일시", "처리자", "대상", "구분", "역할", "메뉴", "변경 전", "변경 후", "사유", "문서번호", "해시"];
  const csv = "﻿" + [head, ...SYS_PH.map(r => [r.at, r.actor, r.target, SYS_HIST_TYPES[r.ctype] || r.ctype, r.role, r.menu, r.before, r.after, r.reason, r.doc_no, r.hash])].map(r => r.map(q).join(",")).join("\r\n");
  download(new TextEncoder().encode(csv), "권한변경이력.csv", "text/csv");
  accessLog("권한 변경 이력 내려받기", me.loginId, "성공 · " + SYS_PH.length + "건"); persist();
}

/* ───── 계정 정책 (M09_07) ───── */
function sysRenderPolicy() {
  const P = sysPolicy(), canU = sysCan("M09_07", "update");
  const hist = rows("SELECT * FROM sys_hist WHERE ctype='POLICY' ORDER BY id DESC LIMIT 10");
  $("#policy_box").innerHTML = `<div class="card" style="max-width:900px"><h2>계정 정책</h2>
    <div class="scroll"><table><thead><tr><th>항목</th><th>값</th><th>허용 범위</th><th>이 시험판 적용</th></tr></thead><tbody>
    ${SYS_POLICY.map(([k, l, , lo, hi, ap]) => `<tr><td><label for="po_${k}" style="margin:0;font-weight:600;color:var(--ink)">${l}</label></td>
      <td><input type="number" id="po_${k}" value="${P[k]}" min="${lo}" max="${hi}" style="width:100px" ${canU ? "" : "disabled"}></td><td class="muted">${lo} ~ ${hi}</td>
      <td>${ap ? '<span class="tag">적용</span>' : '<span class="tag n">서버 전환 때 적용</span>'}</td></tr>`).join("")}</tbody></table></div>
    ${canU ? `<div class="two"><div><label for="po_doc">결재 문서번호</label><input id="po_doc" class="w" maxlength="40"></div>
      <div><label for="po_why">변경 사유 (5자 이상)</label><input id="po_why" class="w" maxlength="150"></div></div>
      <div class="row"><button class="btn p" onclick="sysSavePolicy()">정책 저장</button></div>` : ""}
    <div id="po_msg"></div>
    <div class="info">기본값은 취약점점검솔루션과 같습니다(3종류 이상 8~20자, 5회 실패 잠금, 무작업 30분 자동 로그아웃, 90일 변경, 최근 3개 재사용 금지). 잠금 시간 0은 관리자가 풀어 줄 때까지 잠김을 뜻합니다.</div></div>
    <div class="card"><h2>최근 변경</h2><div class="scroll"><table><thead><tr><th>일시</th><th>처리자</th><th>변경 전</th><th>변경 후</th><th>사유</th><th>문서번호</th></tr></thead><tbody>
    ${hist.map(h => `<tr><td>${esc(h.at)}</td><td>${esc(h.actor)}</td><td class="muted">${esc(h.before)}</td><td>${esc(h.after)}</td><td>${esc(h.reason)}</td><td>${esc(h.doc_no)}</td></tr>`).join("") || '<tr><td colspan="6" class="muted">변경 이력이 없습니다.</td></tr>'}
    </tbody></table></div></div>`;
}
async function sysSavePolicy() {
  const P = sysPolicy(), N = {}, e = [], doc = $("#po_doc").value.trim(), why = $("#po_why").value.trim();
  SYS_POLICY.forEach(([k, l, , lo, hi]) => { const v = Number($("#po_" + k).value); if (!Number.isInteger(v) || v < lo || v > hi) e.push(`${l}: ${lo}~${hi} 사이 정수`); N[k] = v; });
  if (N.min_length > N.max_length) e.push("최소 길이가 최대 길이보다 큽니다.");
  if (doc.length < 3) e.push("결재 문서번호를 3자 이상 적으세요.");
  if (!sysReasonOk(why)) e.push("변경 사유를 5자 이상 적으세요.");
  if (e.length) return msg("po_msg", e.map(x => "· " + x).join("\n"), "err");
  const ch = SYS_POLICY.filter(([k]) => P[k] !== N[k]);
  if (!ch.length) return msg("po_msg", "바뀐 값이 없습니다.", "warn");
  ch.forEach(([k]) => db.run("INSERT OR REPLACE INTO sys_policy VALUES (?,?)", [k, N[k]]));
  await sysHist({ type: "POLICY", before: ch.map(([k, l]) => `${l} ${P[k]}`).join(", "), after: ch.map(([k, l]) => `${l} ${N[k]}`).join(", "), reason: why, doc });
  persist(); sysRuleText(); sysRenderPolicy();
  msg("po_msg", "정책을 저장했습니다. 다음 로그인·비밀번호 변경부터 적용됩니다.", "ok");
}

/* ───── 공통코드 (M09_04) ───── */
let SYS_GRP = "FAQ_CAT";
function sysCodeUse(grp, name) {
  const q = { CENTER: "SELECT COUNT(*) n FROM faq WHERE center=?", FAQ_CAT: "SELECT COUNT(*) n FROM faq WHERE category=?",
    FAQ_STATUS: "SELECT COUNT(*) n FROM faq WHERE status=?", LOT_TYPE: "SELECT COUNT(*) n FROM faq_place WHERE kind=?", FB_STATUS: "SELECT COUNT(*) n FROM sys_feedback WHERE status=?" }[grp];
  try { return q ? rows(q, [name])[0].n : 0; } catch (e) { return 0; }
}
function sysRenderCodes() {
  const groups = rows("SELECT * FROM sys_code_group ORDER BY rowid"), g = groups.find(x => x.grp === SYS_GRP) || groups[0];
  const canU = sysCan("M09_04", "update") && !!g.editable;
  const items = rows("SELECT * FROM sys_code WHERE grp=? ORDER BY sort, code", [g.grp]);
  $("#codes_box").innerHTML = `<div class="dgrid"><div class="card"><h2>코드 그룹</h2>
    ${groups.map(x => `<button class="btn ${x.grp === g.grp ? "p" : ""}" style="width:100%;justify-content:flex-start;margin-bottom:6px" onclick="SYS_GRP='${x.grp}';sysRenderCodes()">${esc(x.name)} <span class="muted" style="margin-left:auto;color:inherit">${x.grp}</span></button>`).join("")}</div>
    <div class="card"><h2>${esc(g.name)} <span class="muted" style="font-weight:400">${g.grp}</span></h2>
    <div class="info">${esc(g.descr)}</div>
    <div class="scroll"><table><thead><tr><th>코드</th><th>이름</th>${g.grp === "NAV_L2" ? "<th>대분류</th>" : ""}<th>순서</th><th>사용</th><th>쓰이는 곳</th>${canU ? "<th>수정</th>" : ""}</tr></thead><tbody>
    ${items.map(c => { const n = sysCodeUse(g.grp, c.name);
      return `<tr><td>${esc(c.code)}</td><td>${canU ? `<input id="cd_n_${c.code}" value="${esc(c.name)}" ${n ? "disabled title='쓰이고 있어 이름을 바꿀 수 없습니다'" : ""} style="width:160px">` : esc(c.name)}</td>
      ${g.grp === "NAV_L2" ? `<td>${esc(c.parent)}</td>` : ""}
      <td>${canU ? `<input id="cd_s_${c.code}" type="number" value="${c.sort}" style="width:80px">` : c.sort}</td>
      <td>${canU ? `<select id="cd_a_${c.code}" ${n ? "disabled" : ""}><option value="1" ${c.active ? "selected" : ""}>사용</option><option value="0" ${c.active ? "" : "selected"}>중지</option></select>` : (c.active ? "사용" : "중지")}</td>
      <td class="muted">${n ? n + "건" : "-"}</td>${canU ? `<td><button class="btn" onclick="sysSaveCode('${c.code}')">저장</button></td>` : ""}</tr>`; }).join("")}</tbody></table></div>
    ${canU ? `<div class="row"><span class="fl">새 코드</span><input id="cd_new_c" placeholder="코드 (예: K10)" style="width:120px"><input id="cd_new_n" placeholder="이름" style="width:160px">
      <button class="btn add" onclick="sysAddCode()">+ 코드 추가</button></div>
      <div class="row"><span class="fl">변경 사유</span><input id="cd_why" placeholder="저장·추가할 때 필요 (5자 이상)" style="flex:1;min-width:240px"></div>` : ""}
    <div id="cd_msg"></div></div></div>`;
}
async function sysSaveCode(code) {
  const why = $("#cd_why").value.trim(); if (!sysReasonOk(why)) return msg("cd_msg", "변경 사유를 5자 이상 적으세요.", "err");
  const c = rows("SELECT * FROM sys_code WHERE grp=? AND code=?", [SYS_GRP, code])[0];
  const name = $("#cd_n_" + code).value.trim(), sort = Number($("#cd_s_" + code).value) || 0, active = Number($("#cd_a_" + code).value);
  if (!name) return msg("cd_msg", "이름을 입력하세요.", "err");
  const n = sysCodeUse(SYS_GRP, c.name);
  if (n && (name !== c.name || !active)) return msg("cd_msg", `쓰이고 있는 코드(${n}건)는 이름을 바꾸거나 사용 중지할 수 없습니다.`, "err");
  db.run("UPDATE sys_code SET name=?, sort=?, active=? WHERE grp=? AND code=?", [name, sort, active, SYS_GRP, code]);
  await sysHist({ type: "CODE", menu: SYS_GRP, target: code, before: `${c.name}/${c.sort}/${c.active ? "사용" : "중지"}`, after: `${name}/${sort}/${active ? "사용" : "중지"}`, reason: why });
  sysApplyCodes(); persist(); sysRenderCodes(); msg("cd_msg", "저장했습니다.", "ok");
}
async function sysAddCode() {
  const why = $("#cd_why").value.trim(), code = $("#cd_new_c").value.trim(), name = $("#cd_new_n").value.trim();
  if (!/^[A-Za-z0-9_]{1,20}$/.test(code)) return msg("cd_msg", "코드는 영문·숫자·_ 20자 이내로 입력하세요.", "err");
  if (!name) return msg("cd_msg", "이름을 입력하세요.", "err");
  if (!sysReasonOk(why)) return msg("cd_msg", "변경 사유를 5자 이상 적으세요.", "err");
  if (rows("SELECT 1 FROM sys_code WHERE grp=? AND (code=? OR name=?)", [SYS_GRP, code, name]).length) return msg("cd_msg", "같은 코드나 이름이 이미 있습니다.", "err");
  const s = (rows("SELECT MAX(sort) m FROM sys_code WHERE grp=?", [SYS_GRP])[0].m || 0) + 10;
  db.run("INSERT INTO sys_code (grp,code,name,parent,sort,active) VALUES (?,?,?,?,?,1)", [SYS_GRP, code, name, "", s]);
  await sysHist({ type: "CODE", menu: SYS_GRP, target: code, after: "추가 " + name, reason: why });
  sysApplyCodes(); persist(); sysRenderCodes(); msg("cd_msg", "추가했습니다.", "ok");
}

/* ───── 메뉴 구성 관리 (M09_09) ───── */
function sysRenderNavcfg() {
  const canU = sysCan("M09_09", "update"), model = sysNavModel(true);
  const l1 = rows("SELECT * FROM sys_code WHERE grp='NAV_L1' ORDER BY sort, code"), l2 = rows("SELECT * FROM sys_code WHERE grp='NAV_L2' ORDER BY sort, code");
  const ms = rows("SELECT * FROM sys_menu ORDER BY sort, code");
  const cntL1 = c => l2.filter(g => g.parent === c && g.active).length, cntL2 = c => ms.filter(m => m.l2 === c && m.active).length;
  const inp = (id, v, w) => canU ? `<input id="${id}" value="${esc(v)}" style="width:${w}px">` : esc(v);
  const onoff = (id, on, lock) => canU ? `<select id="${id}" ${lock ? "disabled" : ""}><option value="1" ${on ? "selected" : ""}>사용</option><option value="0" ${on ? "" : "selected"}>중지</option></select>` : (on ? "사용" : "중지");
  $("#navcfg_box").innerHTML = `<div class="info">대분류·중분류는 공통코드 <b>NAV_L1·NAV_L2</b>로 저장됩니다. 화면이 들어 있는 중분류, 중분류가 들어 있는 대분류는 사용 중지할 수 없으니 먼저 화면을 옮기세요.</div>
  ${canU ? '<div class="cond"><div class="row"><span class="fl">변경 사유</span><input id="nv_why" placeholder="저장·추가할 때 필요 (5자 이상)" style="flex:1;min-width:280px"></div><div id="nv_msg"></div></div>' : ""}
  <div class="dgrid"><div class="card"><h2>메뉴 미리보기</h2><ul class="navprev">
    ${model.map(b => `<li class="${b.active ? "" : "off"}"><b>${esc(b.name)}</b><ul>${b.groups.map(g => `<li class="${g.active ? "" : "off"}">${esc(g.name)}<ul>${g.items.map(m => `<li class="${m.active ? "" : "off"}">${esc(m.name)} <span class="muted">${m.code}</span></li>`).join("")}</ul></li>`).join("")}</ul></li>`).join("")}</ul></div>
  <div>
  <div class="card"><h2>대분류</h2><div class="scroll"><table><thead><tr><th>코드</th><th>이름</th><th>순서</th><th>사용</th>${canU ? "<th></th>" : ""}</tr></thead><tbody>
    ${l1.map(c => `<tr><td class="muted">${c.code}</td><td>${inp("n1_" + c.code, c.name, 150)}</td><td>${inp("s1_" + c.code, c.sort, 60)}</td><td>${onoff("a1_" + c.code, c.active, cntL1(c.code))}</td>
      ${canU ? `<td><button class="btn" onclick="sysSaveNav('NAV_L1','${c.code}')">저장</button></td>` : ""}</tr>`).join("")}</tbody></table></div>
    ${canU ? `<div class="row"><input id="n1_new_c" placeholder="코드 (L1_ 뒤, 예: ETC)" style="width:170px"><input id="n1_new_n" placeholder="이름" style="width:150px"><button class="btn add" onclick="sysAddNav('NAV_L1')">+ 대분류 추가</button></div>` : ""}</div>
  <div class="card"><h2>중분류</h2><div class="scroll"><table><thead><tr><th>코드</th><th>이름</th><th>대분류</th><th>순서</th><th>사용</th>${canU ? "<th></th>" : ""}</tr></thead><tbody>
    ${l2.map(c => `<tr><td class="muted">${c.code}</td><td>${inp("n2_" + c.code, c.name, 140)}</td>
      <td>${canU ? `<select id="p2_${c.code}">${l1.map(b => `<option value="${b.code}" ${b.code === c.parent ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select>` : esc((l1.find(b => b.code === c.parent) || {}).name)}</td>
      <td>${inp("s2_" + c.code, c.sort, 60)}</td><td>${onoff("a2_" + c.code, c.active, cntL2(c.code))}</td>
      ${canU ? `<td><button class="btn" onclick="sysSaveNav('NAV_L2','${c.code}')">저장</button></td>` : ""}</tr>`).join("")}</tbody></table></div>
    ${canU ? `<div class="row"><input id="n2_new_c" placeholder="코드 (L2_ 뒤)" style="width:140px"><input id="n2_new_n" placeholder="이름" style="width:140px">
      <select id="n2_new_p">${l1.filter(b => b.active).map(b => `<option value="${b.code}">${esc(b.name)}</option>`).join("")}</select><button class="btn add" onclick="sysAddNav('NAV_L2')">+ 중분류 추가</button></div>` : ""}</div>
  </div></div>
  <div class="card"><h2>화면 메뉴 (소분류)</h2><div class="scroll"><table><thead><tr><th>코드</th><th>표시 이름</th><th>중분류</th><th>순서</th><th>사용</th>${canU ? "<th></th>" : ""}</tr></thead><tbody>
    ${ms.map(m => `<tr><td class="muted">${m.code}</td><td>${inp("nm_" + m.code, m.name, 200)}</td>
      <td>${canU ? `<select id="pm_${m.code}">${l2.map(g => `<option value="${g.code}" ${g.code === m.l2 ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select>` : esc((l2.find(g => g.code === m.l2) || {}).name)}</td>
      <td>${inp("sm_" + m.code, m.sort, 60)}</td><td>${m.active ? "사용" : '<span class="tag n">중지</span>'} <span class="muted">(사용 여부는 메뉴·권한표 관리)</span></td>
      ${canU ? `<td><button class="btn" onclick="sysSaveScreen('${m.code}')">저장</button></td>` : ""}</tr>`).join("")}</tbody></table></div></div>`;
}
function sysNavWhy() { const w = ($("#nv_why") || {}).value || ""; if (!sysReasonOk(w)) { msg("nv_msg", "변경 사유를 5자 이상 적으세요.", "err"); return null; } return w.trim(); }
async function sysSaveNav(grp, code) {
  const why = sysNavWhy(); if (!why) return;
  const k = grp === "NAV_L1" ? "1" : "2", c = rows("SELECT * FROM sys_code WHERE grp=? AND code=?", [grp, code])[0];
  const name = $(`#n${k}_${code}`).value.trim(), sort = Number($(`#s${k}_${code}`).value) || 0, active = Number($(`#a${k}_${code}`).value);
  const parent = k === "2" ? $(`#p2_${code}`).value : "";
  if (!name) return msg("nv_msg", "이름을 입력하세요.", "err");
  db.run("UPDATE sys_code SET name=?, sort=?, active=?, parent=? WHERE grp=? AND code=?", [name, sort, active, parent, grp, code]);
  await sysHist({ type: "MENU", menu: code, before: `${c.name}/${c.sort}/${c.active ? "사용" : "중지"}${c.parent ? "/" + c.parent : ""}`, after: `${name}/${sort}/${active ? "사용" : "중지"}${parent ? "/" + parent : ""}`, reason: why });
  persist(); sysRenderNav(); sysRenderNavcfg(); msg("nv_msg", "저장했습니다.", "ok");
}
async function sysAddNav(grp) {
  const why = sysNavWhy(); if (!why) return;
  const k = grp === "NAV_L1" ? "1" : "2", raw = $(`#n${k}_new_c`).value.trim().toUpperCase(), name = $(`#n${k}_new_n`).value.trim();
  if (!/^[A-Z0-9_]{2,20}$/.test(raw) || !name) return msg("nv_msg", "코드(영문 대문자·숫자·_)와 이름을 입력하세요.", "err");
  const code = (k === "1" ? "L1_" : "L2_") + raw;
  if (rows("SELECT 1 FROM sys_code WHERE grp=? AND code=?", [grp, code]).length) return msg("nv_msg", "같은 코드가 이미 있습니다.", "err");
  const s = (rows("SELECT MAX(sort) m FROM sys_code WHERE grp=?", [grp])[0].m || 0) + 10;
  db.run("INSERT INTO sys_code (grp,code,name,parent,sort,active) VALUES (?,?,?,?,?,1)", [grp, code, name, k === "2" ? $("#n2_new_p").value : "", s]);
  await sysHist({ type: "MENU", menu: code, after: "추가 " + name, reason: why });
  persist(); sysRenderNav(); sysRenderNavcfg(); msg("nv_msg", "추가했습니다.", "ok");
}
async function sysSaveScreen(code) {
  const why = sysNavWhy(); if (!why) return;
  const m = sysMenuRow(code), name = $("#nm_" + code).value.trim(), l2 = $("#pm_" + code).value, sort = Number($("#sm_" + code).value) || 0;
  if (!name) return msg("nv_msg", "표시 이름을 입력하세요.", "err");
  db.run("UPDATE sys_menu SET name=?, l2=?, sort=? WHERE code=?", [name, l2, sort, code]);
  await sysHist({ type: "MENU", menu: code, before: `${m.name}/${m.l2}/${m.sort}`, after: `${name}/${l2}/${sort}`, reason: why });
  persist(); sysRenderNav(); sysRenderNavcfg(); pageHead(cur); msg("nv_msg", "저장했습니다.", "ok");
}

/* ───── 사용자 의견 (M09_08) + 모든 화면 '의견 보내기' ───── */
function sysFbOpen() { $("#fb_modal").classList.remove("hide"); $("#fb_text").value = ""; msg("fb_msg", ""); $("#fb_where").textContent = $("#ptitle").textContent || ""; $("#fb_text").focus(); }
function sysFbClose() { $("#fb_modal").classList.add("hide"); }
function sysFbSend() {
  const t = $("#fb_text").value.trim();
  if (t.length < 5) return msg("fb_msg", "의견을 5자 이상 적어 주세요.", "err");
  const p = piiCheck("의견", t);
  if (p.length || /\d{6}\s?-\s?[1-4]\d{6}/.test(t)) return msg("fb_msg", "전화번호·주민등록번호·차량번호·이메일처럼 보이는 내용이 있어 저장하지 않았습니다. 지우고 다시 보내 주세요.", "err");
  db.run("INSERT INTO sys_feedback (at,who,screen,body,status) VALUES (?,?,?,?,'접수')", [nowStamp(), me.loginId, $("#ptitle").textContent || cur, t]);
  persist(); sysFbClose();
  if (cur === "feedback") sysRenderFeedback();
  alert("의견을 보냈습니다. 고맙습니다.");
}
function sysRenderFeedback() {
  const canU = sysCan("M09_08", "update"), st = rows("SELECT name FROM sys_code WHERE grp='FB_STATUS' AND active=1 ORDER BY sort").map(r => r.name);
  const list = rows("SELECT * FROM sys_feedback ORDER BY id DESC LIMIT 500");
  $("#feedback_box").innerHTML = `<div class="card"><h2>사용자 의견 <span class="muted" style="font-weight:400">${list.length}건</span></h2>
    <div class="info">의견은 작업 DB에만 저장되고 공개용 DB에는 들어가지 않습니다. 개인정보 형태의 글은 저장하지 않습니다.</div>
    <div class="scroll"><table><thead><tr><th>번호</th><th>일시</th><th>작성자</th><th>화면</th><th>의견</th><th>상태</th><th>처리 메모</th>${canU ? "<th></th>" : ""}</tr></thead><tbody>
    ${list.map(f => `<tr><td>${f.id}</td><td class="nowrap">${esc(f.at)}</td><td>${esc(f.who)}</td><td>${esc(f.screen)}</td><td style="white-space:pre-line">${esc(f.body)}</td>
      <td>${canU ? `<select id="fb_s_${f.id}">${st.map(s => `<option ${s === f.status ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>` : esc(f.status)}</td>
      <td>${canU ? `<input id="fb_n_${f.id}" value="${esc(f.note || "")}" style="width:180px">` : esc(f.note || "")}${f.done_by ? `<div class="muted">${esc(f.done_by)} · ${esc(f.done_at)}</div>` : ""}</td>
      ${canU ? `<td><button class="btn" onclick="sysFbSave(${f.id})">저장</button></td>` : ""}</tr>`).join("") || `<tr><td colspan="8" class="muted">들어온 의견이 없습니다.</td></tr>`}
    </tbody></table></div><div id="fbl_msg"></div></div>`;
}
function sysFbSave(id) {
  const s = $("#fb_s_" + id).value, n = $("#fb_n_" + id).value.trim();
  if (piiCheck("처리 메모", n).length) return msg("fbl_msg", "처리 메모에 개인정보 형태의 글은 넣을 수 없습니다.", "err");
  db.run("UPDATE sys_feedback SET status=?, note=?, done_by=?, done_at=? WHERE id=?", [s, n, me.loginId, nowStamp(), id]);
  persist(); sysRenderFeedback(); msg("fbl_msg", "저장했습니다.", "ok");
}

const SYS_RENDER = { preq: sysRenderPreq, matrix: sysRenderMatrix, phist: sysRenderPhist, policy: sysRenderPolicy,
  codes: sysRenderCodes, navcfg: sysRenderNavcfg, feedback: sysRenderFeedback };
