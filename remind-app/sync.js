/* 리마인드 기기 연동: 이메일 로그인 + 기기 간 동기화 (Supabase Auth/Data API, 외부 라이브러리 없음)
 *
 * - 항목과 목록마다 마지막 수정 시각(u)을 기록하고, 같은 항목은 나중에 수정한 쪽을 남깁니다.
 * - 변경은 항상 기기에 먼저 저장하고(d: 1 = 아직 서버에 보내지 않음), 연결되면 보냅니다.
 * - 삭제는 표시(x: 1)로 남겨 다른 기기에도 전달합니다.
 */
'use strict';
window.createRemindSync = ({ LS, stateKey, config, getState, norm, apply, onChange, onStatus }) => {
  const META_KEY = 'remind.sync.v1', AUTH_KEY = 'remind.auth.v1', BACKUP_KEY = 'remind.before-link.v1';
  const POLL_MS = 15000, PUSH_DELAY_MS = 800, CHUNK = 200, KEEP_DELETED_MS = 90 * 86400000;

  // ---------- 설정 확인 ----------
  const baseUrl = String((config && config.url) || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  const apiKey = String((config && config.publishableKey) || '').trim();
  const isSecretKey = k => {
    if (/^sb_secret_/.test(k)) return true;
    try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) { return false; }
  };
  const secretKey = isSecretKey(apiKey);
  const configured = !!(LS && /^https?:\/\/./.test(baseUrl) && apiKey && !secretKey);

  // ---------- 변경 기록 ----------
  const FIELDS = {
    list: ['name', 'color', 'createdAt'],
    item: ['listId', 'title', 'notes', 'due', 'time', 'repeat', 'priority', 'completed', 'completedAt', 'createdAt'],
  };
  const pack = (kind, o) => Object.fromEntries(FIELDS[kind].map(f => [f, o[f] === undefined ? null : o[f]]));
  function hash(str) { // cyrb53
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  const hashOf = (kind, o) => hash(JSON.stringify(pack(kind, o)));
  const splitKey = k => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
  const newRev = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
  const readJSON = key => { try { return JSON.parse(LS.getItem(key)); } catch (e) { return null; } };
  const readMeta = () => { const m = LS && readJSON(META_KEY); return m && m.recs ? m : null; };
  // 다른 기기의 시계가 빨라도, 이미 본 내용 위에 한 수정은 항상 더 나중 것으로 취급
  const stamp = prev => Math.max(Date.now(), (prev || 0) + 1);

  let meta = { rev: '', uid: null, cursor: 0, recs: {} };

  function* records(state) {
    for (const l of state.lists) yield ['list', l];
    for (const i of state.items) yield ['item', i];
  }
  // 현재 상태를 마지막 기록과 비교해 추가·수정·삭제된 것에 수정 시각을 남김
  function capture() {
    const seen = new Set();
    for (const [kind, o] of records(getState())) {
      const k = `${kind}:${o.id}`, h = hashOf(kind, o), r = meta.recs[k];
      seen.add(k);
      if (!r) meta.recs[k] = { u: stamp(0), h, d: 1 };
      else if (r.x || r.h !== h) meta.recs[k] = { u: stamp(r.u), h, d: 1 };
    }
    for (const [k, r] of Object.entries(meta.recs)) {
      if (!r.x && !seen.has(k)) meta.recs[k] = { u: stamp(r.u), h: '', x: 1, d: 1 };
      else if (r.x && (!r.d || !meta.uid) && Date.now() - r.u > KEEP_DELETED_MS) delete meta.recs[k];
    }
  }
  // 이 기능이 생기기 전부터 있던 데이터: 알 수 있는 마지막 활동 시각을 사용
  function baseline() {
    meta = { rev: '', uid: null, cursor: 0, recs: {} };
    for (const [kind, o] of records(getState())) {
      meta.recs[`${kind}:${o.id}`] = { u: Math.max(0, Math.floor((kind === 'item' && o.completedAt) || o.createdAt || 0)), h: hashOf(kind, o), d: 1 };
    }
  }
  function write() {
    if (!LS) return true;
    const rev = newRev();
    try {
      LS.setItem(stateKey, JSON.stringify(getState())); // 상태를 먼저 저장해야, 중간에 끊겨도 다음 실행 때 차이를 찾을 수 있음
      LS.setItem(META_KEY, JSON.stringify({ ...meta, rev }));
      meta.rev = rev;
      return true;
    } catch (e) { return false; }
  }
  // 같은 브라우저의 다른 탭(또는 설치된 앱 창)이 저장한 내용을 합침
  function mergeOtherTab(takeSettings) {
    const other = readMeta();
    if (!other || other.rev === meta.rev) return false;
    const st = readJSON(stateKey); if (!st || !Array.isArray(st.items) || !Array.isArray(st.lists)) return false;
    const byKey = new Map([...records(st)].map(([kind, o]) => [`${kind}:${o.id}`, o]));
    const changes = [];
    for (const [k, r] of Object.entries(other.recs)) {
      const mine = meta.recs[k];
      if (!mine || r.u > mine.u) {
        const [kind, id] = splitKey(k), o = byKey.get(k);
        if (!r.x && !o) continue;
        meta.recs[k] = { ...r };
        changes.push({ kind, id, deleted: !!r.x, data: o });
      } else if (r.u === mine.u && !r.d) mine.d = 0;
    }
    if (other.uid !== meta.uid) { meta.uid = other.uid; meta.cursor = other.cursor; }
    else meta.cursor = Math.max(meta.cursor, other.cursor);
    meta.rev = other.rev;
    apply(changes, { settings: takeSettings ? st.settings : null, notifiedFrom: st.items });
    return true;
  }
  const dirtyKeys = () => Object.keys(meta.recs).filter(k => meta.recs[k].d);

  // 앱이 상태를 바꾼 뒤 호출. 저장 성공 여부를 반환
  function commit() {
    capture();
    if (LS && mergeOtherTab(false)) capture();
    const ok = write();
    if (dirtyKeys().length) schedule(PUSH_DELAY_MS);
    return ok;
  }

  // ---------- 통신 ----------
  const readAuth = () => { const a = LS && readJSON(AUTH_KEY); return a && a.refresh_token && a.user ? a : null; };
  const fail = (code, message, extra) => Object.assign(new Error(message), { code }, extra);
  async function request(path, { token, body }) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(baseUrl + path, {
        method: 'POST', signal: ctl.signal, cache: 'no-store',
        headers: { apikey: apiKey, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(body || {}),
      });
      const text = await res.text();
      let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) { /* JSON이 아닌 응답 */ }
      if (!res.ok) throw fail('http', (json && (json.msg || json.message || json.error_description)) || `HTTP ${res.status}`,
        { status: res.status, reason: json && (json.error_code || json.code || json.error) });
      return json;
    } catch (e) {
      if (e.code === 'http') throw e;
      throw fail('offline', '서버에 연결하지 못했습니다');
    } finally { clearTimeout(timer); }
  }
  function storeAuth(t) {
    const a = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + (Number(t.expires_in) || 3600) * 1000, user: { id: t.user.id, email: t.user.email } };
    LS.setItem(AUTH_KEY, JSON.stringify(a));
    return a;
  }
  async function session(force) {
    const a = readAuth(); if (!a) throw fail('signed-out', '로그인이 필요합니다');
    if (!force && a.expires_at - Date.now() > 60000) return a;
    try {
      const t = await request('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: a.refresh_token } });
      if (!readAuth()) throw fail('signed-out', '로그아웃했습니다'); // 갱신하는 동안 로그아웃한 경우
      return storeAuth(t);
    } catch (e) {
      if (e.code === 'http' && [400, 401, 403].includes(e.status)) {
        LS.removeItem(AUTH_KEY);
        throw fail('expired', '로그인이 만료되었습니다. 다시 로그인해 주세요');
      }
      throw e;
    }
  }
  async function rpc(uid, since, changes) {
    for (let retry = false; ; retry = true) {
      const a = await session(retry);
      if (a.user.id !== uid) throw fail('signed-out', '계정이 바뀌었습니다');
      try {
        const res = await request('/rest/v1/rpc/remind_sync', { token: a.access_token, body: { p_since: since, p_changes: changes } });
        const now = readAuth(); // 기다리는 동안 로그아웃하거나 계정을 바꿨으면 결과를 버림
        if (!now || now.user.id !== uid) throw fail('signed-out', '로그아웃했습니다');
        return res;
      } catch (e) { if (retry || e.status !== 401) throw e; }
    }
  }

  // ---------- 동기화 ----------
  function adopt(rows) {
    const changes = [];
    for (const row of rows) {
      if (!row || !FIELDS[row.kind] || !row.id) continue;
      const k = `${row.kind}:${row.id}`, mine = meta.recs[k], u = Number(row.updated_ms);
      const data = row.deleted ? null : norm(row.kind, { ...row.data, id: row.id });
      const h = data ? hashOf(row.kind, data) : '';
      if (!mine || u > mine.u || (u === mine.u && h !== mine.h)) {
        meta.recs[k] = row.deleted ? { u, h, x: 1, d: 0 } : { u, h, d: 0 };
        changes.push({ kind: row.kind, id: String(row.id), deleted: !!row.deleted, data });
      } else if (u === mine.u) mine.d = 0;
    }
    return changes;
  }
  // 받은 내용을 상태에 반영하고 저장
  function settle(changes, opts) {
    if (changes.length) apply(changes, opts || {});
    capture(); // 반영하면서 앱이 정리한 내용(예: 사라진 목록에 있던 항목 이동)도 기록
    mergeOtherTab(false);
    const ok = write();
    if (changes.length) onChange();
    if (!ok) throw fail('storage', '기기에 저장하지 못했습니다. 저장 공간을 확인해 주세요');
  }
  async function pullAll(uid, since) {
    const rows = [];
    for (;;) {
      const res = await rpc(uid, since, []);
      rows.push(...res.rows); since = res.cursor;
      if (!res.more) return { rows, cursor: since };
    }
  }
  // 이 기기를 계정에 처음 연결: 기존 데이터를 지우지 않고 서버 데이터와 합침
  async function link(uid) {
    const { rows, cursor } = await pullAll(uid, 0);
    try { LS.setItem(BACKUP_KEY, JSON.stringify(getState())); } catch (e) { throw fail('storage', '연동 전 데이터를 백업하지 못했습니다. 저장 공간을 확인해 주세요'); }
    const switched = meta.uid && meta.uid !== uid;
    for (const [k, r] of Object.entries(meta.recs)) { if (switched && r.x) delete meta.recs[k]; else r.d = 1; }
    meta.uid = uid; meta.cursor = cursor;
    settle(adopt(rows), { firstLink: true, remoteLists: new Set(rows.filter(r => r.kind === 'list' && !r.deleted).map(r => String(r.id))) });
  }
  async function syncOnce() {
    if (mergeOtherTab(true)) onChange();
    const a = readAuth(); if (!a) return;
    const uid = a.user.id;
    if (meta.uid !== uid) await link(uid);
    const buffer = []; let more = true;
    for (let n = 0; n < 200 && more; n++) {
      const batch = dirtyKeys().sort((x, y) => (x.startsWith('list:') ? 0 : 1) - (y.startsWith('list:') ? 0 : 1)).slice(0, CHUNK);
      const live = new Map([...records(getState())].map(([kind, o]) => [`${kind}:${o.id}`, o]));
      const sent = batch.map(k => {
        const [kind, id] = splitKey(k), r = meta.recs[k];
        return { k, u: r.u, body: { kind, id, deleted: !!r.x, updated_ms: r.u, data: r.x ? null : pack(kind, live.get(k)) } };
      });
      const res = await rpc(uid, meta.cursor, sent.map(s => s.body));
      if (res.head < meta.cursor) { meta.uid = null; write(); return syncOnce(); } // 서버 데이터가 초기화된 경우 다시 합침
      sent.forEach(s => { const r = meta.recs[s.k]; if (r && r.u === s.u) r.d = 0; });
      buffer.push(...res.losers, ...res.rows);
      meta.cursor = res.cursor;
      if (!res.more) settle(adopt(buffer.splice(0))); // 목록과 항목이 나뉘어 도착해도 한꺼번에 반영
      more = res.more || dirtyKeys().length > 0;
    }
  }

  // ---------- 실행 시점 ----------
  let timer = null, running = null, again = false, failures = 0;
  let status = { state: 'idle', lastAt: null, message: '' };
  const setStatus = s => { status = { ...status, ...s }; onStatus(info()); };
  function info() {
    const a = readAuth();
    return { configured, secretKey, email: a ? a.user.email : null, pending: dirtyKeys().length, ...status };
  }
  function schedule(ms) {
    if (!configured || !readAuth()) return;
    clearTimeout(timer); timer = setTimeout(syncNow, ms);
  }
  function describe(e) {
    if (e.status === 404) return '서버에 연동용 테이블이 없습니다. supabase/schema.sql을 실행해 주세요';
    if (e.status === 429) return '요청이 많아 잠시 후 다시 시도합니다';
    if (e.status >= 500) return `서버가 응답하지 않습니다 (${e.status}). Supabase 프로젝트가 일시 중지되었는지 확인해 주세요`;
    return e.message;
  }
  function syncNow() {
    if (!configured || !readAuth()) return Promise.resolve();
    clearTimeout(timer);
    if (running) { again = true; return running; }
    running = (async () => {
      setStatus({ state: 'syncing' });
      try {
        // 여러 탭이 동시에 로그인 토큰을 갱신하거나 동기화하지 않도록 한 번에 하나만 실행
        if (navigator.locks) await navigator.locks.request('remind-sync', syncOnce); else await syncOnce();
        failures = 0;
        setStatus({ state: 'idle', lastAt: Date.now(), message: '' });
      } catch (e) {
        failures++;
        if (e.code === 'signed-out') setStatus({ state: 'idle', message: '' });
        else setStatus({ state: e.code === 'expired' ? 'expired' : e.code === 'offline' ? 'offline' : 'error', message: describe(e) });
      } finally {
        running = null;
        if (again && !failures) { again = false; schedule(PUSH_DELAY_MS); }
        else { again = false; if (document.visibilityState === 'visible') schedule(Math.min(POLL_MS * 2 ** Math.min(failures, 5), 300000)); }
      }
    })();
    return running;
  }

  // ---------- 로그인 ----------
  async function signIn(email, password, confirmSwitch) {
    let t;
    try { t = await request('/auth/v1/token?grant_type=password', { body: { email, password } }); }
    catch (e) {
      if (e.reason === 'invalid_credentials' || e.reason === 'invalid_grant') throw fail('login', '이메일 또는 비밀번호가 맞지 않습니다');
      if (e.reason === 'email_not_confirmed') throw fail('login', '이메일 확인이 끝나지 않은 계정입니다');
      throw fail('login', describe(e));
    }
    if (meta.uid && meta.uid !== t.user.id && !confirmSwitch()) return false;
    storeAuth(t); failures = 0;
    await syncNow();
    return true;
  }
  async function signOut() {
    const a = readAuth();
    LS.removeItem(AUTH_KEY); clearTimeout(timer);
    setStatus({ state: 'idle', lastAt: null, message: '' });
    if (a) try { await request('/auth/v1/logout?scope=local', { token: a.access_token }); } catch (e) { /* 이 기기에서는 이미 로그아웃됨 */ }
  }

  // ---------- 시작 ----------
  function start() {
    const saved = LS && LS.getItem(stateKey) ? readMeta() : null; // 할 일 데이터 없이 기록만 남았다면 삭제로 오해하지 않도록 새로 시작
    if (saved) { meta = saved; capture(); } else baseline();
    write();
    window.addEventListener('storage', e => {
      if (e.key === META_KEY && mergeOtherTab(true)) onChange();
      if (e.key === AUTH_KEY) { onStatus(info()); schedule(0); }
    });
    window.addEventListener('online', () => { failures = 0; schedule(0); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' || dirtyKeys().length) { failures = 0; syncNow(); }
    });
    schedule(0);
  }

  return { start, commit, info, syncNow, signIn, signOut, backup: () => LS && LS.getItem(BACKUP_KEY) };
};
