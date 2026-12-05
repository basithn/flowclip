// Reads a flow written in the flowclip Markdown format (or JSON) into a model.
'use strict';

const HEADER_KEYS = {
  title: 'title', accent: 'accent', subtitle: 'subtitle', layout: 'layout', chips: 'chips', root: 'root',
  tip_label: 'tipLabel', tiplabel: 'tipLabel', footer: 'footer', legend: 'legend', credit: 'credit',
  credit_note: 'creditNote', creditnote: 'creditNote', theme: 'theme', actors: 'actors', step_ms: 'stepMs', stepms: 'stepMs',
  hashtags: 'hashtags', style: 'style', font: 'font', number_from: 'numberFrom', numberfrom: 'numberFrom', part: 'part'
};
// Pipeline layout only, so the other layouts read these words exactly as before.
const PIPE_KEYS = ['human', 'system', 'tool', 'out'];
// "Title | note | arrow to the box | arrow back to the agent | small heading"
function side(v) {
  if (!v) return null;
  if (typeof v === 'object') return { title: v.title || '', note: v.note || '', to: v.to || '', from: v.from || '', tag: v.tag || '' };
  const [title = '', note = '', to = '', from = '', tag = ''] = String(v).split('|').map(s => s.trim());
  return { title, note, to, from, tag };
}
// "## 01. Card Activation" -> "Card Activation": the tool numbers items itself.
const stripNum = s => String(s || '').replace(/^\s*\d{1,2}\s*[.):-]\s+/, '').trim();
const ITEM_KEYS = { desc: 'desc', description: 'desc', tip: 'tip', children: 'children', title: 'title', start: 'start' };

function splitList(v, sep) {
  return String(v).split(sep).map(s => s.trim()).filter(Boolean);
}

function stripFences(text) {
  const m = text.match(/```(?:markdown|md|json)?\s*\n([\s\S]*?)```/i);
  return m ? m[1] : text;
}

function parseMarkdown(raw) {
  const text = stripFences(raw).replace(/\r\n?/g, '\n');
  const model = { items: [], parseErrors: [], parseWarnings: [] };
  let item = null, lineNo = 0;
  for (const line0 of text.split('\n')) {
    lineNo++;
    const line = line0.trim();
    if (!line || line === '---') continue;
    if (/^##\s+/.test(line)) {
      let head = line.replace(/^##\s+/, '').trim();
      item = { start: false };
      if (/\[start\]\s*$/i.test(head)) { item.start = true; head = head.replace(/\s*\[start\]\s*$/i, ''); }
      const pipe = String(model.layout || '').toLowerCase() === 'pipeline';
      const seq = !pipe && head.match(/^(.+?)\s*(?:->|→|=>)\s*(.+?)\s*:\s*(.+)$/);
      if (seq) { item.from = seq[1].trim(); item.to = seq[2].trim(); item.label = seq[3].trim(); }
      else item.name = stripNum(head);
      model.items.push(item);
      continue;
    }
    if (/^#(\s|$)/.test(line)) continue;   // "# ..." lines are comments
    const kv = line.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
    if (kv) {
      const key = kv[1].toLowerCase(), val = kv[2].trim();
      if (String(model.layout || '').toLowerCase() === 'pipeline') {
        if (!item && key === 'columns') { model.columns = val.split('|').map(s => s.trim()); continue; }
        if (item && PIPE_KEYS.includes(key)) {
          if (item[key]) model.parseWarnings.push(`line ${lineNo}: "${key}:" appears twice in one stage; only the last one is used.`);
          item[key] = val; continue;
        }
        if (item && !ITEM_KEYS[key] && !HEADER_KEYS[key]) {
          model.parseWarnings.push(`line ${lineNo}: unknown key "${kv[1]}:" was ignored (a stage takes desc, out, human, system, tool).`);
          continue;
        }
      }
      if (item && ITEM_KEYS[key]) {
        const k = ITEM_KEYS[key];
        if (k === 'children') item.children = splitList(val, ',');
        else if (k === 'start') item.start = /^(y|yes|true|1)$/i.test(val);
        else item[k] = item[k] ? item[k] + ' ' + val : val;
        continue;
      }
      if (item && HEADER_KEYS[key]) {
        // A header line after the items usually means a second flow was pasted below the first.
        if (!model.parseErrors.length) model.parseErrors.push(`line ${lineNo}: "${key}:" is a header line, but it comes after the items. This looks like a second flow pasted below the first. Put each flow in its own file, or write one long flow and split it into several videos (S in the menu, or --split).`);
        continue;
      }
      if (!item && HEADER_KEYS[key]) {
        const k = HEADER_KEYS[key];
        if (k === 'chips' || k === 'hashtags') model[k] = splitList(val, k === 'chips' ? '|' : /[\s,]+/);
        else if (k === 'actors') model.actors = splitList(val, ',');
        else if (k === 'stepMs' || k === 'numberFrom') model[k] = Number(val);
        else model[k] = val;
        continue;
      }
    }
    // Free text: under an item it continues the description; before the first item it is ignored.
    if (item) item.desc = (item.desc ? item.desc + ' ' : '') + line.replace(/^[-*]\s+/, '');
  }
  return normalize(model);
}

function parseJSON(raw) {
  const obj = JSON.parse(stripFences(raw));
  return normalize(obj);
}

function normalize(m) {
  const out = {
    layout: String(m.layout || '').toLowerCase() || (Array.isArray(m.actors) && m.actors.length ? 'sequence' : 'tree'),
    title: (m.title || '').trim(), accent: (m.accent || '').trim(), subtitle: (m.subtitle || '').trim(),
    chips: Array.isArray(m.chips) ? m.chips : (m.chips ? splitList(m.chips, '|') : []),
    root: (m.root || '').trim(), tipLabel: (m.tipLabel || 'Tip').trim(), footer: (m.footer || '').trim(),
    legend: (m.legend || '').trim(), credit: (m.credit || '').trim(), creditNote: (m.creditNote || '').trim(),
    theme: String(m.theme || '').toLowerCase(), // empty = decided by styles.resolve
    style: String(m.style || '').trim().toLowerCase(), font: String(m.font || '').trim(), actors: Array.isArray(m.actors) ? m.actors.map(s => String(s).trim()) : [],
    stepMs: Number(m.stepMs) || 0, hashtags: Array.isArray(m.hashtags) ? m.hashtags : [],
    numberFrom: Math.max(1, Math.floor(Number(m.numberFrom) || 1)), part: String(m.part || '').trim(),
    parseErrors: Array.isArray(m.parseErrors) ? m.parseErrors : [],
    columns: Array.isArray(m.columns) ? m.columns.map(s => String(s).trim()) : [],
    parseWarnings: Array.isArray(m.parseWarnings) ? m.parseWarnings : [],
    items: (m.items || []).map(it => ({
      human: side(it.human), system: side(it.system), tool: side(it.tool),
      out: Array.isArray(it.out) ? it.out : (it.out ? splitList(it.out, ',') : []),
      name: stripNum(it.name), title: stripNum(it.title), desc: (it.desc || '').trim(), tip: (it.tip || '').trim(),
      children: Array.isArray(it.children) ? it.children : (it.children ? splitList(it.children, ',') : []),
      start: !!it.start, from: (it.from || '').trim(), to: (it.to || '').trim(), label: (it.label || '').trim()
    }))
  };
  return out;
}

function parse(text) {
  const t = stripFences(String(text)).trim();
  if (t.startsWith('{')) return parseJSON(t);
  return parseMarkdown(text);
}

module.exports = { parse, parseMarkdown, parseJSON, normalize };
