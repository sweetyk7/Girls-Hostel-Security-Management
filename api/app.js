// The whole backend: accounts, sessions, roles and hostel records, stored in Upstash Redis.
// POST {action, ...}. Needs HOSTEL_CODE (the code staff type to sign up) and the Redis REST variables.
const { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } = require('crypto');
const { promisify } = require('util');
const R = require('../rules.js');

const SESSION_SECONDS = 8 * 60 * 60;
const hash = promisify(scrypt);
const sha = s => createHash('sha256').update(String(s)).digest('hex');

class Fail extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const need = (ok, message, status = 400) => { if (!ok) throw new Fail(status, message); };
// Rules throw plain strings; turn them into a 400.
const valid = fn => { try { return fn(); } catch (e) { throw typeof e === 'string' ? new Fail(400, e) : e; } };
const text = (v, name, max = 100, required = true) => {
  const s = String(v ?? '').trim();
  need(s || !required, `${name} is required`);
  need(s.length <= max, `${name} is longer than ${max} characters`);
  return s;
};

async function call(path, body) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(url + path, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const out = await res.json();
  if (!res.ok || [out].flat().some(r => r.error)) throw new Error('database request failed');
  return out;
}
const redis = async (...command) => (await call('', command)).result;
const transaction = commands => call('/multi-exec', commands);

const all = async name => {
  const flat = await redis('HGETALL', 'hostel:' + name);
  const rows = [];
  for (let i = 0; i < flat.length; i += 2) rows.push({ ...JSON.parse(flat[i + 1]), id: flat[i] });
  return rows.sort((a, b) => a.id.localeCompare(b.id));
};
const one = async (name, id) => {
  const value = await redis('HGET', 'hostel:' + name, String(id));
  need(value, 'Record not found', 404);
  return { ...JSON.parse(value), id };
};
const put = (name, { id, ...row }) => redis('HSET', 'hostel:' + name, id, JSON.stringify(row));
const newId = (i = 0) => `${Date.now()}-${String(i).padStart(4, '0')}-${randomUUID().slice(0, 8)}`;

// At most `limit` tries per key in 15 minutes.
async function throttle(key, limit) {
  const k = 'hostel:rate:' + sha(key);
  const n = await redis('INCR', k);
  if (n === 1) await redis('EXPIRE', k, 900);
  need(n <= limit, 'Too many attempts. Try again in 15 minutes.', 429);
}

const publicUser = u => ({ username: u.id, name: u.name, role: u.role, room: u.room, status: u.status });

const cookie = (token, age) => `session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}` +
  (process.env.VERCEL ? '; Secure' : '');
const tokenOf = req => /(?:^|;\s*)session=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];

async function startSession(res, username) {
  const token = randomBytes(32).toString('hex');
  await redis('SET', 'hostel:session:' + sha(token), username, 'EX', SESSION_SECONDS);
  res.setHeader('set-cookie', cookie(token, SESSION_SECONDS));
}

