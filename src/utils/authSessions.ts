export interface ActiveSessionRecord {
  userId: string;
  expiresAt: number;
}

export interface SessionSlotReservation {
  commit: (sessionId: string, userId: string, expiresAt: number, now?: number) => boolean;
  release: () => void;
}

/**
 * Process-local session registry. Logout revokes a session immediately on this
 * process; deployments with multiple replicas need a shared store for global
 * revocation. A server restart intentionally invalidates all outstanding tokens.
 */
export class ActiveSessionRegistry {
  private readonly sessions = new Map<string, ActiveSessionRecord>();
  private pendingReservations = 0;

  constructor(private readonly maxSessions = 50_000) {
    if (!Number.isInteger(maxSessions) || maxSessions < 1) {
      throw new Error('maxSessions must be a positive integer');
    }
  }

  private hasCapacityOrReclaim(now: number): boolean {
    if (this.sessions.size + this.pendingReservations < this.maxSessions) {
      return true;
    }
    for (const [id, session] of this.sessions) {
      if (session.expiresAt <= now) this.sessions.delete(id);
    }
    return this.sessions.size + this.pendingReservations < this.maxSessions;
  }

  reserveSlot(now = Date.now()): SessionSlotReservation | null {
    if (!this.hasCapacityOrReclaim(now)) {
      return null;
    }
    this.pendingReservations += 1;
    let settled = false;

    return {
      commit: (sessionId: string, userId: string, expiresAt: number, commitNow = Date.now()) => {
        if (!sessionId || !userId || !Number.isFinite(expiresAt) || expiresAt <= commitNow) {
          throw new Error('A session requires an id, user id, and future expiry');
        }
        if (settled) return false;
        settled = true;
        this.pendingReservations = Math.max(0, this.pendingReservations - 1);
        this.sessions.set(sessionId, { userId, expiresAt });
        return true;
      },
      release: () => {
        if (settled) return;
        settled = true;
        this.pendingReservations = Math.max(0, this.pendingReservations - 1);
      },
    };
  }

  register(sessionId: string, userId: string, expiresAt: number, now = Date.now()): boolean {
    if (!sessionId || !userId || !Number.isFinite(expiresAt) || expiresAt <= now) {
      throw new Error('A session requires an id, user id, and future expiry');
    }

    if (!this.hasCapacityOrReclaim(now)) {
      return false;
    }

    this.sessions.set(sessionId, { userId, expiresAt });
    return true;
  }

  isActive(sessionId: string, userId: string, now = Date.now()): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    if (session.expiresAt <= now) {
      this.sessions.delete(sessionId);
      return false;
    }
    return session.userId === userId;
  }

  revoke(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  revokeUserSessions(userId: string): number {
    let revoked = 0;
    for (const [sid, rec] of this.sessions) {
      if (rec.userId === userId) {
        this.sessions.delete(sid);
        revoked += 1;
      }
    }
    return revoked;
  }
}
