import * as T from 'three';
import { Kit, group, cream, red } from './kit';
import { STORY_CASE_IDS } from '../../sim/story-state';

// At a fixed depth inside the lens, out of the stunt performers' path.
export function snapshots(
  k: Kit,
  camera: T.PerspectiveCamera,
  getSummitPhoto: (id: string) => Promise<Blob | undefined>,
) {
  let disposed = false;
  k.release.push(() => {
    disposed = true;
  });
  const cards = STORY_CASE_IDS.map((id, i) => {
    const card = group(camera, 0.728, i === 5 ? -0.335 : 0.357, -2);
    card.scale.setScalar(0.34);
    card.visible = false;
    void getSummitPhoto(id)
      .then(async (blob) => {
        if (!blob || disposed) return;
        const image = await createImageBitmap(blob);
        if (disposed) {
          image.close();
          return;
        }
        k.box(card, cream, 0, 0, 0, 1.21, 0.845, 0.025);
        k.print(card, id, 0, 0.049, 0.016, 1.118, 0.63, (c) => c.drawImage(image, 0, 0, 100, 100));
        image.close();
        k.text(card, '★  FIRST CLEAR   /   0' + (i + 1), 0, -0.344, 0.018, 0.87, 0.082, '#573844');
        k.oval(card, red, 0, 0.387, 0.046, 0.093);
      })
      .catch(() => {
        /* Local storage and decoding are optional. */
      });
    return card;
  });
  return (shot: number, t: number) =>
    cards.forEach((c, i) => {
      c.visible = shot === i;
      c.rotation.z = (i % 2 ? 1 : -1) * (0.089 + 0.09 * Math.exp(-6 * t));
    });
}
