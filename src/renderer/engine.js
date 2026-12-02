// flowclip drawing + encoding engine. Runs inside Edge/Chrome.
// Everything is drawn on one canvas, so the same code makes the preview, the PNG cover and the MP4.
(function () {
  const W = 800, H = 1000, SCALE = 1.35;            // logical 800x1000 -> 1080x1350 (4:5)
  const PAD = 40, BW = W - 2 * PAD;                  // body width 720
  const SANS_DEFAULT = '"Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif';
  let SANS = SANS_DEFAULT, userFont = false; // the user's font; missing characters fall back to the default list
  const MONO = 'Consolas, "Cascadia Mono", Menlo, "DejaVu Sans Mono", monospace';
  const THEMES = {
    dark:  { bg: '#0f0d1c', panel: '#16142a', line: '#3a3560', text: '#f2f0ff', muted: '#a9a3c9', body: '#d9d5f0',
             tip: '#5ee38f', gold: '#ffc94d', accent: '#ff8c42', footer: '#c690ff', credit: '#7d77a3', ink: '#1a1530',
             palette: ['#ff8c42', '#b36bff', '#5ee38f', '#ffc94d', '#5b9dff', '#ff4f8b', '#4fd6e0', '#f2a3ff', '#9be15d', '#ffa07a'] },
    light: { bg: '#f7f5ff', panel: '#ffffff', line: '#d6d1ee', text: '#1a1530', muted: '#5d5780', body: '#2e2a48',
             tip: '#17804a', gold: '#f2b705', accent: '#e8642a', footer: '#7a3fd1', credit: '#8a85a8', ink: '#1a1530',
             palette: ['#e8642a', '#8a3ffc', '#1f9d55', '#c99700', '#2f6fe0', '#e0336f', '#0e9aa7', '#b43fc4', '#5a9e1a', '#d9623b'] }
  };

  let M, T, L, cv, ctx, TL;

  // ---------- helpers ----------
  const f = (px, w, mono) => `${w || 400} ${px}px ${mono ? MONO : SANS}`;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = k => 1 - Math.pow(1 - k, 3);
  const OFF = () => (M && M.numberFrom > 1 ? M.numberFrom - 1 : 0); // a split part continues the numbering
  const pad2 = i => String(i + 1 + OFF()).padStart(2, '0');
  function wrap(text, maxW, font, warn, what) {
    ctx.font = font;
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
      if (warn && ctx.measureText(w).width > maxW) warn.push(`"${w}" in ${what} is too wide for its box.`);
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function fit(text, maxW, font) {
    ctx.font = font; let s = String(text || '');
    if (ctx.measureText(s).width <= maxW) return { s, cut: false };
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return { s: s + '…', cut: true };
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function backing(x, baseline, w, lh) { const fs = ctx.fillStyle; ctx.fillStyle = T.bg; ctx.fillRect(x - 4, baseline - lh + 4, w + 8, lh); ctx.fillStyle = fs; }
  function tint(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }

  // ---------- timeline ----------
  function timeline() {
    const step = (M.stepMs || 1100) / 1000, intro = 0.5, n = M.items.length;
    const itemsEnd = intro + n * step, footerStart = itemsEnd + 0.2;
    return { step, intro, n, itemsEnd, footerStart, total: footerStart + 0.6 + 2.0,
             start: i => intro + i * step };
  }
  function itemState(i, t) {
    const s = TL.start(i), wire = ease(clamp((t - s) / (TL.step * 0.45))),
          card = ease(clamp((t - s - TL.step * 0.45) / (TL.step * 0.3)));
    const active = t >= s && (i < TL.n - 1 ? t < TL.start(i + 1) : t < TL.itemsEnd + 0.15);
    return { wire, card, active, started: t >= s };
  }

  // ---------- layout ----------
  function layout() {
    const warnings = [];
    let y = PAD;
    const full = (M.title || '') + (M.accent ? ' ' + M.accent : '');
    let badge = null;
    if (M.part) { ctx.font = f(15, 800); const text = 'PART ' + M.part; badge = { text, w: ctx.measureText(text).width + 24 }; }
    const TW = BW - (badge ? badge.w + 16 : 0);
    let ts = 40; ctx.font = f(ts, 800);
    const minTs = userFont ? 20 : 26; // a wider user font may need a smaller title to stay on one line
    while (ctx.measureText(full).width > TW && ts > minTs) { ts--; ctx.font = f(ts, 800); }
    if (ctx.measureText(full).width > TW) warnings.push('Title + accent are too long for one line; shorten them.');
    const head = { ts, ty: y + ts * 0.9, badge };
    y += ts * 1.2;
    let sub = wrap(M.subtitle, BW, f(18), warnings, 'the subtitle');
    if (sub.length > 2) { warnings.push('Subtitle is longer than 2 lines; it was cut.'); sub = sub.slice(0, 2); }
    head.sub = sub; head.subY = y + 18; y += sub.length * 26 + (sub.length ? 12 : 4);
    head.chips = []; ctx.font = f(15, 700);
    let cx = PAD;
    (M.chips || []).forEach((c, i) => {
      const w = ctx.measureText(c).width + 26;
      if (cx + w > W - PAD) { warnings.push(`Chip "${c}" does not fit on the chip row and was left out.`); return; }
      head.chips.push({ text: c, x: cx, w, color: T.palette[[0, 3, 1, 2, 4][i % 5]] }); cx += w + 10;
    });
    head.chipY = y + 4;
    y += head.chips.length ? 30 + 24 : 8;
    const bodyTop = y;

    const foot = { legend: M.layout === 'tree' && M.items.some(i => i.start) };
    let fh = foot.legend ? 34 : 0;
    foot.lines = wrap(M.footer, BW, f(20, 800), warnings, 'the footer');
    if (foot.lines.length > 2) { warnings.push('Footer is longer than 2 lines; it was cut.'); foot.lines = foot.lines.slice(0, 2); }
    fh += foot.lines.length * 28;
    foot.credit = !!(M.credit || M.creditNote); if (foot.credit) fh += 32;
    const bodyBottom = H - PAD - fh - (fh ? 20 : 0);
    foot.top = bodyBottom + 20;

    const body = M.layout === 'sequence' ? layoutSeq(warnings) : layoutTree(warnings);
    const avail = bodyBottom - bodyTop;
    const s = Math.min(1, avail / body.h);
    if (s < 0.8) warnings.push(`Content is dense and was scaled to ${Math.round(s * 100)}%; use fewer items or shorter text for readability.`);
    body.s = s; body.x = PAD + (BW - BW * s) / 2; body.y = bodyTop + Math.max(0, (avail - body.h * s) / 2);
    return { head, foot, body, warnings, scale: s };
  }

  function layoutTree(warnings) {
    const PW = 300, CX = 320, CW = BW - CX, RH = 34, items = M.items;
    const rows = [];
    if (M.root) rows.push({ kind: 'root', text: M.root });
    items.forEach((it, i) => {
      rows.push({ kind: 'item', i, text: it.name });
      (it.children || []).forEach(c => rows.push({ kind: 'child', i, text: c }));
    });
    rows.forEach((r, k) => {
      r.y = 14 + k * RH;
      const maxW = r.kind === 'item' ? PW - 36 - 62 : r.kind === 'child' ? PW - 60 - 14 : PW - 40;
      const ft = fit(r.text, maxW, f(r.kind === 'child' ? 15 : 16, 700, true));
      r.show = ft.s; if (ft.cut) warnings.push(`Tree label "${r.text}" is too long and was shortened.`);
    });
    const panelH = 28 + rows.length * RH;
    let y = 0;
    const cards = items.map((it, i) => {
      const desc = wrap(it.desc, CW - 34, f(16), warnings, `item ${pad2(i)}'s description`);
      const tip = it.tip ? wrap(`${M.tipLabel || 'Tip'}: ${it.tip}`, CW - 34, f(15, 600), warnings, `item ${pad2(i)}'s ${M.tipLabel || 'tip'}`) : [];
      const tt = fit(it.title || it.name, CW - 34 - 50 - (it.start ? 104 : 0), f(19, 700, true));
      if (tt.cut) warnings.push(`Card title "${it.title || it.name}" is too long and was shortened.`);
      const h = 12 + 26 + desc.length * 22 + tip.length * 21 + 12;
      const c = { i, x: CX, y, w: CW, h, desc, tip, title: tt.s };
      y += h + 10;
      return c;
    });
    const cardsH = y - 10;
    const wires = items.map((it, i) => {
      const row = rows.find(r => r.kind === 'item' && r.i === i), c = cards[i];
      const x1 = PW - 12, y1 = row.y + RH / 2, x2 = CX, y2 = c.y + 25, mx = PW + 10;
      return { pts: [[x1, y1], [mx, y1], [mx, y2], [x2, y2]] };
    });
    return { kind: 'tree', h: Math.max(panelH, cardsH), PW, RH, rows, panelH, cards, wires };
  }

  function layoutSeq(warnings) {
    const actors = M.actors, n = actors.length, colW = BW / n;
    const boxW = Math.min(colW - 14, 170);
    const aLines = actors.map(a => wrap(a, boxW - 16, f(16, 700), warnings, 'an actor name').slice(0, 2));
    const boxH = Math.max(...aLines.map(l => l.length)) * 20 + 22;
    const ax = actors.map((a, k) => colW * (k + 0.5));
    let y = boxH + 26;
    const msgs = M.items.map((m, i) => {
      const a = actors.indexOf(m.from), b = actors.indexOf(m.to), self = a === b;
      const x1 = ax[a], x2 = self ? ax[a] + 46 : ax[b];
      const span = Math.abs(x2 - x1);
      const lw = self ? Math.min(BW - x1 - 60, 300) : clamp(span - 16, 220, BW);
      const label = wrap(`${pad2(i)}  ${m.label}`, lw, f(16, 700), warnings, `message ${pad2(i)}`).slice(0, 2);
      const dw = self ? lw : clamp(span + 140, 280, BW - 10);
      let desc = m.desc ? wrap(m.desc, dw, f(14), warnings, `message ${pad2(i)}'s description`) : [];
      if (desc.length > 2) { warnings.push(`Message ${pad2(i)}'s description is longer than 2 lines; it was cut.`); desc = desc.slice(0, 2); }
      const mid = self ? x1 + 60 + lw / 2 : (x1 + x2) / 2;
      const lx = clamp(mid, lw / 2, BW - lw / 2), dx = clamp(self ? mid : (x1 + x2) / 2, dw / 2, BW - dw / 2);
      const arrowY = y + 6 + label.length * 20 + 8;
      const h = 6 + label.length * 20 + 8 + (self ? 30 : 0) + 10 + desc.length * 18 + 18;
      const r = { i, a, b, self, x1, x2, y, arrowY, label, lw, lx, desc, dw, dx, h, color: T.palette[a % T.palette.length] };
      y += h;
      return r;
    });
    return { kind: 'sequence', h: y, actors, aLines, ax, boxW, boxH, msgs };
  }

  // ---------- drawing ----------
  function drawHead(t) {
    const H_ = L.head; // drawn from frame 0 so GIF previews and stills show the title
    ctx.textBaseline = 'alphabetic';
    ctx.font = f(H_.ts, 800); ctx.fillStyle = T.text;
    ctx.fillText(M.title || '', PAD, H_.ty);
    if (M.accent) { const w = ctx.measureText((M.title || '') + ' ').width; ctx.fillStyle = T.accent; ctx.fillText(M.accent, PAD + w, H_.ty); }
    ctx.font = f(18); ctx.fillStyle = T.muted;
    H_.sub.forEach((l, k) => ctx.fillText(l, PAD, H_.subY + k * 26));
    H_.chips.forEach(c => {
      rr(c.x, H_.chipY, c.w, 30, 15); ctx.lineWidth = 2; ctx.strokeStyle = c.color; ctx.stroke();
      ctx.font = f(15, 700); ctx.fillStyle = c.color; ctx.fillText(c.text, c.x + 13, H_.chipY + 20);
    });
    if (H_.badge) {
      const b = H_.badge, bx = W - PAD - b.w, by = H_.ty - H_.ts * 0.62 - 15;
      rr(bx, by, b.w, 30, 15); ctx.fillStyle = T.accent; ctx.fill();
      ctx.font = f(15, 800); ctx.fillStyle = T.ink; ctx.fillText(b.text, bx + 12, by + 20);
    }
  }

  function drawFoot(t) {
    const a = clamp((t - TL.footerStart) / 0.6), F = L.foot;
    if (a <= 0) return;
    ctx.globalAlpha = a;
    let y = F.top;
    if (F.legend) {
      ctx.font = f(14, 800); const w = ctx.measureText('START HERE').width + 20;
      rr(PAD, y, w, 26, 6); ctx.fillStyle = T.gold; ctx.fill();
      ctx.fillStyle = T.ink; ctx.fillText('START HERE', PAD + 10, y + 18);
      ctx.font = f(16); ctx.fillStyle = T.muted; ctx.fillText(M.legend || '= start with these', PAD + w + 10, y + 18);
      y += 34;
    }
    ctx.font = f(20, 800); ctx.fillStyle = T.footer;
    F.lines.forEach(l => { y += 24; ctx.fillText(l, PAD, y); y += 4; });
    if (F.credit) {
      y += 28; ctx.font = f(15); ctx.fillStyle = T.credit; ctx.fillText(M.creditNote || '', PAD, y);
      ctx.font = f(15, 700); ctx.fillStyle = T.body; const w = ctx.measureText(M.credit || '').width;
      ctx.fillText(M.credit || '', W - PAD - w, y);
    }
    ctx.globalAlpha = 1;
  }

  function pathPoint(pts, k) {
    let total = 0; const segs = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(d); total += d; }
    let left = total * k; const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (left >= segs[i - 1]) { out.push(pts[i]); left -= segs[i - 1]; continue; }
      const r = segs[i - 1] ? left / segs[i - 1] : 0;
      out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * r, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * r]); break;
    }
    return out;
  }
  function drawWire(pts, k, color, dot) {
    if (k <= 0) return;
    const p = pathPoint(pts, k);
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); p.slice(1).forEach(q => ctx.lineTo(q[0], q[1]));
    ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
    if (dot) { const e = p[p.length - 1]; ctx.beginPath(); ctx.arc(e[0], e[1], 7, 0, 7); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = T.bg; ctx.stroke(); }
  }

  function drawTree(t) {
    const B = L.body, color = i => T.palette[(i + OFF()) % T.palette.length];
    rr(0, 0, B.PW, B.panelH, 12); ctx.fillStyle = T.panel; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = T.line; ctx.stroke();
    B.rows.forEach(r => {
      const cy = r.y + B.RH / 2;
      if (r.kind === 'root') {
        rr(14, cy - 6, 12, 12, 3); ctx.fillStyle = T.text; ctx.fill();
        ctx.font = f(16, 700, true); ctx.fillStyle = T.text; ctx.fillText(r.show, 32, cy + 5.5); return;
      }
      const c = color(r.i), st = itemState(r.i, t);
      if (r.kind === 'item') {
        if (st.active) { rr(8, r.y + 1, B.PW - 16, B.RH - 2, 8); ctx.fillStyle = tint(c, 0.18); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = c; ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(18, cy); ctx.lineTo(30, cy); ctx.lineWidth = 2; ctx.strokeStyle = T.line; ctx.stroke();
        rr(34, cy - 6, 12, 12, 3); ctx.fillStyle = c; ctx.fill();
        ctx.font = f(16, 700, true); ctx.fillStyle = c; ctx.fillText(r.show, 52, cy + 5.5);
        ctx.font = f(15, 800); const bw = 38; rr(B.PW - 12 - bw, cy - 11, bw, 22, 6); ctx.fillStyle = c; ctx.fill();
        ctx.fillStyle = T.ink; ctx.textAlign = 'center'; ctx.fillText(pad2(r.i), B.PW - 12 - bw / 2, cy + 5.5); ctx.textAlign = 'left';
      } else {
        ctx.beginPath(); ctx.moveTo(40, cy); ctx.lineTo(52, cy); ctx.lineWidth = 2; ctx.strokeStyle = T.line; ctx.stroke();
        rr(56, cy - 5, 10, 10, 3); ctx.fillStyle = T.muted; ctx.fill();
        ctx.font = f(15, 700, true); ctx.fillStyle = T.body; ctx.fillText(r.show, 72, cy + 5);
      }
    });
    B.wires.forEach((w, i) => { const st = itemState(i, t); drawWire(w.pts, st.wire, color(i), st.active); });
    B.cards.forEach(c => {
      const st = itemState(c.i, t); if (st.card <= 0) return;
      const col = color(c.i), it = M.items[c.i];
      ctx.save(); ctx.globalAlpha = st.card; ctx.translate(-12 * (1 - st.card), 0);
      rr(c.x, c.y, c.w, c.h, 12); ctx.fillStyle = T.panel; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = tint(col, 0.55); ctx.stroke();
      if (st.active) { ctx.lineWidth = 4; ctx.strokeStyle = tint(col, 0.35); rr(c.x - 2, c.y - 2, c.w + 4, c.h + 4, 14); ctx.stroke(); }
      ctx.save(); rr(c.x, c.y, c.w, c.h, 12); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(c.x, c.y, 6, c.h); ctx.restore();
      let y = c.y + 12 + 19;
      ctx.font = f(19, 800); ctx.fillStyle = col; ctx.fillText(pad2(c.i), c.x + 18, y);
      ctx.font = f(19, 700, true); ctx.fillStyle = T.text; ctx.fillText(c.title, c.x + 18 + 34, y);
      if (it.start) { ctx.font = f(13, 800); const w = ctx.measureText('START HERE').width + 16; rr(c.x + c.w - 14 - w, c.y + 12, w, 22, 6); ctx.fillStyle = T.gold; ctx.fill(); ctx.fillStyle = T.ink; ctx.fillText('START HERE', c.x + c.w - 14 - w + 8, c.y + 27.5); }
      y += 7;
      ctx.font = f(16); ctx.fillStyle = T.body; c.desc.forEach(l => { y += 22; ctx.fillText(l, c.x + 18, y - 4); });
      ctx.font = f(15, 600); ctx.fillStyle = T.tip; c.tip.forEach(l => { y += 21; ctx.fillText(l, c.x + 18, y - 4); });
      ctx.restore();
    });
  }

  function drawSeq(t) {
    const B = L.body;
    const activeMsg = M.items.findIndex((_, i) => itemState(i, t).active);
    B.actors.forEach((a, k) => {
      const col = T.palette[k % T.palette.length], x = B.ax[k] - B.boxW / 2;
      const on = activeMsg >= 0 && (B.msgs[activeMsg].a === k || B.msgs[activeMsg].b === k);
      ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.moveTo(B.ax[k], B.boxH); ctx.lineTo(B.ax[k], B.h); ctx.lineWidth = 2; ctx.strokeStyle = T.line; ctx.stroke(); ctx.setLineDash([]);
      rr(x, 0, B.boxW, B.boxH, 10); ctx.fillStyle = on ? tint(col, 0.22) : T.panel; ctx.fill(); ctx.lineWidth = on ? 3 : 2; ctx.strokeStyle = col; ctx.stroke();
      ctx.font = f(16, 700); ctx.fillStyle = T.text; ctx.textAlign = 'center';
      const lines = B.aLines[k], y0 = B.boxH / 2 - (lines.length * 20) / 2 + 15;
      lines.forEach((l, j) => ctx.fillText(l, B.ax[k], y0 + j * 20)); ctx.textAlign = 'left';
    });
    B.msgs.forEach(m => {
      const st = itemState(m.i, t); if (!st.started) return;
      const col = m.color, y = m.arrowY;
      const pts = m.self ? [[m.x1, y], [m.x1 + 46, y], [m.x1 + 46, y + 30], [m.x1, y + 30]] : [[m.x1, y], [m.x2, y]];
      drawWire(pts, st.wire, col, st.wire < 1 || st.active);
      if (st.wire >= 1) {
        const e = pts[pts.length - 1], p = pts[pts.length - 2], dir = Math.sign(e[0] - p[0]) || 1;
        ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[0] - 12 * dir, e[1] - 7); ctx.lineTo(e[0] - 12 * dir, e[1] + 7); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      }
      ctx.save(); ctx.globalAlpha = st.card;
      ctx.font = f(16, 700); ctx.fillStyle = T.text; ctx.textAlign = 'center';
      m.label.forEach((l, j) => {
        const ly = m.y + 6 + (j + 1) * 20 - 4;
        if (j === 0) { const num = pad2(m.i) + '  ', rest = l.slice(pad2(m.i).length + 1), wN = ctx.measureText(num).width, wR = ctx.measureText(rest).width, x0 = m.lx - (wN + wR) / 2;
          backing(x0, ly, wN + wR, 20);
          ctx.textAlign = 'left'; ctx.fillStyle = col; ctx.fillText(num, x0, ly); ctx.fillStyle = T.text; ctx.fillText(rest, x0 + wN, ly); ctx.textAlign = 'center'; }
        else { const w = ctx.measureText(l).width; backing(m.lx - w / 2, ly, w, 20); ctx.fillStyle = T.text; ctx.fillText(l, m.lx, ly); }
      });
      ctx.font = f(14); ctx.fillStyle = T.muted;
      const dy = y + (m.self ? 30 : 0) + 10;
      m.desc.forEach((l, j) => { const w = ctx.measureText(l).width, ly = dy + (j + 1) * 18 - 3; backing(m.dx - w / 2, ly, w, 18); ctx.fillStyle = T.muted; ctx.fillText(l, m.dx, ly); });
      ctx.textAlign = 'left'; ctx.restore();
    });
  }

  function draw(t) {
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    drawHead(t);
    ctx.save(); ctx.translate(L.body.x, L.body.y); ctx.scale(L.body.s, L.body.s);
    (M.layout === 'sequence' ? drawSeq : drawTree)(t);
    ctx.restore();
    drawFoot(t);
  }

  // ---------- public API ----------
  // Must finish before load(), because layout measures text. Returns false if the file is not a usable font.
  async function useFont(model) {
    userFont = false;
    if (!model.fontData) return true;
    try {
      const bytes = Uint8Array.from(atob(model.fontData), ch => ch.charCodeAt(0));
      const face = new FontFace('flowclipUser', bytes.buffer, model.fontWeight ? { weight: model.fontWeight } : {});
      await face.load(); document.fonts.add(face); userFont = true;
      return true;
    } catch { return false; }
  }
  function load(model) {
    M = model; T = M.colors || THEMES[M.theme] || THEMES.dark;
    SANS = userFont ? '"flowclipUser", ' + SANS_DEFAULT : SANS_DEFAULT;
    if (M.colors) document.body.style.background = T.bg;
    cv = document.getElementById('c'); ctx = cv.getContext('2d');
    TL = timeline(); L = layout();
    draw(TL.total);
    return { warnings: L.warnings, duration: +TL.total.toFixed(2), scale: L.scale };
  }
  function cover() { draw(TL.total); return cv.toDataURL('image/png'); }

  async function encodeWith(fps, bitrate, hw) {
    const frames = Math.ceil(TL.total * fps), dur = Math.round(1e6 / fps);
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: cv.width, height: cv.height }, fastStart: 'in-memory' });
    let encErr = null, chunks = 0;
    const enc = new VideoEncoder({ output: (c, m) => { chunks++; muxer.addVideoChunk(c, m); }, error: e => { encErr = String(e); } });
    enc.configure({ codec: 'avc1.640028', width: cv.width, height: cv.height, bitrate, framerate: fps, hardwareAcceleration: hw });
    for (let i = 0; i < frames; i++) {
      if (encErr) break;
      draw(i / fps);
      const vf = new VideoFrame(cv, { timestamp: i * dur, duration: dur });
      enc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close();
      if (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 2));
    }
    try { await enc.flush(); } catch (e) { encErr = encErr || String(e); }
    if (encErr || chunks !== frames) throw new Error(`encoder (${hw}) failed: ${encErr || chunks + '/' + frames + ' frames'}`);
    muxer.finalize();
    return { buffer: muxer.target.buffer, frames };
  }
  async function encode(opts) {
    const fps = opts.fps || 30, bitrate = opts.bitrate || 8e6, t0 = performance.now();
    if (typeof VideoEncoder === 'undefined') throw new Error('This browser has no VideoEncoder (WebCodecs).');
    let out, mode = 'no-preference';
    try { out = await encodeWith(fps, bitrate, mode); }
    catch (e) { mode = 'prefer-software'; out = await encodeWith(fps, bitrate, mode); }
    const u = new Uint8Array(out.buffer); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { b64: btoa(s), frames: out.frames, ms: Math.round(performance.now() - t0), encoder: mode, bytes: u.length };
  }
  // Animated GIF. One shared 255-colour palette (sampled from several moments of the
  // animation) plus index 255 as "unchanged since the last frame", so each frame only
  // stores the pixels that changed. Frames with no change extend the previous frame.
  function encodeGif(opts) {
    const fps = opts.fps || 15, width = Math.min(opts.width || cv.width, cv.width), t0 = performance.now();
    if (!window.gifenc) throw new Error('GIF encoder not loaded.');
    const { GIFEncoder, quantize, applyPalette } = window.gifenc;
    const w = Math.round(width), h = Math.round(cv.height * width / cv.width);
    const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
    const ox = oc.getContext('2d', { willReadFrequently: true });
    const grab = t => { draw(t); ox.clearRect(0, 0, w, h); ox.drawImage(cv, 0, 0, w, h); return ox.getImageData(0, 0, w, h).data; };

    // Palette: every 4th pixel of 12 moments spread over the animation.
    const samples = 12, step = 4 * 4, per = Math.ceil(w * h / 4);
    const pool = new Uint8Array(samples * per * 4);
    let o = 0;
    for (let s = 0; s < samples; s++) {
      const d = grab(TL.total * (s + 1) / samples);
      for (let i = 0; i < d.length && o < pool.length; i += step) { pool[o++] = d[i]; pool[o++] = d[i + 1]; pool[o++] = d[i + 2]; pool[o++] = 255; }
    }
    const pal = quantize(pool.subarray(0, o), 255);
    const KEEP = pal.length; // index used for "unchanged"
    const full = pal.concat([[255, 0, 255]]);
    while (full.length < 256) full.push([0, 0, 0]);

    const gif = GIFEncoder();
    const n = Math.ceil(TL.total * fps);
    const cs = i => Math.round(i * 100 / fps); // timestamps in 1/100 s, so delays add up exactly
    let prev = null, pending = null, written = 0;
    const flush = () => {
      if (!pending) return;
      gif.writeFrame(pending.idx, w, h, written === 0
        ? { palette: full, delay: pending.cs * 10, dispose: 1, repeat: 0 }
        : { delay: pending.cs * 10, dispose: 1, transparent: true, transparentIndex: KEEP });
      written++;
    };
    for (let i = 0; i < n; i++) {
      const idx = applyPalette(grab(i / fps), pal);
      const d = cs(i + 1) - cs(i);
      if (!prev) { pending = { idx, cs: d }; prev = idx; continue; }
      const out = new Uint8Array(idx.length); let changed = 0;
      for (let k = 0; k < idx.length; k++) { if (idx[k] === prev[k]) out[k] = KEEP; else { out[k] = idx[k]; changed++; } }
      if (!changed) { pending.cs += d; continue; }
      flush(); pending = { idx: out, cs: d }; prev = idx;
    }
    flush();
    gif.finish();
    const u = gif.bytes(); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { b64: btoa(s), frames: written, width: w, height: h, ms: Math.round(performance.now() - t0), bytes: u.length };
  }
  function play() {
    const t0 = performance.now();
    const tick = now => { draw(((now - t0) / 1000) % (TL.total + 0.5)); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  window.FLOWCLIP = { useFont, load, cover, encode, encodeGif, play, drawAt: t => draw(t) };
})();
