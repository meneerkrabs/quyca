// Corte lateral. Ninguna figura identifica a quien intenta abrir la maleta.
function persona(x, y, color, sentada = false) {
  return `<g transform="translate(${x} ${y})">
    <path d="${sentada ? 'M-6 28h23v21M2 32h10v17' : 'M-6 28l-3 29M5 28l6 29'}" fill="none" stroke="#233855" stroke-width="8"/>
    <rect x="-12" width="24" height="33" rx="8" fill="${color}"/>
    <circle cy="-10" r="11" fill="#c58359"/><path d="M-11 -7q-4 -20 17 -14l7 6 -17 3 -3 8Z" fill="#273348"/>
  </g>`
}

export function escena(s) {
  const abierto = ['abierto','abordo','parada','fuera'].includes(s.fase)
  const fuera = ['anden','abierto','fuera','cerrado'].includes(s.fase)
  const x = fuera ? 99 : { pasillo:192, ventana:262, interior:322 }[s.puesto]
  const sentado = !fuera && s.puesto !== 'pasillo'
  const y = fuera ? 147 : sentado ? 121 : 112
  return `<svg viewBox="0 0 600 216" aria-hidden="true">
    <rect width="600" height="216" fill="#badfdf"/><circle cx="504" cy="42" r="28" fill="#fff1bb"/>
    <path d="M0 74L90 32 118 46 210 9 306 61 372 38 421 62 577 16 600 30V180H0" fill="#709e98"/>
    ${Array.from({length:16},(_,i) => `<path d="M${i*41-10-s.estacion*13} 180v-${90+i*19%46}h39v150" fill="${['#ca8467','#ebbe88','#985d4c'][i%3]}"/>`).join('')}
    <rect y="175" width="600" height="41" fill="#617079"/>
    ${['anden','cerrado'].includes(s.fase) ? '' : `
    <rect x="32" y="44" width="548" height="137" rx="16" fill="#c43c36"/>
    <rect x="47" y="62" width="518" height="107" rx="6" fill="#fbeaca"/>
    ${[55,159,236,310,444,516].map(x => `<rect x="${x}" y="72" width="${x===516?42:68}" height="58" rx="5" fill="#80adbd" stroke="#22394b" stroke-width="5"/>`).join('')}
    <path d="M212 63v105M370 63v105M490 63v105" stroke="#eaa11c" stroke-width="6"/>
    <path d="M393 44v137m10 -137v137m10 -137v137m10 -137v137" stroke="#334554" stroke-width="9"/>
    ${[242,302,520].map(x => `<path d="M${x} 117v37h40" stroke="#285f89" stroke-width="10" fill="none"/>`).join('')}
    ${persona(456,112,'#43867c')}${persona(540,121,'#864e79',true)}
    <ellipse cx="472" cy="130" rx="17" ry="6" fill="#ffca50" stroke="#9f6228" stroke-width="3"/>
    <rect x="56" y="62" width="88" height="111" fill="${abierto?'#364957':'#23313c'}"/>
    ${abierto?'': '<path d="M65 70h31v92H65zm39 0h31v92h-31z" fill="#7696a2"/>'}
    ${[180,351,507].map(x => `<circle cx="${x}" cy="180" r="20" fill="#21313a"/><circle cx="${x}" cy="180" r="10" fill="#a5b4b1"/>`).join('')}`}
    ${s.fase==='marcha'?'':'<path d="M0 176h600v40H0" fill="#d5c7b2"/><path d="M0 181h600" stroke="#ffcc48" stroke-width="7"/>'}
    ${persona(x,y,'#1752ac',sentado)}<path d="M${x-10} ${y-40}h20l-10 12Z" fill="#ffde53" stroke="#1c334d" stroke-width="3"/>
    <rect x="16" y="10" width="193" height="29" rx="4" fill="#152d3b"/><text x="28" y="31" font-size="19" font-weight="bold" fill="#ffe693">3 · PORTAL TUNAL</text>
  </svg>`
}
