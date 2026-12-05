// Splits one long flow into several shorter flows (parts), e.g. 12 steps -> 1-6 and 7-12.
// Works on the flow text so each part is an ordinary flow file the user can read and edit.
'use strict';
const { parse } = require('./parse');

const DEFAULT_SIZE = 6;

// Number of parts = the nearest whole number to n / size (at least 2), with sizes as even as
// possible and never more than 8 per part: 12/6 -> 6+6, 13/6 -> 7+6, 15/6 -> 5+5+5, 9/6 -> 5+4.
const MAX_PER_PART = 8;
function plan(n, size = DEFAULT_SIZE) {
  size = Math.max(3, Math.floor(size) || DEFAULT_SIZE);
  if (n < 6) return null;
  let parts = Math.max(2, Math.round(n / size));
  while (Math.ceil(n / parts) > MAX_PER_PART) parts++;
  const base = Math.floor(n / parts), extra = n % parts;
  const sizes = Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
  if (sizes.some(s => s < 3)) return null;
  let from = 0;
  return sizes.map(s => { const r = { from, to: from + s - 1 }; from += s; return r; });
}

// Counting chips such as "12 steps" or "5 stages" would be wrong in a part, so they are dropped.
const COUNT_CHIP = /^\s*\d+\s+[a-z]+s?\s*$/i;

// Splits the text of a Markdown flow. Returns [{ text, from, to }] or throws with a reason.
function splitText(text, size = DEFAULT_SIZE) {
  const m = parse(text);
  if (m.parseErrors.length) throw new Error('Fix the errors in the flow before splitting.');
  if (String(text).trim().startsWith('{')) throw new Error('Split works on Markdown flows (.md), not JSON.');
  if (m.layout === 'pipeline') throw new Error('A pipeline flow is a single picture and cannot be split.');
  const ranges = plan(m.items.length, size);
  if (!ranges) throw new Error(`${m.items.length} items can't be split into parts of about ${size} with at least 3 in each.`);

  // Header = everything before the first "## " line; items = each "## " block with the lines under it.
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const first = lines.findIndex(l => /^\s*##\s+/.test(l));
  const head = lines.slice(0, first), blocks = [];
  for (let i = first; i < lines.length; i++) {
    if (/^\s*##\s+/.test(lines[i])) blocks.push([]);
    blocks[blocks.length - 1].push(lines[i]);
  }
  const base = m.numberFrom || 1, total = ranges.length;
  const key = l => (l.match(/^\s*([A-Za-z_]+)\s*:/) || [])[1];
  const keep = head.filter(l => !['part', 'number_from', 'numberfrom'].includes((key(l) || '').toLowerCase()));

  return ranges.map((r, p) => {
    const h = keep.map(l => {
      const k = (key(l) || '').toLowerCase(), v = l.replace(/^\s*[A-Za-z_]+\s*:\s*/, '');
      if (k === 'chips') {
        const chips = v.split('|').map(s => s.trim()).filter(c => c && !COUNT_CHIP.test(c));
        return chips.length ? `chips: ${chips.join(' | ')}` : null;
      }
      if (k === 'footer' && p < total - 1) return `footer: Continued in Part ${p + 2} of ${total}: steps ${base + ranges[p + 1].from}-${base + ranges[p + 1].to}.`;
      return l;
    }).filter(l => l !== null);
    if (p < total - 1 && !keep.some(l => (key(l) || '').toLowerCase() === 'footer'))
      h.push(`footer: Continued in Part ${p + 2} of ${total}: steps ${base + ranges[p + 1].from}-${base + ranges[p + 1].to}.`);
    while (h.length && !h[h.length - 1].trim()) h.pop();
    h.push(`part: ${p + 1}/${total}`, `number_from: ${base + r.from}`, '');
    const body = blocks.slice(r.from, r.to + 1).map(b => { const c = b.slice(); while (c.length && !c[c.length - 1].trim()) c.pop(); return c.join('\n'); });
    return { text: h.join('\n') + '\n' + body.join('\n\n') + '\n', from: base + r.from, to: base + r.to };
  });
}

module.exports = { splitText, plan, DEFAULT_SIZE };
