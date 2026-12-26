// Runs the real app, sets up an AI the way a person would, asks for a summary and checks that an answer shows,
// then saves things and checks the history window.
// Run: npx electron tools/smoke.js [folder for pictures]
// It takes pictures of the whole screen, sends one to Claude with a wrong key, and replaces what was copied. So away from
// GitHub it only starts with SCREEN=ok set, by someone who has closed anything private.
// APP_DIR points it at a packaged app instead, such as dist/win-unpacked/resources/app.asar
const { app, BrowserWindow, clipboard, ClipboardItem, desktopCapturer, dialog, Menu, screen, shell } = require('electron');
const { spawn } = require('child_process');
const { format } = require('util');
const fs = require('fs'), http = require('http'), os = require('os'), path = require('path');

if (!process.env.GITHUB_ACTIONS && process.env.SCREEN !== 'ok') { console.error('This test takes pictures of your whole screen. Read the top of tools/smoke.js first.'); process.exit(1); }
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
  const s = await until('settings window', () => win('Settings'));
  await until('settings page, open at the AI', () => js(s, `document.querySelectorAll('#service option').length > 0 && !document.getElementById('ai').hidden`));
  await js(s, `(() => { for (const [k, v] of Object.entries(${JSON.stringify(fields)})) { const e = document.getElementById(k); e.value = v; if (k === 'service') e.onchange(); } document.getElementById('save').click(); })()`);
  log('saved:', await until('saving', () => js(s, `!document.getElementById('save').disabled && document.getElementById('note').textContent`)));
};

