import type { GameAudio } from '../audio/game-audio';
import type { CommunityCourseDetail } from '../community/types';
import type { CustomCourseBanner } from '../editor/custom-banner';
import type { LevelEditorController } from '../editor/editor';
import type { DocumentLoadRequest } from '../editor/ui';
import type { Renderer } from '../render/renderer';
import type { CustomLevelDoc } from '../sim/custom-level';
import type { LevelDef } from '../sim/level';
import type { Sim, SimEvent } from '../sim/sim';
import type { Hud } from '../ui/hud';
import type { Input } from '../ui/input';
import type { Pause } from '../ui/pause';
import type { RestartWipe } from '../ui/restart-wipe';

export type BootCourseResult =
  | { ok: true; course: CommunityCourseDetail }
  | { ok: false; error: string };

export interface EditorHostRuntime {
  renderer: Renderer;
  audio: GameAudio;
  pause: Pause;
  input: Input;
  hud: Hud;
  restartWipe: RestartWipe;
  clearTitle: () => void;
  onBeforeOpenEditor: () => void;
  onPlaytestPreviewSim: (previewSim: Sim) => void;
  onStartPlaytest: (opts: { level: LevelDef; startX?: number; verify?: boolean }) => void;
  onStopPlaytest: (previewSim: Sim) => void;
  onStartCommunityClimb: (opts: {
    doc: CustomLevelDoc;
    course: CommunityCourseDetail;
    levelDef: LevelDef;
  }) => void;
}

/** Coordinates custom levels, community courses, banners, and lazy Level Editor lifecycle. */
export class EditorHost {
  activeCustomDoc: CustomLevelDoc | null = null;
  activeCommunityCourse: CommunityCourseDetail | null = null;
  customLevelDef: LevelDef | null = null;
  customDecodeError: string | null = null;
  editor: LevelEditorController | null = null;

  private customCourseInstance = 0;
  private customBanner: CustomCourseBanner | null = null;
  private editorLoading = false;
  private pendingEditorOpen: { doc?: CustomLevelDoc; request?: DocumentLoadRequest } | null = null;
  private courseSeq = 0;
  private editorSeq = 0;
  private runtime: EditorHostRuntime | null = null;

  constructor(private readonly container: HTMLElement) {}

  get isEditing(): boolean {
    return Boolean(this.editor?.isEditing);
  }

  get isPlaytesting(): boolean {
    return Boolean(this.editor?.isPlaytesting);
  }

  attach(runtime: EditorHostRuntime): void {
    this.runtime = runtime;
  }

  tagCustomLevel(compiled: LevelDef, suffix: string): LevelDef {
    return {
      ...compiled,
      id: `${compiled.id}#${suffix}:${++this.customCourseInstance}`,
    };
  }

  /** Resolve initial `?course=` or `?custom=` query parameters during boot. */
  async resolveBootCourse(opts: {
    customParam: string | null;
    courseParam: string | null;
    bootCourseResult?: BootCourseResult;
  }): Promise<void> {
    const { customParam, courseParam, bootCourseResult } = opts;
    if (courseParam && bootCourseResult) {
      if (bootCourseResult.ok) {
        const [{ decodeCustomLevel }, { compileCustomLevel }] = await Promise.all([
          import('../sim/custom-codec'),
          import('../sim/custom-level'),
        ]);
        const decoded = decodeCustomLevel(bootCourseResult.course.code);
        if (decoded.ok) {
          this.activeCustomDoc = decoded.doc;
          this.activeCommunityCourse = bootCourseResult.course;
          this.customLevelDef = this.tagCustomLevel(
            compileCustomLevel(decoded.doc),
            `c:${bootCourseResult.course.id}:${bootCourseResult.course.updatedAt}`,
          );
        } else {
          this.customDecodeError = decoded.error;
        }
      } else {
        this.customDecodeError = bootCourseResult.error;
      }
    } else if (customParam) {
      const [{ decodeCustomLevel, extractCustomParam }, { compileCustomLevel }] = await Promise.all([
        import('../sim/custom-codec'),
        import('../sim/custom-level'),
      ]);
      const decoded = decodeCustomLevel(extractCustomParam(customParam));
      if (decoded.ok) {
        this.activeCustomDoc = decoded.doc;
        this.customLevelDef = this.tagCustomLevel(compileCustomLevel(decoded.doc), 'u');
      } else {
        this.customDecodeError = decoded.error;
      }
    }
  }

  clearCustomCourse(): void {
    this.courseSeq++;
    this.activeCustomDoc = null;
    this.activeCommunityCourse = null;
    this.customLevelDef = null;
    this.customBanner?.destroy();
    this.customBanner = null;
    this.runtime?.pause.setActiveCommunityCourse(null);
  }

