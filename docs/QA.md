# Wild Mustang QA

## 2026-12-18 · Wild Mustang 3.0 · Дорога домой

На базе `4979526` и после правок пройдена третья глава с начала до «Мы дома». В отдельном профиле отмечены только главы 1 и 2. Третья открывается касанием через «Главы». В ней нет подстановки координат, готовых заданий, ускорения времени или перезагрузки. Playwright читает положение героя и препятствия, управляет джойстиком через сенсорный ввод Chromium и нажимает экранные кнопки.

На Windows в Chrome 158.0.8127.36 при размере окна 1194 × 834 и низком качестве графики пройдены все шесть заданий. Обе ветки убраны отдельными касаниями. После финальной сцены и кнопки «Гулять с табуном» Ветер переместился от x = 97, z = −94 до x = 94,35, z = −90,35. После отпускания джойстика скорость и обе оси ввода вернулись к нулю. В журнале шесть отметок о выполнении. Браузер не сообщил об ошибках. Web Audio зарегистрировал 19 запусков реплик, 390 запусков эффектов и ни одного недоступного звукового ресурса.

В Chromium 151 при повторной доставке события окончания выдоха обработчик обращался к уже освобождённому источнику. Панель ошибки перекрывала область поворота камеры. На той же версии Chromium после исправления прошли проверки звуковых подсказок, паузы и управления двумя пальцами. Тест на повторное и запоздалое событие проверяет, что следующий выдох остаётся управляемым.

Прошли 167 модульных тестов. В том же планшетном профиле отдельно проверены вращение камеры вторым пальцем, отмена касания, сброс управления при смене ориентации и возвращение в эпилог.

Отдельная проверка продолжения из сохранённого эпилога воспроизвела подсказку о повторном приветствии и незакрытое последнее задание. Обе ошибки исправлены. Тест окружения проверяет, что при отключении маркеров первый не загорается снова.

```sh
WILD_MUSTANG_HOME_ROUTE=1 npm test -- --project=chromium-ipad tests/home-route.spec.js
npm test -- --project=chromium-ipad tests/epilogue.spec.js
```

Снимки и журнал `route.json` сохраняются в каталоге результата Playwright. Для медленного запуска WebGL можно задать `WILD_MUSTANG_LOAD_TIMEOUT` в миллисекундах. Скорость симуляции остаётся штатной. Для физического iPad остаются открытыми стабильность FPS, нагрев и звучание в Safari.

## 2026-12-12 · Звёздная тропа

В набор включены тесты двух способов пройти ветку, анимации жеребёнка, сохранений между историями, прямого перехода к прослушиванию голосов и возврата после перезагрузки. Пройдены 98 модульных проверок. В ходе разработки Chromium 158 в режиме планшета прошёл оба сценария `tests/trails.spec.js`. [Игровые кадры](../tests/evidence/star-trails/) сняты в браузерах на Linux. [Проверка аудиофайлов](TRAILS_VOICES.md) включает декодирование и распознавание текста. Финальные проверки для конкретной ревизии выполняет GitHub Actions.

Для поездки без переноса персонажа запускайте `WILD_MUSTANG_TRAILS_ROUTE=1 npm test -- --project=chromium-ipad tests/trails-route.spec.js`. Сенсорный сценарий ведёт Ветра джойстиком. В этом сценарии ветку нужно перепрыгнуть. В обычной регрессии игрок сдвигает её. На физическом iPad проверьте динамики, кнопки на узком экране, уход в фон, возврат к огонькам и повторную поездку.

## 2026-12-12 · Песня долины

Базовая версия a6277ab. Локальные проверки на Linux в Chromium 143 с программным рендером SwiftShader. Пройдены 89 модульных тестов, включая проверку всех 108 звуковых файлов, проверку сохранений и анимаций встреч. Загрузка 62 новых реплик проверена отдельно. Первое полное прохождение с сенсорным вводом в окне 900 × 630 выявило скачок камеры в конце. В последующей версии камера удерживает кадр с семьёй до выбора действия.

