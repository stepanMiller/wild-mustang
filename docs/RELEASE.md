# Ветер прерий, 2.0.0-rc.1

17 декабря 2026 года. Кандидат на приёмку, отдельная ветка `feature/living-world-2`. Главная кнопка «Путь на запад» открывает кампанию из десяти глав. В каждом прохождении 70 этапов. Двенадцать решений заменяют следующие за ними задания, меняют дружбу и видимые детали мест. Итог выбирается по большинству решений в пользу табуна, городка или железной дороги. При равенстве побеждает последний выбор среди лидеров. После финала можно исследовать мир, выполнять поручения или начать ещё раз с сохранением альбома.

Новая кампания хранится отдельно в `veter-living-v1`. Прежний ключ `veter-save` версии 3 остаётся у старых приключений. Сохранения привязаны к браузеру и адресу сайта. Игра не переносит их автоматически на другой адрес. Кампания 2.0 не обращается к API. Сервер взрослых тестов оставлен без изменений.

[Сборка, результаты и ограничения проверки](LIVING_TEST.md). Ветка не публикуется до приёмки владельцем.

# Ветер прерий, 1.3.1-rc.1

16 декабря 2026 года. В «Колокольчике у брода» добавлена записка от Рэя в журнале. Восемь текстов подготовлены с помощью OpenAI, проверены и отредактированы для сюжета. Остальные сцены используют местные подсказки. Детская игра не отправляет запросы к ИИ. Прогресс v3, озвучка и условия награды остались прежними.

Для взрослых предусмотрен отдельный тест по закрытому приглашению. В игре можно задать один из двух готовых вопросов по текущей сцене. Взрослый может прочитать ответ и сохранить его в журнале на этом устройстве. Текст не управляет сюжетом, заданиями или наградами. При сбое сети игра даёт обычную подсказку.

Сервер из `server/ray` развёртывается отдельно. В браузерную сборку попадает только общий словарь сцен. Вызов модели возможен после проверки приглашения и списания одного из заранее подготовленных разрешений. Сервер не пополняет их автоматически. При недоступности счётчика запрос к модели не выполняется. Тестовое окно ограничено по времени независимо от срока действия ключа.

# Ветер прерий, 1.3.0-rc.1

16 декабря 2026 года. Сборка на основе браузерной версии `fd1d11f`. В приключении «Колокольчик у брода» есть две дороги, три этапа, фонарь у поста и три поручения после финала. Новые реплики Рэя, Миры и Льва звучат локально. Проверки и ограничения описаны в [отчёте](BELL_TEST.md).

# Ветер прерий, 1.2.0-rc.1

«Звёздная тропа» добавляет пять заданий, музыкальную тему, самостоятельную точку входа и продолжение из финала «Песни долины». Совместимые сохранения v3 хранят ночную поездку в `adventures.starTrails`. Голоса героев, рассказчицы и подсказки заменены во всех историях. Прослушивание доступно из настроек и по ссылке с `#voices`. Отдельное отключение подсказок не мешает слышать героев и повторять задание вручную.

Сборка основана на `adcacd9`. Состав версии и SHA-256 исходных файлов указаны в [release.json](../public/release.json). Проверка на физическом iPad остаётся открытой. Предыдущий выпуск можно восстановить по исходному коммиту вместе с его аудиофайлами.

# Ветер прерий, 1.1.0-rc.1

## 12 декабря 2026 г.

Ветка `feature/song-of-the-valley` основана на `a6277ab`. Новая короткая музыкальная кампания доступна сразу. Три прежние главы открываются через «Дорога домой». Для основной истории, спасения табуна и долины используются независимые записи в локальном сохранении v3. Миграция со старых версий сохранена.

Перед публикацией проверяются сборка, модульные и браузерные тесты. После слияния workflow Pages повторяет проверки и публикует производственную сборку без тестовых функций. Контрольные суммы исходников и номер версии находятся в [release.json](../public/release.json). Результаты эмуляции учитываются отдельно от испытания на iPad Safari.


## 2026-11-28 update candidate: new hero and "Спасти табун"

Status: implementation and focused local QA are complete. The final source
commit, full cross-engine CI, merge and publication of this update are pending.
The previous dated publication record is preserved below.

The hero now has a coat without white markings, a dark forelock beside and below
his left eye, a black muzzle line and a dorsal stripe. The existing rig,
locomotion and playable fallback are retained.

