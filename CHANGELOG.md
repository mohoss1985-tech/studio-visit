# Changelog

## v1.9.2 - 2026-12-13
- Top 1: no more saw-tooth flicker on the window sills (new export without coplanar faces). Walking camera far plane 40 m -> 30 m and a polygon offset on the floor shadow catcher, for depth precision on phones.
- Top 1: remodelled WC from the new export (clean shape, flat white with baked vertex-colour shading, no lightmap). The loader now keeps glTF vertex colours (COLOR_0).
- TV (43 inch, 96 x 56 cm) hangs higher in every apartment: screen centre 125 cm from the floor (bottom 97, top 153 cm), was 120 cm (bottom 92). No clash with windows or ACs in any layout.

## v1.9.1 - 2026-12-13
- Top 1, final sharp export: crisp tiling textures (floor tile, wood, marble, paint) plus 6 baked lightmaps on uv1 (models/top1_lightmaps/), applied as in Top 1/blender/bake/WEB_NOTES.md (room/buildGlbRoom.js webLightmaps). The room is not tone-mapped; every map is at maximum anisotropy.

- One step per tap, all 3 apartments: a forward tap now moves 60-80 cm, never more. The named stops stay as chapters (title + caption); captionless in-between steps sit about every 70 cm along the planned walk path (through doorways, 28 cm from walls) and look the way you walk (`ui/steps.js`). The progress bar shows the chapters, each filling with its own steps. A replay from the end starts again at the front door. A few chapters moved by 5-30 cm so no step is shorter than 60 cm.
- Name tags: a long size line wraps to a second line instead of being cut off ("...185 x 100 x 20...").
- Top 1, WC & shower: one view from the bathroom threshold with the whole water heater above the WC (no separate look-up).
- Top 1: 12 short tour steps instead of 4 (Front door, Entry, Hall ahead, Fridge & washer, Kitchenette, Bathroom, WC & shower, Bathroom looking out, Studio door, Studio, Windows, Looking back). Each Next moves about 1-1.5 m or turns, never across a room. The bathroom steps inside exist only when the model's door lets you in (dev/make-top1.mjs decides).
- Sharper: up to 2 device pixels per CSS pixel on every apartment (was 1.5; still drops when frames fall), every model texture at the GPU's maximum anisotropy with trilinear mipmaps.
- Ready for the reworked Top 1 export: baked light on uv1 as a lightMap (meta.lightmap, room/buildGlbRoom.js applyLightmaps).
- Top 1 furniture: proper shading. The room stays exactly as baked; only library pieces go through AgX, lit by a window key light, a soft sky/floor fill and the environment. Whites keep their folds, dark fabrics stay dark, and soft shadows land on the floor through an invisible shadow catcher.
- Progress bar: with 9+ stops the segments get thinner gaps and a wider bar, so 12 stay readable.

## v1.9.0 - 2026-12-13
- New apartment: **Top 1**, modelled in Blender and light-baked (`models/top1_baked.glb`, 1.4 MB, 6 JPEG atlases; path set once at the top of dev/make-top1.mjs, written to data/top1/room.json `meta.glb`). Entry, hall with the kitchenette and bathroom on the left and fridge + washer on the right, and the 4.8 x 3.4 m studio, empty and ready to furnish. Guided tour in 4 stops: Entry, Hall & kitchen, Bathroom, Studio. `?apt=top1` opens it; the start screen now shows 3 cards, and the switch chip has 3 segments.
- Walking, plan, top view and Furnish come from Mo's spec (dev/make-top1.mjs turns top1-plan_v2.json into data/top1/room.json). The door leaves are read from the GLB and are solid. The bathroom door is modelled fully open against the wall, so you can walk into the bathroom (61 cm clear) and the Bathroom stop stands inside. The app checks this from the model on its own.
- Name tags on the fixtures with W x H x D: kitchenette, fridge, washer, WC, basin, water heater, shower, AC, windows, doors.
- Top view and Furnish hide the model's ceilings, roof slab, cove LEDs and downlights.
- Light: the baked model is drawn unlit with no tone mapping (AgX and exposure are already in its JPEGs); library furniture gets a soft fill only. An unbaked export still gets a daylight rig with AgX.
- Fix (all apartments): the tap-me dots of furniture switched off in Furnish no longer show through walls.

## v1.8.1 - 2026-12-06
- Apartment switch always visible: a small "Studio | 1-Bedroom" chip at the top left, one tap from any mode.
- Free navigation: a "Tour | Explore" switch in the pill. Explore walks freely with no autoplay or captions; Tour resumes from your stop. The lit half always shows the mode, and walking switches to Explore on its own.

## v1.8.0 - 2026-12-06
- New immersive layout (designed with Mo's design skills, inspired by Juice): the 3D fills the screen and the controls live in one floating glass pill (772 of 844 px clear on a phone, was 703). The pill shrinks to a capsule after 3 s of walking or looking; caption cards fade in at stops and out again. Swipe the pill up for stops, Styled and the apartment switch.
- Step back: pinch to zoom fully out, then keep pinching to walk backward. Same wall collision; a one-time tip explains it.
- Design audit fixes: captions fit 2 lines with all numbers kept, 44 px touch targets, larger text, "Explore" and "Furnish" used everywhere, picker without the empty band, top-view hint for an empty flat, slightly narrower portrait view (less ceiling), the finger ring waits 120 ms.
- Furnish plan: the 1-Bedroom kitchen is labelled once.

## v1.7.0 - 2026-12-06
- New apartment: **1-Bedroom** (living room 3.7 x 5.0 m with L kitchen, bedroom 3.6 x 5.0 m with the bathroom in the north-east corner, small corridor, tall windows, 2 ACs). It starts empty: add pieces from the same 16-piece library in Furnish, then take the 8-stop tour.
- Start screen asks "Studio or 1-Bedroom". A small switch chip in the dock changes apartment. `?apt=studio|onebed` opens one directly. Each apartment has its own saved layout, and share links carry the apartment.
- Movement: the eye now keeps at least 28 cm from walls, kitchen and open door leaves. Tap-to-walk finds a path around walls and through doors instead of stalling against them, and open doors are solid.
- Studio: AC now shows on the wall (it was placed twice its height, above the ceiling). Floor tiles are 60 x 60 cm in both apartments.
- Data moved to data/studio/ and data/onebed/. Windows, ACs and kitchen runs can be lists.

## v1.6.1 - 2026-12-05
- Furnish library cards: names wrap onto at most 2 lines then end with an ellipsis, and the size "W x H x D cm" sits on its own smaller, muted line. No more cut-off text such as "BERGSBO sliding doors".
- Cards are wider (134 px) with even padding and a clear order: icon, name, size, action. Tap targets stay well above 44 px. Size and action line up across all cards.

## v1.6.0 - 2026-12-05
- Furnish library: new piece "Sliding wardrobe 200 x 201 x 66 cm" (IKEA BERGSBO pair of sliding doors, white, article 505.252.94, on a PAX frame). Same BERGSBO family as the 200 x 236 and 150 x 201 pieces, which keep working.
- Every library card and name tag now shows width x height x depth in cm.
- Lighting: less overexposure (exposure 1.0 to 0.82, hemisphere light 0.42 to 0.26, environment 0.4 to 0.22, ceiling spots 52 to 16), warm off-white walls, a warm directional light with soft shadows.
