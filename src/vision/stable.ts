/**
 * Turns a flickering per-frame label (a gesture or pose) into a stable one:
 * a new label counts only after it has been seen continuously for `holdMs`.
 */
export class StableLabel<T> {
  private stable: T;
  private candidate: T;
  private since = 0;

  constructor(
    private readonly holdMs: number,
    initial: T,
  ) {
    this.stable = initial;
    this.candidate = initial;
  }

  get value(): T {
    return this.stable;
  }

  /** Feed the label seen at time `now` (ms). Returns the new stable label when it changes, else null. */
  update(label: T, now: number): T | null {
    if (label !== this.candidate) {
      this.candidate = label;
      this.since = now;
    }
    if (this.candidate !== this.stable && now - this.since >= this.holdMs) {
      this.stable = this.candidate;
      return this.stable;
    }
    return null;
  }

  reset(label: T) {
    this.stable = label;
    this.candidate = label;
  }
}
