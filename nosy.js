// The nosy half: notices which app is in front, for how long, and when nobody has touched anything, and jokes about it.
// It knows the app's name and nothing else: no window titles, no web addresses, no pictures. None of it is sent anywhere or given to the AI.
// decide() and friends are plain rules without Electron, so tools/test_nosy.js can run them.
const fs = require('fs');
const path = require('path');
const { KINDS, NAMES, LINES } = require('./jokes');

const MIN = 60e3;
/* ---------- the dials ---------- */
const LEVELS = { rarely: ['Rarely, about once an hour', 60], sometimes: ['Sometimes, about every 20 minutes', 20], chatty: ['Chatty, about every 5 minutes', 5] };
const LONG = [25, 60, 120, 180, 240]; // minutes in one app that are worth a remark
const AWAY = 10 * MIN; // untouched for this long is worth a remark afterwards
const GLANCE = 2 * MIN; // a shorter visit to another app does not restart the count
const SETTLE = 45e3; // wait this long in a new app before joking about it
const FLIT = 12, FLIT_IN = 5 * MIN; // this many changes in this time is restless
const TICK = 5e3;
// Never noticed, whatever the settings say: password managers, and the system's own sign-in and permission screens.
const PRIVATE = /1password|bitwarden|keepass|lastpass|dashlane|proton ?pass|nordpass|enpass|keeper|roboform|^passwords$|keychain|credentialui|^consent$|^lockapp$|^logonui$|loginwindow|securityagent/;
// Bits of the system that are not an app anyone would say they are using.
const SYSTEM = /^(searchhost|searchapp|startmenuexperiencehost|shellexperiencehost|shellhost|textinputhost|applicationframehost|systemsettings|dock|spotlight|controlcenter|control cent(er|re)|notificationcenter|notification cent(er|re))$/;

const kind = id => KINDS.find(([, re]) => re.test(id))?.[0] || 'other';
const nice = id => NAMES[id] || id.replace(/[_-]+/g, ' ').replace(/(^|\s)\S/g, s => s.toUpperCase()).slice(0, 30);
const length = ms => {
  const m = Math.round(ms / MIN), h = Math.round(m / 30) / 2;
  if (m < 1) return 'a moment';
  if (m < 55) return m === 1 ? 'a minute' : `${m} minutes`;
  if (h <= 1) return 'an hour';
  return h > 24 ? 'more than a day' : `${String(h).replace(/^1\.5$/, 'an hour and a half').replace('.5', ' and a half')}${h === 1.5 ? '' : ' hours'}`;
};

/* ---------- the rules ---------- */
const fresh = () => ({ app: null, since: 0, joked: 0, other: null, otherSince: 0, changes: [], seen: {}, last: null, front: 0, back: 0, away: 0, tick: 0, spoke: -Infinity, gap: 1, late: '', used: [] });

// Follow what is happening. `app` is null when nothing worth naming is in front.
const follow = (s, { now, app, idle }) => {
  const slept = s.tick && now - s.tick > MIN ? now - s.tick : 0; // the computer was asleep
  s.tick = now;
  const away = Math.max(idle, slept);
  if (away >= AWAY) { s.away = Math.max(s.away, away); s.back = 0; }
  if (idle < 60e3 && s.away && !s.back) { s.back = now; Object.assign(s, { app: null, other: null, changes: [], front: now }); }
  if (s.back && now - s.back > 5 * MIN) { s.away = 0; s.back = 0; } // too late to mention it
  if (app && app !== s.last) { if (s.last) s.changes.push(now); s.last = app; s.front = now; }
  s.changes = s.changes.filter(t => now - t < FLIT_IN);
  if (app === s.app) { s.other = null; return; }
  if (!s.other || s.other.app !== app) s.other = { app, since: now };
  if (!s.app || now - s.other.since >= GLANCE) Object.assign(s, { app, since: s.other.since, joked: 0, other: null });
};

// Is there something to say? Returns { pool, time } or null.
const decide = (s, { now, app, idle, hush, level }) => {
  if (!app || hush || idle > 60e3 || now - s.spoke < LEVELS[level][1] * MIN * s.gap) return null;
  if (s.back) return { pool: 'back', time: s.away };
  if (s.changes.length >= FLIT) return { pool: 'flit' };
  if (app !== s.app) return null;
  const stay = now - s.since, mark = LONG.filter(m => stay >= m * MIN).pop() || 0;
  if (mark > s.joked) return { pool: 'long', time: stay, mark };
  const d = new Date(now), night = d.toDateString();
  if (d.getHours() < 5 && s.late !== night) return { pool: 'late', night };
  if (now - s.front >= SETTLE && !(now - s.seen[app] < 2 * 60 * MIN)) return { pool: kind(app) };
  return null;
};
// Remember that it was said, so it is not said again soon. The next wait varies, so it does not feel like a timer.
const spoken = (s, { pool, mark, night }, { now, app }) => {
  s.spoke = now;
  s.gap = .8 + Math.random() * .6;
  s.seen[app] = now;
  if (mark) s.joked = mark;
  if (night) s.late = night;
  if (pool === 'back') { s.away = 0; s.back = 0; }
  if (pool === 'flit') s.changes = [];
};
const word = (s, who, { pool, time }, app) => {
  const all = LINES[who][pool], left = all.filter(l => !s.used.includes(l)), from = left.length ? left : all;
  const line = from[Math.floor(Math.random() * from.length)];
  s.used = [...s.used.filter(l => !all.includes(l) || left.length), line];
  const text = line.replaceAll('{app}', nice(app)).replaceAll('{time}', length(time || 0));
  return text[0].toUpperCase() + text.slice(1);
};

/* ---------- which app is in front ---------- */
const eyes = {
  win32: () => {
    const koffi = require('koffi');
    const user = koffi.load('user32.dll'), kernel = koffi.load('kernel32.dll'), shell = koffi.load('shell32.dll');
    const front = user.func('void* __stdcall GetForegroundWindow()');
    const owner = user.func('uint32_t __stdcall GetWindowThreadProcessId(void* w, _Out_ uint32_t* pid)');
    const className = user.func('int __stdcall GetClassNameW(void* w, _Out_ uint16_t* name, int size)');
    const open = kernel.func('void* __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)');
    const image = kernel.func('bool __stdcall QueryFullProcessImageNameW(void* p, uint32_t flags, _Out_ uint16_t* name, _Inout_ uint32_t* size)');
    const close = kernel.func('bool __stdcall CloseHandle(void* p)');
    const state = shell.func('int32_t __stdcall SHQueryUserNotificationState(_Out_ int32_t* state)');
    const text = (b, n) => String.fromCharCode(...b.subarray(0, n));
    return async () => {
      const q = [0], hush = state(q) === 0 && q[0] >= 1 && q[0] <= 4; // locked, full screen, a game, or presenting
      const w = front(), pid = [0];
      if (!w) return { app: null, hush };
      owner(w, pid);
      if (!pid[0] || pid[0] === process.pid) return { app: null, hush, self: pid[0] === process.pid };
      const p = open(0x1000, false, pid[0]); // the smallest permission that still gives the name
      if (!p) return { app: null, hush };
      const name = new Uint16Array(1024), size = [1024], ok = image(p, 0, name, size);
      close(p);
      const app = ok ? path.win32.basename(text(name, size[0])).replace(/\.exe$/i, '').toLowerCase() : null;
      if (app === 'explorer') { // folders, but also the desktop and the taskbar
        const c = new Uint16Array(64), n = className(w, c, 64);
        if (!/^(CabinetWClass|ExploreWClass)$/.test(text(c, n))) return { app: null, hush };
      }
      return { app, hush };
    };
  },
  // A Mac answers this without asking for any permission. It cannot tell us about full screen.
  darwin: () => {
    const run = require('util').promisify(require('child_process').execFile);
    const info = async (...a) => (await run('/usr/bin/lsappinfo', a, { timeout: 3000 })).stdout.trim();
    return async () => {
      const id = await info('front');
      const out = id && await info('info', '-only', 'name', '-only', 'pid', id);
      const name = /"(?:LSDisplayName|name)"\s*=\s*"([^"]+)"/i.exec(out)?.[1], self = Number(/"?pid"?\s*=\s*(\d+)/.exec(out)?.[1]) === process.pid;
      return { app: name && !self ? name.toLowerCase() : null, hush: false, self };
    };
  },
};
const eye = () => { try { return eyes[process.platform]?.() || null; } catch { return null; } };

