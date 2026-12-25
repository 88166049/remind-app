// 서로 다른 브라우저 프로필 두 개(휴대폰, PC)로 화면을 직접 조작해 연동을 확인한다.
const { describe, it, before, after } = require('node:test'), assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { startServer } = require('./server.js');

const EMAIL = 'me@example.com', PW = 'pw-123456';
const cases = [], test = (name, fn) => cases.push([name, fn]);
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

const seed = (items = [], lists) => ({ version: 1, settings: {}, items,
  lists: lists || [{ id: 'L1', name: '미리 알림', color: '#3434FF' }, { id: 'L2', name: '업무', color: '#FF9500' }] });
const mk = (id, title, extra) => ({ id, listId: 'L1', title, notes: '', due: null, time: null, repeat: 'none', priority: 0, completed: false, createdAt: 1700000000000, ...extra });

async function device(srv, { phone = false, data } = {}) {
  const ctx = await browser.newContext({ ...(phone ? devices['Pixel 7'] : { viewport: { width: 1200, height: 800 } }), locale: 'ko-KR' });
  const d = await open(srv, ctx, data); d.ctx = ctx;
  return d;
}
async function open(srv, ctx, data) {
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', x => x.accept());
  if (data) {
    await page.route('**/seed', r => r.fulfill({ contentType: 'text/html', body: '' }));
    await page.goto(srv.url + 'seed');
    await page.evaluate(s => localStorage.setItem('remind.v1', JSON.stringify(s)), data);
  }
  await page.goto(srv.url);
  await page.waitForSelector('.smart-grid');
  const d = {
    page, ctx, errors,
    state: () => page.evaluate(() => JSON.parse(localStorage.getItem('remind.v1'))),
    titles: async () => (await d.state()).items.filter(i => !i.completed).map(i => i.title).sort(),
    item: async t => (await d.state()).items.find(i => i.title === t),
    until: async (fn, msg) => {
      for (let n = 0; n < 100; n++) { if (await fn()) return; await page.waitForTimeout(100); }
      assert.fail(`${msg || '조건'}: ${JSON.stringify((await d.state()).items.slice(0, 8))}`);
    },
    // 연결이 돌아왔을 때와 같은 신호로 바로 동기화하고, 보낼 변경이 없어질 때까지 기다림
    sync: async () => {
      const n = srv.calls.length;
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await d.until(async () => srv.calls.length > n && !(await d.pending()), '동기화 완료');
      await page.waitForTimeout(150);
    },
    pending: () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('remind.sync.v1')).recs).filter(r => r.d).length),
    login: async (email = EMAIL, pw = PW) => {
      await page.click('[data-act=settings]');
      await page.fill('#sync-email', email); await page.fill('#sync-pw', pw);
      await page.click('#sync-submit');
    },
    link: async () => { await d.login(); await page.waitForSelector('#sync-status:has-text("마지막 동기화")'); await d.closeSheet(); },
    closeSheet: async () => { await page.click('.sheet-head .strong'); await page.waitForSelector('.sheet', { state: 'detached' }); },
    go: async h => { await page.evaluate(x => { location.hash = x; }, h); await page.waitForTimeout(50); },
    add: async title => { await d.go('#/all'); await page.click('[data-act=new]'); await page.fill('#f-title', title); await d.closeSheet(); },
    row: t => page.locator('.row', { has: page.locator('.row-title', { hasText: t }) }),
    edit: async (from, to) => { await d.go('#/all'); await d.row(from).locator('.row-body').click(); await page.fill('#f-title', to); await d.closeSheet(); },
    toggle: async t => { await d.row(t).locator('.check').click(); },
    remove: async t => { await d.go('#/all'); await d.row(t).locator('.row-body').click(); await page.click('[data-sact=delete]'); await page.waitForSelector('.sheet', { state: 'detached' }); },
  };
  return d;
}
async function pair(t, opts = {}) {
  const srv = await startServer(); await srv.addUser(EMAIL, PW);
  const phone = await device(srv, { phone: true, data: opts.phone }), pc = await device(srv, { data: opts.pc });
  t.after(async () => { await phone.ctx.close(); await pc.ctx.close(); await srv.close(); });
  if (!opts.noLink) { await phone.link(); await pc.link(); }
  return { srv, phone, pc };
}
const same = async (a, b) => {
  const clean = s => ({ lists: s.lists, items: s.items.map(({ notifiedFor, ...i }) => i).sort((x, y) => (x.id < y.id ? -1 : 1)) });
  assert.deepEqual(clean(await a.state()), clean(await b.state()));
  assert.deepEqual([...a.errors, ...b.errors], []);
};

