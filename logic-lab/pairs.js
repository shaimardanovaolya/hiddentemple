/* Open picture halves. Pure rules shared by the game and optional developer checks. */
(function(root){
  const gardens=[['apple','Яблоко'],['pear','Груша'],['berry','Клубника'],['flower','Цветок'],['tree','Дерево'],['mushroom','Гриб'],['butterfly','Бабочка'],['watering','Лейка']];
  const harbor=[['anchor','Якорь'],['shell','Ракушка'],['key','Ключ'],['fish','Рыбка'],['bottle','Бутылка'],['star','Морская звезда'],['buoy','Спасательный круг'],['sailboat','Парусник'],['lighthouse','Маяк'],['crab','Краб'],['chest','Сундук'],['wheel','Штурвал']];
  const space=[['rocket','Ракета'],['planet','Планета с кольцом'],['astronaut','Космонавт'],['satellite','Спутник'],['meteor','Метеорит'],['ufo','Летающая тарелка'],['crystal','Кристалл'],['moon','Месяц'],['sun','Солнце'],['comet','Комета'],['telescope','Телескоп'],['robot','Робот'],['galaxy','Галактика'],['station','Космическая станция'],['helmet','Шлем'],['earth','Земля']];
  function create(lesson){
    const items=[gardens,harbor,space][lesson];
    const initial=items.flatMap(([picture,name])=>[0,1].map(side=>({picture,name,side})));
    let seed=43+lesson*137;
    for(let i=initial.length-1;i>0;i--){seed=(seed*1664525+1013904223)>>>0;const j=seed%(i+1);[initial[i],initial[j]]=[initial[j],initial[i]];}
    return {name:['Половинки сада','Половинки гавани','Половинки космоса'][lesson],initial,pairCount:items.length,timeLimit:lesson>=1?25:undefined,tutorial:lesson===0,hint:'Ищи две половинки одного предмета: левую и правую. Нажми одну, затем вторую. Верная пара исчезает с поля. Если картинки разные, попробуй другую пару: карточки остаются на своих местах. Собирать рядом не нужно.'};
  }
  function choose(state,index){
    if(!Number.isInteger(index)||index<0||index>=state.board.length||state.matched.includes(state.board[index].picture))return 'ignored';
    if(state.selected===index){state.selected=null;return 'cancel';}
    if(state.selected===null){state.selected=index;return 'select';}
    const from=state.selected,a=state.board[from],b=state.board[index];state.selected=null;state.moves++;
    if(a.picture===b.picture&&a.side!==b.side){state.matched.push(a.picture);return 'match';}
    return 'mismatch';
  }
  const drawings={
    apple:'<path d="M50 32C10 4 1 63 26 89Q40 99 50 89Q64 99 78 87C101 60 89 8 50 32Z" fill="#df7259"/><path d="M50 32V10Q69 8 74 17Q65 32 50 25" fill="#66a06b"/>',
    pear:'<path d="M43 20C43 52 13 51 16 77C19 102 83 102 85 75C88 49 58 48 57 20Z" fill="#c7ba59"/><path d="M50 22V7M51 15Q74 2 77 18Q65 27 51 15" fill="#6d9d65"/>',
    berry:'<path d="M16 32Q50 15 84 32Q80 75 50 95Q20 75 16 32Z" fill="#e17a73"/><path d="M50 31L21 15L39 12L50 4L61 12L79 15Z" fill="#6caa72"/><path d="M32 43L35 49M62 43L65 49M47 58L50 64M36 69L39 75M61 69L64 75" stroke="#ffe4a4"/>',
    flower:'<path d="M50 58V96M50 83Q21 88 19 67Q44 62 50 83M50 75Q77 83 82 58Q59 57 50 75" fill="#71a579"/><g fill="#df9dac"><circle cx="50" cy="17" r="16"/><circle cx="29" cy="33" r="16"/><circle cx="71" cy="33" r="16"/><circle cx="37" cy="56" r="16"/><circle cx="63" cy="56" r="16"/></g><circle cx="50" cy="36" r="15" fill="#f6ce73"/>',
    tree:'<path d="M43 50H57V97H43Z" fill="#ad815b"/><path d="M50 4L16 44H30L6 72H94L70 44H84Z" fill="#69a17c"/>',
    mushroom:'<path d="M38 49H62L70 92Q50 102 30 92Z" fill="#e9d6b3"/><path d="M6 54Q9 4 50 4Q91 4 94 54Z" fill="#d77c66"/><g fill="#fff2cf"><circle cx="33" cy="25" r="8"/><circle cx="63" cy="19" r="7"/><circle cx="74" cy="42" r="8"/><circle cx="18" cy="45" r="5"/></g>',
    butterfly:'<path d="M47 44Q4 -5 5 42Q7 68 42 59Q6 59 19 90Q36 102 49 65M53 44Q96 -5 95 42Q93 68 58 59Q94 59 81 90Q64 102 51 65" fill="#bc99cb"/><path d="M50 33V79M50 33L37 17M50 33L63 17" fill="none" stroke="#6b657a"/>',
    watering:'<path d="M26 42H70V88H26ZM27 55L6 38L3 46L26 78" fill="#81b1bd"/><path d="M70 47Q96 37 94 65Q93 82 70 77" fill="none" stroke="#81b1bd" stroke-width="10"/><path d="M39 42V28H60V42" fill="none"/>',
    sailboat:'<path d="M50 5V74M46 12L10 65H46ZM56 27L88 65H56Z" fill="#f8deb3"/><path d="M6 76H94L77 94H23Z" fill="#649fb7"/>',
    lighthouse:'<path d="M35 30H65L78 96H22Z" fill="#f1ddbb"/><path d="M30 55H70V70H30" stroke="#cf7e73" stroke-width="12"/><path d="M26 30V14H74V30ZM24 14L50 2L76 14Z" fill="#7496b2"/>',
    crab:'<ellipse cx="50" cy="57" rx="25" ry="22" fill="#de8c70"/><path d="M26 58L9 41L3 18L17 29L25 16L25 41M74 58L91 41L97 18L83 29L75 16L75 41M30 65L9 77M36 75L22 93M70 65L91 77M64 75L78 93" fill="none" stroke="#de8c70" stroke-width="7"/><circle cx="41" cy="49" r="3"/><circle cx="59" cy="49" r="3"/>',
    chest:'<path d="M10 44Q10 15 32 15H68Q90 15 90 44V89H10Z" fill="#b98d65"/><path d="M10 46H90M26 17V89M74 17V89" stroke="#eac576"/><path d="M42 39H58V60H42Z" fill="#eac576"/>',
    wheel:'<circle cx="50" cy="50" r="29" fill="none" stroke="#b98d65" stroke-width="9"/><path d="M50 3V97M3 50H97M17 17L83 83M17 83L83 17" stroke="#b98d65" stroke-width="7"/><circle cx="50" cy="50" r="10" fill="#e8c682"/>',
    telescope:'<path d="M15 39L73 10L89 40L31 69Z" fill="#969fc7"/><path d="M48 60L24 97M48 60L74 97M48 60V97" stroke="#ae93b9"/>',
    robot:'<rect x="17" y="20" width="66" height="47" rx="10" fill="#9bbdc9"/><path d="M50 20V7M31 69V92M69 69V92M17 43H4M83 43H96" stroke="#9bbdc9" stroke-width="9"/><circle cx="34" cy="40" r="7" fill="#586989"/><circle cx="66" cy="40" r="7" fill="#586989"/><path d="M35 55H65" stroke="#fff1c5"/>',
    galaxy:'<ellipse cx="50" cy="50" rx="44" ry="20" transform="rotate(-30 50 50)" fill="#c5aed8"/><path d="M23 69Q3 33 45 23Q88 19 78 60Q70 88 42 72Q21 55 47 45Q64 39 60 53" fill="none" stroke="#807db2" stroke-width="7"/><circle cx="50" cy="50" r="8" fill="#ffe3a7"/>',
    station:'<path d="M15 15H85V42H15ZM15 58H85V85H15Z" fill="#b3a0c8"/><path d="M50 5V95M7 50H93" stroke="#8299ba" stroke-width="10"/><circle cx="50" cy="50" r="20" fill="#d6e7e8"/>',
    helmet:'<path d="M12 53Q10 3 50 3Q90 3 88 53V91H12Z" fill="#d2dce6"/><rect x="23" y="24" width="54" height="43" rx="20" fill="#8d91bc"/><path d="M29 81H71" stroke="#ad98c7"/>',
    earth:'<circle cx="50" cy="50" r="44" fill="#85b3d0"/><path d="M18 24L41 10L48 28L30 45L39 63L21 75L8 50M69 19L89 36L72 50L79 69L55 89L50 65L60 46L52 30Z" fill="#90b39a"/>'
  };
  function picture(card){
    const svg=drawings[card.picture]?`<svg viewBox="0 0 100 100" aria-hidden="true" stroke="#52695b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${drawings[card.picture]}</svg>`:root.HiddenObjects.icon(card.picture);
    // A viewBox alone does not clip artwork to its half in a wide SVG viewport.
    const clip=`pair-clip-${card.picture}-${card.side}`;
    return svg.replace('viewBox="0 0 100 100"',`viewBox="${card.side*50} 0 50 100"`).replace('>',`><defs><clipPath id="${clip}" clipPathUnits="userSpaceOnUse"><rect x="${card.side*50}" y="0" width="50" height="100"/></clipPath></defs><g clip-path="url(#${clip})">`).replace('</svg>','</g></svg>');
  }
  const api={create,choose,picture};root.LogicPairs=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
