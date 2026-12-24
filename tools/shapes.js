// Works out every character's shape ahead of time, so the app does not have to do it on the person's computer.
// Run: node tools/shapes.js   (npm start, npm run win and npm run mac do it for you, and it does nothing when up to date)
// It takes the shape formulas out of skull.html, so there is still only one place to change them.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

const page = fs.readFileSync(path.join(__dirname, '..', 'skull.html'), 'utf8').replace(/\r\n/g, '\n');
const cut = (from, to) => {
  const a = page.indexOf(from), b = page.indexOf(to, a);
  if (a < 0 || b < 0 || page.indexOf(from, a + 1) >= 0) throw new Error(`skull.html changed: cannot find ${JSON.stringify(a < 0 ? from : to)} once`);
  return page.slice(a, b);
};
const code = `${cut('const clamp=(x', 'const store=')}\n${cut('/* ---------- the skull, sculpted', 'let A=null,wanted')}\n({ AV, simpler: by => { coarse = by; } })`;
const stamp = crypto.createHash('sha256').update(code).digest('hex').slice(0, 16);

const SETS = { '': 1, '-light': 2 }; // the size of the steps: twice as big leaves about a quarter of the detail

// A file holds: how long the description is, the description, then the numbers it points to.
const pack = parts => {
  const lists = [], about = { stamp, parts: parts.map(({ on, raw }) => ({ on, sizes: raw.map(list => { lists.push(Buffer.from(list.buffer)); return list.length; }) })) };
  let head = Buffer.from(JSON.stringify(about));
  head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, ' ')]); // the numbers have to start at a multiple of four
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([size, head, ...lists]);
};
const fresh = file => {
  try { const b = fs.readFileSync(file); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))).stamp === stamp; } catch { return false; }
};
const make = (out = path.join(__dirname, '..', 'shapes'), only) => {
  const { AV, simpler } = vm.runInThisContext(`(() => {${code.replace(/\(\{ AV, .*$/, 'return $&')}})()`); // inside a function: as globals the same sums take 20 times as long
  fs.mkdirSync(out, { recursive: true });
  for (const [who, g] of Object.entries(AV)) for (const [set, by] of Object.entries(SETS)) {
    const file = path.join(out, `${who}${set}.bin`);
    if ((only && only !== who) || fresh(file)) continue;
    simpler(by);
    const t = Date.now(), all = pack(g.jobs.map(f => f()).map(({ on, raw }) => ({ on, raw: raw.map((l, i) => (i === 3 ? Uint32Array : Float32Array).from(l)) })));
    fs.writeFileSync(file, all);
    console.log(`Made ${path.basename(file)}: ${(all.length / 1e6).toFixed(1)} MB in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
  return Object.keys(AV).flatMap(who => Object.keys(SETS).map(set => who + set));
};
module.exports = { make, stamp, pack };
if (require.main === module) make();
