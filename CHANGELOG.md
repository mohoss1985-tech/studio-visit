# Changelog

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
