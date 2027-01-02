// O desenho da guitarra no braço (#169): faixas de cordel em volta do antebraço, cada uma com a cor e a figura da corda. A mão que toca fica por cima delas.
const INK = '#140a0c', CAL = '#ffe9c0';
const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]], TIP = [8, 12, 16, 20];
const turn = (n, r, k = 1, a0 = -Math.PI / 2) => Array.from({ length: n }, (_, i) => { const a = a0 + i * 2 * Math.PI / n, q = i % 2 ? r * k : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
/** As figuras dos pinos, como em tools/motifs.py, de -1 a 1: mandacaru, sol, estrela e asa-branca. */
function figure(c, l, r) {
  const shape = pts => { c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * r, y * r)); c.closePath(); c.fill(); }, line = (w, ...pts) => { c.lineWidth = w * r; c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * r, y * r)); c.stroke(); };
  c.fillStyle = c.strokeStyle = INK; c.lineCap = c.lineJoin = 'round';
  if (l === 0) { line(0.44, [0, -0.75], [0, 0.85]); line(0.3, [0, 0.35], [-0.6, 0.35], [-0.6, -0.25]); line(0.3, [0, 0.05], [0.6, 0.05], [0.6, -0.5]); }
  else if (l === 1) { shape(turn(24, 1, 0.62)); c.fillStyle = CAL; c.beginPath(); c.arc(0, 0, r * 0.34, 0, 7); c.fill(); }
  else if (l === 2) shape(turn(10, 1, 0.42));
  else { shape([[-0.95, 0.1], [-0.45, -0.7], [-0.05, -0.05], [0.5, -0.8], [0.45, 0.05], [0.95, 0.3], [0.35, 0.42], [-0.1, 0.8], [-0.15, 0.35]]); }
}

/** spots: onde cada dedo pousou, em pontos da tela; tall: a grossura do braço; held: as cores tocadas; from: onde está a mão que toca, para a figura ficar do outro lado, fora de baixo do dedo. */
export function drawBands(c, spots, tall, held, hue, from = [0, 1e6]) {
  const n = spots.length, mx = spots.reduce((v, q) => v + q[0], 0) / n, my = spots.reduce((v, q) => v + q[1], 0) / n;
  let xx = 0, xy = 0, yy = 0;
  for (const [x, y] of spots) { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); yy += (y - my) ** 2; }
  let angle = Math.atan2(2 * xy, xx - yy) / 2;
  if ((spots[n - 1][0] - spots[0][0]) * Math.cos(angle) + (spots[n - 1][1] - spots[0][1]) * Math.sin(angle) < 0) angle += Math.PI;      // as cores sempre crescem nesse rumo
  const cos = Math.cos(angle), sin = Math.sin(angle), h = tall / 2, step = tall / 8;      // o rumo do braço é o dos dedos pousados
  const at = spots.map(([x, y]) => (x - mx) * cos + (y - my) * sin);
  for (let i = 1; i < n; i++) at[i] = Math.max(at[i], at[i - 1] + step);      // dedo torto não faz faixa ao contrário
  const gap = (at[n - 1] - at[0]) / (n - 1) || tall * 0.5, side = (from[1] - my) * cos - (from[0] - mx) * sin > 0 ? -1 : 1;
  const cuts = [at[0] - Math.abs(gap) / 2, ...at.slice(1).map((v, i) => (v + at[i]) / 2), at[n - 1] + Math.abs(gap) / 2];
  c.save(); c.translate(mx, my); c.rotate(angle); c.lineJoin = 'round';
  const band = l => {
    const lit = held >> l & 1, u0 = cuts[l], u1 = cuts[l + 1], edge = (u, dir) => Array.from({ length: 9 }, (_, i) => [u + (i % 2 ? step * 0.4 : -step * 0.4), dir * (i * step - h)]);
    c.beginPath(); [...edge(u1, 1), ...edge(u0, -1)].forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](u, v)); c.closePath();
    c.globalAlpha = lit ? 1 : 0.74; c.fillStyle = hue(l); c.fill(); c.globalAlpha = 1;
    c.lineWidth = tall * (lit ? 0.06 : 0.03); c.strokeStyle = lit ? CAL : INK; c.stroke();
    const r = Math.min((u1 - u0) * 0.36, tall * 0.17);
    c.save(); c.translate((u0 + u1) / 2, side * (h - r * 1.5)); c.rotate(-angle); figure(c, l, r); c.restore();
  };
  spots.forEach((_, l) => { if (!(held >> l & 1)) band(l); });
  spots.forEach((_, l) => { if (held >> l & 1) band(l); });
  c.restore();
}

let layer = null;
/** A mão que toca, os pontos dela já em pontos da tela, recorta as faixas: o braço fica embaixo dos dedos. */
export function drawArm(c, w, h, spots, tall, held, hue, hand, size) {
  layer ??= document.createElement('canvas');
  if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; }
  const o = layer.getContext('2d');
  o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h);
  drawBands(o, spots, tall, held, hue, hand?.[0]);
  if (hand) {
    o.globalCompositeOperation = 'destination-out'; o.lineCap = o.lineJoin = 'round'; o.lineWidth = size * 0.2;
    for (const b of BONES) { o.beginPath(); b.forEach((i, n) => o[n ? 'lineTo' : 'moveTo'](...hand[i])); o.stroke(); }
    o.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, n) => o[n ? 'lineTo' : 'moveTo'](...hand[i])); o.fill();
  }
  c.drawImage(layer, 0, 0);
}
/** Um aro na ponta de cada dedo que toca, na cor dele. */
export function drawRings(c, hand, order, held, hue, r) {
  order.forEach((f, l) => { const lit = held >> l & 1; c.beginPath(); c.arc(...hand[TIP[f]], r * (lit ? 1.8 : 1.3), 0, 7); c.lineWidth = r * 0.7; c.strokeStyle = INK; c.stroke(); c.lineWidth = r * 0.36; c.strokeStyle = lit ? CAL : hue(l); c.stroke(); });
}
