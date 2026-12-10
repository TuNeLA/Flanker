// TuNeLA design tokens (port of Tn.kt). Dark camera UI.
export const Tn = Object.freeze({
  BG: '#13100E', SURFACE: '#1C1917', SURFACE_2: '#26211F',
  TEXT: '#F0ECE9', MUTED: '#B5B0AD', SUBTLE: '#9C9692', BORDER: '#716A67',
  PRIMARY: '#FF5C93', ON_PRIMARY: '#130E0C', ON_GRADIENT: '#1A1A1A',
  INFO: '#61A1F1', DANGER: '#FF6B6B', GOOD: '#53B16C',
  G1: '#FF8A1F', G2: '#FF6450', G3: '#FF3D81',
  THEM: '#61A1F1', YOU: '#FF5C93',
});

/** Brand gradient #FF8A1F → #FF6450 → #FF3D81 along (x0,y0)→(x1,y1). */
export function grad(c, x0, y0, x1, y1) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, Tn.G1); g.addColorStop(0.5, Tn.G2); g.addColorStop(1, Tn.G3);
  return g;
}

const SANS = 'system-ui, -apple-system, sans-serif';
/** Canvas fonts: display = Bricolage 700, heavy = Bricolage 800, ui = Figtree 500, uiBold = Figtree 700. */
export const FONT = Object.freeze({
  display: (s) => `700 ${s}px Bricolage, ${SANS}`,
  heavy: (s) => `800 ${s}px Bricolage, ${SANS}`,
  ui: (s) => `500 ${s}px Figtree, ${SANS}`,
  uiBold: (s) => `700 ${s}px Figtree, ${SANS}`,
});
