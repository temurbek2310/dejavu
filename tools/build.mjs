// Packs the piece into one HTML file that opens by double-clicking, and puts the same page in docs/ for GitHub Pages.
import * as esbuild from 'esbuild'; import fs from 'node:fs';
const js = (await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', globalName: 'app', write: false, minify: process.argv.includes('--min'), target: 'es2022', charset: 'utf8', legalComments: 'inline' })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const light = fs.readFileSync('src/light.bin.gz').toString('base64');
const h = fs.readFileSync('index.html', 'utf8').replace(/<!--APP-->[\s\S]*<!--\/APP-->/, () => `<script id="light" type="text/plain">${light}</script>\n<script>\n${js}\nrequestAnimationFrame(()=>setTimeout(()=>app.boot(Uint8Array.from(atob(document.getElementById('light').textContent),c=>c.charCodeAt(0))).catch(e=>{document.getElementById('load').textContent='The room could not be drawn. Reload the page to try again.';console.error(e)}),30));\n</script>`);
fs.writeFileSync('dejavu.html', h); fs.writeFileSync('docs/index.html', h); console.log('dejavu.html', (h.length / 1e6).toFixed(2), 'MB');