/* ---------- running it ---------- */
let saved = null, state = fresh(), look = null, timer = null, quietUntil = 0, last = null, warming = 0, d = null;
const file = () => path.join(d.folder(), 'nosy.json');
const load = () => {
  if (!saved) {
    try { saved = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { saved = {}; }
    if (!Object.hasOwn(LEVELS, saved.level)) saved.level = 'sometimes';
    if (!Array.isArray(saved.ignore)) saved.ignore = [];
  }
  return saved;
};
// Only the choices are kept. What it noticed is forgotten when the app closes, but its remarks go in the history, and they can name an app.
const store = change => {
  Object.assign(load(), change);
  try { fs.writeFileSync(file(), JSON.stringify(saved, null, 1)); } catch {}
  d.changed();
};
const blocked = id => PRIVATE.test(id) || load().ignore.includes(id);

const glance = async () => {
  const f = await look().catch(() => ({ app: null, hush: false }));
  const app = f.app && !SYSTEM.test(f.app) && !blocked(f.app) ? f.app : null;
  if (app && app !== last) { last = app; d.changed(); }
  return { now: Date.now(), app, idle: d.idle() * 1000, hush: f.hush, self: f.self, level: load().level };
};
const voice = async () => { const w = await d.who().catch(() => 'skull'); return Object.hasOwn(LINES, w) ? w : 'skull'; };
const talk = async (text, more = {}) => {
  const who = await voice(), title = d.name(who);
  const shown = await d.remark({ title, text, who: '', actions: [{ label: 'Shush for an hour', run: () => { quietUntil = Date.now() + 60 * MIN; } }], ...more });
  return shown && title;
};
const beat = async () => {
  const e = await glance();
  if (!load().on) return; // turned off while looking
  if (e.self) { state.tick = e.now; return; } // they are using me, not another app
  follow(state, e);
  if (e.now < quietUntil) return;
  const say = decide(state, e);
  if (!say) return;
  const text = word(state, await voice(), say, e.app), title = await talk(text);
  if (title) { spoken(state, say, e); d.log({ title: 'Made a remark', text, who: title }); }
};
const run = () => {
  clearInterval(timer);
  timer = null;
  state = fresh();
  if (!load().on) { last = null; return; }
  let busy = false;
  timer = setInterval(async () => { if (busy) return; busy = true; try { await beat(); } catch {} busy = false; }, TICK);
};
const never = id => { state = fresh(); last = null; store({ ignore: [...load().ignore, id] }); }; // for the app they were just using
const turn = on => { quietUntil = 0; store({ on }); run(); };

// It asks before it starts noticing anything. An answer from the AI can push the question aside, so it looks again until there is a reply.
const introduce = async () => {
  if (load().on !== undefined) return;
  const who = await voice();
  await talk(`${LINES[who].hello} May I be nosy? I would notice which app you are in and for how long, and joke about it. I only see its name, and nothing leaves this computer.`, {
    stay: true,
    actions: [{ label: 'Be nosy', run: () => { turn(true); talk('Excellent. Carry on as if I were not here.', { actions: [] }); } }, { label: 'No thanks', run: () => turn(false) }],
    closed: () => turn(false),
  });
  if (load().on === undefined) warming = setTimeout(() => introduce().catch(() => {}), 30e3); // while the question is up, asking again does nothing
};

const now = async () => {
  await glance(); // the menu may have put this app in front, so joke about the one before it
  if (!last || blocked(last)) return talk('I have not seen you use anything yet. Open something and ask me again.', { actions: [] });
  const stay = state.app === last ? Date.now() - state.since : 0, say = stay > 10 * MIN ? { pool: 'long', time: stay } : { pool: kind(last) };
  const text = word(state, await voice(), say, last), title = await talk(text, { actions: [] });
  if (title) { spoken(state, say, { now: Date.now(), app: last }); d.log({ title: 'Made a remark', text, who: title }); }
};

module.exports = {
  // deps: folder(), idle() in seconds, who(), name(who), remark(message), log(entry), changed()
  start: deps => {
    d = deps;
    look = eye();
    if (!look) return;
    run();
    warming = setTimeout(() => introduce().catch(() => {}), 20e3);
  },
  // for the settings window; null where it cannot see which app is in front
  prefs: () => look && { on: !!load().on, level: load().level, levels: Object.entries(LEVELS).map(([id, [label]]) => [id, label]), ignore: load().ignore.map(id => ({ id, name: nice(id) })), last: last && !blocked(last) ? { id: last, name: nice(last) } : null },
  set: ({ on, level, ignore, notice }) => {
    if (typeof on === 'boolean') { clearTimeout(warming); turn(on); }
    if (Object.hasOwn(LEVELS, level ?? '')) store({ level });
    if (ignore && ignore === last) never(ignore);
    if (notice) store({ ignore: load().ignore.filter(x => x !== notice) });
  },
  menu: () => {
    if (!look) return [];
    const s = load(), items = [{ label: 'Joke about what I am doing', type: 'checkbox', checked: !!s.on, click: () => { clearTimeout(warming); turn(!s.on); } }];
    if (s.on) {
      items.push({ label: 'What am I up to?', click: () => now().catch(() => {}) }, { type: 'separator' },
        ...Object.entries(LEVELS).map(([id, [label]]) => ({ label, type: 'radio', checked: id === s.level, click: () => store({ level: id }) })), { type: 'separator' });
      if (last && !blocked(last)) { const id = last; items.push({ label: `Never notice ${nice(id)}`, click: () => never(id) }); }
      if (s.ignore.length) items.push({ label: 'Never noticed', submenu: s.ignore.map(id => ({ label: nice(id), type: 'checkbox', checked: true, click: () => store({ ignore: s.ignore.filter(x => x !== id) }) })) });
      items.push({ label: 'Password managers are never noticed', enabled: false });
    }
    return [{ label: 'Nosy', submenu: items }];
  },
  rules: { fresh, follow, decide, spoken, word, length, nice, kind, eye, PRIVATE, SYSTEM },
};
