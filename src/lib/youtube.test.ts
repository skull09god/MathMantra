import { describe, expect, it } from 'vitest'
import { extractYouTubeVideoId } from './youtube'
describe('extractYouTubeVideoId', () => {
  it.each([['https://www.youtube.com/watch?v=abcdefghijk','abcdefghijk'],['https://youtu.be/abcdefghijk','abcdefghijk'],['https://www.youtube.com/live/abcdefghijk?feature=share','abcdefghijk'],['abcdefghijk','abcdefghijk']])('extracts a valid ID from %s', (input, expected) => { expect(extractYouTubeVideoId(input)).toBe(expected) })
  it.each(['https://example.com/watch?v=abcdefghijk','bad','https://youtu.be/short'])('rejects invalid input %s', (input) => { expect(extractYouTubeVideoId(input)).toBeNull() })
})