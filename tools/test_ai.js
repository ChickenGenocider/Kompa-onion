// Checks what is sent to each AI service, against a pretend server. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { ask, models, cleanBase } = require('../ai');

const serve = async (t, reply) => {
  const seen = [];
  const s = http.createServer((q, r) => {
    let b = '';
    q.on('data', d => { b += d; }).on('end', () => {
      seen.push({ url: q.url, headers: q.headers, body: b && JSON.parse(b) });
      const [status, data] = reply(q);
      r.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    });
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  t.after(() => s.close());
  return { seen, base: `http://127.0.0.1:${s.address().port}` };
};
const Q = { system: 'be brief', text: 'what is this', image: 'QUJD' };

test('Claude gets its own format', async t => {
  const { seen, base } = await serve(t, () => [200, { type: 'message', role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: 'Hello' }] }]);
  assert.equal(await ask({ service: 'claude', base, key: 'k', model: 'm' }, Q), 'Hello');
  assert.equal(seen[0].url, '/v1/messages');
  assert.equal(seen[0].headers.authorization, 'Bearer k');
  assert.equal(seen[0].body.system, 'be brief');
  assert.deepEqual(seen[0].body.messages[0].content[0].source, { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' });
});

test('the other services share one format', async t => {
  const { seen, base } = await serve(t, () => [200, { choices: [{ message: { content: '<think>hmm</think>\nHi' } }] }]);
  for (const service of ['gemini', 'openrouter', 'online']) assert.equal(await ask({ service, base, key: 'k', model: 'm' }, Q), 'Hi');
  assert.equal(await ask({ service: 'local', base, key: '', model: 'm' }, { ...Q, image: undefined }), 'Hi');
  assert.equal(seen[0].url, '/chat/completions');
  assert.equal(seen[0].headers.authorization, 'Bearer k');
  assert.equal(seen[0].body.messages[1].content[1].image_url.url, 'data:image/jpeg;base64,QUJD');
  assert.equal(seen[3].headers.authorization, undefined);
  assert.equal(seen[3].body.messages[1].content, 'what is this');
});

test('model lists', async t => {
  const { seen, base } = await serve(t, () => [200, { data: [{ id: 'models/b' }, { id: 'a' }], has_more: false }]);
  assert.deepEqual(await models({ service: 'gemini', base, key: 'k' }), ['a', 'b']);
  await models({ service: 'openrouter', base, key: 'k' });
  assert.match(seen[1].url, /input_modalities=image/);
  assert.deepEqual(await models({ service: 'claude', base, key: 'k' }), ['models/b', 'a']);
});

test('errors are in plain words', async t => {
  const { base } = await serve(t, q => (q.url === '/chat/completions' ? [401, [{ error: { message: 'nope' } }]] : [404, { type: 'error', error: { type: 'not_found_error', message: 'x' } }]));
  await assert.rejects(ask({ service: 'gemini', base, key: 'k', model: 'm' }, Q), /did not accept the key/);
  await assert.rejects(ask({ service: 'claude', base, key: 'k', model: 'm' }, Q), /could not find the model "m"/);
  await assert.rejects(ask({ service: 'local', base: 'http://127.0.0.1:1', key: '', model: 'm' }, Q), /Is Ollama or LM Studio running/);
});

test('addresses: encrypted online, plain only on this computer', () => {
  assert.equal(cleanBase('online', ' https://api.example.com/v1/ '), 'https://api.example.com/v1');
  assert.equal(cleanBase('local', 'http://localhost:1234/v1'), 'http://localhost:1234/v1');
  assert.throws(() => cleanBase('online', 'http://api.example.com/v1'), /https/);
  assert.throws(() => cleanBase('local', 'https://api.example.com/v1'), /localhost/);
  assert.throws(() => cleanBase('online', 'nonsense'), /address/);
});