  async mountCommunityBanner(doc: CustomLevelDoc, course: CommunityCourseDetail, expectedSeq?: number): Promise<boolean> {
    const rt = this.requireRuntime();
    const seq = expectedSeq ?? ++this.courseSeq;
    const bannerMod = await import('../editor/custom-banner');
    if (seq !== this.courseSeq || this.activeCommunityCourse?.id !== course.id) return false;
    this.customBanner?.destroy();
    this.customBanner = new bannerMod.CustomCourseBanner({
      container: this.container,
      doc,
      community: {
        course,
        onToggleLike: () =>
          import('../community/api').then(({ getCommunityService }) =>
            getCommunityService().toggleLike(course.id),
          ),
        onOpenBoard: () => rt.pause.openCommunity('title'),
      },
      onOpenInArchitect: course.allowRemix
        ? () => {
            void this.openEditor(doc, {
              source: 'remix',
              origin: {
                courseId: course.id,
                shortCode: course.shortCode,
                title: course.title,
                author: course.author,
              },
            });
          }
        : undefined,
    });
    return true;
  }

  async startCommunityCourse(course: CommunityCourseDetail): Promise<void> {
    const rt = this.requireRuntime();
    const seq = ++this.courseSeq;
    const [{ decodeCustomLevel }, { compileCustomLevel }] = await Promise.all([
      import('../sim/custom-codec'),
      import('../sim/custom-level'),
    ]);
    if (seq !== this.courseSeq) return;
    const decoded = decodeCustomLevel(course.code);
    if (!decoded.ok) {
      throw new Error(decoded.error || 'Could not decode community course.');
    }
    this.closeEditorIfOpen();
    rt.restartWipe.cancel();
    rt.clearTitle();
    this.activeCustomDoc = decoded.doc;
    this.activeCommunityCourse = course;
    this.customLevelDef = this.tagCustomLevel(
      compileCustomLevel(decoded.doc),
      `c:${course.id}:${course.updatedAt}`,
    );
    rt.pause.setActiveCommunityCourse(course);
    rt.onStartCommunityClimb({
      doc: decoded.doc,
      course,
      levelDef: this.customLevelDef,
    });
    const mounted = await this.mountCommunityBanner(decoded.doc, course, seq);
    if (!mounted || seq !== this.courseSeq) return;
    void import('../community/api')
      .then(({ getCommunityService }) => getCommunityService().recordAttempt(course.id))
      .catch(() => {});
    rt.pause.resume();
  }

  async remixCommunityCourse(course: CommunityCourseDetail): Promise<void> {
    if (!course.allowRemix) return;
    const seq = ++this.courseSeq;
    const { decodeCustomLevel } = await import('../sim/custom-codec');
    if (seq !== this.courseSeq) return;
    const decoded = decodeCustomLevel(course.code);
    if (!decoded.ok) return;
    await this.openEditor(decoded.doc, {
      source: 'remix',
      origin: {
        courseId: course.id,
        shortCode: course.shortCode,
        title: course.title,
        author: course.author,
      },
    });
  }

  closeEditorIfOpen(): void {
    this.editorSeq++;
    this.pendingEditorOpen = null;
    if (!this.editor) return;
    this.editor.destroy();
    this.editor = null;
    if (import.meta.env.DEV) {
      (window as unknown as { __editor?: unknown }).__editor = null;
    }
  }

  async openEditor(initialDoc?: CustomLevelDoc, initialRequest?: DocumentLoadRequest): Promise<void> {
    const rt = this.requireRuntime();
    if (this.editor) {
      if (initialDoc) this.editor.loadDoc(initialDoc, initialRequest);
      return;
    }
    if (this.editorLoading) {
      this.pendingEditorOpen = { doc: initialDoc, request: initialRequest };
      return;
    }
    this.editorLoading = true;
    const seq = ++this.editorSeq;
    try {
      const { LevelEditorController } = await import('../editor/editor');
      if (seq !== this.editorSeq) return;
      const pending = this.pendingEditorOpen;
      this.pendingEditorOpen = null;
      const docToOpen = pending ? pending.doc : initialDoc;
      const requestToOpen = pending ? pending.request : initialRequest;
      rt.onBeforeOpenEditor();
      rt.hud.setCinemascope(false);
      rt.restartWipe.cancel();
      rt.clearTitle();
      this.clearCustomCourse();
      rt.pause.setEditorActive(true);
      rt.input.reset();
      rt.input.paused = true;
      rt.audio.setMode('editor');
      this.editor = new LevelEditorController(
        {
          container: this.container,
          renderer: rt.renderer,
          setPreviewSim: (previewSim) => rt.onPlaytestPreviewSim(previewSim),
          startPlaytest: (opts) => rt.onStartPlaytest(opts),
          stopPlaytest: (previewSim) => rt.onStopPlaytest(previewSim),
          onExit: () => {
            this.editor = null;
            if (import.meta.env.DEV) {
              (window as unknown as { __editor?: unknown }).__editor = null;
            }
            rt.pause.returnToTitle();
          },
          onCue: (cue) => rt.audio.menu.play(cue),
        },
        docToOpen,
        requestToOpen,
      );
      if (import.meta.env.DEV) {
        (window as unknown as { __editor?: unknown }).__editor = this.editor;
      }
    } catch (err) {
      this.pendingEditorOpen = null;
      console.error('Failed to open Field Architect:', err);
      rt.pause.setEditorActive(false);
      rt.input.paused = rt.pause.paused;
      rt.audio.setMode(rt.pause.audioMode ?? 'menu');
    } finally {
      this.editorLoading = false;
    }
  }

