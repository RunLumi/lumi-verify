// A passing check, the hidden mutation, and the underlying circuit.
// All three planes render with the first HTML paint, without a canvas runtime.
const repeat = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join('');
const plane = 'matrix(1 .49 -1 .49 0 0)';
const corners = draw => repeat(4, i => `<g transform="rotate(${90 * i})">${draw}</g>`);
const gradient = (id, stops, coords = '') =>
  `<linearGradient id="${id}" ${coords}>${stops.map(([at, color, alpha = 1]) =>
    `<stop offset="${at}%" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')}</linearGradient>`;

const defs = `
  <filter id="blur"><feGaussianBlur stdDeviation="13"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="haze" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
  ${gradient('glass', [[0,'#82bfff',.5],[18,'#f5faff',.95],[38,'#bbddff',.68],[64,'#f9fdff',.94],[90,'#bbdbff',.82],[100,'#83c6ff',.68]], 'x2="100%" y2="70%"')}
  ${gradient('rim', [[0,'#428ce0'],[1,'#b0e2ff'],[3,'#effbff'],[14,'#69b0ff'],[17,'#c3eaff'],[28,'#4f97f3'],[46,'#bde4ff'],[49,'#74b5fa'],[50,'#e2f6ff'],[51,'#3389e4'],[54,'#1766d8'],[67,'#79bbff'],[85,'#cedfff'],[87,'#86c6ff'],[97,'#3b8cde'],[99,'#bafaff'],[100,'#317fdf']])}
  ${gradient('blueGlass', [[0,'#0c6ceb'],[20,'#209cfa'],[55,'#216cfd'],[87,'#0d52e6'],[100,'#196dfb']], 'x1="35%" x2="80%" y2="100%"')}
  ${gradient('blueEdge', [[0,'#186fee'],[1,'#59d9ff'],[3,'#0050cc'],[21,'#1f82fc'],[25,'#52b3ff'],[27,'#0f74ff'],[49,'#0750de'],[50,'#4acfff'],[51,'#0232ba'],[63,'#052c9f'],[88,'#1654d2'],[96,'#00329b'],[99,'#0076fc'],[100,'#113cb9']])}
  ${gradient('tileSurface', [[0,'#d9eeff'],[42,'#f7fcff'],[95,'#bddfff']], 'x2="100%" y2="85%"')}
  ${gradient('fault', [[0,'#ffba57'],[42,'#ff782b'],[100,'#ff4a0c']], 'x2="50%" y2="100%"')}
  ${gradient('tickEdge', [[0,'#155dff'],[15,'#003ad1'],[30,'#0759e3'],[41,'#29a6ff'],[43,'#002cad'],[58,'#0035aa'],[90,'#0041ea'],[98,'#1a82ff'],[100,'#0638ae']])}
  ${gradient('tickFace', [[0,'#56caff'],[30,'#168dff'],[55,'#0054fa'],[85,'#287bff'],[100,'#0a55ff']], 'x1="65%" y1="0%" x2="35%" y2="100%"')}
  <pattern id="etch" patternUnits="userSpaceOnUse" width="16" height="16">
    <path d="M16 0H0V16" stroke="#4389e7" stroke-width=".85" opacity=".42"/>
    <path d="M16 1H1V16" stroke="white" stroke-width="1.2" opacity=".86"/>
  </pattern>
  <pattern id="micro" patternUnits="userSpaceOnUse" width="5" height="5">
    <circle cx="2.5" cy="2.5" r=".86" fill="#e6fcff"/>
  </pattern>
  <g id="via">
    <circle r="6" fill="#70beff" stroke="white"/>
    <circle r="4.25" fill="#1762b5" stroke="#4687e7"/>
    <circle cy="1" r="3.5" fill="#cbe8ff"/><circle r="1.4" fill="#5599e9"/>
  </g>
  <g id="tile">
    <path d="M-25 0L0 10 25 0V13L0 25 -25 13Z" fill="#73aefa" stroke="#669cf1" stroke-linejoin="round"/>
    <path d="M-25 0L0 10V25L-25 13Z" fill="#aed8ff"/>
    <path d="M-25 0L0 12.25 25 0 0-12.25Z" fill="url(#tileSurface)" stroke="#f9ffff" stroke-width="1.15" stroke-linejoin="round"/>
    <path d="M0 13v11" stroke="white" opacity=".69"/>
  </g>
  <path id="tick" d="M-102-6l25-12q3-1.5 6 0l43 21 95-46q3-1.5 6 0L98-31q4 2 0 4L-25 33q-3 1.5-6 0L-102-2q-4-2 0-4Z"/>
  <path id="outline" d="M-220-6L-13-107.43Q0-114 13-107.43L220-6Q232 0 220 6L13 107.43Q0 114-13 107.43L-220 6Q-232 0-220-6Z"/>
  <path id="wall" d="M-226 0V14Q-226 17-220 20L-13 121.43Q0 128 13 121.43L220 20Q226 17 226 14V0L0 98Z"/>
  <g id="traces" stroke="#aff4ff" stroke-width="1.2">
    ${repeat(8, i => `<path d="M${-44+i*8} -42v-${12+i*2}l-18-18V-96h-9"/><circle cx="${-71+i*8}" cy="-96" r="1.8" fill="white"/>`)}
    <path d="M-98-75h18l24 24v13h-39m-1-3h28l-28-28m130-29v23l-18 18v14m7 0v-12l18-18v-19m6 0v21L30-54v12"/>
    <path d="M-55-101h64m44 0h29M-98-49h19"/>
    <rect x="54" y="-90" width="38" height="34" fill="url(#micro)" stroke="none"/>
    ${repeat(9, i => `<path stroke-width="2.7" d="M${-26+i*6}-105v-7"/>`)}
  </g>`;

