import type { WebGLRenderer } from 'three';
import type { CinematicDefinition } from './types';

export function productionShowcase(gl: WebGLRenderer): CinematicDefinition {
  const shots = [
    'Coffee break',
    'Janet',
    'Reception',
    'Compliance',
    'Solar relations',
    'Mailroom',
    'Gary • reactions',
    'Gary • hands',
    'Gary • movement',
    'Blanket',
    'Office • shifts',
    'Office • angles',
  ];
  const starts = [0, 13, 43, 57, 75, 93, 107, 123, 135, 151, 160, 178, 194];
  let build: typeof import('../render/story/showcase').showcase;
  return {
    id: 'DEV',
    title: 'Production showcase',
    duration: starts[shots.length],
    chapters: shots.map((name, i) => ({ name, id: 'studio-' + i, start: starts[i], end: starts[i + 1] })),
    cues: [],
    musicEnd: 0,
    audioOffset: () => null,
    caption: () => '',
    async prepare(ctx) {
      if (!ctx.isPreview) throw new Error('Preview only');
      build = (await import('../render/story/showcase')).showcase;
    },
    createScene: (ctx) => build(gl, ctx),
  };
}
