import { useEffect, useId, useState, type ReactNode } from 'react'
import { Button, DatePicker, Field, NumberInput, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from '@discuss-ds/ui'
import { CalendarX, CaretRight, Devices, FileText, Info, Sparkle, VideoCamera } from '@phosphor-icons/react'
import { OpensRow, type SettingsNav } from './PhoneMenu'
import { METHODS } from '../methods'
import { ACTIVITY_LABELS, PROJECT_CONSENT_FORMS, VOICES } from '../options'
import { BackgroundContext, CONSENT_FORMS_URL, UI_LANGUAGES, VoiceList, monthAhead, useOptionEditing, type SettingsProps } from './ActivitySettingsPanel'

/** A setting that is on or off. A tap anywhere on its text switches it; what it needs when on shows right under it, in the same row. */
function SwitchRow({ title, tag, help, checked, onChange, children }: { title: string; tag?: ReactNode; help?: ReactNode; checked: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <div className="flex min-h-6 items-center justify-between gap-4">
        <label htmlFor={id} className="flex min-w-0 flex-1 flex-col gap-1">
          <span id={`${id}-title`} className="flex items-center gap-2 text-ui-label text-surface-foreground">{title}{tag}</span>
          {help && <span id={`${id}-help`} className="text-body-small text-secondary-muted-foreground">{help}</span>}
        </label>
        <Switch id={id} aria-labelledby={`${id}-title`} aria-describedby={help ? `${id}-help` : undefined} checked={checked} onCheckedChange={onChange} />
      </div>
      {checked && children}
    </div>
  )
}

function Choice({ label, value, options, onChange, hideLabel }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; hideLabel?: boolean }) {
  const list = (control?: object) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger {...control} aria-label={hideLabel ? label : undefined}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
  return hideLabel ? list() : <Field label={label}>{(control) => list(control)}</Field>
}

const languages = (without?: string) => UI_LANGUAGES.filter((l) => l !== without).map((l) => ({ value: l, label: l }))

/** Autotranslate's values: shown but not wired to translation yet, as in ActivitySettings. */
interface Translate {
  on: boolean
  from: string
  into: string
}
export const NO_TRANSLATION: Translate = { on: false, from: 'English', into: 'Spanish' }

/**
 * The study's settings on a phone (Tamy, 2026-12-29: "use mobile design patterns of settings to organize and segment better"), in the menu's place: a list of sections, each opened in its turn in place of the list (Tamy, same day), with switches at the right of its rows the voice in AI Moderator opening its list the same way, and the background context in full under it. The same settings as `ActivitySettings` and `AiModeratorSettings`, which tablets and desktop keep; a setting added there is added here.
 * The study type list and the written-in languages, off by their feature flags, aren't here.
 */
