#!/usr/bin/env node
// flowclip: turn what you learned into an animated LinkedIn video.
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync, spawn } = require('child_process');
const { parse } = require('./lib/parse');
const { validate } = require('./lib/validate');
const { preview, report, c } = require('./lib/preview');
const { generate } = require('./lib/ai');
const render = require('./lib/render');
const { caption } = require('./lib/caption');
const split = require('./lib/split');
const styles = require('./lib/styles');
const gallery = require('./lib/gallery');
const { homeScreen } = require('./lib/home');
const paths = require('./lib/paths');

const { ROOT, OUT } = paths;
const VERSION = '1.3.0';

function loadConfig() {
  const p = paths.CONFIG;
  fs.mkdirSync(paths.DATA, { recursive: true });
  fs.mkdirSync(paths.USER_FONTS, { recursive: true });
  // First run: create the private config from the template (config.json is git-ignored).
  if (!fs.existsSync(p)) fs.copyFileSync(path.join(ROOT, 'config.example.json'), p, fs.constants.COPYFILE_EXCL);
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); }
  catch (e) { throw new Error(`config.json could not be read (${e.message}). File: ${p}`); }
}

// ---------- terminal helpers ----------
// Every input line goes into a queue, so pasted or piped lines are never lost between questions.
let rl, closed = false;
const queue = [], waiters = [];
function ui() {
  if (!rl) {
    rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    rl.on('line', l => { const w = waiters.shift(); if (w) w(l); else queue.push(l); });
    rl.on('close', () => { closed = true; while (waiters.length) waiters.shift()(null); });
  }
  return rl;
}
function nextLine() {
  ui();
  if (queue.length) return Promise.resolve(queue.shift());
  if (closed) return Promise.resolve(null);
  return new Promise(res => waiters.push(res));
}
async function ask(q) {
  process.stdout.write(q);
  const l = await nextLine();
  if (l === null) { process.stdout.write('\n'); return 'q'; }    // input ended: behave like Quit
  if (!process.stdin.isTTY) process.stdout.write(l + '\n');
  return l.trim();
}
async function readUntilEnd() {
  const lines = [];
  for (;;) {
    const l = await nextLine();
    if (l === null || l.trim().toUpperCase() === 'END') break;
    // A copied block often has no newline at the end, so typing END joins the last line ("...APPROVEDEND").
    // If nothing else arrives right after such a line, it was the user finishing: drop the END and stop.
    const glued = l.match(/^(.*\S)END\s*$/);
    if (glued) {
      await new Promise(r => setTimeout(r, 400));
      if (!queue.length) { lines.push(glued[1]); say(c.grey('  (Finished. Removed "END" from the end of the last line.)')); break; }
    }
    lines.push(l);
  }
  return lines.join('\n');
}
const say = (...a) => console.log(...a);
function openPath(p) {
  if (process.env.FLOWCLIP_NO_OPEN) return;
  try {
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '""', p], { detached: true, stdio: 'ignore', windowsVerbatimArguments: false }).unref();
    else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [p], { detached: true, stdio: 'ignore' }).unref();
  } catch { /* opening is a convenience only */ }
}
function editFile(p) {
  if (process.platform === 'win32') spawnSync('notepad.exe', [p], { stdio: 'ignore' });
  else spawnSync(process.env.EDITOR || 'nano', [p], { stdio: 'inherit' });
}
const slugify = s => (s || 'flow').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'flow';
function stamp() { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}`; }

function withBranding(m, cfg) {
  const b = cfg.branding || {};
  return { ...m, credit: m.credit && m.credit !== 'Your Name' ? m.credit : (b.credit || m.credit),
           creditNote: m.creditNote || b.creditNote || '' };
}

// Parsed flow + branding + style, mode and font. "over" holds menu picks or command-line options.
function buildModel(text, cfg, over) {
  const { model, notes } = styles.resolve(withBranding(parse(text), cfg), cfg, over);
  const checks = validate(model);
  checks.warnings.push(...notes);
  return { model, checks };
}
const styleUi = () => ({ say, ask, c, openPath });

// ---------- the review → still → video pipeline ----------
async function pipeline(cfg, state) {
  // state: { text, source: 'ai'|'file', concept, layout, dir }
  for (;;) {
    let model, checks;
    state.over = state.over || {};
    try { ({ model, checks } = buildModel(state.text, cfg, state.over)); }
    catch (e) { model = null; checks = { errors: [`Could not read the flow: ${e.message}`], warnings: [] }; }
    if (!state.dir) state.dir = newOutDir(model && model.title);
    fs.mkdirSync(state.dir, { recursive: true });
    const flowFile = path.join(state.dir, 'flow.md');
    fs.writeFileSync(flowFile, state.text);

    say('');
    if (model) say(preview(model));
    if (checks.errors.length || checks.warnings.length) say(report(checks));
    const canRegen = state.source === 'ai';
    const ok = !checks.errors.length;
    const sp = ok && model && model.layout !== 'pipeline' && !model.part && model.items.length > split.DEFAULT_SIZE ? split.plan(model.items.length) : null;
    say('');
    if (sp) say(`  ${c.bold('[S]')} split into ${sp.length} videos (${sp.map(r => `${String(r.from + model.numberFrom).padStart(2, '0')}-${String(r.to + model.numberFrom).padStart(2, '0')}`).join(', ')}; you can change the size)`);
    say(`  ${ok ? c.bold('[Enter]') + ' looks right, show me the picture   ' : ''}${c.bold('[E]')} edit in ${process.platform === 'win32' ? 'Notepad' : 'your editor'}   ${canRegen ? c.bold('[R]') + ' ask the AI to change it   ' : ''}${c.bold('[Q]')} quit`);
    const a = (await ask('  > ')).toLowerCase();
    if (a === 'q') return say(`  Saved your flow in ${flowFile}`);
    if (a === 'e') { say(`  Opening ${flowFile}. Save and close the editor to continue.`); editFile(flowFile); state.text = fs.readFileSync(flowFile, 'utf8'); continue; }
    if (a === 's' && model && model.layout !== 'pipeline' && !model.part && ok) { if (await splitFlow(cfg, state)) return; continue; }
    if (a === 'r' && canRegen) {
      const fb = await ask('  What should change? ');
      say('  Asking the AI...');
      try { state.text = await generate(cfg, state.concept, state.layout, state.text, fb || 'Make it clearer and shorter.'); }
      catch (e) { say(c.red('  AI request failed: ' + e.message)); }
      continue;
    }
    if (!ok) { say(c.red('  Fix the errors above first (press E to edit).')); continue; }

    // Picture preview
    const png = path.join(state.dir, 'cover.png'), html = path.join(state.dir, 'preview.html');
    const draw = async () => {
      model = buildModel(state.text, cfg, state.over).model;
      say('  Drawing the final frame...');
      const info = await render.still(cfg, model, png);
      if (!info.fontOk) {
        say(c.red(`  "${model.font}" could not be used as a font. Using the default font.`));
        state.over.font = '';
        if (styles.readState().font === model.font) styles.saveState({ font: '' });
        model = { ...model, font: '' };
      }
      render.previewHtml(cfg, model, html);
      say(`  ${c.green('✔')} Picture saved: ${png}   (${model.layout === 'pipeline' ? 'GIF' : 'video'} ≈ ${info.duration}s, using ${info.browser})`);
      say(c.grey(`    style: ${model.style} ${model.theme}   font: ${model.font || 'default'}`));
      if (info.warnings.length) say(report({ errors: [], warnings: info.warnings }));
      openPath(png);
      return info.fontOk;
    };
    try { await draw(); }
    catch (e) { say(c.red('  ' + e.message)); return; }
    for (;;) {
      const gifOnly = model.layout === 'pipeline';
      const def = render.formatFor(cfg, model).name;
      const enter = def === 'both' ? 'MP4 + GIF' : def === 'png' ? 'image only (default)' : def.toUpperCase() + ' (default)';
      say(gifOnly ? `\n  ${c.bold('[Enter]')} make ${def === 'png' ? 'image only (default)' : 'the GIF'}   ${c.bold('[G]')} GIF   ${c.bold('[I]')} image only (PNG)   ${c.grey('(this layout has no MP4)')}`
        : `\n  ${c.bold('[Enter]')} make ${enter}   ${c.bold('[M]')} MP4 only   ${c.bold('[G]')} GIF only   ${c.bold('[I]')} image only (PNG)`);
      say(`  ${c.bold('[T]')} change style   ${c.bold('[F]')} change font`);
      say(`  ${c.bold('[P]')} play the animation in the browser   ${c.bold('[E]')} edit   ${c.bold('[Q]')} quit`);
      const b = (await ask('  > ')).toLowerCase();
      if (b === 'p') { openPath(html); continue; }
      if (b === 'q') return say(`  Your files are in ${state.dir}`);
      if (b === 'e') { editFile(flowFile); state.text = fs.readFileSync(flowFile, 'utf8'); break; }
      if (b === 't' || b === 'f') {
        for (;;) {
          const pick = b === 't' ? await gallery.chooseStyle(cfg, styleUi(), model) : await gallery.chooseFont(styleUi(), model);
          if (!pick) break;
          Object.assign(state.over, pick);
          try { if (await draw() || b === 't') break; } // a font that can't be loaded: show the font list again
          catch (e) { say(c.red('  ' + e.message)); break; }
        }
        continue;
      }
      if (b === 'm' && !gifOnly) return makeVideo(cfg, model, state.dir, 'mp4');
      if (b === 'g') return makeVideo(cfg, model, state.dir, 'gif');
      if (b === 'i') return makeVideo(cfg, model, state.dir, 'png');
      if (b !== '') { say(c.yellow(`  Press Enter, ${gifOnly ? '' : 'M, '}G, I, T, F, P, E or Q.`)); continue; }
      return makeVideo(cfg, model, state.dir);
    }
  }
}

// A new folder per run; a second run in the same minute gets "-2", "-3", ... instead of mixing files.
function newOutDir(title) {
  const base = path.join(OUT, `${stamp()}_${slugify(title)}`);
  let dir = base, k = 2;
  while (fs.existsSync(dir)) dir = `${base}-${k++}`;
  return dir;
}
async function makeVideo(cfg, model, dir, format, opts = {}) {
  const cap = path.join(dir, 'caption.txt');
  const want = render.formatFor(cfg, model, format);
  if (want.name === 'png') { // cover.png is already drawn; only the caption is left
    const r = { png: path.join(dir, 'cover.png'), notes: [] };
    fs.writeFileSync(cap, caption(model, cfg));
    say(`  ${c.green('✔')} Image saved: ${r.png}`);
    say(`  ${c.green('✔')} Caption saved: ${cap}`);
    if (!opts.quiet) { say(''); postingTips(r); openPath(dir); }
    return r;
  }
  say(`  Making the ${want.name === 'both' ? 'MP4 and GIF' : want.name.toUpperCase()} (usually under a minute)...`);
  const r = await render.video(cfg, model, dir, m => say(c.yellow('  ' + m)), format);
  fs.writeFileSync(cap, caption(model, cfg));
  const mb = b => (b / 1048576).toFixed(1) + ' MB';
  if (r.mp4) {
    say(`  ${c.green('✔')} Video saved: ${r.mp4.file}`);
    say(c.grey(`    ${r.mp4.frames} frames, ${mb(r.mp4.bytes)}, encoded in ${(r.mp4.ms / 1000).toFixed(1)}s by ${r.browser}${r.mp4.encoder === 'prefer-software' ? ' (software encoder)' : ''}`));
  }
  if (r.mp4Error) say(c.yellow(`  ! No MP4 this time: ${r.mp4Error}`));
  if (r.gif) {
    say(`  ${c.green('✔')} GIF saved: ${r.gif.file}`);
    say(c.grey(`    ${r.gif.width}x${r.gif.height}, ${r.gif.frames} frames, ${mb(r.gif.bytes)}, encoded in ${(r.gif.ms / 1000).toFixed(1)}s`));
  }
  r.notes.forEach(n => say(c.yellow('  ! ' + n)));
  say(`  ${c.green('✔')} Caption saved: ${cap}`);
  if (!opts.quiet) { say(''); postingTips(r); openPath(dir); }
  return r;
}
function postingTips(r) {
  if (r.png) say('  LinkedIn image post: upload cover.png with the photo button.');
  if (r.mp4) say('  LinkedIn video post: upload video.mp4 with the video button.');
  if (r.gif) say('  LinkedIn GIF post:   upload video.gif with the PHOTO button (the video button freezes it).');
  say('  Paste caption.txt as the post text.');
}

// ---------- split one long flow into several videos ----------
function partSummary(parts) {
  return parts.map((p, k) => {
    const m = parse(p.text), first = m.items[0], last = m.items[m.items.length - 1];
    const nm = it => m.layout === 'sequence' ? it.label : (it.title || it.name);
    return `  Part ${k + 1} of ${parts.length}: steps ${String(p.from).padStart(2, '0')}-${String(p.to).padStart(2, '0')}  ${c.grey(`(${nm(first)} ... ${nm(last)})`)}`;
  }).join('\n');
}
// Renders one part without questions. Returns the video result, or null if the part has errors.
async function renderPart(cfg, text, dir, format, over) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'flow.md'), text);
  const { model, checks } = buildModel(text, cfg, over);
  if (checks.errors.length) { say(report(checks)); say(c.red(`  Skipped: fix ${path.join(dir, 'flow.md')} and run: flowclip render "${path.join(dir, 'flow.md')}"`)); return null; }
  const info = await render.still(cfg, model, path.join(dir, 'cover.png'));
  if (!info.fontOk) say(c.yellow(`  ! "${model.font}" could not be used as a font; the default font was used.`));
  render.previewHtml(cfg, model, path.join(dir, 'preview.html'));
  if (info.warnings.length) say(report({ errors: [], warnings: info.warnings }));
  return makeVideo(cfg, model, dir, format, { quiet: true });
}
async function renderParts(cfg, parts, root, format, over) {
  let last = null, made = 0;
  for (let k = 0; k < parts.length; k++) {
    say(c.bold(`\n  Part ${k + 1} of ${parts.length}`));
    const r = await renderPart(cfg, parts[k].text, path.join(root, `part-${k + 1}`), format, over);
    if (r) { made++; last = r; }
  }
  say(`\n  ${c.green('✔')} ${made} of ${parts.length} parts made in ${root}`);
  if (last) postingTips(last);
  return made;
}
async function splitFlow(cfg, state) {
  const a = await ask(`  Steps per video? [Enter] ${split.DEFAULT_SIZE}: `);
  const size = a ? parseInt(a, 10) : split.DEFAULT_SIZE;
  if (!(size >= 3)) { say(c.red('  Enter a number of 3 or more.')); return false; }
  let parts;
  try { parts = split.splitText(state.text, size); } catch (e) { say(c.red('  ' + e.message)); return false; }
  say('\n' + partSummary(parts));
  // Measured: a tree part with more than ~22 rows (items + their children) renders below ~80%.
  const rows = parts.map(p => { const m = parse(p.text); return m.layout === 'tree' ? m.items.reduce((n, it) => n + 1 + it.children.length, m.root ? 1 : 0) : 0; });
  if (Math.max(...rows) > 22) say(c.yellow(`  Tip: these parts have many sub-items and will be drawn small. Fewer steps per video (e.g. 4) or 2-3 children per step read better.`));
  const def = render.formatOf(cfg).name, fmt = def === 'both' ? 'MP4 + GIF' : def === 'png' ? 'images only' : def.toUpperCase();
  say(`\n  ${c.bold('[Enter]')} make all ${parts.length} parts now (${fmt})   ${c.bold('[M]')} all MP4 only   ${c.bold('[G]')} all GIF only   ${c.bold('[I]')} all images only`);
  say(`  ${c.bold('[O]')} one at a time, with preview   ${c.bold('[B]')} back`);
  const b = (await ask('  > ')).toLowerCase();
  if (b === 'b') return false;
  if (!['', 'm', 'g', 'i', 'o'].includes(b)) { say(c.yellow('  Press Enter, M, G, I, O or B.')); return false; }
  if (b === 'o') {
    for (let k = 0; k < parts.length; k++) {
      say(c.bold(`\n  Part ${k + 1} of ${parts.length}`));
      await pipeline(cfg, { text: parts[k].text, source: 'file', dir: path.join(state.dir, `part-${k + 1}`), over: state.over }); // shared, so all parts match
    }
    return true;
  }
  await renderParts(cfg, parts, state.dir, b === 'm' ? 'mp4' : b === 'g' ? 'gif' : b === 'i' ? 'png' : undefined, state.over);
  openPath(state.dir);
  return true;
}

// ---------- entry points ----------
async function fromAI(cfg) {
  // Style and font are picked later, at the picture preview.
  say('\n  Describe what you want to explain. One or two sentences is enough.');
  say(c.grey('  e.g. "How a contactless card payment gets approved, from tap to response code"'));
  const concept = await ask('  Topic: ');
  if (!concept) return;
  const l = (await ask('  Layout? [Enter] let the AI choose, [T] tree, [S] sequence: ')).toLowerCase();
  const layout = l === 't' ? 'tree' : l === 's' ? 'sequence' : '';
  say('  Asking the AI...');
  let text;
  try { text = await generate(cfg, concept, layout); }
  catch (e) { return say(c.red('  ' + e.message)); }
  return pipeline(cfg, { text, source: 'ai', concept, layout });
}

async function fromFile(cfg, given, over) {
  let text;
  if (given) text = fs.readFileSync(given, 'utf8');
  else {
    say('\n  Enter the path of your flow file, or press Enter to paste it here.');
    const p = (await ask('  File: ')).replace(/^"|"$/g, '');
    if (p) {
      if (!fs.existsSync(p)) return say(c.red(`  File not found: ${p}`));
      text = fs.readFileSync(p, 'utf8');
    } else {
      say(c.grey('  Paste the flow, press Enter, then type END and press Enter.'));
      text = await readUntilEnd();
    }
  }
  if (!text.trim()) return say(c.red('  The flow is empty.'));
  return pipeline(cfg, { text, source: 'file', over: { ...over } });
}

function samples(open = true) {
  const dir = path.join(OUT, 'samples');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['flow-sample-tree.md', 'flow-sample-sequence.md', 'flow-sample-long.md', 'flow-sample-pipeline.md', 'ai-prompt.txt'])
    fs.copyFileSync(path.join(ROOT, 'samples', f), path.join(dir, f));
  say(`\n  Sample files saved in ${dir}`);
  say('    flow-sample-tree.md       a folder/topic tree with cards');
  say('    flow-sample-sequence.md   a message flow between actors');
  say('    flow-sample-long.md       a 12-step flow to try splitting into several videos');
  say('    flow-sample-pipeline.md   stages with people and systems (GIF only)');
  say('    ai-prompt.txt             paste into ChatGPT or Claude, replace <<TOPIC>>, and it replies in this format');
  if (open) openPath(dir);
}

async function menu(cfg) {
  say(homeScreen({ version: VERSION }));
  for (;;) {
    say(`\n  ${c.bold('1')}  Let the AI draft the flow ${c.grey(`(needs an API key in ${paths.CONFIG})`)}`);
    say(`  ${c.bold('2')}  Use my own flow ${c.grey('(load a file or paste it)')}`);
    say(`  ${c.bold('3')}  Get the sample files and the AI prompt`);
    say(`  ${c.bold('4')}  Styles and fonts ${c.grey('(look at the samples, set your default)')}`);
    say(`  ${c.bold('Q')}  Quit`);
    const a = (await ask('  > ')).toLowerCase();
    if (a === '1') await fromAI(cfg);
    else if (a === '2') await fromFile(cfg);
    else if (a === '3') samples();
    else if (a === '4') await gallery.menu(cfg, styleUi());
    else if (a === 'q' || a === '') break;
  }
}

async function batch(cfg, file, onlyCheck, format, splitSize, over) {
  if (!onlyCheck) render.formatOf(cfg, format); // fail fast on a bad --format
  const { model, checks } = buildModel(fs.readFileSync(file, 'utf8'), cfg, over);
  say(preview(model));
  if (checks.errors.length || checks.warnings.length) say(report(checks));
  if (checks.errors.length) { process.exitCode = 1; return; }
  if (onlyCheck) return;
  const dir = newOutDir(model.title);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(file, path.join(dir, 'flow.md'));
  if (splitSize) {
    const parts = split.splitText(fs.readFileSync(file, 'utf8'), splitSize);
    say('\n' + partSummary(parts));
    const made = await renderParts(cfg, parts, dir, format, over);
    if (made < parts.length) process.exitCode = 1;
    parts.forEach((p, k) => say(`OUTPUT_DIR=${path.join(dir, `part-${k + 1}`)}`));
    return;
  }
  const info = await render.still(cfg, model, path.join(dir, 'cover.png'));
  if (!info.fontOk) say(c.yellow(`  ! "${model.font}" could not be used as a font; the default font was used.`));
  render.previewHtml(cfg, model, path.join(dir, 'preview.html'));
  if (info.warnings.length) say(report({ errors: [], warnings: info.warnings }));
  if (model.layout === 'pipeline' && format && ['mp4', 'both'].includes(format.toLowerCase())) say(c.yellow('  ! The pipeline layout has no MP4; making the GIF.'));
  await makeVideo(cfg, model, dir, format);
  say(`OUTPUT_DIR=${dir}`);
}

function help() {
  say(`
  flowclip ${VERSION}

  flowclip                      interactive menu
  flowclip sample               save the sample flow files and the AI prompt
  flowclip check <flow.md>      check a flow and print the text preview
  flowclip render <flow.md>     check, then make cover.png, video.mp4, video.gif and caption.txt without questions
      --format=mp4|gif|both|png   which files to make (default: video.format in config.json, else both)
      --split[=6]                 split a long flow into several videos of about 6 steps each
      --style=blueprint           colour style (see assets/themes/presets.json)
      --theme=dark|light
      --font="My Font.ttf"        a font file name, or "default"
  flowclip previews             redraw the style sample pictures

  Files are saved under: ${OUT}
  API keys and settings: ${paths.CONFIG}
  Your own fonts: ${paths.USER_FONTS}`);
}

(async () => {
  const argv = process.argv.slice(2);
  const fmtArg = argv.find(a => a.startsWith('--format='));
  const [cmd, arg] = argv.filter(a => !a.startsWith('--'));
  const format = fmtArg ? fmtArg.slice('--format='.length) : undefined;
  const splitArg = argv.find(a => a === '--split' || a.startsWith('--split='));
  const splitSize = splitArg ? (splitArg.includes('=') ? parseInt(splitArg.split('=')[1], 10) : split.DEFAULT_SIZE) : 0;
  // --style= --theme= --font= override the flow file and saved choices.
  const over = {};
  for (const a of argv) { const m = a.match(/^--(style|theme|font)=(.*)$/); if (m) over[m[1]] = m[2]; }
  try {
    if (over.style !== undefined && !styles.loadPresets().presets.some(p => p.id === over.style.toLowerCase()))
      throw new Error(`Unknown style "${over.style}". Available: ${styles.loadPresets().presets.map(p => p.id).join(', ')}.`);
    if (over.theme !== undefined && !styles.MODES.includes(over.theme.toLowerCase())) throw new Error(`--theme must be dark or light (got "${over.theme}").`);
    if (over.font !== undefined && styles.findFont(over.font) === null) throw new Error(`Font "${over.font}" was not found in ${paths.USER_FONTS} or the bundled fonts. Available: ${['default', ...styles.listFonts()].join(', ')}.`);
    if (splitArg && !(splitSize >= 3)) throw new Error('--split needs a number of 3 or more, e.g. --split=6');
    const cfg = loadConfig();
    if (argv.includes('--help') || argv.includes('-h')) help();
    else if (!cmd) await menu(cfg);
    else if (cmd === 'sample') samples(true);
    else if (cmd === 'check' && arg) await batch(cfg, arg, true, undefined, 0, over);
    else if (cmd === 'render' && arg) await batch(cfg, arg, false, format, splitSize, over);
    else if (cmd === 'load' && arg) await fromFile(cfg, arg, over);
    else if (cmd === 'previews') await gallery.makePreviews(cfg, styleUi(), true);
    else help();
  } catch (e) {
    console.error(c.red('\n  Error: ' + (e && e.message || e)));
    process.exitCode = 1;
  } finally { if (rl) rl.close(); }
})();