test('처음 연결할 때 양쪽의 기존 할 일이 모두 남고 같은 이름의 목록은 하나로 합쳐짐', async t => {
  const { phone, pc } = await pair(t, {
    phone: seed([mk('p1', '휴대폰 할 일'), mk('p2', '휴대폰 업무', { listId: 'L2' })]),
    pc: seed([mk('c1', 'PC 할 일', { listId: 'X1' }), mk('c2', '장보기 우유', { listId: 'X3' })],
      [{ id: 'X1', name: '미리 알림', color: '#FF3B30' }, { id: 'X2', name: '업무', color: '#FF9500' }, { id: 'X3', name: '장보기', color: '#34C759' }]),
  });
  await phone.sync();
  assert.deepEqual(await phone.titles(), ['PC 할 일', '장보기 우유', '휴대폰 업무', '휴대폰 할 일'].sort());
  assert.deepEqual((await phone.state()).lists.map(l => l.name).sort(), ['미리 알림', '업무', '장보기']);
  assert.equal((await pc.item('PC 할 일')).listId, 'L1');
  await same(phone, pc);
  const backup = await pc.page.evaluate(() => JSON.parse(localStorage.getItem('remind.before-link.v1')));
  assert.equal(backup.items.length, 2);
});

test('추가·수정·완료·삭제·실행 취소가 양방향으로 맞춰짐', async t => {
  const { phone, pc } = await pair(t);
  assert.equal((await pc.state()).lists.length, 2, '기본 목록이 중복되지 않음');
  await phone.add('우유 사기'); await phone.sync(); await pc.sync();
  assert.deepEqual(await pc.titles(), ['우유 사기']);
  await pc.edit('우유 사기', '두유 사기'); await pc.sync(); await phone.sync();
  assert.deepEqual(await phone.titles(), ['두유 사기']);
  await phone.go('#/all'); await phone.toggle('두유 사기'); await phone.sync(); await pc.sync();
  assert.equal((await pc.item('두유 사기')).completed, true);
  await pc.go('#/completed'); await pc.toggle('두유 사기'); await pc.sync(); await phone.sync();
  assert.equal((await phone.item('두유 사기')).completed, false);
  await phone.remove('두유 사기'); await phone.sync(); await pc.sync();
  assert.equal((await pc.state()).items.length, 0);
  await phone.page.click('#toast button'); await phone.sync(); await pc.sync();
  assert.deepEqual(await pc.titles(), ['두유 사기']);
  await same(phone, pc);
});

test('조작하지 않아도 화면이 자동으로 갱신됨', async t => {
  const { phone, pc } = await pair(t);
  await pc.go('#/all'); await phone.add('자동 반영 확인');
  await pc.page.waitForSelector('.row-title:has-text("자동 반영 확인")', { timeout: 25000 });
});

test('오프라인에서 바꾼 내용은 저장했다가 연결되면 맞추고, 같은 항목은 나중 수정이 남음', async t => {
  const { phone, pc } = await pair(t);
  for (const x of ['가', '하나']) await phone.add(x);
  await phone.sync(); await pc.sync();
  await phone.ctx.setOffline(true);
  await phone.edit('가', '가-휴대폰(먼저)');
  await phone.add('오프라인 추가');
  await pc.edit('가', '가-PC(나중)'); await pc.edit('하나', '하나-PC(먼저)'); await pc.sync();
  await phone.edit('하나', '하나-휴대폰(나중)');
  await phone.page.reload(); // 오프라인 상태로 앱을 다시 열어도 유지
  assert.ok((await phone.titles()).includes('오프라인 추가'));
  await phone.ctx.setOffline(false);
  await phone.sync(); await pc.sync();
  assert.deepEqual(await pc.titles(), ['가-PC(나중)', '하나-휴대폰(나중)', '오프라인 추가'].sort());
  await same(phone, pc);
});

test('반복 항목을 양쪽에서 따로 완료해도 기록이 중복되지 않음', async t => {
  const { phone, pc } = await pair(t, { phone: seed([mk('r1', '약 먹기', { due: '2030-01-01', repeat: 'daily' })]) });
  await phone.ctx.setOffline(true); await pc.ctx.setOffline(true);
  for (const d of [phone, pc]) { await d.go('#/all'); await d.toggle('약 먹기'); }
  await phone.ctx.setOffline(false); await pc.ctx.setOffline(false);
  await phone.sync(); await pc.sync(); await phone.sync();
  const its = (await phone.state()).items;
  assert.equal(its.length, 2);
  assert.equal(its.find(i => !i.completed).due, '2030-01-02');
  await same(phone, pc);
});

