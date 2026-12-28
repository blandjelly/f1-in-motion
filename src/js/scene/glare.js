/* ---------- glare: what a lens does with very bright light ----------
   Numbers shared by the two versions, GLSL in scene/post.js and TSL in ultra/glare.js. Both work like this:
     down    the picture is made smaller LEVELS times, starting at half size. The first step keeps only what is bright and, in alpha, only
             what is as bright as a floodlight; very bright single pixels count less, so nothing sparkles
     up      from the smallest one back, every level is spread softly and added to the next. The sum of many soft circles falls off evenly
             from the middle, like in a real lens; a few blurs of fixed size show as discs with an edge
     halo    the alpha of the finished sum, and of a wide step of it (WIDE), added once more in white: a round light around the floodlights that
             falls off evenly. Rays like those of an aperture were tried twice: a head of ten lamps turns them into a hedgehog
     ghosts  their faint mirror images on the other side of the middle of the picture */
export const LEVELS = 7;
export const SPREAD = 0.86;                     /* how much of the next larger circle is added: more means a wider, softer glow */
export const WIDE = 3;                          /* which step of the way up makes the wide part of the halo */
/* scale: place against the light's own, negative on the other side of the middle; level: which size of the picture, so how soft */
export const GHOSTS = [
  { scale: -0.42, level: 3, tint: [0.35, 0.6, 1.0], share: 0.5 }, { scale: -0.85, level: 4, tint: [1.0, 0.62, 0.3], share: 0.8 },
  { scale: -1.7, level: 3, tint: [0.4, 1.0, 0.7], share: 0.28 }, { scale: 0.45, level: 4, tint: [0.75, 0.45, 1.0], share: 0.5 }];
/* the 13 samples of a step down: [x, y] in pixels of the larger picture and the five overlapping squares they form, with weights */
export const TAPS = [[-2, -2], [0, -2], [2, -2], [-2, 0], [0, 0], [2, 0], [-2, 2], [0, 2], [2, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]];
export const SQUARES = [[[9, 10, 11, 12], 0.5], [[0, 1, 3, 4], 0.125], [[1, 2, 4, 5], 0.125], [[3, 4, 6, 7], 0.125], [[4, 5, 7, 8], 0.125]];
export const levelSizes = (w, h) => Array.from({ length: LEVELS }, (_, k) => [Math.max(2, Math.round(w / 2 ** (k + 1))), Math.max(2, Math.round(h / 2 ** (k + 1)))]);
/* so that the sum of all circles keeps the brightness of the picture */
export const EVEN = 1 / Array.from({ length: LEVELS }, (_, k) => SPREAD ** k).reduce((a, b) => a + b, 0);
