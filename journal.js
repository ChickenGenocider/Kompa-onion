// What the app remembers: saved items, AI answers and interactions. Plain files in one folder on this computer.
// Knows nothing about windows, so it can be tested alone. Any part of the app adds to the history with add().
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const VIEWS = ['saved', 'ai', 'touch'];
const DAY = 864e5;
const KEEP = [0, 7, 30, 90, 365]; // days of history to keep; 0 is off. Saved items always stay until they are deleted
let dir = null, lists = {}, days = null, changed = () => {};

const file = name => path.join(dir, name);
const pictures = e => (e.picture ? [e.picture, e.small] : []).map(p => path.join(dir, 'pictures', p));
const write = (name, data) => {
  fs.mkdirSync(path.join(dir, 'pictures'), { recursive: true });
  // Written beside the old file, then swapped in, so a crash halfway cannot lose what was there.
  fs.writeFileSync(file(name + '.new'), JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(file(name + '.new'), file(name));
};
const read = (name, or) => {
  let text;
  try { text = fs.readFileSync(file(name), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return or; throw e; }
  try { return JSON.parse(text); } catch { fs.renameSync(file(name), file(name + '.broken')); return or; } // put aside, not overwritten
};
const list = view => {
  if (!VIEWS.includes(view)) throw new Error('There is no such view.');
  return lists[view] ||= read(view + '.json', []);
};
const put = (view, entries) => { write(view + '.json', entries); lists[view] = entries; };
const keep = () => {
  if (days === null) { const d = read('keep.json', 30); days = KEEP.includes(d) ? d : 30; }
  return days;
};
const old = (view, d) => list(view).filter(e => (e.last || e.at) <= Date.now() - d * DAY);
const prune = () => { for (const view of ['ai', 'touch']) if (old(view, keep()).length) { const gone = new Set(old(view, keep())); put(view, list(view).filter(e => !gone.has(e))); } };

// Adds to the history. view: 'ai' or 'touch'. entry: { title, text, who, failed }, where only the title is needed.
// A problem with the history must never get in the way of what the app was doing, so this does not throw.
const add = (view, { title, text = '', who = '', failed }) => {
  try {
    if (view === 'saved' || !keep()) return;
    prune();
    const all = list(view), now = Date.now(), top = all[0];
    const again = view === 'touch' && top && top.title === title && top.text === text && top.who === who && new Date(top.at).toDateString() === new Date(now).toDateString();
    // The same thing again and again on one day is one line with a count.
    put(view, again ? [{ ...top, n: (top.n || 1) + 1, last: now }, ...all.slice(1)] : [{ id: randomUUID(), at: now, title, text, who, ...(failed && { failed }) }, ...all]);
    changed();
  } catch (e) { console.error('history:', e.message); }
};

// Keeps an item until it is deleted. picture: { data, small, type }, as bytes. Throws when it could not be saved.
const save = ({ title, text = '', who = '' }, picture) => {
  const e = { id: randomUUID(), at: Date.now(), title, text, who };
  try {
    if (picture) {
      Object.assign(e, { picture: `${e.id}.${picture.type}`, small: `${e.id}-small.jpg` });
      fs.mkdirSync(path.join(dir, 'pictures'), { recursive: true });
      const [big, small] = pictures(e);
      fs.writeFileSync(big, picture.data, { mode: 0o600 });
      fs.writeFileSync(small, picture.small, { mode: 0o600 });
    }
    put('saved', [e, ...list('saved')]);
  } catch (err) { for (const p of pictures(e)) fs.rmSync(p, { force: true }); throw err; }
  changed();
};

const find = (view, id) => {
  const e = list(view).find(x => x.id === id);
  if (!e) throw new Error('That is no longer here.');
  return e;
};
// Pictures go first: if one cannot be deleted, its line stays, so nothing private is left behind unseen.
const drop = (view, entries) => {
  for (const p of entries.flatMap(pictures)) fs.rmSync(p, { force: true });
  put(view, list(view).filter(e => !entries.includes(e)));
  changed();
};

module.exports = {
  KEEP, add, save, find, keep,
  open: (folder, onChange = () => {}) => { dir = folder; lists = {}; days = null; changed = onChange; },
  list: view => { prune(); return list(view); },
  remove: (view, id) => drop(view, [find(view, id)]),
  clear: view => { drop(view, list(view)); fs.rmSync(file(view + '.json.broken'), { force: true }); },
  picture: (e, small) => fs.readFileSync(pictures(e)[small ? 1 : 0]),
  // How many lines a shorter time would delete, so the person can be asked first.
  wouldDrop: d => old('ai', d).length + old('touch', d).length,
  setKeep: d => {
    if (!KEEP.includes(d)) throw new Error('Pick one of the times in the list.');
    write('keep.json', d);
    days = d;
    prune();
    changed();
  },
};
