import * as THREE from 'three';
import { buildCloudCity, buildDecks, campusTraffic } from './audacity/campus';
import { Studio } from './audacity/studio';
import { splitPolylineAtIce } from '../sim/terrain';
import type { AudacityRun } from '../sim/audacity';
import type { Sim } from '../sim/sim';
import { buildPearlyGates, updateGates, type GatesState } from './audacity/gates-view';
import {
  buildAuditor,
  buildReturnVoids,
  updateAuditor,
  updateReturnVoids,
  updateVoidCoin,
  type AuditorState,
  type ReturnVoidsState,
} from './audacity/auditor-view';
import { buildNervousSun, updateFinale, type FinaleState } from './audacity/finale-view';
import { buildArchiveSpire, updateArchiveSpire, type SpireState } from './audacity/spire-view';
import { buildGravityOffice, updateGravityOffice, type OfficeState } from './audacity/office-view';
import { buildDebrisPool, buildRequisitionDesks, updateDebris, updateDesks, type PropsState } from './audacity/props-view';
import { buildWalkway, updateWalkway, type WalkwayState } from './audacity/walkway-view';
import type { AudacityBuildContext } from './audacity/view-kit';

/**
 * Dedicated 3D toon view for Mt. Audacity (CASE #006, Finale):
 * - Act 1: Moving queue walkway + VIP velvet runner, outlined cardboard cutouts, Pearly Gates crusher jaws
 * - Rival: Sculpted ink-outlined Heaven HR Auditor with feathered wings, VOID stamp hand, ground reticle & ON BREAK sign
 * - Act 2: Archive Spire stacks, pneumatic tubes, drawers and pinball hardware
 * - Act 3: Panoramic celestial curtain-wall Gravity Office, caged Klaxon strobes, mounted sprinkler pipes, outlined furniture
 * - Act 4: Ink-outlined Nervous Sun boss with swirling wind cues, peeking Shyness Cloud, and dotted bridge anchors
 * - Open Return-to-Sender voids above the cloud city
 */
export class AudacityView {
  private readonly root = new THREE.Group();
  private built = false;
  private releases: (() => void)[] = [];
  private traffic?: ReturnType<typeof campusTraffic>;
  private walkway?: WalkwayState;
  private gates?: GatesState;
  private auditor?: AuditorState;
  private finale?: FinaleState;
  private voids?: ReturnVoidsState;
  private spire?: SpireState;
  private office?: OfficeState;
  private props?: PropsState;

  // Custom shader materials & textures to dispose cleanly on teardown
  private ownedMaterials: THREE.Material[] = [];
  private ownedTextures: THREE.Texture[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.visible = false;
    this.scene.add(this.root);
  }

  private studio(root = this.root) {
    return new Studio(root, (...fns) => this.releases.push(...fns));
  }

  private clear(): void {
    this.traffic = undefined;
    this.walkway = undefined;
    this.gates = undefined;
    this.auditor = undefined;
    this.finale = undefined;
    this.voids = undefined;
    this.spire = undefined;
    this.office = undefined;
    this.props = undefined;
    for (const release of this.releases) release();
    this.releases = [];
    while (this.root.children.length > 0) this.root.remove(this.root.children[0]);
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials = [];
    for (const tx of this.ownedTextures) tx.dispose();
    this.ownedTextures = [];
    this.built = false;
  }

  private build(run: AudacityRun, sim: Sim): void {
    this.clear();
    this.built = true;

    // Build the cloud city & floating marble decks lazily with AudacityView (same extended polyline as world-terrain).
    const path = sim.level.surface.slice(1, -1);
    const pts = splitPolylineAtIce(
      [
        { x: path[0].x - 1500, y: path[0].y },
        ...path,
        { x: path[path.length - 1].x + 1500, y: path[path.length - 1].y },
      ],
      sim.level.iceZones ?? [],
    );
    const campusStudio = this.studio();
    buildCloudCity(campusStudio);
    buildDecks(campusStudio, pts);

    const ctx: AudacityBuildContext = {
      root: this.root,
      studio: (root?: THREE.Group) => this.studio(root),
      ownMaterial: (mat: THREE.Material) => this.ownedMaterials.push(mat),
      ownTexture: (tex: THREE.Texture) => this.ownedTextures.push(tex),
    };
    this.traffic = campusTraffic(this.studio());
    this.walkway = buildWalkway(ctx);
    this.gates = buildPearlyGates(ctx);
    this.auditor = buildAuditor(ctx);
    this.spire = buildArchiveSpire(ctx);
    this.office = buildGravityOffice(ctx, run);
    this.finale = buildNervousSun(ctx);
    this.voids = buildReturnVoids(ctx, sim);
    this.props = {
      deskRings: buildRequisitionDesks(ctx),
      debrisMeshes: buildDebrisPool(ctx),
    };
  }

  update(sim: Sim, title = false, reducedMotion = false, holdPorch = false): void {
    const run = sim.audacity;
    if (!run || title) {
      if (this.built && !run) this.clear();
      this.root.visible = false;
      return;
    }
    if (!this.built) this.build(run, sim);
    this.root.visible = true;
    const t = sim.now * 0.001;
    const ambient = reducedMotion ? 0 : t;
    this.traffic?.(ambient);

    if (this.walkway) updateWalkway(this.walkway, run, ambient);
    if (this.voids) updateVoidCoin(this.voids, t);
    if (this.gates) updateGates(this.gates, run, sim, t, reducedMotion);
    if (this.auditor) updateAuditor(this.auditor, run, sim, t, ambient, reducedMotion);
    if (this.spire) updateArchiveSpire(this.spire, run, sim);
    if (this.office) updateGravityOffice(this.office, run, sim, t, ambient, reducedMotion);
    if (this.finale) updateFinale(this.finale, run, sim, t, ambient, reducedMotion, holdPorch);
    if (this.voids) updateReturnVoids(this.voids, ambient);
    if (this.props) {
      updateDesks(this.props, run, t);
      updateDebris(this.props, run);
    }
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.root);
  }
}
