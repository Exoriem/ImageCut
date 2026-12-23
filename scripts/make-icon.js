// Generuje build/icon.ico i build/icon.png, rysując logo na canvasie w ukrytym oknie Electron.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const draw = `(async () => {
  const sizes = [256, 128, 64, 48, 32, 16];
  const out = [];
  for (const s of sizes) {
    const c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d');
    const r = s * 0.22;
    g.beginPath(); g.roundRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92, r);
    const grd = g.createConicGradient(Math.PI * 1.17, s / 2, s / 2);
    ['#ff5f6d', '#ffc371', '#47e5bc', '#4c8dff', '#a66cff', '#ff5f6d'].forEach((col, i, a) => grd.addColorStop(i / (a.length - 1), col));
    g.fillStyle = grd; g.fill();
    g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4);
    const q = s * 0.3;
    g.beginPath(); g.roundRect(-q / 2, -q / 2, q, q, s * 0.05);
    g.fillStyle = '#1d1f23'; g.fill();
    g.restore();
    const b = await new Promise(res => c.toBlob(res, 'image/png'));
    out.push(Array.from(new Uint8Array(await b.arrayBuffer())));
  }
  return out;
})()`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false });
  await w.loadURL('data:text/html,<html><body></body></html>');
  const pngs = (await w.webContents.executeJavaScript(draw)).map(a => Buffer.from(a));
  const sizes = [256, 128, 64, 48, 32, 16];
  const head = 6 + 16 * sizes.length;
  const total = head + pngs.reduce((a, p) => a + p.length, 0);
  const buf = Buffer.alloc(total);
  buf.writeUInt16LE(0, 0); buf.writeUInt16LE(1, 2); buf.writeUInt16LE(sizes.length, 4);
  let off = head;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    buf[e] = s >= 256 ? 0 : s; buf[e + 1] = s >= 256 ? 0 : s;
    buf.writeUInt16LE(1, e + 4); buf.writeUInt16LE(32, e + 6);
    buf.writeUInt32LE(pngs[i].length, e + 8); buf.writeUInt32LE(off, e + 12);
    pngs[i].copy(buf, off); off += pngs[i].length;
  });
  const dir = path.join(__dirname, '..', 'build');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'icon.ico'), buf);
  fs.writeFileSync(path.join(dir, 'icon.png'), pngs[0]);
  console.log('Icon written:', path.join(dir, 'icon.ico'));
  app.quit();
});
