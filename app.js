// Screens for students, the warden and guards. The server decides what each role may see and do.
// GitHub Pages cannot run the backend, so send visitors to the copy that can.
if (location.hostname.endsWith('.github.io')) location.replace('https://girls-hostel-security-management.vercel.app/');
const R = window.Rules;
const root = document.getElementById('root');
let state = null, page = 'Overview', authMode = 'login';

// h('div', {class: 'card'}, child, 'text') builds elements; text is never parsed as HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el[key] = value;
    else if (value !== false && value != null) el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

let toastTimer;
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 4000);
}

async function api(action, data = {}) {
  const res = await fetch('api/app', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...data }),
  }).catch(() => { throw Object.assign(new Error('No connection to the server'), { status: 0 }); });
  const out = await res.json().catch(() => null);
  if (!res.ok || !out) throw Object.assign(new Error(out?.error || 'The server is not available here'), { status: res.status });
  return out;
}

async function refresh() {
  try {
    state = await api('state');
  } catch (e) {
    state = null;
    if (e.status !== 401) return renderAuth(e.message);
  }
  state ? renderApp() : renderAuth();
}

// Do something on the server, then reload what is on screen.
async function act(action, data, done, button) {
  if (button) button.disabled = true;
  try {
    await api(action, data);
    if (done) toast(done);
    await refresh();
    return true;
  } catch (e) {
    toast(e.message);
    if (e.status === 401) await refresh();
    if (button) button.disabled = false;
    return false;
  }
}

const field = (label, name, props = {}) => h('label', {}, label, h('input', { name, required: true, ...props }));
const choose = (label, name, options, onchange) =>
  h('label', {}, label, h('select', { name, onchange }, options.map(([v, t]) => h('option', { value: v }, t))));
const values = form => Object.fromEntries(new FormData(form));

/* ---------- sign in and sign up ---------- */
function renderAuth(problem) {
  const signup = authMode === 'signup';
  const error = h('p', { class: 'error', role: 'alert' }, problem || '');
  const room = field('Room number', 'room', { maxlength: 10 });
  const code = field('Staff code (given by the hostel)', 'staffCode', { type: 'password', disabled: true, required: true });
  code.hidden = true;
  const roleChanged = e => {
    const student = e.target.value === 'student';
    room.hidden = !student; room.lastChild.disabled = !student;
    code.hidden = student; code.lastChild.disabled = student;
  };

  const form = h('form', {
    class: 'stack',
    onsubmit: async e => {
      e.preventDefault();
      const button = form.querySelector('button[type=submit]');
      button.disabled = true;
      try {
        await api(authMode, values(form));
        page = 'Overview';
        await refresh();
      } catch (err) {
        error.textContent = err.message;
        button.disabled = false;
      }
    },
  },
    signup && choose('I am a', 'role', [['student', 'Student'], ['warden', 'Warden'], ['guard', 'Guard']], roleChanged),
    signup && field('Full name', 'name', { maxlength: 60, autocomplete: 'name' }),
    signup && room,
    signup && code,
    field('Username', 'username', { autocomplete: 'username', maxlength: 30, autocapitalize: 'none' }),
    field('Password', 'password', { type: 'password', minlength: signup ? 8 : false, autocomplete: signup ? 'new-password' : 'current-password' }),
    error,
    h('button', { type: 'submit' }, signup ? 'Create account' : 'Sign in'));

  const tab = (mode, label) => h('button', { type: 'button', class: authMode === mode && 'on', onclick: () => { authMode = mode; renderAuth(); } }, label);

  root.replaceChildren(h('div', { class: 'auth' },
    h('section', { class: 'hero' },
      h('h1', {}, 'HostelGate'),
      h('p', {}, "Leave, gate and repair visits for the girls' hostel of Inderprastha Engineering College."),
      h('ul', {},
        h('li', {}, 'Students apply for leave and follow its status.'),
        h('li', {}, 'The warden approves requests and plans signature times.'),
        h('li', {}, 'Guards record who goes out and comes back.')),
      h('p', {}, 'Warden: Laxmi Maam · Guards: Saroj and Neetu'),
      h('p', {}, 'Student demo project, not an official college website.')),
    h('section', { class: 'panel' },
      h('div', { class: 'card' },
        h('div', { class: 'tabs' }, tab('login', 'Sign in'), tab('signup', 'Sign up')),
        form))));
}

