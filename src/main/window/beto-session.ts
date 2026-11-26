// The ONE session that resolves app:// and beto-media://. Electron does not apply CORS to protocol.handle responses (audit P04),
// so the barrier that keeps a foreign document from reading granted media is that no other session can resolve these schemes:
// handlers are registered here, never on session.defaultSession, and only the main window uses this session.
import { session } from 'electron';
import type { Session } from 'electron';

export const BETO_PARTITION = 'persist:beto';

export const betoSession = (): Session => session.fromPartition(BETO_PARTITION);
