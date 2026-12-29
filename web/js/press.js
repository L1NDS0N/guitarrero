// O toque que cai no vazio, rente a um botão miúdo, vale nele: o alvo tem no mínimo 48 px, como em Game.at, no Android (#192)
const LEAST = 48, SKIP = 'button, a, input, select, textarea, label, summary, canvas, [role]:not(dialog, [role=group], [role=tabpanel], [role=status])';

export function nearest(x, y, boxes) {
  let best = -1, min = Infinity;
  boxes.forEach((b, i) => {
    const dx = Math.max(0, b.left - x, x - b.right), dy = Math.max(0, b.top - y, y - b.bottom);
    if (dx > Math.max(0, (LEAST - b.width) / 2) || dy > Math.max(0, (LEAST - b.height) / 2) || dx + dy >= min) return;
    min = dx + dy; best = i;
  });
  return best;
}

export function reach() {
  document.addEventListener('click', e => {
    if (!e.isTrusted || !e.detail || e.target.closest(SKIP)) return;
    const all = [...(e.target.closest('dialog') ?? document).querySelectorAll('button')].filter(b => b.getClientRects().length && !b.disabled), boxes = all.map(b => b.getBoundingClientRect()), i = nearest(e.clientX, e.clientY, boxes);
    if (i < 0) return;
    const { left, right, top, bottom } = boxes[i], on = document.elementFromPoint(Math.min(right - 2, Math.max(left + 2, e.clientX)), Math.min(bottom - 2, Math.max(top + 2, e.clientY)));
    if (all[i].contains(on)) all[i].click();          // coberto por outra coisa, ou rolado para fora, não vale
  });
}
