import { useConfirmDelete } from './ConfirmDelete'
import { useEffect, useId, useRef, useState } from 'react'
import { FEATURES } from '../features'
import {
  Button,
  CheckboxField,
  DatePicker,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Field,
  FileAttachment,
  Input,
  NumberInput,
  RadioGroup,
  RadioGroupFieldItem, RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@discuss-ds/ui'
import { NotePencil, Paperclip, Play, Plus, Stop, UploadSimple, X } from '@phosphor-icons/react'
import { ASK_AI_TEXT_IDS } from './CardAskAi'
import { InferredTag } from './InferredTag'
import { fileCardLabel } from '../ai/attachedFile'

/** The project's consent forms on the platform, where they are added (Tamy, 2026-12-01). */
export const CONSENT_FORMS_URL = 'https://app.discuss.io/project/890117/view#consentforms'

/** Languages offered by the Autotranslate setting. UI only for now (Tamy, 2026-12-04): picking one does not translate the study, and the summary has no language switch (`FEATURES.otherLanguages` stays off). */
export const UI_LANGUAGES = ['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Dutch', 'Japanese', 'Korean', 'Chinese (Simplified)']
import { TextCard } from './ActivitySummary'
import { METHODS } from '../methods'
import { addCustomResearchType, rankResearchTypes, researchTypeChoices, researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { ACTIVITY_LABELS, LANGUAGES, PROJECT_CONSENT_FORMS, VOICES, otherLanguage, type Voice } from '../options'
import { readIntakeFile } from '../lib'
import { BACKGROUND_MAX_CHARS } from '../background'
import type { Activity, ActivityOptions } from '../types'

export interface SettingsProps {
  activity: Activity
  /** The new options, and which of them are still Inferred (the ones the researcher just changed are no longer). */
  onChange: (options: ActivityOptions, inferredOptions: (keyof ActivityOptions)[] | undefined) => void
  /** The researcher answered an option the AI inferred: a thumbs up, or a thumbs down with what they want instead. */
  onConfirmInferred?: (key: keyof ActivityOptions) => void
  onRejectInferred?: (key: keyof ActivityOptions, wanted: string) => void
  /** AI interviews: the researcher picked another research type; a thumbs up keeps the one the AI chose. */
  onResearchTypeChange?: (type: ResearchTypeId) => void
  onConfirmResearchType?: () => void
  onRejectResearchType?: () => void
  /** The researcher answered the background context the AI inferred: a thumbs up, or a thumbs down with the text they want instead. */
  onConfirmBackground?: () => void
  onRejectBackground?: (wanted: string) => void
  /** The study-level background context changed: the text, the uploaded documents, or both. */
  onBackgroundChange?: (updates: Partial<Pick<Activity, 'backgroundContext' | 'backgroundFiles' | 'attachedFiles' | 'inferred'>>) => void
  /** Who the study addresses (the audience profile), a field of General below the research type. */
}

/** Changing an option makes it the researcher's own, so its Inferred tag goes. */
export function useOptionEditing({ activity, onChange, onConfirmInferred, onRejectInferred }: Pick<SettingsProps, 'activity' | 'onChange' | 'onConfirmInferred' | 'onRejectInferred'>) {
  const { options } = activity
  const inferred = new Set(activity.inferredOptions)
  const set = (patch: Partial<ActivityOptions>) => {
    // Only an option whose value really changed becomes the researcher's own.
    const left = activity.inferredOptions?.filter((k) => !(k in patch) || JSON.stringify(patch[k]) === JSON.stringify(options[k]))
    onChange({ ...options, ...patch }, left?.length ? left : undefined)
  }
  const tag = (key: keyof ActivityOptions) => (FEATURES.builderInferredTags && inferred.has(key) ? <InferredTag onConfirm={onConfirmInferred && (() => onConfirmInferred(key))} onReject={onRejectInferred && ((wanted) => onRejectInferred(key, wanted))} /> : null)
  return { options, set, tag }
}


/** The choice that opens the form to define a research type of one's own. */
const NEW_TYPE = '__new__'

const heading = (text: string) => <h3 className="text-base font-semibold text-surface-foreground">{text}</h3>

/** The activity-level settings (the Settings tab of the left panel). Which sections show depends on the study type. */
export function ActivitySettings(props: SettingsProps) {
  const { activity } = props
  const { method } = activity
  const config = METHODS[method].options
  // Nothing locks the devices any more (Tamy, 2026-11-25): study types aren't being introduced, so every setting stays available, and a screen recording question no longer
  // turns Mobile off either (it did from 2026-11-16, Zolin's code change 5).
  const { options, set, tag } = useOptionEditing(props)
  const [defining, setDefining] = useState(false)
  // Set end date is on while a date is saved, or once switched on before one is picked.
  const [endOn, setEndOn] = useState(() => !!options.endDate)
  // Autotranslate is shown but not wired to translation yet (Tamy, 2026-12-04), so its values live here and are not saved with the study.
  const [writtenIn, setWrittenIn] = useState('English')
  const [autotranslate, setAutotranslate] = useState(false)
  const [translateInto, setTranslateInto] = useState('Spanish')
  // Another study opened, or a date saved from elsewhere: the switch follows the saved date.
  useEffect(() => {
    if (options.endDate) setEndOn(true)
  }, [options.endDate])
  useEffect(() => {
    setEndOn(!!options.endDate)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the study changes
  }, [activity.id])
  const [typeName, setTypeName] = useState('')
  const [typeDescription, setTypeDescription] = useState('')
  const aiInterview = METHODS[method].aiModerator
  const translating = options.translateTo !== 'none'

  return (
    <div className="flex flex-col gap-8" aria-label="Study settings" role="group">
        {/* General holds the study type, an activity's label and the languages: with all of them switched off it has nothing to show, so it is left out (Tamy, 2026-11-17). */}
        {(FEATURES.researchMethod || FEATURES.otherLanguages || !!config.activityLabel) && (
        <section className="flex flex-col gap-4">
          {heading('General')}
          {/* Every method has a research type; its list says what the method cannot do and what to note (build-list item 13). Off for now (`FEATURES.researchMethod`). */}
          {FEATURES.researchMethod && (<>
          <Field
            label={<span className="flex items-center gap-2">Study type{FEATURES.builderInferredTags && activity.inferredResearchType && <InferredTag onConfirm={props.onConfirmResearchType} onRejectNow={props.onRejectResearchType} />}</span>}
          >
            {(control) => (
              <Select value={activity.researchType} onValueChange={(v) => (v === NEW_TYPE ? setDefining(true) : props.onResearchTypeChange?.(v as ResearchTypeId))} disabled={!props.onResearchTypeChange}>
                <SelectTrigger {...control} aria-label="Study type">
                  {/* The closed field shows the name only. Every type is available for every method. */}
                  <SelectValue placeholder="Choose the kind of study">{activity.researchType ? researchTypeInfo(activity.researchType).label : undefined}</SelectValue>
                </SelectTrigger>
                {/* 27 methods are taller than a screen: the list stops at the space below the field and scrolls. */}
                <SelectContent className="max-h-[var(--radix-select-content-available-height)]">
                  {/* The most relevant to this study first (by what it says), Custom last, and a way to define a new type. */}
                  {researchTypeChoices(rankResearchTypes([activity.name, activity.goal, ...activity.questions.map((q) => q.text)].join('\n'), activity.method), activity.method).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.label}
                    </SelectItem>
                  ))}
                  <SelectItem value={NEW_TYPE}>Define a new type…</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Field>
          {defining && (
            // A research type of the researcher's own: its name and what it is. The AI reads both as context, and it joins the list for the next studies.
            <div className="flex flex-col gap-3 rounded-md border border-border p-3">
              <Field label="New study type">{(control) => <Input {...control} value={typeName} onChange={(e) => setTypeName(e.target.value)} placeholder="Name, for example “Gift unwrapping”" />}</Field>
              <Field label="What it is (optional)">
                {(control) => <Textarea {...control} value={typeDescription} onChange={(e) => setTypeDescription(e.target.value)} placeholder="What respondents do and what you want to learn: the AI reads this" />}
              </Field>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setDefining(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={typeName.trim().length < 3}
                  onClick={() => {
                    props.onResearchTypeChange?.(addCustomResearchType(typeName, typeDescription).id)
                    setDefining(false)
                    setTypeName('')
                    setTypeDescription('')
                  }}
                >
                  <Plus size={16} aria-hidden />
                  Add and use
                </Button>
              </div>
            </div>
          )}
          </>)}
          {/* A self-paced study's research type (its label), above the default language like an AI interview's. */}
          {config.activityLabel && (
            <Field label="Study type" description="Choose the study type that best describes this study. It appears next to the study's name.">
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
          {/* Written in and translated into: switched off while studies are in English only (Tamy, 2026-11-17). */}
          {FEATURES.otherLanguages && (
          <>
          <Field label={<span className="flex items-center gap-2">Translate from{tag('language')}</span>}>
            {(control) => (
              <Select value={options.language} onValueChange={(language) => set({ language, defaultLanguage: language, translateTo: options.translateTo === language ? otherLanguage(language) : options.translateTo })}>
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
              <span id="translate-title" className="flex items-center gap-2 text-sm font-medium text-surface-foreground">Autotranslate to{tag('translateTo')}</span>
              <Switch
                aria-labelledby="translate-title"
                checked={translating}
                // Turning it on picks the first other language, so there is always something to show in the dropdown.
                onCheckedChange={(on) => set({ translateTo: on ? otherLanguage(options.language) : 'none' })}
              />
            </div>
            <p className="text-body-small text-secondary-muted-foreground">
              Translates what respondents see, once. Check it before you launch.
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
          </>
          )}
        </section>
        )}

        <section className="flex flex-col gap-4">
          {heading(aiInterview ? 'Interview end' : 'Study end')}
          {/* End date is a toggle like the respondent limit (Tamy, 2026-11-30): on shows the date field; off clears the date. */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span id="end-title" className="text-sm font-medium text-surface-foreground">Set end date</span>
              <Switch
                aria-labelledby="end-title"
                checked={endOn}
                onCheckedChange={(on) => {
                  setEndOn(on)
                  // Switched on, it starts at one month from today (Tamy, 2026-11-30); off clears it.
                  if (on && !options.endDate) set({ endDate: monthAhead(new Date()).toISOString() })
                  if (!on && options.endDate) set({ endDate: '' })
                }}
              />
            </div>
            <p className="text-body-small text-secondary-muted-foreground">Respondents will be unable to access the study once the end date is done.</p>
            {endOn && (
              // Key remounts the picker so it follows the saved value (it keeps its own draft until Apply). No visible label: the switch above names it, as the respondent limit's field.
              <DatePicker
                key={options.endDate}
                ref={(el) => el?.setAttribute('aria-label', 'End date')}
                className="w-75"
                placeholder="Select a date"
                showTime
                value={options.endDate ? new Date(options.endDate) : undefined}
                onValueChange={(date) => set({ endDate: date ? date.toISOString() : '' })}
              />
            )}
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span id="limit-title" className="text-sm font-medium text-surface-foreground">Set respondent limit</span>
              <Switch aria-labelledby="limit-title" checked={options.limitRespondents} onCheckedChange={(limitRespondents) => set({ limitRespondents })} />
            </div>
            <p className="text-body-small text-secondary-muted-foreground">
              Set a sample size to automatically close your study once you’ve heard from enough unique respondents.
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

        {/* Every method asks for consent, so the section always shows. */}
        {(
          <section className="flex flex-col gap-4">
            {heading('Respondent experience')}
            {/* The consent form, a setting here instead of a block above the welcome message (Tamy, 2026-12-01), in the pattern of the switches below; the forms are added to the project. */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <span id="consent-title" className="flex items-center gap-2 text-sm font-medium text-surface-foreground">Require a consent form{tag('requireConsent')}</span>
                <Switch aria-labelledby="consent-title" checked={options.requireConsent} onCheckedChange={(requireConsent) => set({ requireConsent })} />
              </div>
              <p className="text-body-small text-secondary-muted-foreground">
                Have respondents sign a consent form before they start their survey. Consent Forms can be added{' '}
                <Button asChild variant="link" size="sm" className="text-body-small">
                  <a href={CONSENT_FORMS_URL} target="_blank" rel="noreferrer">here.</a>
                </Button>
              </p>
              {/* Which form they sign, shown once it is on, with the project's form already chosen (Tamy, 2026-12-01). */}
              {options.requireConsent && (
                <Select value={PROJECT_CONSENT_FORMS.some((f) => f.id === options.consentFormId) ? options.consentFormId : PROJECT_CONSENT_FORMS[0].id} onValueChange={(consentFormId) => set({ consentFormId })}>
                  <SelectTrigger aria-label="Consent form">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_CONSENT_FORMS.map((f) => (
                      <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            {/* Written in and Autotranslate, back in the UI only (Tamy, 2026-12-04): no language management, nothing is translated. */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <span id="autotranslate-title" className="text-sm font-medium text-surface-foreground">Autotranslate</span>
                <Switch aria-labelledby="autotranslate-title" checked={autotranslate} onCheckedChange={setAutotranslate} />
              </div>
              <p className="text-body-small text-secondary-muted-foreground">Translates what respondents see, once. Check it before you launch.</p>
              {/* Written in shows only with Autotranslate on (Tamy, 2026-12-04). */}
              {autotranslate && (<>
                <Field label="Written in">
                  {(control) => (
                    <Select value={writtenIn} onValueChange={(v) => { setWrittenIn(v); if (v === translateInto) setTranslateInto(UI_LANGUAGES.find((l) => l !== v)!) }}>
                      <SelectTrigger {...control}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {UI_LANGUAGES.map((l) => (
                          <SelectItem key={l} value={l}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field label="Translate into">
                  {(control) => (
                    <Select value={translateInto} onValueChange={setTranslateInto}>
                      <SelectTrigger {...control}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {UI_LANGUAGES.filter((l) => l !== writtenIn).map((l) => (
                          <SelectItem key={l} value={l}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </>)}
            </div>
            {config.recordVideo && (
              <RadioGroup
                aria-label="Record video"
                value={options.recordVideo ? 'video' : 'audio'}
                onValueChange={(v) => set({ recordVideo: v === 'video' })}
              >
                <span className="flex items-center gap-2 text-sm font-medium text-surface-foreground">Record video{tag('recordVideo')}</span>
                <RadioGroupFieldItem value="video" label="Yes, the respondent will be visible on video" />
                <RadioGroupFieldItem value="audio" label="No, record audio-only" />
              </RadioGroup>
            )}
            {config.oneAtATime && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <span id="one-title" className="flex items-center gap-2 text-sm font-medium text-surface-foreground">Restrict to one question at a time{tag('oneAtATime')}</span>
                  <Switch aria-labelledby="one-title" checked={options.oneAtATime} onCheckedChange={(oneAtATime) => set({ oneAtATime })} />
                </div>
                <p className="text-body-small text-secondary-muted-foreground">Respondents must complete the first question before seeing the next.</p>
              </div>
            )}
            {config.randomizeOrder && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <span id="random-title" className="flex items-center gap-2 text-sm font-medium text-surface-foreground">Randomize questions{tag('randomizeOrder')}</span>
                  <Switch aria-labelledby="random-title" checked={options.randomizeOrder} onCheckedChange={(randomizeOrder) => set({ randomizeOrder })} />
                </div>
                <p className="text-body-small text-secondary-muted-foreground">
                  {aiInterview
                    ? 'When off, the AI moderator asks the questions in the order they are written. When on, each respondent gets them in a random order.'
                    : 'When off, respondents see the questions in the order they are written. When on, each respondent sees them in a random order.'}
                </p>
              </div>
            )}
            {config.devices && (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium text-surface-foreground">Devices</span>
                <p className="text-body-small text-secondary-muted-foreground">Respondents can complete this study using:</p>
                <CheckboxField label="Computer" checked={options.computer} onCheckedChange={(c) => set({ computer: c === true })} />
                <CheckboxField label="Mobile" checked={options.mobile} onCheckedChange={(c) => set({ mobile: c === true })} />
              </div>
            )}
          </section>
        )}

    </div>
  )
}

/** Playing one voice's preview at a time. */
function useVoicePreview() {
  const [playingId, setPlayingId] = useState<string | null>(null)
  // Leaving the list stops any preview that is still speaking.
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
  return { playingId, togglePlay }
}

/** The voice's list: the closed field is the voice profile itself, its name and characteristics. */
export function VoiceSelect({ value, onChange }: { value: string; onChange: (voice: string) => void }) {
  const { playingId, togglePlay } = useVoicePreview()
  const voice = VOICES.find((v) => v.value === value) ?? VOICES[0]
  return (
    <Select value={value} onValueChange={onChange}>
      {/* The trigger is the voice profile itself: name and characteristics. Only the rows in the menu have a play button. */}
      <SelectTrigger aria-label="AI moderator voice" className="h-auto py-2">
        <SelectValue>
          <span className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium text-surface-foreground">{voice.name}</span>
              <span className="truncate text-ui-caption text-secondary-muted-foreground">{`${voice.traits} · ${voice.gender}`}</span>
            </span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {VOICES.map((v) => (
          // The checkmark sits on the right; on hover the play button takes its place.
          <SelectItem key={v.value} value={v.value} className="group/voice pr-14 pl-3 [&>span:first-child]:right-4 [&>span:first-child]:left-auto hover:[&>span:first-child]:opacity-0">
            <span className="flex flex-col">
              <span>{v.name}</span>
              <span className="text-ui-caption text-secondary-muted-foreground">{`${v.traits} · ${v.gender}`}</span>
            </span>
            <PlayButton voice={v} playing={playingId === v.value} onPlay={() => togglePlay(v)} inMenu />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** The voices one below the other, on a phone, where the list takes the panel (Tamy, 2026-12-29; `PhoneSettings`): a tap on a row chooses it, and its play button always shows, since touch has no hover. */
export function VoiceList({ value, onChange }: { value: string; onChange: (voice: string) => void }) {
  const { playingId, togglePlay } = useVoicePreview()
  const id = useId()
  return (
    <RadioGroup value={value} onValueChange={onChange} aria-label="AI moderator voice" className="flex flex-col gap-0 divide-y divide-border">
      {VOICES.map((v) => (
        <div key={v.value} className="flex items-center gap-2 pr-3 hover:bg-accent-soft">
          <label htmlFor={`${id}-${v.value}`} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pl-4">
            <RadioGroupItem id={`${id}-${v.value}`} value={v.value} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-ui-label text-surface-foreground">{v.name}</span>
              <span className="text-ui-caption text-secondary-muted-foreground">{`${v.traits} · ${v.gender}`}</span>
            </span>
          </label>
          {canSpeak && (
            <Button variant="ghost" size="icon" className="shrink-0" aria-label={`${playingId === v.value ? 'Stop' : 'Play'} ${v.name} preview`} onClick={() => togglePlay(v)}>
              {playingId === v.value ? <Stop size={16} weight="fill" aria-hidden /> : <Play size={16} weight="fill" aria-hidden />}
            </Button>
          )}
        </div>
      ))}
    </RadioGroup>
  )
}

/** The AI moderator settings (the AI Moderator tab of the left panel): the voice. */
export function AiModeratorSettings({ only, ...props }: SettingsProps & { /** Only this text's card (a phone's review step; Tamy, 2026-12-29). */ only?: string | null }) {
  const { options, set } = useOptionEditing(props)
  const config = METHODS[props.activity.method].options
  return (
    <div className="flex flex-col gap-8" aria-label="AI moderator settings" role="group">
        {config.interviewer && !only && (
          <section className="flex flex-col gap-3">
            {heading('Voice')}
            <VoiceSelect value={options.voice} onChange={(voice) => set({ voice })} />
          </section>
        )}
        {props.onBackgroundChange && <BackgroundContext activity={props.activity} onChange={props.onBackgroundChange} onConfirm={props.onConfirmBackground} onReject={props.onRejectBackground} />}
    </div>
  )
}

/** An uploaded document: the same file card as the chat's attachments (Tamy, 2026-12-04). Removing it asks first; clicking it opens its text, when it was read (Tamy, 2026-12-04). */
function BackgroundFile({ name, type, text, onRemove }: { name: string; type: string; text?: string; onRemove?: () => void }) {
  const confirmDelete = useConfirmDelete()
  const [open, setOpen] = useState(false)
  const label = fileCardLabel({ name, text })
  const canOpen = !!text?.trim()
  // The remove button sits inside the card: its click is not an open.
  const fromRemove = (e: React.SyntheticEvent) => !!(e.target as Element).closest('button')
  return (
    <li>
      <FileAttachment
        name={label}
        type={type}
        removeLabel={`Remove ${name}`}
        onRemove={onRemove && (() => confirmDelete({ title: 'Delete this document?', body: <>The background document <strong>{name}</strong> will be deleted from this study, and the AI will no longer read it as background.</>, onConfirm: onRemove }))}
        {...(canOpen
          ? {
              role: 'button',
              tabIndex: 0,
              'aria-label': `Open ${label}`,
              className: 'cursor-pointer rounded-xl outline-none [&>div:first-child]:transition-colors hover:[&>div:first-child]:border-input-muted focus-visible:[&>div:first-child]:border-input-accent',
              onClick: (e: React.MouseEvent) => !fromRemove(e) && setOpen(true),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (fromRemove(e) || (e.key !== 'Enter' && e.key !== ' ')) return
                e.preventDefault()
                setOpen(true)
              },
            }
          : {})}
      />
      {canOpen && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-150">
            <DialogHeader>
              <DialogTitle>{name}</DialogTitle>
              <DialogDescription>{type}</DialogDescription>
            </DialogHeader>
            <DialogBody className="max-h-[60vh] overflow-y-auto">
              <p className="text-body-base whitespace-pre-wrap text-card-foreground">{text}</p>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                <X size={16} aria-hidden />
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </li>
  )
}

/** A card for what the AI should know about the whole study (the way the questions' Context for AI works for one question), with the documents uploaded for it listed below. */
export function BackgroundContext({ activity, onChange, onConfirm, onReject }: { activity: Activity; onChange: NonNullable<SettingsProps['onBackgroundChange']>; onConfirm?: () => void; onReject?: (wanted: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  // A text written here is kept as a document of its own (like Claude's “Add text content”).
  const [writing, setWriting] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const bodyBox = useRef<HTMLTextAreaElement>(null)
  const files = activity.backgroundFiles ?? []
  const text = activity.backgroundContext ?? ''
  // The files attached while the study was created are listed too (they were read then: only the ones added here can be removed).
  // A study made from a chat with files keeps them (`attachedFiles`, which the assistants read on every turn): they can be removed here. An older study lists the names of the files from its creation chat.
  const kept = activity.attachedFiles
  const attached = kept !== undefined ? [] : [...new Map((activity.creationChat ?? []).flatMap((m) => (m.role === 'user' && m.file ? [[m.file.name, m.file] as const] : []))).values()].filter((f) => !files.some((u) => u.name === f.name))
  const add = async (picked: FileList | null) => {
    const read = await Promise.all(Array.from(picked ?? []).map(readIntakeFile))
    if (read.length) onChange({ backgroundContext: activity.backgroundContext, backgroundFiles: [...files, ...read.map(({ name, type, text }) => ({ name, type, ...(text ? { text } : {}) }))] })
    if (input.current) input.current.value = ''
  }
  const closeWriting = () => {
    setWriting(false)
    setTitle('')
    setBody('')
  }
  const addText = () => {
    if (!body.trim()) return
    onChange({ backgroundContext: activity.backgroundContext, backgroundFiles: [...files, { name: title.trim() || 'Pasted text', type: 'TXT', text: body.trim() }] })
    closeWriting()
  }
  return (
    <section className="flex flex-col gap-3" aria-label="Background context">
      {/* The same card as the research goal in the Summary: label and Inferred tag on top, the inline editor with its counter, the spelling marks. */}
      <TextCard
        label="Background context"
        tip="What the AI Moderator should know about the study"
        target="background"
        proofreadKey="background"
        value={text}
        max={BACKGROUND_MAX_CHARS}
        min={0}
        withNotes={false}
        // Its labelled lines (Decision, Listen for …) read as bullets with bold labels (Tamy, 2026-12-04).
        labelled
        placeholder="Add background context for the study"
        onChange={(t) => onChange({ backgroundContext: t.trim(), backgroundFiles: activity.backgroundFiles })}
        // The AI wrote it for a study imported from a file (the file has no background): tagged, as the goal and audience are there (Tamy, 2026-12-01).
        tag={(FEATURES.builderInferredTags || activity.importedFrom) && activity.inferred?.includes('background') ? <InferredTag onConfirm={onConfirm} onReject={onReject} /> : null}
        // Ask AI on the label line, where the add button was; Attach is on the Sources line below (Tamy, 2026-12-04).
        askAi={{ id: ASK_AI_TEXT_IDS.background, label: 'background context' }}
        // The documents sit under a "Sources" heading with Attach on its right, a menu to upload files or write a note (Tamy, 2026-12-04).
        footer={
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <p className="text-body-section text-surface-foreground">Sources</p>
              <input ref={input} type="file" multiple hidden accept=".txt,.md,.csv,.docx,.pdf" onChange={(e) => void add(e.target.files)} aria-label="Upload background documents" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="ml-auto">
                    <Paperclip size={16} aria-hidden />
                    Attach
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={4}>
                  <DropdownMenuItem onSelect={() => input.current?.click()}>
                    <span className="flex items-center gap-2">
                      <UploadSimple size={16} aria-hidden /> Upload files
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setWriting(true)}>
                    <span className="flex items-center gap-2">
                      <NotePencil size={16} aria-hidden /> Add note
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {(attached.length > 0 || files.length > 0 || (kept?.length ?? 0) > 0) && (
              <ul className="flex flex-wrap gap-2" aria-label="Uploaded documents">
                {attached.map((f) => (
                  <BackgroundFile key={`attached-${f.name}`} name={f.name} type={f.type} />
                ))}
                {(kept ?? []).map((f) => (
                  <BackgroundFile key={`kept-${f.name}`} name={f.name} type={f.type} text={f.text} onRemove={() => onChange({ attachedFiles: (kept ?? []).filter((x) => x.name !== f.name) })} />
                ))}
                {files.map((f, i) => (
                  <BackgroundFile key={`${f.name}-${i}`} name={f.name} type={f.type} text={f.text} onRemove={() => onChange({ backgroundContext: activity.backgroundContext, backgroundFiles: files.filter((_, j) => j !== i) })} />
                ))}
              </ul>
            )}
          </div>
        }
      />
      <Dialog open={writing} onOpenChange={(open) => (open ? setWriting(true) : closeWriting())}>
        <DialogContent
          className="max-w-150"
          onOpenAutoFocus={(e) => {
            // The text is what the researcher came to write, not the optional title.
            e.preventDefault()
            bodyBox.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>Add note</DialogTitle>
            <DialogDescription>Paste or write what the AI should know. It is kept as a document and read as background for every question.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            <Input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" />
            <Textarea ref={bodyBox} aria-label="Text" value={body} rows={12} maxLength={BACKGROUND_MAX_CHARS} onChange={(e) => setBody(e.target.value)} placeholder="Paste or write the text here" />
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={closeWriting}>
              Cancel
            </Button>
            <Button disabled={!body.trim()} onClick={addText}>
              <Plus size={16} aria-hidden />
              Add note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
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

/** Small outline play button, revealed when its voice is hovered or focused. A span so it can sit inside the select's buttons. */
function PlayButton({ voice, playing, onPlay, inMenu }: { voice: Voice; playing: boolean; onPlay: () => void; inMenu?: boolean }) {
  if (!canSpeak) return null
  // It previews the voice; it must not open the select or choose the option it sits in.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  return (
    <Button asChild variant="outline" size="icon-sm">
      <span
        role="button"
        tabIndex={-1}
        aria-label={`${playing ? 'Stop' : 'Play'} ${voice.name} preview`}
        onPointerDown={stop}
        onPointerUp={stop}
        onClick={(e) => {
          e.stopPropagation()
          onPlay()
        }}
        className={`pointer-events-auto shrink-0 transition-opacity group-hover/voice:opacity-100 ${playing ? 'opacity-100' : 'opacity-0'} ${inMenu ? 'absolute top-1/2 right-2 -translate-y-1/2' : ''}`}
      >
        {playing ? <Stop size={14} weight="fill" aria-hidden /> : <Play size={14} weight="fill" aria-hidden />}
      </span>
    </Button>
  )
}

/**
 * The end date a newly switched-on Set end date starts with (Tamy, 2026-11-30): the same day next month, at the end of that day so the whole day counts. A day the next month does not
 * have (Jan 31) becomes its last day (Feb 28 or 29).
 */
export function monthAhead(from: Date): Date {
  const lastDay = new Date(from.getFullYear(), from.getMonth() + 2, 0).getDate()
  return new Date(from.getFullYear(), from.getMonth() + 1, Math.min(from.getDate(), lastDay), 23, 59, 0, 0)
}
