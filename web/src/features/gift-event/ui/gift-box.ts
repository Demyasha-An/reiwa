/**
 * Подарочная коробка вместо ступени пьедестала: стеклянная, с крышкой, лентами и пышным бантом.
 * rank 1 — самая крупная, 2 и 3 — меньше. Стекло — фиолетовое d3mvpn, ленты различают места.
 */
type Point = readonly [number, number];

const TONES = [
  { glass: ['#f0dcff', '#a855f7', '#5b21b6', '#2a0d63'], ribbon: ['#fff4c9', '#ffca4f', '#b26f08'] },
  { glass: ['#f3eeff', '#a78bfa', '#6445cf', '#33208a'], ribbon: ['#ffffff', '#d9e0ff', '#7c87c4'] },
  { glass: ['#e4dcff', '#8f73f2', '#4a35ad', '#251867'], ribbon: ['#ffe6f0', '#ff8fbe', '#b53a75'] },
];

export function giftBox(rank: number) {
  const index = Math.min(Math.max(Math.trunc(rank) || 3, 1), 3) - 1;
  const [light, mid, dark, deep] = TONES[index]!.glass;
  const [rLight, rMid, rDark] = TONES[index]!.ribbon;
  // Геометрия: лицевая сторона W×H, глубина (D, −DY), крышка с нахлёстом O и высотой LH.
  const W = 120;
  const H = [104, 88, 76][index]!;
  const BOW = [62, 54, 48][index]!;
  const D = 30, DY = 19, O = 9, LH = 30, M = 6, RW = 24;
  const bx = M + O;
  const top = M + BOW + DY / 2;
  const bodyTop = top + LH;
  const bottom = bodyTop + H;
  const cx = bx + W / 2 + D / 2;
  const cy = top - DY / 2;
  const lw = W * 0.5;
  const lh = BOW * 0.9;
  const id = `gift${index + 1}`;
  const f = (value: number) => Number(value.toFixed(1));
  const at = (x: number, y: number) => `${f(x)} ${f(y)}`;

  const ribbonFront = (y: number, h: number) => `
    <rect x="${bx + W / 2 - RW / 2}" y="${y}" width="${RW}" height="${h}" fill="url(#${id}-ribbon)"/>
    <path d="M${bx + W / 2 - RW / 2 + 3} ${y}v${h}M${bx + W / 2 + RW / 2 - 3} ${y}v${h}" stroke="${rDark}" stroke-opacity=".4" stroke-width="1.5"/>
    <path d="M${bx + W / 2 - RW / 2 + 7} ${y}v${h}" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>`;
  // Лента на боковой грани: полоса вдоль глубины.
  const ribbonSide = (x0: number, y0: number, h: number) => {
    const a = 0.34, b = 0.66;
    return `<polygon points="${f(x0 + D * a)},${f(y0 - DY * a)} ${f(x0 + D * b)},${f(y0 - DY * b)} ${f(x0 + D * b)},${f(y0 - DY * b + h)} ${f(x0 + D * a)},${f(y0 - DY * a + h)}" fill="url(#${id}-ribbonBack)"/>`;
  };
  // Петля банта: dir −1 — влево, 1 — вправо.
  const loop = (dir: number) => {
    const x = (k: number) => cx + dir * lw * k;
    return `M${at(cx, cy)}C${at(x(0.15), cy - lh * 1.02)} ${at(x(1.03), cy - lh * 1.1)} ${at(x(1), cy - lh * 0.5)}C${at(x(0.98), cy - lh * 0.02)} ${at(x(0.36), cy + lh * 0.08)} ${at(cx, cy)}Z`;
  };
  const hole = (dir: number) => {
    const x = (k: number) => cx + dir * lw * k;
    return `M${at(x(0.46), cy - lh * 0.44)}C${at(x(0.5), cy - lh * 0.8)} ${at(x(0.84), cy - lh * 0.82)} ${at(x(0.84), cy - lh * 0.5)}C${at(x(0.84), cy - lh * 0.28)} ${at(x(0.62), cy - lh * 0.24)} ${at(x(0.46), cy - lh * 0.44)}Z`;
  };
  const crease = (dir: number) => {
    const x = (k: number) => cx + dir * lw * k;
    return `M${at(x(0.26), cy - lh * 0.5)}Q${at(x(0.56), cy - lh * 0.8)} ${at(x(0.87), cy - lh * 0.68)}`;
  };
  // Концы ленты с фигурным срезом: спадают с узла на крышку.
  const tail = (dir: number, scale: number) => {
    const knotTop: Point = [cx + dir * 2, cy - 3];
    const knotBottom: Point = [cx + dir * 13, cy + 1];
    const endTop: Point = [cx + dir * W * 0.3 * scale, top + LH * 0.72 * scale + (1 - scale) * 10];
    const endBottom: Point = [cx + dir * W * 0.17 * scale, top + LH * 0.98 * scale + (1 - scale) * 10];
    const mx = (endTop[0] + endBottom[0]) / 2;
    const my = (endTop[1] + endBottom[1]) / 2;
    const length = Math.hypot(cx - mx, cy - my);
    const notch: Point = [mx + (cx - mx) / length * 7, my + (cy - my) / length * 7];
    return `M${at(knotTop[0], knotTop[1])}L${at(endTop[0], endTop[1])}L${at(notch[0], notch[1])}L${at(endBottom[0], endBottom[1])}L${at(knotBottom[0], knotBottom[1])}Z`;
  };
  const star = (x: number, y: number, r: number) =>
    `<path transform="translate(${f(x)} ${f(y)})" d="M0 ${-r}Q0 0 ${r} 0Q0 0 0 ${r}Q0 0 ${-r} 0Q0 0 0 ${-r}Z" fill="#fff"/>`;

  return `<svg viewBox="0 0 ${M + W + O * 2 + D + M} ${bottom + 14}" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-front" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${light}"/><stop offset=".45" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
      <linearGradient id="${id}-lid" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
      <linearGradient id="${id}-side" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${dark}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
      <linearGradient id="${id}-top" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".35" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
      <linearGradient id="${id}-ribbon" x1="0" y1="0" x2="1" y2="0"><stop stop-color="${rLight}"/><stop offset=".55" stop-color="${rMid}"/><stop offset="1" stop-color="${rDark}"/></linearGradient>
      <linearGradient id="${id}-bow" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${rLight}"/><stop offset=".6" stop-color="${rMid}"/><stop offset="1" stop-color="${rDark}"/></linearGradient>
      <linearGradient id="${id}-ribbonBack" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${rMid}"/><stop offset="1" stop-color="${rDark}"/></linearGradient>
      <radialGradient id="${id}-glow"><stop stop-color="${light}" stop-opacity=".8"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}-shadow"><stop stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}-body"><rect x="${bx}" y="${bodyTop}" width="${W}" height="${H}"/></clipPath>
    </defs>
    <ellipse cx="${cx}" cy="${bottom + 3}" rx="${W * 0.62 + D / 2}" ry="10" fill="url(#${id}-shadow)"/>
    <polygon points="${bx + W},${bodyTop} ${bx + W + D},${bodyTop - DY} ${bx + W + D},${bottom - DY} ${bx + W},${bottom}" fill="url(#${id}-side)"/>
    ${ribbonSide(bx + W, bodyTop, H)}
    <rect x="${bx}" y="${bodyTop}" width="${W}" height="${H}" rx="3" fill="url(#${id}-front)"/>
    <g clip-path="url(#${id}-body)">
      <ellipse cx="${bx + W / 2}" cy="${bottom}" rx="${W * 0.55}" ry="${H * 0.3}" fill="url(#${id}-glow)"/>
      <path d="M${bx + 10} ${bodyTop}H${bx + W * 0.4}L${bx + W * 0.2} ${bottom}H${bx + 10}Z" fill="#fff" fill-opacity=".13"/>
      <rect x="${bx + W - 12}" y="${bodyTop}" width="12" height="${H}" fill="${deep}" fill-opacity=".28"/>
      <rect x="${bx}" y="${bodyTop}" width="${W}" height="8" fill="${deep}" fill-opacity=".4"/>
    </g>
    ${ribbonFront(bodyTop, H)}
    <rect x="${bx + 7}" y="${bodyTop + 14}" width="6" height="${H * 0.5}" rx="3" fill="#fff" fill-opacity=".5"/>
    <rect x="${bx}" y="${bodyTop}" width="${W}" height="${H}" rx="3" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>
    <polygon points="${bx + W + O},${top} ${bx + W + O + D},${top - DY} ${bx + W + O + D},${top - DY + LH} ${bx + W + O},${top + LH}" fill="url(#${id}-side)"/>
    ${ribbonSide(bx + W + O, top, LH)}
    <polygon points="${bx - O},${top} ${bx - O + D},${top - DY} ${bx + W + O + D},${top - DY} ${bx + W + O},${top}" fill="url(#${id}-top)" stroke="#fff" stroke-opacity=".7" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="${bx - O + D * 0.38},${top - DY * 0.38} ${bx + W + O + D * 0.38},${top - DY * 0.38} ${bx + W + O + D * 0.62},${top - DY * 0.62} ${bx - O + D * 0.62},${top - DY * 0.62}" fill="url(#${id}-ribbon)"/>
    <polygon points="${bx + W / 2 - RW / 2},${top} ${bx + W / 2 + RW / 2},${top} ${bx + W / 2 + RW / 2 + D},${top - DY} ${bx + W / 2 - RW / 2 + D},${top - DY}" fill="url(#${id}-ribbon)"/>
    <rect x="${bx - O}" y="${top}" width="${W + O * 2}" height="${LH}" rx="5" fill="url(#${id}-lid)"/>
    ${ribbonFront(top, LH)}
    <rect x="${bx - O + 6}" y="${top + 5}" width="${(W + O * 2) * 0.5}" height="5" rx="2.5" fill="#fff" fill-opacity=".55"/>
    <rect x="${bx - O}" y="${top}" width="${W + O * 2}" height="${LH}" rx="5" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1.2"/>
    <ellipse cx="${cx}" cy="${cy + 3}" rx="${lw * 0.55}" ry="6" fill="${deep}" fill-opacity=".45"/>
    ${[-1, 1].map(dir => `<path transform="translate(${dir * D * 0.32} ${-DY * 0.62}) translate(${cx} ${cy}) scale(.7) translate(${-cx} ${-cy})" d="${loop(dir)}" fill="url(#${id}-ribbonBack)" stroke="${rDark}" stroke-opacity=".6" stroke-width="1.5"/>`).join('')}
    <path d="${tail(-1, 1)}" fill="url(#${id}-bow)" stroke="${rDark}" stroke-opacity=".6" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="${tail(1, 0.86)}" fill="url(#${id}-bow)" stroke="${rDark}" stroke-opacity=".6" stroke-width="1.2" stroke-linejoin="round"/>
    ${[-1, 1].map(dir => `<path d="${loop(dir)}" fill="url(#${id}-bow)" stroke="${rDark}" stroke-opacity=".7" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="${hole(dir)}" fill="${rDark}" fill-opacity=".5"/>
    <path d="${crease(dir)}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="3" stroke-linecap="round"/>`).join('')}
    <ellipse cx="${cx}" cy="${cy - lh * 0.1}" rx="${W * 0.1}" ry="${lh * 0.21}" fill="url(#${id}-bow)" stroke="${rDark}" stroke-opacity=".7" stroke-width="1.5"/>
    <path d="M${at(cx - W * 0.05, cy - lh * 0.2)}q${W * 0.05} ${-lh * 0.07} ${W * 0.1} 0" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.5" stroke-linecap="round"/>
    ${star(bx - O + 4, top - BOW * 0.62, 7)}${star(bx + W + O + D * 0.7, top - DY - 8, 5)}${star(bx + W * 0.82, bottom - H * 0.2, 4)}
    <circle cx="${bx + W * 0.18}" cy="${bottom - H * 0.12}" r="2" fill="#fff" fill-opacity=".8"/>
    <circle cx="${bx + W + O + D * 0.2}" cy="${bodyTop + H * 0.3}" r="1.8" fill="#fff" fill-opacity=".7"/>
  </svg>`;
}
