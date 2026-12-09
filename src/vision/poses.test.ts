import { describe, expect, it } from 'vitest';
import { bodyMetrics, classifyPose, type Point, type View } from './poses';
import { StableLabel } from './stable';

/**
 * A person facing the camera, in raw (unmirrored) image coordinates: their
 * left shoulder appears on the right of the image.
 */
function person(over: Partial<Record<'nose' | 'ls' | 'rs' | 'lw' | 'rw', Point>> = {}): Point[] {
  const lm: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const p = {
    nose: { x: 0.5, y: 0.35 },
    ls: { x: 0.6, y: 0.5 },
    rs: { x: 0.4, y: 0.5 },
    // Arms hanging down.
    lw: { x: 0.62, y: 0.8 },
    rw: { x: 0.38, y: 0.8 },
    ...over,
  };
  lm[0] = { ...p.nose, visibility: 1 };
  lm[11] = { ...p.ls, visibility: 1 };
  lm[12] = { ...p.rs, visibility: 1 };
  lm[15] = { ...p.lw, visibility: 1 };
  lm[16] = { ...p.rw, visibility: 1 };
  return lm;
}

const front: View = { mirrored: true, aspect: 4 / 3 };
const back: View = { mirrored: false, aspect: 4 / 3 };

describe('poses', () => {
  it('sees no pose when standing still, and none without shoulders', () => {
    expect(classifyPose(person(), front)).toBe('none');
    expect(classifyPose(Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 })), front)).toBe('none');
    expect(bodyMetrics([], front)).toBeNull();
  });

  it('measures hand height from the shoulder (0) to the top of the head (about 100)', () => {
    const m = bodyMetrics(person({ lw: { x: 0.62, y: 0.26 } }), front)!;
    expect(m.leftHandHeight).toBe(100);
    expect(m.rightHandHeight).toBeLessThan(0);
  });

  it('tells the left hand from the right one, mirrored or not', () => {
    const left = person({ lw: { x: 0.62, y: 0.2 } });
    const right = person({ rw: { x: 0.38, y: 0.2 } });
    for (const view of [front, back]) {
      expect(classifyPose(left, view)).toBe('left_hand_up');
      expect(classifyPose(right, view)).toBe('right_hand_up');
    }
    expect(classifyPose(person({ lw: { x: 0.62, y: 0.2 }, rw: { x: 0.38, y: 0.2 } }), front)).toBe('both_hands_up');
  });

  it('recognises arms stretched out sideways', () => {
    expect(classifyPose(person({ lw: { x: 0.85, y: 0.5 }, rw: { x: 0.15, y: 0.5 } }), front)).toBe('t_pose');
    // Arms out but not far enough.
    expect(classifyPose(person({ lw: { x: 0.65, y: 0.5 }, rw: { x: 0.35, y: 0.5 } }), front)).toBe('none');
  });

  it('recognises leaning, by which shoulder drops', () => {
    // Leaning to the person's right: the right shoulder is lower.
    expect(classifyPose(person({ rs: { x: 0.4, y: 0.56 }, ls: { x: 0.6, y: 0.47 } }), front)).toBe('lean_right');
    expect(classifyPose(person({ ls: { x: 0.6, y: 0.56 }, rs: { x: 0.4, y: 0.47 } }), front)).toBe('lean_left');
    expect(bodyMetrics(person({ rs: { x: 0.4, y: 0.56 }, ls: { x: 0.6, y: 0.47 } }), front)!.bodyLean).toBeGreaterThan(15);
  });

  it('reports the body position as seen on screen', () => {
    // On the right of the raw image = on the left of a mirrored preview.
    const lm = person({ ls: { x: 0.9, y: 0.5 }, rs: { x: 0.7, y: 0.5 }, nose: { x: 0.8, y: 0.35 } });
    expect(bodyMetrics(lm, front)!.bodyX).toBe(-60);
    expect(bodyMetrics(lm, back)!.bodyX).toBe(60);
  });
});

describe('StableLabel', () => {
  it('only switches after a label has been held', () => {
    const s = new StableLabel(150, 'none');
    expect(s.update('fist', 0)).toBeNull();
    expect(s.update('fist', 100)).toBeNull();
    expect(s.update('fist', 160)).toBe('fist');
    expect(s.update('fist', 200)).toBeNull();
    // A one-frame flicker does not count.
    expect(s.update('none', 210)).toBeNull();
    expect(s.update('fist', 240)).toBeNull();
    expect(s.value).toBe('fist');
    expect(s.update('none', 300)).toBeNull();
    expect(s.update('none', 460)).toBe('none');
  });
});
