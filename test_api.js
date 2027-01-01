// Run: node test_api.js   (accounts, roles and the leave flow against the in-memory database)
const assert = require('assert');
require('./memory-redis.js')();
process.env.HOSTEL_CODE = 'test-staff-code';
const handler = require('./api/app.js');
const { today } = require('./rules.js');

async function call(action, data = {}, who = {}, ip = '1.1.1.1') {
  const out = {};
  const res = {
    setHeader(k, v) { if (k === 'set-cookie') who.cookie = v.split(';')[0]; },
    status(s) { out.status = s; return this; }, json(b) { out.body = b; },
  };
  await handler({ method: 'POST', body: { action, ...data }, headers: { 'content-type': 'application/json', cookie: who.cookie, 'x-forwarded-for': ip } }, res);
  return out;
}
const account = (role, username, extra) => ({ role, username, name: username, password: 'test-password-1', ...extra });

(async () => {
  const warden = {}, guard = {}, student = {}, other = {};
  assert.equal((await call('state')).status, 401);
  assert.equal((await call('signup', account('warden', 'ward1', { staffCode: 'nope' }))).status, 403);
  assert.equal((await call('signup', account('warden', 'ward1', { staffCode: 'test-staff-code' }), warden)).status, 200);
  assert.equal((await call('signup', account('guard', 'guard1', { staffCode: 'test-staff-code' }), guard)).status, 200);
  assert.equal((await call('signup', account('student', 'stud1', { room: '12' }), student)).status, 200);
  assert.equal((await call('signup', account('student', 'stud2', { room: '13' }), other)).status, 200);
  assert.equal((await call('signup', account('student', 'stud1', { room: '12' }))).status, 409);

  // Pending students see nothing and can do nothing.
  assert.equal((await call('state', {}, student)).body.visits, undefined);
  const leave = { from_date: today(), to_date: today(), destination: 'Home', reason: 'Family' };
  assert.equal((await call('applyLeave', leave, student)).status, 403);
  assert.equal((await call('decideStudent', { username: 'stud1', status: 'active' }, guard)).status, 403);
  await call('decideStudent', { username: 'stud1', status: 'active' }, warden);
  await call('decideStudent', { username: 'stud2', status: 'active' }, warden);

  assert.equal((await call('applyLeave', leave, student)).status, 200);
  const id = (await call('state', {}, student)).body.leaves[0].id;
  assert.equal((await call('state', {}, other)).body.leaves.length, 0, 'students see only their own leave');
  assert.equal((await call('cancelLeave', { id }, other)).status, 404);
  assert.equal((await call('decideLeave', { id, status: 'approved' }, student)).status, 403);
  assert.equal((await call('gate', { id, move: 'out' }, guard)).status, 400, 'not approved yet');
  assert.equal((await call('decideLeave', { id, status: 'approved' }, warden)).status, 200);
  const atGate = (await call('state', {}, guard)).body;
  assert.equal(atGate.leaves[0].reason, undefined);
  assert.equal(atGate.sign, undefined);
  assert.equal((await call('gate', { id, move: 'out' }, guard)).status, 200);
  assert.equal((await call('gate', { id, move: 'in' }, guard)).status, 200);

  const visit = { visit_date: today(), from_time: '12:00', to_time: '11:00', floor: '2', work: 'Tap' };
  assert.equal((await call('addVisit', visit, guard)).status, 400);
  assert.equal((await call('addVisit', { ...visit, to_time: '13:00' }, guard)).status, 200);
  assert.equal((await call('addVisit', { ...visit, to_time: '13:00' }, student)).status, 403);

  const row = { date: today(), asked_at: '09:00', signed_at: '', signed_by: 'nobody', source: 'saw', note: '' };
  assert.equal((await call('addSign', { row }, guard)).status, 403);
  assert.equal((await call('replaceSign', { rows: [row, row] }, warden)).status, 200);
  assert.equal((await call('replaceSign', { rows: [row, {}] }, warden)).status, 400);
  assert.equal((await call('state', {}, warden)).body.sign.length, 2, 'a bad file must not wipe the log');

  await call('logout', {}, student);
  assert.equal((await call('state', {}, student)).status, 401);
  for (let i = 0; i < 8; i++) await call('login', { username: 'ward1', password: 'wrong' }, {}, '9.9.9.9');
  assert.equal((await call('login', { username: 'ward1', password: 'test-password-1' }, {}, '9.9.9.9')).status, 429);
  assert.equal((await call('login', { username: 'ward1', password: 'test-password-1' }, {}, '2.2.2.2')).status, 200);
  console.log('all checks passed');
})();
