import { z } from 'zod'

export const LANGS = ['en', 'es', 'fr'] as const
export const langSchema = z.enum(LANGS)
export type Lang = z.infer<typeof langSchema>
export const DEFAULT_LANG: Lang = 'en'

export function isLang(value: unknown): value is Lang {
  return langSchema.safeParse(value).success
}

export const ENTITY_TYPES = ['thinker', 'concept', 'school', 'work'] as const
export const entityTypeSchema = z.enum(ENTITY_TYPES)
export type EntityType = z.infer<typeof entityTypeSchema>

export const DEPTHS = ['intro', 'medium', 'deep'] as const
export const depthSchema = z.enum(DEPTHS)
export type Depth = z.infer<typeof depthSchema>

/** Entity ids and slugs: lower-case words joined by hyphens. No commas, so ids are safe in comma lists. */
export const entityIdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)

const depthTextSchema = z.object({
  intro: z.string().min(1),
  medium: z.string().min(1),
  deep: z.string().min(1),
})

/** One entity as stored: language-independent fields plus one block per language. */
export const entityRecordSchema = z.object({
  id: entityIdSchema,
  type: entityTypeSchema,
  slug: entityIdSchema,
  lifespan: z.string(),
  i18n: z.record(langSchema, z.object({ name: z.string().min(1), text: depthTextSchema })),
})
export type EntityRecord = z.infer<typeof entityRecordSchema>
export const entityRecordListSchema = z.array(entityRecordSchema)

/** One entity in one language: the shape of `GET /api/entities/:id?lang=`. */
export const entitySchema = z.object({
  id: entityIdSchema,
  type: entityTypeSchema,
  slug: entityIdSchema,
  lang: langSchema,
  name: z.string().min(1),
  lifespan: z.string(),
  text: depthTextSchema,
})
export type Entity = z.infer<typeof entitySchema>

/** The shape of `GET /api/entities?lang=`. */
export const entitySummarySchema = entitySchema.pick({ id: true, type: true, slug: true, lang: true, name: true })
export const entityListSchema = z.array(entitySummarySchema)
export type EntitySummary = z.infer<typeof entitySummarySchema>

export function localize(record: EntityRecord, lang: Lang): Entity {
  const block = record.i18n[lang]
  return entitySchema.parse({
    id: record.id,
    type: record.type,
    slug: record.slug,
    lang,
    lifespan: record.lifespan,
    name: block.name,
    text: block.text,
  })
}
