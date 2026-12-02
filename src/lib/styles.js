// Styles (colour presets), dark/light mode and fonts: loading, choosing and remembering them.
'use strict';
const fs = require('fs');
const path = require('path');

const { ROOT, OUT, STATE, BUNDLED_FONTS, USER_FONTS } = require('./paths');
const PRESETS = path.join(ROOT, 'assets', 'themes', 'presets.json');
const PREVIEWS = path.join(OUT, 'style-previews');
// STATE is kept apart from config.json, which holds the API key

const MODES = ['dark', 'light'];
const FONT_EXT = /\.(ttf|otf|woff2?)$/i;
const KEYS = ['bg', 'panel', 'line', 'text', 'muted', 'body', 'tip', 'gold', 'accent', 'footer', 'credit', 'ink'];
const HEX = /^#[0-9a-f]{6}$/i;
// Classic is built into the renderer (no colours here), so it always works.
const CLASSIC = { id: 'classic', name: 'Classic' };

function checkColors(t) {
  if (!t) return 'is missing';
  const bad = KEYS.filter(k => !HEX.test(t[k] || ''));
  if (bad.length) return `needs 6-digit hex colours for: ${bad.join(', ')}`;
  if (!Array.isArray(t.palette) || !t.palette.length || !t.palette.every(x => HEX.test(x))) return 'needs a "palette" list of 6-digit hex colours';
  return '';
}

// { presets: [{id, name, dark?, light?}], problems: [text] }
function loadPresets() {
  const problems = [], presets = [CLASSIC];
  let list = [];
  try { list = JSON.parse(fs.readFileSync(PRESETS, 'utf8')).presets || []; }
  catch (e) { problems.push(`assets/themes/presets.json could not be read, only Classic is available (${e.message}).`); }
  for (const p of list) {
    const id = String((p && p.id) || '').toLowerCase();
    if (id === 'classic') continue;
    if (!/^[a-z0-9-]+$/.test(id)) { problems.push(`A style without a valid "id" (a-z, 0-9, -) was skipped.`); continue; }
    if (presets.some(x => x.id === id)) { problems.push(`Style "${id}" appears twice; the second was skipped.`); continue; }
    const err = MODES.map(m => { const e = checkColors(p[m]); return e && `${m} ${e}`; }).filter(Boolean);
    if (err.length) { problems.push(`Style "${id}" was skipped: ${err.join('; ')}.`); continue; }
    presets.push({ id, name: p.name || id, dark: p.dark, light: p.light });
  }
  return { presets, problems };
}

// Every style in both modes, in menu order.
function options() {
  return loadPresets().presets.flatMap(p => MODES.map(mode => ({
    style: p.id, mode, label: `${p.name} - ${mode === 'dark' ? 'Dark' : 'Light'}`, preview: path.join(PREVIEWS, `${p.id}-${mode}.png`)
  })));
}

function fontsIn(dir) {
  try { return fs.readdirSync(dir).filter(f => FONT_EXT.test(f)); }
  catch { return []; }
}
// Bundled fonts plus the user's own (the same folder when run from a project folder).
function listFonts() {
  return [...new Set([...fontsIn(USER_FONTS), ...fontsIn(BUNDLED_FONTS)])].sort((a, b) => a.localeCompare(b));
}
// A user's font wins over a bundled one with the same file name.
function fontPath(file) {
  const own = path.join(USER_FONTS, file);
  return fs.existsSync(own) ? own : path.join(BUNDLED_FONTS, file);
}
// Accepts a file name with or without extension, any case. '' / "default" = the built-in font, null = not found.
function findFont(name) {
  const n = String(name || '').trim().toLowerCase();
  if (!n || n === 'default') return '';
  const all = listFonts();
  return all.find(f => f.toLowerCase() === n) || all.find(f => f.replace(FONT_EXT, '').toLowerCase() === n) || null;
}

function readState() {
  try { const s = JSON.parse(fs.readFileSync(STATE, 'utf8')); return s && typeof s === 'object' ? s : {}; }
  catch { return {}; }
}
function saveState(change) {
  try { fs.writeFileSync(STATE, JSON.stringify({ ...readState(), ...change }, null, 2)); return true; }
  catch { return false; }
}

// Fills in model.style, model.theme (dark/light) and model.font.
// First one set wins: menu pick or command line > flow header > last menu pick > config.json > Classic dark.
function resolve(model, cfg, over = {}) {
  const v = (cfg && cfg.video) || {}, last = readState(), { presets } = loadPresets(), notes = [];
  const sources = [['your choice', over], ['the flow', model], ['your last choice', last], ['config.json', v]];
  const pick = (keys, valid, what, fallback) => {
    for (let i = 0; i < sources.length; i++) {
      const [from, src] = sources[i];
      const raw = src[from === 'the flow' ? keys[0] : keys[1] || keys[0]];
      if (raw === undefined || raw === null || (raw === '' && !(what === 'font' && from !== 'the flow' && from !== 'config.json'))) continue;
      const ok = valid(String(raw));
      if (ok !== null) return ok;
      notes.push(`${what} "${raw}" from ${from} was not found; ignored.`);
    }
    return fallback;
  };
  const style = pick(['style'], s => (presets.some(p => p.id === s.toLowerCase()) ? s.toLowerCase() : null), 'style', 'classic');
  const theme = pick(['theme', 'theme'], s => (MODES.includes(s.toLowerCase()) ? s.toLowerCase() : null), 'theme', 'dark');
  const font = pick(['font'], findFont, 'font', '');
  return { model: { ...model, style, theme, font }, notes };
}

// What the renderer needs: the colours of the chosen style and the font file's contents.
function forRenderer(model) {
  const p = loadPresets().presets.find(x => x.id === model.style);
  const out = { ...model, colors: p && p[model.theme] ? p[model.theme] : null, fontData: '', fontWeight: '' };
  if (model.font) {
    out.fontData = fs.readFileSync(fontPath(model.font)).toString('base64');
    // A variable font covers all weights; for a single-weight file the browser fakes bold.
    if (/wght|variable|\[.*\]/i.test(model.font)) out.fontWeight = '100 900';
  }
  return out;
}

module.exports = { loadPresets, options, listFonts, findFont, resolve, forRenderer, readState, saveState, MODES, PRESETS, PREVIEWS, FONTS: USER_FONTS };