test('목록 삭제와 그 목록의 항목 수정이 겹치면 수정한 항목은 첫 목록에 남음', async t => {
  const { phone, pc } = await pair(t, { phone: seed([mk('a', '남길 일', { listId: 'L2' }), mk('b', '지울 일', { listId: 'L2' })]) });
  await pc.ctx.setOffline(true);
  await phone.go('#/list/L2'); await phone.page.click('[data-act=edit-list]'); await phone.page.click('[data-sact=del-list]');
  await phone.sync();
  await pc.edit('남길 일', '고친 일'); await pc.ctx.setOffline(false); await pc.sync(); await phone.sync();
  assert.deepEqual(await phone.titles(), ['고친 일']);
  assert.equal((await phone.item('고친 일')).listId, 'L1');
  await same(phone, pc);
});

test('편집 화면을 연 동안 다른 기기의 변경이 도착해도 저장 내용이 사라지지 않음', async t => {
  const { phone, pc } = await pair(t);
  await phone.add('원본'); await phone.sync(); await pc.sync();
  await pc.go('#/all'); await pc.row('원본').locator('.row-body').click(); await pc.page.fill('#f-title', 'PC에서 저장');
  await phone.remove('원본'); await phone.sync(); await pc.sync();
  await pc.closeSheet(); await pc.sync(); await phone.sync();
  assert.deepEqual(await phone.titles(), ['PC에서 저장']);
  await same(phone, pc);
});

test('같은 브라우저의 두 탭이 서로의 항목을 지우지 않음', async t => {
  const { srv, phone, pc } = await pair(t);
  const tab = await open(srv, pc.ctx);
  await pc.add('탭1'); await tab.add('탭2'); await pc.add('탭1-2');
  await pc.sync(); await phone.sync();
  assert.deepEqual(await phone.titles(), ['탭1', '탭1-2', '탭2']);
  assert.deepEqual(await tab.titles(), ['탭1', '탭1-2', '탭2']);
  await same(phone, pc);
});