The new repeatable adventure "Спасти табун" becomes available after the three
main chapters, including for existing saves that have already reached the ending.
A captain commands two mounted cavalrymen, who independently catch three wild
horses with animated lassos and bring them into a corral. Their artwork includes
holstered cowboy revolvers. Ветер opens the gate, leads the horses to a quiet
meadow and can then roam with the rescued herd or replay the adventure.

Save version 3 preserves the original main-story checkpoint and completed
chapters while storing the bonus episode separately. Legacy and version 2 saves
migrate. Invalid optional-adventure data is discarded without losing valid
main-story progress.

Local validation recorded 75/75 unit checks on the final integrated source,
including 15/15 adventure and persistence checks, and 2/2 focused
browser scenarios in each of Chromium desktop and Chromium iPad emulation.
Those browser scenarios cover autonomous capture, pause, save/reload during
capture and escape, release, completion, replay and return to the original story.
Those focused scenarios use a QA-only hero waypoint helper. A separate natural
touch route also passed, using actual browser touch input from the camp to the
completed rescue without hero teleports. Its silent screen recording and
screenshots are retained with source hashes. See `docs/QA.md` for exact scope.

Release record to complete after the remaining checks:

- Final commit and full CI, including WebKit: pending.
- Natural bonus touch route: passed, 1/1 in 1.8 minutes on Chromium iPad emulation.
- Merged commit, successful Pages run and public game verification: pending.
- Physical iPad Safari, sustained hardware FPS and independent Luka playthrough:
  not verified for this update.

The game remains a release candidate until the existing physical-device and
independent-play gates are documented.

## Published candidate, 13 October 2026

Release candidate published and verified 13 October 2026. All three story chapters are implemented, with animated in-engine characters, a family reunion, free-wander epilogue, chapter replay and versioned local saves. Play at https://stepanmiller.github.io/wild-mustang/.

## Implemented behavior

Chapter 1 preserves the original storm/meet/tracks/apples/creek/foal/hill story. The creek has a shallow ford, the submerged apple is moved to dry land, essential actions beat optional petting, tutorial keyboard/touch input works, partial rescue survives saves, and restart clears the world.

Chapter 2 adds willow landmarks, preparation of three ford stones, a safe crossing with both companions, sharing food and discovery of the mountain trail. Chapter 3 adds a winding pine route, a two-branch obstacle for the foal, the ridge, an explicit call to the herd and a short gallop into the family. Alex waves; the foal reaches the recognizable parent. The ending opens free wandering and all chapters remain replayable.

Horse, foal and five family horses use independently animated CC0 rigs. Alex has original skinned geometry and six skeletal clips. All game libraries, models, UI artwork and synthesized audio are local. No paid generation, asset purchase, account, backend or tracking was added. Unity and English Loop are untouched.

## Evidence and limits

- Final PR and gated Pages matrices each passed all 42 browser checks without retries. Production deployment and public byte-for-byte SHA-256 verification passed; see the final evidence in `docs/QA.md`.
- Production build succeeds. Fifteen unit checks validate real glTF skeletons/clips, character behavior/fallback and save migration.
- Chromium and Linux WebKit exercised real keyboard/pointer handlers, pause, checkpoints, repeat play, all three chapter transitions, reunion, epilogue and reload/replay. Deterministic progression tests teleport between objectives and fast-forward cinematics. They do not prove natural walking-route duration or a seven-year-old's independent comprehension.
- Actual rendered cast: `public/assets/characters/cast-preview.png`. Integrated family scene: `tests/evidence/reunion-gameplay.png` (visual sampling with a QA save/pose). WebKit story completion: `tests/evidence/webkit-story-ending.png`.
- The software browser benchmark is a desktop CPU renderer, not an iPad performance measurement. Final scene uses roughly 76-83 draws and 127k triangles in the recorded emulated view. No claim of 30 or 60 FPS on physical hardware is made.
- The final source was also sampled for terrain contact: all tested horse rigs had no sampled geometry more than .25 units below ground after the reunion meadow and slope corrections.

**Pending release gate:** real iPad Safari in landscape, sustained >=30 FPS, background/restore under iPadOS, and an independent child playthrough. Chapter lengths of 10-15 minutes remain a design target, not a measured claim. Follow `docs/QA.md` and record model/iPadOS/date. Until that gate is passed, this is a published release candidate rather than a certified final iPad release.

The deployment must rebuild with test mode disabled. `public/release.json` records the runtime source commit and SHA256 hashes for comparison with the published artifact.
