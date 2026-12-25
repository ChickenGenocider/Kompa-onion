// Checks when the nosy character speaks and what it says, with a pretend clock. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { rules } = require('../nosy');
const { KINDS, LINES } = require('../jokes');
const { fresh, follow, decide, spoken, word, length, nice, kind, eye, PRIVATE, SYSTEM } = rules;

const MIN = 60e3, NOON = new Date(2026, 0, 5, 12).getTime();
// Live through a list of [minutes, app, idle?] and collect what it would have said.
const live = (days, { level = 'sometimes', start = NOON, hush = false } = {}) => {
  const s = fresh(), said = [];
  let now = start;
  for (const [mins, app, still] of days) for (let t = 0, idle = 0; t < mins * MIN; t += 5e3, now += 5e3) {
    idle = still ? idle + 5e3 : 0;
    const e = { now, app, idle, hush, level };
    follow(s, e);
    const say = decide(s, e);
    if (say) { spoken(s, say, e); said.push({ at: (now - start) / MIN, app, ...say }); }
  }
  return said;
};

test('jokes about a new app, then about how long it has been', () => {
  const said = live([[70, 'excel']]);
  assert.deepEqual(said.map(x => x.pool), ['sheet', 'long', 'long']);
  assert.ok(said[0].at >= .75 && said[0].at < 1);
  assert.ok(said[1].at >= 25 && said[2].at >= 60);
});
test('keeps to its limit', () => {
  const day = Array.from({ length: 200 }, (_, i) => [3, ['excel', 'chrome', 'slack', 'figma', 'winword'][i % 5]]);
  for (const [level, gap] of [['rarely', 60], ['sometimes', 20], ['chatty', 5]]) {
    const said = live(day, { level });
    assert.ok(said.length > 1);
    said.slice(1).forEach((x, i) => assert.ok(x.at - said[i].at >= gap * .8 - .1, `${level}: ${x.at - said[i].at}`));
  }
});
test('a quick glance at another app does not restart the count', () => {
  const said = live([[20, 'excel'], [1, 'slack'], [10, 'excel']]);
  assert.equal(said.at(-1).pool, 'long');
  assert.ok(said.at(-1).time >= 25 * MIN);
});
test('says something when they come back, not while they are gone', () => {
  const said = live([[2, 'excel'], [40, 'excel', true], [1, 'excel']]);
  assert.deepEqual(said.map(x => x.pool), ['sheet', 'back']);
  assert.ok(said[1].at >= 42 && said[1].time >= 39 * MIN);
});
test('notices sleep as time away', () => {
  const s = fresh(), e = { now: NOON, app: 'excel', idle: 0, hush: false, level: 'chatty' };
  follow(s, e);
  const later = { ...e, now: NOON + 8 * 60 * MIN };
  follow(s, later);
  assert.equal(decide(s, later).pool, 'back');
});
test('notices restlessness', () => {
  const said = live(Array.from({ length: 30 }, (_, i) => [.25, i % 2 ? 'chrome' : 'excel']));
  assert.equal(said[0].pool, 'flit');
});
test('late at night, once', () => {
  const said = live([[90, 'excel']], { start: new Date(2026, 0, 5, 1).getTime(), level: 'chatty' });
  assert.equal(said.filter(x => x.pool === 'late').length, 1);
});
test('silent in full screen, and about apps it may not notice', () => {
  assert.deepEqual(live([[200, 'powerpnt']], { hush: true }), []);
  assert.deepEqual(live([[200, null]]), []);
  for (const id of ['1password', 'keepassxc', 'bitwarden', 'lockapp', 'credentialuibroker', 'keychain access']) assert.match(id, PRIVATE);
  for (const id of ['excel', 'chrome', 'google chrome', 'consentmanager']) { assert.doesNotMatch(id, PRIVATE); assert.doesNotMatch(id, SYSTEM); }
});
test('every character has something for every occasion, and it fits', () => {
  for (const [who, v] of Object.entries(LINES)) for (const pool of [...KINDS.map(k => k[0]), 'other', 'long', 'flit', 'back', 'late']) {
    assert.ok(v[pool]?.length >= 2, `${who} ${pool}`);
    for (const l of v[pool]) { assert.ok(l.length <= 110, l); assert.equal(l.includes('{time}'), ['long', 'back'].includes(pool), l); if (pool === 'back' || pool === 'flit' || pool === 'late') assert.ok(!l.includes('{app}'), l); }
  }
});
test('does not repeat a line until it has used them all', () => {
  const s = fresh(), say = { pool: 'long', time: 25 * MIN };
  const three = () => [1, 2, 3].map(() => word(s, 'dog', say, 'excel'));
  assert.equal(new Set(three()).size, 3);
  assert.equal(new Set(three()).size, 3);
});
test('plain words', () => {
  assert.deepEqual([25, 58, 90, 120, 150, 3000].map(m => length(m * MIN)), ['25 minutes', 'an hour', 'an hour and a half', '2 hours', '2 and a half hours', 'more than a day']);
  assert.deepEqual(['winword', 'ms-teams', 'some_tool'].map(nice), ['Word', 'Teams', 'Some Tool']);
  assert.deepEqual(['chrome', 'google chrome', 'code', 'ms-teams', 'mystery'].map(kind), ['browser', 'browser', 'code', 'chat', 'other']);
});
test('the first question comes back until it is answered', { skip: !['win32', 'darwin'].includes(process.platform) }, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const nosy = require('../nosy'), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nosy-')), asked = [];
  let free = true; // like the bubble: a question is only shown when nothing else is
  const later = async ms => { t.mock.timers.tick(ms); for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
  nosy.start({ folder: () => folder, idle: () => 0, who: async () => 'dog', name: () => 'Dog', log() {}, changed() {}, remark: async m => { if (free) asked.push(m); return free; } });
  await later(20e3);
  assert.equal(asked.length, 1);
  free = false; // an answer from the AI takes its place
  await later(30e3);
  assert.equal(asked.length, 1);
  free = true;
  await later(30e3);
  assert.equal(asked.length, 2);
  asked[1].actions.find(a => a.label === 'No thanks').run();
  await later(300e3);
  assert.equal(asked.length, 2);
  assert.equal(JSON.parse(fs.readFileSync(path.join(folder, 'nosy.json'), 'utf8')).on, false);
});
test('can really look on this computer', { skip: !['win32', 'darwin'].includes(process.platform) }, async () => {
  const seen = await eye()();
  console.log(process.env.GITHUB_ACTIONS ? `::notice::in front: ${JSON.stringify(seen)}` : seen);
  assert.ok('app' in seen);
  if (process.platform === 'darwin') assert.ok(seen.app);
});
