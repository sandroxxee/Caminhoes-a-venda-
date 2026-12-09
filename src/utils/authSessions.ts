export interface ActiveSessionRecord {
  userId: string;
  expiresAt: number;
}

/**
 * Process-local session registry. Logout revokes a session immediately on this
 * process; deployments with multiple replicas need a shared store for global
 * revocation. A server restart intentionally invalidates all outstanding tokens.
 */
export class ActiveSessionRegistry {
  private readonly sessions = new Map<string, ActiveSessionRecord>();

  constructor(private readonly maxSessions = 50_000) {
    if (!Number.isInteger(maxSessions) || maxSessions < 1) {
      throw new Error('maxSessions must be a positive integer');
    }
  }

  register(sessionId: string, userId: string, expiresAt: number, now = Date.now()): boolean {
    if (!sessionId || !userId || !Number.isFinite(expiresAt) || expiresAt <= now) {
      throw new Error('A session requires an id, user id, and future expiry');
    }

    if (this.sessions.size >= this.maxSessions) {
      for (const [id, session] of this.sessions) {
        if (session.expiresAt <= now) this.sessions.delete(id);
      }
      if (this.sessions.size >= this.maxSessions) return false;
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
