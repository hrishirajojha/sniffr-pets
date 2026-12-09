() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity || 1) > 0.05; };
  const label = (el) => (el.dataset.testid ? `[${el.dataset.testid}]` : el.tagName.toLowerCase() + '.' + [...el.classList].slice(0, 3).join('.')) + ' "' + (el.innerText || '').trim().slice(0, 40).replace(/\n/g, ' / ') + '"';
  const rule = [], fonts = [];
  document.querySelectorAll('.f-display, .f-hero').forEach((el) => {
    if (!vis(el) || !(el.innerText || '').trim()) return;
    const cs = getComputedStyle(el); const fs = parseFloat(cs.fontSize); const fam = cs.fontFamily.replace(/["']/g, '');
    const isSniffr = fam.startsWith('Sniffr Display'); const isGluten = fam.startsWith('Gluten');
    fonts.push(`${Math.round(fs)}px ${isSniffr ? 'SD' : isGluten ? 'G' : fam.split(',')[0]} ${label(el)}`);
    if (fs >= 28 && !isSniffr) rule.push(`>=28 not SD: ${fs}px ${fam.split(',')[0]} ${label(el)}`);
    if (fs < 28 && !isGluten) rule.push(`<28 not Gluten: ${fs}px ${fam.split(',')[0]} ${label(el)}`);
  });
  const over = [];
  const W = window.innerWidth;
  document.querySelectorAll('body *').forEach((el) => {
    if (['SCRIPT', 'STYLE', 'svg', 'path', 'CANVAS', 'IMG', 'INPUT', 'TEXTAREA'].includes(el.tagName)) return;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!hasText || !vis(el)) return;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (el.closest('[aria-hidden="true"]')) return;
    const clip = cs.overflowX !== 'visible' || cs.overflow !== 'visible';
    const ell = cs.textOverflow === 'ellipsis';
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) over.push(`${clip ? (ell ? 'TRUNC' : 'CLIP') : 'OVERFLOW'} sw=${el.scrollWidth} cw=${el.clientWidth} ${label(el)}`);
    if (r.right > W + 1 && r.left < W) over.push(`OFFSCREEN right=${Math.round(r.right)} ${label(el)}`);
    // text range wider than nearest clipping/card ancestor
    let p = el.parentElement; let depth = 0;
    while (p && depth < 6) { const pc = getComputedStyle(p); if (pc.overflow !== 'visible' || pc.overflowX !== 'visible') break; p = p.parentElement; depth++; }
    if (p && p !== document.body && p !== document.documentElement) {
      const range = document.createRange(); range.selectNodeContents(el); const tr = range.getBoundingClientRect(); const pr = p.getBoundingClientRect();
      const pc2 = getComputedStyle(p);
      if (tr.height > 0 && (pc2.overflow === 'hidden' || pc2.overflowY === 'hidden' || pc2.overflow === 'clip') && tr.bottom > pr.bottom + 2 && tr.top < pr.bottom) over.push(`V-CLIPPED by ${label(p).slice(0, 50)} text_bottom=${Math.round(tr.bottom)} box_bottom=${Math.round(pr.bottom)} ${label(el)}`);
      if (tr.width > 0 && (tr.right > pr.right + 2 || tr.left < pr.left - 2) && pr.width > 0 && pr.width < W + 5) over.push(`ESCAPES clipper ${label(p).slice(0, 50)} text=${Math.round(tr.left)}-${Math.round(tr.right)} box=${Math.round(pr.left)}-${Math.round(pr.right)} ${label(el)}`);
    }
  });
  return { rule, over: [...new Set(over)], fonts, docOverflowX: document.documentElement.scrollWidth > W + 1 ? document.documentElement.scrollWidth : 0 };
}
