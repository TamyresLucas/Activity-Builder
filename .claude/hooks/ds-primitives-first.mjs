#!/usr/bin/env node
// PreToolUse hook (Write|Edit|MultiEdit): reminds Claude to use @discuss-ds/ui primitives first
// when it creates a new .tsx file under src/ or writes a hand-styled <button>/<input>/<select>/<textarea>.
// Adds context only: never blocks the edit, never sets a permission decision. Any error → silent exit 0.
// Procedure: docs/architecture/ui-layout.md, "Building UI from a reference: design-system primitives first".
import fs from 'node:fs';
import path from 'node:path';

try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  const ti = input.tool_input ?? {};
  const file = ti.file_path ?? '';
  const root = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const rel = path.relative(root, path.resolve(root, file));

  if (!/^src\/.*\.tsx$/.test(rel) || /\.(test|stories)\.tsx$/.test(rel)) process.exit(0);

  const text = [ti.content, ti.new_string, ...(ti.edits ?? []).map((e) => e.new_string)].filter(Boolean).join('\n');
  const isNew = input.tool_name === 'Write' && !fs.existsSync(path.resolve(root, file));
  const handRolled = [...new Set([...text.matchAll(/<(button|input|select|textarea)\b[^>]*\bclassName=/g)].map((m) => m[1]))];
  if (!isNew && handRolled.length === 0) process.exit(0);

  // Design-system components, top-level names only (DialogBody etc. folded under Dialog).
  let names = [];
  try {
    const dts = fs.readFileSync(path.join(root, 'node_modules/@discuss-ds/ui/dist/index.d.ts'), 'utf8');
    const list = dts.match(/export\s*\{([^}]*)\}\s*;?\s*$/m)?.[1] ?? '';
    const all = list.split(',').map((s) => s.trim()).filter((s) => /^[A-Z]\w*$/.test(s) && !s.endsWith('Props') && !s.endsWith('Context'));
    names = all.filter((n) => !all.some((p) => p !== n && n.startsWith(p) && /^[A-Z]/.test(n.slice(p.length))));
  } catch {}

  const why = [
    isNew && `you are creating a new component file (${rel})`,
    handRolled.length && `the code has hand-styled ${handRolled.map((t) => `<${t}>`).join(', ')}`,
  ].filter(Boolean).join(' and ');

  const context = [
    `Design system primitives first: ${why}.`,
    'Before building, map each UI element (also from any reference screenshot of another product) to a @discuss-ds/ui export or variant and compose from those with layout classes only.',
    'Do not hand-style <button>/<input>/<select>/<textarea> or put visual classes (colour, border, radius, type, height, padding) on design-system components to copy another look.',
    'A genuinely new generic element goes through the /ds-change proposal check instead of being built in the app; a product-specific recipe says why it stays local in its doc comment.',
    names.length ? `@discuss-ds/ui components: ${names.join(', ')}.` : '',
    'Procedure: docs/architecture/ui-layout.md, "Building UI from a reference: design-system primitives first".',
  ].filter(Boolean).join(' ');

  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: context } }));
} catch {
  // never get in the way of an edit
}
process.exit(0);