// Asks again with an answer that suggests everything, and presses every button. Nothing really opens: the addresses are only noted.
let reply = 'It works.';
const closeUp = async name => { // the first picture can be one frame old, so keep the second
  const take = () => until(`a close-up of ${name}`, () => win('Answer').webContents.capturePage().catch(() => null));
  await wait(500); await take(); await wait(300);
  fs.writeFileSync(path.join(out, name + '-close.png'), (await take()).toPNG());
};
const DID = 5; // how many lines this adds to the AI history, besides the answer
const buttons = async () => {
  const opened = [], press = label => js(win('Answer'), `(b => { if (!b) throw new Error('No button ' + ${JSON.stringify(label)}); b.click(); })([...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent === ${JSON.stringify(label)}))`);
  const last = async what => until(what, () => opened.length && opened.pop());
  const told = part => until(`the bubble saying "${part}"`, () => js(win('Answer'), `!document.getElementById('told').hidden && document.getElementById('told').textContent.includes(${JSON.stringify(part)})`));
  const same = (is, want) => { if (is !== want) throw new Error(`Opened ${is} instead of ${want}`); };
  shell.openExternal = async u => { opened.push(u); };
  shell.openPath = async f => { opened.push(f); return ''; };
  app.setPath('downloads', app.getPath('userData'));
  reply = 'Tea sales went up this week, and the shop asks for a reply about next month.\n\n- Green tea sold the most, with 1,200 cups.\n- Black tea was close behind and is still growing.\n- The shop wants to know by Friday whether next month works.\n- A full report is linked at the bottom of the page.\n\nNEXT\nLINK: https://example.com/reports/tea-sales?week=51&view=full\nSEARCH: average tea shop sales in winter\nEMAIL: shop@example.com | Next month | Hello,\\n\\nNext month works for me.\\n\\nThank you\nTABLE: Tea sales\n| Tea | Sold |\n|---|---|\n| Green | 1,200 |\n| =1+1 | 007 |';
  pick('Summarise my screen');
  log('answer with buttons:', await until('the new answer', async () => { const a = await answer('done'); return a.startsWith('Tea') && a; }));
  if (await js(win('Answer'), `document.body.textContent.includes('NEXT')`)) throw new Error('The suggestions show up as text');
  await painted('buttons');
  await closeUp('buttons');
  await press('Search Google');
  same(await last('a search'), 'https://www.google.com/search?q=average%20tea%20shop%20sales%20in%20winter');
  await told('Opened');
  await press('Open link…');
  await painted('buttons-link');
  await closeUp('buttons-link');
  if (opened.length) throw new Error('A link opened before it was checked');
  const type = (name, value) => js(win('Answer'), `(t => { t.value = ${JSON.stringify(value)}; t.oninput(); })(document.querySelector('textarea[name=${name}]'))`);
  await type('url', 'file:///etc/passwd');
  await press('Open');
  await told('not a web address');
  await type('url', 'example.com/fixed');
  await press('Open');
  same(await last('a link'), 'https://example.com/fixed');
  await told('Opened');
  await press('Email them…');
  await painted('buttons-email');
  await closeUp('buttons-email');
  await press('Mail app');
  same(await last('an email'), 'mailto:shop@example.com?subject=Next%20month&body=Hello%2C%0D%0A%0D%0ANext%20month%20works%20for%20me.%0D%0A%0D%0AThank%20you');
  await told('Send it when');
  await press('Excel');
  const file = await last('a spreadsheet');
  log('made', path.basename(file), fs.statSync(file).size, 'bytes');
  await told('Downloads');
  await press('Google Sheets');
  same(await last('a new sheet'), 'https://sheets.new');
  same(await clipboard.readText(), "Tea\tSold\nGreen\t1,200\n'=1+1\t'007");
  await told('+V');
  await painted('buttons-told');
  await closeUp('buttons-told');
  log('every button works');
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
  log('AI help:', await rows('ai', 4 + DID));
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

// Sets reminders the way a person would, makes them due, and answers them.
const reminding = async () => {
  const { rules } = require(path.join(root, 'reminders')), skull = win('Screaming skull clock');
  const item = label => menu.find(i => i.label === 'Reminders').submenu.find(i => i.label?.includes(label));
  const kept = () => JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'reminders.json'), 'utf8'));
  const page = code => js(win('Answer'), code), press = label => page(`[...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent === ${JSON.stringify(label)}).click()`);
  const showing = (state, words) => until(`the bubble as ${state} saying ${words}`, async () => win('Answer')?.isVisible() && page(`document.getElementById('box').className === '${state}' && document.body.innerText.includes(${JSON.stringify(words)})`));
  const due = text => rules.answer(kept().find(r => r.text === text).id, r => ({ ...r, at: Date.now() - 1 }));
  await js(skull, `window.rings = 0; for (const s of Object.values(skull.SOUND)) { const f = s.remind; s.remind = (...a) => { window.rings++; f(...a); }; } 0`);
  const rings = n => until(`${n} little alarms`, async () => await js(skull, 'window.rings') === n);

  item('In 45 minutes…').click();
  await showing('form', 'Every 45 minutes');
  await until('the note field ready for typing', () => page(`document.activeElement.id === 'what'`));
  await page(`document.getElementById('what').value = 'Drink water'; document.querySelector('[name=again][value=yes]').click()`);
  await closeUp('reminder-form');
  await press('Set');
  await showing('note', 'every 45 minutes');
  if (!item('Every 45 min  Drink water')) throw new Error('The menu does not list the reminder');
  item('At a time…').click();
  await showing('form', 'At what time?');
  await page(`document.getElementById('what').value = 'Call the bank'; 0`);
  await press('Set');
  await showing('form', 'Choose a time first.');
  await closeUp('reminder-time');
  await page(`document.getElementById('when').value = '09:00'; 0`);
  await press('Set');
  await showing('note', 'I will remind you');

  due('Drink water');
  await showing('remark', 'Drink water');
  await rings(1);
  await closeUp('reminder-due');
  pick('Summarise my screen'); // an answer pushes it aside, and it comes back afterwards without a second alarm
  await answer('done');
  await wait(1500);
  await answer('done');
  await press('Close');
  await showing('remark', 'Drink water');
  await rings(1);
  await press('Done');
  if (kept().find(r => r.text === 'Drink water').at < Date.now() + 44 * 60e3) throw new Error('It does not repeat');
  due('Call the bank');
  await showing('remark', 'Call the bank');
  await rings(2);
  await press('Done');
  item('Drink water').click();
  await until('no reminders left', () => kept().length === 0);
  win('Answer').hide();
  log('reminders come, wait their turn, repeat and go');
};

// Moves the character from outside, as Windows does when a screen is unplugged, and checks that it still looks towards the mouse.
const gaze = async () => {
  const w = win('Screaming skull clock'), start = w.getBounds(), a = screen.getPrimaryDisplay().workArea, real = screen.getCursorScreenPoint;
  const y = a.y + Math.round(a.height / 2), left = a.x + 10, right = a.x + a.width - start.width - 10;
  const looks = way => until(`looking ${way > 0 ? 'right' : 'left'} at the mouse`, async () => Math.sign(await js(w, 'skull.st.gy')) === way);
  try {
    screen.getCursorScreenPoint = () => ({ x: a.x + Math.round(a.width / 2), y });
    for (const [x, way] of [[right, -1], [left, 1], [right, -1]]) { w.setBounds({ ...start, x }); await looks(way); }
    log('looks towards the mouse after being moved');
  } finally { screen.getCursorScreenPoint = real; w.setBounds(start); }
};

