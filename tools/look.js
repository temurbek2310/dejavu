// Dev helper, run in the page: jump to a moment and hold it there.
export async function ready() { for (let i = 0; i < 160 && !window.dejavu; i++) await new Promise(r => setTimeout(r, 250)); dejavu.hold(true); dejavu.quality(1); dejavu.enter(true); document.querySelector('#door')?.remove(); }
export async function go(T, aim = null, n = 110) { dejavu.aim(aim); dejavu.pause(false); dejavu.seek(T - n / 30); for (let i = 0; i < n; i++) dejavu.tick(1 / 30); dejavu.pause(true); await new Promise(r => setTimeout(r, 1500)); return JSON.stringify(dejavu.info()); }
