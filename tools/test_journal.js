// Checks what the app remembers and what it deletes. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const journal = require('../journal');

const DAY = 864e5;
const fresh = t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 5, 10, 12) });
  journal.open(dir);
  return dir;
};
const pic = { data: Buffer.from('big'), small: Buffer.from('small'), type: 'png' };
const titles = v => journal.list(v).map(e => e.title);

test('views stay apart and survive a restart, newest first', t => {
  const dir = fresh(t);
  journal.add('ai', { title: 'one', text: 'a', who: 'x' });
  journal.add('ai', { title: 'two' });
  journal.add('touch', { title: 'poke' });
  journal.save({ title: 'note', text: 'hi' });
  journal.open(dir);
  assert.deepEqual([titles('ai'), titles('touch'), titles('saved')], [['two', 'one'], ['poke'], ['note']]);
  assert.throws(() => journal.list('../ai'), /no such view/);
});

test('the same interaction in a row on one day is one line, AI answers never are', t => {
  fresh(t);
  for (let i = 0; i < 3; i++) { journal.add('touch', { title: 'nose' }); journal.add('ai', { title: 'same' }); t.mock.timers.tick(1000); }
  assert.equal(journal.list('ai').length, 3);
  assert.deepEqual(journal.list('touch').map(e => [e.n, e.last - e.at]), [[3, 2000]]);
  journal.add('touch', { title: 'nose', text: 'other' });
  t.mock.timers.tick(DAY);
  journal.add('touch', { title: 'nose', text: 'other' });
  assert.equal(journal.list('touch').length, 3);
});

test('history gets old, saved items do not', t => {
  const dir = fresh(t);
  journal.save({ title: 'keep me' });
  journal.add('ai', { title: 'old' });
  t.mock.timers.tick(20 * DAY);
  journal.add('ai', { title: 'new' });
  assert.equal(journal.wouldDrop(7), 1);
  t.mock.timers.tick(11 * DAY);
  assert.deepEqual([titles('ai'), titles('saved')], [['new'], ['keep me']]);
  assert.ok(!fs.readFileSync(path.join(dir, 'ai.json'), 'utf8').includes('old'));
  journal.setKeep(0);
  journal.add('ai', { title: 'off' });
  journal.open(dir);
  assert.equal(journal.keep(), 0);
  assert.deepEqual([titles('ai'), titles('saved')], [[], ['keep me']]);
  assert.throws(() => journal.setKeep(3), /Pick one/);
});

test('deleting takes the picture with it', t => {
  const dir = fresh(t), left = () => fs.readdirSync(path.join(dir, 'pictures')).length;
  journal.save({ title: 'a' }, pic);
  journal.save({ title: 'b' }, pic);
  const [b] = journal.list('saved');
  assert.equal(journal.picture(b).toString(), 'big');
  assert.equal(journal.picture(b, true).toString(), 'small');
  journal.remove('saved', b.id);
  assert.deepEqual([titles('saved'), left()], [['a'], 2]);
  assert.throws(() => journal.remove('saved', b.id), /no longer here/);
  journal.clear('saved');
  assert.deepEqual([titles('saved'), left()], [[], 0]);
});

test('a failed save says so and leaves nothing behind, a failed history line stays quiet', t => {
  const dir = fresh(t);
  journal.save({ title: 'first' });
  fs.mkdirSync(path.join(dir, 'saved.json.new'));
  fs.mkdirSync(path.join(dir, 'ai.json.new'));
  assert.throws(() => journal.save({ title: 'second' }, pic));
  assert.deepEqual([titles('saved'), fs.readdirSync(path.join(dir, 'pictures')).length], [['first'], 0]);
  t.mock.method(console, 'error', () => {});
  journal.add('ai', { title: 'x' });
  assert.equal(journal.list('ai').length, 0);
});

test('a damaged file is put aside, and goes when the view is cleared', t => {
  const dir = fresh(t), broken = path.join(dir, 'saved.json.broken');
  fs.writeFileSync(path.join(dir, 'saved.json'), '[{');
  journal.open(dir);
  journal.save({ title: 'after' });
  assert.deepEqual([titles('saved'), fs.readFileSync(broken, 'utf8')], [['after'], '[{']);
  journal.clear('saved');
  assert.ok(!fs.existsSync(broken));
});
