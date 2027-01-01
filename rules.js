// Validation and analysis shared by the browser and the server.
// Same rules and settings as sign_time.py and visit_notice.py; change them together.
(() => {
  const SIT = 60, SITTINGS = 2, OUT = 120, DAY_START = 7 * 60, DAY_END = 21 * 60,
        STEP = 30, MIN_ROWS = 20, LONG_WAIT = 30;
  const pad = n => String(n).padStart(2, '0');
  const clock = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  // The hostel's date and time, so the server (which runs on UTC) agrees with the phones.
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timeNow = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });

  function isDate(s) {
    const d = new Date(s + 'T00:00:00Z');
    return /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(d) && d.toISOString().startsWith(s);
  }
  function minutes(s, name) {
    const m = /^(\d\d?):(\d\d?)$/.exec(s);
    if (!m || +m[1] > 23 || +m[2] > 59) throw `${name} '${s}' is not HH:MM (24-hour)`;
    return m[1] * 60 + +m[2];
  }

  function checkSign(r) {
    if (!isDate(r.date)) throw `date '${r.date}' is not YYYY-MM-DD`;
    if (r.date > today()) throw `date ${r.date} is in the future`;
    const asked = minutes(r.asked_at, 'asked_at');
    if (asked < DAY_START || asked >= DAY_END)
      throw `asked_at ${clock(asked)} is outside ${clock(DAY_START)}-${clock(DAY_END)}`;
    const signer = r.signed_by.toLowerCase();
    if (!['warden', 'other', 'nobody'].includes(signer)) throw `signed_by '${signer}' must be one of warden, other, nobody`;
    let wait = null;
    if (r.signed_at) {
      if (signer === 'nobody') throw "signed_at is filled but signed_by is 'nobody'";
      wait = minutes(r.signed_at, 'signed_at') - asked;
      if (wait < 0) throw 'signed_at is earlier than asked_at';
    }
    return { date: r.date, asked, signer, wait };
  }

  function checkVisit(r) {
    if (!isDate(r.visit_date) || !isDate(r.entered_on)) throw 'visit_date and entered_on must be YYYY-MM-DD';
    if (minutes(r.to_time, 'to_time') <= minutes(r.from_time, 'from_time')) throw 'to_time must be after from_time';
    if (r.entered_on > r.visit_date) throw 'visit date cannot be in the past';
    if (!r.floor || !r.work) throw 'floor and work cannot be empty';
    return r;
  }

  const countIn = (times, start, len) => times.filter(t => t >= start && t < start + len).length;

  // Takes rows already passed through checkSign.
  function analyse(rows) {
    const times = rows.map(r => r.asked), total = rows.length;
    const waits = rows.map(r => r.wait).filter(w => w !== null);
    const hours = [];
    for (let h = DAY_START; h < DAY_END; h += 60) hours.push({ label: clock(h), count: countIn(times, h, 60) });

    let left = times.slice();
    const chosen = [];
    for (let i = 0; i < SITTINGS && left.length; i++) {
      let best = null, most = 0;
      for (let s = DAY_START; s <= DAY_END - SIT; s += STEP) {
        const n = countIn(left, s, SIT);
        if (n > most && chosen.every(c => Math.abs(s - c) >= SIT)) { best = s; most = n; }
      }
      if (best === null) break;
      chosen.push(best);
      left = left.filter(t => t < best || t >= best + SIT);
    }
    chosen.sort((a, b) => a - b);

    // Quietest slot outside the sittings; ties go to the one nearest the middle of the day.
    const middle = Math.floor((DAY_START + DAY_END - OUT) / 2);
    const free = [];
    for (let s = DAY_START; s <= DAY_END - OUT; s += STEP)
      if (chosen.every(c => s + OUT <= c || s >= c + SIT)) free.push(s);
    free.sort((a, b) => countIn(times, a, OUT) - countIn(times, b, OUT) || Math.abs(a - middle) - Math.abs(b - middle));

    return {
      total, days: new Set(rows.map(r => r.date)).size, few: total < MIN_ROWS, hours,
      missed: rows.filter(r => r.signer !== 'warden').length,
      longWaits: waits.filter(w => w > LONG_WAIT).length, waits: waits.length,
      slots: chosen.map(s => `${clock(s)}-${clock(s + SIT)}`).join(' and '),
      covered: total - left.length,
      goOut: total && free.length ? `${clock(free[0])}-${clock(free[0] + OUT)}` : '',
    };
  }

  const api = {
    SIGN_COLUMNS: ['date', 'asked_at', 'signed_at', 'signed_by', 'source', 'note'],
    isDate, today, timeNow, checkSign, checkVisit, analyse,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Rules = api;
})();
