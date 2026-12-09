/**
 * The AI camera: opens the device camera and runs MediaPipe recognition
 * models on it, entirely in the browser (no image leaves the device).
 *
 * MediaPipe is loaded with `import()` the first time the camera starts, and
 * its wasm and model files are served from `/mediapipe/` (see ADR 0004), so
 * the main bundle and Icon mode are unaffected.
 */
import type { FaceDetector, GestureRecognizer, PoseLandmarker } from '@mediapipe/tasks-vision';
import { CAMERA_MODELS, type CameraGesture, type CameraModel } from '../ir/types';
import { classifyPose, bodyMetrics, type Point } from './poses';
import { NO_BODY, NO_FACE, NO_HAND, NO_OVERLAY, NO_READINGS, useVision, type CameraError, type Facing } from './state';

const BASE = `${import.meta.env.BASE_URL}mediapipe/`;
const MODEL_FILES: Record<CameraModel, string> = {
  hand: `${BASE}models/gesture_recognizer.task`,
  face: `${BASE}models/blaze_face_short_range.tflite`,
  pose: `${BASE}models/pose_landmarker_lite.task`,
};

/** Fastest a frame is processed; with several models they take turns. */
const FRAME_MS = 33;

const GESTURE_NAMES: Record<string, CameraGesture> = {
  Thumb_Up: 'thumbs_up',
  Thumb_Down: 'thumbs_down',
  Open_Palm: 'open_palm',
  Closed_Fist: 'fist',
  Victory: 'victory',
  Pointing_Up: 'point_up',
  ILoveYou: 'love',
};

interface Tasks {
  hand?: GestureRecognizer;
  face?: FaceDetector;
  pose?: PoseLandmarker;
}

export class CameraStartError extends Error {
  constructor(readonly code: CameraError, detail = '') {
    super(detail || code);
  }
}

let stream: MediaStream | null = null;
let video: HTMLVideoElement | null = null;
let parking: HTMLDivElement | null = null;
const tasks: Tasks = {};
const loading = new Map<CameraModel, Promise<void>>();
let filesetPromise: Promise<unknown> | null = null;
let loopId = 0;
let lastFrame = 0;
let turn = 0;

const set = useVision.setState;
const get = useVision.getState;

/** The `<video>` showing the camera. The panel borrows it; otherwise it waits off-screen. */
export function cameraVideo(): HTMLVideoElement {
  if (!video) {
    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.className = 'camera-video';
    parkVideo();
  }
  return video;
}

/** Put the video back off-screen (iOS keeps a video playing only while it is in the page). */
export function parkVideo() {
  if (!parking) {
    parking = document.createElement('div');
    parking.setAttribute('aria-hidden', 'true');
    Object.assign(parking.style, { position: 'fixed', left: '-10000px', top: '0', width: '2px', height: '2px', overflow: 'hidden' });
    document.body.appendChild(parking);
  }
  const v = cameraVideo();
  if (v.parentElement !== parking) parking.appendChild(v);
}

export function cameraSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/** Turn recognition models on or off; enabling one loads it if the camera is running. */
export function setModels(models: Partial<Record<CameraModel, boolean>>) {
  const next = { ...get().models, ...models };
  // A model that is switched off stops reporting what it last saw.
  const readings = {
    ...get().readings,
    ...(next.hand ? {} : NO_HAND),
    ...(next.face ? {} : NO_FACE),
    ...(next.pose ? {} : NO_BODY),
  };
  const { hand, faces, pose } = get().overlay;
  const overlay = { hand: next.hand ? hand : null, faces: next.face ? faces : [], pose: next.pose ? pose : null };
  set({ models: next, readings, overlay });
  if (stream) void loadModels();
}

/** Open the camera (asking for permission) and start recognising. */
export async function startCamera(facing: Facing = get().facing): Promise<void> {
  if (stream && facing === get().facing) return;
  if (stream) stopStream();
  if (!cameraSupported()) {
    set({ status: 'error', error: 'unsupported' });
    throw new CameraStartError('unsupported');
  }
  set({ status: 'starting', error: null, errorText: '', facing });
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } },
    });
    const v = cameraVideo();
    v.srcObject = stream;
    await v.play();
  } catch (e) {
    stopStream();
    const name = (e as Error).name;
    const code: CameraError = name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'failed';
    set({ status: 'error', error: code, errorText: (e as Error).message });
    throw new CameraStartError(code, (e as Error).message);
  }
  set({ status: 'loading' });
  startLoop();
  try {
    await loadModels();
  } catch (e) {
    stopCamera();
    set({ status: 'error', error: 'failed', errorText: (e as Error).message });
    throw new CameraStartError('failed', (e as Error).message);
  }
  if (stream) set({ status: 'on' });
}

export function stopCamera() {
  stopStream();
  set({ status: 'off', readings: NO_READINGS, overlay: NO_OVERLAY });
}

function stopStream() {
  cancelLoop();
  for (const track of stream?.getTracks() ?? []) track.stop();
  stream = null;
  if (video) video.srcObject = null;
}

