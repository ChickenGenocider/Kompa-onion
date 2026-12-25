// Reminders: a short note at a time the person picks, once or again and again. No AI, and nothing leaves this computer.
// The rules are plain functions without Electron, so tools/test_reminders.js can run them.
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const MIN = 60e3;
/* ---------- the dials ---------- */
const TIMES = [10, 20, 45, 90]; // minutes offered in the menu
const SNOOZE = 10; // minutes that "later" waits
const LATE = 2 * MIN; // this long after its time, it says when it was due
const MOST = 20; // reminders waiting at once, so the menu stays usable

/* ---------- the rules ---------- */
const clock = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
// The next time the clock shows this, today or tomorrow. Set by the calendar, so it holds when the clocks change.
const next = (time, now) => {
  const [h, m] = time.split(':').map(Number), d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= now) { d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0); }
  return d.getTime();
};
const isTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
// { text, mins, again } for "in 45 minutes", or { text, time, again } for "at 15:30"
const make = ({ text, mins, time, again }, now) => {
  const r = { id: randomUUID(), text: String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Time is up!' };
  if (mins !== undefined) {
    if (!TIMES.includes(mins)) throw new Error('Choose a time from the menu.');
    return { ...r, at: now + mins * MIN, ...(again && { every: mins }) };
  }
  if (!isTime(time)) throw new Error('Choose a time first.');
  return { ...r, at: next(time, now), ...(again && { daily: time }) };
};
const valid = r => !!r && typeof r.id === 'string' && typeof r.text === 'string' && Number.isFinite(r.at) && (r.every === undefined || TIMES.includes(r.every)) && (r.daily === undefined || isTime(r.daily));
const due = (all, now) => all.filter(r => r.at <= now).sort((a, b) => a.at - b.at)[0] || null;
// What is left of a reminder after an answer. Counting from now means that missed ones never pile up.
const done = (r, now) => (r.every ? { ...r, at: now + r.every * MIN } : r.daily ? { ...r, at: next(r.daily, now) } : null);
const later = (r, now) => ({ ...r, at: now + SNOOZE * MIN });
const stop = () => null;

const often = r => (r.every ? `every ${r.every} minutes` : r.daily ? 'every day' : '');
const words = (r, now) => {
  const day = sameDay(r.at, now) ? '' : ` on ${new Date(r.at).toLocaleDateString([], { day: 'numeric', month: 'long' })}`;
  return { title: `Reminder${often(r) && ` · ${often(r)}`}`, text: r.text + (now - r.at >= LATE ? `\n\nThis was due at ${clock(r.at)}${day}.` : '') };
};
const line = (r, now) => {
  const when = r.every ? `Every ${r.every} min` : r.daily ? `Every day ${clock(next(r.daily, now))}` : `${clock(r.at)}${r.at > now && !sameDay(r.at, now) ? ' tomorrow' : ''}`;
  return `${when}  ${r.text.length > 40 ? `${r.text.slice(0, 39).trim()}…` : r.text}`.replace(/&/g, '&&'); // a single & would underline the next letter
};
const told = (r, now) => (r.every ? `I will remind you every ${r.every} minutes, first at ${clock(r.at)}.` : `I will remind you ${r.daily ? 'every day ' : ''}at ${clock(r.at)}${r.daily || sameDay(r.at, now) ? '' : ' tomorrow'}.`);

/* ---------- the file: ordinary text in the app's own folder ---------- */
let d = null, list = null, showing = null, rung = '', timer = null;
const file = () => path.join(d.folder(), 'reminders.json');
const load = () => {
  if (list) return list;
  let text;
  try { text = fs.readFileSync(file(), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return list = []; throw e; }
  try { return list = JSON.parse(text).filter(valid); } catch { fs.renameSync(file(), `${file()}.broken`); return list = []; } // put aside, not overwritten
};
const write = all => { // beside the old file, then swapped in, so a crash halfway loses nothing
  fs.writeFileSync(`${file()}.new`, JSON.stringify(all), { mode: 0o600 });
  fs.renameSync(`${file()}.new`, file());
};
const put = all => { list = all; try { write(all); } catch (e) { console.error('reminders:', e.message); } d.changed(); };

/* ---------- setting, showing and answering ---------- */
const add = (f, now = Date.now()) => {
  if (load().length >= MOST) throw new Error(`That is ${MOST} reminders already. Cancel one in the menu first.`);
  const r = make(f, now);
  const all = [...load(), r];
  write(all); // throws when it could not be kept, before promising anything
  list = all;
  d.changed();
  return told(r, now);
};
const answer = (id, f) => {
  if (showing?.id === id) { d.drop(showing.m); showing = null; }
  put(load().map(r => (r.id === id ? f(r, Date.now()) : r)).filter(Boolean));
};
const ask = mins => d.ask({
  title: mins ? `Remind me in ${mins} minutes` : 'Remind me at a time',
  time: !mins,
  again: mins ? `Every ${mins} minutes` : 'Every day',
  save: f => add({ text: f?.text, again: !!f?.again, ...(mins ? { mins } : { time: f?.time }) }),
});
// Runs every second. The alarm comes at once, but the note waits while the bubble is busy with an answer.
const beat = async () => {
  if (!d.awake() || (showing && d.holds(showing.m))) return;
  showing = null; // something else took the bubble, so show it again
  const now = Date.now(), r = due(load(), now);
  if (!r) return;
  if (rung !== r.id + r.at) { rung = r.id + r.at; d.chime(); }
  const m = {
    ...words(r, now), who: '', stay: true, over: true,
    actions: [
      { label: `In ${SNOOZE} minutes`, run: () => answer(r.id, later) },
      ...(often(r) ? [{ label: 'Stop repeating', run: () => answer(r.id, stop) }] : []),
      { label: 'Done', run: () => { answer(r.id, done); d.pleased(); } },
    ],
    closed: () => answer(r.id, later), // the Escape key: better to ask again than to lose it
  };
  if (await d.remark(m)) {
    if (load().includes(r)) showing = { id: r.id, m }; else d.drop(m); // cancelled in the meantime
  }
};

module.exports = {
  // deps: folder(), awake(), ask(form), remark(message), holds(message), drop(message), chime(), pleased(), changed()
  start: deps => {
    d = deps; list = showing = null; rung = '';
    let busy = false;
    clearInterval(timer);
    timer = setInterval(async () => { if (busy) return; busy = true; try { await beat(); } catch (e) { console.error('reminders:', e.message); } busy = false; }, 1000);
  },
  halt: () => clearInterval(timer),
  // for the settings window
  list: () => { const now = Date.now(); return { times: TIMES, all: [...load()].sort((a, b) => a.at - b.at).map(r => ({ id: r.id, text: line(r, now).replace(/&&/g, '&') })) }; },
  cancel: id => answer(id, stop),
  ask,
  menu: () => {
    let all = [];
    try { all = load(); } catch {}
    const now = Date.now(), items = [...TIMES.map(t => ({ label: `In ${t} minutes…`, click: () => ask(t) })), { label: 'At a time…', click: () => ask() }];
    if (all.length) items.push({ type: 'separator' }, { label: 'Click one to cancel it', enabled: false }, ...[...all].sort((a, b) => a.at - b.at).map(r => ({ label: line(r, now), type: 'checkbox', checked: true, click: () => answer(r.id, stop) })));
    return [{ label: 'Reminders', submenu: items }];
  },
  rules: { TIMES, SNOOZE, MOST, clock, next, make, due, done, later, words, line, told, add, beat, answer },
};
