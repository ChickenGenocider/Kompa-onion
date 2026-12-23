// Runs the real app, sets up an AI the way a person would, asks for a summary and checks that an answer shows.
// Run: npx electron tools/smoke.js [folder for pictures]
// APP_DIR points it at a packaged app instead, such as dist/win-unpacked/resources/app.asar
const { app, BrowserWindow, desktopCapturer, Menu, screen } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs'), http = require('http'), os = require('os'), path = require('path');

const out = path.resolve(process.argv.at(-1).endsWith('smoke.js') ? os.tmpdir() : process.argv.at(-1));
fs.mkdirSync(out, { recursive: true });
const root = path.resolve(process.env.APP_DIR || path.join(__dirname, '..'));
app.setAppPath(root);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'skull-')));
const t0 = Date.now(), log = (...a) => console.log(`${process.env.GITHUB_ACTIONS ? '::notice::' : ''}[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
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
  desktopCapturer.getSources = () => new Promise(() => {}); // a computer where taking the picture never finishes
  pick('Summarise my screen');
  log('picture stuck, at first:', await answer('busy'));
  log('picture stuck, in the end:', await answer('error'));
  log('diary:', fs.readFileSync(path.join(app.getPath('userData'), 'helper-log.txt'), 'utf8').trim().replace(/\S+Z /g, '').split('\n').join(' > '));
  app.exit(0);
}).catch(async e => { log('FAILED', e.message); await shot('failed').catch(() => {}); app.exit(1); });
