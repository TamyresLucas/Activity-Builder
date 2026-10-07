import { ImagePreview, VideoPlayer } from '@discuss-ds/ui'
import type { Stimulus as StimulusData } from '../../types'

interface Props {
  stimulus: StimulusData
  /** Shows the remove button (the editor card); the respondent preview leaves it out. */
  onRemove?: () => void
}

/** The image or video attached to a question. Without a usable source (e.g. a video from an earlier session) it shows the placeholder fill. */
export function Stimulus({ stimulus, onRemove }: Props) {
  const details = [stimulus.size]
  if (stimulus.kind === 'video') {
    return <VideoPlayer src={stimulus.url} name={stimulus.name} details={details} onRemove={onRemove} />
  }
  return (
    <ImagePreview name={stimulus.name} details={details} onRemove={onRemove}>
      {stimulus.url && <img src={stimulus.url} alt={stimulus.name} />}
    </ImagePreview>
  )
}
