import type { ReactNode } from 'react'
import {
  DEPTHS,
  ENTITY_TYPES,
  UI,
  VIEWS,
  type EntitySummary,
  type EntityType,
  type ExploreState,
  type Lang,
} from '@spike/shared'
import { GraphCanvas } from './GraphCanvas'

/**
 * The explorer screen without any routing: it gets the URL state and a function to change it.
 * This file is identical in both candidates (`measure/check-identical.mjs` verifies it);
 * what differs per framework is where `state` and `update` come from.
 */
export interface ExplorerViewProps {
  lang: Lang
  state: ExploreState
  entities: readonly EntitySummary[]
  update: (patch: Partial<ExploreState>) => void
  /** Renders the framework's own link to an entity page. */
  entityLink: (entity: EntitySummary, children: ReactNode) => ReactNode
}

function toggle(types: readonly EntityType[], type: EntityType): EntityType[] {
  const next = types.includes(type) ? types.filter((t) => t !== type) : [...types, type]
  // Keep the canonical order so that "all types" always equals the default and leaves the URL.
  return ENTITY_TYPES.filter((t) => next.includes(t))
}

export function ExplorerView({ lang, state, entities, update, entityLink }: ExplorerViewProps) {
  const first = entities[0]
  const last = entities[entities.length - 1]
  return (
    <main data-testid="explorer">
      <h1>{UI[lang].explorer}</h1>

      <GraphCanvas {...state} label={UI[lang].canvasMounts} />

      <fieldset>
        <legend>depth</legend>
        {DEPTHS.map((depth) => (
          <button key={depth} data-testid={`depth-${depth}`} aria-pressed={state.depth === depth} onClick={() => update({ depth })}>
            {depth}
          </button>
        ))}
      </fieldset>

      <fieldset>
        <legend>view</legend>
        {VIEWS.map((view) => (
          <button key={view} data-testid={`view-${view}`} aria-pressed={state.view === view} onClick={() => update({ view })}>
            {view}
          </button>
        ))}
      </fieldset>

      <fieldset>
        <legend>types</legend>
        {ENTITY_TYPES.map((type) => (
          <button
            key={type}
            data-testid={`type-${type}`}
            aria-pressed={state.types.includes(type)}
            onClick={() => update({ types: toggle(state.types, type) })}
          >
            {type}
          </button>
        ))}
      </fieldset>

      <fieldset>
        <legend>sel</legend>
        {entities.map((entity) => (
          <button key={entity.id} data-testid={`sel-${entity.id}`} aria-pressed={state.sel === entity.id} onClick={() => update({ sel: entity.id })}>
            {entity.name}
          </button>
        ))}
        <button data-testid="sel-clear" onClick={() => update({ sel: undefined })}>
          ×
        </button>
      </fieldset>

      <fieldset>
        <legend>path</legend>
        {first && last && (
          <button data-testid="path-set" onClick={() => update({ path: [first.id, last.id] })}>
            {first.name} → {last.name}
          </button>
        )}
        <button data-testid="path-clear" onClick={() => update({ path: undefined })}>
          ×
        </button>
      </fieldset>

      <ul>
        {entities.map((entity) => (
          <li key={entity.id}>{entityLink(entity, `${UI[lang].openPage} ${entity.name}`)}</li>
        ))}
      </ul>

      <pre data-testid="state">{JSON.stringify(state)}</pre>
    </main>
  )
}