test('백업 가져오기로 바뀐 내용이 다른 기기에도 반영됨', async t => {
  const { phone, pc } = await pair(t);
  await phone.add('이전 항목'); await phone.sync(); await pc.sync();
  await pc.go('#/'); await pc.page.click('[data-act=settings]');
  await pc.page.setInputFiles('#s-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(seed([mk('n1', '백업 항목')]))) });
  await pc.until(async () => (await pc.titles())[0] === '백업 항목');
  await pc.sync(); await phone.sync();
  assert.deepEqual(await phone.titles(), ['백업 항목']);
  await same(phone, pc);
});

test('항목이 1,500개여도 모두 맞춰짐', async t => {
  const { phone, pc } = await pair(t, { phone: seed(Array.from({ length: 1500 }, (_, n) => mk('m' + n, '할 일 ' + n, { createdAt: 1700000000000 + n }))) });
  assert.equal((await pc.state()).items.length, 1500);
  await same(phone, pc);
});

test('저장할 수 없는 문자와 화면 코드가 들어와도 안전하게 처리됨', async t => {
  const { phone, pc } = await pair(t, { phone: seed([mk('z', 'A\u0000B\ud800C <img src=x onerror=window.hacked=1>')]) });
  assert.deepEqual(await pc.titles(), ['ABC <img src=x onerror=window.hacked=1>']);
  await pc.go('#/all');
  assert.equal(await pc.page.evaluate(() => window.hacked), undefined);
  await same(phone, pc);
});

test('로그인 토큰이 만료되면 자동 갱신하고, 갱신할 수 없으면 할 일을 남긴 채 다시 로그인을 요청함', async t => {
  const { srv, phone, pc } = await pair(t);
  srv.access.clear(); // 접근 토큰 만료
  await phone.add('갱신 후 전송'); await phone.sync(); await pc.sync();
  assert.deepEqual(await pc.titles(), ['갱신 후 전송']);
  srv.access.clear(); srv.refresh.clear(); // 갱신도 불가
  await phone.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await phone.page.waitForSelector('#toast.show:has-text("만료")');
  await phone.add('만료 중 추가');
  assert.deepEqual(await phone.titles(), ['갱신 후 전송', '만료 중 추가']);
  await phone.go('#/'); await phone.link(); await pc.link().catch(() => {});
  assert.deepEqual(await phone.titles(), ['갱신 후 전송', '만료 중 추가']);
});

test('서버가 멈춰도 앱은 동작하고, 복구되면 맞춰짐', async t => {
  const { srv, phone, pc } = await pair(t);
  srv.down = true; await phone.add('중지 중 추가');
  await phone.go('#/'); await phone.page.click('[data-act=settings]');
  await phone.page.waitForSelector('#sync-status:has-text("일시 중지")'); await phone.closeSheet();
  srv.down = false; await phone.sync(); await pc.sync();
  assert.deepEqual(await pc.titles(), ['중지 중 추가']);
});

test('로그아웃하면 할 일은 남고 전송은 멈추며, 다시 로그인하면 이어짐', async t => {
  const { phone, pc } = await pair(t);
  await phone.go('#/'); await phone.page.click('[data-act=settings]'); await phone.page.click('[data-sact=sync-out]');
  await phone.page.waitForSelector('#sync-form'); await phone.closeSheet();
  await phone.add('로그아웃 중 추가'); await phone.page.waitForTimeout(1200); await pc.sync();
  assert.deepEqual(await pc.titles(), []);
  await phone.go('#/'); await phone.link(); await pc.sync();
  assert.deepEqual(await pc.titles(), ['로그아웃 중 추가']);
  await same(phone, pc);
});

test('비밀번호가 틀리면 안내하고 아무것도 보내지 않음', async t => {
  const { srv, phone } = await pair(t, { noLink: true });
  await phone.login(EMAIL, 'wrong');
  await phone.page.waitForSelector('#toast.show:has-text("맞지 않습니다")');
  assert.ok(!srv.calls.some(c => c.includes('rpc')));
});

test('접근 제한: 다른 사용자와 로그인하지 않은 사용자는 읽거나 쓸 수 없음', async t => {
  const srv = await startServer(); t.after(() => srv.close());
  const me = await srv.addUser(EMAIL, PW), other = await srv.addUser('other@example.com', PW);
  const change = JSON.stringify([{ kind: 'item', id: 'secret', deleted: false, updated_ms: 5, data: { title: '비밀' } }]);
  const call = (role, uid, since = 0, ch = '[]') => srv.as(role, uid, 'select public.remind_sync($1::bigint, $2::jsonb) r', [since, ch]).then(r => r.rows[0].r);
  assert.equal((await call('authenticated', me, 0, change)).rows.length, 1);
  assert.equal((await call('authenticated', other)).rows.length, 0);
  assert.equal((await srv.as('authenticated', other, 'select * from public.remind_records')).rows.length, 0);
  assert.equal((await srv.as('authenticated', other, `update public.remind_records set deleted = true, data = null`)).affectedRows, 0);
  await assert.rejects(srv.as('authenticated', other, `insert into public.remind_records values ($1, 'item', 'x', '{}', false, 1, 99)`, [me]), /row-level security/);
  await assert.rejects(srv.as('authenticated', me, 'delete from public.remind_records'), /permission denied/);
  await assert.rejects(srv.as('anon', null, 'select * from public.remind_records'), /permission denied/);
  await assert.rejects(call('anon', null), /permission denied/);
  // 같은 id를 쓰더라도 사용자끼리 섞이지 않고, 먼저 수정한 내용은 나중 내용을 덮어쓰지 못함
  await call('authenticated', other, 0, change.replace('비밀', '남의 것'));
  const old = await call('authenticated', me, 1, change.replace('비밀', '옛날').replace('"updated_ms":5', '"updated_ms":4'));
  assert.equal(old.losers[0].data.title, '비밀');
  assert.equal((await call('authenticated', me)).rows[0].data.title, '비밀');
});

test('연동을 설정하지 않으면 기존처럼 동작하고 외부로 요청하지 않음', async t => {
  const srv = await startServer({ config: null }); const d = await device(srv, { data: seed([mk('q', '기존 할 일')]) });
  t.after(async () => { await d.ctx.close(); await srv.close(); });
  await d.add('새 할 일'); await d.go('#/'); await d.page.click('[data-act=settings]');
  assert.ok(await d.page.isVisible('text=연동이 설정되지 않았습니다'));
  assert.deepEqual(await d.titles(), ['기존 할 일', '새 할 일']);
  assert.deepEqual(srv.calls, []); assert.deepEqual(d.errors, []);
});

test('비밀 키를 넣으면 연동을 켜지 않음', async t => {
  const srv = await startServer({ config: { url: 'http://localhost:1', publishableKey: 'sb_secret_x' } }); const d = await device(srv);
  t.after(async () => { await d.ctx.close(); await srv.close(); });
  await d.page.click('[data-act=settings]');
  assert.ok(await d.page.isVisible('text=비밀 키가 설정되어 있어'));
  assert.equal(await d.page.locator('#sync-form').count(), 0);
});

// 시험마다 서버와 브라우저 프로필이 따로이므로 동시에 실행
describe('기기 연동', { concurrency: 4 }, () => { for (const [name, fn] of cases) it(name, { timeout: 90000 }, fn); });
