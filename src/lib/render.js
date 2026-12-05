// Drives Edge (or Chrome) to draw the cover image and encode the MP4 and GIF.
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const styles = require('./styles');

const RENDERER = path.join(__dirname, '..', 'renderer');

async function launch(cfg, headless) {
  const { chromium } = require('playwright-core');
  const custom = process.env.FLOWCLIP_BROWSER || (cfg.browser && cfg.browser.path);
  const attempts = custom ? [{ executablePath: custom }] : [{ channel: 'msedge' }, { channel: 'chrome' }];
  const errors = [];
  for (const a of attempts) {
    try { return { browser: await chromium.launch({ ...a, headless }), used: a.channel || a.executablePath }; }
    catch (e) { errors.push(`${a.channel || a.executablePath}: ${String(e.message).split('\n')[0]}`); }
  }
  throw new Error('Could not start Microsoft Edge or Google Chrome.\n  ' + errors.join('\n  ') +
    '\n  Set "browser.path" in config.json to the full path of msedge.exe or chrome.exe.');
}

async function withPage(cfg, headless, fn) {
  const { browser, used } = await launch(cfg, headless);
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(RENDERER, 'index.html')).href);
    await page.waitForFunction(() => window.FLOWCLIP && window.Mp4Muxer && window.gifenc);
    return await fn(page, used);
  } finally { await browser.close(); }
}

function toModel(m, cfg) {
  const v = cfg.video || {};
  return styles.forRenderer({ ...m, stepMs: m.stepMs || v.stepMs || 1100 }); // style, theme and font are already resolved
}

// Loads the font (if any), then lays out the flow.
async function loadInPage(page, model, cfg) {
  const data = toModel(model, cfg);
  const fontOk = await page.evaluate(m => window.FLOWCLIP.useFont(m), data);
  const info = await page.evaluate(m => window.FLOWCLIP.load(m), data);
  return { ...info, fontOk };
}

// Layout check + PNG cover, used for the confirm step.
async function still(cfg, model, outPng) {
  return withPage(cfg, true, async (page, used) => {
    const info = await loadInPage(page, model, cfg);
    const dataUrl = await page.evaluate(() => window.FLOWCLIP.cover());
    fs.writeFileSync(outPng, Buffer.from(dataUrl.split(',')[1], 'base64'));
    return { ...info, browser: used };
  });
}

const LINKEDIN_GIF_MB = 5;

function formatOf(cfg, override) {
  const f = String(override || (cfg.video && cfg.video.format) || 'both').toLowerCase();
  if (!['mp4', 'gif', 'both', 'png'].includes(f)) throw new Error(`Unknown video format "${f}". Use mp4, gif, both or png (config.json: video.format).`);
  return { mp4: f === 'mp4' || f === 'both', gif: f === 'gif' || f === 'both', name: f };
}
// The pipeline layout has no MP4: it makes a GIF, or the image only.
function formatFor(cfg, model, override) {
  const want = formatOf(cfg, override);
  return model.layout === 'pipeline' && want.mp4 ? formatOf(cfg, 'gif') : want;
}

// Makes video.mp4 and/or video.gif in one browser session.
// Returns { mp4?, gif?, mp4Error?, notes[], browser, headless }.
async function video(cfg, model, dir, log = () => {}, formatOverride) {
  const v = cfg.video || {}, want = formatFor(cfg, model, formatOverride);
  const mp4Opts = { fps: v.fps || 30, bitrate: v.bitrate || 8000000 };
  const gifFps = v.gifFps || 15, gifWidth = v.gifWidth || 1080;
  const maxMB = v.gifMaxMB || LINKEDIN_GIF_MB;

  const run = (headless, doMp4, doGif) => withPage(cfg, headless, async (page, used) => {
    await loadInPage(page, model, cfg);
    const res = { browser: used, headless, notes: [] };
    if (doMp4) {
      const r = await page.evaluate(o => window.FLOWCLIP.encode(o), mp4Opts);
      const file = path.join(dir, 'video.mp4');
      fs.writeFileSync(file, Buffer.from(r.b64, 'base64'));
      res.mp4 = { file, frames: r.frames, ms: r.ms, encoder: r.encoder, bytes: r.bytes };
    }
    if (doGif) {
      let r = await page.evaluate(o => window.FLOWCLIP.encodeGif(o), { fps: gifFps, width: gifWidth });
      if (r.bytes > maxMB * 1048576 && r.width > 720) {
        res.notes.push(`GIF was ${(r.bytes / 1048576).toFixed(1)} MB at ${r.width}x${r.height}; made it smaller (720 wide) to stay under ${maxMB} MB.`);
        r = await page.evaluate(o => window.FLOWCLIP.encodeGif(o), { fps: gifFps, width: 720 });
      }
      if (r.bytes > maxMB * 1048576) res.notes.push(`GIF is ${(r.bytes / 1048576).toFixed(1)} MB, over LinkedIn's ${maxMB} MB limit. Try fewer items or a shorter step time.`);
      const file = path.join(dir, 'video.gif');
      fs.writeFileSync(file, Buffer.from(r.b64, 'base64'));
      res.gif = { file, frames: r.frames, ms: r.ms, bytes: r.bytes, width: r.width, height: r.height };
    }
    return res;
  });

  try { return await run(true, want.mp4, want.gif); }
  catch (e) {
    log(`Background encoding failed (${String(e.message).split('\n')[0]}). Retrying with a visible browser window...`);
    try { return await run(false, want.mp4, want.gif); }
    catch (e2) {
      if (!(want.mp4 && want.gif)) throw e2;
      const mp4Error = String(e2.message).split('\n')[0];
      log(`MP4 could not be made on this PC (${mp4Error}). Making the GIF only...`);
      const res = await run(true, false, true);
      return { ...res, mp4Error };
    }
  }
}

// A standalone HTML file that loops the animation, for a quick look in any browser.
function previewHtml(cfg, model, outHtml) {
  const html = fs.readFileSync(path.join(RENDERER, 'index.html'), 'utf8');
  const muxer = ''; // not needed for preview
  const engine = fs.readFileSync(path.join(RENDERER, 'engine.js'), 'utf8');
  const data = JSON.stringify(toModel(model, cfg)).replace(/</g, '\\u003c');
  const out = html
    .replace('<script src="vendor/mp4-muxer.js"></script>', muxer)
    .replace('<script src="vendor/gifenc.js"></script>', '')
    .replace('<script src="engine.js"></script>', () => `<script>${engine}</script>`)
    .replace('<!-- PLAY_SLOT -->', () => `<script>(async d => { await window.FLOWCLIP.useFont(d); window.FLOWCLIP.load(d); window.FLOWCLIP.play(); })(${data});</script>`);
  fs.writeFileSync(outHtml, out);
}

module.exports = { still, video, previewHtml, formatOf, formatFor };
