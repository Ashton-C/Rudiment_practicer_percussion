// IndexedDB persistence via Dexie (PLAN.md §10).

import Dexie, { type Table } from 'dexie';
import type { TestAnalysis } from './timing/analyze';
import type { Hit } from './timing/stats';

export interface TestRecord {
  id?: number;
  rudimentId: string;
  /** ISO timestamp. */
  at: string;
  bpm: number;
  countInBars: number;
  testBars: number;
  options: {
    strictSticking: boolean;
    freeHands: boolean;
    scoreCountIn: boolean;
    liveFeedback: boolean;
    blindMode: boolean;
  };
  /** False if any hit came from an uncalibrated input. */
  calibrated: boolean;
  /** Calibrated hits, times relative to the first count-in click. Kept so tests can be re-scored. */
  hits: Hit[];
  analysis: TestAnalysis;
}

class PracticeDB extends Dexie {
  sessions!: Table<TestRecord, number>;

  constructor() {
    super('rudiment-practicer');
    this.version(1).stores({ sessions: '++id, rudimentId, at' });
  }
}

export const db = new PracticeDB();

export async function saveTest(rec: TestRecord): Promise<number | undefined> {
  try {
    return await db.sessions.add(rec);
  } catch (e) {
    console.warn('Could not save test result', e);
    return undefined;
  }
}

export async function recentTests(rudimentId: string, limit = 5): Promise<TestRecord[]> {
  try {
    const rows = await db.sessions.where('rudimentId').equals(rudimentId).sortBy('at');
    return rows.slice(-limit).reverse();
  } catch {
    return [];
  }
}
