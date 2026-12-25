// Shared dimensions in metres. The baker and the browser both read this file.
export const TOP = 0.82;                    // sideboard height
export const TABLE = { x0: -0.82, x1: 0.82, z0: 0.012, z1: 0.50 };
export const ROOM = { x0: -2.2, x1: 2.0, y1: 2.7, z0: 0, z1: 4.2 };
export const HALL = { x0: -2.8, x1: 0.6, y1: 2.7, z0: 4.35, z1: 7.6 };
export const DOOR = { x0: -1.15, x1: -0.3, y1: 2.06, w: 0.85 };
export const WIN = { z0: 0.35, z1: 1.65, y0: 0.95, y1: 2.35 };
export const LAMP = { x: -1.35, y: 1.95, z: 5.9, r: 0.11 };
export const MIRROR = { x0: -0.55, x1: 0.55, y0: TOP, y1: 1.74, z: 0.045, frame: 0.032 };
export const VASE = [-0.43, 0.22];
export const PEND = { x: -0.13, z: 0.215, hook: 0.262, len: 0.196, r: 0.0145 };
export const CUP = [0.09, 0.335];
export const CANDLE = { x: 0.30, z: 0.19, flame: TOP + 0.147 };
export const GLASS = { x: 0.395, z: 0.375, r0: 0.029, r1: 0.034, h: 0.098, base: 0.011, wall: 0.0018, water: 0.066 };
export const MARBLE = { r: 0.0165, from: [-0.62, 0.455], to: [0.0188, 0.3906] };
