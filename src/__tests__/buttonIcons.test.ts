import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === '__tests__' ? [] : e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []))

/** They have a right arrow after the label instead (Tamy, 2026-12-31). */
const EXCEPTIONS = ['Explore <ArrowRight aria-hidden />', 'Watch recordings <ArrowRight aria-hidden />']

/** The labelled buttons of a file, ghost and link ones left out, whose first child is not an icon. */
function withoutIcon(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const found: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'Button') {
      const attr = (name: string) => node.openingElement.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name)?.initializer?.getText() ?? ''
      const first = node.children.find((c) => !(ts.isJsxText(c) && !c.text.trim()) && !(ts.isJsxExpression(c) && !c.expression))
      const icon = first && (ts.isJsxSelfClosingElement(first) || (ts.isJsxExpression(first) && (first.expression!.getText() === 'icon' || /<[A-Z]\w* [^>]*aria-hidden/.test(first.getText()))))
      if (!/^"(ghost|link)"$/.test(attr('variant')) && !attr('size').includes('icon') && !icon && !EXCEPTIONS.includes(node.children.map((c) => c.getText()).join('').trim())) found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

it('gives every labelled button that is not a ghost or a link an icon at its left (Tamy, 2026-12-31)', () => {
  expect(files('src').flatMap(withoutIcon)).toEqual([])
})
