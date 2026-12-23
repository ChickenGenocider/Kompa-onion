// Runs the real app, sets up an AI the way a person would, asks for a summary and checks that an answer shows,
// then saves things and checks the history window.
// Run: npx electron tools/smoke.js [folder for pictures]
// APP_DIR points it at a packaged app instead, such as dist/win-unpacked/resources/app.asar
const { app, BrowserWindow, clipboard, ClipboardItem, desktopCapturer, dialog, Menu, screen } = require('electron');
const { spawn } = require('child_process');
const { format } = require('util');
const fs = require('fs'), http = require('http'), os = require('os'), path = require('path');

const out = path.resolve(process.argv.at(-1).endsWith('smoke.js') ? os.tmpdir() : process.argv.at(-1));
fs.mkdirSync(out, { recursive: true });
const root = path.resolve(process.env.APP_DIR || path.join(__dirname, '..'));
app.setAppPath(root);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'skull-')));
const t0 = Date.now(), lines = [];
const log = (...a) => { const l = format(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a); lines.push(l); console.log(l); };
// GitHub shows only ten notices per step, so put everything in one.
const done = code => { if (process.env.GITHUB_ACTIONS) console.log(`::notice::${lines.join('\n').replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`); app.exit(code); };
process.on('unhandledRejection', e => log('UNHANDLED', e));
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (what, f, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { const v = await f(); if (v) return v; }
  throw new Error(`Never happened: ${what}. Windows: ${JSON.stringify(BrowserWindow.getAllWindows().map(w => [w.getTitle(), w.isVisible(), w.getBounds()]))}`);
};
const win = title => BrowserWindow.getAllWindows().find(w => w.getTitle() === title);
const js = (w, code) => w.webContents.executeJavaScript(code);
// A window can claim to be visible and still paint nothing, so look for the bubble's cream colour on the real screen.
const shot = async name => {
  const d = screen.getPrimaryDisplay(), started = Date.now();
  const s = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: d.size });
  const img = s[0].thumbnail, b = win('Answer')?.getBounds();
  fs.writeFileSync(path.join(out, name + '.png'), img.toPNG());
  let cream = 0;
  const px = b && img.crop({ x: b.x, y: b.y, width: b.width, height: b.height }).toBitmap();
  for (let i = 0; px && i < px.length; i += 4) if (Math.abs(px[i] - 0xec) < 6 && Math.abs(px[i + 1] - 0xf6) < 6 && Math.abs(px[i + 2] - 0xff) < 6) cream++;
  const part = px ? cream / (px.length / 4) : 0;
  log(`picture "${name}" took ${Date.now() - started} ms, screen ${d.size.width}x${d.size.height} at ${d.scaleFactor}, ids ${JSON.stringify(s.map(x => x.display_id))} and ${d.id}, bubble painted ${Math.round(part * 100)}%`);
  return part;
};
const painted = name => until(`the bubble painted on screen (${name})`, async () => { const p = await shot(name); await wait(700); return p > .4; }, 8000);
let menu = [];
const build = Menu.buildFromTemplate;
Menu.buildFromTemplate = t => { menu = t; return build.call(Menu, t); };
const pick = label => menu.find(i => i.label === label).click();
const answer = state => until(`a visible bubble saying ${state}`, async () => {
  const b = win('Answer');
  return b?.isVisible() && await js(b, `document.getElementById('box').className === '${state}' && document.getElementById('text').textContent`);
});
const setUp = async fields => {
  const s = await until('settings window', () => win('AI settings'));
  await until('settings page', () => js(s, `document.querySelectorAll('option').length > 0`));
  await js(s, `(() => { for (const [k, v] of Object.entries(${JSON.stringify(fields)})) { const e = document.getElementById(k); e.value = v; if (k === 'service') e.onchange(); } document.getElementById('save').click(); })()`);
  log('saved:', await until('saving', () => js(s, `!document.getElementById('save').disabled && document.getElementById('note').textContent`)));
};

