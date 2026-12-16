import type { ComponentType } from 'react';

import type { DemoId } from './ids';

export interface DemoProps {
  /** False while the tip isn't on screen: the loop pauses. */
  playing: boolean;
  /** Calm motion: show the key frame and don't move. */
  still: boolean;
  size: 'full' | 'compact';
}

export const DEMO_HEIGHT = { full: 140, compact: 96 } as const;

/** The looping mini-demo for each id. */
export const DEMOS: Partial<Record<DemoId, ComponentType<DemoProps>>> = {};
