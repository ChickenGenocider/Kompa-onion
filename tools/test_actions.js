// Checks the suggested buttons: reading what the AI wrote, and what a click may open. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { ASK, read, face, cleanLink, draft, search } = require('../actions');
const { xlsx, paste } = require('../sheet');

test('a tidy answer gives its text and its offers', () => {
  const r = read(`An invoice is due.\n\nNEXT\nLINK: https://example.com/pay?id=7\nSEARCH: late invoice fees\nEMAIL: billing@example.com | Invoice 7 | Hello,\\n\\nIt is paid. | Thanks\nTABLE: Costs\n| Item | Price |\n|---|---:|\n| Tea | 1,200 |\n| A\\|B |`);
  assert.equal(r.text, 'An invoice is due.');
  assert.deepEqual(r.offers, [
    { kind: 'link', url: 'https://example.com/pay?id=7' },
    { kind: 'search', q: 'late invoice fees' },
    { kind: 'email', to: 'billing@example.com', subject: 'Invoice 7', body: 'Hello,\n\nIt is paid. | Thanks' },
    { kind: 'table', name: 'Costs', rows: [['Item', 'Price'], ['Tea', '1,200'], ['A|B', '']] },
  ]);
  for (const o of r.offers) assert.ok(face(o).ways.length && face(o).detail);
});

test('untidy answers from small models', () => {
  assert.deepEqual(read('Hi.\n\n**NEXT**\n- **LINK:** [here](https://example.com/a).\n- **SEARCH:** "cats"'), { text: 'Hi.', offers: [{ kind: 'link', url: 'https://example.com/a' }, { kind: 'search', q: 'cats' }] });
  assert.deepEqual(read('Hi.\nSEARCH: cats'), { text: 'Hi.', offers: [{ kind: 'search', q: 'cats' }] }); // no NEXT line
  assert.deepEqual(read('Hi.\nNEXT\nEMAIL: | Hello | Dear all,\nsecond line').offers[0], { kind: 'email', to: '', subject: 'Hello', body: 'Dear all,\nsecond line' });
  assert.deepEqual(read('Hi.\nNEXT\nnone'), { text: 'Hi.', offers: [] });
  assert.equal(read('NEXT\nSEARCH: cats').offers.length, 1);
  assert.deepEqual(read('See https://example.com/x. Bye').offers, [{ kind: 'link', url: 'https://example.com/x' }]);
  assert.deepEqual(read('Hi.\n' + ASK.slice(ASK.indexOf('NEXT, and'))).offers, []); // repeating the instructions
});

test('an answer without good offers stays whole', () => {
  for (const t of ['Just words.', 'NEXT to it is a cat.', 'What comes\nNEXT\nis unclear.', 'SEARCH: is the label of the box.\nThen more words.', 'a\n{"actions": [']) assert.deepEqual(read(t), { text: t, offers: [] });
  assert.deepEqual(read('Hi.\nNEXT\nLINK: javascript:alert(1)\nSEARCH: none\nEMAIL: a@b.co\nTABLE: x\n| only |'), { text: 'Hi.', offers: [] });
});

test('few buttons, and no doubles', () => {
  const r = read(`Hi.\nNEXT\n${[1, 1, 2, 3, 4, 5].map(n => `LINK: https://example.com/${n}`).join('\n')}\nSEARCH: a\nSEARCH: b`);
  assert.deepEqual(r.offers.map(o => o.url || o.q), ['https://example.com/1', 'https://example.com/2', 'https://example.com/3', 'a']);
});

test('only ordinary web links open, and they show where they go', () => {
  assert.equal(cleanLink('example.com/a'), 'https://example.com/a');
  assert.equal(cleanLink('http://localhost:3000/'), 'http://localhost:3000/');
  assert.equal(cleanLink('https://exаmple.com'), 'https://xn--exmple-4nf.com/'); // a Cyrillic letter that looks like an a
  for (const bad of ['', 'file:///C:/Windows/notepad.exe', 'javascript:alert(1)', 'ms-settings:privacy', 'mailto:a@b.co', '\\\\server\\share', 'https://bank.example@evil.example/', 'https://example.com/a…', 'https://example.com/a...', 'two words.com', 'report.pdf', 'report', 'https://nodots/', 'a@b.co']) assert.throws(() => cleanLink(bad), /web address/, bad);
});

test('an email is a draft to the address that was shown', () => {
  assert.equal(read('Hi.\nNEXT\nEMAIL: Someone <a.b+c@example.com> | S | M').offers[0].to, 'a.b+c@example.com');
  for (const odd of ['a@b.co, c@d.co', 'a@b.co?bcc=c@d.co', 'the sales team', 'someone@exam…']) assert.equal(read(`Hi.\nNEXT\nEMAIL: ${odd} | S | M`).offers[0].to, '', odd);
  const m = draft('app', { to: 'a+b@example.com', subject: 'Q&A?', body: 'one\ntwo&bcc=x@y.co' });
  assert.deepEqual(m, { url: 'mailto:a%2Bb@example.com?subject=Q%26A%3F&body=one%0D%0Atwo%26bcc%3Dx%40y.co', long: false });
  const g = new URL(draft('gmail', { to: 'a+b@example.com', subject: 'Q&A', body: 'one\ntwo' }).url);
  assert.equal(g.origin, 'https://mail.google.com');
  assert.deepEqual([g.searchParams.get('to'), g.searchParams.get('su'), g.searchParams.get('body')], ['a+b@example.com', 'Q&A', 'one\r\ntwo']);
  assert.throws(() => draft('app', { to: 'a@b.co?bcc=c@d.co', subject: '', body: '' }), /address/);
  const long = draft('app', { to: '', subject: 'S', body: 'नमस्ते '.repeat(100) });
  assert.deepEqual(long, { url: 'mailto:?subject=S', long: true });
  assert.equal(search('a&b=c'), 'https://www.google.com/search?q=a%26b%3Dc');
});

test('spreadsheets: numbers are numbers, and nothing from the screen is a formula', () => {
  const rows = [['Name', 'No'], ['=HYPERLINK("x")', '1,20,000.5'], ['+91 98', '007'], ['<b>&\u0001', '-3']], x = xlsx(rows);
  const s = x.toString();
  assert.equal(x.readUInt32LE(0), 0x04034b50);
  assert.ok(!s.includes('<f>'));
  for (const part of ['<v>120000.5</v>', '<v>-3</v>', '>=HYPERLINK(&quot;x&quot;)<', '>007<', '>&lt;b&gt;&amp;<']) assert.ok(s.includes(part), part);
  assert.equal(paste(rows), `Name\tNo\n'=HYPERLINK("x")\t1,20,000.5\n'+91 98\t'007\n<b>&\u0001\t-3`);
});
