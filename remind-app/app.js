/* 리마인드 - 할 일 관리 PWA (외부 라이브러리 없음) */
(() => {
'use strict';

// ---------------- 상수 ----------------
const STORE_KEY = 'remind.v1';
const DATA_CACHE = 'remind-data';
const COLORS = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#30B0C7', '#5AC8FA',
                '#3434FF', '#5856D6', '#AF52DE', '#FF2D55', '#A2845E', '#8E8E93'];
const SMART = {
  today:     { title: '오늘', color: '#3434FF', icon: 'today' },
  scheduled: { title: '예정', color: '#FF3B30', icon: 'calendar' },
  all:       { title: '전체', color: '#48484A', icon: 'tray' },
  completed: { title: '완료', color: '#8E8E93', icon: 'check' },
};
const REPEATS = { none: '안 함', daily: '매일', weekdays: '평일', weekly: '매주', biweekly: '격주', monthly: '매월', yearly: '매년' };
const RRULES = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY',
                 biweekly: 'FREQ=WEEKLY;INTERVAL=2', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY' };
const PRIOS = ['없음', '낮음', '중간', '높음'];
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const NOTIFY_WINDOW = 6 * 3600 * 1000; // 이보다 오래 지난 알림은 띄우지 않음

const ICONS = {
  today: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/><circle cx="12" cy="15.5" r="2" fill="currentColor" stroke="none"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h.01M12 14h.01M16.5 14h.01M7.5 17.5h.01M12 17.5h.01"/>',
  tray: '<path d="M3 13l2.4-7.2A2.5 2.5 0 0 1 7.8 4h8.4a2.5 2.5 0 0 1 2.4 1.8L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 3h5l1.5-3h5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  list: '<path d="M9.5 6H20M9.5 12H20M9.5 18H20"/><circle cx="4.8" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.8" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.8" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  excl: '<path d="M12 5v9"/><circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

// ---------------- 브라우저 기능 (안전하게 접근) ----------------
const LS = (() => { try { const k = '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } })();
const SWC = (() => { try { return (location.protocol !== 'file:' && navigator.serviceWorker) || null; } catch (e) { return null; } })();
const CACHES = (() => { try { return window.caches || null; } catch (e) { return null; } })();
const hasNotif = (() => { try { return 'Notification' in window; } catch (e) { return false; } })();
const notifPerm = () => (hasNotif ? Notification.permission : 'unsupported');
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// ---------------- 유틸 ----------------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const nextHour = () => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); return hm(d); };
const isColor = c => /^#[0-9a-f]{6}$/i.test(c);

function fmtDate(s) {
  const t = today();
  if (s === t) return '오늘';
  if (s === addDays(t, 1)) return '내일';
  if (s === addDays(t, -1)) return '어제';
  const d = parseYmd(s);
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;
  return d.getFullYear() === new Date().getFullYear() ? base : `${d.getFullYear()}년 ${base}`;
}
function fmtTime(t) {
  const [h, m] = t.split(':').map(Number);
  return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${pad(m)}`;
}
const fmtDue = it => (it.due ? fmtDate(it.due) + (it.time ? ' ' + fmtTime(it.time) : '') : '');
const alertKey = it => (it.due ? `${it.due}T${it.time || state.settings.defaultTime}` : null);
function dueTs(it) {
  const k = alertKey(it); if (!k) return null;
  const [d, t] = k.split('T');
  const [y, mo, da] = d.split('-').map(Number), [h, mi] = t.split(':').map(Number);
  return new Date(y, mo - 1, da, h, mi).getTime();
}
function isOverdue(it) {
  if (!it.due || it.completed) return false;
  if (it.time) return dueTs(it) < Date.now();
  return it.due < today();
}
const sortKey = it => (it.due ? `${it.due}T${it.time || '99:99'}` : '9999');
const bySort = (a, b) => sortKey(a).localeCompare(sortKey(b)) || a.createdAt - b.createdAt;
const byOrder = (a, b) => a.createdAt - b.createdAt;

function nextDate(s, r) {
  const d = parseYmd(s);
  const clampMonth = (y, m, day) => { const last = new Date(y, m + 1, 0).getDate(); return new Date(y, m, Math.min(day, last)); };
  switch (r) {
    case 'daily': d.setDate(d.getDate() + 1); return ymd(d);
    case 'weekdays': do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6); return ymd(d);
    case 'weekly': d.setDate(d.getDate() + 7); return ymd(d);
    case 'biweekly': d.setDate(d.getDate() + 14); return ymd(d);
    case 'monthly': return ymd(clampMonth(d.getFullYear() + (d.getMonth() === 11 ? 1 : 0), (d.getMonth() + 1) % 12, d.getDate()));
    case 'yearly': return ymd(clampMonth(d.getFullYear() + 1, d.getMonth(), d.getDate()));
    default: return s;
  }
}

// ---------------- 상태 / 저장 ----------------
function defaultState() {
  return {
    version: 1,
    lists: [{ id: uid(), name: '미리 알림', color: '#3434FF', createdAt: 1 }, { id: uid() + 'w', name: '업무', color: '#FF9500', createdAt: 2 }],
    items: [],
    settings: { defaultTime: '09:00', defaultListId: null, showCompleted: false, notifBannerDismissed: false, installBannerDismissed: false },
  };
}
// 저장소·백업 파일·다른 기기에서 온 데이터를 안전한 형태로 정리
const cleanText = v => String(v || '').replace(/\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
const normList = (l, order) => ({
  id: String(l.id), name: cleanText(l.name) || '목록', color: isColor(l.color) ? l.color : '#3434FF',
  createdAt: Number(l.createdAt) || order || 0, // 예전 데이터에는 없으므로 놓여 있던 순서를 사용
});
const normItem = i => {
  const due = /^\d{4}-\d{2}-\d{2}$/.test(i.due) ? i.due : null;
  return {
    id: String(i.id), listId: String(i.listId || ''),
    title: cleanText(i.title), notes: cleanText(i.notes),
    due, time: due && /^\d{2}:\d{2}$/.test(i.time) ? i.time : null,
    repeat: due && REPEATS[i.repeat] ? i.repeat : 'none',
    priority: [0, 1, 2, 3].includes(i.priority) ? i.priority : 0,
    completed: !!i.completed, completedAt: Number(i.completedAt) || null,
    createdAt: Number(i.createdAt) || Date.now(),
    notifiedFor: typeof i.notifiedFor === 'string' ? i.notifiedFor : null,
  };
};
function normalize(s) {
  const d = defaultState();
  if (!s || typeof s !== 'object') return d;
  const lists = (Array.isArray(s.lists) ? s.lists : [])
    .filter(l => l && l.id)
    .map((l, n) => normList(l, n + 1));
  const out = { version: 1, lists: lists.length ? lists : d.lists, items: [], settings: Object.assign({}, d.settings, s.settings || {}) };
  if (!/^\d{2}:\d{2}$/.test(out.settings.defaultTime)) out.settings.defaultTime = '09:00';
  const ids = new Set(out.lists.map(l => l.id));
  out.items = (Array.isArray(s.items) ? s.items : []).filter(i => i && i.id).map(normItem);
  out.items.forEach(i => { if (!ids.has(i.listId)) i.listId = out.lists[0].id; });
  return out;
}
function load() {
  try { const raw = LS && LS.getItem(STORE_KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) { /* 손상된 데이터 */ }
  return defaultState();
}
let state = load();
let saveFailed = false;
function persist() {
  if (!LS) return;
  if (sync.commit()) saveFailed = false;
  else { if (!saveFailed) toast('기기에 저장하지 못했습니다. 저장 공간을 확인해 주세요.'); saveFailed = true; }
}
function save() { persist(); writeSnapshot(); scheduleCheck(); }

const getList = id => state.lists.find(l => l.id === id);
const getItem = id => state.items.find(i => i.id === id);
const defaultListId = () => (getList(state.settings.defaultListId) ? state.settings.defaultListId : state.lists[0].id);

// ---------------- 기기 연동 ----------------
const sync = window.createRemindSync({
  LS, stateKey: STORE_KEY, config: window.REMIND_SYNC,
  getState: () => state,
  norm: (kind, o) => (kind === 'list' ? normList(o) : normItem(o)),
  apply: applyChanges,
  onChange: () => { writeSnapshot(); scheduleCheck(); if (!swipe) render(); },
  onStatus: () => updateSyncUI(),
});
// 다른 기기나 다른 탭에서 바뀐 내용을 반영. 편집 중인 화면이 같은 객체를 쓰고 있으므로 객체는 바꾸지 않고 내용만 갱신
function applyChanges(changes, { firstLink, remoteLists, settings, notifiedFrom }) {
  if (settings) state.settings = { ...state.settings, ...settings };
  for (const c of changes) {
    const arr = c.kind === 'list' ? state.lists : state.items;
    const idx = arr.findIndex(o => o.id === c.id);
    if (c.deleted) {
      if (idx >= 0) arr.splice(idx, 1);
    } else {
      const next = c.kind === 'list' ? normList(c.data) : normItem(c.data);
      if (c.kind === 'item') {
        // 알림 표시 여부는 기기마다 따로 관리
        next.notifiedFor = idx >= 0 ? arr[idx].notifiedFor : null;
        const k = alertKey(next);
        if (firstLink && k && dueTs(next) <= Date.now()) next.notifiedFor = k; // 처음 연결할 때 지난 알림이 한꺼번에 뜨지 않게 함
      }
      if (idx >= 0) Object.assign(arr[idx], next); else arr.push(next);
    }
    if (c.kind === 'item' && (c.deleted || c.data.completed)) closeNotification(c.id);
  }
  if (firstLink && remoteLists.size) mergeLocalLists(remoteLists);
  if (notifiedFrom) {
    const done = new Map(notifiedFrom.map(i => [i.id, i.notifiedFor]));
    state.items.forEach(i => { const k = alertKey(i); if (k && done.get(i.id) === k) i.notifiedFor = k; });
  }
  if (!state.lists.length) state.lists.push(normList({ id: 'default', name: '미리 알림', createdAt: 1 }));
  state.lists.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  // 한 기기에서 목록을 지우는 동안 다른 기기에서 고친 항목은 버리지 않고 첫 목록으로 옮김
  const ids = new Set(state.lists.map(l => l.id));
  state.items.forEach(i => { if (!ids.has(i.listId)) i.listId = state.lists[0].id; });
}
// 기기마다 따로 만들어진 같은 이름의 목록('미리 알림', '업무' 등)을 하나로 합침
function mergeLocalLists(remoteLists) {
  const remote = state.lists.filter(l => remoteLists.has(l.id));
  for (const l of state.lists.filter(x => !remoteLists.has(x.id))) {
    const same = remote.find(r => r.name === l.name);
    const unused = l.createdAt <= 2 && ['미리 알림', '업무'].includes(l.name) && !state.items.some(i => i.listId === l.id);
    if (!remote.length || (!same && !unused)) continue;
    if (same) {
      state.items.forEach(i => { if (i.listId === l.id) i.listId = same.id; });
      if (state.settings.defaultListId === l.id) state.settings.defaultListId = same.id;
    }
    state.lists.splice(state.lists.indexOf(l), 1);
  }
}

// ---------------- 완료 처리 ----------------
const lingering = new Set(); const lingerTimers = {};
function linger(id) {
  lingering.add(id); clearTimeout(lingerTimers[id]);
  lingerTimers[id] = setTimeout(() => { lingering.delete(id); render(); }, 1400);
}
// 반복 항목이면 완료 기록을 남기고 다음 날짜로 넘김. 반환값: 다음 날짜 안내 문구
function completeItem(it) {
  if (it.repeat !== 'none' && it.due) {
    // 두 기기에서 같은 회차를 완료해도 기록이 하나만 남도록 회차별로 정해진 id 사용
    const doneId = `${it.id}_${it.due}`;
    state.items.push({ ...it, id: getItem(doneId) ? uid() : doneId, completed: true, completedAt: Date.now(), repeat: 'none' });
    it.due = nextDate(it.due, it.repeat);
    it.notifiedFor = null;
    return `다음 반복: ${fmtDue(it)}`;
  }
  it.completed = true; it.completedAt = Date.now();
  return null;
}
function toggleComplete(id) {
  const it = getItem(id); if (!it) return;
  if (!it.completed) {
    const msg = completeItem(it);
    if (msg) toast(msg); else linger(id);
    closeNotification(id);
  } else {
    it.completed = false; linger(id);
    const k = alertKey(it); if (k && dueTs(it) <= Date.now()) it.notifiedFor = k;
  }
  save(); render();
}
function deleteItem(id) {
  const idx = state.items.findIndex(i => i.id === id); if (idx < 0) return;
  const [it] = state.items.splice(idx, 1);
  save(); render(); closeNotification(id);
  toast('미리 알림을 삭제했습니다', '실행 취소', () => { if (getItem(it.id)) return; state.items.splice(Math.min(idx, state.items.length), 0, it); save(); render(); });
}

// ---------------- 라우팅 ----------------
const $app = document.getElementById('app');
let route = { type: 'home' };
let cameFromHome = false;
let searchQuery = '';
function parseRoute() {
  const p = (location.hash.slice(1) || '/').split('/').filter(Boolean).map(decodeURIComponent);
  if (p[0] === 'list' && p[1]) return { type: 'list', id: p[1] };
  if (SMART[p[0]]) return { type: 'smart', key: p[0] };
  return { type: 'home' };
}
function navigate(hash) { cameFromHome = route.type === 'home'; location.hash = hash; }
function goBack() { if (cameFromHome) { cameFromHome = false; history.back(); } else location.replace('#/'); }

// ---------------- 렌더링 ----------------
let openRow = null;
function render() {
  route = parseRoute();
  if (route.type === 'list' && !getList(route.id)) { location.replace('#/'); return; }
  document.body.dataset.mode = route.type === 'home' ? 'home' : 'view';
  const meta = document.querySelector('meta[name="theme-color"][media*="light"]');
  if (meta) meta.content = route.type === 'home' ? '#F2F2F7' : '#FFFFFF';
  openRow = null;
  if (route.type === 'home') {
    const body = $app.querySelector('#home-body');
    if (body && document.activeElement && document.activeElement.id === 'search') { body.innerHTML = homeBody(); return; }
    $app.innerHTML = renderHome();
  } else {
    $app.innerHTML = renderView();
  }
}

function counts() {
  const t = today(), open = state.items.filter(i => !i.completed);
  return {
    today: open.filter(i => i.due && i.due <= t).length,
    scheduled: open.filter(i => i.due).length,
    all: open.length,
    completed: state.items.length - open.length,
  };
}

function renderHome() {
  return `<header class="topbar"><span></span><button class="icon-btn" data-act="settings" aria-label="설정">${icon('gear')}</button></header>
  <main class="page">
    <div class="search">${icon('search', 'ic-s')}<input id="search" type="search" placeholder="검색" autocomplete="off" value="${esc(searchQuery)}" aria-label="검색"></div>
    <div id="home-body">${homeBody()}</div>
  </main>
  <footer class="bottombar">
    <button class="add-btn" data-act="new"><span class="plus-circ">${icon('plus')}</span>새로운 미리 알림</button>
    <button class="text-btn" data-act="new-list">목록 추가</button>
  </footer>`;
}

function homeBody() {
  const q = searchQuery.trim().toLowerCase();
  if (q) {
    const res = state.items.filter(i => (i.title + ' ' + i.notes).toLowerCase().includes(q))
      .sort((a, b) => (a.completed - b.completed) || bySort(a, b));
    return res.length ? `<div class="plain-card">${res.map(i => rowHTML(i, true)).join('')}</div>`
      : `<p class="empty">'${esc(searchQuery.trim())}'에 대한 결과 없음</p>`;
  }
  const c = counts();
  let h = '';
  if (!LS) h += `<div class="banner">${icon('bell')}<p>이 미리보기 환경에서는 데이터가 저장되지 않습니다. 설치용 파일로 실행하면 기기에 저장됩니다.</p></div>`;
  if (hasNotif && notifPerm() === 'default' && !state.settings.notifBannerDismissed) {
    h += `<div class="banner">${icon('bell')}<p>마감 시간에 알림을 받으려면 알림을 허용해 주세요.</p><button class="pill" data-act="notif-allow">허용</button><button class="x" data-act="dismiss-notif" aria-label="닫기">×</button></div>`;
  }
  if (deferredPrompt && !isStandalone() && !state.settings.installBannerDismissed) {
    h += `<div class="banner">${icon('download')}<p>홈 화면에 앱으로 설치하면 더 편리하게 사용할 수 있습니다.</p><button class="pill" data-act="install">설치</button><button class="x" data-act="dismiss-install" aria-label="닫기">×</button></div>`;
  }
  h += '<div class="smart-grid">' + Object.entries(SMART).map(([k, s]) =>
    `<button class="smart-card" data-go="#/${k}"><span class="smart-ic" style="background:${s.color}">${icon(s.icon)}</span><span class="smart-count">${c[k]}</span><span class="smart-title">${s.title}</span></button>`).join('') + '</div>';
  h += '<h2 class="section-title">나의 목록</h2><div class="group">' + state.lists.map(l => {
    const n = state.items.filter(i => i.listId === l.id && !i.completed).length;
    return `<button class="list-row" data-go="#/list/${encodeURIComponent(l.id)}"><span class="list-ic" style="background:${l.color}">${icon('list')}</span><span class="lr-inner"><span class="lr-name">${esc(l.name)}</span><span class="lr-count">${n}</span>${icon('chevR')}</span></button>`;
  }).join('') + '</div>';
  return h;
}

function rowHTML(it, showList) {
  const l = getList(it.listId) || { color: '#8E8E93', name: '' };
  const id = esc(it.id);
  const meta = [];
  if (it.due) meta.push(`<span class="${isOverdue(it) ? 'red' : ''}">${esc(fmtDue(it))}</span>`);
  if (it.due && it.repeat !== 'none') meta.push(`<span>${icon('repeat', 'ic-xs')}${REPEATS[it.repeat]}</span>`);
  if (showList) meta.push(`<span class="lname"><i class="dot" style="--c:${l.color}"></i>${esc(l.name)}</span>`);
  return `<div class="row${it.completed ? ' is-done' : ''}">
    <div class="row-actions"><button data-act="delete" data-id="${id}">삭제</button></div>
    <div class="row-main">
      <button class="check${it.completed ? ' on' : ''}" style="--c:${l.color}" data-act="toggle" data-id="${id}" aria-label="${it.completed ? '미완료로 표시' : '완료로 표시'}"></button>
      <div class="row-body" data-act="edit" data-id="${id}">
        <div class="row-title">${it.priority ? `<span class="prio" style="color:${l.color}">${'!'.repeat(it.priority)}</span> ` : ''}${esc(it.title)}</div>
        ${it.notes ? `<div class="row-notes">${esc(it.notes)}</div>` : ''}
        ${meta.length ? `<div class="row-meta">${meta.join('')}</div>` : ''}
      </div>
    </div>
  </div>`;
}

function renderView() {
  const t = today();
  const live = i => !i.completed || lingering.has(i.id);
  let title, color, sections = [], right = '', showList = true, top = '', emptyText = '미리 알림 없음', canAdd = true;

  if (route.type === 'list') {
    const l = getList(route.id);
    title = l.name; color = l.color; showList = false;
    const mine = state.items.filter(i => i.listId === l.id);
    const open = mine.filter(live).sort(byOrder);
    const done = mine.filter(i => i.completed && !lingering.has(i.id)).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    right = `<button class="text-btn" data-act="edit-list" data-id="${esc(l.id)}" style="color:${l.color}">편집</button>`;
    if (done.length) top = `<div class="done-bar"><span>완료됨 ${done.length}개</span><button data-act="toggle-show-done" style="color:${l.color}">${state.settings.showCompleted ? '가리기' : '보기'}</button></div>`;
    sections.push({ items: open });
    if (state.settings.showCompleted) sections.push({ title: '완료됨', color: 'var(--sub)', items: done });
  } else {
    const s = SMART[route.key];
    title = s.title; color = s.color;
    if (route.key === 'today') {
      const its = state.items.filter(i => live(i) && i.due && i.due <= t).sort(bySort);
      const over = its.filter(i => i.due < t);
      sections = [{ title: '지난 기한', color: 'var(--red)', items: over }, { title: over.length ? '오늘' : '', items: its.filter(i => i.due === t) }];
    } else if (route.key === 'scheduled') {
      const its = state.items.filter(i => live(i) && i.due).sort(bySort);
      const groups = new Map();
      its.filter(i => i.due >= t).forEach(i => { if (!groups.has(i.due)) groups.set(i.due, []); groups.get(i.due).push(i); });
      sections = [{ title: '지난 기한', color: 'var(--red)', items: its.filter(i => i.due < t) },
        ...[...groups].map(([d, arr]) => ({ title: fmtDate(d), items: arr }))];
    } else if (route.key === 'all') {
      sections = state.lists.map(l => ({ title: l.name, color: l.color, items: state.items.filter(i => i.listId === l.id && live(i)).sort(byOrder) }));
    } else {
      canAdd = false; emptyText = '완료된 항목 없음';
      const its = state.items.filter(i => i.completed || lingering.has(i.id)).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      const groups = new Map();
      its.forEach(i => { const d = ymd(new Date(i.completedAt || Date.now())); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(i); });
      sections = [...groups].map(([d, arr]) => ({ title: fmtDate(d), items: arr }));
      if (its.length) right = `<button class="text-btn" data-act="clear-completed" style="color:var(--red)">모두 지우기</button>`;
    }
  }

  const body = sections.filter(s => s.items.length).map(s =>
    `<section>${s.title ? `<h3 class="sec-h" style="color:${s.color || color}">${esc(s.title)}</h3>` : ''}<div>${s.items.map(i => rowHTML(i, showList)).join('')}</div></section>`).join('');

  return `<header class="topbar"><button class="back-btn" data-act="back">${icon('chevL')}목록</button><div>${right}</div></header>
  <main class="page">
    <h1 class="view-title" style="color:${color}">${esc(title)}</h1>
    ${top}
    ${body || `<p class="empty">${emptyText}</p>`}
  </main>
  ${canAdd ? `<footer class="bottombar"><button class="add-btn" data-act="new" style="color:${route.type === 'smart' && route.key === 'all' ? 'var(--accent)' : color}"><span class="plus-circ">${icon('plus')}</span>새로운 미리 알림</button><span></span></footer>` : ''}`;
}

// ---------------- 이벤트 (본문) ----------------
let suppressClick = 0;
$app.addEventListener('click', e => {
  if (Date.now() - suppressClick < 350) { e.preventDefault(); return; }
  const go = e.target.closest('[data-go]');
  if (go) { navigate(go.dataset.go); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const id = a.dataset.id;
  switch (a.dataset.act) {
    case 'back': goBack(); break;
    case 'settings': openSettings(); break;
    case 'new': newItem(); break;
    case 'new-list': openListSheet(null); break;
    case 'edit-list': openListSheet(id); break;
    case 'toggle': toggleComplete(id); break;
    case 'edit': openItemSheet(id); break;
    case 'delete': deleteItem(id); break;
    case 'toggle-show-done': state.settings.showCompleted = !state.settings.showCompleted; persist(); render(); break;
    case 'clear-completed': {
      const n = state.items.filter(i => i.completed).length;
      if (n && confirm(`완료된 항목 ${n}개를 모두 삭제할까요?`)) { state.items = state.items.filter(i => !i.completed); save(); render(); }
      break;
    }
    case 'notif-allow': requestNotif(); break;
    case 'dismiss-notif': state.settings.notifBannerDismissed = true; persist(); render(); break;
    case 'install': doInstall(); break;
    case 'dismiss-install': state.settings.installBannerDismissed = true; persist(); render(); break;
  }
});
$app.addEventListener('input', e => {
  if (e.target.id === 'search') { searchQuery = e.target.value; $app.querySelector('#home-body').innerHTML = homeBody(); }
});

// 왼쪽으로 밀어서 삭제
let swipe = null;
function closeRow() { if (openRow) { openRow.style.transform = ''; openRow = null; } }
$app.addEventListener('touchstart', e => {
  const main = e.target.closest('.row-main');
  if (openRow && main !== openRow && !e.target.closest('.row-actions')) { closeRow(); suppressClick = Date.now(); }
  if (!main) return;
  const t = e.touches[0];
  swipe = { main, x: t.clientX, y: t.clientY, base: main === openRow ? -88 : 0, pos: 0, decided: false, active: false };
}, { passive: true });
$app.addEventListener('touchmove', e => {
  if (!swipe) return;
  const t = e.touches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
  if (!swipe.decided) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    swipe.decided = true; swipe.active = Math.abs(dx) > Math.abs(dy);
    if (!swipe.active) { swipe = null; return; }
    swipe.main.style.transition = 'none';
  }
  e.preventDefault();
  swipe.pos = Math.max(-120, Math.min(0, swipe.base + dx));
  swipe.main.style.transform = `translateX(${swipe.pos}px)`;
}, { passive: false });
$app.addEventListener('touchend', () => {
  const s = swipe; swipe = null;
  if (!s || !s.active) return;
  s.main.style.transition = ''; suppressClick = Date.now();
  if (s.pos < -44) { s.main.style.transform = 'translateX(-88px)'; openRow = s.main; }
  else { s.main.style.transform = ''; if (openRow === s.main) openRow = null; }
});

window.addEventListener('hashchange', () => { if (sheet) hideSheet(true); render(); window.scrollTo(0, 0); });

// ---------------- 시트(하단 패널) ----------------
const $sheetRoot = document.getElementById('sheet-root');
let sheet = null;
function openSheet(html, handlers, init) {
  if (sheet) hideSheet(true);
  $sheetRoot.innerHTML = `<div class="backdrop"></div><div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  const el = $sheetRoot.querySelector('.sheet'), bd = $sheetRoot.querySelector('.backdrop');
  sheet = { el, bd, afterClose: null };
  requestAnimationFrame(() => requestAnimationFrame(() => { bd.classList.add('open'); el.classList.add('open'); }));
  bd.addEventListener('click', () => closeSheet());
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-sact]');
    if (b && handlers[b.dataset.sact]) handlers[b.dataset.sact](b, e);
  });
  history.pushState({ modal: true }, '');
  if (init) init(el);
}
// 안드로이드 뒤로 가기 버튼으로도 닫히도록 history 와 연동
function closeSheet(after) {
  if (!sheet) { if (after) after(); return; }
  sheet.afterClose = after || null;
  if (history.state && history.state.modal) history.back(); else hideSheet();
}
function hideSheet(immediate) {
  const s = sheet; if (!s) return;
  sheet = null;
  if (document.activeElement && s.el.contains(document.activeElement)) document.activeElement.blur();
  s.el.classList.remove('open'); s.bd.classList.remove('open');
  const rm = () => { s.el.remove(); s.bd.remove(); };
  if (immediate) rm(); else setTimeout(rm, 320);
  if (s.afterClose) s.afterClose();
}
window.addEventListener('popstate', () => { if (sheet) hideSheet(); });

// ---------------- 항목 편집 시트 ----------------
function newItem() {
  const d = {};
  if (route.type === 'list') d.listId = route.id;
  if (route.type === 'smart' && (route.key === 'today' || route.key === 'scheduled')) d.due = today();
  openItemSheet(null, d);
}

function openItemSheet(id, defaults = {}) {
  const existing = id ? getItem(id) : null;
  if (id && !existing) return;
  const isNew = !existing;
  const d = existing ? { ...existing } : {
    title: '', notes: '', due: defaults.due || null, time: null, repeat: 'none', priority: 0,
    listId: defaults.listId && getList(defaults.listId) ? defaults.listId : defaultListId(),
  };
  const lists = state.lists.map(l => `<button class="pick${l.id === d.listId ? ' on' : ''}" data-sact="pick-list" data-id="${esc(l.id)}" style="--c:${l.color}"><i class="dot"></i>${esc(l.name)}</button>`).join('');
  const html = `
  <div class="sheet-head"><button class="text-btn" data-sact="cancel">취소</button><div class="sheet-title">${isNew ? '새로운 미리 알림' : '세부사항'}</div><button class="text-btn strong" data-sact="save">${isNew ? '추가' : '완료'}</button></div>
  <div class="sheet-body">
    <div class="group"><input id="f-title" class="f-title" placeholder="제목" value="${esc(d.title)}" enterkeyhint="done" autocomplete="off"><textarea id="f-notes" class="f-notes" placeholder="메모" rows="2">${esc(d.notes)}</textarea></div>
    <div class="group">
      <div class="frow"><span class="frow-ic" style="background:#FF3B30">${icon('calendar')}</span><div class="frow-label">날짜<div class="frow-sub" id="sub-date"></div></div><label class="switch"><input type="checkbox" id="f-hasdate" aria-label="날짜 지정"><span></span></label></div>
      <div class="frow-extra" id="x-date"><input type="date" id="f-date" aria-label="날짜"><div class="chips">
        <button class="chip" data-sact="quick" data-q="0">오늘</button><button class="chip" data-sact="quick" data-q="1">내일</button>
        <button class="chip" data-sact="quick" data-q="weekend">이번 주말</button><button class="chip" data-sact="quick" data-q="nextweek">다음 주 월요일</button></div></div>
      <div class="frow"><span class="frow-ic" style="background:#3434FF">${icon('clock')}</span><div class="frow-label">시간<div class="frow-sub" id="sub-time"></div></div><label class="switch"><input type="checkbox" id="f-hastime" aria-label="시간 지정"><span></span></label></div>
      <div class="frow-extra" id="x-time"><input type="time" id="f-time" aria-label="시간"></div>
      <div class="frow" id="row-repeat"><span class="frow-ic" style="background:#8E8E93">${icon('repeat')}</span><div class="frow-label">반복</div><select id="f-repeat" aria-label="반복">${Object.entries(REPEATS).map(([k, v]) => `<option value="${k}"${k === d.repeat ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
    </div>
    <div class="group"><div class="frow"><span class="frow-ic" style="background:#FF9500">${icon('excl')}</span><div class="frow-label">우선순위</div></div>
      <div class="seg-wrap"><div class="seg">${PRIOS.map((p, i) => `<button data-sact="prio" data-p="${i}" class="${i === d.priority ? 'on' : ''}">${p}</button>`).join('')}</div></div></div>
    <div class="group"><div class="frow"><span class="frow-ic" style="background:#5856D6">${icon('list')}</span><div class="frow-label">목록</div></div><div class="list-pick">${lists}</div></div>
    <div class="group" id="cal-group">
      <button class="action-row" data-sact="gcal">${icon('calendar')}Google 캘린더에 추가</button>
      <button class="action-row" data-sact="ics">${icon('download')}캘린더 파일(.ics)로 저장</button>
    </div>
    ${isNew ? '' : `<div class="group"><button class="action-row danger" data-sact="delete">${icon('trash')}미리 알림 삭제</button></div>`}
  </div>`;

  let $;
  const upd = () => {
    $('#sub-date').textContent = d.due ? fmtDate(d.due) : '';
    $('#sub-time').textContent = d.time ? fmtTime(d.time) : '';
    $('#x-date').hidden = !d.due; $('#x-time').hidden = !d.time;
    $('#row-repeat').hidden = !d.due; $('#cal-group').hidden = !d.due;
    $('#f-hasdate').checked = !!d.due; $('#f-hastime').checked = !!d.time;
    if (d.due) $('#f-date').value = d.due;
    if (d.time) $('#f-time').value = d.time;
  };
  const draftItem = () => ({ ...d, id: existing ? existing.id : uid(), title: d.title.trim() || '미리 알림' });
  const doSave = () => {
    const title = d.title.trim();
    if (!title) { toast('제목을 입력해 주세요'); $('#f-title').focus(); return; }
    const it = existing || { id: uid(), createdAt: Date.now(), completed: false, completedAt: null, notifiedFor: null };
    Object.assign(it, {
      title, notes: d.notes.trim(), due: d.due || null, time: d.due ? d.time : null,
      repeat: d.due ? d.repeat : 'none', priority: d.priority, listId: d.listId,
    });
    const k = alertKey(it);
    it.notifiedFor = k && dueTs(it) <= Date.now() ? k : null; // 이미 지난 시각이면 즉시 알림을 띄우지 않음
    if (!getItem(it.id)) state.items.push(it); // 새 항목이거나, 편집하는 동안 다른 기기에서 삭제된 항목
    save(); render();
    closeSheet();
    if (it.due && notifPerm() === 'default') requestNotif();
  };

  openSheet(html, {
    cancel: () => closeSheet(),
    save: doSave,
    quick: b => {
      const now = new Date(), dow = now.getDay(), q = b.dataset.q;
      const n = q === 'weekend' ? (6 - dow + 7) % 7 : q === 'nextweek' ? ((1 - dow + 7) % 7 || 7) : Number(q);
      d.due = addDays(today(), n); upd();
    },
    prio: b => { d.priority = Number(b.dataset.p); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); },
    'pick-list': b => { d.listId = b.dataset.id; b.parentNode.querySelectorAll('.pick').forEach(x => x.classList.toggle('on', x === b)); },
    gcal: () => { window.open(gcalUrl(draftItem()), '_blank', 'noopener'); },
    ics: () => { const it = draftItem(); download(`${safeName(it.title)}.ics`, icsCalendar([it]), 'text/calendar;charset=utf-8'); },
    delete: () => { const did = existing.id; closeSheet(() => deleteItem(did)); },
  }, el => {
    $ = s => el.querySelector(s);
    upd();
    $('#f-hasdate').addEventListener('change', e => { if (e.target.checked) d.due = d.due || today(); else { d.due = null; d.time = null; } upd(); });
    $('#f-date').addEventListener('change', e => { d.due = e.target.value || null; if (!d.due) d.time = null; upd(); });
    $('#f-hastime').addEventListener('change', e => { if (e.target.checked) { d.time = d.time || nextHour(); if (!d.due) d.due = today(); } else d.time = null; upd(); });
    $('#f-time').addEventListener('change', e => { d.time = e.target.value || null; upd(); });
    $('#f-repeat').addEventListener('change', e => { d.repeat = e.target.value; });
    $('#f-title').addEventListener('input', e => { d.title = e.target.value; });
    const notes = $('#f-notes');
    const grow = () => { notes.style.height = 'auto'; notes.style.height = Math.min(notes.scrollHeight, 220) + 'px'; };
    notes.addEventListener('input', e => { d.notes = e.target.value; grow(); });
    grow();
    $('#f-title').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); doSave(); } });
    if (isNew) setTimeout(() => $('#f-title').focus(), 330);
  });
}

// ---------------- 목록 편집 시트 ----------------
function openListSheet(id) {
  const l = id ? getList(id) : null;
  const d = l ? { ...l } : { name: '', color: COLORS[(state.lists.length * 5 + 1) % COLORS.length] };
  const html = `
  <div class="sheet-head"><button class="text-btn" data-sact="cancel">취소</button><div class="sheet-title">${l ? '목록 정보' : '새로운 목록'}</div><button class="text-btn strong" data-sact="save">완료</button></div>
  <div class="sheet-body">
    <div class="group lp" style="--c:${d.color}"><div class="lp-preview">${icon('list')}</div><input id="l-name" class="lp-name" placeholder="목록 이름" value="${esc(d.name)}" maxlength="40" autocomplete="off" enterkeyhint="done"></div>
    <div class="group"><div class="palette">${COLORS.map(c => `<button class="swatch${c === d.color ? ' on' : ''}" style="--c:${c}" data-sact="color" data-c="${c}" aria-label="색상 ${c}"></button>`).join('')}</div></div>
    ${l ? `<div class="group"><button class="action-row danger" data-sact="del-list">${icon('trash')}목록 삭제</button></div>` : ''}
  </div>`;
  let $;
  const doSave = () => {
    const name = $('#l-name').value.trim();
    if (!name) { toast('목록 이름을 입력해 주세요'); $('#l-name').focus(); return; }
    if (l) Object.assign(l, { name, color: d.color });
    if (!l || !getList(l.id)) state.lists.push(l || { id: uid(), name, color: d.color, createdAt: Date.now() });
    save(); render(); closeSheet();
  };
  openSheet(html, {
    cancel: () => closeSheet(),
    save: doSave,
    color: b => { d.color = b.dataset.c; $('.lp').style.setProperty('--c', d.color); $('.palette').querySelectorAll('.swatch').forEach(x => x.classList.toggle('on', x === b)); },
    'del-list': () => {
      if (state.lists.length <= 1) { toast('목록은 최소 1개 이상 있어야 합니다'); return; }
      const n = state.items.filter(i => i.listId === l.id).length;
      if (!confirm(`'${l.name}' 목록${n ? `과 미리 알림 ${n}개` : ''}를 삭제할까요?`)) return;
      state.lists = state.lists.filter(x => x.id !== l.id);
      state.items = state.items.filter(i => i.listId !== l.id);
      save(); closeSheet(() => render());
    },
  }, el => {
    $ = s => el.querySelector(s);
    $('#l-name').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); doSave(); } });
    if (!l) setTimeout(() => $('#l-name').focus(), 330);
  });
}

// ---------------- 설정 시트 ----------------
function settingsBody() {
  const p = notifPerm();
  const label = { granted: '허용됨', denied: '차단됨', default: '요청 전', unsupported: '지원하지 않음' }[p];
  return `
  <div><div class="g-label">알림</div><div class="group">
    <div class="frow"><span class="frow-ic" style="background:#FF3B30">${icon('bell')}</span><div class="frow-label">알림 권한</div><span class="val">${label}</span></div>
    ${p === 'default' ? `<button class="action-row" data-sact="notif-request">알림 권한 요청</button>` : ''}
    ${p === 'granted' ? `<button class="action-row" data-sact="notif-test">테스트 알림 보내기</button>` : ''}
    <div class="frow"><span class="frow-ic" style="background:#3434FF">${icon('clock')}</span><div class="frow-label">날짜만 지정한 항목의 알림 시각</div><input type="time" id="s-deftime" class="inline-time" value="${state.settings.defaultTime}"></div>
  </div>
  ${p === 'denied' ? `<p class="set-note">알림이 차단되어 있습니다. 설치한 앱은 휴대전화 설정 → 애플리케이션 → 리마인드 → 알림에서, 브라우저에서는 주소창 왼쪽 아이콘 → 권한 → 알림에서 허용해 주세요.</p>` : ''}
  <p class="set-note">웹 앱 알림은 앱이 열려 있거나 최근까지 사용한 상태일 때 정확하게 표시됩니다. 앱을 완전히 종료하면 정해진 시각에 알림이 오지 않을 수 있으니, 중요한 일정은 항목 세부사항의 'Google 캘린더에 추가'를 함께 사용해 주세요.</p></div>

  <div><div class="g-label">목록</div><div class="group"><div class="frow"><div class="frow-label">기본 목록</div><select id="s-deflist">${state.lists.map(l => `<option value="${esc(l.id)}"${l.id === defaultListId() ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div></div></div>

  <div><div class="g-label">앱 설치</div><div class="group">
    ${isStandalone() ? `<div class="frow"><div class="frow-label">설치된 앱으로 실행 중입니다</div></div>` : `<button class="action-row" data-sact="install">${icon('download')}홈 화면에 앱 설치</button>`}
  </div>${isStandalone() ? '' : `<p class="set-note">설치 버튼이 동작하지 않으면 Chrome 오른쪽 위 ⋮ 메뉴에서 '앱 설치' 또는 '홈 화면에 추가'를 선택해 주세요. 삼성 인터넷은 하단 메뉴 → '현재 페이지 추가' → '홈 화면'입니다.</p>`}</div>

  <div><div class="g-label">기기 연동</div><div class="group" id="sync-group">${syncGroup()}</div>
  <p class="set-note">${syncNote()}</p></div>

  <div><div class="g-label">데이터</div><div class="group">
    <button class="action-row" data-sact="export">백업 파일 내보내기 (JSON)</button>
    <button class="action-row" data-sact="import">백업 파일 가져오기</button>
    ${sync.backup() ? '<button class="action-row" data-sact="export-before">연동 직전 데이터 내보내기 (JSON)</button>' : ''}
    <button class="action-row" data-sact="ics-all">예정된 항목 전체를 캘린더 파일로 저장 (.ics)</button>
  </div><p class="set-note">${sync.info().email ? '데이터는 이 기기와 연동 서버(Supabase)에 함께 보관됩니다.' : '모든 데이터는 이 기기의 브라우저 저장소에만 보관되며 서버로 전송되지 않습니다.'} 앱 데이터 삭제나 브라우저 데이터 삭제 시 함께 지워지므로 가끔 백업해 주세요. <span id="s-persist"></span></p>
  <input type="file" id="s-file" accept="application/json,.json" hidden></div>
  <p class="set-note center">리마인드 v1.1</p>`;
}
function syncGroup() {
  const s = sync.info();
  if (s.secretKey) return `<div class="frow"><div class="frow-label red">비밀 키가 설정되어 있어 연동을 껐습니다</div></div>`;
  if (!s.configured) return `<div class="frow"><div class="frow-label">연동이 설정되지 않았습니다</div></div>`;
  if (!s.email) return `
    <form id="sync-form"><input id="sync-email" class="f-line" type="email" placeholder="이메일" autocomplete="username" required aria-label="이메일"><input id="sync-pw" class="f-line" type="password" placeholder="비밀번호" autocomplete="current-password" required aria-label="비밀번호">
    <button class="action-row" id="sync-submit">로그인하고 연동 시작</button></form>`;
  return `
    <div class="frow"><div class="frow-label">${esc(s.email)}<div class="frow-sub" id="sync-status">${esc(syncStatusText(s))}</div></div></div>
    <button class="action-row" data-sact="sync-now">지금 동기화</button>
    <button class="action-row danger" data-sact="sync-out">로그아웃</button>`;
}
function syncStatusText(s) {
  if (s.state === 'syncing' && (!s.lastAt || s.pending)) return '동기화 중';
  const wait = s.pending ? ` · 보낼 변경 ${s.pending}개` : '';
  if (s.message) return s.message + wait;
  return s.lastAt ? `마지막 동기화 ${fmtTime(hm(new Date(s.lastAt)))}${wait}` : `아직 동기화하지 않았습니다${wait}`;
}
function syncNote() {
  const s = sync.info();
  if (s.secretKey) return 'sync-config.js에 비밀 키(sb_secret_ 또는 service_role)가 들어 있습니다. 대시보드에서 그 키를 즉시 교체하고, 공개용 키(sb_publishable_)로 바꿔 주세요.';
  if (!s.configured) return 'PC와 휴대폰에서 같은 할 일을 보려면 README의 \'PC와 휴대폰 연동하기\'에 따라 sync-config.js를 설정해 주세요.';
  if (!s.email) return '두 기기에서 같은 계정으로 로그인하면 할 일이 자동으로 맞춰집니다. 이 기기에 있던 할 일은 지워지지 않고 합쳐집니다.';
  return '인터넷이 없을 때 바꾼 내용은 기기에 저장했다가 연결되면 맞춥니다. 같은 항목을 양쪽에서 고치면 나중에 고친 내용이 남습니다. 알림 설정과 기본 목록은 기기마다 따로 저장됩니다.';
}
let refreshSettings = null, syncState = '';
function updateSyncUI() {
  const s = sync.info();
  if (s.state === 'expired' && syncState !== 'expired') toast('연동 로그인이 만료되었습니다. 설정에서 다시 로그인해 주세요');
  syncState = s.state;
  if (!refreshSettings || !document.getElementById('sync-group')) return;
  // 로그인 여부가 바뀌었을 때만 다시 그려, 입력 중인 내용이 지워지지 않게 함
  if (!!document.getElementById('sync-form') === !!s.email) { refreshSettings(); return; }
  const el = document.getElementById('sync-status'); if (el) el.textContent = syncStatusText(s);
}
function openSettings() {
  const html = `<div class="sheet-head"><span></span><div class="sheet-title">설정</div><button class="text-btn strong" data-sact="close">완료</button></div><div class="sheet-body" id="s-body">${settingsBody()}</div>`;
  let el;
  const refresh = () => { el.querySelector('#s-body').innerHTML = settingsBody(); bind(); };
  const bind = () => {
    el.querySelector('#s-deftime').addEventListener('change', e => {
      if (!e.target.value) return;
      state.settings.defaultTime = e.target.value;
      // 새 시각이 이미 지났으면 바로 울리지 않도록 처리
      state.items.forEach(i => { if (i.due && !i.time && !i.completed && dueTs(i) <= Date.now()) i.notifiedFor = alertKey(i); });
      save();
    });
    el.querySelector('#s-deflist').addEventListener('change', e => { state.settings.defaultListId = e.target.value; persist(); });
    el.querySelector('#s-file').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data || !Array.isArray(data.lists) || !Array.isArray(data.items)) throw new Error('형식 오류');
        if (!confirm(`백업 파일의 목록 ${data.lists.length}개, 미리 알림 ${data.items.length}개로 현재 데이터를 바꿀까요?${sync.info().email ? ' 연동된 다른 기기의 데이터도 함께 바뀝니다.' : ''}`)) return;
        state = normalize(data); save(); render(); refresh(); toast('백업을 가져왔습니다');
      } catch (err) { toast('올바른 백업 파일이 아닙니다'); }
      e.target.value = '';
    });
    const form = el.querySelector('#sync-form');
    if (form) form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('#sync-submit'); btn.disabled = true; btn.textContent = '로그인 중';
      try {
        const ok = await sync.signIn(form.querySelector('#sync-email').value.trim(), form.querySelector('#sync-pw').value,
          () => confirm('이전에 연동한 계정과 다른 계정입니다. 이 기기의 할 일을 새 계정에 합칠까요?'));
        const s = sync.info();
        if (ok) toast(s.message || '연동을 시작했습니다');
      } catch (err) { toast(err.message); }
      btn.disabled = false; btn.textContent = '로그인하고 연동 시작';
    });
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(ok => { const s = el.querySelector('#s-persist'); if (s) s.textContent = ok ? '(영구 저장소로 보호됨)' : ''; }).catch(() => {});
    }
  };
  openSheet(html, {
    close: () => closeSheet(),
    'notif-request': () => requestNotif().then(refresh),
    'notif-test': () => showNotification('테스트 알림', { body: '알림이 정상적으로 동작합니다.', tag: 'remind-test' }).then(ok => { if (!ok) toast('알림을 표시하지 못했습니다'); }),
    install: () => doInstall(),
    export: () => download(`리마인드-백업-${today()}.json`, JSON.stringify(state, null, 2), 'application/json'),
    'export-before': () => download(`리마인드-연동전-백업-${today()}.json`, sync.backup(), 'application/json'),
    import: () => el.querySelector('#s-file').click(),
    'sync-now': () => sync.syncNow(),
    'sync-out': () => { if (confirm('이 기기에서 로그아웃할까요? 할 일은 이 기기에 그대로 남고, 다시 로그인할 때까지 연동만 멈춥니다.')) sync.signOut(); },
    'ics-all': () => {
      const its = state.items.filter(i => !i.completed && i.due);
      if (!its.length) { toast('날짜가 지정된 미리 알림이 없습니다'); return; }
      download(`리마인드-일정-${today()}.ics`, icsCalendar(its), 'text/calendar;charset=utf-8');
    },
  }, e => { el = e; refreshSettings = refresh; bind(); });
}

