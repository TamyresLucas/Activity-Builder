import { describe, expect, it } from 'vitest'
import { checkVideos, formatLength, isDeadVideo, parseYouTubeUrl } from './youtube'
import { draftReasons } from './studyStatus'

describe('parseYouTubeUrl', () => {
  it('reads watch, short, Shorts, embed and live links', () => {
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({ id: 'dQw4w9WgXcQ' })
    expect(parseYouTubeUrl('youtu.be/dQw4w9WgXcQ')).toEqual({ id: 'dQw4w9WgXcQ' })
    expect(parseYouTubeUrl('https://youtube.com/shorts/dQw4w9WgXcQ?feature=share')).toEqual({ id: 'dQw4w9WgXcQ' })
    expect(parseYouTubeUrl('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')).toEqual({ id: 'dQw4w9WgXcQ' })
    expect(parseYouTubeUrl('https://m.youtube.com/live/dQw4w9WgXcQ')).toEqual({ id: 'dQw4w9WgXcQ' })
  })
  it('keeps the start time', () => {
    expect(parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ?t=42')).toEqual({ id: 'dQw4w9WgXcQ', start: 42 })
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m5s')).toEqual({ id: 'dQw4w9WgXcQ', start: 65 })
  })
  it('refuses playlists and other sites, keeps the video of a video-in-playlist link', () => {
    expect(parseYouTubeUrl('https://www.youtube.com/playlist?list=PL123')).toBe('playlist')
    expect(parseYouTubeUrl('https://www.youtube.com/watch?list=PL123')).toBe('playlist')
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123')).toEqual({ id: 'dQw4w9WgXcQ' })
    expect(parseYouTubeUrl('https://vimeo.com/123')).toBe('not-youtube')
    expect(parseYouTubeUrl('not a link at all')).toBe('not-youtube')
  })
})

it('formats a length', () => {
  expect(formatLength(65)).toBe('1:05')
  expect(formatLength(3723)).toBe('1:02:03')
})

describe('videos that no longer play', () => {
  const study = (id: string) => ({
    name: 'S', goal: 'G', method: 'ai-interview', welcomeMinutes: 1, goodbyeMinutes: 1, welcome: '', welcomeTitle: '', options: {},
    questions: [{ text: 'Q', kind: 'open-end', options: [], aiContext: 'x', stimulus: { kind: 'video', name: 'Ad', size: '1:00', youtube: { id } } }],
  }) as unknown as Parameters<typeof draftReasons>[0]

  it('block Publish once found, and stop blocking once they play again', async () => {
    const id = 'aaaaaaaaaaa'
    expect(await checkVideos([id], async () => false)).toEqual([id])
    expect(isDeadVideo(id)).toBe(true)
    expect(draftReasons(study(id))).toContain('Replace or remove the video in question 1: it no longer plays on YouTube')
    await checkVideos([id], async () => true)
    expect(draftReasons(study(id)).some((r) => r.includes('no longer plays'))).toBe(false)
  })

  it('an uploaded video with no file left blocks Publish', () => {
    const s = study('bbbbbbbbbbb')
    delete (s.questions[0].stimulus as { youtube?: unknown }).youtube
    expect(draftReasons(s)).toContain('Add the video to question 1 again, or remove it')
  })
})
