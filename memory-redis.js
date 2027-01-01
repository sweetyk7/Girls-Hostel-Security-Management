// In-memory stand-in for Upstash, for local runs and tests only. Data is lost on restart.
const db = new Map();

function run([cmd, key, ...a]) {
  const h = () => db.get(key) || db.set(key, new Map()).get(key);
  switch (cmd) {
    case 'GET': return db.get(key) ?? null;
    case 'SET': db.set(key, a[0]); return 'OK';
    case 'DEL': return Number(db.delete(key));
    case 'INCR': db.set(key, (db.get(key) || 0) + 1); return db.get(key);
    case 'EXPIRE': return 1;
    case 'HGET': return h().get(a[0]) ?? null;
    case 'HGETALL': return [...h()].flat();
    case 'HSET': for (let i = 0; i < a.length; i += 2) h().set(a[i], a[i + 1]); return 1;
    case 'HSETNX': if (h().has(a[0])) return 0; h().set(a[0], a[1]); return 1;
    case 'HDEL': return Number(h().delete(a[0]));
    default: throw new Error('unsupported command ' + cmd);
  }
}

module.exports = () => {
  process.env.KV_REST_API_URL = 'http://memory';
  process.env.KV_REST_API_TOKEN = 'local';
  global.fetch = async (url, { body }) => {
    const sent = JSON.parse(body);
    const out = url.endsWith('/multi-exec') ? sent.map(c => ({ result: run(c) })) : { result: run(sent) };
    return { ok: true, json: async () => out };
  };
};
