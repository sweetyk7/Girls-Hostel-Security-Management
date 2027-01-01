// Same rules and settings as sign_time.py and visit_notice.py; change both together.
const SIT = 60, SITTINGS = 2, OUT = 120, DAY_START = 7 * 60, DAY_END = 21 * 60,
      STEP = 30, MIN_ROWS = 20, LONG_WAIT = 30;
// The hostel's date, so the server (which runs on UTC) agrees with the phones.
const pad = n => String(n).padStart(2, '0');
const clock = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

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
  if (r.entered_on > r.visit_date) throw 'entered_on is after the visit';
  if (!r.floor || !r.work) throw 'floor and work cannot be empty';
  if (!['planned', 'cancelled'].includes(r.status.toLowerCase())) throw 'status must be planned or cancelled';
  return r;
}

const LOGS = {
  sign: { columns: ['date', 'asked_at', 'signed_at', 'signed_by', 'source', 'note'], check: checkSign },
  visit: { columns: ['visit_date', 'from_time', 'to_time', 'floor', 'room', 'work', 'entered_on', 'status'], check: checkVisit },
};
if (typeof module !== 'undefined') module.exports = { LOGS, today };
