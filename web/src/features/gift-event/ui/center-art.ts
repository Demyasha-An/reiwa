const paths = {
  hub: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  rating: 'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 2v6m-5 1h10',
  games: 'M7 6h10q4 0 5 11 0 5-6-1H8q-6 6-6 1Q3 6 7 6ZM6 11h4m-2-2v4m7-1h.1m2-2h.1',
  points: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM10 17V7h3a3 3 0 0 1 0 6h-3m3 0 3 4',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21q0-6 8-6t8 6Z',
  copy: 'M9 9h12v12H9ZM5 15H3V3h12v2',
  gift: 'M2 9h20v4H2ZM4 13v8h16v-8M12 9v12m0-12Q2 9 5 4q4-4 7 5 3-9 7-5 3 5-7 5Z',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  next: 'm9 6 6 6-6 6',
  back: 'M19 12H5m6-7-7 7 7 7',
};

export function glyph(name: keyof typeof paths) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}

const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('');

// Панорама привязана к правому краю: циферблат остаётся в кадре даже на узком экране.
export function winter() {
  const tree = (x: number, y: number, scale: number) => `<g transform="translate(${x} ${y}) scale(${scale})">
    ${repeat(4, i => `<g transform="translate(0 ${-i * 20}) scale(${1 - i * .16})">
    <path d="M0-56 -27 0Q0 9 27 0Z" fill="#23194f"/>
    <path d="M0-56 -24-7Q-12-7-6-13L-8-8Q3-10 8-17L22-10Z" fill="#c6bdff"/></g>`)}</g>`;
  const homes = repeat(8, i => `<g transform="translate(${190 + i*55} ${209 - i*13%27})">
    <path d="M0 0 26-30 54 0V61H0Z" fill="${i%2 ? '#413175' : '#2b205e'}"/>
    <path d="M-4 0 26-30 57 0" fill="none" stroke="#cbc2ff" stroke-width="6"/>
    <circle cy="-7" cx="26" r="5" fill="#ffeaab"/>
    ${repeat(3,j=>`<rect x="${7+j*16}" y="10" width="8" height="14" rx="3" fill="#ffbf81"/>`)}</g>`);
  return `<svg viewBox="0 0 600 300" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="dusk"><stop stop-color="#f8a8ff"/><stop offset=".5" stop-color="#8551e3"/><stop offset="1" stop-color="#281555"/></radialGradient>
      <linearGradient id="roof" x2="1" y2=".6"><stop stop-color="#ffe4ff"/><stop offset=".6" stop-color="#ad8cf7"/><stop offset=".61" stop-color="#5a37af"/></linearGradient>
      <radialGradient id="lightbeam"><stop stop-color="#fff5a8"/><stop offset="1" stop-color="#ffab51" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="474" cy="169" rx="365" ry="261" fill="url(#dusk)"/>
    <circle cx="505" cy="119" r="72" fill="#fff1df"/>
    <path d="M0 153 126 116 167 200 319 115 358 154 410 108 530 173 600 111V300H0Z" fill="#9266dd"/>
    <path d="m295 129 24-14 39 39-35-20-4 6-6-10ZM562 145l38-35v36l-11-14Z" fill="#dbc2ff"/>
    ${homes}
    <g transform="translate(475 132)">
      <path d="M-32-31H32V106H-32" fill="#32236b"/><path d="M15-31H32V106H15" fill="#211545"/>
      <path d="M-39-34 0-102 39-34Z" fill="url(#roof)"/>
      <path d="M-38-33H38M-37 34H37" stroke="#ede2ff" stroke-width="7" stroke-linecap="round"/>
      <circle cy="-103" r="27" fill="url(#lightbeam)"/><path d="M0-117 4-107 15-106 6-99 9-89 0-95-9-89-6-99-15-106-4-107Z" fill="#ffed99"/>
      <circle r="49" fill="url(#lightbeam)"/><circle r="26" stroke="#ffbf65" stroke-width="3" fill="#fff4c4"/>
      ${repeat(12,i=>`<path transform="rotate(${i*30})" d="M0-20v4" stroke="#a36149" stroke-width="2"/>`)}
      <path d="M-10-10 0 0V-16" fill="none" stroke="#4c295b" stroke-width="4" stroke-linecap="round"/>
      ${repeat(3,i=>`<rect x="${i*16-20}" y="50" width="9" height="31" rx="5" fill="#ffda91"/>`)}
    </g>
    <path d="M0 204 100 222Q242 194 415 235T600 213V300H0" fill="#a28ae9"/>
    ${tree(523,240,1.1)}${tree(582,253,1.85)}${tree(343,249,1.35)}${tree(300,259,.84)}
    <path d="M0 240 100 258Q248 224 365 256T600 230V300H0" fill="#6350ad"/>
    <path d="M0 269 200 292Q330 269 472 283T600 252V300H0" fill="#392875"/>
    <g fill="#fff">${repeat(96,i=>`<circle cx="${(i*137)%600}" cy="${i*i*11%293}" r="${.6+i%4*.49}" opacity="${.4+i%6*.1}"/>`)}
    ${repeat(9,i=>`<path transform="translate(${270+i*73%325} ${24+i*29%210})" d="M0-7 1-1 6 0 1 1 0 7-1 1-6 0-1-1Z"/>`)}</g>
  </svg>`;
}
