import { describe, expect, it } from 'vitest';
import type { Track } from '../../../shared/src/types';
import { sameSong, songTitle } from './sameSong';

const track = (id: string, name: string, artistId = 'killers'): Track => ({
  id,
  uri: `spotify:track:${id}`,
  name,
  artists: 'The Killers',
  artistId,
  durationMs: 1000,
});

describe('songTitle', () => {
  it('drops version notes after a dash and in brackets', () => {
    expect(songTitle('Mr. Brightside')).toBe('mr. brightside');
    expect(songTitle('Mr. Brightside - Remastered 2019')).toBe('mr. brightside');
    expect(songTitle('Song 2 (2012 Remaster)')).toBe('song 2');
    expect(songTitle('Hey Ya! [Radio Mix]')).toBe('hey ya!');
    expect(songTitle('(I Can’t Get No) Satisfaction - Mono Version')).toBe('satisfaction');
  });

  it('keeps a title that is nothing but brackets', () => {
    expect(songTitle('(Untitled)')).toBe('(untitled)');
  });
});

describe('sameSong', () => {
  it('matches the same id, and other versions of the same song by the same artist', () => {
    expect(sameSong(track('a', 'Mr. Brightside'), track('a', 'Mr. Brightside'))).toBe(true);
    expect(sameSong(track('a', 'Mr. Brightside'), track('b', 'Mr. Brightside - Remastered'))).toBe(true);
    expect(sameSong(track('a', 'Mr. Brightside'), track('b', 'mr. brightside (Radio Edit)'))).toBe(true);
  });

  it('keeps different songs and covers by other artists apart', () => {
    expect(sameSong(track('a', 'Mr. Brightside'), track('b', 'Somebody Told Me'))).toBe(false);
    expect(sameSong(track('a', 'Hurt', 'nin'), track('b', 'Hurt', 'cash'))).toBe(false);
  });
});
