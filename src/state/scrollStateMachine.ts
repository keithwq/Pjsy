import { type ScrollEdition } from '@/config/scroll.config';

export type ScrollMode =
  | 'CoverEnvelope'
  | 'PrologueLetter'
  | 'GuidedTour'
  | 'FreeRoam'
  | 'CampusMap';

export interface ScrollStateSnapshot {
  readonly mode: ScrollMode;
  readonly edition: ScrollEdition;
  readonly hasInterruptedTour: boolean;
  readonly interruptedTourTimeSec: number;
}

type StateListener = (snap: ScrollStateSnapshot) => void;

/**
 * SPEC §6.1 Pure Testable Mode State Machine:
 * - Enforces tribute vs ceremony physical edition isolation:
 *     - tribute:  CoverEnvelope -> PrologueLetter -> GuidedTour
 *     - ceremony: CoverEnvelope -> GuidedTour (skips personal PrologueLetter completely!)
 * - Supports instant touch-to-pause (GuidedTour -> FreeRoam) & 【续播巡礼】 resume
 * - Supports seamless CampusMap toggle & Click-to-Dive into FreeRoam
 */
export class ScrollStateMachine {
  private mode: ScrollMode = 'CoverEnvelope';
  private readonly edition: ScrollEdition;
  private hasInterruptedTour = false;
  private interruptedTourTimeSec = 0;
  private listeners = new Set<StateListener>();

  constructor(edition: ScrollEdition, initialMode: ScrollMode = 'CoverEnvelope') {
    this.edition = edition;
    this.mode = initialMode;
  }

  public getSnapshot(): ScrollStateSnapshot {
    return {
      mode: this.mode,
      edition: this.edition,
      hasInterruptedTour: this.hasInterruptedTour,
      interruptedTourTimeSec: this.interruptedTourTimeSec,
    };
  }

  public subscribe(fn: StateListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  /** CoverEnvelope primary CTA: tribute opens PrologueLetter; ceremony enters GuidedTour directly! */
  public openFromCover(): ScrollMode {
    if (this.edition === 'tribute') {
      this.mode = 'PrologueLetter';
    } else {
      this.mode = 'GuidedTour';
      this.hasInterruptedTour = false;
    }
    this.emit();
    return this.mode;
  }

  public finishPrologue(): ScrollMode {
    this.mode = 'GuidedTour';
    this.hasInterruptedTour = false;
    this.emit();
    return this.mode;
  }

  public enterFreeRoam(fromTourTimeSec?: number): ScrollMode {
    if (this.mode === 'GuidedTour' && typeof fromTourTimeSec === 'number') {
      this.hasInterruptedTour = true;
      this.interruptedTourTimeSec = fromTourTimeSec;
    }
    this.mode = 'FreeRoam';
    this.emit();
    return this.mode;
  }

  public startOrResumeGuidedTour(): ScrollMode {
    this.mode = 'GuidedTour';
    this.emit();
    return this.mode;
  }

  public openCampusMap(fromTourTimeSec?: number): ScrollMode {
    if (this.mode === 'GuidedTour' && typeof fromTourTimeSec === 'number') {
      this.hasInterruptedTour = true;
      this.interruptedTourTimeSec = fromTourTimeSec;
    }
    this.mode = 'CampusMap';
    this.emit();
    return this.mode;
  }

  public diveFromMapToFreeRoam(): ScrollMode {
    this.mode = 'FreeRoam';
    this.emit();
    return this.mode;
  }
}
