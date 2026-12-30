// Records the final clip:   node src/step17_record.mjs      (the dev server must be running: npm run dev)
// Result: screenshots/threejs_final.mp4 and the single frames in screenshots/final_frames/
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const frames = parseInt(process.argv[2] || '125');
const base = process.env.SHOT_BASE || 'http://127.0.0.1:5173';
const out = process.env.CLIP_OUT || 'screenshots';
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
fs.mkdirSync(`${out}/final_frames`, { recursive: true });
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--ignore-gpu-blocklist'],
  protocolTimeout: 0 });              // no time limit: a slow laptop may need several minutes
try {
  const page = await browser.newPage(), parts = [], t0 = Date.now();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('error:', m.text().slice(0, 400)));
  await page.exposeFunction('saveFrame', (i, data) => {
    fs.writeFileSync(`${out}/final_frames/frame_${String(i).padStart(4, '0')}.jpg`, Buffer.from(data, 'base64'));
    if (i === 1) console.log(`first frame after ${((Date.now() - t0) / 1000).toFixed(1)} s (loading included)`);
    if (i % 25 === 0) console.log(`frame ${i} / ${frames}`);
  });
  await page.exposeFunction('saveClip', (data) => { parts.push(Buffer.from(data, 'base64')); });
  await page.goto(`${base}/?record=1&frames=${frames}`);
  await page.waitForFunction(() => window.__recorded, { timeout: 30 * 60000, polling: 500 });
  const info = await page.evaluate(() => window.__recorded);
  if (info.error) throw new Error(info.error);
  fs.writeFileSync(`${out}/threejs_final.mp4`, Buffer.concat(parts));
  console.log(`saved ${out}/threejs_final.mp4 (${(Buffer.concat(parts).length / 1e6).toFixed(1)} MB, ${info.frames} frames)`);
  console.log(`recording: ${info.seconds.toFixed(1)} s, first frame ${info.first.toFixed(1)} s, then ${info.perFrame.toFixed(2)} s per frame; with loading ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log('colour', JSON.stringify(info.colour));
} finally { await browser.close(); }
