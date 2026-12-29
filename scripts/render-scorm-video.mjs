// Regenerates the silent demo video for SCORM course 10 from scorm-courses/10-interactive-video/scene.js.
// Needs: Playwright with Chromium, and ffmpeg (with libx264 and libvpx-vp9) on the PATH. Run: node scripts/render-scorm-video.mjs
import { mkdtempSync, rmSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const dir = resolve('scorm-courses/10-interactive-video');
const out = join(dir, 'media');
const FPS = 10;
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'scorm-video-'));
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.setContent('<body style="margin:0"><svg id="s" width="640" height="360"></svg></body>');
  await page.addScriptTag({ content: readFileSync(join(dir, 'scene.js'), 'utf8') });
  const total = await page.evaluate(() => window.Scene.DURATION);
  const frames = Math.round(total * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate((t) => window.Scene.render(document.getElementById('s'), t), i / FPS);
    await page.screenshot({ path: join(tmp, `f${String(i).padStart(5, '0')}.png`) });
  }
  const input = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(tmp, 'f%05d.png'), '-an'];
  execFileSync('ffmpeg', [...input, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart', join(out, 'handover.mp4')]);
  execFileSync('ffmpeg', [...input, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', join(out, 'handover.webm')]);
  console.log(`Rendered ${frames} frames (${total}s) to ${out}`);
} catch (e) {
  console.error('Video render failed (needs Playwright with Chromium, and ffmpeg with libx264 and libvpx-vp9):', e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
