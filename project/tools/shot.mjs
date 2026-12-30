// Takes the before/after picture for one step:   npm run shot -- 3
// Needs the dev server running (npm run dev) and Google Chrome installed.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const step = parseInt(process.argv[2] || '1');
const frame = process.argv[3] || '60';
const base = process.env.SHOT_BASE || 'http://127.0.0.1:5173';
const url = `${base}/compare.html?step=${step}&frame=${frame}`;
const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
].find((p) => fs.existsSync(p));

fs.mkdirSync('screenshots', { recursive: true });
const browser = await puppeteer.launch({ executablePath: chrome, headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1930, height: 580 });
await page.goto(url);
await page.waitForFunction(() => [...document.querySelectorAll('iframe')]
  .every((f) => f.contentWindow && f.contentWindow.__done === true), { timeout: 180000 });
const out = `screenshots/step${String(step).padStart(2, '0')}_compare.png`;
await page.screenshot({ path: out });
await browser.close();
console.log('saved', out);
