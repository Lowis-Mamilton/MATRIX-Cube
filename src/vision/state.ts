/** What the AI camera currently sees, for the camera panel and the runtime. */
import { create } from 'zustand';
import type { CameraGesture, CameraModel, CameraPose } from '../ir/types';
import type { Point } from './poses';

export type Facing = 'user' | 'environment';

export interface Readings {
  gesture: CameraGesture;
  /** 0…1 confidence of `gesture`. */
  gestureScore: number;
  handSeen: boolean;
  handX: number;
  /** −100 (bottom) … 100 (top). */
  handY: number;
  faces: number;
  faceX: number;
  /** Width of the biggest face as a percentage of the image width. */
  faceSize: number;
  pose: CameraPose;
  bodySeen: boolean;
  bodyX: number;
  bodyLean: number;
  leftHandHeight: number;
  rightHandHeight: number;
}

export const NO_HAND: Pick<Readings, 'gesture' | 'gestureScore' | 'handSeen' | 'handX' | 'handY'> = {
  gesture: 'none',
  gestureScore: 0,
  handSeen: false,
  handX: 0,
  handY: 0,
};
export const NO_FACE: Pick<Readings, 'faces' | 'faceX' | 'faceSize'> = { faces: 0, faceX: 0, faceSize: 0 };
export const NO_BODY: Pick<Readings, 'pose' | 'bodySeen' | 'bodyX' | 'bodyLean' | 'leftHandHeight' | 'rightHandHeight'> = {
  pose: 'none',
  bodySeen: false,
  bodyX: 0,
  bodyLean: 0,
  leftHandHeight: 0,
  rightHandHeight: 0,
};
export const NO_READINGS: Readings = { ...NO_HAND, ...NO_FACE, ...NO_BODY };

/** Shapes drawn over the preview, in raw (unmirrored) 0…1 image coordinates. */
export interface Overlay {
  hand: Point[] | null;
  faces: { x: number; y: number; w: number; h: number }[];
  pose: Point[] | null;
}
export const NO_OVERLAY: Overlay = { hand: null, faces: [], pose: null };

export type CameraStatus = 'off' | 'starting' | 'loading' | 'on' | 'error';
export type CameraError = 'unsupported' | 'denied' | 'failed';

interface VisionState {
  status: CameraStatus;
  error: CameraError | null;
  /** Detail of a `failed` error, for the message shown to the student. */
  errorText: string;
  facing: Facing;
  /** Which recognition models run. */
  models: Record<CameraModel, boolean>;
  readings: Readings;
  overlay: Overlay;
  /** The camera panel is expanded (the camera keeps running after a program ends). */
  panelOpen: boolean;
}

export const useVision = create<VisionState>(() => ({
  status: 'off',
  error: null,
  errorText: '',
  facing: 'user',
  models: { hand: false, face: false, pose: false },
  readings: NO_READINGS,
  overlay: NO_OVERLAY,
  panelOpen: false,
}));
