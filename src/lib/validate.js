// Content checks. Errors block rendering; warnings are shown but don't block.
'use strict';

const LIMITS = {
  title: 40, accent: 16, subtitle: 110, footer: 90, chip: 22, chips: 4,
  name: 28, desc: 80, tip: 60, label: 40, actor: 18, children: 4,
  pipeline: { min: 3, max: 5, hardMax: 6 }, stage: 34, side: 18, note: 26, arrow: 10, tag: 22, out: 3,
  tree: { min: 3, max: 8, hardMax: 24 }, sequence: { min: 3, max: 10, hardMax: 24 }, actors: { min: 2, max: 5 }
};

function validate(m) {
  const errors = [...(m.parseErrors || [])], warnings = [...(m.parseWarnings || [])];
  const long = (v, max, what) => { if (v && v.length > max) warnings.push(`${what} is ${v.length} characters (aim for ${max} or fewer).`); };

  if (!['tree', 'sequence', 'pipeline'].includes(m.layout)) errors.push(`layout must be "tree", "sequence" or "pipeline" (got "${m.layout}").`);
  if (!m.title) errors.push('title is missing.');
  long(m.title, LIMITS.title, 'title'); long(m.accent, LIMITS.accent, 'accent'); long(m.subtitle, LIMITS.subtitle, 'subtitle');
  long(m.footer, LIMITS.footer, 'footer');
  if (m.chips.length > LIMITS.chips) warnings.push(`${m.chips.length} chips; ${LIMITS.chips} or fewer fit best.`);
  m.chips.forEach(c => long(c, LIMITS.chip, `chip "${c}"`));
  // Unknown theme, style or font names are reported by styles.resolve.

  const lim = LIMITS[m.layout] || LIMITS.tree, n = m.items.length;
  if (n < 2) errors.push(`only ${n} item(s); add at least ${lim.min}.`);
  else if (n > lim.hardMax) errors.push(`${n} items is too many (max ${lim.hardMax}); shorten the flow.`);
  else if (n > lim.max && m.layout === 'pipeline') warnings.push(`${n} stages will be drawn small; ${lim.min}-${lim.max} work best.`);
  else if (n > lim.max) warnings.push(`${n} items is a lot for one video; ${lim.min}-${lim.max} work best. Split it into several videos with S in the menu (or --split).`);
  else if (n < lim.min) warnings.push(`${n} items; ${lim.min}-${lim.max} work best.`);

  if (m.layout === 'tree') {
    m.items.forEach((it, i) => {
      const id = `item ${String(i + (m.numberFrom || 1)).padStart(2, '0')}`;
      if (!it.name) errors.push(`${id} has no name (the "## name" line).`);
      if (it.from || it.to) warnings.push(`${id} looks like a sequence message ("A -> B: ..."); set "layout: sequence" if that was intended.`);
      if (!it.desc) warnings.push(`${id} has no desc line.`);
      long(it.name, LIMITS.name, `${id} name`); long(it.desc, LIMITS.desc, `${id} desc`); long(it.tip, LIMITS.tip, `${id} tip`);
      if (it.children.length > LIMITS.children) warnings.push(`${id} has ${it.children.length} children; ${LIMITS.children} or fewer keep the tree readable.`);
    });
  }
  if (m.layout === 'pipeline') {
    m.items.forEach((it, i) => {
      const id = `stage ${i + 1}`;
      if (!it.name) errors.push(`${id} has no name (the "## name" line).`);
      if (!it.desc) warnings.push(`${id} has no desc line.`);
      long(it.name, LIMITS.stage, `${id} name`); long(it.desc, LIMITS.desc, `${id} desc`);
      if (it.system && it.tool) errors.push(`${id} has both "system:" and "tool:"; the right column takes one box per stage.`);
      if (it.out.length > LIMITS.out) warnings.push(`${id} has ${it.out.length} outputs; ${LIMITS.out} or fewer fit best.`);
      it.out.forEach(o => long(o, LIMITS.tag, `${id} output "${o}"`));
      ['human', 'system', 'tool'].forEach(k => {
        const b = it[k]; if (!b) return;
        if (!b.title) errors.push(`${id}: "${k}:" needs a title (${k}: Title | note | arrow to it | arrow back).`);
        long(b.title, LIMITS.side, `${id} ${k} title`); long(b.note, LIMITS.note, `${id} ${k} note`);
        long(b.to, LIMITS.arrow, `${id} ${k} arrow label`); long(b.from, LIMITS.arrow, `${id} ${k} arrow label`);
      });
    });
  }
  if (m.layout === 'sequence') {
    const a = m.actors;
    if (a.length < LIMITS.actors.min) errors.push('sequence layout needs an "actors:" line with at least 2 names, separated by commas.');
    if (a.length > LIMITS.actors.max) errors.push(`${a.length} actors won't fit side by side (max ${LIMITS.actors.max}).`);
    a.forEach(x => long(x, LIMITS.actor, `actor "${x}"`));
    const dup = a.filter((x, i) => a.indexOf(x) !== i); if (dup.length) errors.push(`actor names repeat: ${[...new Set(dup)].join(', ')}.`);
    m.items.forEach((it, i) => {
      const id = `message ${String(i + (m.numberFrom || 1)).padStart(2, '0')}`;
      if (!it.from || !it.to || !it.label) { errors.push(`${id} must be written as "## From -> To: label" (got "${it.name || it.label}").`); return; }
      if (!a.includes(it.from)) errors.push(`${id}: "${it.from}" is not in actors (${a.join(', ')}).`);
      if (!a.includes(it.to)) errors.push(`${id}: "${it.to}" is not in actors (${a.join(', ')}).`);
      long(it.label, LIMITS.label, `${id} label`); long(it.desc, LIMITS.desc, `${id} desc`);
    });
  }
  const verify = [];
  const scan = (v, where) => { if (v && /\(verify\)/i.test(v)) verify.push(where); };
  scan(m.title, 'title'); scan(m.subtitle, 'subtitle');
  m.items.forEach((it, i) => { scan(it.desc, `item ${i + 1}`); scan(it.tip, `item ${i + 1}`); scan(it.label, `item ${i + 1}`); });
  if (verify.length) warnings.push(`Marked "(verify)" by the AI, check these facts before posting: ${verify.join(', ')}. Remove the marker once checked.`);
  return { errors, warnings };
}

module.exports = { validate, LIMITS };
