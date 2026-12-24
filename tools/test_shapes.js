// Checks the ready-made shapes, and that everything the app needs is packed with it.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { make, stamp } = require('./shapes');
const root = path.join(__dirname, '..'), NAMES = ['skull', 'pig', 'alien', 'robot'];

test('the shapes are whole, and light ones are much simpler', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'shapes-'));
  const names = make(out, 'robot');
  assert.deepEqual(names.sort(), NAMES.flatMap(n => [n, `${n}-light`]).sort());
  const count = name => {
    const b = fs.readFileSync(path.join(out, `${name}.bin`)), n = b.readUInt32LE(0), about = JSON.parse(b.subarray(4, 4 + n));
    assert.equal(about.stamp, stamp);
    assert.equal(b.length, 4 + n + about.parts.flatMap(p => p.sizes).reduce((a, x) => a + x * 4, 0));
    let at = 4 + n, triangles = 0;
    for (const { sizes: [p, normal, mat, corners] } of about.parts) {
      assert.equal(p % 3, 0);
      assert.equal(normal, p);
      assert.equal(mat, p / 3 * 2);
      for (let i = 0; i < p; i++) assert.ok(Math.abs(b.readFloatLE(at + i * 4)) < 2);
      at += (p + normal + mat) * 4;
      for (let i = 0; i < corners; i++) assert.ok(b.readUInt32LE(at + i * 4) < p / 3);
      at += corners * 4;
      triangles += corners / 3;
    }
    return triangles;
  };
  const full = count('robot'), light = count('robot-light');
  assert.ok(light > 5000 && light < full / 3, `${light} of ${full}`);
  fs.rmSync(out, { recursive: true });
});

test('every file the app opens is packed', () => {
  const { build: { files } } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), packed = f => files.includes(f) || files.includes(f.replace(/[^/]+(\.\w+)$/, '*$1'));
  const need = new Set(['main.js']);
  for (const f of need) if (/\.(js|html)$/.test(f)) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    for (const [, a, b] of text.matchAll(/require\('\.\/([\w-]+)'\)|'([\w-]+\.(?:html|js))'/g)) if (a || fs.existsSync(path.join(root, b))) need.add(a ? `${a}.js` : b);
  }
  assert.ok(need.size > 15, [...need].join(' '));
  for (const f of [...need, ...NAMES.flatMap(n => [`faces/${n}.png`, `shapes/${n}.bin`, `shapes/${n}-light.bin`])]) assert.ok(packed(f), `${f} is missing from build.files in package.json`);
  for (const n of NAMES) assert.ok(fs.existsSync(path.join(root, 'faces', `${n}.png`)), `no picture of ${n}: run tools/faces.js`);
});
