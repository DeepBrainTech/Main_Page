export const sternbergShapes = {
  "⬢": "/test/sternberg/hexagon.svg",
  "☾": "/test/sternberg/moon.svg",
  "⬟": "/test/sternberg/pentagon.svg",
  "★": "/test/sternberg/star.svg",
  "▼": "/test/sternberg/triangle_down.svg",
  "✚": "/test/sternberg/cross.svg",
  "◆": "/test/sternberg/diamond.svg",
  "✿": "/test/sternberg/flower.svg",
  "♥": "/test/sternberg/heart.svg",
} as const;

export const stimulusShapes = {
  ...sternbergShapes,
  "●": "/test/reaction/circle.svg",
  "▲": "/test/reaction/triangle.svg",
  "■": "/test/reaction/square.svg",
} as const;

export type StimulusShape = keyof typeof stimulusShapes;
