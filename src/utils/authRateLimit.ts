export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Process-local sliding-window limiter for authentication attempts. Multi-instance
 * deployments need a shared store (for example Redis) to enforce a global limit.
 */
export class SlidingWindowRateLimiter {
  private readonly eventsByKey = new Map<string, number[]>();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000
  ) {
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
      throw new Error('maxAttempts must be a positive integer');
    }
    if (!Number.isFinite(windowMs) || windowMs < 1) {
      throw new Error('windowMs must be a positive number');
    }
  }

  check(key: string, now = Date.now()): RateLimitDecision {
    const events = this.getRecentEvents(key, now);
    if (events.length < this.maxAttempts) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const retryAfterMs = Math.max(0, events[0] + this.windowMs - now);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1_000)),
    };
  }

  record(key: string, now = Date.now()): void {
    const events = this.getRecentEvents(key, now);
    events.push(now);
    this.eventsByKey.set(key, events);
    this.pruneKeyCapacity();
  }

  clear(key: string): void {
    this.eventsByKey.delete(key);
  }

  private getRecentEvents(key: string, now: number): number[] {
    const events = (this.eventsByKey.get(key) || []).filter(
      (timestamp) => timestamp > now - this.windowMs
    );
    if (events.length === 0) {
      this.eventsByKey.delete(key);
    } else {
      this.eventsByKey.set(key, events);
    }
    return events;
  }

  private pruneKeyCapacity(): void {
    while (this.eventsByKey.size > this.maxKeys) {
      const oldestKey = this.eventsByKey.keys().next().value;
      if (oldestKey === undefined) return;
      this.eventsByKey.delete(oldestKey);
    }
  }
}
