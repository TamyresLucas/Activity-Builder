import { useSyncExternalStore } from 'react'
import { ImagePreview, MediaInfo, ToastInline, VideoPlayer } from '@discuss-ds/ui'
import type { Stimulus as StimulusData } from '../../types'
import { deadVideosVersion, isDeadVideo, subscribeDeadVideos } from '../../youtube'

interface Props {
  stimulus: StimulusData
  /** Shows the remove button (the editor card); the respondent preview leaves it out. */
  onRemove?: () => void
}

/**
 * The image or video attached to a question. Without a usable source (e.g. a video from an earlier session) it shows the placeholder fill. A YouTube
 * video plays in YouTube's own player where the drop zone was (Tamy, 2026-12-18), with its title and length under it.
 */
export function Stimulus({ stimulus, onRemove }: Props) {
  const details = stimulus.size ? [stimulus.size] : []
  if (stimulus.youtube) return <YouTubeStimulus stimulus={stimulus} youtube={stimulus.youtube} details={details} onRemove={onRemove} />
  if (stimulus.kind === 'video') {
    return <VideoPlayer src={stimulus.url} name={stimulus.name} details={details} onRemove={onRemove} />
  }
  return (
    <ImagePreview name={stimulus.name} details={details} onRemove={onRemove}>
      {stimulus.url && <img src={stimulus.url} alt={stimulus.name} />}
    </ImagePreview>
  )
}

function YouTubeStimulus({ stimulus, youtube, details, onRemove }: { stimulus: StimulusData; youtube: NonNullable<StimulusData['youtube']>; details: string[]; onRemove?: () => void }) {
  useSyncExternalStore(subscribeDeadVideos, deadVideosVersion)
  const dead = isDeadVideo(youtube.id)
  const src = `https://www.youtube-nocookie.com/embed/${youtube.id}?rel=0${youtube.start ? `&start=${youtube.start}` : ''}`
  return (
    <div className="flex flex-col gap-2">
      {dead && (
        <ToastInline variant="destructive" role="alert">
          This video no longer plays on YouTube: it was removed or made private. Replace or remove it to publish the study.
        </ToastInline>
      )}
      <div className="overflow-hidden rounded-md border border-border">
        <iframe className="aspect-video w-full" src={src} title={stimulus.name} allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
        <MediaInfo name={stimulus.name} details={details} onRemove={onRemove} removeLabel="Remove video" compact />
      </div>
    </div>
  )
}