export function PhoneSettings({ view, onOpen, translate, onTranslateChange, ...props }: SettingsProps & { view?: string; onOpen: SettingsNav['onOpen']; translate: Translate; onTranslateChange: (translate: Translate) => void }) {
  const { activity } = props
  const config = METHODS[activity.method].options
  const aiInterview = METHODS[activity.method].aiModerator
  const { options, set, tag } = useOptionEditing(props)
  const [endOn, setEndOn] = useState(!!options.endDate)
  useEffect(() => setEndOn(!!options.endDate), [activity.id, options.endDate])

  const voiceId = useId()
  const voice = VOICES.find((v) => v.value === options.voice) ?? VOICES[0]
  if (view === 'voice') {
    return (
      <div className="border-b border-border">
        <VoiceList value={options.voice} onChange={(voice) => set({ voice })} />
      </div>
    )
  }
  const sections: { id: string; title: string; icon: ReactNode; shows: boolean; content: ReactNode }[] = [
    {
      id: 'general',
      title: 'General',
      icon: <Info />,
      shows: !!config.activityLabel,
      content: (
        <>
          <div className="px-4 py-3">
            <Choice label="Study type" value={options.label} options={ACTIVITY_LABELS} onChange={(label) => set({ label })} />
          </div>
        </>
      ),
    },
    {
      id: 'end',
      title: aiInterview ? 'Interview end' : 'Study end',
      icon: <CalendarX />,
      shows: true,
      content: (
        <>
          <SwitchRow
            title="Set end date"
            help="Respondents can’t access the study after this date."
            checked={endOn}
            onChange={(on) => {
              setEndOn(on)
              if (on && !options.endDate) set({ endDate: monthAhead(new Date()).toISOString() })
              if (!on && options.endDate) set({ endDate: '' })
            }}
          >
            <DatePicker
              key={options.endDate}
              ref={(el) => el?.setAttribute('aria-label', 'End date')}
              className="w-full"
              placeholder="Select a date"
              showTime
              value={options.endDate ? new Date(options.endDate) : undefined}
              onValueChange={(date) => set({ endDate: date ? date.toISOString() : '' })}
            />
          </SwitchRow>
          <SwitchRow title="Set respondent limit" help="Closes the study once enough respondents have taken part." checked={options.limitRespondents} onChange={(limitRespondents) => set({ limitRespondents })}>
            <NumberInput
              aria-label="Number of respondents"
              min={1}
              max={100000}
              step={1}
              value={options.respondentLimit}
              unit={options.respondentLimit === 1 ? 'respondent' : 'respondents'}
              onValueChange={(respondentLimit) => set({ respondentLimit })}
            />
          </SwitchRow>
        </>
      ),
    },
    {
      id: 'consent',
      title: 'Consent and language',
      icon: <FileText />,
      shows: true,
      content: (
        <>
          <SwitchRow
            title="Require a consent form"
            tag={tag('requireConsent')}
            help={
              <>
                Respondents sign it before they start. Consent forms can be added{' '}
                <Button asChild variant="link" size="sm" className="text-body-small">
                  <a href={CONSENT_FORMS_URL} target="_blank" rel="noreferrer">here.</a>
                </Button>
              </>
            }
            checked={options.requireConsent}
            onChange={(requireConsent) => set({ requireConsent })}
          >
            <Choice
              hideLabel
              label="Consent form"
              value={PROJECT_CONSENT_FORMS.some((f) => f.id === options.consentFormId) ? options.consentFormId! : PROJECT_CONSENT_FORMS[0].id}
              options={PROJECT_CONSENT_FORMS.map((f) => ({ value: f.id, label: f.name }))}
              onChange={(consentFormId) => set({ consentFormId })}
            />
          </SwitchRow>
          <SwitchRow title="Autotranslate" help="Translates what respondents see, once. Check it before you launch." checked={translate.on} onChange={(on) => onTranslateChange({ ...translate, on })}>
            <Choice
              label="Written in"
              value={translate.from}
              options={languages()}
              onChange={(from) => onTranslateChange({ ...translate, from, into: from === translate.into ? UI_LANGUAGES.find((l) => l !== from)! : translate.into })}
            />
            <Choice label="Translate into" value={translate.into} options={languages(translate.from)} onChange={(into) => onTranslateChange({ ...translate, into })} />
          </SwitchRow>
        </>
      ),
    },
    {
      id: 'during',
      title: aiInterview ? 'During the interview' : 'During the study',
      icon: <VideoCamera />,
      shows: !!(config.recordVideo || config.oneAtATime || config.randomizeOrder),
      content: (
        <>
          {config.recordVideo && <SwitchRow title="Record video" tag={tag('recordVideo')} help="When off, only audio is recorded." checked={options.recordVideo} onChange={(recordVideo) => set({ recordVideo })} />}
          {config.oneAtATime && <SwitchRow title="One question at a time" tag={tag('oneAtATime')} help="Respondents complete a question before seeing the next." checked={options.oneAtATime} onChange={(oneAtATime) => set({ oneAtATime })} />}
          {config.randomizeOrder && <SwitchRow title="Randomize questions" tag={tag('randomizeOrder')} help="Each respondent gets the questions in a random order." checked={options.randomizeOrder} onChange={(randomizeOrder) => set({ randomizeOrder })} />}
        </>
      ),
    },
    {
      id: 'devices',
      title: 'Devices',
      icon: <Devices />,
      shows: !!config.devices,
      content: (
        <>
          <p className="px-4 py-3 text-body-small text-secondary-muted-foreground">Respondents can complete this study using:</p>
          <SwitchRow title="Computer" checked={options.computer} onChange={(computer) => set({ computer })} />
          <SwitchRow title="Mobile" checked={options.mobile} onChange={(mobile) => set({ mobile })} />
        </>
      ),
    },
    {
      id: 'moderator',
      title: 'AI Moderator',
      icon: <Sparkle />,
      shows: !!config.interviewer,
      content: (
        <>
          <div className="flex flex-col gap-2 px-4 py-3">
            <p id={voiceId} className="text-ui-label text-surface-foreground">Voice</p>
            {/* The look of the dropdown's field, with the arrow of a row that opens a view (Tamy, 2026-12-29). */}
            <button data-opens="voice" type="button" aria-describedby={voiceId} onClick={() => onOpen('voice', 'Voice')} className="flex w-full items-center gap-2 rounded-md border border-input-muted bg-surface px-3 py-2 text-left transition-colors hover:border-input-accent">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-ui-label text-surface-foreground">{voice.name}</span>
                <span className="text-ui-caption text-secondary-muted-foreground">{`${voice.traits} · ${voice.gender}`}</span>
              </span>
              <CaretRight size={16} className="shrink-0 text-surface-foreground" aria-hidden />
            </button>
          </div>
          {props.onBackgroundChange && (
            <div className="px-4 py-4">
              <BackgroundContext activity={activity} onChange={props.onBackgroundChange} onConfirm={props.onConfirmBackground} onReject={props.onRejectBackground} />
            </div>
          )}
        </>
      ),
    },
  ]
  const section = sections.find((x) => x.id === view)
  if (section) {
    return (
      <div role="group" aria-label={section.title} className="flex flex-col divide-y divide-border border-b border-border">
        {section.content}
      </div>
    )
  }
  return (
    <ul aria-label="Study settings" className="flex flex-col divide-y divide-border border-b border-border *:p-2">
      {sections.filter((x) => x.shows).map((x) => (
        <OpensRow key={x.id} id={x.id} icon={x.icon} label={x.title} onOpen={onOpen} />
      ))}
    </ul>
  )
}
