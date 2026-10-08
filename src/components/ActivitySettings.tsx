import { useState } from 'react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  RadioGroup,
  RadioGroupFieldItem,
} from '@discuss-ds/ui'
import { Gear } from '@phosphor-icons/react'
import { RESEARCH_METHOD_LABELS, type Activity, type ResearchMethod } from '../types'

interface Props {
  activity: Activity
  onRename: (updates: { name?: string; projectName?: string; method?: ResearchMethod }) => void
}

/** The Settings button and its dialog (project and activity names). */
export function ActivitySettings({ activity, onRename }: Props) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(activity.name)
  const [project, setProject] = useState(activity.projectName)
  const [method, setMethod] = useState(activity.method)

  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setName(activity.name)
          setProject(activity.projectName)
          setMethod(activity.method)
          setOpen(true)
        }}
      >
        <Gear size={16} /> Settings
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Activity settings</DialogTitle>
            <DialogDescription>Names are only visible to your team.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Input label="Project" value={project} onChange={(e) => setProject(e.target.value)} />
            <Input label="Activity name" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-surface-foreground">Research method</span>
              <RadioGroup aria-label="Research method" value={method} onValueChange={(v) => setMethod(v as ResearchMethod)}>
                {(Object.keys(RESEARCH_METHOD_LABELS) as ResearchMethod[]).map((m) => (
                  <RadioGroupFieldItem key={m} value={m} label={RESEARCH_METHOD_LABELS[m]} />
                ))}
              </RadioGroup>
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button onClick={() => onRename({ name: name.trim() || activity.name, projectName: project.trim() || activity.projectName, method })}>
                Save
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
