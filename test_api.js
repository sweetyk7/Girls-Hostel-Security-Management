// Run: node test_api.js   (uses an in-memory stand-in for the database)
const assert = require('assert');
const handler = require('./api/data.js');

const db = {};
global.fetch = async (url, { body }) => ({
  ok: true,
  json: async () => JSON.parse(body).map(([cmd, key, ...a]) => {
    db[key] ??= {};
    if (cmd === 'HSET') for (let i = 0; i < a.length; i += 2) db[key][a[i]] = a[i + 1];
    if (cmd === 'HDEL') delete db[key][a[0]];
    if (cmd === 'DEL') db[key] = {};
    return { result: cmd === 'HGETALL' ? Object.entries(db[key]).flat() : 1 };
  }),
});
Object.assign(process.env, { HOSTEL_CODE: 'test-passcode-123', KV_REST_API_URL: 'http://db', KV_REST_API_TOKEN: 't' });

async function call(method, body, code = 'test-passcode-123', log = 'sign') {
  const out = {};
  const res = { setHeader() {}, status(s) { out.status = s; return this; }, json(b) { out.body = b; } };
  await handler({ method, body, query: { log }, headers: { 'x-passcode': code } }, res);
  return out;
}

const row = { date: '2026-12-01', asked_at: '09:17', signed_at: '', signed_by: 'nobody', source: 'saw', note: '' };
(async () => {
  assert.equal((await call('GET', null, 'wrong')).status, 401);
  assert.equal((await call('POST', { add: row }, '')).status, 401);
  assert.equal((await call('GET', null, undefined, '__proto__')).status, 400);
  assert.equal((await call('POST', { add: { ...row, asked_at: '25:00' } })).status, 400);
  const added = await call('POST', { add: row });
  assert.equal(added.body.rows.length, 1);
  assert.equal((await call('POST', { delete: added.body.rows[0].id })).body.rows.length, 0);
  assert.equal((await call('POST', { replace: [row, row] })).body.rows.length, 2);
  assert.equal((await call('POST', { replace: [row, {}] })).status, 400);
  assert.equal((await call('GET')).body.rows.length, 2, 'a bad file must not wipe the log');
  process.env.HOSTEL_CODE = 'short';
  assert.equal((await call('GET', null, 'short')).status, 503);
  console.log('all API checks passed');
})();
