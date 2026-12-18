# Wild Mustang production status

## 2026-12-17 · Путь на запад

- [x] Проверить репозиторий и восстановить выпуск 1.3.1 через все проверки Pages.
- [x] Добавить 10 глав, по 70 этапов, 12 решений, 21 героя, 7 территорий, 3 финала и свободную прогулку.
- [x] Проверить три полных маршрута в WebKit, автономную загрузку и независимость сохранений. [Результаты](LIVING_TEST.md).
- [ ] Проверить управление, озвучку, перезапуск и быстродействие на физическом iPad.
- [ ] Получить решение владельца о выпуске 2.0.

## 2026-12-16 · Колокольчик у брода

- [x] Проверить исходную сборку fd1d11f и 98 исходных модульных тестов.
- [x] Добавить две дороги, встречу с Рэем и память о маршруте.
- [x] Проверить голос, управление и сохранения новой истории в браузере.
- [x] Пройти три дополнительных поручения на сенсорном экране в WebKit и проверить их сохранение.
- [ ] Проверить на физическом iPad.

## 2026-12-12 · Звёздная тропа

- [x] Открыть пять заданий с главного экрана и из предыдущего музыкального финала.
- [x] Дать выбор на тропе, показать прыжок жеребёнка и сохранить выбранный путь.
- [x] Заменить 85 прежних голосовых записей и озвучить все 13 фраз ночной поездки. Подготовить прослушивание голосов.
- [x] Проверить обе развилки, переход между эпизодами и сохранение старых глав.
- [ ] Проверить на реальном iPad озвучку, управление и плавность после нескольких поездок подряд.

## 2026-12-12 · Песня долины

- [x] Сохранить три главы основной истории, эпилог и «Спасти табун».
- [x] Открыть музыкальную историю с первого запуска и хранить её состояние отдельно в сохранении v3.
- [x] Реализовать поиск жеребёнка, проводку через три арки, дуэт, встречу с семьёй и прогулку.
- [x] Обновить скелетных персонажей, позу приветствия и работу камеры вблизи.
- [x] Добавить вечернее небо, извилистую тропу, траву, тени, цветы и светлячков.
- [x] Озвучить диалоги и заставки, добавить меняющуюся музыку и звуковые ответы.
- [x] Пройти новую историю в Chromium с сенсорным вводом без телепортаций.
- [ ] На физическом iPad проверить частоту кадров, читаемость и громкость голосов на фоне музыки.
- [ ] Проверить, как Лука самостоятельно находит жеребёнка, понимает паузу доверия и отвечает на поляне.

Текущий результат проверок и публикации виден в GitHub Actions. Архив предыдущих этапов приведён ниже.

## 2026-11-28: hero appearance and the herd rescue adventure

Current update status: implemented on `feat/luka-herd-rescue`, based on main
`a8301eb`. Final-head CI and publication of this update are pending. Earlier
dated results below remain the historical record of the published game.

- [x] Remove the hero's white coat markings, add a dark forelock beside and below
  the horse's left eye, a muzzle line and a dorsal stripe. Preserve the existing
  rig and animations, and apply the new appearance to the playable fallback.
- [x] Add the repeatable bonus adventure "Спасти табун", unlocked after all three
  story chapters. A captain and two mounted cavalrymen autonomously catch three
  wild horses with visible lassos and lead them into a corral. The player opens
  the gate and leads the horses to a safe meadow. Holstered cowboy revolvers are
  part of the cavalry artwork.
- [x] Keep the original story checkpoint and completed chapters separate from
  bonus progress. Save version 3 migrates legacy and version 2 saves; invalid
  optional-adventure data does not discard valid main-story progress.
- [x] Verify the integrated full unit suite at 75/75, including the adventure and
  persistence suites at 15/15 with the gate stopping-distance regression.
- [x] Pass both focused browser scenarios in Chromium desktop, 2/2, and Chromium
  iPad emulation, 2/2, including autonomous capture, pause, two reloads, release,
  completion, replay and return to chapter one.