const open = {
  async signup(body, req, res, ip) {
    await throttle('signup:' + ip, 20);
    const username = text(body.username, 'Username', 30).toLowerCase();
    need(/^[a-z0-9._-]{3,30}$/.test(username), 'Username: 3-30 letters, numbers, dot, dash or underscore');
    const password = String(body.password ?? '');
    need(password.length >= 8 && password.length <= 100, 'Password must be 8 to 100 characters');
    const role = body.role;
    need(['student', 'warden', 'guard'].includes(role), 'Choose a role');
    const user = { name: text(body.name, 'Full name', 60), role, room: '', status: 'active' };
    if (role === 'student') {
      user.room = text(body.room, 'Room number', 10);
      user.status = 'pending'; // the warden confirms a student really lives here
    } else {
      const expected = process.env.HOSTEL_CODE || '';
      need(expected.length >= 6, 'Staff sign-up is not set up yet', 503);
      // A short code needs a limit across all visitors, not only per address.
      await throttle('staff:' + ip, 5);
      await throttle('staff:all', 30);
      need(timingSafeEqual(Buffer.from(sha(body.staffCode)), Buffer.from(sha(expected))), 'Wrong staff code', 403);
    }
    const salt = randomBytes(16).toString('hex');
    user.salt = salt;
    user.hash = (await hash(password, salt, 32)).toString('hex');
    need(await redis('HSETNX', 'hostel:users', username, JSON.stringify(user)), 'That username is taken', 409);
    await startSession(res, username);
    return { user: publicUser({ ...user, id: username }) };
  },

  async login(body, req, res, ip) {
    const username = String(body.username ?? '').trim().toLowerCase().slice(0, 30);
    await throttle('login:' + ip, 30);
    await throttle('login:' + ip + ':' + username, 8);
    const value = await redis('HGET', 'hostel:users', username);
    const user = value && JSON.parse(value);
    // Hash even for an unknown name, so timing does not reveal which names exist.
    const given = await hash(String(body.password ?? '').slice(0, 100), user ? user.salt : 'no-such-user', 32);
    need(user && timingSafeEqual(given, Buffer.from(user.hash, 'hex')), 'Wrong username or password', 401);
    await startSession(res, username);
    return { user: publicUser({ ...user, id: username }) };
  },

  async logout(body, req, res) {
    const token = tokenOf(req);
    if (token) await redis('DEL', 'hostel:session:' + sha(token));
    res.setHeader('set-cookie', cookie('', 0));
    return {};
  },
};

// Everything below needs a session. Each action lists the roles allowed to use it.
const actions = {
  // One call returns everything this role is allowed to see.
  state: [['student', 'warden', 'guard'], async ({ user }) => {
    const out = { user: publicUser(user), today: R.today() };
    if (user.status !== 'active') return out;
    const [leaves, visits, notice] = await Promise.all([all('leaves'), all('visits'), redis('GET', 'hostel:signtime')]);
    out.signTime = notice || '';
    out.visits = visits.filter(v => v.visit_date >= out.today)
      .sort((a, b) => (a.visit_date + a.from_time).localeCompare(b.visit_date + b.from_time));
    if (user.role === 'student') out.leaves = leaves.filter(l => l.username === user.id);
    if (user.role === 'guard') out.leaves = leaves
      .filter(l => l.status === 'out' || (l.status === 'approved' && l.from_date <= out.today && l.to_date >= out.today) ||
        (l.status === 'returned' && l.in_at?.startsWith(out.today)))
      .map(({ reason, ...l }) => l); // the gate does not need the reason
    if (user.role === 'warden') {
      out.leaves = leaves;
      out.sign = await all('sign');
      out.students = (await all('users')).filter(u => u.role === 'student').map(publicUser);
    }
    return out;
  }],

  applyLeave: [['student'], async ({ user, body }) => {
    const from_date = text(body.from_date, 'From date'), to_date = text(body.to_date, 'To date');
    need(R.isDate(from_date) && R.isDate(to_date), 'Dates must be YYYY-MM-DD');
    need(from_date >= R.today(), 'Leave cannot start in the past');
    need(to_date >= from_date, 'Return date is before the start date');
    const mine = (await all('leaves')).filter(l => l.username === user.id && l.status === 'pending');
    need(mine.length < 3, 'You already have 3 requests waiting');
    await put('leaves', {
      id: newId(), username: user.id, name: user.name, room: user.room, from_date, to_date,
      destination: text(body.destination, 'Destination'), reason: text(body.reason, 'Reason', 200),
      status: 'pending', asked_on: `${R.today()} ${R.timeNow()}`,
    });
  }],

  cancelLeave: [['student'], async ({ user, body }) => {
    const leave = await one('leaves', body.id);
    need(leave.username === user.id, 'Record not found', 404);
    need(leave.status === 'pending', 'Only a waiting request can be cancelled');
    await put('leaves', { ...leave, status: 'cancelled' });
  }],

  decideLeave: [['warden'], async ({ user, body }) => {
    const leave = await one('leaves', body.id);
    need(['approved', 'rejected'].includes(body.status), 'Choose approve or reject');
    need(leave.status === 'pending', 'This request was already handled');
    await put('leaves', { ...leave, status: body.status, decided_by: user.name, decided_on: `${R.today()} ${R.timeNow()}` });
  }],

  gate: [['guard'], async ({ user, body }) => {
    const leave = await one('leaves', body.id), now = `${R.today()} ${R.timeNow()}`;
    if (body.move === 'out') {
      need(leave.status === 'approved' && leave.from_date <= R.today() && leave.to_date >= R.today(), 'No approved leave for today');
      await put('leaves', { ...leave, status: 'out', out_at: now, out_by: user.name });
    } else {
      need(body.move === 'in' && leave.status === 'out', 'This student is not marked out');
      await put('leaves', { ...leave, status: 'returned', in_at: now, in_by: user.name });
    }
  }],

  decideStudent: [['warden'], async ({ body }) => {
    const student = await one('users', body.username);
    need(student.role === 'student', 'Record not found', 404);
    need(['active', 'blocked'].includes(body.status), 'Choose approve or block');
    await put('users', { ...student, status: body.status });
  }],

  addVisit: [['warden', 'guard'], async ({ user, body }) => {
    const row = {
      visit_date: text(body.visit_date, 'Visit date'), from_time: text(body.from_time, 'From time'),
      to_time: text(body.to_time, 'To time'), floor: text(body.floor, 'Floor', 20), room: text(body.room, 'Room', 20, false),
      work: text(body.work, 'Work'), entered_on: R.today(), entered_by: user.name, status: 'planned',
    };
    valid(() => R.checkVisit(row));
    await put('visits', { id: newId(), ...row });
  }],

  cancelVisit: [['warden', 'guard'], async ({ body }) => {
    await put('visits', { ...await one('visits', body.id), status: 'cancelled' });
  }],

  addSign: [['warden'], async ({ body }) => {
    await put('sign', { id: newId(), ...cleanSign(body.row) });
  }],
  deleteSign: [['warden'], async ({ body }) => {
    await redis('HDEL', 'hostel:sign', String(body.id));
  }],
  replaceSign: [['warden'], async ({ body }) => {
    need(Array.isArray(body.rows) && body.rows.length <= 2000, 'Send up to 2000 rows');
    const fields = body.rows.flatMap((r, i) => [newId(i), JSON.stringify(cleanSign(r))]);
    await transaction([['DEL', 'hostel:sign'], ...(fields.length ? [['HSET', 'hostel:sign', ...fields]] : [])]);
  }],

  publishSignTime: [['warden'], async ({ body }) => {
    await redis('SET', 'hostel:signtime', text(body.signTime, 'Signature time', 100, false));
  }],
};