  openFromPause(): void {
    if (this.activeCommunityCourse && !this.activeCommunityCourse.allowRemix) {
      void this.openEditor(undefined);
      return;
    }
    if (this.activeCustomDoc && this.activeCommunityCourse) {
      void this.openEditor(this.activeCustomDoc, {
        source: 'remix',
        origin: {
          courseId: this.activeCommunityCourse.id,
          shortCode: this.activeCommunityCourse.shortCode,
          title: this.activeCommunityCourse.title,
          author: this.activeCommunityCourse.author,
        },
      });
      return;
    }
    if (this.activeCustomDoc) {
      void this.openEditor(this.activeCustomDoc, { source: 'import' });
      return;
    }
    void this.openEditor(undefined);
  }

  async initBootView(opts: {
    editorRequested: boolean;
    customBannerMod?: typeof import('../editor/custom-banner');
  }): Promise<void> {
    const rt = this.requireRuntime();
    const { editorRequested, customBannerMod } = opts;
    if (editorRequested) {
      const canRemixActive = this.activeCommunityCourse?.allowRemix !== false;
      if (!canRemixActive) {
        await this.openEditor(undefined);
      } else {
        const editorRequest: DocumentLoadRequest | undefined = this.activeCustomDoc
          ? this.activeCommunityCourse
            ? {
                source: 'remix',
                origin: {
                  courseId: this.activeCommunityCourse.id,
                  shortCode: this.activeCommunityCourse.shortCode,
                  title: this.activeCommunityCourse.title,
                  author: this.activeCommunityCourse.author,
                },
              }
            : { source: 'import' }
          : undefined;
        await this.openEditor(this.activeCustomDoc ?? undefined, editorRequest);
      }
    } else if (this.activeCustomDoc && this.activeCommunityCourse && customBannerMod) {
      const courseId = this.activeCommunityCourse.id;
      rt.pause.setActiveCommunityCourse(this.activeCommunityCourse);
      await this.mountCommunityBanner(this.activeCustomDoc, this.activeCommunityCourse);
      void import('../community/api')
        .then(({ getCommunityService }) => getCommunityService().recordAttempt(courseId))
        .catch(() => {});
    } else if (this.activeCustomDoc && customBannerMod) {
      const docForBanner = this.activeCustomDoc;
      this.customBanner = new customBannerMod.CustomCourseBanner({
        container: this.container,
        doc: docForBanner,
        onOpenInArchitect: () => {
          void this.openEditor(docForBanner, { source: 'import' });
        },
      });
    } else if (this.customDecodeError && customBannerMod) {
      customBannerMod.showCustomDecodeError(this.container, this.customDecodeError);
    }
  }

  recordCommunityAttemptIfActive(): void {
    if (!this.activeCommunityCourse) return;
    const courseId = this.activeCommunityCourse.id;
    void import('../community/api')
      .then(({ getCommunityService }) => getCommunityService().recordAttempt(courseId))
      .catch(() => {});
  }

  recordCommunityClear(sim: Sim, tainted: boolean): void {
    if (!this.activeCommunityCourse || tainted) return;
    const rt = this.runtime;
    const courseRef = this.activeCommunityCourse;
    const timeMs = Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now);
    void import('../community/api')
      .then(({ getCommunityService }) =>
        getCommunityService().recordClear(courseRef.id, {
          timeMs,
          deaths: sim.deaths,
          loadout: sim.loadout,
        }),
      )
      .then((res) => {
        if (this.activeCommunityCourse?.id === courseRef.id) {
          this.activeCommunityCourse.plays = res.plays;
          this.activeCommunityCourse.clears = res.clears;
          this.activeCommunityCourse.clearedByMe = true;
          this.activeCommunityCourse.myBestTimeMs = res.bestTimeMs;
          rt?.pause.setActiveCommunityCourse(this.activeCommunityCourse);
        }
      })
      .catch(() => {});
  }

  frame(): void {
    this.editor?.frame();
  }

  markVerifyTainted(): void {
    this.editor?.markVerifyTainted();
  }

  onPlaytestSimEvents(events: SimEvent[], sim: Sim): void {
    this.editor?.onSimEvents(events, sim);
  }

  restartPlaytest(): void {
    this.editor?.restartPlaytest();
  }

  private requireRuntime(): EditorHostRuntime {
    if (!this.runtime) {
      throw new Error('EditorHost runtime has not been attached.');
    }
    return this.runtime;
  }
}