/* ---------- shared pieces ---------- */
const card = (title, ...body) => h('section', { class: 'card' }, title && h('h2', {}, title), ...body);
const stats = (...items) => h('div', { class: 'stats' }, items.map(([label, value]) => h('div', { class: 'stat' }, h('b', {}, String(value)), h('span', {}, label))));
const badge = text => h('span', { class: 'badge ' + text }, text);
const table = (heads, rows, empty) => rows.length
  ? h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, heads.map(x => h('th', {}, x)))),
      h('tbody', {}, rows.map(cells => h('tr', {}, cells.map(c => h('td', {}, c)))))))
  : h('p', { class: 'empty' }, empty);
const button = (label, onclick, style = 'small') => h('button', { class: style, type: 'button', onclick: e => onclick(e.target) }, label);
const actions = (...items) => h('div', { class: 'actions' }, items);
const day = s => new Date(s + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
const dates = l => l.from_date === l.to_date ? day(l.from_date) : `${day(l.from_date)} – ${day(l.to_date)}`;
const late = l => l.status === 'out' && l.to_date < state.today;
const newest = rows => [...rows].reverse();

function serverForm(action, done, label, ...fields) {
  const form = h('form', {
    class: 'form',
    onsubmit: async e => {
      e.preventDefault();
      await act(action, values(form), done, form.querySelector('button'));
    },
  }, fields, h('button', {}, label));
  return form;
}

function visitsCard(canEdit) {
  return [
    canEdit && card('Add a repair visit', serverForm('addVisit', 'Visit added', 'Add visit',
      field('Visit date', 'visit_date', { type: 'date', min: state.today }),
      field('From', 'from_time', { type: 'time' }), field('To', 'to_time', { type: 'time' }),
      field('Floor', 'floor'), field('Room (optional)', 'room', { required: false }), field('Work', 'work'))),
    card('Upcoming repair visits',
      table(['Date', 'Time', 'Where', 'Work', 'Status', canEdit ? '' : null].filter(x => x !== null),
        state.visits.map(v => [day(v.visit_date), `${v.from_time}–${v.to_time}`,
          `Floor ${v.floor}${v.room ? ', room ' + v.room : ''}`, v.work,
          actions(badge(v.status), v.visit_date === v.entered_on && v.status === 'planned' && h('span', { class: 'badge late' }, 'short notice')),
          ...(canEdit ? [v.status === 'planned' ? button('Cancel', b => act('cancelVisit', { id: v.id }, 'Visit cancelled', b), 'ghost small') : ''] : [])]),
        'No upcoming visits.'),
      h('p', { class: 'muted' }, '"Short notice" means it was entered on the same day. Anyone not listed here: tell the guard.'),
      button('Copy notice', async () => {
        const lines = state.visits.map(v => `${day(v.visit_date)}, ${v.from_time}-${v.to_time}: floor ${v.floor}${v.room ? ', room ' + v.room : ''} - ${v.work}${v.status === 'cancelled' ? ' [CANCELLED]' : ''}`);
        try { await navigator.clipboard.writeText(['REPAIR VISITS IN THE HOSTEL', ...lines].join('\n')); toast('Notice copied'); }
        catch { toast('Could not copy on this browser'); }
      }, 'ghost small')),
  ];
}

const signTime = () => h('div', { class: 'callout' }, h('b', {}, 'Leave signature time: '), state.signTime || 'not announced yet');

/* ---------- student ---------- */
const studentPages = {
  Overview: () => [
    stats(['Waiting', state.leaves.filter(l => l.status === 'pending').length],
      ['Approved', state.leaves.filter(l => l.status === 'approved').length],
      ['Upcoming repair visits', state.visits.filter(v => v.status === 'planned').length]),
    signTime(),
    studentLeaves(),
  ],
  'Apply for leave': () => [card('Apply for leave', serverForm('applyLeave', 'Request sent to the warden', 'Send request',
    field('From', 'from_date', { type: 'date', min: state.today }), field('Return on', 'to_date', { type: 'date', min: state.today }),
    field('Going to', 'destination', { maxlength: 100 }), field('Reason', 'reason', { maxlength: 200 }))), studentLeaves()],
  'Repair visits': () => visitsCard(false),
};
function studentLeaves() {
  return card('My leave requests', table(['Dates', 'Going to', 'Reason', 'Status', 'Gate', ''],
    newest(state.leaves).map(l => [dates(l), l.destination, l.reason, badge(l.status),
      [l.out_at && `Out ${l.out_at}`, l.in_at && `In ${l.in_at}`].filter(Boolean).join(' · ') || '—',
      l.status === 'pending' ? button('Cancel', b => act('cancelLeave', { id: l.id }, 'Request cancelled', b), 'ghost small') : '']),
    'You have not applied for leave yet.'));
}

/* ---------- warden ---------- */
const analysis = () => R.analyse(state.sign.map(R.checkSign));
const wardenPages = {
  Overview: () => [
    stats(['Leave requests waiting', state.leaves.filter(l => l.status === 'pending').length],
      ['Students out now', state.leaves.filter(l => l.status === 'out').length],
      ['Overdue', state.leaves.filter(late).length],
      ['New students to verify', state.students.filter(s => s.status === 'pending').length]),
    signTime(),
    requestCard(),
    card('Out of the hostel', table(['Student', 'Room', 'Dates', 'Left at', ''],
      state.leaves.filter(l => l.status === 'out').map(l => [l.name, l.room, dates(l), l.out_at, late(l) ? badge('late') : '']), 'Everyone is in.')),
  ],
  'Leave requests': () => [requestCard(), card('All requests', table(['Student', 'Room', 'Dates', 'Going to', 'Status'],
    newest(state.leaves).map(l => [l.name, l.room, dates(l), l.destination, badge(l.status)]), 'No requests yet.'))],
  Students: () => [card('Students', h('p', { class: 'muted' }, 'Approve only students who live in the hostel. Until then they see nothing.'),
    table(['Name', 'Username', 'Room', 'Status', ''], state.students.map(s => [s.name, s.username, s.room, badge(s.status), actions(
      s.status !== 'active' && button('Approve', b => act('decideStudent', { username: s.username, status: 'active' }, 'Student approved', b)),
      s.status !== 'blocked' && button('Block', b => act('decideStudent', { username: s.username, status: 'blocked' }, 'Student blocked', b), 'ghost small'))]),
      'No student has signed up yet.'))],
  'Signature planner': signaturePlanner,
  'Repair visits': () => visitsCard(true),
};
function requestCard() {
  return card('Waiting for your decision', table(['Student', 'Room', 'Dates', 'Going to', 'Reason', ''],
    state.leaves.filter(l => l.status === 'pending').map(l => [l.name, l.room, dates(l), l.destination, l.reason, actions(
      button('Approve', b => act('decideLeave', { id: l.id, status: 'approved' }, 'Approved', b)),
      button('Reject', b => act('decideLeave', { id: l.id, status: 'rejected' }, 'Rejected', b), 'ghost small'))]),
    'Nothing is waiting.'));
}
function signaturePlanner() {
  const a = analysis(), top = Math.max(1, ...a.hours.map(x => x.count));
  const file = h('input', { type: 'file', accept: '.csv', onchange: e => importCSV(e.target) });
  return [
    stats(['Entries', a.total], ['Warden did not sign', a.missed], ['Waited over 30 min', `${a.longWaits} of ${a.waits}`]),
    card('Suggestion', a.total ? [
      a.few && h('p', { class: 'error' }, 'Fewer than 20 entries: treat this as a guess.'),
      h('p', {}, h('b', {}, 'Sit for signatures: '), a.slots || '—', ` (covers ${a.covered} of ${a.total})`),
      h('p', {}, h('b', {}, 'Best time to go out: '), a.goOut || '—'),
      button('Announce these times to students', b => act('publishSignTime', { signTime: a.slots }, 'Announced', b)),
    ] : h('p', { class: 'empty' }, 'Add real entries to get a suggestion.')),
    a.total && card('When students come', a.hours.filter(x => x.count).map(x => {
      const line = h('i'); line.style.width = `${100 * x.count / top}%`;
      return h('div', { class: 'bar' }, h('span', {}, x.label), h('span', {}, line), h('b', {}, String(x.count)));
    })),
    card('Add a signature entry', h('p', { class: 'muted' }, 'One entry for each student who went for a signature. No student names.'),
      h('form', { class: 'form', onsubmit: async e => {
        e.preventDefault();
        await act('addSign', { row: values(e.target) }, 'Entry added', e.target.querySelector('button'));
      } },
        field('Date', 'date', { type: 'date', max: state.today }),
        field('Went for signature at', 'asked_at', { type: 'time' }),
        field('Signed at (empty if never)', 'signed_at', { type: 'time', required: false }),
        choose('Signed by', 'signed_by', [['warden', 'Warden'], ['other', 'Someone else'], ['nobody', 'Nobody']]),
        choose('Source', 'source', [['register', 'Register'], ['student', 'Student told me'], ['saw', 'I saw it']]),
        field('Note', 'note', { required: false }),
        h('button', {}, 'Add entry'))),
    card('Log', table(['Date', 'Asked', 'Signed', 'By', 'Source', 'Note', ''],
      newest(state.sign).map(r => [r.date, r.asked_at, r.signed_at || '—', r.signed_by, r.source, r.note,
        button('Delete', b => confirm('Delete this entry?') && act('deleteSign', { id: r.id }, 'Deleted', b), 'ghost small')]),
      'No entries yet.'),
      h('label', {}, 'Load a data.csv file (replaces the log)', file),
      h('p', {}, button('Download data.csv', downloadCSV, 'ghost small'))),
  ];
}

const quote = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
function downloadCSV() {
  const lines = [R.SIGN_COLUMNS, ...state.sign.map(r => R.SIGN_COLUMNS.map(c => r[c]))].map(row => row.map(quote).join(','));
  const a = h('a', { href: URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' })), download: 'data.csv' });
  a.click();
  URL.revokeObjectURL(a.href);
}
function parseCSV(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows;
}
async function importCSV(input) {
  const [head, ...body] = parseCSV(await input.files[0].text());
  input.value = '';
  const names = head.map(x => x.trim());
  const missing = R.SIGN_COLUMNS.filter(c => !names.includes(c));
  if (missing.length) return toast('Missing column(s): ' + missing.join(', '));
  const good = [], bad = [];
  body.forEach((cells, n) => {
    if (cells.length === 1 && !cells[0]) return;
    const row = Object.fromEntries(R.SIGN_COLUMNS.map(c => [c, (cells[names.indexOf(c)] || '').trim()]));
    try {
      if (cells.length !== names.length) throw 'wrong number of columns';
      R.checkSign(row);
      good.push(row);
    } catch (e) { bad.push(`Skipped line ${n + 2}: ${e}`); }
  });
  if (state.sign.length && !confirm(`Replace the ${state.sign.length} entries with ${good.length} from the file?`)) return;
  await act('replaceSign', { rows: good }, [`${good.length} entries loaded`, ...bad.slice(0, 5)].join('\n'));
}

/* ---------- guard ---------- */
const guardPages = {
  Overview: () => [
    stats(['Approved to leave today', state.leaves.filter(l => l.status === 'approved').length],
      ['Out now', state.leaves.filter(l => l.status === 'out').length],
      ['Overdue', state.leaves.filter(late).length],
      ['Repair visits today', state.visits.filter(v => v.visit_date === state.today && v.status === 'planned').length]),
    gateCard(),
    card("Today's repair visits", table(['Time', 'Where', 'Work'],
      state.visits.filter(v => v.visit_date === state.today && v.status === 'planned')
        .map(v => [`${v.from_time}–${v.to_time}`, `Floor ${v.floor}${v.room ? ', room ' + v.room : ''}`, v.work]), 'No visits today.')),
  ],
  Gate: () => [gateCard()],
  'Repair visits': () => visitsCard(true),
};
function gateCard() {
  return card('Gate', table(['Student', 'Room', 'Dates', 'Status', ''],
    state.leaves.map(l => [l.name, l.room, dates(l), actions(badge(l.status), late(l) && badge('late')),
      l.status === 'approved' ? button('Mark out', b => act('gate', { id: l.id, move: 'out' }, 'Marked out', b))
        : l.status === 'out' ? button('Mark returned', b => act('gate', { id: l.id, move: 'in' }, 'Marked returned', b))
          : l.in_at || '']),
    'No approved leave for today.'));
}

/* ---------- dashboard frame ---------- */
function renderApp() {
  const { user } = state;
  const pages = user.status !== 'active'
    ? { Overview: () => [card(user.status === 'blocked' ? 'Account blocked' : 'Waiting for approval',
        h('p', {}, user.status === 'blocked' ? 'Please speak to the warden.' : 'The warden has to confirm that you live in the hostel. Press Refresh after that.'))] }
    : { student: studentPages, warden: wardenPages, guard: guardPages }[user.role];
  if (!pages[page]) page = 'Overview';

  root.replaceChildren(h('div', { class: 'shell' },
    h('nav', { 'aria-label': 'Main' },
      h('strong', {}, 'HostelGate'),
      Object.keys(pages).map(name => h('button', { class: name === page && 'on', onclick: () => { page = name; renderApp(); } }, name)),
      h('div', { class: 'who' }, user.name, h('span', {}, user.role),
        button('Sign out', async () => { await api('logout').catch(() => {}); authMode = 'login'; state = null; renderAuth(); }, 'small'))),
    h('main', {},
      h('div', { class: 'head' }, h('h1', {}, page), button('Refresh', refresh, 'ghost small')),
      pages[page]())));
}

refresh();
