// Checks when reminders come, what is left of them after an answer, and that none is lost. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const reminders = require('../reminders');
const { TIMES, MOST, clock, next, make, due, done, later, words, line, told, add, beat, answer } = reminders.rules;

const MIN = 60e3, NOON = new Date(2026, 0, 5, 12).getTime(), at = (day, h, m = 0) => new Date(2026, 0, day, h, m).getTime();

test('in so many minutes, once or again', () => {
  const once = make({ text: '  Call\n the bank ', mins: 45 }, NOON), again = make({ text: 'Drink water', mins: 45, again: true }, NOON);
  assert.equal(once.at, NOON + 45 * MIN);
  assert.equal(once.text, 'Call the bank');
  assert.equal(done(once, NOON), null);
  assert.equal(done(again, NOON + 300 * MIN).at, NOON + 345 * MIN, 'counts from the answer, so missed ones do not pile up');
  assert.throws(() => make({ text: 'x', mins: 7 }, NOON), /menu/);
});

test('at a time, today or tomorrow, once or every day', () => {
  assert.equal(make({ text: 'x', time: '15:30' }, NOON).at, at(5, 15, 30));
  assert.equal(make({ text: 'x', time: '09:00' }, NOON).at, at(6, 9));
  assert.equal(next('12:00', NOON), at(6, 12), 'this very minute means tomorrow');
  const daily = make({ text: 'x', time: '09:00', again: true }, NOON);
  assert.equal(done(daily, at(9, 14)).at, at(10, 9), 'days that were missed count as one');
  assert.equal(done(later(daily, at(6, 9)), at(6, 9, 11)).at, at(7, 9), 'later does not shift the daily time');
  for (const time of ['', undefined, '9:00', '24:00', '12:60', 'noon']) assert.throws(() => make({ text: 'x', time }, NOON), /Choose a time/);
});

test('an empty note still says something, and a long one is cut', () => {
  assert.equal(make({ text: ' ', mins: 10 }, NOON).text, 'Time is up!');
  assert.equal(make({ mins: 10 }, NOON).text, 'Time is up!');
  assert.equal(make({ text: 'a'.repeat(999), mins: 10 }, NOON).text.length, 200);
});

test('the earliest comes first, and never before its time', () => {
  const a = make({ text: 'a', mins: 20 }, NOON), b = make({ text: 'b', mins: 10 }, NOON);
  assert.equal(due([a, b], NOON + 10 * MIN - 1), null);
  assert.equal(due([a, b], NOON + 10 * MIN).text, 'b');
  assert.equal(due([a, b], NOON + 60 * MIN).text, 'b');
});

test('plain words', () => {
  const r = make({ text: 'Fish & chips', mins: 45, again: true }, NOON), once = make({ text: 'Bank', time: '09:00' }, NOON);
  assert.deepEqual(words(r, r.at), { title: 'Reminder · every 45 minutes', text: 'Fish & chips' });
  assert.equal(words(once, once.at + 30e3).text, 'Bank', 'a few seconds is not late');
  assert.equal(words(once, once.at + 30 * MIN).text, `Bank\n\nThis was due at ${clock(once.at)}.`);
  assert.match(words(once, once.at + 3 * 1440 * MIN).text, /This was due at .+ on .*6/);
  assert.equal(line(r, NOON), 'Every 45 min  Fish && chips');
  assert.equal(line(once, NOON), `${clock(once.at)} tomorrow  Bank`);
  assert.ok(line(make({ text: 'a'.repeat(200), mins: 10 }, NOON), NOON).length < 70);
  assert.equal(told(once, NOON), `I will remind you at ${clock(once.at)} tomorrow.`);
  assert.equal(told(r, NOON), `I will remind you every 45 minutes, first at ${clock(r.at)}.`);
});

// The running half, with a pretend bubble. `open` is what the bubble shows, and `busy` is an answer in the way.
const setUp = t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'reminders-')), s = { folder, open: null, busy: false, awake: true, rings: 0, smiles: 0, file: path.join(folder, 'reminders.json') };
  s.start = () => { s.open = null; reminders.start({ folder: () => folder, awake: () => s.awake, ask: () => {}, remark: async m => !s.busy && !!(s.open = m), holds: m => s.open === m, drop: m => { if (s.open === m) s.open = null; }, chime: () => { s.rings++; }, pleased: () => { s.smiles++; }, changed: () => {} }); reminders.halt(); };
  s.press = label => { const { run } = s.open.actions.find(a => a.label === label); s.open = null; run(); };
  s.kept = () => JSON.parse(fs.readFileSync(s.file, 'utf8'));
  s.start();
  t.after(() => fs.rmSync(folder, { recursive: true }));
  return s;
};
const AGO = () => Date.now() - 11 * MIN;

