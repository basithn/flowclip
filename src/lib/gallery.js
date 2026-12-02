// The style and font menus, and the sample pictures in the style-previews output folder.
'use strict';
const fs = require('fs');
const path = require('path');
const { parse } = require('./parse');
const styles = require('./styles');
const render = require('./render');

const DEMO = path.join(__dirname, '..', '..', 'samples', 'flow-sample-tree.md');
const mtime = p => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };

// Draws sample pictures with the real renderer: all of them, or only missing / out-of-date ones.
async function makePreviews(cfg, ui, all = false) {
  const { say, c } = ui;
  styles.loadPresets().problems.forEach(p => say(c.yellow('  ! ' + p)));
  const changed = mtime(styles.PRESETS);
  const todo = styles.options().filter(o => all || mtime(o.preview) === 0 || mtime(o.preview) < changed);
  if (!todo.length) return;
  say(`  Drawing ${todo.length} style sample(s)...`);
  const demo = parse(fs.readFileSync(DEMO, 'utf8'));
  try {
    fs.mkdirSync(styles.PREVIEWS, { recursive: true });
    for (const o of todo) {
      const model = { ...demo, style: o.style, theme: o.mode, font: '', credit: 'Sample', creditNote: o.label };
      await render.still(cfg, model, o.preview);
    }
    say(`  ${c.green('✔')} Samples saved in ${styles.PREVIEWS}`);
  } catch (e) { say(c.yellow(`  ! Samples could not be drawn (${e.message.split('\n')[0]}). You can still pick a style.`)); }
}

// Returns { style, theme } (also remembered), or null if the user goes back.
async function chooseStyle(cfg, ui, current) {
  const { say, ask, c, openPath } = ui;
  await makePreviews(cfg, ui);
  const opts = styles.options();
  const use = o => {
    const pick = { style: o.style, theme: o.mode };
    styles.saveState(pick);
    say(`  ${c.green('✔')} Style: ${o.label}`);
    return pick;
  };
  const view = i => {
    const o = opts[i];
    say(`\n  ${c.bold(`${i + 1}/${opts.length}  ${o.label}`)}`);
    if (mtime(o.preview)) { say(c.grey(`  Opening ${o.preview}`)); openPath(o.preview); }
    else say(c.yellow('  No sample picture for this style.'));
  };
  for (;;) {
    say('\n  Choose a style' + c.grey('  (* = current)'));
    opts.forEach((o, i) => say(`  ${String(i + 1).padStart(3)}  ${o.label}${o.style === current.style && o.mode === current.theme ? ' *' : ''}`));
    const a = (await ask('  Number to view its sample, [Enter] or [B] keep current: ')).toLowerCase();
    if (a === '' || a === 'b' || a === 'q') return null;
    let i = /^\d+$/.test(a) ? Number(a) - 1 : -1;
    if (!opts[i]) { say(c.yellow(`  Enter a number from 1 to ${opts.length}.`)); continue; }
    view(i);
    for (;;) {
      const b = (await ask(`  ${c.bold('[U]')} use this  ${c.bold('[N]')} next  ${c.bold('[P]')} previous  ${c.bold('[L]')} list  ${c.bold('[B]')} back: `)).toLowerCase();
      if (b === 'u') return use(opts[i]);
      if (b === 'l') break;
      if (b === 'b' || b === 'q') return null;
      if (b === 'n' || b === 'p') { i = (i + (b === 'n' ? 1 : opts.length - 1)) % opts.length; view(i); }
      else say(c.yellow('  Press U, N, P, L or B.'));
    }
  }
}

// Returns { font } ('' = default, also remembered), or null if the user goes back.
async function chooseFont(ui, current) {
  const { say, ask, c } = ui;
  for (;;) {
    const fonts = styles.listFonts();
    say('\n  Choose a font' + c.grey('  (* = current)'));
    ['', ...fonts].forEach((f, i) => say(`  ${String(i).padStart(3)}  ${f || 'Default'}${f === (current.font || '') ? ' *' : ''}`));
    if (!fonts.length) say(c.grey(`  Add .ttf, .otf, .woff or .woff2 files to ${styles.FONTS}`));
    const a = (await ask('  Number to use, [R] rescan folder, [Enter] or [B] keep current: ')).toLowerCase();
    if (a === '' || a === 'b' || a === 'q') return null;
    if (a === 'r') continue;
    const n = /^\d+$/.test(a) ? Number(a) : -1;
    if (n < 0 || n > fonts.length) { say(c.yellow(`  Enter a number from 0 to ${fonts.length}.`)); continue; }
    const pick = { font: n ? fonts[n - 1] : '' };
    styles.saveState(pick);
    return pick;
  }
}

// Main menu entry: set the defaults without a flow.
async function menu(cfg, ui) {
  const { say, ask, c } = ui;
  for (;;) {
    const { model } = styles.resolve({}, cfg);
    say(`\n  Current: ${c.bold(`${model.style} ${model.theme}`)}, font ${c.bold(model.font || 'default')}`);
    const a = (await ask(`  ${c.bold('[T]')} styles   ${c.bold('[F]')} fonts   ${c.bold('[B]')} back: `)).toLowerCase();
    if (a === 't') await chooseStyle(cfg, ui, model);
    else if (a === 'f') await chooseFont(ui, model);
    else if (a === 'b' || a === 'q' || a === '') return;
  }
}

module.exports = { chooseStyle, chooseFont, menu, makePreviews };
