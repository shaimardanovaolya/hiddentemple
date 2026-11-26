/* Matching uses the same vector outlines for objects and their silhouettes. */
window.HiddenObjects={
  icon(id){
    const shapes={
      rocket:'<path d="M50 7Q78 32 67 69H33Q22 32 50 7Z"/><path d="M33 49L16 72L33 67M67 49L84 72L67 67M40 75L50 94L60 75"/><circle cx="50" cy="37" r="9" fill="#d8f2f7" stroke="#d8f2f7"/>',
      planet:'<circle cx="50" cy="49" r="27"/><ellipse cx="50" cy="49" rx="44" ry="12" transform="rotate(-25 50 49)" fill="none" stroke-width="8"/>',
      astronaut:'<circle cx="50" cy="24" r="18"/><rect x="32" y="44" width="36" height="31" rx="9"/><path d="M31 50L16 65M69 50L84 65M39 75V92M61 75V92" fill="none" stroke-width="12"/><path d="M38 20H62V30H38Z" fill="#506b88" stroke="#506b88"/>',
      satellite:'<rect x="39" y="33" width="22" height="36" rx="4"/><path d="M7 28H29V72H7ZM71 28H93V72H71Z"/><path d="M29 50H71M50 32V15M41 10Q50 22 59 10" fill="none"/>',
      meteor:'<path d="M26 15L65 12L87 36L79 77L49 91L15 65L10 37Z"/><circle cx="34" cy="38" r="8" fill="#8f777e" stroke="#8f777e"/><circle cx="62" cy="64" r="12" fill="#8f777e" stroke="#8f777e"/>',
      ufo:'<path d="M31 43Q34 13 50 13Q66 13 69 43Z"/><ellipse cx="50" cy="51" rx="42" ry="15"/><path d="M27 70L16 86M50 73V94M73 70L84 86" fill="none"/>',
      crystal:'<path d="M34 9H66L88 40L50 93L12 40Z"/><path d="M34 9L27 40L50 93L73 40L66 9M12 40H88" fill="none" stroke="#e7f4ff" stroke-width="3"/>',
      moon:'<path d="M69 9Q32 21 40 54Q47 82 80 80Q55 106 26 79Q0 54 22 24Q39 3 69 9Z"/>',
      sun:'<circle cx="50" cy="50" r="22"/><path d="M50 6V17M50 83V94M6 50H17M83 50H94M19 19L28 28M72 72L81 81M19 81L28 72M72 28L81 19" fill="none"/>',
      comet:'<path d="M20 73L10 88L33 82L84 19L39 43L89 7L19 57Z"/><circle cx="29" cy="70" r="17"/>',
      anchor:'<circle cx="50" cy="18" r="10" fill="none"/><path d="M50 28V83M27 43H73M16 60Q18 88 50 88Q82 88 84 60M16 60L13 76M16 60L32 66M84 60L87 76M84 60L68 66" fill="none"/>',
      shell:'<path d="M49 85L13 43Q8 25 24 24Q25 9 40 18Q50 3 60 18Q77 9 78 25Q96 27 87 45L54 85Z"/><path d="M50 77L26 31M50 77L42 24M50 77L59 24M50 77L76 33" fill="none" stroke="#ae795c"/>',
      key:'<path d="M39 50L75 86L84 77L73 66L82 57L72 47L64 55L49 40"/><circle cx="29" cy="29" r="21"/><circle cx="29" cy="29" r="9" fill="#f6e5c0" stroke="none"/>',
      fish:'<path d="M12 50L5 28L25 35Q52 8 86 46L94 50L86 54Q52 92 25 65L5 72Z"/><circle cx="74" cy="45" r="4" fill="#2d5260" stroke="none"/><path d="M51 35L43 19L68 28M52 66L44 81L68 72"/>',
      bottle:'<path d="M40 9H60V31L73 45V88H27V45L40 31Z"/><path d="M29 55H71V72H29" fill="#f2e8be"/><path d="M38 8H62V17H38" fill="#b38362"/>',
      star:'<path d="M50 8L61 35L91 35L67 54L76 86L50 68L24 86L33 54L9 35L39 35Z"/>',
      buoy:'<circle cx="50" cy="50" r="35" fill="#e38f75"/><circle cx="50" cy="50" r="18" fill="#e8f3ed"/><path d="M23 24L37 38M64 64L77 77M23 77L37 64M64 37L77 24" fill="none" stroke="#fff2d8" stroke-width="13"/>'
    };
    const colors={anchor:'#678e9a',shell:'#e8ad86',key:'#e6b951',fish:'#e6a36a',bottle:'#8ab7a4',star:'#e9c967',buoy:'#d88b75',rocket:'#e3997c',planet:'#d9b875',astronaut:'#cadbe5',satellite:'#97c2d8',meteor:'#bca2a2',ufo:'#a4c7a5',crystal:'#9bbfe5',moon:'#eddb8f',sun:'#e6b66d',comet:'#bdadd7'};
    return `<svg viewBox="0 0 100 100" aria-hidden="true" fill="${colors[id]}" stroke="${colors[id]}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">${shapes[id]||''}</svg>`;
  },
  scene(theme){if(theme==='space')return `<svg class="harbor-picture space-picture" viewBox="0 0 800 360" preserveAspectRatio="none" aria-hidden="true"><rect width="800" height="360" fill="#424b60"/>
<path d="M0 272L800 245V360H0Z" fill="#737c86"/><path d="M0 310H800M100 272L30 360M330 268L300 360M560 258L610 360M740 250L800 328" stroke="#9ca4a7" stroke-width="3"/>
<rect x="18" y="18" width="184" height="206" rx="14" fill="#606b78"/><rect x="226" y="12" width="226" height="222" rx="16" fill="#505e72"/><rect x="478" y="18" width="304" height="220" rx="18" fill="#626d79"/>
<path d="M24 120H195M232 96H446M232 171H446M486 109H775M486 195H775" stroke="#89949d" stroke-width="8"/>
<path d="M49 22V61H165V96M241 23H420V57H363M501 28V68H747V96M29 178H87V221M453 31H471V260M682 118V168H764" stroke="#a2aaa5" stroke-width="5" fill="none"/>
<g fill="#858d91" stroke="#a9b0aa" stroke-width="2"><rect x="31" y="68" width="42" height="28" rx="4"/><rect x="104" y="57" width="62" height="39" rx="4"/><rect x="249" y="110" width="45" height="45" rx="6"/><rect x="375" y="116" width="52" height="36" rx="5"/><rect x="516" y="135" width="56" height="40" rx="6"/><rect x="709" y="128" width="49" height="48" rx="5"/></g>
<g stroke="#c4b99a" stroke-width="4" fill="none"><path d="M111 26H174M118 32H166M118 39H166M304 32H347M303 40H349M541 39H623M541 47H623M548 55H616"/><circle cx="670" cy="54" r="18"/><path d="M666 40L677 65M655 54H684M34 136H69M34 144H69M34 152H69"/></g>
<g fill="#a8b4ad"><circle cx="90" cy="82" r="6"/><circle cx="191" cy="33" r="4"/><circle cx="213" cy="182" r="5"/><circle cx="462" cy="105" r="5"/><circle cx="597" cy="149" r="7"/><circle cx="760" cy="208" r="5"/></g>
<path d="M30 246L178 229L223 301L54 318Z" fill="#827f70" stroke="#b0a48c" stroke-width="4"/><path d="M40 265L191 252M52 291L207 276M100 237L135 309" stroke="#aba18c" stroke-width="4"/>
<rect x="266" y="246" width="111" height="79" rx="8" fill="#5c6d76" stroke="#8b9da1" stroke-width="4"/><path d="M280 260H361M280 270H361M280 280H361M294 250V319M350 250V319" stroke="#8b9da1" stroke-width="3"/>
<path d="M495 239L611 229L659 308L526 325Z" fill="#858879" stroke="#a3ab99" stroke-width="4"/><path d="M508 259L626 248M518 280L638 269M557 233L591 317" stroke="#a3ab99" stroke-width="3"/>
<path d="M688 250H777V337H688Z" fill="#586a74" stroke="#8c9ca1" stroke-width="4"/><path d="M699 263H765M700 273H765M699 283H765M708 310H757" stroke="#9caaa6" stroke-width="3"/>
<g fill="none" stroke="#9fa79d" stroke-width="6"><path d="M9 336Q80 323 231 343T494 338T795 348"/><path d="M406 190Q459 172 470 220T502 259"/></g>
<g fill="#b4aa8b"><rect x="206" y="54" width="9" height="21"/><rect x="460" y="290" width="21" height="8"/><rect x="640" y="130" width="16" height="9"/><rect x="65" y="201" width="20" height="7"/></g></svg>`;return `<svg class="harbor-picture" viewBox="0 0 800 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="800" height="360" fill="#dfeff0"/><circle cx="690" cy="55" r="29" fill="#f7d58a"/>
    <path d="M0 174Q130 155 267 178T540 174T800 170V360H0Z" fill="#9dc8ce"/>
    <path d="M0 218Q100 200 230 219T500 220T800 214M0 260Q150 240 290 259T580 260T800 252" fill="none" stroke="#d6ece8" stroke-width="5"/>
    <path d="M0 268L800 240V360H0Z" fill="#cfb88d"/><path d="M0 304L800 279M0 338L800 315" stroke="#b7a078" stroke-width="3"/>
    <path d="M48 82H224V260H48Z" fill="#e5d2ad"/><path d="M28 88L133 20L244 88Z" fill="#91a99e"/>
    <rect x="78" y="120" width="45" height="55" rx="5" fill="#6c9299"/><rect x="150" y="122" width="45" height="53" rx="5" fill="#6c9299"/>
    <rect x="102" y="202" width="63" height="59" fill="#a18465"/>
    <path d="M460 199L660 193L629 238L488 244Z" fill="#708f9c"/><path d="M557 64V199L472 180Z" fill="#fff3cf"/><path d="M567 91V191L637 177Z" fill="#deac82"/>
    <rect x="289" y="207" width="102" height="71" rx="5" fill="#c6996b"/><path d="M296 215L384 269M384 215L296 269" stroke="#ae8155" stroke-width="5"/>
    <ellipse cx="620" cy="301" rx="54" ry="21" fill="#e8d8ad"/><path d="M580 301Q620 276 662 302Q622 325 580 301Z" fill="none" stroke="#b4a17d" stroke-width="4"/>
    <path d="M724 164V280M713 164H735" stroke="#77968f" stroke-width="12"/><path d="M730 220Q771 235 780 274" fill="none" stroke="#c5ab75" stroke-width="8"/>
  </svg>`;}
};
