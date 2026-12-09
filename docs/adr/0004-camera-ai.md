# ADR 0004: AI camera (hand, face and body recognition in the browser)

**Status**: Accepted (2026-12-10). Tested with Chrome's fake camera and injected readings; not yet tested with a real camera on an R4 or in Bluefy.

## Context
Students should be able to drive the car with their hands or body, in the style of LEGO Education Computer Science & AI. The R4 has no camera of its own, but every laptop, Chromebook and iPad does. Requirements:
- Pretrained models only: students do not train anything.
- Word blocks only.
- Works on laptops / Chromebooks (Chrome, Edge) and iPads (Bluefy).
- Images never leave the device.

## Decision

### Recognition runs in the browser with MediaPipe
`@mediapipe/tasks-vision` (pinned to an exact version) with three pretrained models:

| Model | File | Size | Gives |
|---|---|---|---|
| `GestureRecognizer` | `gesture_recognizer.task` | 8.4 MB | 7 gestures, hand position |
| `FaceDetector` (BlazeFace short range) | `blaze_face_short_range.tflite` | 0.2 MB | face count, position, size |
| `PoseLandmarker` lite | `pose_landmarker_lite.task` | 5.8 MB | 33 body landmarks |

- Each model is created with the GPU delegate and falls back to CPU (likely on iPad WebKit).
- Only the models a program needs are loaded and run. `cameraModels(program)` in `src/ir/camera.ts` derives them from the compiled IR; the camera panel has a chip per model.
- The models take turns frame by frame, at most one inference every 33 ms, driven by `requestVideoFrameCallback` (`requestAnimationFrame` as fallback). With one model that is up to ~30 inferences per second; with three, about 10 each.
- Body poses (hand up, both hands up, T pose, lean left / right) are rules on the landmarks in `src/vision/poses.ts`, a pure module tested in Node. Left and right are the person's own hands. Thresholds (`HAND_UP`, `LEAN_DEG`) may need tuning in classrooms.
- A gesture or pose must be held for 150 ms before it counts (`StableLabel`), and a hat block fires on the change into that label, not on every frame.
- Positions are −100 (left) to 100 (right) as the student sees the mirrored preview.

### Assets are self-hosted
School networks often block Google's CDN, so everything is served from the app's own origin under `/mediapipe/`:
- Models are committed in `public/mediapipe/models/` (Apache-2.0, sources in `public/mediapipe/README.md`).
- The wasm runtime is copied from `node_modules` into `public/mediapipe/wasm/` by `scripts/copy-mediapipe.mjs` (`predev` / `prebuild`), and git-ignored.
- The MediaPipe JS is loaded with `import()`, so it is a separate chunk that Icon projects never download.

### Offline: runtime cache, not precache
The ~15 MB of models and wasm stay out of the PWA precache (`globIgnores: ['mediapipe/**']`), so installing the app stays small. A Workbox `CacheFirst` rule caches `/mediapipe/` on first use; after that the camera works offline.

### The camera is injected into the Runtime, not part of `Device`
The camera belongs to the computer, not the board, and must work the same with `SimDevice` and `BleR4Device`. So:
- `src/ir/types.ts` defines a DOM-free `CameraSource` (`read`, `onGesture`, `onPose`), passed as `RuntimeOptions.camera`.
- The IR gains `{ type: 'camera' }` sensor reads and `cameraGesture` / `cameraPose` triggers. Hat subscriptions keep a program alive, like button hats.
- Without a camera (unsupported, permission denied) reads return neutral values (`'none'`, `false`, `0`) and the program still runs.
- `src/vision/` holds the DOM side: `camera.ts` (getUserMedia, models, frame loop), `state.ts` (zustand store `useVision`), `source.ts` (the `CameraSource`), `CameraPanel.tsx` (preview with overlay, chips, readings).
- Pressing ▶ starts the camera when the program needs it, since ▶ is a user gesture that may ask for permission. The camera stops when the program ends unless the panel is open.

### Project file
`ProjectFile.camera = { facing: 'user' | 'environment' }`, defaulting to the front camera; older files load with the default, so `FILE_VERSION` is unchanged. Pretrained models need no weights in the file.

## Consequences
- No firmware or BLE protocol change.
- The repo grows by ~14 MB of model files.
- Running all three models at once may be slow on old Chromebooks; programs usually need only one.
- Bluefy must allow `getUserMedia` in its WKWebView for the camera to work on iPad; if not, the panel says the browser has no camera and everything else still works.