[Проверка сенсорного управления](../tests/evidence/valley-route.md) использует джойстик и кнопки. [Кадры](../tests/evidence/valley-2026/) получены при другой проверке с фиксированным шагом симуляции. Обычный браузерный набор включает tests/valley.spec.js для запуска, сохранения, перезагрузки и перехода к первой главе. Актуальные результаты для финального коммита публикует GitHub Actions.

На реальном iPad Safari проверить звуковой баланс на динамиках и в наушниках, возврат из фона, поворот экрана, плавность на длинном маршруте, кнопки завершения и повторное прохождение ребёнком без подсказок взрослого.


## 2026-11-28: new hero and "Спасти табун" candidate

Base: main `a8301eb`; working branch: `feat/luka-herd-rescue`. The new appearance
and bonus adventure are implemented. This entry records local evidence before
the final CI and publication gates; it does not certify physical iPad behavior.

| Check | Observed result | Scope |
| --- | --- | --- |
| Full unit suite | 75/75 passed | Final integrated source, including the gate stopping-distance regression. |
| Adventure and persistence unit suites | 15/15 passed | Final validator, malformed-save regressions and the gate stopping-distance fix. |
| Focused Chromium desktop | 2/2 passed, about 2 minutes | 1440 x 900 viewport, desktop software renderer. |
| Focused Chromium iPad emulation | 2/2 passed, about 2 minutes | iPad Pro 11 landscape profile; desktop Chromium, not physical Safari. |
| Natural touch route for the new adventure | 1/1 passed, 1.8 minutes | Real browser touch movement and gate action from camp to completed rescue, without hero teleports. |
| Full final-head browser matrix and WebKit | Pending | No new-release result claimed. |
| Physical iPad Safari and independent Luka playthrough | Pending | Device, OS, sustained FPS and observations must be recorded. |

The focused browser runs used Chromium 158.0.8127.0 through
`WILD_MUSTANG_CHROMIUM_EXECUTABLE` and the existing
`PLAYWRIGHT_SINGLE_PROCESS=1` runner. They preceded the final cosmetic changes.
The standard GitHub Actions matrix remains the final cross-engine gate.

### What the new tests verify

`tests/herd-rescue.test.mjs` drives the actual adventure state machine with small
time steps and renderer-independent Three.js objects. Each horse must
progress through caught and corral states, while guards perform throw and escort
states. Rope diagnostics must have finite endpoints and a matching caught horse.
The tests reject teleports during the roundup, resume a real caught-horse
checkpoint, lead all three horses through the open gate to safety, emit completion
once, and reset actors correctly for replay.

`tests/herd-rescue.spec.js` starts from a version 2 completed-story fixture seeded
only once. Public buttons launch the adventure, pause, open the gate, continue,
restart and return to the original story. The guards catch and escort horses
through ordinary runtime code. The focused test moves only the hero between
waypoints through the localhost QA interface. It reloads during capture and
again during escape, checks the real saved data, and preserves completed chapters
`[1,2,3]` and the original story checkpoint. The fixture is not reapplied on
reload. This is a focused integration check, not evidence of natural touch travel
or an independent child playthrough.

`tests/persistence.test.mjs` verifies version 3 migration from legacy and version 2
data, separate bonus progress, continued access to the original ending, recovery
from corrupted bonus data and the requirement to complete all three main chapters
before unlocking the adventure.

QA found and verified fixes for a Three.js r128 geometry-method incompatibility,
the mounted guard's clearance at the corral back fence, and accepted corrupted
checkpoints that could stall the roundup. The final validator checks compatible
stages, route indices and unique two-way guard/horse assignments. Normal active
snapshots and resumed gameplay continue to pass the regression tests.

The natural touch run also found that the normal stopping glide could move the
hero outside the gate interaction radius. The action now allows 6.8 metres from
the gate centre, outside its five-metre movement envelope, and a regression test
checks availability at 6.2 metres and rejection at 7 metres. A repeated complete
touch run passed after that fix.

### First PR matrix and touch-driver correction

