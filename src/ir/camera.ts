/** AI camera helpers shared by the compiler, the runtime and the app. */
import type { CameraModel, CameraValue, Program } from './types';

const MODEL_OF: Record<CameraValue, CameraModel> = {
  gesture: 'hand',
  handX: 'hand',
  handY: 'hand',
  faces: 'face',
  faceX: 'face',
  faceSize: 'face',
  pose: 'pose',
  bodySeen: 'pose',
  bodyX: 'pose',
  bodyLean: 'pose',
  leftHandHeight: 'pose',
  rightHandHeight: 'pose',
};

/** The model that produces `value`. */
export function cameraModel(value: CameraValue): CameraModel {
  return MODEL_OF[value];
}

/** What a camera value reads as while nothing is seen or the camera is off. */
export function neutralCameraValue(value: CameraValue): number | string | boolean {
  if (value === 'gesture' || value === 'pose') return 'none';
  if (value === 'bodySeen') return false;
  return 0;
}

/**
 * The recognition models a program needs: from its camera reads and its
 * gesture / pose hat blocks. Empty when the program never uses the camera.
 */
export function cameraModels(program: Program): Set<CameraModel> {
  const models = new Set<CameraModel>();
  for (const t of program.threads) {
    if (t.trigger.k === 'cameraGesture') models.add('hand');
    if (t.trigger.k === 'cameraPose') models.add('pose');
  }
  // Statements nest expressions and bodies in many shapes: walk them all.
  const visit = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (node && typeof node === 'object') {
      const o = node as { k?: string; read?: { type?: string; value?: CameraValue } };
      if (o.k === 'sensor' && o.read?.type === 'camera' && o.read.value) models.add(cameraModel(o.read.value));
      Object.values(node).forEach(visit);
    }
  };
  visit(program.threads.map((t) => t.body));
  return models;
}
