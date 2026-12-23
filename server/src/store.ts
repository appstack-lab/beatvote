import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Session snapshots on disk, so a server restart does not lose the party.
const FILE = process.env.DJ_DATA_FILE ?? fileURLToPath(new URL('../data/sessions.json', import.meta.url));

export function readSnapshots<T>(): T[] {
  try {
    return JSON.parse(readFileSync(FILE, 'utf8')) as T[];
  } catch {
    return [];
  }
}

// Synchronous on purpose: writes are rare (wishes, votes, next track) and the file stays small,
// so there is no pending write to lose when the process gets killed.
export function writeSnapshots(snapshots: unknown[]): void {
  try {
    mkdirSync(dirname(FILE), { recursive: true });
    writeFileSync(`${FILE}.tmp`, JSON.stringify(snapshots));
    renameSync(`${FILE}.tmp`, FILE);
  } catch (e) {
    console.warn(`could not save sessions to ${FILE}:`, e);
  }
}

// Settings of the host device (only the Spotify Client ID for now), next to the sessions. The host page keeps the
// ID in the browser too; this copy survives switching browsers or clearing browser data.
const SETTINGS = `${dirname(FILE)}/settings.json`;

export function readSettings(): { clientId?: string } {
  try {
    return JSON.parse(readFileSync(SETTINGS, 'utf8'));
  } catch {
    return {};
  }
}

export function writeSettings(settings: { clientId?: string }): void {
  mkdirSync(dirname(SETTINGS), { recursive: true });
  writeFileSync(`${SETTINGS}.tmp`, JSON.stringify(settings));
  renameSync(`${SETTINGS}.tmp`, SETTINGS);
}