PR #20, run `46166695544`, passed 25 Chromium desktop and 25 WebKit scenarios.
The Chromium iPad job passed 27 scenarios but failed the new natural rescue
route in both attempts before reaching the gate. The focused adventure test,
including capture, reloads, freeing and replay, passed in all three profiles.

The delayed browser-control loop alternated between .15 and .80 joystick
deflection while the follow camera changed yaw. The held camera-relative input
therefore kept turning its world direction between observations. This caused the
automated driver to circle away from the gate. The natural rescue test now walks
with a .22 input cap, approximately 1.06 m/s, below the 1.2 m/s automatic camera
follow threshold. The runtime, camera behavior, collision and completion logic
are unchanged. Other tests retain their normal input range. Failure samples now
include heading, yaw, requested direction and observation intervals.

The local recheck deliberately uses a 1000 ms observation interval. The final
cross-engine matrix must be repeated for the revised test commit.

### Remaining release evidence

- Final source commit and full CI run: pending.
- Natural bonus touch route passed. Screenshots, the actual silent recording and
  source hashes are retained in `tests/evidence/herd-rescue-2026/`.
- Merged main commit, Pages deployment and public URL check: pending.
- Actual iPad Safari: inspect the hero from the front and both sides, play the
  entire bonus episode with touch controls, reload during capture and escape,
  background/restore Safari, replay, and return to the original chapters. Measure
  sustained rendering with the full mounted cast and record the device/iPadOS.
- Independent Luka comprehension and play duration: pending.

The earlier dated sections below retain their original results and source scope.

## Issue #14 Stage A evidence — 14 October 2026

Base: main `188f152`; feature branch `codex/ipad-polish-01`. Node.js 24.19.0,
npm 11.9.0, Debian 13, installed Chromium 154.0.8037.57, tablet viewport
1194 × 834 / DPR 2. These are desktop software browser measurements.

Native Chromium multi-touch reproduced the held-joystick camera defect: a
100px horizontal / 30px upward second-finger swipe changed yaw by only
0.00005976 rad. After correction the same gesture changed yaw by 0.55 rad and
pitch by 0.12 rad while retaining joystick input `{x:0,y:-0.4}`. Screenshots:
`tests/evidence/ipad-polish-01/{before,after}-camera-two-fingers.png` and
`{before,after}-camera-start.png`.

The new camera helper checks the complete boom and its smoothed endpoint against
terrain and the existing movement collider envelopes. Near an obstruction it
raises the view to keep at least 5.5m from the look point. It does not assert
collision against every decorative leaf or story mesh. Ten camera unit tests
pass; the full unit suite now has 25 passing checks. The four focused Chromium
tablet camera/touch/capture/rotation/background scenarios pass.

The first broader Chromium run correctly failed its console-error assertions on
the pre-existing `/favicon.ico` 404. A local original SVG and an explicit icon
link fix the cause; the error assertions are retained. The subsequent Chromium
run passed 36 scenarios and skipped four; two desktop story scenarios exceeded
their global wall-clock budgets under three concurrent software renderers. Both
passed unchanged assertions/timeouts on an isolated documented single-process
retry (2.5 minutes and 59.4 seconds). All 20 tablet scenarios passed on the full
run. Thus all 38 unique relevant Chromium scenarios passed, with these two
timing-only retries explicitly recorded. WebKit passed 18 scenarios, skipped
four optional/browser-specific diagnostics, and had zero failures/retries.
Together this validates 56 distinct relevant browser scenarios.

