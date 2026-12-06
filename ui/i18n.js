// i18n: English UI strings. t('key', {vars}) looks up a key; pick(o) reads a label.

export const STR = {
  'brand': 'Studio visit',
  'intro.eyebrow': 'Walk in before you move in',
  'pick.eyebrow': 'Choose an apartment',
  'pick.lead': 'Pick one to walk through or furnish.',
  'intro.title': 'Start the visit',
  'intro.play': 'Start the visit',
  'intro.free': 'Explore',
  'intro.lead': 'A guided visit in {n} stops. Look around any time.',
  'intro.rearrange': 'Rearrange the furniture',
  'toast.furnishTip': 'Tip: tap Furnish to move the furniture yourself.',
  'bar.free': 'Explore on my own',
  'loading': 'Loading the studio…',
  'bar.play': 'Play tour',
  'bar.pause': 'Pause',
  'bar.replay': 'Replay',
  'bar.styled': 'Styled',
  'bar.asis': 'As is',
  'bar.furnish': 'Furnish',
  'hint.touch': 'Drag to look, tap to walk, pinch to zoom or step back.',
  'hint.back': 'Tip: pinch to zoom out, then keep pinching to step back.',
  'hint.desktop': 'WASD or arrows: walk (S or down: back) · Drag: look · Click the floor to walk · Scroll: zoom',
  'bar.top': 'Top view',
  'toast.backBlocked': 'Something is right behind you.',
  'top.hint': 'Gaps in cm · Tap the floor to go down there',
  'top.hintEmpty': 'Tap the floor to go down there',
  'top.none': 'Tap a spot on the floor',
  'tour.stop': 'Stop {i} of {n}',
  'tour.prev': 'Previous stop',
  'tour.next': 'Next stop',
  'guide.explore': 'Exploring',
  'mode.label': 'Tour or explore',
  'mode.tour': 'Tour',
  'mode.explore': 'Explore',
  'mode.tourGo': 'Back to the tour',
  'mode.tourAt': 'Tour, stop {i} of {n}: {title}. Tap for all stops',
  'guide.stopShort': '{title}, {i} of {n}',
  'apt.label': 'Apartment',
  'sheet.open': 'Stops and options',
  'sheet.close': 'Close',
  'sheet.switch': 'Go to {name}',
  'guide.stop': 'Stop {i} of {n} · {title}',
  'guide.steps': 'Tour stops',
  'guide.stepLabel': 'Stop {i}: {title}',
  'guide.away': 'Exploring. Tap ▶ to continue from {title}.',
  'guide.doneTop': 'Tour complete',
  'guide.done': "That's the studio. Now try your own layout.",
  'toast.styledOn': 'Styled: warm light and decor',
  'toast.styledOff': 'As it is today',
  'toast.saved': 'Layout saved',
  'toast.copied': 'Link copied',
  'toast.shareFail': 'Could not share. Copy the address bar link.',
  'toast.reset': 'Layout reset',
  'map.title': 'Plan',
  'map.you': 'You',
  'fz.title': 'Furnish',
  'fz.hint': 'Drag to move · Twist or tap Rotate · Snaps to 5 cm',
  'fz.hintEmpty': 'Tap a piece to select it',
  'fz.rotate': 'Rotate',
  'fz.done': 'Done',
  'fz.reset': 'Reset',
  'fz.share': 'Share',
  'fz.optional': 'Furniture: tap to remove or add back',
  'fz.fits': 'Fits',
  'fz.overlap': 'Overlaps something',
  'fz.door': 'Blocks a door',
  'fz.walk': 'Walkway under 60 cm',
  'fz.outside': 'Outside the room',
  'fz.locked': 'Fixed in place',
  'fz.gap': '{n} cm',
  'item.bed': 'Bed',
  'item.couch': 'Sofa bed',
  'item.sofa': 'Sofa bed',
  'item.c1': 'Low cabinet',
  'item.c2': 'Wardrobe',
  'item.chest': 'Bedside chest',
  'item.roundTable': 'Round table',
  'item.rug': 'Rug',
  'item.decor': 'Styled decor',
  'item.tv': 'TV unit',
  'nogl.title': 'Graphics acceleration is off',
  'nogl.body': 'This visit needs 3D graphics. Turn on hardware acceleration in your browser settings, or open the link in Chrome or Safari instead of the WhatsApp viewer.',
  'nogl.steps': 'Chrome: Settings, System, "Use graphics acceleration when available". Safari: update iOS, then open the link in Safari.',
  'nogl.retry': 'Try again',
  'err.generic': 'Something went wrong. Please reload.',
  'tour.skip': 'Skip'
};

/** apartment-specific text (room.json meta), e.g. setStrings({'guide.done': '...'}) */
export function setStrings(o) { for (const k in o || {}) if (typeof o[k] === 'string') STR[k] = o[k]; }

/** t('key', {n: 5}) -> string (falls back to the key). */
export function t(key, vars) {
  let s = STR[key] ?? key;
  if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  return s;
}

/** Pick the text of a label: a plain string, or an object with an `en` field (tour captions, catalog labels). */
export function pick(o) {
  if (o == null) return '';
  if (typeof o === 'string') return o;
  return o.en ?? '';
}
