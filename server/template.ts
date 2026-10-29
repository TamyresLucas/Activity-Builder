/**
 * The small Mustache subset the prompts use, so the same text can live in the code and in Braintrust (whose prompts are Mustache): `{{{name}}}` inserts a value
 * as it is, `{{#name}}…{{/name}}` keeps its text when the value is set (true, a non-empty string or list), `{{^name}}…{{/name}}` when it is not. A tag alone on a
 * line takes the line with it. Braintrust escapes quotes in `{{name}}`, so the prompts pushed there only use the triple braces.
 */

export type Vars = Record<string, unknown>

const truthy = (v: unknown) => (Array.isArray(v) ? v.length > 0 : !!v)

/** `keepUnknown` leaves the tags of values that are not given as they are (to write a template with only some values filled in). */
export function render(template: string, vars: Vars, keepUnknown = false): string {
  // A section tag alone on a line is dropped with its line, so a section does not leave a blank one.
  let text = template.replace(/^[ \t]*(\{\{[#^/][^{}]+\}\})[ \t]*\r?\n/gm, '$1')
  // Sections, innermost first (a section may hold others).
  const section = /\{\{([#^])([\w.-]+)\}\}((?:(?!\{\{[#^][\w.-]+\}\})[\s\S])*?)\{\{\/\2\}\}/
  for (let m = section.exec(text); m; m = section.exec(text)) {
    const [whole, kind, name, body] = m
    if (keepUnknown && !(name in vars)) {
      // Keep this section for now, with a marker so the search moves on; the markers are put back below.
      text = text.replace(whole, `\u0001${kind}${name}\u0002${body}\u0001/${name}\u0002`)
      continue
    }
    const keep = kind === '#' ? truthy(vars[name]) : !truthy(vars[name])
    text = text.replace(whole, keep ? body : '')
  }
  text = text.replace(/\u0001([^\u0002]*)\u0002/g, '{{$1}}')
  return text.replace(/\{\{\{?([\w.-]+)\}?\}\}/g, (tag, name: string) => {
    if (!(name in vars)) return keepUnknown ? tag : ''
    const v = vars[name]
    return Array.isArray(v) ? v.join(', ') : v == null || v === false ? '' : String(v)
  })
}

/** The names of the values a template takes (sections and plain tags). */
export const varsOf = (template: string): string[] => [...new Set([...template.matchAll(/\{\{[#^/]?\{?([\w.-]+)\}?\}\}/g)].map((m) => m[1]))]
