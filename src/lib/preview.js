// Prints the flow as formatted, coloured text in the terminal.
'use strict';

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const C = (code) => (s) => useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s);
const c = {
  bold: C('1'), dim: C('2'), orange: C('38;5;209'), purple: C('38;5;141'), green: C('38;5;84'), yellow: C('38;5;221'),
  blue: C('38;5;75'), pink: C('38;5;204'), cyan: C('38;5;80'), red: C('38;5;203'), grey: C('38;5;246')
};
const PAL = [c.orange, c.purple, c.green, c.yellow, c.blue, c.pink, c.cyan];

function wrapText(s, width, indent) {
  const words = String(s || '').split(/\s+/).filter(Boolean), out = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > width && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) out.push(cur);
  return out.map(l => indent + l).join('\n');
}
const hl = s => String(s).replace(/\(verify\)/gi, m => c.red(m));

function preview(m, extra = {}) {
  const lines = [], W = Math.min(process.stdout.columns || 80, 90) - 8;
  const off = (m.numberFrom || 1) - 1, pad2 = i => String(i + 1 + off).padStart(2, '0');
  const rule = c.grey('─'.repeat(Math.min(W + 6, 80)));
  lines.push(rule);
  lines.push('  ' + c.bold(m.title) + (m.accent ? ' ' + c.orange(c.bold(m.accent)) : '') + (m.part ? '   ' + c.yellow(c.bold(`[ PART ${m.part} ]`)) : ''));
  if (m.subtitle) lines.push(c.grey(wrapText(m.subtitle, W, '  ')));
  if (m.chips.length) lines.push('  ' + m.chips.map((x, i) => PAL[[0, 3, 1, 2, 4][i % 5]](`( ${x} )`)).join(' '));
  const info = [`layout: ${m.layout}`, `${m.items.length} ${m.layout === 'sequence' ? 'messages' : m.layout === 'pipeline' ? 'stages' : 'items'}`, `style: ${m.style} ${m.theme}`, `font: ${m.font || 'default'}`];
  if (extra.duration) info.push(`video ≈ ${extra.duration}s`);
  lines.push('  ' + c.dim(info.join('  ·  ')));
  lines.push(rule);

  if (m.layout === 'sequence') {
    lines.push('  ' + c.bold('Actors: ') + m.actors.map((a, k) => PAL[k % PAL.length](c.bold(a))).join(c.grey('  ·  ')));
    lines.push('');
    m.items.forEach((it, i) => {
      const col = PAL[Math.max(0, m.actors.indexOf(it.from)) % PAL.length];
      lines.push(`  ${col(c.bold(pad2(i)))}  ${col(it.from)} ${c.grey('──▶')} ${PAL[Math.max(0, m.actors.indexOf(it.to)) % PAL.length](it.to)}   ${c.bold(hl(it.label))}`);
      if (it.desc) lines.push(c.grey(hl(wrapText(it.desc, W - 6, '      '))));
    });
  } else if (m.layout === 'pipeline') {
    m.items.forEach((it, i) => {
      const col = PAL[(i + 1) % PAL.length];
      lines.push(`  ${col(c.bold(pad2(i)))}  ${col(c.bold(it.name))}`);
      if (it.desc) lines.push(hl(wrapText(it.desc, W - 6, '      ')));
      if (it.out.length) lines.push(c.green('      Out: ' + it.out.join(', ')));
      ['human', 'system', 'tool'].forEach(k => {
        const b = it[k]; if (!b) return;
        const arrows = [b.to && `→ ${b.to}`, b.from && `← ${b.from}`].filter(Boolean).join('  ');
        lines.push(c.grey(`      ${k}: ${b.title}${b.note ? ' (' + b.note + ')' : ''}  ${arrows}`));
      });
    });
  } else {
    if (m.root) lines.push('  ' + c.bold(m.root));
    m.items.forEach((it, i) => {
      const col = PAL[(i + off) % PAL.length];
      lines.push(`  ${col(c.bold(pad2(i)))}  ${col(c.bold(it.title || it.name))}${it.start ? '  ' + c.yellow('★ START HERE') : ''}`);
      if (it.children.length) lines.push('      ' + c.grey('└─ ' + it.children.join('   ')));
      if (it.desc) lines.push(hl(wrapText(it.desc, W - 6, '      ')));
      if (it.tip) lines.push(c.green(hl(wrapText(`${m.tipLabel}: ${it.tip}`, W - 6, '      '))));
    });
  }
  lines.push(rule);
  if (m.footer) lines.push('  ' + c.purple(c.bold(m.footer)));
  if (m.credit || m.creditNote) lines.push('  ' + c.grey(m.creditNote || '') + (m.credit ? '   ' + c.bold(m.credit) : ''));
  lines.push(rule);
  return lines.join('\n');
}

function report({ errors, warnings }) {
  const out = [];
  errors.forEach(e => out.push('  ' + c.red('✖ ') + e));
  warnings.forEach(w => out.push('  ' + c.yellow('! ') + w));
  return out.join('\n');
}

module.exports = { preview, report, c };
