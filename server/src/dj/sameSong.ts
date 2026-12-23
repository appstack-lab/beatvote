import type { Track } from '../../../shared/src/types';

/**
 * Spotify lists many songs several times (single, album, remaster, compilation), each with its own track id. Two
 * tracks are the same song when the id matches, or the main artist and the title without version notes do:
 * "Mr. Brightside" = "Mr. Brightside - Remastered 2019" = "Mr. Brightside (Radio Edit)".
 */
export function sameSong(a: Track, b: Track): boolean {
  return a.id === b.id || (a.artistId === b.artistId && songTitle(a.name) === songTitle(b.name));
}

/** The title without version notes after " - " or in brackets, in lower case. */
export function songTitle(name: string): string {
  const title = name
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s*[([][^)\]]*[)\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return title || name.trim().toLowerCase();
}