// ---------------- 캘린더 연동 ----------------
const compact = (date, time) => date.replace(/-/g, '') + (time ? 'T' + time.replace(':', '') + '00' : '');
function eventRange(it) {
  if (it.time) {
    const end = new Date(dueTs(it) + 30 * 60000);
    return { start: compact(it.due, it.time), end: compact(ymd(end), hm(end)) };
  }
  return { start: compact(it.due), end: compact(addDays(it.due, 1)) };
}
function gcalUrl(it) {
  const r = eventRange(it);
  const p = new URLSearchParams({ action: 'TEMPLATE', text: it.title, dates: `${r.start}/${r.end}` });
  if (it.notes) p.set('details', it.notes);
  if (RRULES[it.repeat]) p.set('recur', 'RRULE:' + RRULES[it.repeat]);
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}
const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function icsCalendar(items) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const [dh, dm] = state.settings.defaultTime.split(':').map(Number);
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Remind PWA//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  items.forEach(it => {
    const r = eventRange(it);
    out.push('BEGIN:VEVENT', `UID:${it.id}@remind.local`, `DTSTAMP:${stamp}`);
    if (it.time) out.push(`DTSTART:${r.start}`, `DTEND:${r.end}`);
    else out.push(`DTSTART;VALUE=DATE:${r.start}`, `DTEND;VALUE=DATE:${r.end}`);
    out.push(`SUMMARY:${icsEsc(it.title)}`);
    if (it.notes) out.push(`DESCRIPTION:${icsEsc(it.notes)}`);
    if (RRULES[it.repeat]) out.push(`RRULE:${RRULES[it.repeat]}`);
    out.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(it.title)}`,
      it.time ? 'TRIGGER:-PT0M' : `TRIGGER:PT${dh}H${dm}M`, 'END:VALARM', 'END:VEVENT');
  });
  out.push('END:VCALENDAR');
  return out.join('\r\n') + '\r\n';
}
const safeName = s => (s || '미리 알림').replace(/[\\/:*?"<>|]/g, '').slice(0, 40) || '미리 알림';
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------------- 알림 ----------------
async function requestNotif() {
  if (!hasNotif) { toast('이 브라우저는 알림을 지원하지 않습니다'); return; }
  try {
    const p = await Notification.requestPermission();
    if (p === 'granted') { toast('알림이 허용되었습니다'); registerPeriodic(); }
    else if (p === 'denied') toast('알림이 차단되었습니다. 설정에서 허용할 수 있습니다');
  } catch (e) { /* 무시 */ }
  render();
}
async function getReg() {
  if (!SWC) return null;
  try { return (await SWC.getRegistration()) || null; } catch (e) { return null; }
}
async function showNotification(title, opts) {
  if (notifPerm() !== 'granted') return false;
  const o = Object.assign({ icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', lang: 'ko', vibrate: [180, 80, 180] }, opts);
  const reg = await getReg();
  try {
    if (reg) { await reg.showNotification(title, o); return true; }
    delete o.actions; new Notification(title, o); return true; // 서비스 워커가 없을 때(데스크톱 등)
  } catch (e) { return false; }
}
function notifBody(it) {
  const l = getList(it.listId);
  return [it.time ? fmtTime(it.time) : null, l && l.name, it.notes && it.notes.slice(0, 80)].filter(Boolean).join(' · ');
}
function notifyItem(it) {
  return showNotification(it.title || '미리 알림', {
    body: notifBody(it), tag: 'r-' + it.id, renotify: true, data: { id: it.id },
    actions: [{ action: 'done', title: '완료' }],
  });
}
async function closeNotification(id) {
  const reg = await getReg(); if (!reg || !reg.getNotifications) return;
  try { (await reg.getNotifications({ tag: 'r-' + id })).forEach(n => n.close()); } catch (e) { /* 무시 */ }
}

let dueTimer = null;
function checkDue() {
  const now = Date.now(); let next = Infinity, changed = false;
  for (const it of state.items) {
    if (it.completed || !it.due) continue;
    const k = alertKey(it);
    if (it.notifiedFor === k) continue;
    const t = dueTs(it);
    if (t <= now) { it.notifiedFor = k; changed = true; if (now - t < NOTIFY_WINDOW) notifyItem(it); }
    else next = Math.min(next, t);
  }
  if (changed) { persist(); writeSnapshot(); render(); }
  clearTimeout(dueTimer);
  if (next < Infinity) dueTimer = setTimeout(checkDue, Math.min(next - now + 300, 2147483000));
}
function scheduleCheck() { clearTimeout(dueTimer); dueTimer = setTimeout(checkDue, 50); }

// 서비스 워커와 공유하는 알림 예정 목록 (앱이 백그라운드일 때 주기적 동기화에서 사용)
async function writeSnapshot() {
  if (!CACHES) return;
  try {
    const pend = state.items.filter(i => !i.completed && i.due && i.notifiedFor !== alertKey(i))
      .map(i => ({ id: i.id, title: i.title, body: notifBody(i), ts: dueTs(i), key: alertKey(i) }));
    const c = await CACHES.open(DATA_CACHE);
    await c.put(new URL('__due.json', location.href).href, new Response(JSON.stringify(pend), { headers: { 'content-type': 'application/json' } }));
  } catch (e) { /* 무시 */ }
}
function applyAction(action, id) {
  const it = getItem(id); if (!it) return false;
  if (action === 'done' && !it.completed) { const msg = completeItem(it); toast(msg || `'${it.title}' 완료`); return true; }
  if (action === 'open') { openItemSheet(id); }
  return false;
}
async function syncFromSW() {
  if (!CACHES) return;
  try {
    const c = await CACHES.open(DATA_CACHE); let changed = false;
    const nr = await c.match(new URL('__notified.json', location.href).href);
    if (nr) {
      const map = await nr.json();
      state.items.forEach(i => { if (map[i.id] && map[i.id] === alertKey(i) && i.notifiedFor !== map[i.id]) { i.notifiedFor = map[i.id]; changed = true; } });
    }
    const aUrl = new URL('__actions.json', location.href).href;
    const ar = await c.match(aUrl);
    if (ar) {
      const acts = await ar.json(); await c.delete(aUrl);
      acts.forEach(a => { if (applyAction(a.action, a.id)) changed = true; });
    }
    if (changed) { save(); render(); }
  } catch (e) { /* 무시 */ }
}
async function registerPeriodic() {
  try {
    const reg = await getReg(); if (!reg || !('periodicSync' in reg)) return;
    const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (st.state === 'granted') await reg.periodicSync.register('remind-check', { minInterval: 15 * 60 * 1000 });
  } catch (e) { /* 지원하지 않는 환경 */ }
}

// ---------------- 설치 ----------------
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; if (route.type === 'home') render(); });
window.addEventListener('appinstalled', () => { deferredPrompt = null; toast('앱이 설치되었습니다'); render(); });
async function doInstall() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    try { await deferredPrompt.userChoice; } catch (e) { /* 무시 */ }
    deferredPrompt = null; render();
  } else if (isStandalone()) {
    toast('이미 설치된 앱으로 실행 중입니다');
  } else {
    alert("Chrome 오른쪽 위 ⋮ 메뉴에서 '앱 설치' 또는 '홈 화면에 추가'를 눌러 주세요.\n삼성 인터넷: 하단 메뉴 → '현재 페이지 추가' → '홈 화면'");
  }
}

// ---------------- 토스트 ----------------
const $toast = document.getElementById('toast');
let toastTimer = null;
function hideToast() { $toast.classList.remove('show'); }
function toast(msg, actionLabel, action) {
  $toast.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`;
  if (actionLabel) $toast.querySelector('button').onclick = () => { hideToast(); action(); };
  $toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, actionLabel ? 5000 : 2600);
}

// ---------------- 시작 ----------------
sync.start();
if (SWC) {
  SWC.register('sw.js').then(() => registerPeriodic()).catch(() => {});
  SWC.addEventListener('message', e => {
    const m = e.data || {};
    if (m.type === 'notif-action') { if (applyAction(m.action, m.id)) { save(); render(); } }
  });
}
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist(); }).catch(() => {}); } catch (e) { /* 무시 */ }

const params = new URLSearchParams(location.search);
if (params.toString()) history.replaceState(null, '', location.pathname + location.hash);
else if (history.state && history.state.modal) history.replaceState(null, '');
render();
syncFromSW().finally(checkDue);
writeSnapshot();
if (params.get('open')) openItemSheet(params.get('open'));
else if (params.has('new')) newItem();

let lastDay = today();
setInterval(() => { if (today() !== lastDay) { lastDay = today(); render(); } checkDue(); }, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (today() !== lastDay) { lastDay = today(); render(); } syncFromSW().finally(checkDue); }
});
})();
