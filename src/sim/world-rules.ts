// Composable world rules (pure sim): map-specific active rules such as the Night Shift gravity tide.
import { WORLD_RULES } from './config';

export type GravityTidePole = 'heavy' | 'floaty';
export type WorldAction = { readonly type: 'toggleTide' };

export interface GravityTideRuleDef {
  readonly kind: 'gravityTide';
  readonly heavyScale?: number;
  readonly floatyScale?: number;
  readonly cooldownMs?: number;
  readonly initialPole?: GravityTidePole;
}

export type WorldRuleDef = GravityTideRuleDef;

export interface WorldRuleContext {
  readonly now: number;
  readonly baseGravityScale: number;
  readonly garyX: number;
  readonly garyY: number;
}

export interface WorldRuleInstance {
  readonly id: string;
  onTick?(ctx: WorldRuleContext): void;
  onWorldAction?(ctx: WorldRuleContext, action: WorldAction): boolean;
  getGravityMultiplier?(ctx: WorldRuleContext): number | null;
  getStateSnapshot?(): Readonly<Record<string, unknown>>;
  reset?(): void;
}

export interface GravityTideRuleInstance extends WorldRuleInstance {
  readonly kind: 'gravityTide';
  readonly pole: GravityTidePole;
  readonly cooldownUntil: number;
  readonly overrideScale: number | null;
  readonly overrideUntil: number;
  setTemporaryOverride(scale: number, untilMs: number): void;
  onWorldAction(ctx: WorldRuleContext, action: WorldAction): boolean;
  getGravityMultiplier(ctx: WorldRuleContext): number;
  getStateSnapshot(): Readonly<Record<string, unknown>>;
  reset(): void;
}

export function createGravityTideRule(def: Partial<GravityTideRuleDef> = {}): GravityTideRuleInstance {
  const initialPole: GravityTidePole = def.initialPole ?? 'heavy';
  let pole: GravityTidePole = initialPole;
  let cooldownUntil = 0;
  let overrideScale: number | null = null;
  let overrideUntil = 0;

  // Read tuning at use time so ?tune changes apply live during development.
  const heavyScale = () => {
    const raw = def.heavyScale ?? WORLD_RULES.gravityTide.heavyScale;
    return Number.isFinite(raw) && raw >= 0 ? raw : WORLD_RULES.gravityTide.heavyScale;
  };
  const floatyScale = () => {
    const raw = def.floatyScale ?? WORLD_RULES.gravityTide.floatyScale;
    return Number.isFinite(raw) && raw >= 0 ? raw : WORLD_RULES.gravityTide.floatyScale;
  };
  const cooldownMs = () => {
    const raw = def.cooldownMs ?? WORLD_RULES.gravityTide.cooldownMs;
    return Number.isFinite(raw) ? Math.max(0, raw) : WORLD_RULES.gravityTide.cooldownMs;
  };

  return {
    id: 'gravity-tide',
    kind: 'gravityTide',
    get pole() {
      return pole;
    },
    get cooldownUntil() {
      return cooldownUntil;
    },
    get overrideScale() {
      return overrideScale;
    },
    get overrideUntil() {
      return overrideUntil;
    },
    setTemporaryOverride(scale: number, untilMs: number) {
      if (!Number.isFinite(scale) || scale < 0 || !Number.isFinite(untilMs)) return;
      overrideScale = scale;
      overrideUntil = untilMs;
    },
    onTick(ctx) {
      if (overrideScale !== null && ctx.now >= overrideUntil) {
        overrideScale = null;
        overrideUntil = 0;
      }
    },
    onWorldAction(ctx, action) {
      if (action.type !== 'toggleTide') return false;
      if (ctx.now < cooldownUntil) return false;
      pole = pole === 'heavy' ? 'floaty' : 'heavy';
      cooldownUntil = ctx.now + cooldownMs();
      return true;
    },
    getGravityMultiplier(ctx) {
      if (overrideScale !== null && ctx.now < overrideUntil) return overrideScale;
      return pole === 'heavy' ? heavyScale() : floatyScale();
    },
    getStateSnapshot() {
      return {
        kind: 'gravityTide',
        pole,
        cooldownUntil,
        overrideScale,
        overrideUntil,
      };
    },
    reset() {
      pole = initialPole;
      cooldownUntil = 0;
      overrideScale = null;
      overrideUntil = 0;
    },
  };
}

export function instantiateWorldRules(defs: readonly WorldRuleDef[] = []): WorldRuleInstance[] {
  return defs.map((def) => {
    switch (def.kind) {
      case 'gravityTide':
        return createGravityTideRule(def);
    }
  });
}
