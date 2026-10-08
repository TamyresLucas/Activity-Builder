import { useEffect, useState } from 'react'
import {
  Button,
  CheckboxField,
  DatePicker,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Field,
  NumberInput,
  RadioGroup,
  RadioGroupFieldItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@discuss-ds/ui'
import { CaretDown, Play, Stop, X } from '@phosphor-icons/react'
import { METHODS } from '../methods'
import { ACTIVITY_LABELS, LANGUAGES, VOICES, type Voice } from '../options'
import { RESEARCH_METHOD_LABELS, type Activity, type ActivityOptions } from '../types'

interface Props {
  activity: Activity
  onChange: (options: ActivityOptions) => void
  onClose: () => void
}

/** The activity-level settings sidebar (opened from the summary's Settings button). Which sections show depends on the research method. */
export function ActivitySettingsPanel({ activity, onChange, onClose }: Props) {
  const { options, method } = activity
  const config = METHODS[method].options
  const [playingId, setPlayingId] = useState<string | null>(null)
  // Leaving the panel stops any preview that is still speaking.
  useEffect(() => () => stopPreview(), [])
  const togglePlay = (v: Voice) => {
    if (playingId === v.value) {
      stopPreview()
      setPlayingId(null)
    } else {
      setPlayingId(v.value)
      playPreview(v, () => setPlayingId((id) => (id === v.value ? null : id)))
    }
  }
  const set = (patch: Partial<ActivityOptions>) => onChange({ ...options, ...patch })
  const voice = VOICES.find((v) => v.value === options.voice) ?? VOICES[0]
  const aiInterview = METHODS[method].aiModerator
  const translating = options.translateTo !== 'none'
  const title = `${RESEARCH_METHOD_LABELS[method]} Settings`

  const heading = (text: string) => <h3 className="text-base font-semibold text-surface-foreground">{text}</h3>

  return (
    <aside className="flex w-[400px] shrink-0 flex-col border-l border-border bg-card" aria-label={title}>
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <h2 className="text-base font-semibold">{title}</h2>
        <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
          <X size={18} />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-5">
        <section className="flex flex-col gap-4">
          {heading('General')}
          <Field label="Default language">
            {(control) => (
              <Select value={options.language} onValueChange={(language) => set({ language, translateTo: options.translateTo === language ? 'none' : options.translateTo })}>
                <SelectTrigger {...control}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => (
                    <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span id="translate-title" className="text-sm font-medium text-surface-foreground">Translate into</span>
              <Switch
                aria-labelledby="translate-title"
                checked={translating}
                // Turning it on picks the first other language, so there is always something to show in the dropdown.
                onCheckedChange={(on) => set({ translateTo: on ? (LANGUAGES.find((l) => l.value !== options.language)?.value ?? 'none') : 'none' })}
              />
            </div>
            <p className="text-ui-caption text-secondary-muted-foreground">
              Generates an AI translation of all respondent facing text. Respondent only sees translated text.
            </p>
            {translating && (
              <Select value={options.translateTo} onValueChange={(translateTo) => set({ translateTo })}>
                <SelectTrigger aria-label="Language to translate into">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.filter((l) => l.value !== options.language).map((l) => (
                    <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          {config.activityLabel && (
            <Field label="Activity label" description="Select a label for this activity that best indicates its use case to appear next to this activity's name.">
              {(control) => (
                <Select value={options.label} onValueChange={(label) => set({ label })}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTIVITY_LABELS.map((l) => (
                      <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          )}
        </section>

        {config.interviewer && (
          <section className="flex flex-col gap-3">
            {heading('AI moderator')}
            <VoiceProfile voice={voice} playing={playingId === voice.value} onPlay={() => togglePlay(voice)} />
            <div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost">
                    Change interviewer <CaretDown size={16} aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-80">
                  <DropdownMenuRadioGroup value={options.voice} onValueChange={(v) => set({ voice: v })}>
                    {VOICES.map((v) => (
                      <DropdownMenuRadioItem key={v.value} value={v.value} className="group/voice">
                        <span className="flex flex-1 items-center justify-between gap-3">
                          <span className="flex flex-col">
                            <span>{v.name}</span>
                            <span className="text-ui-caption text-secondary-muted-foreground">{`${v.traits} · ${v.gender}`}</span>
                          </span>
                          <PlayButton voice={v} playing={playingId === v.value} onPlay={() => togglePlay(v)} />
                        </span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </section>
        )}

        <section className="flex flex-col gap-4">
          {heading(aiInterview ? 'Interview end' : 'Activity end')}
          <div className="flex flex-col gap-2">
            {/* Key remounts the picker so it follows the saved value (it keeps its own draft until Apply). */}
            <DatePicker
              key={options.endDate}
              label="End date"
              placeholder="No end date set"
              showTime
              value={options.endDate ? new Date(options.endDate) : undefined}
              onValueChange={(date) => set({ endDate: date ? date.toISOString() : '' })}
            />
            <p className="text-ui-caption text-secondary-muted-foreground">Respondents will be unable to access the activity once the end date is done.</p>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span id="limit-title" className="text-sm font-medium text-surface-foreground">Set respondent limit</span>
              <Switch aria-labelledby="limit-title" checked={options.limitRespondents} onCheckedChange={(limitRespondents) => set({ limitRespondents })} />
            </div>
            <p className="text-ui-caption text-secondary-muted-foreground">
              Set a sample size to automatically close your activity once you’ve heard from enough unique respondents.
            </p>
            {options.limitRespondents && (
              <NumberInput
                aria-label="Number of respondents"
                min={1}
                max={100000}
                step={1}
                value={options.respondentLimit}
                unit={options.respondentLimit === 1 ? 'respondent' : 'respondents'}
                onValueChange={(respondentLimit) => set({ respondentLimit })}
              />
            )}
          </div>
        </section>

        {(config.recordVideo || config.oneAtATime || config.randomizeOrder || config.devices) && (
          <section className="flex flex-col gap-4">
            {heading('Respondent experience')}
            {config.recordVideo && (
              <RadioGroup
                aria-label="Record video"
                value={options.recordVideo ? 'video' : 'audio'}
                onValueChange={(v) => set({ recordVideo: v === 'video' })}
              >
                <span className="text-sm font-medium text-surface-foreground">Record video</span>
                <RadioGroupFieldItem value="video" label="Yes, the respondent will be visible on video" />
                <RadioGroupFieldItem value="audio" label="No, record audio-only" />
              </RadioGroup>
            )}
            {config.oneAtATime && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <span id="one-title" className="text-sm font-medium text-surface-foreground">Restrict to one question at a time</span>
                  <Switch aria-labelledby="one-title" checked={options.oneAtATime} onCheckedChange={(oneAtATime) => set({ oneAtATime })} />
                </div>
                <p className="text-ui-caption text-secondary-muted-foreground">Respondents must complete the first question before seeing the next.</p>
              </div>
            )}
            {config.randomizeOrder && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <span id="random-title" className="text-sm font-medium text-surface-foreground">Randomize questions</span>
                  <Switch aria-labelledby="random-title" checked={options.randomizeOrder} onCheckedChange={(randomizeOrder) => set({ randomizeOrder })} />
                </div>
                <p className="text-ui-caption text-secondary-muted-foreground">
                  {aiInterview
                    ? 'When off, the AI moderator asks the questions in the order they are written. When on, each respondent gets them in a random order.'
                    : 'When off, respondents see the questions in the order they are written. When on, each respondent sees them in a random order.'}
                </p>
              </div>
            )}
            {config.devices && (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium text-surface-foreground">Devices</span>
                <p className="text-ui-caption text-secondary-muted-foreground">Respondents can complete this activity using:</p>
                <CheckboxField label="Computer" checked={options.computer} onCheckedChange={(c) => set({ computer: c === true })} />
                <CheckboxField label="Mobile" checked={options.mobile} onCheckedChange={(c) => set({ mobile: c === true })} />
              </div>
            )}
          </section>
        )}

      </div>
    </aside>
  )
}

/** Previews a voice with the browser's built-in speech (there are no recordings of the real voices in this prototype). */
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

function stopPreview() {
  if (canSpeak) window.speechSynthesis.cancel()
}

function playPreview(voice: Voice, onEnd: () => void) {
  if (!canSpeak) return onEnd()
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(`Hi, I'm ${voice.name}. Thanks for joining. I'd love to hear about your experience.`)
  utterance.lang = 'en-US'
  utterance.pitch = voice.gender === 'Female' ? 1.2 : 0.85
  utterance.onend = onEnd
  utterance.onerror = onEnd
  window.speechSynthesis.speak(utterance)
}

/** Round play button, revealed when its voice profile is hovered or focused. */
function PlayButton({ voice, playing, onPlay }: { voice: Voice; playing: boolean; onPlay: () => void }) {
  if (!canSpeak) return null
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label={`${playing ? 'Stop' : 'Play'} ${voice.name} preview`}
      onClick={(e) => {
        // Inside the voice menu this must preview the voice, not choose it.
        e.stopPropagation()
        onPlay()
      }}
      className={`shrink-0 transition-opacity focus-visible:opacity-100 group-focus-within/voice:opacity-100 group-hover/voice:opacity-100 ${playing ? 'opacity-100' : 'opacity-0'}`}
    >
      {playing ? <Stop size={14} weight="fill" aria-hidden /> : <Play size={14} weight="fill" aria-hidden />}
    </Button>
  )
}

/** A voice profile: its name with the characteristics beneath, and a play button on hover. */
function VoiceProfile({ voice, playing, onPlay }: { voice: Voice; playing: boolean; onPlay: () => void }) {
  return (
    <div className="group/voice flex items-center justify-between gap-2">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-surface-foreground">{voice.name}</span>
        <span className="text-ui-caption text-secondary-muted-foreground">{`${voice.traits} · ${voice.gender}`}</span>
      </div>
      <PlayButton voice={voice} playing={playing} onPlay={onPlay} />
    </div>
  )
}
