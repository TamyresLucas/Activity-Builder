import { useLayoutEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  Badge,
  Button,
  DataTable,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  EditableTag,
  Pagination,
  SearchBar,
  type DataTableColumnDef,
} from '@discuss-ds/ui'
import { SlidersHorizontal } from '@phosphor-icons/react'
import { COVERING, useCovering } from './useCovering'

export interface SessionFilter<T> {
  label: string
  options: string[]
  /** The options a session matches. */
  of: (row: T) => string[]
}

/** Rows on one page: few, so an open table doesn't push the rest of the Overview far down. */
const PAGE_SIZE = 5

const TABLE = [
  '[&_td]:h-14 [&_td]:whitespace-nowrap [&_td]:px-2.5 [&_td]:py-0 [&_th]:h-12 [&_th]:whitespace-nowrap [&_th]:px-2.5 [&_th]:py-0',
  // As in the studies' table: a title that sorts turns accent on hover, and only the column in use shows its caret.
  '[&_th[aria-sort]]:transition-colors [&_th[aria-sort]]:hover:text-accent-foreground [&_th[aria-sort=none]_svg]:hidden',
  // The row menu's column stays at the right edge when the table scrolls sideways, in its row's own colour (stripe, hover). It is clipped 1px short of the row's lines: it
  // would hide half of each one there, and the rest would look bolder (Tamy, 2026-12-24).
  '[&_tr>td:last-child:not(:first-child)]:text-right [&_td:last-child]:px-1.5 [&_th:last-child]:w-14 [&_th:last-child]:px-1.5',
  '[&_td:last-child]:sticky [&_td:last-child]:-right-0.5 [&_td:last-child]:z-10 [&_td:last-child]:bg-inherit [&_td:last-child]:[clip-path:inset(1px_0)]',
  // Its title stays with it, in the header's colour. Both go 2px past the edge: at a page zoom other than 100%, a sliver of the column under them showed there.
  '[&_th:last-child]:sticky [&_th:last-child]:-right-0.5 [&_th:last-child]:z-10',
].join(' ')

/**
 * Whether the sessions show as cards: when the Overview's studies do (Tamy, 2026-12-24), so below 1024px and once the page's card is narrower than the studies' table
 * (`lg:` and `@min-[52.875rem]:` in ProjectOverview.tsx; change them together). Measured rather than hidden with CSS, so there is one search field and one Filters menu.
 */
function useCards(always: boolean) {
  const wrapper = useRef<HTMLDivElement>(null)
  const [narrow, setCards] = useState(false)
  useLayoutEffect(() => {
    const el = wrapper.current
    if (!el) return
    const wide = window.matchMedia('(min-width: 1024px)')
    // 846px for the studies' table, plus the 8px more this one has, being nearer the card's borders: both change together.
    const update = () => setCards(!wide.matches && el.clientWidth < 854)
    update()
    wide.addEventListener('change', update)
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      wide.removeEventListener('change', update)
      observer.disconnect()
    }
  }, [])
  return { wrapper, cards: always || narrow }
}

/** The toolbar's search takes the room the Filters button leaves; the button stays beside it when filter tags show under it. */
const TOOLBAR = 'rounded-md [&>div:first-child]:items-start [&>div:first-child>div:first-child]:min-w-0 [&>div:first-child>div:first-child]:grow'

interface SessionTableProps<T extends { id: string }> {
  label: string
  /** What a row is, in the singular: "interview". */
  noun: string
  /** Newest first: the cards' order, as they have no titles to sort by. */
  rows: T[]
  /** Newest first until another title is clicked, so one column's id is `date`. Cells are components kept outside the render, or a row's menu would close on every change. Without columns, the sessions are cards at every width, one under the other. */
  columns?: DataTableColumnDef<T>[]
  filters: SessionFilter<T>[]
  /** The words the search looks through. */
  searchText: (row: T) => string
  /** The search field's placeholder: what it looks through. */
  searchHint: string
  /** A session as a card: on narrow screens, or at every width without columns. */
  card: ComponentType<{ row: { original: T } }>
}

/**
 * A table of past sessions with its search, filters, sorting and pages (Tamy, 2026-12-24), in the platform's Respondents table style: the design system's
 * `DataTable` as a card, with the search and a Filters menu in its toolbar (small, as every field and button in a card table; Tamy, 2026-12-24), a tag for each filter in use, an oat header and striped rows. A session shows when it matches one option of every filter in use.
 * Where the studies are cards, so are the sessions, with the same search, filters and pages.
 */