`tests/natural-route.spec.js` is deliberately opt-in with
`WILD_MUSTANG_NATURAL_ROUTE=1` on the Chromium touch project. It uses Chrome's
native multi-contact input protocol, real joystick/buttons, public quality
settings, public pause/Continue, and normal cinematic timing. Read-only diagnostic
positions, route definitions, collider geometry and saved partial progress guide
the automated driver; no game state/input/save/cinematic injection is permitted.
It does not measure independent child comprehension. A complete fresh journey
passed 1/1 in 19.6 minutes of automated wall time with the documented single-
process runner and a sole software renderer: all 18 objectives, both fords,
first-goal save/reload/Continue, three normal cinematics, reunion, completion
`[1,2,3]` and real joystick movement in the epilogue. No page/console errors,
teleports, injected inputs/checkpoints, unstuck or cinematic fast-forward occurred.
The public quality menu selected the low preset after the initial normal-quality
menu/start screenshots. See `after-natural-route.json`, driver preflight and
frozen build hashes under `tests/evidence/ipad-polish-01/`.

This wall time includes automated path observation/steering and software GPU
latency; it does not establish 10–15 minutes per chapter on iPad or a child
playthrough. Earlier incomplete harness runs exposed empty-contact cancellation
and a final-action phase predicate; these were corrected in the driver while
shipping gameplay remained unchanged. Baseline visual comparison uses a separately
guarded, explicitly scripted diagnostic capture and is not counted as natural
play.

Playwright WebKit 26.5 is installed in the workspace cache. Its missing Debian
libraries were obtained from signed Release/Packages metadata, SHA256 checked,
and extracted locally with additive links into the unmodified browser bundle.
The system `ldconfig` cache cannot see these local libraries, so this instance
uses the supported host-cache preflight override after all eight subprocesses
passed `ldd` and WebGL launch/readPixels checks. No TLS or package verification
was disabled. Actual Safari hardware remains untested.

## Standard validation

The automated suites load the built game at its real GitHub Pages subpath
`/wild-mustang/`. They exercise public menu/action controls, keyboard movement,
touch PointerEvent handlers, cancellation, pause, quest progression, save/reload,
and restart. A localhost-only `?qa=1` interface provides deterministic travel
between objectives and cinematic fast-forward. Quest progress is produced by the
real gameplay handlers, never written directly by tests.

Run:

```sh
npm ci
npx playwright install --with-deps chromium webkit
npm run build
npm run test:unit
npm test
```

The restricted local execution environment requires:

```sh
PLAYWRIGHT_SINGLE_PROCESS=1 npm test -- --project=chromium-desktop
```

CI runs ordinary Chromium and WebKit with desktop and iPad landscape emulation.
The Pages deployment waits for build, unit checks and browser tests, then rebuilds
without test hooks and uploads only `dist/`.

## Baseline evidence, 13 October 2026

Original commit: `6ba7765`.

- Desktop Chromium 151, 1180 x 820, software WebGL.
- Initial external Three.js CDN failed in the execution environment. Serving the
  exact installed Three.js r128 file locally reproduced the original game with
  zero uncaught page errors.
- Screenshots: `tests/evidence/baseline-desktop.png` and
  `tests/evidence/baseline-gameplay.png`.
- Code audit identified masked required actions, persistent keyboard gallop,
  incomplete foal checkpoints, new-game state reuse, paused airborne physics,
  and impossible deep-water guidance. These are regression targets.

## Actual iPad Safari manual release gate

Desktop WebKit and mobile emulation do not verify iPad hardware, Metal/GPU behavior,
Safari interruptions, or a child's independent comprehension. Record the actual
model, iPadOS version, Safari version, and date before marking this gate complete.

1. Open the published HTTPS URL in landscape. Start with a fresh save.
2. Follow the tutorial with the left joystick, right camera swipe, held gallop,
   and jump. Repeat with two fingers and interrupted touches.
3. Complete all three chapters without developer controls or adult instructions.
   Observe whether the landmarks, target cues and actions remain understandable.
4. Reload after meeting Alex, collecting apples and partially freeing the foal.
   Check Continue restores the same world and objective.
5. Switch tabs and background Safari during movement, a jump, a dialogue and the
   final cinematic. Return, resume, and confirm controls are released.
6. Rotate portrait and landscape. Confirm controls respect safe areas and every
   modal can be closed. Test browser zoom/text-size accessibility where relevant.
7. Reach the herd reunion, replay an unlocked chapter and verify overall progress
   survives replay. Verify new-game/restart buttons reset the selected adventure.
