# Studio visit

**An immersive, guided 3D visit of a studio flat, made to open from a link on any phone.**

👉 **Open it:** https://mohoss1985-tech.github.io/studio-visit/

![The studio: L couch, TV, wardrobes C1 and C2, bed and window](og.jpg)

Walk into the studio before moving in. You see it at eye height, at its real size (main room 2.5 × 4.2 m), with the real furniture placed where it will go: the L couch, the bed, wardrobes C1 and C2, the TV, the kitchen and the bathroom.

## Why this project exists

**A real need, not a demo.** The author needed to see how a small studio would actually look with their own furniture in it, and whether everything would fit. All they had was a 21-second video shot on a phone and a few measurements. Nobody can picture a flat from that, so the author rebuilt the experience of walking through it.

**What the author had to work with:**

- **A 21-second phone video** of the studio, plus short clips and photos of their own bed and couch
- **The room:** 2.5 × 4.2 m, ceiling about 2.4 m, a 70 cm entrance corridor
- **The walls and openings:** the wall beside the bed is 1.97 m long and 30 cm thick, and the window is about 60 cm wide
- **The bathroom:** about 1.5 × 2 m, with a walk-in shower at the back
- **The kitchen:** 60 cm deep, with a 60 cm fridge, a sink and a washing machine
- **The author's furniture:**
  - bed, 185 cm wide
  - wardrobe C2, 100 × 61
  - wardrobe C1, 120 × 42 and lower than C2
  - IKEA FRIHETEN L couch, 230 × 151
  - TV, about 95 cm wide

**How the author approached it, as a product owner.** In AI projects, the author thinks like a product manager: discovery starts from the real-life inputs, not from the tool.

1. **Discovery:** the author gathered what they actually had (video, measurements, photos of the furniture) and listed what was missing (door widths, ceiling height, where the kitchen sits).
2. **Definition of done:** a link anyone can open from WhatsApp, at real size, with a guided tour and furniture you can move.
3. **Build with AI:** Claude Code and a team of AI agents analysed the video frame by frame, reconciled it with the author's measurements and modelled each piece from its real size.
4. **Test with real use:** the author played it on a phone, recorded the screen, and fed back what felt wrong until it felt right. Examples: buttons covering the room, the couch missing, the TV overlapping a wardrobe.

**The result:** anyone the author shares the link with can walk through the studio from WhatsApp, see the L couch on the left as you come in, and try other layouts in Furnish.

### Why a 1-Bedroom too (v1.7.0)

**To have different options.** The app now opens with a choice: **Studio** or **1-Bedroom**. Both flats are in the same building and use the same furniture, so you can compare them side by side.

- **The 1-Bedroom:**
  - Living room 3.7 × 5.0 m with an L-shaped kitchen.
  - Bedroom 3.6 × 5.0 m with the bathroom in its corner.
  - A small entrance corridor, tall windows and two ACs.
- **How it was built:** AI agents read two walkthrough videos frame by frame and drew a floor plan. The author corrected it (the bathroom is on the north side) and approved it before anything was built in 3D.
- **It starts empty:** you add pieces from the same 16-piece furniture library, then take the tour.
- **Direct links:** `?apt=studio` or `?apt=onebed` opens one apartment directly. Each apartment keeps its own saved layout.

### Why Top 1, and why Blender (v1.9.0)

**We keep visiting apartments, and the method gets better with each one.** Every flat we look at gets its own visit, and each time the way we build it improves. For Top 1 we modelled the apartment in **Blender** and baked its light into the model, so it looks much more real than the earlier two.

- **Top 1:**
  - A 4.8 × 3.4 m studio. You walk in through a short entry; on the left are a kitchenette and a 1.8 × 1.55 m bathroom, and the fridge and washer stand on the right.
  - It starts empty, so you can furnish it from the same library.
- **How it was built:**
  1. AI agents read a 32-second video frame by frame, using the 60 × 60 cm floor tiles as a ruler.
  2. The author answered a few questions and approved the floor plan.
  3. Claude built the model live in Blender, through Blender's MCP link.
  4. Blender baked the light, wood and marble into a 1.4 MB file that loads fast on a phone.