export function SessionTable<T extends { id: string }>({ label, noun, rows, columns, filters, searchText, searchHint, card: SessionCard }: SessionTableProps<T>) {
  const [query, setQuery] = useState('')
  /** The options in use, by filter. */
  const [chosen, setChosen] = useState<Record<string, string[]>>({})
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: PAGE_SIZE })
  const filtersButton = useRef<HTMLButtonElement>(null)
  const { wrapper, cards } = useCards(!columns)
  const { viewport, covering } = useCovering(cards)

  const inUse = filters.flatMap((f) => (chosen[f.label] ?? []).map((option) => ({ filter: f.label, option })))
  const toFirstPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }))
  const toggle = (filter: string, option: string, on: boolean) => {
    toFirstPage()
    setChosen((all) => ({ ...all, [filter]: on ? [...(all[filter] ?? []), option] : (all[filter] ?? []).filter((o) => o !== option) }))
  }

  const words = query.trim().toLowerCase()
  // The table goes back to its first page when its data changes, so the data changes only when other sessions match (not on a rename).
  const ids = rows
    .filter((row) => searchText(row).toLowerCase().includes(words))
    .filter((row) => filters.every((f) => !chosen[f.label]?.length || f.of(row).some((o) => chosen[f.label].includes(o))))
    .map((row) => row.id)
    .join(' ')
  const data = useMemo(() => {
    const shown = new Set(ids.split(' '))
    return rows.filter((row) => shown.has(row.id))
  }, [rows, ids])
  const first = pagination.pageIndex * PAGE_SIZE + 1

  const emptyState = `No ${noun}s match your search or filters.`
  const count = data.length > PAGE_SIZE ? `${first}–${Math.min(first + PAGE_SIZE - 1, data.length)} of ${data.length} ${noun}s` : `${data.length} ${noun}${data.length === 1 ? '' : 's'}`

  const search = (
    <div className="flex min-w-0 grow flex-col gap-2">
      <SearchBar size="sm" aria-label={`Search past ${noun}s`} placeholder={searchHint} value={query} onChange={(e) => { toFirstPage(); setQuery(e.target.value) }} className="sm:max-w-72" />
      {inUse.length > 0 && (
        <div role="group" aria-label="Filters in use" className="flex flex-wrap items-center gap-2">
          {inUse.map(({ filter, option }) => (
            <EditableTag
              key={`${filter} ${option}`}
              type="editable"
              // The tag goes with its button, so focus moves to the menu it came from.
              onRemove={() => {
                toggle(filter, option, false)
                filtersButton.current?.focus()
              }}
            >
              {`${filter}: ${option}`}
            </EditableTag>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              toFirstPage()
              setChosen({})
              filtersButton.current?.focus()
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
    </div>
  )
  const filtersMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={filtersButton} variant="outline" size="sm">
          <SlidersHorizontal aria-hidden /> Filters
          {inUse.length > 0 && <Badge type="count" aria-label={`${inUse.length} in use`}>{inUse.length}</Badge>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {filters.map((f) => (
          <DropdownMenuGroup key={f.label} aria-label={f.label}>
            <DropdownMenuLabel>{f.label}</DropdownMenuLabel>
            {f.options.map((option) => (
              <DropdownMenuCheckboxItem
                key={option}
                checked={chosen[f.label]?.includes(option) ?? false}
                // Stays open, so more than one can be picked.
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={(on) => toggle(f.label, option, on === true)}
              >
                {option}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <div ref={wrapper} className="@container min-w-0">
      {cards || !columns ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2">
            {search}
            {filtersMenu}
          </div>
          <ul className={columns ? 'grid gap-3 @min-[34rem]:grid-cols-2' : 'flex flex-col gap-2'} aria-label={label}>
            {data.slice(first - 1, first - 1 + PAGE_SIZE).map((row) => (
              <li key={row.id} className="flex">
                <SessionCard row={{ original: row }} />
              </li>
            ))}
          </ul>
          {data.length === 0 && <p className="py-6 text-center text-body-small text-secondary-muted-foreground">{emptyState}</p>}
          <div className="flex items-center justify-between gap-2">
            <span className="text-body-small text-secondary-muted-foreground" aria-live="polite">{count}</span>
            {data.length > PAGE_SIZE && (
              <Pagination page={pagination.pageIndex + 1} pageCount={Math.ceil(data.length / PAGE_SIZE)} onPageChange={(page) => setPagination((p) => ({ ...p, pageIndex: page - 1 }))} />
            )}
          </div>
        </div>
      ) : (
        <DataTable
          aria-label={label}
          variant="card"
          headerTone="oat"
          className={covering ? `${TABLE} ${COVERING}` : TABLE}
          containerRef={viewport}
          wrapperClassName={TOOLBAR}
          columns={columns}
          data={data}
          getRowId={(row) => row.id}
          striped
          enableSorting
          initialState={{ sorting: [{ id: 'date', desc: true }] }}
          pageSize={PAGE_SIZE}
          pagination={pagination}
          onPaginationChange={setPagination}
          emptyState={emptyState}
          footerContent={count}
          toolbar={search}
          toolbarActions={filtersMenu}
        />
      )}
    </div>
  )
}
