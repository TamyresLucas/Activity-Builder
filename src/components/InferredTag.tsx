import { Badge } from '@discuss-ds/ui'

/** Marks a setting the AI chose from its own understanding rather than because the researcher asked for it. */
export function InferredTag() {
  return <Badge type="secondary">Inferred</Badge>
}
