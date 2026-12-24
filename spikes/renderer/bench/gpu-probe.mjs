// Prints the WebGL renderer string and the rAF cadence for a given launch configuration.
// Usage: node bench/gpu-probe.mjs [--headed] [--flags="--use-angle=metal --enable-gpu"]
import { chromium } from 'playwright';

const headed = process.argv.includes('--headed');
const flagArg = process.argv.find((a) => a.startsWith('--flags='));
const args = flagArg ? flagArg.slice('--flags='.length).split(/\s+/).filter(Boolean) : [];

const browser = await chromium.launch({ channel: 'chrome', headless: !headed, args });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto('about:blank');
const info = await page.evaluate(async () => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
  const deltas = [];
  await new Promise((res) => {
    let last = 0;
    let n = 0;
    const tick = (ts) => {
      if (last) deltas.push(ts - last);
      last = ts;
      if (++n < 121) requestAnimationFrame(tick);
      else res();
    };
    requestAnimationFrame(tick);
  });
  deltas.sort((a, b) => a - b);
  return {
    webgl2: !!gl,
    vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : null,
    renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
    dpr: window.devicePixelRatio,
    inner: [window.innerWidth, window.innerHeight],
    rafMedianMs: deltas[Math.floor(deltas.length / 2)],
    ua: navigator.userAgent,
    hasPerfMemory: !!performance.memory,
  };
});
console.log(JSON.stringify({ headed, args, browserVersion: browser.version(), ...info }, null, 2));
await browser.close();