function cleanSign(input) {
  const row = Object.fromEntries(R.SIGN_COLUMNS.map(c => [c, text(input?.[c], c, 200, false)]));
  valid(() => R.checkSign(row));
  return row;
}

module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    need(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL, 'The database is not connected', 503);
    // JSON only: another website cannot send this without the browser asking permission first.
    need(req.method === 'POST' && String(req.headers['content-type']).startsWith('application/json'), 'Send JSON with POST', 405);
    const body = req.body || {};
    const name = String(body.action);
    const ip = String(req.headers['x-forwarded-for'] || 'local').split(',')[0].trim();

    if (Object.hasOwn(open, name)) return res.status(200).json(await open[name](body, req, res, ip));

    const token = tokenOf(req);
    const username = token && await redis('GET', 'hostel:session:' + sha(token));
    const value = username && await redis('HGET', 'hostel:users', username);
    need(value, 'Please sign in', 401);
    const user = { ...JSON.parse(value), id: username };

    need(Object.hasOwn(actions, name), 'Unknown action');
    const [roles, run] = actions[name];
    need(roles.includes(user.role), 'You are not allowed to do this', 403);
    need(name === 'state' || user.status === 'active', 'Your account is not approved', 403);
    res.status(200).json(await run({ user, body }) || {});
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    res.status(e.status || 500).json({ error: e instanceof Fail ? e.message : 'Something went wrong on the server' });
  }
};
