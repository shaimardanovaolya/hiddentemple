# Guardian Run

An independent match-3 playable prototype. All game instructions are in English.

## Rules

The guardian walks straight toward the top edge of the gem board. The upper arena and lower board have the same width in every orientation. Four rechargeable mines sit along the route: two near the start and two near the board.

Swap adjacent gems to form a horizontal or vertical match of three or more. Invalid swaps do not spend a move. Collected gems send multicolour sparks straight upward in their original columns. Only the guardian or mines intersecting those columns are hit. Central matches miss the side mines; outer-column matches can charge the mines on that side. Each actual mine hit adds one charge. The mine counter and bar visibly fill on arrival. A full mine explodes automatically; excess charge is retained, and it can recharge. Mine explosions deal damage only while the guardian is within the configured reach along the route; at the default full-path reach all four mines can hit the guardian anywhere along the route.

Each spark that actually hits the guardian deals the configured direct damage (default 1 HP). Gems cleared by a board bomb deal four times that direct damage. The bomb itself is not a coloured gem and gives neither charge nor direct spark damage.

## Board bombs

A connected group of at least five matched gems of the same colour creates a bomb. This includes a straight line, T, or L shape; two disconnected triples do not qualify. One cell in the group is kept as the bomb instead of being collected. Preferably this is the destination of the player's swap.

Tap the bomb, or swap it with an adjacent gem, to detonate it. It clears a 3 by 3 area around itself. Another bomb within this area also explodes, forming a chain. The actual coloured gems removed by the blast charge the four side mines and send stronger sparks to the guardian. Creating a bomb does not immediately detonate it. Refill creates ordinary coloured gems only.

All matching, cascades, flights, charge arrivals and explosions resolve before the guardian advances exactly one step. A bomb activation is also one move. After 6 moves the guardian reaches the board and drops one row of six fixed stones. Play continues; the guardian stays at the edge. Each stone takes two orthogonally adjacent match waves to clear. Any board bomb or side-mine explosion removes every stone on the entire board, regardless of distance or remaining layers. Stones do not swap, fall, match, or produce sparks.

## Balance settings

Original values: guardian health 240; 6 steps; upper two mines charge after 3 hits; lower two after 6 hits; mine damage 80; blast reach 100% of the route; direct spark damage 1 per gem (4 per bomb-cleared gem).

The settings dialog pauses gameplay and input. Changing settings starts a new attempt when the dialog closes. Settings stay saved in this browser. Restart keeps them; Reset balance settings restores the original values. Blocked or damaged browser storage does not prevent play.

## Запуск

Откройте `Play.cmd` в этой папке двойным щелчком. Игра откроется в браузере; окно сервера нужно оставить открытым до конца игры. После игры закройте это окно. Нужен установленный Python 3; сторонние библиотеки и интернет не нужны. Phaser включён в папку проекта.

Сервер использует порт 8000. Если уже запущен сервер родительского проекта, можно открыть `http://127.0.0.1:8000/mine-guardian/`. Если порт занят другим приложением, новый сервер покажет ошибку и не будет останавливать чужие процессы.

## Кратко об управлении

Собирайте совпадения, чтобы отправлять искры в монстра и заряжать мины, находящиеся прямо над собранными фишками. Монстр делает один шаг после каждого правильного хода. Пять связанных совпавших фишек создают бомбу на поле: нажмите на неё или поменяйте её местами с соседней фишкой для взрыва 3 на 3 клетки. Взрыв запускает соседние бомбы. Искры от бомбы наносят четырёхкратный прямой урон; урон боковых мин зависит от близости монстра. По умолчанию монстр доходит за 6 ходов и высыпает верхний ряд камней с прочностью 2. Два совпадения рядом убирают камень. Любой взрыв бомбы или боковой мины убирает все камни со всего поля целиком. Верхние две мины заряжаются от 3 попаданий искр, нижние — от 6; оба значения можно менять в настройках. Игра продолжается после сброса камней; монстр остаётся у края.

Original artwork is kept separately in `assets/source`; game textures are `assets/golem.png` and `assets/mine.png`.