8. Measure sustained rendering for one minute in the valley and during reunion:
   accept at least 30 FPS on the representative device. Record quality setting,
   overheating, memory pressure and reload behavior.
9. Check music/SFX start only after a gesture, mute/settings persist, subtitles
   work without sound, and Safari Private Browsing/storage refusal fails gently.

Status: actual iPad Safari testing has not been performed in this environment.

## Automated release evidence, 13 October 2026

WebKit 26.5 on Ubuntu 24.04, iPad Pro 11 landscape emulation (1194 x 834,
DPR 2), completed all twelve initial scenarios. Eleven passed in the initial
matrix; the last tutorial transition exceeded its original 12-second wall-clock
wait. A targeted retry with the identical assertion and a longer wait passed.
The production simulation caps frame delta to 0.05 seconds, so a 2.2-second
simulation delay takes longer on software WebGL. No input or quest logic was
changed to make this pass. The committed test harness now accommodates this.

Four additional final checks passed: local render/layout, the rigged cast and
Walk/Trot/Gallop/Jump/Idle transitions, frame metrics, and the complete story.
After the final reunion target/cinematic/rock changes, a fresh full story run
again passed: all three chapters, unlocks, save, reunion, epilogue movement,
reload/Continue, and chapter replay without losing completion.

The last WebKit story run verified `src/game.js` SHA-256
`f276f5ed1dac39c36b42446b9e3ec0b7a2405d8eb91717a608fcc8626548939f`.
Source files stayed unchanged during that run.

Chromium 151 on the same software runner also passed five final checks:
rigged cast/gait transitions, local render/layout, partial foal rescue and
save/reload/completion, frame metrics, and all three chapters with reunion,
epilogue, save/reload and replay. That frozen copy predates the final reunion
staging adjustments verified by the later WebKit run. Normal CI checks the
final source in Chromium desktop, Chromium tablet and WebKit tablet projects.

Committed evidence:

- `tests/evidence/release-rigged-characters.png`
- `tests/evidence/release-chapter-1.png`
- `tests/evidence/release-chapter-2.png`
- `tests/evidence/release-chapter-3.png`
- `tests/evidence/webkit-qa-summary.json`

A short software-render sample recorded 76 draw calls and 126,688 triangles.
Its mean 337 ms frame interval reflects the restricted software driver and
concurrent automated workloads. It is not an iPad GPU measurement and cannot
establish the 30 FPS hardware release gate. Story tests teleport between
objectives and fast-forward cinematics; they use real interaction buttons and
separate real movement/animation checks. They do not establish a child's
independent navigation, actual adventure duration, or physical Safari behavior.
The actual-device checklist above remains open.


## Published candidate verification, 13 October 2026

