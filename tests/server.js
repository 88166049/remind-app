// 시험용 서버: 앱 파일 제공 + Supabase Auth/Data API 중 앱이 쓰는 부분만 흉내 냄.
// 동기화 함수와 접근 제한은 흉내 내지 않고 supabase/schema.sql을 실제 PostgreSQL(PGlite)에서 실행한다.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');

const ROOT = path.join(__dirname, '..', 'remind-app');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const KEY = 'sb_publishable_test';

async function startServer({ config } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;`);
  const schema = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'schema.sql'), 'utf8');
  await db.exec(schema);
  await db.exec(schema); // 다시 실행해도 문제없어야 함

  const users = {}, access = new Map(), refresh = new Map();
  const srv = { db, users, access, refresh, calls: [], ttl: 3600, down: false };
  srv.addUser = async (email, password) => {
    const id = crypto.randomUUID(); users[email] = { id, email, password };
    await db.query('insert into auth.users values ($1, $2)', [id, email]);
    return id;
  };
  // Data API처럼 역할과 로그인 정보를 설정한 트랜잭션 안에서 실행
  srv.as = (role, uid, sql, params) => db.transaction(async tx => {
    await tx.exec(`set local role ${role}`);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : '']);
    return tx.query(sql, params);
  });
  const issue = u => {
    const a = crypto.randomUUID(), r = crypto.randomUUID();
    access.set(a, { u, until: Date.now() + srv.ttl * 1000 }); refresh.set(r, u);
    return { access_token: a, refresh_token: r, expires_in: srv.ttl, token_type: 'bearer', user: { id: u.id, email: u.email } };
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
    if (req.method === 'POST') {
      let raw = ''; for await (const c of req) raw += c;
      const body = raw ? JSON.parse(raw) : {}; srv.calls.push(url.pathname + url.search);
      if (srv.down) return send(503, { message: 'down' });
      if (req.headers.apikey !== KEY) return send(401, { message: 'Invalid API key' });
      if (url.pathname === '/auth/v1/token') {
        if (url.searchParams.get('grant_type') === 'password') {
          const u = users[body.email];
          return u && u.password === body.password ? send(200, issue(u)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        }
        const u = refresh.get(body.refresh_token); refresh.delete(body.refresh_token); // 갱신 토큰은 한 번만 사용 가능
        return u ? send(200, issue(u)) : send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
      }
      if (url.pathname === '/auth/v1/logout') return send(204);
      if (url.pathname === '/rest/v1/rpc/remind_sync') {
        const s = access.get((req.headers.authorization || '').replace('Bearer ', ''));
        if (!s || s.until < Date.now()) return send(401, { code: 'PGRST303', message: 'JWT expired' });
        try {
          const r = await srv.as('authenticated', s.u.id, 'select public.remind_sync($1::bigint, $2::jsonb) as r', [body.p_since, JSON.stringify(body.p_changes)]);
          return send(200, r.rows[0].r);
        } catch (e) { return send(400, { code: e.code, message: e.message }); }
      }
      return send(404, { message: 'not found' });
    }
    const name = url.pathname === '/' ? '/index.html' : url.pathname;
    if (name === '/sync-config.js' && config !== null) {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end(`window.REMIND_SYNC = ${JSON.stringify(config || { url: `http://localhost:${server.address().port}`, publishableKey: KEY })};`);
    }
    const file = path.join(ROOT, path.normalize(name));
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, r));
  srv.url = `http://localhost:${server.address().port}/`;
  srv.close = async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); await db.close(); };
  return srv;
}
module.exports = { startServer };
