"""Исходники векторных иллюстраций. Для запуска игры этот файл не нужен."""
from pathlib import Path

DEST = Path(__file__).parent / 'art'
DEST.mkdir(exist_ok=True)

def save(name, title, content, sky='#cfe4d5'):
    (DEST / name).write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" role="img" aria-label="{title}">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="{sky}"/><stop offset="1" stop-color="#edf0d7"/></linearGradient><linearGradient id="sand" x2=".7" y2="1"><stop stop-color="#edba7b"/><stop offset="1" stop-color="#c77753"/></linearGradient><linearGradient id="pink" x2="1" y2="1"><stop stop-color="#fca9a6"/><stop offset="1" stop-color="#d36784"/></linearGradient><pattern id="grain" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".7" fill="#183e41" opacity=".07"/><circle cx="9" cy="10" r=".6" fill="#fff" opacity=".2"/></pattern><filter id="shadow" x="-40%" y="-40%" width="180%" height="200%"><feDropShadow dx="0" dy="10" stdDeviation="8" flood-color="#163f43" flood-opacity=".13"/></filter></defs>
<path fill="url(#sky)" d="M0 0h800v500H0z"/>{content}<path d="M0 0h800v500H0z" fill="url(#grain)" pointer-events="none"/></svg>''', encoding='utf-8')

save('sahara.svg', 'Песчаные дюны Сахары', '''
<circle cx="650" cy="100" r="49" fill="#fff6d0"/><circle cx="650" cy="100" r="65" fill="none" stroke="#fff6d0" stroke-width="1"/>
<g fill="#fff8e4" opacity=".7"><path d="M85 109h158q-8-18-35-16-9-25-38-14-16-28-44-3-24-1-41 33"/><path d="M420 71h127q-3-18-30-15-18-22-40-10-23-6-57 25"/></g>
<path fill="#d7ad83" d="M0 290 160 190 255 277 401 174 620 308 800 221v279H0z"/>
<path fill="#ebc797" d="m0 303 160-113-13 75 108 12 146-103-54 111 273 23 180-87v279H0z"/>
<path fill="#f3ce8e" d="M0 315Q145 229 342 319T800 282v218H0z"/>
<path fill="url(#sand)" d="M0 500V385Q193 225 446 377q158 80 354-8v131z"/>
<path d="M0 385q177-114 306-59-115-5-209 66T0 449" fill="#f8d99c"/>
<path fill="#f3d39a" d="M800 409q-189-155-350-60 105-25 180 49T800 457z"/>
<path d="M190 431q91-60 170-35M253 450q78-57 165-32M613 299q64-17 132-5" fill="none" stroke="#b97653" stroke-width="2" opacity=".35"/>
<g transform="translate(568 288)"><path d="M3 58V0m0 18-24-21m24 15 25-18" stroke="#775f42" stroke-width="7" fill="none"/><path d="M-51-7q-2-15 24-18 12-17 33-9 24-8 35 11 26 1 23 16z" fill="#638365"/><ellipse cx="3" cy="58" rx="35" ry="5" fill="#486a54" opacity=".2"/></g>
<g fill="#a56449"><ellipse cx="98" cy="460" rx="16" ry="5"/><ellipse cx="700" cy="458" rx="23" ry="5"/></g>
<g transform="translate(58 39)" stroke="#5e8272" fill="none" stroke-width="1.6"><circle cx="22" cy="22" r="21"/><path d="M22 4v36M4 22h36m-18-13 5 13-5 13-5-13z" fill="#5e8272"/></g>
''')

save('polar.svg', 'Дикая Арктика: белый медведь и пингвин на льдине', '''
<circle cx="636" cy="87" r="43" fill="#f9f2c7"/>
<path d="M0 226 114 113 212 226 330 153 455 244 589 162 800 233v130H0z" fill="#a3c8ca"/>
<path d="m114 113 98 113-86-38-40 17zM330 153l125 91-115-47-42 11zM589 162l211 71-179-27-67 19z" fill="#eef7e7"/>
<path d="M0 277q170-39 317 0t483-5v228H0z" fill="#76adb5"/>
<path d="M0 366q130-20 253-7t316-7 231 9M30 441q116-20 231-7m367-23 155 3" fill="none" stroke="#b9d9d7" stroke-width="3"/>
<path d="m135 331 131-53 349 7 90 57-77 64-310 26-191-48z" fill="#a5d1d0"/>
<path d="m135 331 131-53 349 7 90 57-194 35-257-1z" fill="#eff4e3"/>
<path d="m135 331 119 45 257 1 194-35-77 64-310 26-191-48z" fill="#cae4da"/>
<path d="m261 311 55 17-29 20m305-37-46 22 66 14" stroke="#bbd8ce" stroke-width="2" fill="none"/>
<g class="bear" filter="url(#shadow)">
<ellipse cx="327" cy="282" rx="120" ry="21" fill="#8daeb1" opacity=".3"/>
<path d="M233 207q-5-61 83-61 81-5 95 56l20 41-18 14-26-28-1 69q-2 14-34 8l-2-62-45 3-9 57q-19 14-39 2l6-52-42 6q-32-10-28-33z" fill="#fcf9e7"/>
<circle cx="226" cy="192" r="47" fill="#fcf9e7"/><circle cx="210" cy="149" r="18" fill="#fcf9e7"/><circle cx="211" cy="149" r="9" fill="#cbd9cd"/>
<ellipse cx="193" cy="208" rx="29" ry="20" fill="#f0eedc"/><ellipse cx="175" cy="204" rx="12" ry="9" fill="#234a51"/>
<circle cx="212" cy="183" r="4" fill="#234a51"/><path d="m188 222 16 2M263 299h24m68 0h26" fill="none" stroke="#b1c6ba" stroke-width="3" stroke-linecap="round"/>
</g>
<g class="penguin" filter="url(#shadow)">
<ellipse cx="567" cy="364" rx="48" ry="11" fill="#88adaf" opacity=".4"/>
<path d="m551 349-27 16q-7 9 13 8l27-10 8 8q32 4 27-7l-22-16" fill="#e9b15b"/>
<path d="M530 265q-35 45-26 60t29-20M591 268q33 29 34 49t-32-13" fill="#294c57"/>
<path d="M526 268q-6-24 3-50 8-28 36-28t38 33q7 24-7 60 22 75-29 78-50 4-41-93z" fill="#294c57"/>
<path d="M538 257q1-28 23-24 27-3 27 27-4 21 8 43 14 43-30 44-39 0-27-45z" fill="#fff7df"/>
<path d="m563 243-18 8 18 8 18-8z" fill="#e4ab5b"/>
<g fill="#f4f3dc"><circle cx="544" cy="230" r="8"/><circle cx="578" cy="230" r="8"/></g>
<g fill="#23434c"><circle cx="547" cy="230" r="3.7"/><circle cx="575" cy="230" r="3.7"/></g>
<path d="m535 270 13 8m36-6-12 8" stroke="#e3d9bd" stroke-width="3" stroke-linecap="round"/>
</g>
<g fill="#e8f3e4"><path d="m25 307 70-3-29 16-55-3zM713 446l61-4-22 17h-50z"/><circle cx="62" cy="65" r="3"/><circle cx="450" cy="95" r="3"/><circle cx="719" cy="161" r="3"/></g>
''', '#bad9df')

save('hero.svg', 'Лёва перед выступлением на сцене', '''
<path d="M0 0h800v500H0z" fill="#c9d9ce"/>
<path d="M0 0h155q-15 130-73 182L0 232zM800 0H645q15 130 73 182l82 50z" fill="#47716b"/>
<path d="M0 0h44l-7 180M100 0l-35 158M800 0h-44l7 180M700 0l35 158" fill="none" stroke="#335d5c" stroke-width="8" opacity=".5"/>
<path d="m296 0-116 420h440L504 0z" fill="#fff6d5" opacity=".38"/>
<path d="M0 420h800v80H0z" fill="#bb9375"/><path d="M0 437h800M0 473h800m-600-53v80m400-80v80" stroke="#a37d64" stroke-width="2"/>
<ellipse cx="395" cy="422" rx="101" ry="16" fill="#365859" opacity=".18"/>
<g class="hero-body">
<path d="m356 329-6 78 35 2 14-65 13 65 35-2-8-79" fill="#315761"/>
<path d="m349 403-9 17q-3 9 19 8h25l2-24m25 0 3 24h40q10-3-8-24" fill="#29464c"/>
<path d="M351 238q-35 5-43 51l-18 43 20 11 40-52M439 238q35 5 43 51l18 43-20 11-40-52" fill="#daaa56"/>
<circle cx="298" cy="338" r="15" fill="#e9b997"/><circle cx="490" cy="338" r="15" fill="#e9b997"/>
<path d="M349 238q46-21 92 0l15 105q-64 20-119 0z" fill="#edc571"/>
<path d="m379 234 16 25 18-25" fill="#e9b997"/>
<path d="M392 275h7v41h-7z" fill="#fcdf91"/><path d="m368 322 59 0" stroke="#c9a358" stroke-width="3"/>
<circle cx="334" cy="184" r="15" fill="#e1ad89"/><circle cx="453" cy="184" r="15" fill="#e1ad89"/>
<path d="M337 163q4-63 61-61 61 1 55 71l-6 29q-10 40-52 39-43-1-55-40z" fill="#edc4a1"/>
<path d="M338 174q-27-64 25-79 5-21 42-13 22-7 32 14 41 2 21 74l-15-34q-40 18-63-4-3 24-42 42z" fill="#5e5145"/>
<path d="m355 174 15-4m47 0 15 4" stroke="#695143" stroke-width="4" stroke-linecap="round"/>
<g fill="#31515a"><circle cx="365" cy="186" r="4"/><circle cx="425" cy="186" r="4"/></g>
<g fill="#d99681" opacity=".65"><ellipse cx="354" cy="205" rx="11" ry="6"/><ellipse cx="436" cy="205" rx="11" ry="6"/></g>
<path class="worried-mouth" d="M383 222q12-11 24 0" stroke="#985d4d" fill="none" stroke-width="3" stroke-linecap="round"/>
<path class="happy-mouth" d="M382 215q13 17 26 0" stroke="#985d4d" fill="none" stroke-width="3" stroke-linecap="round"/>
</g>
<g stroke="#638c80" fill="none" stroke-width="4" stroke-linecap="round"><path d="m292 125-17-12m11 45-26 2m232-40 17-15m-11 49 26 4"/></g>
<g transform="translate(590 269)"><path d="M0 142V31m-23 111h46" stroke="#426367" stroke-width="7" stroke-linecap="round"/><rect x="-15" y="-4" width="30" height="51" rx="15" fill="#31575f"/><path d="M-23 20v11q0 28 23 28t23-28V20" stroke="#567a79" stroke-width="5" fill="none"/></g>
<g fill="#54786f" opacity=".55"><path d="m204 87 5 13 14 5-14 5-5 13-5-13-14-5 14-5zM599 179l4 10 10 4-10 4-4 10-4-10-10-4 10-4z"/></g>
''')

save('flamingo.svg', 'Розовые фламинго на мелководье', '''
<circle cx="640" cy="89" r="45" fill="#fff4cd"/>
<path d="M0 257Q162 216 324 251t476-33v282H0z" fill="#a7c9b6"/>
<path d="M0 299q218-45 432-4t368-5v210H0z" fill="#82b4ae"/>
<g fill="none" stroke="#d5e2c6" stroke-width="2" opacity=".8"><ellipse cx="414" cy="416" rx="126" ry="16"/><ellipse cx="414" cy="416" rx="158" ry="26"/><ellipse cx="637" cy="338" rx="69" ry="10"/></g>
<g stroke="#c78679" stroke-width="7" fill="none" stroke-linecap="round"><path d="M388 313v104l-25 4m52-107 1 47 41 32-35 8"/></g>
<g filter="url(#shadow)"><ellipse cx="403" cy="291" rx="76" ry="49" fill="url(#pink)" transform="rotate(-13 403 291)"/>
<path d="M380 270q36-6 66 19-15 32-65 26" fill="#d3748b"/>
<path d="m339 286-37 21 33 6" fill="#da7891"/>
<path d="M450 280q58-15 47-69-10-39-47-55-34-12-19-46 14-33 51-24" stroke="#f0a0a5" stroke-width="27" stroke-linecap="round" fill="none"/>
<ellipse cx="482" cy="91" rx="28" ry="23" fill="#f5b0ad"/>
<path d="m498 91 28 10-13 30-21-25z" fill="#f4e0b7"/><path d="m520 113-7 18-15-17z" fill="#294d53"/><circle cx="485" cy="86" r="4" fill="#2a5155"/><circle cx="484" cy="85" r="1.2" fill="#fff"/>
</g>
<g transform="translate(404 151) scale(.57)" opacity=".9"><path d="M388 313v104m27-103v104" stroke="#c78679" stroke-width="7"/><ellipse cx="403" cy="291" rx="76" ry="49" fill="#e69b9e"/><path d="M450 280q58-15 47-69-10-39-47-55-34-12-19-46 14-33 51-24" stroke="#f0aaa7" stroke-width="27" fill="none" stroke-linecap="round"/><ellipse cx="482" cy="91" rx="28" ry="23" fill="#f5b0ad"/><path d="m498 91 28 10-13 30-21-25z" fill="#efdbaf"/><path d="m520 113-7 18-15-17z" fill="#294d53"/><circle cx="485" cy="86" r="4" fill="#2a5155"/></g>
<g stroke="#507e68" stroke-width="4" stroke-linecap="round"><path d="M56 348V245m0 44-27-33m27 49 28-41M728 296V206m0 47 21-33m-21 49-21-30M95 357v-64m0 19 18-25"/></g>
<g fill="#dfe5b7"><path d="m36 400 50-9 23 10-42 10zM656 462l40-8 23 7-37 11z"/><ellipse cx="166" cy="325" rx="20" ry="5"/></g>
''', '#d8dec8')

save('robot.svg', 'Робот-наставник Искорка приглашает в экспедицию', '''
<path d="M0 0h800v500H0z" fill="#24494f"/>
<circle cx="408" cy="256" r="190" fill="#2e595b"/><circle cx="408" cy="256" r="220" fill="none" stroke="#85b4a8" stroke-dasharray="3 13" opacity=".4"/>
<g transform="translate(57 102) rotate(-13)"><rect width="161" height="171" rx="15" fill="#e8ead5"/><path d="M10 12h141v110H10z" fill="#c2dacf"/><circle cx="122" cy="41" r="19" fill="#f6cc6b"/><path d="m10 122 45-62 32 27 24-15 40 50z" fill="#80a99c"/><path d="m55 60-16 42 16-10 15 10z" fill="#eff1da"/><path d="M24 143h109M24 154h72" stroke="#7b9b8e" stroke-width="5" stroke-linecap="round"/></g>
<g transform="translate(604 55) rotate(13)"><rect width="128" height="147" rx="13" fill="#e8ead5"/><path d="M10 12h108v85H10z" fill="#dcae98"/><path d="M10 97q47-58 108-2" fill="#c17f67"/><circle cx="92" cy="35" r="17" fill="#f6ce7c"/><path d="M22 117h84M22 129h54" stroke="#7b9b8e" stroke-width="5" stroke-linecap="round"/></g>
<ellipse cx="399" cy="447" rx="128" ry="19" fill="#112f37" opacity=".45"/>
<g filter="url(#shadow)">
<path d="m331 368-7 56q10 19 42 3l15-53m57-6 9 57q28 16 43-4l-12-53" fill="#659d91"/>
<path d="M314 276q86-40 171 0l13 88q-85 49-196 0z" fill="#b5d8b9"/>
<path d="M328 291q68-20 139 0v60q-68 27-139 0z" fill="#91bba7"/>
<circle cx="399" cy="321" r="24" fill="#244e51"/><path d="m400 302 5 13 15 6-15 5-5 14-5-14-14-5 14-6z" fill="#f6cc6b"/>
<path d="m310 286-47 56-15-4m238-53 47-53 23 6" stroke="#659d91" stroke-width="23" fill="none" stroke-linecap="round"/>
<g fill="#f2cb6e"><circle cx="247" cy="337" r="17"/><circle cx="555" cy="236" r="17"/></g>
<path d="M398 112V75" stroke="#82b8a7" stroke-width="9"/><circle cx="398" cy="64" r="17" fill="#f6cc6b"/><circle cx="398" cy="64" r="28" fill="none" stroke="#f6cc6b" opacity=".2"/>
<rect x="267" y="155" width="31" height="61" rx="12" fill="#619b90"/><rect x="503" y="155" width="31" height="61" rx="12" fill="#619b90"/>
<rect x="290" y="116" width="218" height="152" rx="46" fill="#d5e4c7"/>
<rect x="309" y="137" width="180" height="108" rx="32" fill="#21474e"/>
<g fill="#f6cc6b"><rect x="343" y="167" width="18" height="29" rx="9"/><rect x="437" y="167" width="18" height="29" rx="9"/></g>
<path d="M382 209q17 17 34 0" stroke="#a4d9bd" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M324 124h54" stroke="#f4f3db" stroke-width="6" stroke-linecap="round"/>
</g>
<g fill="#f6cc6b"><path d="m599 324 7 20 21 8-21 8-7 20-7-20-21-8 21-8zM185 344l5 13 14 5-14 5-5 14-5-14-14-5 14-5z"/><circle cx="242" cy="68" r="4"/><circle cx="650" cy="422" r="5"/></g>
''')