test('shows a reminder, rings once, and forgets it when done', async t => {
  const s = setUp(t);
  add({ text: 'later on', mins: 90 });
  await beat();
  assert.equal(s.open, null);
  add({ text: 'now', mins: 10 }, AGO());
  await beat(); await beat();
  assert.match(s.open.text, /^now/);
  assert.deepEqual(s.open.actions.map(a => a.label), ['In 10 minutes', 'Done']);
  assert.equal(s.rings, 1);
  assert.equal(s.smiles, 0);
  s.press('Done');
  await beat();
  assert.equal(s.smiles, 1);
  assert.equal(s.open, null);
  assert.deepEqual(s.kept().map(r => r.text), ['later on']);
});

test('one after another, and repeating until it is stopped', async t => {
  const s = setUp(t);
  add({ text: 'first', mins: 10, again: true }, AGO() - MIN);
  add({ text: 'second', mins: 10 }, AGO());
  await beat();
  assert.match(s.open.text, /^first/);
  s.press('Done');
  assert.ok(s.kept().find(r => r.text === 'first').at > Date.now() + 9 * MIN);
  await beat();
  assert.match(s.open.text, /^second/);
  s.press('In 10 minutes');
  assert.equal(s.kept().length, 2);
  answer(s.kept()[0].id, () => null);
  assert.equal(s.kept().length, 1);
});

test('waits for a busy bubble, comes back when it was pushed aside, and rings only once', async t => {
  const s = setUp(t);
  add({ text: 'tea', mins: 10, again: true }, AGO());
  s.busy = true;
  await beat(); await beat();
  assert.equal(s.open, null);
  assert.equal(s.rings, 1);
  s.busy = false;
  await beat();
  assert.match(s.open.text, /^tea/);
  s.open = { an: 'answer' };
  await beat();
  assert.match(s.open.text, /^tea/);
  assert.equal(s.rings, 1);
  s.press('Stop repeating');
  assert.deepEqual(s.kept(), []);
});

test('Escape asks again later, and cancelling in the menu closes the note', async t => {
  const s = setUp(t);
  add({ text: 'tea', mins: 10 }, AGO());
  await beat();
  const { closed } = s.open;
  s.open = null; closed();
  assert.ok(s.kept()[0].at > Date.now() + 9 * MIN);
  answer(s.kept()[0].id, r => ({ ...r, at: Date.now() - 1 }));
  await beat();
  reminders.menu()[0].submenu.at(-1).click();
  assert.equal(s.open, null);
  assert.deepEqual(s.kept(), []);
});

test('survives closing the app, and waits until the character is there', async t => {
  const s = setUp(t);
  add({ text: 'missed', mins: 10 }, AGO() - 60 * MIN);
  s.awake = false;
  s.start();
  await beat();
  assert.equal(s.rings, 0);
  s.awake = true;
  await beat();
  assert.match(s.open.text, /^missed\n\nThis was due at/);
});

test('a damaged file is put aside, and strange entries are skipped', async t => {
  const s = setUp(t);
  fs.writeFileSync(s.file, '{oops');
  s.start();
  assert.equal(reminders.menu()[0].submenu.length, TIMES.length + 1);
  assert.ok(fs.existsSync(`${s.file}.broken`));
  fs.writeFileSync(s.file, JSON.stringify([null, { id: 'a', text: 'fine', at: 1 }, { id: 'b', text: 'no time' }, { id: 'c', text: 'x', at: 1, daily: '99:99' }]));
  s.start();
  await beat();
  assert.match(s.open.text, /^fine/);
  s.press('Done');
  assert.deepEqual(s.kept(), []);
});

test('says so when it cannot be kept, and when there are too many', t => {
  const s = setUp(t);
  for (let i = 0; i < MOST; i++) add({ text: 'x', mins: 10 });
  assert.throws(() => add({ text: 'x', mins: 10 }), /Cancel one/);
  fs.rmSync(s.file); fs.mkdirSync(s.file); // a folder in the way, so it cannot be written
  answer('nobody', r => r); // does not throw: the list in memory still counts
  assert.equal(reminders.menu()[0].submenu.filter(i => i.type === 'checkbox').length, MOST);
});
