import { surf } from './geometry.js';
import { GLASS, TOP } from './layout.js';
// Tumbler described as three refracting skins: outside, inside, water top.
const G = GLASS, lin = (a, b, t) => a + (b - a) * t;
export const outerR = y => lin(G.r0, G.r1, y / G.h);
export const innerR = y => lin(G.r0, G.r1, y / G.h) - G.wall;
function rev(pts, seg = 96) {
  const g = surf((u, v, o) => {
    const k = Math.round(v * (pts.length - 1)), a = -u * Math.PI * 2;
    o.set(pts[k][0] * Math.cos(a) + G.x, pts[k][1] + TOP, pts[k][0] * Math.sin(a) + G.z);
  }, seg, pts.length - 1, true);
  const n = g.attributes.normal, p = pts;
  for (let j = 0; j < p.length; j++) if (p[j][0] < 1e-6) for (let i = 0; i <= seg; i++) { const s = Math.sign(n.getY((j ? j - 1 : j + 1) * (seg + 1) + i)); n.setXYZ(j * (seg + 1) + i, 0, s, 0); }
  return g;
}
export function outerProfile() {
  const p = [[0, .0002]], b = .003;
  for (let i = 1; i <= 8; i++) p.push([(G.r0 - b) * i / 8, .0002]);
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push([G.r0 - b + Math.sin(a) * b, b - Math.cos(a) * b + .0002]); }
  for (let i = 1; i <= 24; i++) { const y = lin(b, G.h - .001, i / 24); p.push([outerR(y), y]); }
  const rm = (outerR(G.h) + innerR(G.h)) / 2, hr = G.wall / 2;
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push([rm + Math.cos(a) * hr, G.h - .001 + Math.sin(a) * hr]); }
  return p;
}
export function innerProfile() {                    // from rim down to the centre of the base
  const p = [], b = .006, rm = (outerR(G.h) + innerR(G.h)) / 2, hr = G.wall / 2;
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push([rm - Math.sin(a) * hr, G.h - .001 + Math.cos(a) * hr]); }
  for (let i = 1; i <= 24; i++) { const y = lin(G.h - .001, G.base + b, i / 24); p.push([innerR(y), y]); }
  const r = innerR(G.base + b);
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; p.push([r - b + Math.cos(a) * b, G.base + b - Math.sin(a) * b]); }
  for (let i = 1; i <= 8; i++) p.push([(r - b) * (1 - i / 8), G.base]);
  return p;
}
export const outerGeo = () => rev(outerProfile());
export const innerGeo = () => rev(innerProfile());
export function waterGeo(nr = 24, seg = 96) {       // surface with a climbing meniscus
  const R = innerR(G.water) , p = [];
  for (let i = 0; i <= nr; i++) { const r = R * (1 - i / nr), d = R - r; p.push([r, G.water + .0014 * Math.exp(-d / .0016)]); }
  return rev(p, seg);
}
