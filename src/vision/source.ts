/** The AI camera as the runtime sees it: debounced labels and live values. */
import type { CameraGesture, CameraPose, CameraSource, CameraValue } from '../ir/types';
import { StableLabel } from './stable';
import { useVision } from './state';

/** A gesture or pose counts once it has been held this long. */
const HOLD_MS = 150;

const gesture = new StableLabel<CameraGesture>(HOLD_MS, 'none');
const pose = new StableLabel<CameraPose>(HOLD_MS, 'none');
const gestureListeners = new Set<(g: CameraGesture) => void>();
const poseListeners = new Set<(p: CameraPose) => void>();

useVision.subscribe((state, prev) => {
  if (state.status === 'off' || state.status === 'error') {
    // No frames arrive any more: forget the last gesture and pose.
    gesture.reset('none');
    pose.reset('none');
    return;
  }
  if (state.readings === prev.readings) return;
  const now = Date.now();
  const g = gesture.update(state.readings.gesture, now);
  if (g && g !== 'none') for (const cb of gestureListeners) cb(g);
  const p = pose.update(state.readings.pose, now);
  if (p && p !== 'none') for (const cb of poseListeners) cb(p);
});

export const cameraSource: CameraSource = {
  read(value: CameraValue) {
    if (value === 'gesture') return gesture.value;
    if (value === 'pose') return pose.value;
    return useVision.getState().readings[value];
  },
  onGesture(cb) {
    gestureListeners.add(cb);
    return () => gestureListeners.delete(cb);
  },
  onPose(cb) {
    poseListeners.add(cb);
    return () => poseListeners.delete(cb);
  },
};
