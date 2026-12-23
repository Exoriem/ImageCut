// Generuje build/icon.ico i build/icon.png, renderując src/img/logo*.svg w ukrytym oknie Electron.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const SIZES = [256, 128, 64, 48, 32, 24, 16];
const svg = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(__dirname, '..', 'src', 'img', n)).toString('base64');
// najmniejsze rozmiary mają własny, uproszczony rysunek
const draw = `(async () => {
  const load = async u => { const i = new Image(); i.src = u; await i.decode(); return i; };
  const big = await load('${svg('logo.svg')}'), small = await load('${svg('logo-small.svg')}');
  const out = [];
  for (const s of ${JSON.stringify(SIZES)}) {
    const c = document.createElement('canvas'); c.width = c.height = s;
    c.getContext('2d').drawImage(s <= 24 ? small : big, 0, 0, s, s);
    const b = await new Promise(res => c.toBlob(res, 'image/png'));
    out.push(Array.from(new Uint8Array(await b.arrayBuffer())));
  }
  return out;
})()`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false });
  await w.loadURL('data:text/html,<html><body></body></html>');
  const pngs = (await w.webContents.executeJavaScript(draw)).map(a => Buffer.from(a));
  const sizes = SIZES;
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
