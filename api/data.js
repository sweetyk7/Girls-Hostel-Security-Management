// Shared entries for the two logs, stored in Upstash Redis, one hash per log.
// Needs HOSTEL_CODE (12+ characters) and the Redis REST URL and token that Vercel adds.
const { createHash, randomUUID, timingSafeEqual } = require('crypto');
const { LOGS } = require('../rules.js');

const digest = s => createHash('sha256').update(String(s)).digest();

async function redis(commands) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(url + '/multi-exec', {
    method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(commands),
  });
  const out = await res.json();
  if (!res.ok || out.some(r => r.error)) throw new Error('database request failed');
  return out.map(r => r.result);
}

// A clean copy of a row that passes the same rules as the page, or throws.
function cleanRow({ columns, check }, input) {
  const row = Object.fromEntries(columns.map(c => [c, String(input?.[c] ?? '').trim()]));
  if (Object.values(row).some(v => v.length > 200)) throw 'a field is longer than 200 characters';
  check(row);
  return row;
}

// shortcut: one shared passcode and no rate limit; add per-person logins if more than the staff use it.
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  const send = (status, body) => res.status(status).json(body);
  const expected = process.env.HOSTEL_CODE || '';
  if (expected.length < 12 || !(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL))
    return send(503, { error: 'The shared backend is not set up yet.' });
  if (!timingSafeEqual(digest(req.headers['x-passcode'] || ''), digest(expected)))
    return send(401, { error: 'Wrong passcode.' });

  const name = req.query.log;
  if (!Object.hasOwn(LOGS, name)) return send(400, { error: 'Unknown log.' });
  const key = 'hostel:' + name;
  const newId = i => `${Date.now()}-${String(i).padStart(4, '0')}-${randomUUID()}`;

  const commands = [];
  if (req.method === 'POST') {
    const { add, delete: gone, replace } = req.body || {};
    try {
      if (add) commands.push(['HSET', key, newId(0), JSON.stringify(cleanRow(LOGS[name], add))]);
      else if (typeof gone === 'string') commands.push(['HDEL', key, gone]);
      else if (Array.isArray(replace) && replace.length <= 2000) {
        const fields = replace.flatMap((r, i) => [newId(i), JSON.stringify(cleanRow(LOGS[name], r))]);
        commands.push(['DEL', key]);
        if (fields.length) commands.push(['HSET', key, ...fields]);
      } else throw 'nothing to change';
    } catch (err) {
      return send(400, { error: String(err) });
    }
  } else if (req.method !== 'GET') return send(405, { error: 'Use GET or POST.' });

  try {
    const flat = (await redis([...commands, ['HGETALL', key]])).at(-1);
    const rows = [];
    for (let i = 0; i < flat.length; i += 2) rows.push({ id: flat[i], ...JSON.parse(flat[i + 1]) });
    send(200, { rows: rows.sort((a, b) => a.id.localeCompare(b.id)) });
  } catch {
    send(502, { error: 'The database could not be reached.' });
  }
};