// Saves one of each, uses the character, then reads and deletes it all in the window.
const saving = async () => {
  const skull = win('Screaming skull clock');
  await clipboard.writeText('A line worth keeping.\n'.repeat(12));
  pick('Save what I copied');
  log('saved text:', await answer('note'));
  await until('the short message going away', () => !win('Answer').isVisible());
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([(await skull.webContents.capturePage()).toPNG()], { type: 'image/png' }) })]);
  pick('Save what I copied');
  await answer('note');
  await until('the short message going away', () => !win('Answer').isVisible());
  pick('Save a picture of my screen');
  await answer('note');
  await js(skull, `skull.poke('nose', 100, 100); skull.poke('nose', 100, 100); skull.poke('hour', 100, 100); skull.shriek()`);
  pick('Saved and history…');
  const w = await until('history window', () => win('Saved and history'));
  const rows = (view, n) => until(`${n} lines in ${view}`, async () => {
    const r = await js(w, `document.getElementById('list')?.dataset.view === '${view}' && [...document.querySelectorAll('article')].map(a => a.querySelector('h3').textContent + ' | ' + (a.querySelector('.text')?.textContent.slice(0, 40) ?? ''))`);
    return r && r.length === n && (r.length ? r : ['none']);
  });
  const press = (sel, i = 0) => js(w, `document.querySelectorAll(${JSON.stringify(sel)})[${i}].click()`);
  // The first picture can fail or be one frame old, so take a second.
  const look = async name => {
    const take = () => until(`a picture of ${name}`, () => w.webContents.capturePage().catch(() => null));
    await take(); await wait(300);
    fs.writeFileSync(path.join(out, name + '.png'), (await take()).toPNG());
  };
  log('Saved:', await rows('saved', 3));
  await until('both small pictures', () => js(w, `[...document.querySelectorAll('.pic img')].filter(i => i.naturalWidth > 50).length === 2`));
  await look('history-saved');
  await press('.pic');
  await until('the full picture', () => js(w, `document.getElementById('full').naturalWidth`)).then(n => log('full picture is', n, 'wide'));
  await look('history-picture');
  await press('#shut');
  await press('.foot button', 0);
  await until('the picture copied back', async () => (await clipboard.read()).some(i => i.types.includes('image/png')));
  await press('#ai');
  log('AI help:', await rows('ai', 3));
  await look('history-ai');
  await press('.foot button:nth-of-type(2)');
  await press('#touch');
  log('Interactions:', await rows('touch', 3));
  await look('history-interactions');
  dialog.showMessageBox = async () => ({ response: 0 });
  await js(w, `(k => { k.value = '0'; k.onchange(); })(document.getElementById('keep'))`);
  await rows('touch', 0);
  await press('#ai');
  await rows('ai', 0);
  await press('#saved');
  log('Saved, with an answer kept:', await rows('saved', 4));
  await press('#clear');
  await rows('saved', 4);
  await press('#clear');
  await rows('saved', 0);
  const folder = path.join(app.getPath('userData'), 'history'), left = fs.readdirSync(path.join(folder, 'pictures'));
  if (left.length) throw new Error(`Pictures left after deleting: ${left}`);
  log('history folder after deleting:', fs.readdirSync(folder).join(' '));
  w.close();
};

// Says yes to the nosy question, opens a program, and checks that it is noticed and joked about.
const nosy = async () => {
  const item = label => menu.find(i => i.label === 'Nosy').submenu.find(i => i.label?.startsWith(label));
  if (!menu.some(i => i.label === 'Nosy')) return log('nosy: not available on this system');
  win('Answer').hide();
  const remark = what => until(what, async () => {
    const b = win('Answer');
    return b?.isVisible() && await js(b, `document.getElementById('box').className === 'remark' && document.getElementById('title').textContent + ': ' + document.getElementById('text').textContent`);
  }, 60000);
  const keep = async name => fs.writeFileSync(path.join(out, name + '.png'), (await win('Answer').webContents.capturePage()).toPNG());
  log('nosy question:', await remark('the nosy question'));
  await wait(500);
  await keep('nosy-question');
  await js(win('Answer'), `document.querySelector('#acts button').click()`);
  await until('the thank you', async () => (await remark('a thank you')).includes('Excellent'));
  const other = process.platform === 'win32' ? spawn('notepad.exe') : process.platform === 'darwin' ? spawn('open', ['-a', 'TextEdit']) : null;
  const seen = await until('noticing the open program', () => item('Never notice ')?.label, 30000).catch(e => { if (process.platform !== 'linux') throw e; });
  log('nosy menu offers:', seen);
  win('Answer').hide();
  item('What am I up to?').click();
  log('nosy remark:', await remark('a remark'));
  await wait(500);
  await keep('nosy-remark');
  log(`nosy remark in a shared screen: ${Math.round(await shot('nosy-shared') * 100)}% visible`);
  if (seen) {
    item('Never notice ').click();
    win('Answer').hide();
    item('What am I up to?').click();
    log('nosy, once told to ignore it:', await remark('a remark'));
  }
  win('Answer').hide();
  const told = require(path.join(root, 'journal')).list('touch').map(e => `${e.who}: ${e.title}`);
  if (!told.length) throw new Error('The remark is not in the history');
  log('nosy in the history:', told[0]);
  item('Joke about what I am doing').click(); // off again, so it stays out of the other checks
  require(path.join(root, 'journal')).clear('touch');
  other?.kill();
};

require(path.join(root, 'main'));
app.whenReady().then(async () => {
  const srv = http.createServer((q, r) => q.resume().on('end', () => r.end(JSON.stringify({ choices: [{ message: { content: 'It works.' } }] }))));
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  await until('the character', () => win('Screaming skull clock')?.isVisible());
  await wait(4000);
  pick('Summarise my screen');
  await setUp({ service: 'claude', key: 'not-a-real-key' });
  pick('Summarise my screen');
  log('claude with a wrong key:', await answer('error'));
  await painted('error');
  await setUp({ service: 'local', base: `http://localhost:${srv.address().port}/v1`, model: 'pretend' });
  pick('Summarise my screen');
  log('local:', await answer('done'));
  await painted('answer');
  win('AI settings').close();
  win('Answer').close();
  await wait(500);
  pick('Summarise my screen');
  log('again, with the other windows closed:', await answer('done'));
  await painted('again');
  await nosy();
  await saving();
  desktopCapturer.getSources = () => new Promise(() => {}); // a computer where taking the picture never finishes
  pick('Summarise my screen');
  log('picture stuck, at first:', await answer('busy'));
  log('picture stuck, in the end:', await answer('error'));
  log('diary:', fs.readFileSync(path.join(app.getPath('userData'), 'helper-log.txt'), 'utf8').trim().replace(/\S+Z /g, '').split('\n').join(' > '));
  done(0);
}).catch(async e => { log('FAILED', e.message); await shot('failed').catch(() => {}); done(1); });
