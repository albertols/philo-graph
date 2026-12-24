import { z } from 'zod'
import { DEPTHS, ENTITY_TYPES, entityIdSchema, entityTypeSchema, type EntityType } from './entity.ts'

// <url-state part="schema, shared by both candidates">
export const VIEWS = ['network', 'timeline'] as const

/** Default values. A key whose value equals its default is left out of the URL. */
export const EXPLORE_DEFAULTS = {
  depth: 'intro',
  types: [...ENTITY_TYPES],
  view: 'network',
} satisfies { depth: (typeof DEPTHS)[number]; types: EntityType[]; view: (typeof VIEWS)[number] }

/** Dedupes and puts the set in canonical order, so that equal sets serialize equally. */
function canonicalTypes(types: readonly EntityType[]): EntityType[] {
  return ENTITY_TYPES.filter((t) => types.includes(t))
}

/**
 * The explorer's URL state. Every key falls back (`catch`) instead of failing:
 * a shared link with one bad value still opens.
 * `types` accepts one value or a list, because `types=thinker` and `types=thinker,work` are both valid URLs.
 */
export const exploreStateSchema = z.object({
  sel: entityIdSchema.optional().catch(undefined),
  depth: z.enum(DEPTHS).default(EXPLORE_DEFAULTS.depth).catch(EXPLORE_DEFAULTS.depth),
  types: z
    .union([entityTypeSchema.transform((t) => [t]), z.array(entityTypeSchema)])
    .transform(canonicalTypes)
    .default(EXPLORE_DEFAULTS.types)
    .catch(EXPLORE_DEFAULTS.types),
  path: z.tuple([entityIdSchema, entityIdSchema]).optional().catch(undefined),
  view: z.enum(VIEWS).default(EXPLORE_DEFAULTS.view).catch(EXPLORE_DEFAULTS.view),
})

/** What the app reads: defaults applied. */
export type ExploreState = z.output<typeof exploreStateSchema>
/** What a link may pass: every key optional. */
export type ExploreStateInput = z.input<typeof exploreStateSchema>
// </url-state>
