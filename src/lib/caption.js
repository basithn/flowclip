// Builds a ready-to-paste LinkedIn caption from the flow.
'use strict';

function caption(m, cfg) {
  const lines = [];
  lines.push(`${m.title}${m.accent ? ' ' + m.accent : ''}${m.part ? ` (Part ${m.part.replace('/', ' of ')})` : ''}`);
  if (m.subtitle) lines.push('', m.subtitle);
  lines.push('');
  m.items.forEach((it, i) => {
    const n = `${i + (m.numberFrom || 1)}.`;
    if (m.layout === 'sequence') lines.push(`${n} ${it.from} → ${it.to}: ${it.label}${it.desc ? ' (' + it.desc + ')' : ''}`);
    else lines.push(`${n} ${it.title || it.name}${it.desc ? ': ' + it.desc : ''}`);
  });
  if (m.footer) lines.push('', m.footer);
  const tags = [...new Set([...(m.hashtags || []), ...((cfg.branding && cfg.branding.hashtags) || [])])]
    .map(t => t.startsWith('#') ? t : '#' + t);
  if (tags.length) lines.push('', tags.join(' '));
  return lines.join('\n').replace(/\s*\(verify\)/gi, '') + '\n';
}

module.exports = { caption };
