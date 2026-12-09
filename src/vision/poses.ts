/**
 * Body poses from MediaPipe pose landmarks. Pure functions (no DOM), so they
 * are unit-tested in Node.
 *
 * "Left" and "right" in pose names mean the person's own left and right hand,
 * whichever way the preview is mirrored. Positions (bodyX) follow what the
 * student sees on screen.
 */
import type { CameraPose } from '../ir/types';

export interface Point {
  /** 0…1 across the camera image (not mirrored). */
  x: number;
  /** 0…1 down the camera image. */
  y: number;
  visibility?: number;
}

export interface View {
  /** True when the preview is shown mirrored (front camera). */
  mirrored: boolean;
  /** Image width / height, to measure angles in real proportions. */
  aspect: number;
}

export interface BodyMetrics {
  /** −100 (left of the screen) … 100 (right). */
  bodyX: number;
  /** Shoulder tilt in degrees; positive when leaning to the person's right. */
  bodyLean: number;
  /** 0 at shoulder height, about 100 at the top of the head; negative below the shoulder. */
  leftHandHeight: number;
  rightHandHeight: number;
}

// MediaPipe pose landmark indices.
const NOSE = 0;
const L_SHOULDER = 11;
const R_SHOULDER = 12;
const L_WRIST = 15;
const R_WRIST = 16;

/** A hand at least this high (about nose height) counts as raised. */
export const HAND_UP = 60;
/** Leaning this many degrees or more counts as a lean. */
export const LEAN_DEG = 15;

const seen = (p: Point | undefined): p is Point => !!p && (p.visibility ?? 1) >= 0.5;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Measurements of the person in view, or null when their shoulders aren't visible. */
export function bodyMetrics(lm: Point[], view: View): BodyMetrics | null {
  const ls = lm[L_SHOULDER];
  const rs = lm[R_SHOULDER];
  if (!seen(ls) || !seen(rs)) return null;
  const midX = (ls.x + rs.x) / 2;
  const shoulderY = (ls.y + rs.y) / 2;
  const screenX = view.mirrored ? 1 - midX : midX;

  const dx = Math.abs(ls.x - rs.x) * view.aspect;
  const bodyLean = (Math.atan2(rs.y - ls.y, dx) * 180) / Math.PI;

  // Shoulder-to-nose distance sets the scale; the top of the head is about 1.6× that above the shoulders.
  const nose = lm[NOSE];
  const neck = seen(nose) ? Math.max(shoulderY - nose.y, 0.02) : Math.max(dx / view.aspect / 2, 0.02);
  const height = (wrist: Point | undefined, shoulder: Point) =>
    seen(wrist) ? clamp(Math.round(((shoulder.y - wrist.y) / (1.6 * neck)) * 100), -200, 200) : -100;

  return {
    bodyX: clamp(Math.round((screenX - 0.5) * 200), -100, 100),
    bodyLean: Math.round(bodyLean),
    leftHandHeight: height(lm[L_WRIST], ls),
    rightHandHeight: height(lm[R_WRIST], rs),
  };
}

/** The pose being held, from the most specific to the least. */
export function classifyPose(lm: Point[], view: View): CameraPose {
  const m = bodyMetrics(lm, view);
  if (!m) return 'none';
  const leftUp = m.leftHandHeight >= HAND_UP;
  const rightUp = m.rightHandHeight >= HAND_UP;
  if (leftUp && rightUp) return 'both_hands_up';
  if (leftUp) return 'left_hand_up';
  if (rightUp) return 'right_hand_up';
  if (isTPose(lm, m, view)) return 't_pose';
  if (m.bodyLean >= LEAN_DEG) return 'lean_right';
  if (m.bodyLean <= -LEAN_DEG) return 'lean_left';
  return 'none';
}

/** Both arms stretched out sideways at about shoulder height. */
function isTPose(lm: Point[], m: BodyMetrics, view: View): boolean {
  const ls = lm[L_SHOULDER];
  const rs = lm[R_SHOULDER];
  const lw = lm[L_WRIST];
  const rw = lm[R_WRIST];
  if (!seen(lw) || !seen(rw)) return false;
  if (Math.abs(m.leftHandHeight) > 35 || Math.abs(m.rightHandHeight) > 35) return false;
  const width = Math.abs(ls.x - rs.x) * view.aspect;
  const outward = Math.sign(ls.x - rs.x);
  const leftOut = (lw.x - ls.x) * view.aspect * outward;
  const rightOut = (rs.x - rw.x) * view.aspect * outward;
  return leftOut > 0.9 * width && rightOut > 0.9 * width;
}
