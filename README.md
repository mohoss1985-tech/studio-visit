# Studio visit

**An immersive, guided 3D visit of a studio flat, made to open from a link on any phone.**

👉 **Open it:** https://mohoss1985-tech.github.io/studio-visit/

![The studio: L couch, TV, wardrobes C1 and C2, bed and window](og.jpg)

Walk into the studio before moving in. You see it at eye height, at its real size (main room 2.5 × 4.2 m), with the real furniture placed where it will go: the L couch, the bed, wardrobes C1 and C2, the TV, the kitchen and the bathroom.

## How to use it

| What you want | On a phone | On a laptop |
|---|---|---|
| **Guided tour** (9 stops, with a caption at each) | Tap **Start the visit** or **Tour** | Click **Start the visit** or **Tour** |
| Next / previous stop | **‹ ›** in the bottom bar | **‹ ›** in the bottom bar |
| **Walk freely** | Drag with your left thumb | `W` `A` `S` `D` or the arrow keys |
| Look around | Drag with your right thumb | Drag with the mouse |
| Walk to a spot | Tap the floor | Click the floor |
| **Zoom in / out** | Pinch with two fingers | Mouse wheel, or `+` `-` `0` |
| See what something is | Point the small dot at it: a name tag shows its name and size | Same |
| Open doors, wardrobes, kitchen cabinets, the window | Tap the glowing dots | Click the glowing dots |

The small plan in the bottom bar shows where you are and which way you face.

## Furnish: move and remove the furniture

Press **Furnish** in the bottom bar to switch to a top view of the room.

- **Move** a piece: tap it, then drag it. It snaps every 5 cm.
- **Turn** it: tap **Rotate**, or twist with two fingers.
- **Remove** a piece, or add it back: tap its name in the furniture tray (couch, bed, wardrobes, TV, bedside chest, side table, rug).
- A label warns you when a piece **overlaps something**, **blocks a door**, leaves a **walkway under 60 cm**, or sits **outside the room**.
- **Reset** puts everything back. **Share** gives you a link to your layout.
- Your layout is saved on your phone. Press **Done** to walk through it.

## As is / Styled

**As is** shows the flat as it is today. **Styled** adds warm light, a plant and a floor lamp, to picture it lived in.

## Good to know

- It runs in the browser: no app to install. WhatsApp's own viewer may block 3D, so if you see "Graphics acceleration is off", open the link in Chrome or Safari.
- Sizes come from the owner's own measurements and plan. Some heights and finishes are estimates from a video of the flat.
- Built with [three.js](https://threejs.org) 0.165, no build step: plain HTML and JavaScript modules.

## Files

| Path | What it holds |
|---|---|
| `index.html` | The page, and the "no 3D" fallback |
| `main.js` | Puts everything together |
| `data/room.json` | Walls, doors, window, kitchen, bathroom and lights, in metres |
| `data/layout.json` | Where each piece of furniture stands |
| `data/tour.json` | The 9 tour stops and their captions |
| `engine/` | Renderer, lights, materials, walking, collisions, tap-to-open |
| `assets/` | The furniture and fixtures, modelled from their real sizes |
| `ui/` | Bottom bar, tour, Furnish mode |
| `textures/` | Floor, walnut, quartz and bathroom tile |
