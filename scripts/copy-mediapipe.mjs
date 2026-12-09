// Copy MediaPipe's wasm runtime from node_modules into public/ so the app
// serves it itself (school networks often block Google's CDN). Runs before
// `npm run dev` and `npm run build`; the copy is git-ignored.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const to = join(root, 'public/mediapipe/wasm');

mkdirSync(to, { recursive: true });
// FilesetResolver picks the SIMD build when the browser supports it, else the no-SIMD one.
for (const file of [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js',
  'vision_wasm_nosimd_internal.wasm',
]) {
  copyFileSync(join(from, file), join(to, file));
}
console.log('MediaPipe wasm copied to public/mediapipe/wasm');
