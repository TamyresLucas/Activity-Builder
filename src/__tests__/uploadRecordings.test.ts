import { describe, expect, it } from 'vitest'
import { recordingRefusal } from '../components/UploadRecordings'

describe('an off-platform recording', () => {
  it('can be a video or audio file up to 10 GB', () => {
    expect(recordingRefusal({ name: 'Interview 1.MP4', size: 10 * 1024 ** 3 })).toBeNull()
    expect(recordingRefusal({ name: 'call.wav', size: 1 })).toBeNull()
  })
  it('says why another file is refused', () => {
    expect(recordingRefusal({ name: 'notes.pdf', size: 1 })).toBe('notes.pdf isn’t an MP4, MOV, MP3 or WAV file.')
    expect(recordingRefusal({ name: 'long.mov', size: 10 * 1024 ** 3 + 1 })).toContain('Recordings can be up to 10 GB.')
  })
})