- [x] Complete the natural touch route through the bonus adventure, 1/1 in
  1.8 minutes, with actual browser touch movement and gate interaction. Preserve
  screenshots, a silent recording and source hashes in the evidence directory.
- [ ] Run the full browser matrix, including WebKit, on the final commit.
- [ ] Record the merged commit, successful Pages deployment and public game check.
- [ ] Verify the new appearance, complete bonus episode and sustained performance
  on physical iPad Safari. Record an independent Luka playthrough separately.

See `docs/QA.md` for the exact scope and limitations of the local checks. Physical
iPad, hardware FPS and independent child-comprehension gates remain open.

## Earlier production record, 13 October 2026

The original browser world is preserved. Unity and English Loop are unchanged. The three-chapter release candidate is implemented and built, with licensed animated characters and a complete reunion. A physical iPad and independent child playthrough remain release gates.

## November 2026 landscape upgrade

- [x] Rebuild the valley horizon, chapter lighting, water and vegetation in the playable world.
- [x] Run the production build and all 63 unit checks.
- [ ] Verify sustained frame rate, readability and touch exploration on a physical iPad.

## Foundation, issue #5

- [x] Original scene reproduced and captured at commit 6ba7765.
- [x] Walkable ford, dry-land apples, required action priority, working tutorial/input, pause freeze, checkpoint migration and clean restart.
- [x] Pinned Three.js 128, local runtime, Vite build at /wild-mustang/ and verified dist-only Pages workflow.
- [x] Five persistence unit tests and scripted six-objective chapter-one completion/replay.
- [x] PR #10 merged after GitHub CI 24/24 passed across Chromium desktop, Chromium tablet and WebKit tablet emulation. Run 38397634765 at bf271148.
- [x] Actual Safari manual checklist provided; physical testing is recorded below, not inferred from emulation.

## Characters, issue #6

- [x] Actual source Horse.gltf and source CC0 license verified and saved.
- [x] Local 761,596-byte GLB with 50 joints, peaceful clips, authored Trot, original bay/blaze and distinct foal proportions.
- [x] Five independently rigged family horses and original 18-bone Alex with six animations.
- [x] One skinned draw per horse, graceful playable fallback and seven character unit checks.
- [x] Browser-rendered cast, locomotion transitions and corrected ground contact sampled in-engine.
- [x] License/hash/animation catalogue published in ASSET_LICENSES, CHARACTERS and characters.json. Spend $0.

## Full story, issue #7

- [x] Three playable, replayable chapters with 18 objectives, landmarks, routes, interaction effects and short dialogue.
- [x] Willow ford preparation, shared rest, mountain obstacle, visible ridge and explicit family call.
- [x] Final gallop, foal/parent reunion, Alex wave, 'Мы дома', credits/source attribution register and free-wander epilogue.
- [x] Persistent chapter unlocks, next chapter, saved partial interactions, continue and repeat without losing completed chapters.
- [x] Chromium and WebKit automated start-to-ending progression, epilogue/reload/replay evidence. Tests use deterministic travel/cinematic acceleration; duration and child comprehension are unmeasured.

## Release QA, issue #8

- [x] Build and 15 unit checks pass; three-project GitHub CI matrix runs 14 browser scenarios per project on the integrated candidate.
- [x] Local Chromium final 5/5 focus passes; WebKit 12 unique scenarios plus repeated final integration/last-finale gate pass. See QA.md for exact source snapshots and timing-only retries.
- [x] Local assets, glyph-independent SVG controls, 44px touch targets, portrait hint, safe areas and versioned saves.
- [x] Reduced terrain/grass budget, instanced distant peaks, single-draw contact shadows, bounded family scene and actual load gating.
- [x] Software frame/draw metrics recorded separately from hardware requirements.
- [x] Candidate published and verified: Pages run 38407337306 passed 42/42 browser scenarios and 15 unit checks. Public HTML, release.json, all runtime bundles and GLB exactly match the production build by SHA-256.
- [ ] Actual iPad Safari landscape: all chapters, background/restore, orientation, touch cancellation and replay.
- [ ] Sustained >=30 FPS on recorded representative iPad; no desktop software benchmark can satisfy this.
- [ ] Independent Luka playthrough and observed chapter durations against the 10-15 minute design target.