// Changes things in the settings window, and checks that the character follows and that a change in the menu shows there.
const settings = async () => {
  const c = win('Screaming skull clock'), prefs = () => js(c, 'skull.prefs()');
  pick('Settings…');
  const s = await until('settings window', () => win('Settings'));
  await until('settings page, open at the character', () => js(s, `document.querySelectorAll('#who img').length === 4 && [...document.images].every(i => i.naturalWidth) && !document.getElementById('character').hidden`));
  await wait(300);
  await s.webContents.capturePage(); await wait(200);
  fs.writeFileSync(path.join(out, 'settings.png'), (await s.webContents.capturePage()).toPNG());
  const click = sel => js(s, `document.querySelector(${JSON.stringify(sel)}).click()`);
  for (const who of ['robot', 'dog', 'alien', 'skull']) {
    const t = Date.now();
    await click(`#who input[value=${who}]`);
    await until(`the ${who}, ready-made`, () => js(c, `skull.current() === skull.AV.${who}.name && !!skull.AV.${who}.made`), 5000);
    log(who, 'after', Date.now() - t, 'ms');
  }
  for (const [name, value] of [['smooth', 'best'], ['smooth', 'light'], ['digit', 'plain']]) { await click(`#${name} input[value=${value}]`); await until(`${name} ${value}`, async () => (await prefs())[name] === value); }
  await until('the light shapes', () => js(c, 'skull.AV.skull.light && skull.level() === 2'));
  await wait(300);
  await c.webContents.capturePage(); await wait(300);
  fs.writeFileSync(path.join(out, 'light-plain.png'), (await c.webContents.capturePage()).toPNG());
  await js(s, `(e => { e.value = '15'; e.onchange(); })(document.getElementById('every'))`);
  await until('every 15 minutes', async () => (await prefs()).every === '15');
  menu.find(i => i.label === 'Scream').submenu.find(i => i.label === 'every hour').click();
  await until('a change in the menu showing in the window', () => js(s, `document.getElementById('every').value === '60'`));
  for (const name of ['smooth', 'digit']) await click(`#${name} input[value=auto]`);
  await until('automatic again', async () => { const p = await prefs(); return p.smooth === 'auto' && p.digit === 'auto'; });
  s.close();
  await until('settings closed', () => !win('Settings'));
  log('settings change the character and follow the menu');
};

// The face follows what happens: it thinks, talks, gets cross, and is sleepy at night.
const moods = async () => {
  const c = win('Screaming skull clock'), held = k => js(c, `skull.held.${k}`);
  await js(c, `skull.late(false); skull.think(true); 0`);
  await until('thinking', async () => await held('nod') < -.08 && await js(c, 'skull.st.busy === 1'));
  await js(c, `skull.think(false); skull.talk(80); 0`);
  await until('talking', () => js(c, 'skull.st.busy === 0 && skull.st.talk[1] > performance.now() / 1000 + 1'));
  await js(c, `skull.hush(); skull.feel('pleased', 2); 0`);
  await until('pleased', async () => await held('low') > .8);
  await until('calm', async () => Math.abs(await held('low')) < .02);
  await js(c, `skull.st.angry = 4; 0`);
  await until('cross', async () => await held('slant') > .5);
  await until('over it', async () => Math.abs(await held('slant')) < .05);
  await js(c, `skull.late(true); 0`);
  await until('sleepy', async () => await held('up') > .7);
  const [x, y] = await js(c, `[document.getElementById('c').clientWidth / 2, document.getElementById('c').clientHeight * .3]`);
  await js(c, `skull.poke('bone', ${x}, ${y}); 0`);
  await until('surprised when woken up', async () => await held('gape') > .5 && await held('wide') < .6);
  await js(c, `skull.late(false); skull.joke(20); 0`);
  await until('laughing after its joke', async () => await held('ha') > .8);
  await until('done laughing', async () => await held('ha') < .02);
  await js(c, `skull.feel('sad', 1.5); 0`);
  await until('sad', async () => await held('curl') < -.8);
  await js(c, `{ const p = document.getElementById('c'), go = (type, x) => p.dispatchEvent(new PointerEvent(type, { screenX: x, screenY: 300, button: 0, pointerId: 1 })); p.setPointerCapture = () => {}; go('pointerdown', 300); for (let i = 0; i < 24; i++) go('pointermove', 300 + (i % 2 ? 60 : 0)); go('pointermove', 300); go('pointerup', 300); } 0`);
  await until('dizzy after being shaken', async () => await held('reel') > .8);
  await until('over that too', async () => await held('reel') < .02);
  await js(c, `skull.late(false); 0`);
  const blink = await js(c, 'skull.st.wink');
  await until('a blink', () => js(c, `skull.st.wink !== ${blink}`));
  await js(c, `skull.late(null); 0`);
  require(path.join(root, 'journal')).clear('touch'); // the tap on its head is in the history, and the next check counts the lines there
  log('the face follows what happens');
};