- **Direct link:** `?apt=top1`.

## How to use it

| What you want | On a phone | On a laptop |
|---|---|---|
| **Guided tour** (9 stops, a caption at each) | Tap **Start the visit**, or **▶ Play tour** | Same |
| Walk freely, without the tour | Tap **Explore** in the pill. Tap **Tour** to go back to the guided visit | Same |
| **Switch apartment** | Tap **Studio** or **1-Bedroom** in the chip at the top left | Same |
| Jump to any stop | Swipe the pill up (or tap the stop name) and pick a stop, or **‹ ›** on the caption card | Same |
| Look around | Drag anywhere. The tour keeps going and waits for you | Drag with the mouse |
| Walk | Tap the floor where you want to go. The tour pauses on its stop | Click the floor, or `W` `A` `S` `D` / arrows |
| **See the spacing** | Tap **Top view**: the room from above, with the gap in cm between each piece. Tap the floor to go back down there | Same |
| **Zoom in / out** | Pinch with two fingers | Mouse wheel, or `+` `-` `0` |
| **Step back** | Pinch to zoom fully out, then keep pinching: you walk backward (walls still stop you) | `S` or `↓` |
| See what something is | Point the small dot at it: a name tag shows its name and size | Same |
| Open doors, wardrobes, the fridge, kitchen cabinets, the window | Tap a glowing dot: that door opens, and stops where the bed or a wall would stop it. Sliding doors slide aside | Click the glowing dots |

There is one mode: the tour is a guide you can follow, pause or leave at any time, and it always resumes from the stop you were at.

The 3D fills the whole screen. One small glass pill at the bottom holds the controls; it shrinks to a capsule while you walk, and captions fade in at each stop then fade out. The small plan in the pill shows where you are; tap it for Top view.

## Furnish: rearrange the room

Press **Furnish** (the gold-outlined button in the bottom bar), or **Rearrange the furniture** on the first screen, to see the room from above and rearrange it like a planner.

- **Move:** tap a piece, then drag it. Put a wardrobe or the TV against any wall and it turns by itself: back to the wall, doors facing the room.
- **Rotate:** tap the round arrow on the selected piece, the **Rotate** button, or twist with two fingers. A turn that does not fit is skipped, so a wardrobe can flip in place.
- **Only real places:** a piece turns red where it cannot go, for example inside a wall, on the kitchen or in front of a door. When you let go, it snaps to the nearest spot that fits.
- **Door swings:** the wardrobe doors are drawn as arcs, green where they can open and red where something is in the way, with a "% doors free" figure.
- **Gaps in cm:** while you move a piece, you see its distance to the nearest wall or piece.
- **Pieces:** 15 pieces are listed. Tap one to add it, or tap it again to remove it.
  - In the flat today: couch, bed, wardrobes C1 and C2, TV.
  - Extras: bedside chest, side table, rug, plant, floor lamp.
  - Furniture to try, at the sizes on the shop pages:
    - sliding wardrobes: BERGSBO 200 × 236 and 150 × 201 (IKEA PAX, 66 cm deep), Otis 192 × 53 × 200
    - SANDSBERG table and 2 chairs (67 × 67 table)
    - MULIG clothes rack (99 × 46 × 152)
- **Layouts:** four ready-made layouts: Original, Doors open, Wardrobe wall and Otis wardrobe, each with its "doors free" score.
- **Undo and Redo,** then **Share** to send your layout as a link.
- **Walk this layout:** you go back to the entrance and walk through what you arranged.

With the 1.85 m bed in a 2.5 m room, only a shallow wardrobe fits beside it: the Otis (53 cm deep) leaves 12 cm and keeps the couch and fully free doors. A 66 cm PAX with sliding doors misses by 1 cm. Furnish shows the trade-offs.

## As is / Styled

**As is** shows the flat in today's daylight. **Styled** switches to warm evening light. The plant and floor lamp are in **Furnish → Pieces**.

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
