/* Large, consistent pictures shared by conditions, bank, and answer slots. */
window.OrderPictures={
  item(name){
    const art={
      'Лис':'<path d="M17 42L10 8L39 25H61L90 8L83 42L72 76L50 94L28 76Z" fill="#df8e44"/><path d="M22 51L50 65L78 51L68 77L50 89L32 77Z" fill="#fff1d7"/><path d="M19 20L25 39L35 28M81 20L75 39L65 28" fill="#a85b46"/><circle cx="35" cy="49" r="4"/><circle cx="65" cy="49" r="4"/><path d="M43 69H57L50 77Z"/>',
      'Кот':'<path d="M18 41L19 9L39 25H61L81 9L82 41Q94 88 50 91Q6 88 18 41Z" fill="#bd9b78"/><path d="M24 21L27 37L35 29M76 21L73 37L65 29" fill="#e2a4a2"/><ellipse cx="34" cy="52" rx="5" ry="7" fill="#476b58"/><ellipse cx="66" cy="52" rx="5" ry="7" fill="#476b58"/><path d="M44 66L50 72L56 66M50 72V79M28 68L6 64M28 75L6 80M72 68L94 64M72 75L94 80" fill="none" stroke="#6b5143" stroke-width="3"/>',
      'Заяц':'<ellipse cx="34" cy="27" rx="12" ry="25" fill="#c6cfcd"/><ellipse cx="66" cy="27" rx="12" ry="25" fill="#c6cfcd"/><ellipse cx="34" cy="25" rx="5" ry="17" fill="#e2b4b6"/><ellipse cx="66" cy="25" rx="5" ry="17" fill="#e2b4b6"/><ellipse cx="50" cy="65" rx="34" ry="30" fill="#d8dfdb"/><circle cx="36" cy="60" r="4"/><circle cx="64" cy="60" r="4"/><path d="M44 73L50 79L56 73Z" fill="#b47c83"/><path d="M46 82V91H54V82" fill="white" stroke="#9ba9a1" stroke-width="1"/>',
      'Яхта':'<path d="M49 6V69M49 10L12 61H49ZM56 23L82 60H56Z" fill="#fff7dc" stroke="#668e9f" stroke-width="3"/><path d="M9 72H91L76 91H24Z" fill="#3b88a3"/><path d="M12 96H88" stroke="#a5cdd4" stroke-width="4"/>',
      'Катер':'<path d="M8 65H94L78 88H24Z" fill="#d77e64"/><path d="M27 62L36 32H61L76 62Z" fill="#e8dcbb"/><path d="M40 38H57L64 55H35Z" fill="#719daf"/><path d="M10 94H90" stroke="#a5cdd4" stroke-width="4"/>',
      'Маяк':'<path d="M35 30H65L77 94H23Z" fill="#fff3d5"/><path d="M30 58H70L73 73H27ZM33 39H67L69 49H31Z" fill="#ce7967"/><path d="M29 30V14H71V30ZM25 14L50 2L75 14Z" fill="#5b8392"/><path d="M38 18H62V28H38Z" fill="#f6d473"/><path d="M10 94H90" stroke="#6f9089" stroke-width="5"/>'
    };
    const svg=name==='Якорь'?HiddenObjects.icon('anchor'):`<svg viewBox="0 0 100 100" role="img" aria-label="${name}" fill="#3e4543">${art[name]||''}</svg>`;
    return `<span class="order-figure">${svg}<small>${name}</small></span>`;
  }
};
