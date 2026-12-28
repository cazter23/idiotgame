import type { CinematicContext, CinematicDefinition, CinematicId } from './types';

/**
 * Central catalogue of implemented cinematics keyed by stable ID.
 * Future films (001A–006B) register here and automatically appear in the Sky Console preview list.
 */
export class CinematicRegistry {
  private readonly defs = new Map<CinematicId, CinematicDefinition<CinematicContext>>();

  register<TContext extends CinematicContext>(def: CinematicDefinition<TContext>): void {
    this.defs.set(def.id, def as unknown as CinematicDefinition<CinematicContext>);
  }

  has(id: CinematicId): boolean {
    return this.defs.has(id);
  }

  get(id: CinematicId): CinematicDefinition<CinematicContext> | undefined {
    return this.defs.get(id);
  }

  list(): readonly CinematicDefinition<CinematicContext>[] {
    return Array.from(this.defs.values());
  }

  ids(): readonly CinematicId[] {
    return Array.from(this.defs.keys());
  }

  unregister(id: CinematicId): boolean {
    return this.defs.delete(id);
  }
}
