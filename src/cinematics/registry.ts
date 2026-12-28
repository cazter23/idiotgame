import type { CinematicContext, CinematicDefinition, CinematicId } from './types';

/** Lightweight catalogue entry exposed before a cinematic's module is dynamically imported. */
export interface CinematicMeta {
  readonly id: CinematicId;
  readonly title: string;
  readonly duration: number;
}

export type CinematicLoader = () => Promise<CinematicDefinition<CinematicContext>>;

/**
 * Central catalogue of implemented cinematics keyed by stable ID.
 * Supports both eager definitions (tests/custom fixtures) and lazy dynamic-import loaders so
 * chapter modules stay out of the initial boot bundle until prepared or replayed.
 */
export class CinematicRegistry {
  private readonly entries = new Map<CinematicId, CinematicMeta>();
  private readonly defs = new Map<CinematicId, CinematicDefinition<CinematicContext>>();
  private readonly loaders = new Map<CinematicId, CinematicLoader>();
  private readonly pending = new Map<CinematicId, Promise<CinematicDefinition<CinematicContext> | undefined>>();

  register<TContext extends CinematicContext>(def: CinematicDefinition<TContext>): void {
    const typed = def as unknown as CinematicDefinition<CinematicContext>;
    this.entries.set(def.id, { id: def.id, title: def.title, duration: def.duration });
    this.defs.set(def.id, typed);
    this.loaders.delete(def.id);
    this.pending.delete(def.id);
  }

  registerLazy(meta: CinematicMeta, load: CinematicLoader): void {
    this.entries.set(meta.id, meta);
    this.defs.delete(meta.id);
    this.pending.delete(meta.id);
    this.loaders.set(meta.id, load);
  }

  has(id: CinematicId): boolean {
    return this.entries.has(id);
  }

  get(id: CinematicId): CinematicDefinition<CinematicContext> | undefined {
    return this.defs.get(id);
  }

  getMeta(id: CinematicId): CinematicMeta | undefined {
    return this.entries.get(id);
  }

  async resolve(id: CinematicId): Promise<CinematicDefinition<CinematicContext> | undefined> {
    const existing = this.defs.get(id);
    if (existing) return existing;
    const inflight = this.pending.get(id);
    if (inflight) return inflight;
    const loader = this.loaders.get(id);
    if (!loader) return undefined;
    const promise = loader()
      .then((def) => {
        if (!this.entries.has(id)) return undefined;
        this.defs.set(id, def);
        this.entries.set(id, { id: def.id, title: def.title, duration: def.duration });
        this.loaders.delete(id);
        return def;
      })
      .finally(() => {
        this.pending.delete(id);
      });
    this.pending.set(id, promise);
    return promise;
  }

  list(): readonly CinematicDefinition<CinematicContext>[] {
    return Array.from(this.defs.values());
  }

  listMeta(): readonly CinematicMeta[] {
    return Array.from(this.entries.values());
  }

  ids(): readonly CinematicId[] {
    return Array.from(this.entries.keys());
  }

  unregister(id: CinematicId): boolean {
    this.defs.delete(id);
    this.loaders.delete(id);
    this.pending.delete(id);
    return this.entries.delete(id);
  }
}
