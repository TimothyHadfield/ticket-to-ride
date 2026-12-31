// The picture of each map on the first screen (js/start.js). Original art, drawn here: a train in a place you know at a
// glance. TTRStartArt(mapId) -> an svg that fills its card. The subject sits in the middle, above y = 70.
(function (root) {
  'use strict';
  const grad = (id, ...c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${c.map((k, i) => `<stop offset="${(i / (c.length - 1)).toFixed(2)}" stop-color="${k}"/>`).join('')}</linearGradient>`;
  const sky = id => `<path fill="url(#${id})" d="M0 0h200v120H0z"/>`;
  const at = (x, y, s, inner, sx) => `<g transform="translate(${x} ${y}) scale(${(sx || 1) * s} ${s})">${inner}</g>`;
  const fir = (x, y, s, c, snow) => at(x, y, s, `<path d="M-1.5 0h3v5h-3z" fill="#3c2817"/><path d="M0-24l7 11H4l6 9H5l6 8h-22l6-8h-5l6-9h-3z" fill="${c}"/><path d="M0-24l7 11H4l6 9H5l6 8H0z" fill="#000" opacity=".16"/>${snow ? '<path d="M0-24l5 8-5-2-5 2zM-8-4l8-3 8 3-3-5-5-1-5 1zM-10 4l10-3 10 3-3-4-7-1-7 1z" fill="#f2f8ff"/>' : ''}`);
  const cloud = (x, y, s, o) => at(x, y, s, `<path d="M0 0c-6 0-7-8 0-9 1-7 11-8 14-2 5-4 12-1 11 5 6 0 6 6 1 6z" fill="#fff" opacity="${o}"/>`);
  const house = (x, y, s, wall, roof, win) => at(x, y, s, `<path d="M0 0h18v-11H0z" fill="${wall}"/><path d="M13 0h5v-11h-5z" fill="#000" opacity=".14"/><path d="M-2.500-10L9-20l11.500 10z" fill="${roof}"/><path d="M9-20l11.500 10h-5L9-15.700z" fill="#000" opacity=".18"/><path d="M3-8h3.600v3.600H3zM11-8h3.600v3.600H11z" fill="${win || '#ffe08a'}"/>`);
  // puffs of steam trailing behind the chimney
  const steam = (x, y, s, c) => at(x, y, s, `<g fill="${c}"><circle cx="0" cy="0" r="3" opacity=".95"/><circle cx="-6" cy="-4" r="4.400" opacity=".9"/><circle cx="-14" cy="-7" r="5.600" opacity=".8"/><circle cx="-24" cy="-8.500" r="6.600" opacity=".62"/><circle cx="-36" cy="-9" r="7" opacity=".4"/><circle cx="-48" cy="-8" r="6" opacity=".2"/></g>`);
  const rail = (y, tie, metal) => `<path d="M-4 ${y + 1.6}h210" stroke="${tie}" stroke-width="2.600" stroke-dasharray="3 3"/><path d="M-4 ${y + .3}h210" stroke="${metal}" stroke-width="1.100"/>`;
  // a steam engine, front to the right, its wheels on y = 0
  const wheel = (x, r, c) => `<circle cx="${x}" cy="${-r}" r="${r}" fill="#15171c"/><circle cx="${x}" cy="${-r}" r="${r * .68}" fill="${c}"/><circle cx="${x}" cy="${-r}" r="${r * .25}" fill="#15171c"/><path d="M${x - r * .7} ${-r}h${r * 1.4}M${x} ${-r * 1.7}v${r * 1.4}" stroke="#15171c" stroke-width=".7"/>`;
  const engine = (body, dark, trim, wh) => `
    <path d="M0-6h50v2.500H0z" fill="#15171c"/>
    <path d="M0-25h15v20H0z" fill="${body}"/><path d="M2.500-22h9.500v8H2.500z" fill="#ffe6a0"/><path d="M7-22h.900v8H7z" fill="${dark}"/><path d="M-2.500-27.500h20v3h-20z" fill="${dark}"/>
    <path d="M15-19h28v13H15z" fill="${body}"/><path d="M15-19h28v3.400H15z" fill="#fff" opacity=".22"/><path d="M15-9.500h28V-6H15z" fill="#000" opacity=".22"/>
    <path d="M20-19h1.600v13H20zM29-19h1.600v13H29z" fill="${trim}"/>
    <path d="M42-20h6.500v14.500H42z" fill="${dark}"/><circle cx="48.500" cy="-13" r="3" fill="#ffe9a8"/><circle cx="48.500" cy="-13" r="5" fill="#ffe9a8" opacity=".3"/>
    <path d="M23-19c0-5 7-5 7 0z" fill="${trim}"/><path d="M36-20h5.500l1.500-9h-8.500z" fill="${dark}"/><path d="M33.500-30.500h10.500v2.600H33.500z" fill="${trim}"/>
    <path d="M48-5.500l7 5.500H45z" fill="${trim}"/><path d="M50-4l3 4M48-4.500V0" stroke="#15171c" stroke-width=".8"/>
    ${wheel(6, 5, wh)}${wheel(18, 5, wh)}${wheel(30, 5, wh)}${wheel(41, 3, wh)}<path d="M6-4.200h24.500l5-3" fill="none" stroke="#d9dde6" stroke-width="1.500" stroke-linecap="round"/>`;
  const coach = (x, body, roof, trim) => `<g transform="translate(${x} 0)"><path d="M36.500-6h5v2h-5z" fill="#15171c"/><path d="M0-22h36v17H0z" fill="${body}"/><path d="M-1-24.500h38l-2 3H1z" fill="${roof}"/><path d="M0-10h36v1.600H0z" fill="${trim}"/>${[3, 11, 19, 27].map(a => `<path d="M${a}-18.500h5.500v6H${a}z" fill="#ffe6a0"/>`).join('')}<path d="M0-6h36v1.600H0z" fill="#15171c"/>${[6, 12, 25, 31].map(a => wheel(a, 2.7, '#8b8f99')).join('')}</g>`;
  // cars first, so the engine leads; s = size
  const steamTrain = (x, y, s, cars, c) => at(x, y, s, Array.from({ length: cars }, (_, i) => coach(-41 * (i + 1), c[0], c[1], c[2])).join('') + engine(c[3] || c[0], c[1], c[2], c[4] || '#a7adba'));
  // a modern mountain railcar, nose to the right
  const railcar = (x, y, s, body, band) => at(x, y, s, [-44, -88].map(a => `<g transform="translate(${a} 0)"><path d="M0-19h42v15.500H0z" fill="${body}"/><path d="M0-20.500h42v2.500H0z" fill="#8f96a3"/><path d="M0-7.500h42v1.700H0z" fill="${band}"/>${[3, 12.500, 22, 31.500].map(k => `<path d="M${k}-16h7.500v6.500H${k}z" fill="#22303f"/><path d="M${k}-16h3l-3 5z" fill="#bfe3f7" opacity=".7"/>`).join('')}<path d="M5-3.500h32V-1H5z" fill="#22262e"/></g>`).join('') +
    `<path d="M0-19h28c9 0 14 7 15 15.500H0z" fill="${body}"/><path d="M0-20.500h28c3 0 5 .8 7 2.500H0z" fill="#8f96a3"/><path d="M0-7.500h42l.800 1.700H0z" fill="${band}"/><path d="M29-16.500c5 0 9 3.500 11 8H29z" fill="#22303f"/><path d="M30-15.500l4 1-4 4z" fill="#bfe3f7" opacity=".7"/>${[3, 11.500, 20].map(k => `<path d="M${k}-16h6.500v6.500H${k}z" fill="#22303f"/><path d="M${k}-16h3l-3 5z" fill="#bfe3f7" opacity=".7"/>`).join('')}<circle cx="40.500" cy="-5.400" r="1.300" fill="#fff3c0"/><path d="M5-3.500h34V-1H5z" fill="#22262e"/>`);
  // a stone viaduct: deck at y, piers down to the bottom
  const viaduct = (y, a, b, w, x0) => { let p = ''; for (let x = x0; x < 206; x += w) p += `<path d="M${x} ${y + 60}V${y + 5 + w * .42}a${w * .39} ${w * .39} 0 0 1 ${w * .78} 0V${y + 60}z"/>`; return `<path d="M-4 ${y}h208v60H-4z" fill="${a}" mask="none"/><g fill="${b}">${p}</g><path d="M-4 ${y}h208v4H-4z" fill="#fff" opacity=".2"/><path d="M-4 ${y + 4}h208v1.200H-4z" fill="#000" opacity=".25"/>`; };

  const SCENE = {
    // red rock country at sunset, a saguaro, a steam train
    usa: i => `<defs>${grad(i, '#5d3a7c', '#e0655a', '#ffb765', '#ffe0a0')}</defs>${sky(i)}<circle cx="112" cy="42" r="15" fill="#fff1c2"/><circle cx="112" cy="42" r="23" fill="#fff1c2" opacity=".22"/>
      <path d="M0 60h200v20H0z" fill="#c9704a"/><path d="M-6 62l10-6 3-20h22l4 4h8l4 18 12 4zM132 62l10-4 3-26 5-3h10l4 3h12l5 26 11 4z" fill="#9b3f34"/><path d="M7 36h22l4 4-3 1-3 20H16l-2-18-8 2zM145 32l5-3h10l4 3-2 3-1 27h-9l-3-22-5 1z" fill="#c25a41"/><path d="M76 62l6-3 2-13h9l2 13 7 3z" fill="#b14f42"/><path d="M84 46h5l-1 15h-5z" fill="#cf6d4e"/>
      <path d="M0 62c40-3 80 3 120 0s60-2 80 0v58H0z" fill="#d98a52"/><path d="M0 78c50-4 140-4 200 0v42H0z" fill="#8f4a34"/>
      ${rail(74, '#4a2519', '#f3cda0')}${steam(136, 40, 1, '#fff3e2')}${steamTrain(94, 74, 1.02, 3, ['#2f6fb0', '#1c2c47', '#f3c04e', '#b8322f', '#e7c06a'])}
      <path d="M161 92V60m0 20h-8v-9m8 14h7V72" fill="none" stroke="#2f6b43" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M160 92V61" stroke="#4f9660" stroke-width="1.300"/>`,
    // Paris in the evening, a blue express over the river bridge
    europe: i => `<defs>${grad(i, '#39569b', '#9a86bd', '#f6b99a', '#ffe3b8')}</defs>${sky(i)}${cloud(20, 26, .9, .35)}${cloud(150, 22, 1, .4)}<circle cx="66" cy="40" r="9" fill="#fff0cf"/>
      <g fill="#6d6391"><path d="M0 62V48h10v-5l5-5 5 5v5h8V42h12v20zM160 62V46h9v-6h10v6h8v-7l6-6 6 6v23z"/></g><path d="M48 62V50h9v-4h8v4h7v12zM138 62V52h8v-5h9v15z" fill="#857aa8"/>
      <g fill="#5b4632"><path d="M103 4h2v5h-2z"/><path d="M102 9h4l1.500 15 3.500 16h-14l3.500-16z"/><path d="M96 39h16v3H96z"/><path d="M97 42h14l5 13h-6c-1-6-11-6-12 0h-6z"/><path d="M91 54h26v3H91z"/><path d="M92 57h24l7 15h-9c-2-11-18-11-20 0h-9z"/></g>
      <path d="M104 9l-1 15-3 16m5-31l1 15 3 16M101 28h6M100 34h8M97 44l12 9M111 44l-12 9M94 60l6 6M114 60l-6 6" fill="none" stroke="#a5835a" stroke-width=".9"/><path d="M99 40h10M94 55h20" stroke="#ffd98a" stroke-width="1"/>
      <path d="M0 62h200v58H0z" fill="#4f6d9c"/>${viaduct(74, '#cdb593', '#33507f', 34, -14)}
      ${rail(73, '#7a6448', '#fff0cf')}${steam(142, 45, .8, '#fdf3ee')}${steamTrain(108, 73, .84, 4, ['#24508f', '#14294e', '#f0c35a', '#24508f', '#d8b25a'])}`,
    // a fjord under the northern lights, red cabins in the snow
    nordic: i => `<defs>${grad(i, '#071630', '#0e3a5a', '#2d7484')}${grad(i + 'a', '#8dffc4', '#3fd6a2', '#3fd6a2')}</defs>${sky(i)}
      ${[[16, 10], [40, 22], [62, 8], [92, 16], [124, 7], [152, 18], [182, 9], [170, 32], [30, 38], [110, 28]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${k % 3 ? .8 : 1.2}" fill="#fff" opacity=".85"/>`).join('')}
      <path d="M-4 34c26-26 44 4 72-10s48-24 74-8 36-4 62-10v14c-26 8-42 22-66 8s-44 0-70 12-46-14-72 8z" fill="url(#${i}a)" opacity=".55"/><path d="M-4 24c26-22 50 2 74-8s44-20 72-6 40-2 62-8v5c-24 8-40 14-64 4s-42 4-70 12-46-8-74 8z" fill="#b6ffe0" opacity=".5"/>
      <path d="M0 64l22-30 14 14 20-28 24 38 16-8 18-26 22 28 16-20 22 24 26-18v26z" fill="#3a5a78"/><path d="M22 34l8 10-6-1-5 5-5-3zM56 20l11 17-7-3-6 6-6-8zM114 24l10 13-6-1-6 6-6-6zM152 32l8 10-7-1-5 4-3-3zM174 52l0 0z" fill="#eef6ff"/>
      <path d="M0 62h200v20H0z" fill="#1c5a72"/><path d="M20 66h40M96 65h30M140 69h36M60 70h26" stroke="#8fe8cf" stroke-width="1.200" opacity=".5" stroke-linecap="round"/>
      <path d="M0 74c30-9 60-4 100-4s70-7 100-2v52H0z" fill="#dcebf7"/><path d="M0 84c50-8 140-4 200-4v40H0z" fill="#b8d0e4"/>
      ${fir(38, 70, .8, '#1d4f45', 1)}${fir(26, 72, 1, '#1a463e', 1)}${fir(144, 66, .8, '#1d4f45', 1)}${fir(176, 68, .9, '#1a463e', 1)}${fir(192, 70, .8, '#1d4f45', 1)}${house(150, 74, .95, '#b3352e', '#f1f7fd', '#ffd766')}${house(171, 77, .8, '#b3352e', '#f1f7fd', '#ffd766')}
      ${rail(80, '#50667a', '#f6fbff')}${steam(138, 50, .8, '#e6f3ff')}${steamTrain(104, 80, .86, 3, ['#7c2733', '#2b1c28', '#e8c16a', '#2f3f57', '#c8d3e0'])}`,
    // a white marble palace at dawn, palms, a green engine with brass
    india: i => `<defs>${grad(i, '#e8736b', '#f9a878', '#ffd9a0', '#fff0cc')}${grad(i + 'm', '#fffaf0', '#f0dcc8')}</defs>${sky(i)}<circle cx="100" cy="34" r="27" fill="#fff3cf" opacity=".75"/>
      <g fill="url(#${i}m)" stroke="#c9a68e" stroke-width=".6"><path d="M56 62V22l2.500-4 2.500 4v40zM139 62V22l2.500-4 2.500 4v40z"/><path d="M54.500 34h8v2h-8zM54.500 48h8v2h-8zM137.500 34h8v2h-8zM137.500 48h8v2h-8z"/><path d="M70 62V38h60v24z"/><path d="M86 62V32h28v30z"/><path d="M88 32c-7-9 2-16 12-24 10 8 19 15 12 24z"/><path d="M74 38c-3.500-5 .5-8 5.500-12 5 4 9 7 5.500 12zM115 38c-3.500-5 .5-8 5.500-12 5 4 9 7 5.500 12z"/></g>
      <path d="M100 8V2M79.500 26v-4M120.500 26v-4" stroke="#d6a53c" stroke-width="1.300"/><path d="M93 62V46c0-5 4-7 7-10 3 3 7 5 7 10v16z" fill="#a87c74"/><path d="M96 62V49c0-3 2-5 4-7 2 2 4 4 4 7v13z" fill="#6f4a50"/><path d="M74 58v-8c0-3 2-4 3.500-5.500C79 46 81 47 81 50v8zM119 58v-8c0-3 2-4 3.500-5.500 1.500 1.500 3.500 2.500 3.500 5.500v8z" fill="#a87c74"/>
      <path d="M46 62h108v4H46z" fill="#f3dfcb"/><path d="M0 64h200v56H0z" fill="#5d9152"/><path d="M0 64c14-10 34-8 48 0zM152 64c14-9 34-9 48 0z" fill="#3f7a4a"/>
      ${[[30, 72, 1.15, 1], [170, 72, 1.15, -1], [16, 74, .9, 1], [186, 74, .9, -1]].map(([x, y, s, d]) => at(x, y, s, '<path d="M0 0c1-10 0-18 4-27" fill="none" stroke="#7a4d2a" stroke-width="2.600" stroke-linecap="round"/><path d="M4-27c-8-6-14-2-16 3 6-3 11-3 16-3zm0 0c8-6 14-2 16 3-6-3-11-3-16-3zm0 0c-6 0-10 6-9 12 2-5 5-8 9-12zm0 0c6 0 10 6 9 12-2-5-5-8-9-12zm0 0c0-6 3-9 8-9-3 2-6 5-8 9z" fill="#2c7a4b"/>', d)).join('')}
      <path d="M0 82c60-5 140-5 200 0v38H0z" fill="#b4763f"/>${rail(80, '#5f3a22', '#ffe6bd')}${steam(136, 52, .78, '#fffaf2')}${steamTrain(104, 80, .84, 3, ['#a63a2c', '#5a1d1c', '#f2c14e', '#1f7a55', '#f0c862'])}`,
    // the Matterhorn, a red mountain train on a stone viaduct
    switzerland: i => `<defs>${grad(i, '#2f86d0', '#8cc8ee', '#e4f4fb')}</defs>${sky(i)}${cloud(24, 24, 1, .85)}${cloud(150, 30, .9, .8)}
      <path d="M0 62l30-28 18 14 22-20 20 34h60l18-26 32 20v20H0z" fill="#8aa6c0"/><path d="M30 34l8 6-6 1-6 6-5-4zM168 40l9 6-7 1-6 4-3-5z" fill="#fff"/>
      <path d="M62 64c14-14 24-30 34-52 2-4 6-5 9-2 4 14 14 30 36 54z" fill="#6f8399"/><path d="M96 12c2-4 6-5 9-2 4 14 14 30 36 54h-22c-8-14-14-30-20-50z" fill="#54687f"/><path d="M96 12c2-4 6-5 9-2 2 8 6 16 12 25l-6-2-3 7-5-8-5 8-4-5-9 6c5-9 8-18 11-29z" fill="#fff"/><path d="M103 9l2 1c2 8 6 16 12 25l-6-2-3 7-4-8z" fill="#cfe0ee"/>
      <path d="M0 62c30-10 60-6 90-2s70 0 110-8v68H0z" fill="#69a950"/><path d="M0 72c40-8 80-2 120 0s60-2 80-4v52H0z" fill="#4f8f42"/>
      ${fir(24, 62, .9, '#28633c')}${fir(36, 64, .7, '#2f7045')}${fir(176, 60, .9, '#28633c')}${fir(188, 62, .7, '#2f7045')}${at(142, 64, 1, '<path d="M0 0h20v-8H0z" fill="#8f5a33"/><path d="M0 0h20v-3H0z" fill="#f1e6d4"/><path d="M-4-7l14-8 14 8-2 1.500L10-13-2-5.500z" fill="#5b3420"/><path d="M4-7h3v3H4zM12-7h3v3h-3z" fill="#ffe08a"/><path d="M3-3.500h13" stroke="#d8433a" stroke-width="1.200"/>')}
      ${viaduct(77, '#b9b2a6', '#3b7036', 30, -10)}${rail(76, '#6b665e', '#f4f6f8')}${railcar(98, 76, 1.02, '#d62f2b', '#fff')}`,
    // a fairy-tale castle over the forest, timbered houses, a black engine with red wheels
    germany: i => `<defs>${grad(i, '#5b7fc0', '#a9c4e0', '#fbe3b0')}</defs>${sky(i)}${cloud(18, 22, .9, .6)}${cloud(156, 20, 1, .6)}
      <path d="M0 60l34-22 26 12 30-24 34 18 28-16 48 26v30H0z" fill="#8fa6bf"/><path d="M52 64c10-16 28-22 50-22s38 8 48 22z" fill="#3f7446"/><path d="M80 48l10-6h28l9 7-6 8H84z" fill="#77746c"/>
      <g fill="#f4efe4"><path d="M84 46V28h10v18zM94 46V32h18v14zM112 46V22h8v24zM103 32V14h6v18zM120 46V33h8v13z"/></g><g fill="#000" opacity=".12"><path d="M91 28h3v18h-3zM117 22h3v24h-3zM107 14h2v18h-2zM125 33h3v13h-3z"/></g>
      <g fill="#3f5f94"><path d="M82.500 28L89 14l6.500 14zM93 32l5-6h11l4 6zM110.500 22L116 7l5.500 15zM101.500 14L106 1l4.500 13zM118.500 33l5.500-9 5.500 9z"/></g><path d="M87.500 33h2.500v4h-2.500zM98 36h2.500v4H98zM104 36h2.500v4H104zM115 28h2.500v4H115zM105 19h2v3.500h-2zM123 37h2.500v4H123z" fill="#4d5a72"/>
      <path d="M0 64c30-8 60-4 100-4s70-6 100-2v62H0z" fill="#4d8646"/>
      ${[[70, 60, .62], [79, 62, .7], [132, 61, .7], [142, 62, .62], [62, 62, .55], [152, 62, .55]].map(([x, y, s]) => fir(x, y, s, '#25583a')).join('')}
      ${[[30, 72, 1.05, '#c0533a'], [152, 72, 1.05, '#a8442f'], [8, 74, .95, '#8f3c2b'], [176, 74, .95, '#c0533a']].map(([x, y, s, r]) => at(x, y, s, `<path d="M0 0h18v-15H0z" fill="#f6ecd6"/><path d="M-2-14L9-28l11 14z" fill="${r}"/><path d="M0-7.500h18M0 0v-15h18V0M6-15V0M12-15V0M0 0l6-7.500M18 0l-6-7.500M2-15h14L9-23.500z" fill="none" stroke="#5a3520" stroke-width="1.300"/><path d="M7.200-6h3.600V0H7.200z" fill="#5a3520"/><path d="M7.500-13h3v3.500h-3z" fill="#ffe08a"/>`)).join('')}
      <path d="M0 80c60-4 140-4 200 0v40H0z" fill="#6d5a3c"/>${rail(79, '#3e2f1e', '#f3ead6')}${steam(136, 50, .8, '#fbfbf8')}${steamTrain(102, 79, .86, 3, ['#2f5a3f', '#1b2f25', '#e6c15a', '#23262e', '#d0382f'])}`,
  };
  root.TTRStartArt = id => root.START.svg((SCENE[id] || SCENE.usa)('sta-' + id));
})(window);
