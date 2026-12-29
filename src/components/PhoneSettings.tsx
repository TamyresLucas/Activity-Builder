import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button, Card, DatePicker, Field, NumberInput, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from '@discuss-ds/ui'
import { ArrowLeft, CaretRight, X } from '@phosphor-icons/react'
import { METHODS } from '../methods'
import { ACTIVITY_LABELS, PROJECT_CONSENT_FORMS } from '../options'
import { BackgroundContext, CONSENT_FORMS_URL, UI_LANGUAGES, VoiceSelect, monthAhead, useOptionEditing, type SettingsProps } from './ActivitySettingsPanel'

/** A group of settings: its name above a card with a line between the rows. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="px-4 text-ui-label text-secondary-muted-foreground">{title}</h3>
      <Card>
        <div className="flex flex-col divide-y divide-border">{children}</div>
      </Card>
    </section>
  )
}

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

/**
 * The study's settings on a phone (Tamy, 2026-12-29: "use mobile design patterns of settings to organize and segment better"), opened from the menu: groups of rows in cards, switches at the right, and the
 * background context, a long text with its files, on a screen of its own. The same settings as `ActivitySettings` and `AiModeratorSettings`, which tablets and desktop keep; a setting added there is added here.
 * The study type list and the written-in languages, off by their feature flags, aren't here.
 */
export function PhoneSettings({ onClose, ...props }: SettingsProps & { onClose?: () => void }) {
  const { activity } = props
  const config = METHODS[activity.method].options
  const aiInterview = METHODS[activity.method].aiModerator
  const { options, set, tag } = useOptionEditing(props)
  const [endOn, setEndOn] = useState(!!options.endDate)
  // Shown but not wired to translation yet, as in ActivitySettings.
  const [autotranslate, setAutotranslate] = useState(false)
  const [writtenIn, setWrittenIn] = useState('English')
  const [translateInto, setTranslateInto] = useState('Spanish')
  useEffect(() => setEndOn(!!options.endDate), [activity.id, options.endDate])

  // The background context's screen: it opens at its top, and going back returns to the row it was opened from.
  const [background, setBackground] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const backgroundRow = useRef<HTMLButtonElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const listTop = useRef(0)
  const showBackground = (show: boolean) => {
    const panel = root.current?.parentElement
    if (show) listTop.current = panel?.scrollTop ?? 0
    setBackground(show)
    requestAnimationFrame(() => {
      panel?.scrollTo({ top: show ? 0 : listTop.current, behavior: 'instant' })
      ;(show ? back : backgroundRow).current?.focus({ preventScroll: true })
    })
  }

  if (background && props.onBackgroundChange) {
    return (
      <div ref={root} className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Button ref={back} variant="ghost" size="icon" className="-ml-2" aria-label="Back to settings" onClick={() => showBackground(false)}>
            <ArrowLeft size={18} aria-hidden />
          </Button>
          <h2 className="text-body-section text-surface-foreground">AI Moderator</h2>
        </div>
        <BackgroundContext activity={activity} onChange={props.onBackgroundChange} onConfirm={props.onConfirmBackground} onReject={props.onRejectBackground} />
      </div>
    )
  }

  const sources = (activity.backgroundFiles?.length ?? 0) + (activity.attachedFiles?.length ?? 0)
  return (
    <div ref={root} className="flex flex-col gap-6" role="group" aria-label="Study settings">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-body-section text-surface-foreground">Settings</h2>
        {onClose && (
          <Button variant="ghost" size="icon" aria-label="Close settings" onClick={onClose}>
            <X size={18} aria-hidden />
          </Button>
        )}
      </div>

      {config.activityLabel && (
        <Group title="General">
          <div className="px-4 py-3">
            <Choice label="Study type" value={options.label} options={ACTIVITY_LABELS} onChange={(label) => set({ label })} />
          </div>
        </Group>
      )}

      <Group title={aiInterview ? 'Interview end' : 'Study end'}>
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
      </Group>

      <Group title="Consent and language">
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
        <SwitchRow title="Autotranslate" help="Translates what respondents see, once. Check it before you launch." checked={autotranslate} onChange={setAutotranslate}>
          <Choice
            label="Written in"
            value={writtenIn}
            options={languages()}
            onChange={(v) => {
              setWrittenIn(v)
              if (v === translateInto) setTranslateInto(UI_LANGUAGES.find((l) => l !== v)!)
            }}
          />
          <Choice label="Translate into" value={translateInto} options={languages(writtenIn)} onChange={setTranslateInto} />
        </SwitchRow>
      </Group>

      {(config.recordVideo || config.oneAtATime || config.randomizeOrder) && (
        <Group title={aiInterview ? 'During the interview' : 'During the study'}>
          {config.recordVideo && <SwitchRow title="Record video" tag={tag('recordVideo')} help="When off, only audio is recorded." checked={options.recordVideo} onChange={(recordVideo) => set({ recordVideo })} />}
          {config.oneAtATime && <SwitchRow title="One question at a time" tag={tag('oneAtATime')} help="Respondents complete a question before seeing the next." checked={options.oneAtATime} onChange={(oneAtATime) => set({ oneAtATime })} />}
          {config.randomizeOrder && <SwitchRow title="Randomize questions" tag={tag('randomizeOrder')} help="Each respondent gets the questions in a random order." checked={options.randomizeOrder} onChange={(randomizeOrder) => set({ randomizeOrder })} />}
        </Group>
      )}

      {config.devices && (
        <Group title="Devices respondents can use">
          <SwitchRow title="Computer" checked={options.computer} onChange={(computer) => set({ computer })} />
          <SwitchRow title="Mobile" checked={options.mobile} onChange={(mobile) => set({ mobile })} />
        </Group>
      )}

      {config.interviewer && (
        <Group title="AI Moderator">
          <div className="flex flex-col gap-2 px-4 py-3">
            <p className="text-ui-label text-surface-foreground">Voice</p>
            <VoiceSelect value={options.voice} onChange={(voice) => set({ voice })} />
          </div>
          {props.onBackgroundChange && (
            <button ref={backgroundRow} type="button" onClick={() => showBackground(true)} className="flex w-full cursor-pointer items-center gap-4 rounded-b-xl px-4 py-3 text-left hover:bg-accent-soft">
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-ui-label text-surface-foreground">Background context</span>
                <span className="truncate text-body-small text-secondary-muted-foreground">
                  {[activity.backgroundContext?.trim() ? 'Added' : 'Not added', sources ? `${sources} ${sources === 1 ? 'source' : 'sources'}` : ''].filter(Boolean).join(' · ')}
                </span>
              </span>
              <CaretRight size={16} className="shrink-0 text-secondary-muted-foreground" aria-hidden />
            </button>
          )}
        </Group>
      )}
    </div>
  )
}