Current release classification: 1.0.0-rc.1. Do not close #8 or master #9 as a fully certified iPad release until the outstanding physical/child gates are recorded. The public candidate can be tested immediately after deployment.

## Post-release polish, issue #14 — 14 October 2026

Stage A is implemented on `codex/ipad-polish-01`, based on main `188f152`. The published main release remains unchanged.

- [x] Reproduce native browser two-finger input: holding the joystick suppressed camera swipe; retain before/after game screenshots.
- [x] Allow independent joystick/camera pointers; preserve gallop ownership and clear canceled/capture-lost/rotated/backgrounded inputs.
- [x] Reset the actual camera position with the hero; constrain the desired and smoothed boom against terrain and movement obstacle envelopes, preserving visible hero distance.
- [x] Add ten camera unit checks and four cross-engine touch/camera regressions; focused Chromium tablet checks pass.
- [x] Fix the confirmed missing favicon request with a local original SVG.
- [x] All 56 relevant Chromium desktop/tablet and WebKit tablet scenarios pass; two desktop timing-only retries use the documented single-process runner.
- [x] Complete three-chapter native touch journey, both fords, save/reload, natural cinematics and epilogue passed in 19.6 minutes of automated software-runner wall time; no teleport or simulation/input mutation.
- [x] Stage A PR #15 ready for review; GitHub run 38540716117 passed all three profiles on 79b037a. Before/after evidence and frozen build hashes included.
- [x] Stage B implemented: chapter palettes, layered ridges, flowers, willows/pines, batched scenery, slope-aligned cast and compact emotional endings. Both final Chromium visual cases pass; 33 unit checks, full WebKit story regression and camera focus pass. PR #16 is ready for review; run 38545491658 passed all three profiles on 9a2395f.
- [x] Stage C implemented on `codex/audio-story-polish-03`: 35 local licensed audio files, 23 Russian cues, voice captions/repeat/mute, bounded caches, actual ford escort, optional friend reactions and coherent family/Alex formation. 63 unit checks pass; the five final audio/companion scenarios pass in Chromium and WebKit. Full three-chapter native touch journey passed in 25.7 minutes of automated wall time, with save/reload, natural cinematics and epilogue; zero injected progress. Stage C PR #17 includes before/after screenshots, frozen build hashes and the full protocol. Its final-head CI must be green before review readiness.

Physical iPad Safari, hardware FPS, independent child comprehension and 10–15-minute chapter durations remain separate unverified gates. Automated route planning around observed colliders is not a child's independent playthrough.

## Wild Mustang 3.0 | Realism — private review, 18 December 2026

- [x] Base the candidate on the ten-chapter 2.0 campaign at `fa657456`, retaining its serialized story and settings formats.
- [x] Replace the illustrated title screen with the animated in-engine horse. Update the playable cast, gait contacts, balance, daylight, grass, creek, town buildings, sound and touch interface.
- [x] Package the new local textures with the offline game. Support the existing local Wi-Fi launcher for iPad review.
- [x] Complete all six chapter 3 objectives by touchscreen from the unlocked chapter picker, wait for «Мы дома», walk with the herd and check the saved epilogue. See [QA](QA.md).
- [x] Frame Alex, the foal and parent together, ease the last strides and clear stale objectives during the cinematic and family walk. Keep the four hoof shadows in the existing instanced draw and pan the strikes with the camera.
- [ ] Record sustained FPS, thermal behaviour, speaker balance and touch comfort on a physical iPad in Safari.
- [ ] Obtain owner approval for publication.