Final PR [run 38405277258](https://github.com/stepanMiller/wild-mustang/actions/runs/38405277258) and gated Pages [run 38407337306](https://github.com/stepanMiller/wild-mustang/actions/runs/38407337306) each passed 42/42 browser checks across all three projects and 15/15 unit checks, without retries. The Pages run checked main merge `e86aef50bc89701549cc3a590f867b8575460c22` and deployed production successfully.

At 14:00 UTC the canonical public URL https://stepanmiller.github.io/wild-mustang/ returned 200. Public HTML, release.json, three runtime JS bundles and horse GLB matched the production build byte for byte by SHA-256. The manifest names runtime source commit `59528870f2949864fac824ebd09d08789e278d19`; `src/game.js` SHA-256 is `cbe6a458c67e6208d7035e430e75ba8b967c6fbb169dcee5853f51d88cde66b2`.

Public Chromium at 1024 x 768 exercised new game, tutorial skip, pause, menu, save and Continue. The model returned 200, save version was 2, QA hooks were undefined, and there were zero uncaught JavaScript/console errors or failed HTTP responses. This check used the execution environment's network proxy and a desktop tablet viewport. Actual iPad Safari, hardware FPS, independent child navigation and natural chapter durations remain unverified. Issues #8 and #9 track those manual gates.

## Issue #14 Stage B evidence — 14 October 2026

Feature branch `codex/prairie-polish-02`, stacked on Stage A. The three existing
terrain height functions, quest routes and saves remain. One prairie tree moves
from (22,34) to (27,39), with its matching movement collider, to clear the initial
wide camera. Other movement obstacles remain at their previous seeded positions.
Camera-only bounds include the actual global and chapter foliage, with finite
lower/upper limits so a view can still pass below a crown.

Production build and 33 unit checks pass. The integrated B WebKit suite passed
18 relevant scenarios (4 explicit skips), including full chapter/reload/replay.
After finite canopy bounds and the medium grass adjustment, all five WebKit
camera/performance focus scenarios passed again; the subsequent tree relocation
is covered by final screenshot capture and CI.

The first visual run found an opaque canopy at spawn and 151,603 triangles in
the first ending. These were fixed; assertions for the 150,000 medium triangle
budget remain. Medium grass is 4,000 blades; low/high presets remain supported.
Provisional draw-call ceiling was calibrated separately from the issue's actual
physical FPS gate; actual counts and matching before/after runtime hashes are
recorded rather than inferred from object counts. Final scene/gait captures use
explicitly scripted pose setup, with public controls for movement and camera.
They do not substitute for the native three-chapter route recorded under Stage A.

Matched before frames: `tests/evidence/prairie-polish-02/before-*`; after frames
and JSON use one verified frozen B runtime. Both final Chromium visual scenarios passed; idle/slope plus Walk/Trot/Gallop were captured from three distinct displayed camera angles with native touch controls. Maximum gait calls: 170; maximum gait triangles: 138655. The final scene peak is 149,559 triangles. The former finish card covers
37.53% of the tablet viewport and uses blur(14px); B covers about 12.02%, no blur,
with statistics collapsed by default. Physical Safari/FPS and child play remain
unverified. Original local geometry uses project MIT; no external art or cost.

## Issue #14 Stage C evidence — 14 October 2026

Feature branch `codex/audio-story-polish-03`, stacked on B. Local audio consists
of 23 original Russian HMM cue recordings and 12 sound/theme files, totaling
1,676,808 bytes. Every shipped file has a source/license/derivation hash in
`public/assets/audio/audio-manifest.json`; accessible game credits link to
`assets/licenses/audio-credits.html`. No speech engine/model/backend ships.
Full provenance: AUDIO_LICENSES.md. Primary source category for the horse call
was not independently accessible; pinned VoxeLibre confirms its per-file BY3
redistribution rights. A separate recorded snort is not claimed. Human listening
and physical iPad remain required. Cost: $0.

The voice cache retains at most three buffers/3 MiB; short effects are bounded
to 1 MiB and eight active voices. Ambience/music are media streams, with browser
internal memory unmeasured. Isolated Chromium/WebKit each decoded all 46 audited
candidates and passed 13 playback checks. In-game guidance now retains original
story dialogue: voice captions temporarily use the tracker description area.
Voice repeat resumes AudioContext synchronously inside its user gesture.

63 unit checks and production build pass. Before the final caption/getter
refinement, full WebKit passed 21 relevant scenarios/6 explicit skips, including
all chapters, save, Continue and replay. The latest frozen build on 4184 passes
all three audio scenarios and both actual companion scenarios in WebKit and Chromium: the child
can stop just inside the crossing zone while friends physically walk onto the
bank; sharing starts eating/offer/pet after the action, and Continue preserves
progress without replaying disposable scenes.

Two initial test-fixture errors were corrected without changing gameplay: x=10 was
exactly outside the strict 7m target radius (the valid edge setup is x=10.2); an
init script re-seeded its checkpoint on every reload, masking the saved progress
(the fixture now seeds once per session). The cinematic shortcut helper allows
90 seconds only for the new actual companion crossing, retaining every other
assertion, poll limit and scenario timeout.

The final native touch journey, matching runtime/asset hashes and new mini-scene
frames are recorded under `tests/evidence/audio-story-polish-03`. Initial aborted
diagnostic-getter attempt is parked separately in cache; it is not a successful
three-chapter result. Chromium final focus passed 5/5; WebKit final focus passed
five unique scenarios (three audio, two companion).

The final native journey passed 1/1 in 25.7 minutes of automated software-runner
wall time (10:11:11.141–10:36:51.118 UTC). It completed all 18 objectives, public
save/Pause/reload/Continue, both fords, ordinary cinematics, the family reunion
and touch movement in epilogue. The frozen runtime is core `acd008e`, game bundle
SHA-256 `76c3a1566358be18b1f6c67c1bbdc48319ba7650f0fdf219c6778086fba79605`;
HTTP hashes match all 41 recorded files, including every audio file. There are
33 checkpoints, 47 story events, no browser errors and no teleport, injected
input/checkpoint or cinematic acceleration.

Actual reaction observations include Alex `Pet`, hero/foal `Eating` after public
sharing, both companions on dry ground beyond the ford, and foal/parent 1.783 m
apart at reunion. Before/after reload the engine started 5 + 17 voice cues and
102 + 897 effects; unavailable audio stayed empty. Low-quality observed renderer
counts peaked at 146,220 triangles/181 calls. The protocol and its derived index
are linked from `tests/evidence/audio-story-polish-03/README.md`.

Pinned Playwright Chromium 151.0.7922.34 also passed the five new audio/companion
scenarios, 5/5 in 3.2 minutes, with the ordinary browser fixture. The initial CI
failed the full scripted story at `willow-crossing`: its hero jumped about 150 m
from chapter spawn while companions still walked behind. The unchanged 90-second
poll elapsed on software rendering. Local CFT151 reproduced this exact failure;
GitHub reporter annotations confirmed it in CI. The driver now uses public
Pause → Menu → Continue at the existing west-bank checkpoint, asserts unchanged
chapter/phase/quest/completion/trust/inventory/rescue/heading/position, then moves
only the hero to the next target. Both companions still cross through ordinary
game code. No shipping behavior, NPC speed, poll or scenario limit was changed. The corrected CFT151 full-story scenario passed 1/1 in 4.4
minutes (4.5-minute runner total), including all chapters and replay. Natural
touch evidence remains independent and unchanged.

On the corrected fixture, run 38555068059 passed all 23 Chromium desktop and
23 WebKit scenarios without retries. Chromium tablet was canceled by the
workflow's 20-minute overall cap, with no reported assertion failure. The suite
now discovers 29 scenarios per profile (opt-in/engine-specific skips apply), so
the job cap is 30 minutes to include install/build and the larger software-
rendered browser run. Per-scenario and assertion limits remain unchanged. The
whole matrix is rerun on this configuration before review readiness.

With the 30-minute job budget, run 38557587397 passed 23 desktop and 23 WebKit
scenarios without retries. Chromium tablet passed its other 24 scenarios; the
full-story case hit its global 300-second limit while replaying chapter two,
after completing the initial three chapters, epilogue and reload. The annotation
identifies `story.spec.js`'s replay call, not an exhausted 90-second crossing
poll. Both attempts reached that same scope; the raw annotations are retained in
`tests/evidence/audio-story-polish-03/ci-replay-timeout-diagnosis.json`.

Only this long 24-objective story/replay case now selects the public low graphics
preset through the settings menu and asserts the applied setting. Progress,
save/Continue, companions, every assertion and all scenario/poll limits remain
unchanged. Fresh per-test contexts leave UI/camera/characters/performance and the
new companion scenarios on default medium quality. The corrected CFT151 full
story/replay passed 1/1 in 3.0 minutes. These story screenshots are low quality;
medium visual budgets/captures remain separate evidence. No physical FPS claim
follows from the software-runner timing.

PR #17 remains subject to the GitHub checks on its final head before it is marked
ready. No physical Safari, hardware FPS, independent child navigation, human
listening or measured 10–15 minute chapter claim is inferred from these checks.
