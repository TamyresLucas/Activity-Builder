import { useState } from 'react'
import {
  Button,
  CheckboxField,
  DatePicker,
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
import { CaretDown, CaretUp, X } from '@phosphor-icons/react'
import { METHODS } from '../methods'
import { ACTIVITY_LABELS, LANGUAGES, VOICES } from '../options'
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
  const [changingVoice, setChangingVoice] = useState(false)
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
        {config.interviewer && (
          <section className="flex flex-col gap-3">
            {heading('AI moderator')}
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-surface-foreground">Voice</span>
              <span className="text-body-small text-surface-foreground">{voice.name}</span>
              <div>
                <Button variant="ghost" onClick={() => setChangingVoice((v) => !v)} aria-expanded={changingVoice}>
                  Change interviewer {changingVoice ? <CaretUp size={16} aria-hidden /> : <CaretDown size={16} aria-hidden />}
                </Button>
              </div>
            </div>
            {changingVoice && (
              <RadioGroup aria-label="Interviewer voice" value={options.voice} onValueChange={(v) => set({ voice: v })}>
                {VOICES.map((v) => (
                  <RadioGroupFieldItem key={v.value} value={v.value} label={v.name} description={`${v.traits} · ${v.gender}`} />
                ))}
              </RadioGroup>
            )}
          </section>
        )}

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
