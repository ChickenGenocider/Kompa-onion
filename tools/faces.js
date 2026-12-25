// Makes the small pictures of the characters that the settings window shows. Run it again after changing how one looks.
// Run: npx electron tools/faces.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'faces-')));
const out = path.join(__dirname, '..', 'faces');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 640, height: 845, show: false, useContentSize: true, webPreferences: { offscreen: true } });
  await w.loadFile(path.join(__dirname, '..', 'skull.html'));
  const js = c => w.webContents.executeJavaScript(c);
  await js(`skull.halt(); skull.setMini(true); document.documentElement.classList.add('mini'); 0`);
  fs.mkdirSync(out, { recursive: true });
  for (const who of await js('Object.keys(skull.AV)')) {
    // trim the empty edges, then fit it in a square with a see-through background
    const url = await js(`(async () => {
      skull.avatar('${who}');
      while (skull.current() !== skull.AV['${who}'].name) await new Promise(r => setTimeout(r, 50));
      await new Promise(r => setTimeout(r, 1500));
      Object.assign(skull.st, { yaw: 0, pitch: 0, gy: 0, gp: 0, roll: 0 });
      skull.pose({}); // not sleepy, however late it is
      skull.render(1);
      const c = document.getElementById('c'), a = document.createElement('canvas'), b = document.createElement('canvas');
      a.width = c.width; a.height = c.height; b.width = b.height = 192;
      const x = a.getContext('2d'); x.drawImage(c, 0, 0);
      const p = x.getImageData(0, 0, a.width, a.height).data;
      let l = a.width, r = 0, t = a.height, m = 0;
      for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 200) { const q = i / 4 % a.width, y = Math.floor(i / 4 / a.width); l = Math.min(l, q); r = Math.max(r, q); t = Math.min(t, y); m = Math.max(m, y); }
      const w = r - l, h = m - t, k = 184 / Math.max(w, h), y = b.getContext('2d');
      y.imageSmoothingQuality = 'high';
      y.drawImage(a, l, t, w, h, 96 - w * k / 2, 96 - h * k / 2, w * k, h * k);
      return b.toDataURL();
    })()`);
    fs.writeFileSync(path.join(out, `${who}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(`Made faces/${who}.png`);
  }
  app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });
