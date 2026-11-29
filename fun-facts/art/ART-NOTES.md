# Иллюстрации расширенного урока

Созданы встроенным инструментом ImageGen, без CLI/API-ключа. Исходные PNG сохранены в `originals/` и не изменены; их уменьшенные игровые версии находятся рядом как WebP. Старые векторные иллюстрации сохранены отдельно и больше не используются уроком.

## Общая часть промптов

Use case: illustration-story. Asset for a children's science discovery game ages 8–11. Art: exquisite contemporary children's picture book, hand-painted gouache and coloured pencil details, delicate paper texture, rounded expressive characters with believable anatomy, organic detailed forms, atmospheric depth, soft cinematic light, beautifully polished, NOT flat primitive vector shapes. Cohesive palette: warm cream, sage, deep teal, gold ochre, peach. Landscape 8:5 full bleed, NO text, lettering, diagram labels, borders, UI or watermarks.

## Сцены и обязательные ограничения промптов

- **sahara:** sweeping Sahara sand dunes at sunrise, warm ochre peach sands, distant rugged mountains, tiny acacia tree, pale turquoise sky and delicate clouds. Do NOT include snow (the question asks whether snow can occur here), no cacti. Hand-painted gouache with coloured pencil details and subtle paper texture, atmospheric depth, warm cream, sage, teal, golden ochre palette. Full bleed landscape 8:5 composition, no borders, UI, lettering, text or symbols.
- **polar:** imaginary encounter in the wild Arctic on a pale ice floe. Polar bear on the left at x≈31%, y≈55%; one black-and-white penguin on the right at x≈71%, y≈58%, within x=60–82%, y=32–84%. Turquoise water, snowy mountains, cool aqua sky and warm sunlight. No other animals, people, clothes or overlaps. The coexistence is an intentional scientific error for the detective task.
- **hero:** lovable boy aged 9 with tousled brown hair, ochre sweatshirt, teal trousers, sneakers, visibly slightly nervous before a school performance. Full body center, hand lightly on chest, anatomically correct fingers, worried eyebrows, not distressed. Sage velvet curtains, wooden floor, microphone on the right, soft warm spotlight, no audience or signs.
- **flamingo:** two anatomically believable flamingos in a shallow turquoise lagoon. Large bird center-left, graceful neck, accurate black-tipped bent bill, thin visible legs and layered coral-pink feathers; smaller bird farther right. Reeds, ripples, sage wetland, golden morning light, peach sky. No accessories.
- **octopus:** curious orange-red octopus sitting on an underwater rock. Exactly eight distinct curling arms with two rows of suckers, natural eyes and large soft mantle. Sunbeams, turquoise water, corals, plants, sand and bubbles. No hearts, numerical symbols, labels or clothes.
- **venus:** luminous cream-and-ochre Venus with dense swirling cloud atmosphere against a deep teal starfield. Tiny warm Sun far left, painterly curved orbital light trail. Not Earth; no oceans, continents, rings, alien cities, clocks, numerals or other large planets.
- **bats:** charming brown bat flying above a forest stream at blue hour. Clearly open alert eyes, pointed ears, delicate furry body and anatomically believable articulated wing membranes. Dusky plum wings, teal forest, moths, fireflies and golden twilight. Non-scary, no vampire teeth, blindfold, human hands or clothes.
- **rainbow:** curious girl aged 9 in a sage raincoat and ochre rain boots, three-quarter back view near center, looking over a wet meadow after a shower. Light comes from BEHIND the viewer onto her shoulders. Droplets sparkle, rain clouds recede ahead, puddles and distant hills. No rainbow yet, and no visible Sun disk in front of her.
- **robot:** explorer robot Spark with a rounded pale sage and cream enamel body, brass fittings, gold star emblem, friendly amber eyes on a dark teal glass face, smiling mouth and antenna. Waves hello while holding an expedition journal. Cozy teal observatory, globe, magnifying glass, plants, glowing dust motes, warm round window, softly blurred shelves. Tactile painted enamel, full body visible, no readable text.

Подготовка: Lanczos до 1280×800, WebP quality=88, method=6. Координаты детектива проверены на подготовленном изображении и на разных размерах игрового экрана.

## Дополнительный кадр эксперимента

`originals/flamingo-gray.png` создан редактированием исходного `flamingo.png` встроенным ImageGen. Игровая копия — `flamingo-gray.webp`. Промпт: сохранить композицию, позы, фон, освещение, ноги и клюв; поменять только перья большой птицы с кораллово-розовых на естественные светло-серые и кремовые, сохраняя фактуру гуаши. Маленькая птица на фоне остаётся розовой. Без текста, рамок и интерфейса. Слои плавно смешиваются в игре в зависимости от выбранного рациона и времени.

`originals/hero-calm.png` — дополнительный кадр ImageGen для Лёвы. Промпт: сохранить личность мальчика, одежду, сцену, камеру, позу и стиль; изменить только тревожное выражение на мягкую уверенную улыбку и расслабить плечи. Игровая копия: `hero-calm.webp`.

`originals/penguin.png` — вырезка ImageGen из `polar.png`. Промпт: извлечь только императорского пингвина целиком, сохранив позу, пропорции, детали оперения и стиль гуаши; без медведя, льда, фона, земли, теней и текста; настоящий прозрачный фон. Игровой WebP сохраняет прозрачность и пропорции, размер не больше 320×460. Он используется для перетаскивания между полюсами.