// The graphics driver restarts: the character has to come back by itself.
const recover = async () => {
  const c = win('Screaming skull clock');
  await js(c, `{ const x = document.getElementById('c').getContext('webgl2').getExtension('WEBGL_lose_context'); window.old = true; x.loseContext(); setTimeout(() => x.restoreContext(), 300); } 0`);
  await until('the character after a graphics restart', () => js(c, '!window.old && skull.ready()').catch(() => false));
  log('comes back after a graphics restart');
};

// Pretends that the screen is two smaller ones, and checks the menu entry that moves the character between them.
const hop = async () => {
  const w = win('Screaming skull clock'), start = w.getBounds(), a = screen.getPrimaryDisplay().workArea, real = screen.getAllDisplays, half = Math.floor(a.width / 2);
  const entry = () => menu.find(i => i.label === 'Move to the other screen');
  const on = async side => {
    await until(`the character on the ${side ? 'right' : 'left'} screen, at its own size`, () => { const b = w.getBounds(); return (b.x + b.width / 2 > a.x + half) === !!side && Math.abs(b.width - start.width) < 2 && Math.abs(b.height - start.height) < 2; }); // a scaled screen can round by one
    await until('the new place being remembered', async () => { const p = await js(w, `JSON.parse(localStorage.getItem('skull.pos'))`), b = w.getBounds(); return p?.x === b.x && p.y === b.y; });
  };
  try {
    if (real.call(screen).length === 1 && entry()) throw new Error('It offers another screen, but there is only one');
    screen.getAllDisplays = () => [0, 1].map(i => ({ workArea: { ...a, x: a.x + i * half, width: half } }));
    w.setBounds({ ...start, x: a.x + a.width - start.width - 10 });
    await until('the menu entry for the other screen', entry);
    await wait(300);
    for (const side of [0, 1]) { entry().click(); await on(side); }
    log('moves between screens and remembers it');
  } finally { screen.getAllDisplays = real; w.setBounds(start); }
};

require(path.join(root, 'main'));
app.whenReady().then(async () => {
  const srv = http.createServer((q, r) => q.resume().on('end', () => r.end(JSON.stringify({ choices: [{ message: { content: reply } }] }))));
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  await until('the character', () => win('Screaming skull clock')?.isVisible());
  await wait(4000);
  await gaze();
  await hop();
  await settings();
  await recover();
  pick('Summarise my screen');
  await setUp({ service: 'claude', key: 'not-a-real-key' });
  pick('Summarise my screen');
  log('claude with a wrong key:', await answer('error'));
  await painted('error');
  await setUp({ service: 'local', base: `http://localhost:${srv.address().port}/v1`, model: 'pretend' });
  pick('Summarise my screen');
  log('local:', await answer('done'));
  await painted('answer');
  win('Settings').close();
  win('Answer').close();
  await wait(500);
  pick('Summarise my screen');
  log('again, with the other windows closed:', await answer('done'));
  await painted('again');
  await buttons();
  await nosy();
  await moods(); // after the nosy question: it speaks then, and stays awake for 20 seconds after speaking
  await saving();
  await reminding();
  desktopCapturer.getSources = () => new Promise(() => {}); // a computer where taking the picture never finishes
  pick('Summarise my screen');
  log('picture stuck, at first:', await answer('busy'));
  log('picture stuck, in the end:', await answer('error'));
  log('diary:', fs.readFileSync(path.join(app.getPath('userData'), 'helper-log.txt'), 'utf8').trim().replace(/\S+Z /g, '').split('\n').join(' > '));
  done(0);
}).catch(async e => { log('FAILED', e.message); await shot('failed').catch(() => {}); done(1); });
