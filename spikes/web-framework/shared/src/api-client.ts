import { entityListSchema, entitySchema, type Entity, type EntitySummary, type Lang } from './entity.ts'

export class EntityNotFoundError extends Error {
  constructor(id: string) {
    super(`Entity not found: ${id}`)
    this.name = 'EntityNotFoundError'
  }
}

async function getJson(url: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, { headers: { accept: 'application/json' } })
  return { status: res.status, body: await res.json() }
}

/** Fetches one entity and validates the response with the same schema the API validates with. */
export async function fetchEntity(apiBase: string, id: string, lang: Lang): Promise<Entity> {
  const { status, body } = await getJson(`${apiBase}/api/entities/${encodeURIComponent(id)}?lang=${lang}`)
  if (status === 404) throw new EntityNotFoundError(id)
  if (status !== 200) throw new Error(`API responded ${status} for entity ${id}`)
  return entitySchema.parse(body)
}

export async function fetchEntityList(apiBase: string, lang: Lang): Promise<EntitySummary[]> {
  const { status, body } = await getJson(`${apiBase}/api/entities?lang=${lang}`)
  if (status !== 200) throw new Error(`API responded ${status} for the entity list`)
  return entityListSchema.parse(body)
}
