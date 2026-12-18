# Game assets, source and license register

No imported third-party gameplay asset is approved by this document alone. Every model, animation, texture, font and audio track included in a distributable build must have an entry here.

| Asset / role | Source & creator | License + proof | Download/version | Modifications | Distributed? |
|---|---|---|---|---|---|
| Procedural horse, Alex, terrain and effects in original `index.html` | This project | Project MIT (see LICENSE); validate provenance before external commercial distribution | Existing source | Procedural geometry | Yes (source code) |
| Vетер, foal and five herd horses | Quaternius Ultimate Animated Animal Pack, [official source](https://quaternius.com/packs/ultimateanimatedanimals.html) | CC0 1.0; source License.txt saved at `public/assets/licenses/quaternius-animals-license.txt` | Horse.gltf, verified 2026-10-13; GLB 761,596 bytes, 2,182 triangles, 50 joints | Bay coats, pale blaze, distinct foal anatomy, original Trot derived from Walk, peaceful clips only | Yes; redistribution permitted, no attribution required, cost $0 |
| Alex and six skeletal animation clips | Original authored `src/characters/alex.js` | Project MIT; no imported model | Authored 2026-10-13; 18 bones, 3 skinned draw calls | Idle, Walk, Run, Wave, OfferApple, Pet | Yes, cost $0 |
| Story trails, landmarks, UI SVGs, synthesized audio and contact shadows | Original project source | Project MIT | `src/story/`, `src/ui-icons.js`, `src/contact-shadows.js`, `src/game.js` | Entirely local geometry, textures and Web Audio | Yes |
| Prairie ranges, sky and ground paintings, creek surface, grass, willows, conifers and revised character shadows | Original geometry, canvas textures and shaders written for this project | Project MIT | November 2026, in `src/prairie-*.js`, `src/creek.js`, `src/scene-style.js`, `src/story/environment.js`, `src/game.js` and `src/contact-shadows.js` | Generated locally at runtime and packaged with the game | Yes. 0 generation credits and $0 in purchases |
| Three.js runtime and bundled glTF utilities | [mrdoob/three.js](https://github.com/mrdoob/three.js/tree/r128) | MIT, preserved dependency license | 0.128.0 pinned in package-lock.json | Bundled with Vite; core play has no CDN/font requirement | Yes |
| Veter's left forelock, dark muzzle line and dorsal stripe | Original project code in `src/characters/hero-appearance.js`, applied to the already licensed horse geometry | Project MIT for added code; source horse remains CC0 | 2026-11-28 | Hero-only cloned surface/skin modifications; pale blaze replaced by coat color; matching procedural fallback | Yes; no new downloaded art or cost |
| Captain, cavalrymen, hats, holstered revolvers, lassos, corral and camp | Original project geometry in `src/adventures/` | Project MIT | 2026-11-28 | Built locally; wild horses and mounts reuse the existing CC0 horse and animation clips | Yes; no paid generation or purchase |
| Evening sky and cover | Original artwork generated for this game using OpenAI image generation | Project artwork under the applicable generation terms | 2026-12-12 | Encoded to local WebP, cover composed in CSS, landscape projected in the sky shader | Included in this build, no external runtime service |
| Skin, eyes, mouth, mane and tail | Project code in src/characters, based on the existing Quaternius rig | MIT for project code, original rig CC0 | 2026-12-12 | See CHARACTER_POLISH.md | Yes |
| Evening meadow, skyline, arches and particles | Project procedural geometry, canvas artwork and shaders | Project MIT | 2026-12-12 | Generated from a fixed seed in the browser | Yes |
| Musical score and effects | Project and GoodListener via VoxeLibre for foal and herd | MIT for new compositions and synthesis, CC BY 3.0 for both adapted calls | 2026-12-12 | [Credits and reproduction](VALLEY_SCORE.md) | Yes, source and attribution included |
| Star Trails, particles and sky | Original geometry, shaders and effects in src/adventures/trails*.js and src/prairie-sky.js | Project MIT | 2026-12-12 | Night lighting over the existing evening artwork | Yes |
| Starlight | Original composition and synthesis in tools/night-score.py | Project MIT | 2026-12-12 | [Score and loop](NIGHT_SCORE.md) | Yes |
| All Russian speech, including game guidance | Original project script, AI speech synthesized offline via [TeraTTSv2 by TeraSpace](https://huggingface.co/TeraSpace/TeraTTSv2) | CC BY 4.0 within the project's rights to the recordings | 2026-12-12 | [Processing, attribution and model terms](TRAILS_VOICES.md) | 98 recordings in the original voice release. No weights or recordings from the former TTS engines |
| Sheriff Ray, post, lantern, mill, reeds, bell, parcels, prints, lights and choice icons | Original project geometry, animations and SVG paths in `src/adventures/bell-*.js` | Project MIT | 2026-12-16 | Built locally and rendered on the existing terrain | Yes |
| 19 additional Russian lines for Ray, Mira and Lev | Original project script, AI speech synthesized offline via [TeraTTSv2 by TeraSpace](https://huggingface.co/TeraSpace/TeraTTSv2) | CC BY 4.0 within the project's rights to these recordings | 2026-12-16 | [Manifest](../public/assets/audio/audio-manifest.json) and [production notes](TRAILS_VOICES.md) | 15 lines for Ray, two each for Mira and Lev. No models |
| Living World speech for 15 characters | Original project script, synthetic voices made locally with [TeraTTSv2 by TeraSpace](https://huggingface.co/TeraSpace/TeraTTSv2) | CC BY 4.0 within the project's rights to the recordings | 2026-12-17 | [Processing and model terms](LIVING_AUDIO.md), [speech manifest and SHA-256](living-voices.json) | 25 MP3 files, no model weights |
| Living World score, train, wind, puzzle tones and chimes | Original composition, synthesis and effects in `src/living/sound.js` | Project MIT | 2026-12-17 | Composed and synthesized with Web Audio | Yes, code only |

## Rules
- Source a rigged quadruped with compatible animation clips; a still image alone is not a playable horse.
- Verify actual pack model and saved license evidence before moving its files into `public/assets/`.
- If a license requires attribution, display it in accessible game credits and here.
- Do not copy characters from films or third-party games.
- Do not include licensed-for-one-account paid binary assets in this **public** GitHub repository unless redistribution rights are explicit.
- For paid AI models, keep a record of generation tool/version, commercial reuse rights, total credit cost and Blender/GLB rig and animation QA. Free placeholder art is not proof of final visual quality.

Machine-readable provenance and SHA256 checksums: `public/assets/licenses/characters.json`. Animation names, durations, import tooling and screenshot evidence: `docs/CHARACTERS.md`. No purchase, paid generation or credit debit occurred.

<!-- Wild Mustang verified audio appendix -->

## Historical recording credits, issue #14 Stage C

The Stage C voice files and their later Piper counterparts have been replaced. See [current speech credits](TRAILS_VOICES.md). The following describes the historical build.

The selected 35 local audio files have an individual source/licence/hash register in [AUDIO_LICENSES.md](AUDIO_LICENSES.md) and `public/assets/audio/audio-manifest.json`. Russian cue recordings use the specifically licensed RHVoice Aleksandr-HQ voice and are distributed as CC-BY-SA4.0 audio with full speaker/team attribution. Environmental sound/Foley retains its per-file CC0/BY3.0/BY4.0 rights and modification notices. Accessible local credits: `public/assets/licenses/audio-credits.html`; original voice-model licence snapshot is included. Engine/models are offline authoring tools and do not ship. Cost $0; human listening and physical iPad gates remain open.

<!-- End Wild Mustang verified audio appendix -->

## 3.0 frontier architecture

The timber-frame livery, false fronts, coopered water tower, telegraph spans, corral and porch fittings are original, locally rendered geometry. The six `public/assets/prairie/mill-*.webp` maps are original procedural images of sawn oak, clapboard, sheet metal, masonry, window glass and packed earth. `src/living/art/mill-textures.py` reproduces them from a fixed seed with NumPy and Pillow. The artwork and generator are distributed under the repository's MIT license.

## Realism 3.0 preview (18 December 2026)

| Asset | Source and use |
| --- | --- |
| Daylight prairie panorama, photographic grass clumps and bay coat surface | Original assets generated for this project using OpenAI image generation, distributed as local WebP derivatives under the applicable generation terms. The panorama is projected behind the playable terrain. The two grass cutouts share an alpha atlas. The coat is sampled on the moving skin. |
| Landscape maps and western joinery | Original authored maps for ground, foliage, wood, metal, masonry and glazing. Local WebP files and the project-authored geometry and shaders ship with the game. Project MIT for authored code and procedural assets. |
| Resident anatomy and period clothes | Original indexed geometry for jaw, eyes, tailored sleeves and waistcoats, leather boots and felt hats. Original settlement models, local lighting and contact shadows. Project MIT. |
| Horse movement and cast | Project modifications to the previously credited Quaternius CC0 rig. Visually grounded hooves, exertion, gait-specific contacts and directional shadows are calculated in-game. |
