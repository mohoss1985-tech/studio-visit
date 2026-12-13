// Furniture catalog: how each library piece is built, its name in the planner, its name tag, and which pieces you walk over.
// Shared by every apartment (main.js reads it; the apartment data only says where pieces go).
import * as F from './furniture.js';

// couch: back against the south wall (rot 180), so chaise 'right' puts the chaise along the west wall (Mo's plan)
export const FACT = {
  pax: M => F.makeWardrobePAX(M), platsa: M => F.makeWardrobePLATSA(M), bed: M => F.makeBedMALM(M, { w: 1.85, mattress: [1.8, 2.0] }),
  sofa: M => F.makeSofaFRIHETEN(M, { chaise: 'right' }), chest: M => F.makeChestMALM2(M), table: M => F.makeTableBURVIK(M),
  rug: M => F.makeRug(M, { kind: 'fur', w: 1.0, l: 1.5 }), tv: M => F.makeTV55(M, { wall: true, y: 1.25, w: 0.96, h: 0.56 })   /* screen centre 125 cm (Mo, v1.9.2; was 120): bottom 97, top 153 */,
  plant: M => F.makePlant(M, { h: 0.9 }), lamp: M => F.makeFloorLamp(M),
  // pieces to try (off by default): PAX + BERGSBO sliding doors in two IKEA sizes (one builder), SANDSBERG table and 2 chairs
  bergsbo200: M => F.makeWardrobeBERGSBO(M, { w: 2.0, h: 2.36, label: 'Sliding wardrobe 200' }),
  bergsbo200s: M => F.makeWardrobeBERGSBO(M, { w: 2.0, h: 2.01, label: 'Sliding wardrobe 200 x 201' }),
  bergsbo150: M => F.makeWardrobeBERGSBO(M, { w: 1.5, h: 2.01, label: 'Sliding wardrobe 150' }),
  sandsberg: M => F.makeTableSetSANDSBERG(M),
  otis: M => F.makeWardrobeOTIS(M), mulig: M => F.makeRackMULIG(M),   // Home Centre Otis (sliding, like BERGSBO), IKEA MULIG rack
};
export const LABELS = {
  pax: { en: 'Wardrobe C2' }, platsa: { en: 'Wardrobe C1' }, bed: { en: 'Bed' }, sofa: { en: 'Couch' }, chest: { en: 'Bedside chest' },
  table: { en: 'Side table' }, rug: { en: 'Rug' }, tv: { en: 'TV' }, plant: { en: 'Plant' }, lamp: { en: 'Floor lamp' },
  bergsbo200: { en: 'Sliding wardrobe 200 x 236' }, bergsbo200s: { en: 'Sliding wardrobe 200 x 201' }, bergsbo150: { en: 'Sliding wardrobe 150' }, sandsberg: { en: 'Table and 2 chairs' },
  otis: { en: 'Sliding wardrobe Otis' }, mulig: { en: 'Clothes rack' },
};
export const NO_COLLIDE = new Set(['rug', 'tv']);   // flat or wall-hung: you walk over / past them. Plant and lamp are solid now.
// name tag shown when you look at a piece (sizes are Mo's own numbers)
export const TIPS = {   // all sizes: width × height × depth
  pax: { name: 'Wardrobe C2', detail: 'IKEA PAX · 100 × 201 × 58 cm, 2 doors' }, platsa: { name: 'Wardrobe C1', detail: 'IKEA PLATSA · 120 × 123 × 42 cm, lower' },
  bed: { name: 'Bed', detail: '180 × 200 mattress, white frame 185 × 100 × 209 cm' }, sofa: { name: 'L couch', detail: 'IKEA FRIHETEN · 230 × 86 × 151 cm' },
  tv: { name: 'TV', detail: '43 inch · 96 × 56 × 5 cm' }, chest: { name: 'Bedside chest', detail: 'IKEA MALM · 40 × 55 × 48 cm' },
  table: { name: 'Side table', detail: 'IKEA BURVIK · Ø 38 × 55 cm' }, rug: { name: 'Rug', detail: '100 × 3 × 150 cm' },
  plant: { name: 'Plant', detail: '50 × 90 × 50 cm' }, lamp: { name: 'Floor lamp', detail: '32 × 170 × 32 cm' },
  bergsbo200: { name: 'Sliding wardrobe (BERGSBO)', detail: '200 × 236 × 66 cm' }, bergsbo200s: { name: 'Sliding wardrobe (BERGSBO)', detail: '200 × 201 × 66 cm' }, bergsbo150: { name: 'Sliding wardrobe (BERGSBO)', detail: '150 × 201 × 66 cm' },
  sandsberg: { name: 'Table and 2 chairs (SANDSBERG)', detail: 'table 67 × 75 × 67 cm, chairs 39 × 77 × 47 cm' },
  otis: { name: 'Sliding wardrobe (Otis)', detail: '192 × 200 × 53 cm' }, mulig: { name: 'Clothes rack (MULIG)', detail: '99 × 152 × 46 cm' },
};
