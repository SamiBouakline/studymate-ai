export type SessionIdentity = { id: string; updatedAt: number };

export function updateSession<T extends SessionIdentity>(
  sessions: T[],
  id: string,
  patch: Partial<T>,
  updatedAt = Date.now()
): T[] {
  return sessions.map(session =>
    session.id === id ? { ...session, ...patch, updatedAt } : session
  );
}

export function findSession<T extends { id: string }>(sessions: T[], id: string): T | undefined {
  return sessions.find(session => session.id === id);
}

export function removeSessionState<T extends { id: string }>(
  sessions: T[],
  id: string,
  activeId: string
): { sessions: T[]; activeId: string } {
  const remaining = sessions.filter(session => session.id !== id);
  const nextActiveId = activeId === id ? remaining[0]?.id ?? "" : activeId;
  return { sessions: remaining, activeId: nextActiveId };
}