function plate(blue = false) {
  return `
    <use href="#wall" fill="url(#${blue?'blueEdge':'rim'})" stroke="${blue?'#055be1':'#689fea'}"/>
    <use href="#outline" y="11" fill="none" stroke="#e9fcff" stroke-width="1.4" opacity=".72"/>
    <use href="#outline" y="5" fill="none" stroke="white" opacity=".58"/>
    <use href="#outline" fill="url(#${blue?'blueGlass':'glass'})" stroke="${blue?'#209cff':'#75affd'}" stroke-width="1.6"/>
    <use href="#outline" transform="scale(.994)" stroke="white" stroke-width="1.6"/>
    <use href="#outline" transform="scale(.958)" stroke="${blue?'#8efaff':'#76b0fb'}"/>
    <path d="M-207 18L-13 113Q0 120 13 113L207 18" stroke="white" opacity=".87"/>
    <g transform="${plane}">${corners('<use href="#via" x="98" y="98"/>')}</g>`;
}

function foundation() {
  return `<g transform="translate(0 406)">
    <use href="#outline" transform="translate(0 38) scale(.95)" fill="#3370bf" opacity=".26" filter="url(#blur)"/>
    <use href="#outline" transform="translate(0 25) scale(.84)" fill="#124ba4" opacity=".37" filter="url(#blur)"/>
    ${plate(true)}
    <g transform="${plane}">
      <rect x="-90" y="-90" width="180" height="180" rx="15" fill="url(#etch)" opacity=".34"/>
      <g opacity=".77">${corners('<use href="#traces"/>')}</g>
      <rect x="-45" y="-45" width="90" height="90" rx="9" fill="#155ce3" stroke="#82cbff" stroke-width="2"/>
      <rect x="-40" y="-40" width="80" height="80" rx="6" fill="url(#micro)" stroke="#64befb"/>
    </g>
    ${repeat(2, i => `<g transform="scale(${i?-1:1} 1) skewY(-26.1)">
      ${repeat(22,j=>`<rect x="${52+j*6}" y="114" width="2" height="6" rx=".6" fill="#b7f7ff" opacity="${j%6===0?1:.46}"/>`)}
      <path d="M20 117h16" stroke="#c2fcff" stroke-width="3" stroke-linecap="round"/>
    </g>`)}
  </g>`;
}

function faults() {
  return `<g transform="translate(0 284)">
    ${plate()}
    <g transform="${plane}"><rect x="-99" y="-99" width="198" height="198" rx="9" fill="#0265e9" opacity=".7"/></g>
    ${repeat(7, y=>repeat(7, x=>{
      const px = (x-y)*28, py = (x+y-6)*13.72-14;
      if(x===6 && y===3) return `<g transform="translate(${px} ${py})">
        <ellipse cy="5" rx="28" ry="20" fill="#ff671b" filter="url(#haze)"/>
        <g class="fault">
          <path d="M-25-15L0-5 25-15V13L0 25 -25 13Z" fill="#ff5100" stroke="#ff4d00"/>
          <path d="M25-15L0-5V25L25 13Z" fill="#dd3304"/>
          <path d="M-25-15L0-2.75 25-15 0-27.25Z" fill="url(#fault)" stroke="#ffbd60" stroke-width="1.4"/>
          <path d="M0-2v26" stroke="#ffbb55"/>
        </g>
      </g>`;
      return `<use href="#tile" x="${px}" y="${py.toFixed(1)}"/>`;
    }))}
    <use href="#outline" transform="translate(0 -54) scale(.62)" fill="#3366c4" opacity=".2" filter="url(#blur)"/>
  </g>`;
}

function suite(){
  return `<g transform="translate(0 151)">
    ${plate()}
    <g transform="${plane}">
      <rect x="-91" y="-91" width="182" height="182" rx="7" fill="url(#etch)" stroke="#7fb2ec"/>
      ${corners('<path d="M-75-95h-12q-8 0-8 8v12" stroke="#397cea" stroke-width="2"/><path d="M-18-101h36" stroke="white" stroke-width="3"/>')}
    </g>
    <g transform="translate(0 6) scale(1.12)">
      <use href="#tick" y="8" fill="#0353cf" opacity=".4" filter="url(#soft)"/>
      <path d="M-104-20v16q0 1 2 2l71 35q3 1.5 6 0L98-27q2-1 2-2v-16L-28 8Z" fill="url(#tickEdge)" stroke="#0947d9"/>
      <use href="#tick" y="-16" fill="url(#tickFace)" stroke="#499fff" stroke-width="1.2"/>
      <path d="M-103-19l72 35q3 1.5 6 0l124-60M-28 17v15" stroke="#95dcff" stroke-width="1.15"/>
    </g>
  </g>`;
}

export function stack() {
  return `<svg class="stack" viewBox="0 0 640 585" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>${defs}</defs>
    <g transform="translate(320 0)">
      <g stroke="#8db2de" stroke-dasharray="4 5">
        <path d="M-197 92v407M197 92v407M0 17v494"/>
        <path d="M-298 367L82 553M298 367L-82 553M-298 192L82 6M298 192L-82 6"/>
      </g>
      ${foundation()}
      <g class="middle">${faults()}</g>
      <g class="upper">${suite()}</g>
      <path d="M0 281v43m0 91v70" stroke="#658bc4" stroke-dasharray="4 5"/>
    </g>
  </svg>`;
}