// ---- models ----

async function fileset() {
  const { FilesetResolver } = await import('@mediapipe/tasks-vision');
  filesetPromise ??= FilesetResolver.forVisionTasks(`${BASE}wasm`);
  return filesetPromise as ReturnType<typeof FilesetResolver.forVisionTasks>;
}

/** Load every enabled model that isn't loaded yet. */
async function loadModels() {
  const wanted = CAMERA_MODELS.filter((m) => get().models[m] && !tasks[m]);
  await Promise.all(wanted.map(loadModel));
}

function loadModel(model: CameraModel): Promise<void> {
  let p = loading.get(model);
  if (!p) {
    p = createTask(model).finally(() => loading.delete(model));
    loading.set(model, p);
  }
  return p;
}

async function createTask(model: CameraModel) {
  const mp = await import('@mediapipe/tasks-vision');
  const files = await fileset();
  // GPU is much faster; WebKit and some Chromebooks only manage the CPU.
  for (const delegate of ['GPU', 'CPU'] as const) {
    const baseOptions = { modelAssetPath: MODEL_FILES[model], delegate };
    try {
      if (model === 'hand') {
        tasks.hand = await mp.GestureRecognizer.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', numHands: 1 });
      } else if (model === 'face') {
        tasks.face = await mp.FaceDetector.createFromOptions(files, { baseOptions, runningMode: 'VIDEO' });
      } else {
        tasks.pose = await mp.PoseLandmarker.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', numPoses: 1 });
      }
      return;
    } catch (e) {
      if (delegate === 'CPU') throw e;
    }
  }
}

// ---- frame loop ----

function startLoop() {
  cancelLoop();
  const v = cameraVideo();
  const id = ++loopId;
  const next = () => {
    if (id !== loopId) return;
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(tick);
    else requestAnimationFrame(tick);
  };
  const tick = () => {
    if (id !== loopId) return;
    const now = performance.now();
    if (now - lastFrame >= FRAME_MS) {
      lastFrame = now;
      try {
        processFrame(now);
      } catch (e) {
        console.error('[MATRIX Cube camera]', e);
      }
    }
    next();
  };
  next();
}

function cancelLoop() {
  loopId++;
}

function processFrame(now: number) {
  const v = cameraVideo();
  if (v.readyState < 2 || !v.videoWidth) return;
  const { models } = get();
  const ready = CAMERA_MODELS.filter((m) => models[m] && tasks[m]);
  if (!ready.length) return;
  // Models take turns, so three models cost about as much as one.
  const model = ready[turn++ % ready.length];
  const mirrored = get().facing === 'user';
  const view = { mirrored, aspect: v.videoWidth / v.videoHeight };
  const screenX = (x: number) => Math.round(((mirrored ? 1 - x : x) - 0.5) * 200);
  const readings = { ...get().readings };
  const overlay = { ...get().overlay };

  if (model === 'hand') {
    const r = tasks.hand!.recognizeForVideo(v, now);
    const lm = r.landmarks[0];
    const top = r.gestures[0]?.[0];
    if (lm?.length) {
      const cx = lm.reduce((s, p) => s + p.x, 0) / lm.length;
      const cy = lm.reduce((s, p) => s + p.y, 0) / lm.length;
      const gesture = top && top.score >= 0.5 ? (GESTURE_NAMES[top.categoryName] ?? 'none') : 'none';
      Object.assign(readings, {
        gesture,
        gestureScore: gesture === 'none' ? 0 : top!.score,
        handSeen: true,
        handX: screenX(cx),
        handY: Math.round((0.5 - cy) * 200),
      });
      overlay.hand = lm;
    } else {
      Object.assign(readings, NO_HAND);
      overlay.hand = null;
    }
  } else if (model === 'face') {
    const r = tasks.face!.detectForVideo(v, now);
    const boxes = r.detections
      .map((d) => d.boundingBox)
      .filter((b): b is NonNullable<typeof b> => !!b)
      .map((b) => ({ x: b.originX / v.videoWidth, y: b.originY / v.videoHeight, w: b.width / v.videoWidth, h: b.height / v.videoHeight }));
    const biggest = boxes.reduce<(typeof boxes)[number] | null>((a, b) => (!a || b.w > a.w ? b : a), null);
    Object.assign(
      readings,
      biggest
        ? { faces: boxes.length, faceX: screenX(biggest.x + biggest.w / 2), faceSize: Math.round(biggest.w * 100) }
        : NO_FACE,
    );
    overlay.faces = boxes;
  } else {
    const r = tasks.pose!.detectForVideo(v, now);
    const lm: Point[] | undefined = r.landmarks[0];
    const m = lm ? bodyMetrics(lm, view) : null;
    if (lm && m) {
      Object.assign(readings, { ...m, pose: classifyPose(lm, view), bodySeen: true });
      overlay.pose = lm;
    } else {
      Object.assign(readings, NO_BODY);
      overlay.pose = null;
    }
  }
  set({ readings, overlay });
}
