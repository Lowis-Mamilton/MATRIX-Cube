# MediaPipe files for the AI camera

Served by the app itself so it works on school networks that block Google's CDN, and offline after first use (see `docs/adr/0004-camera-ai.md`).

- `models/` (committed), from Google's MediaPipe model storage, Apache License 2.0:
  - `gesture_recognizer.task`: https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task
  - `blaze_face_short_range.tflite`: https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite
  - `pose_landmarker_lite.task`: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
- `wasm/` (git-ignored): copied from `node_modules/@mediapipe/tasks-vision/wasm` (Apache License 2.0) by `scripts/copy-mediapipe.mjs` before `npm run dev` and `npm run build`.

To update the models, download them again from the URLs above.
