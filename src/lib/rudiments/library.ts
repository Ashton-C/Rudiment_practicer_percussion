// The PAS International Drum Rudiments (PLAN.md §8.1). The names and stickings
// are the standard PAS ones. The notation data and tips are our own.
//
// Notation choices: diddles and roll strokes are written on the grid as plain
// notes (open/"slow" interpretation), not as 32nds. Rudiments whose natural
// grouping doesn't fit 4/4 (flam drag, drag paradiddle #1, double ratamacue)
// are written in 3/4.
//
// Not included yet: #35 Single Dragadiddle. Its sticking couldn't be checked
// against a source, and we don't ship guessed stickings.
//
// masteryBpm values are PROVISIONAL placeholders (tempoSource: 'provisional').
// They must be checked against published method-book benchmarks before content
// is locked (PLAN.md §8.2). BPM is always quarter-note = BPM.

import { parseRudiment, type Family, type Rudiment, type RudimentDef } from './model';

function rud(
  pasNumber: number,
  id: string,
  name: string,
  family: Family,
  meter: { beats: number; sub: number },
  pattern: string,
  tempo: { start: number; goal: number },
  tips?: string,
): RudimentDef {
  return {
    id,
    name,
    family,
    pasNumber,
    beatsPerBar: meter.beats,
    subdivision: meter.sub,
    pattern,
    defaultBpm: tempo.start,
    masteryBpm: tempo.goal,
    tempoSource: 'provisional',
    tips,
  };
}

const IN4_8THS = { beats: 4, sub: 2 };
const IN4_TRIP = { beats: 4, sub: 3 };
const IN4_16THS = { beats: 4, sub: 4 };
const IN4_QTR = { beats: 4, sub: 1 };
const IN3_TRIP = { beats: 3, sub: 3 };
const IN3_16THS = { beats: 3, sub: 4 };

/** Repeat a token string n times. */
const x = (s: string, n: number) => Array(n).fill(s).join(' ');

const defs: RudimentDef[] = [
  // ---- I. Roll rudiments: single stroke ------------------------------------
  rud(1, 'single-stroke-roll', 'Single Stroke Roll', 'roll', IN4_16THS,
    `${x('R L', 8)} | ${x('R L', 8)}`, { start: 80, goal: 160 },
    'Match stick heights. Both hands should sound identical.'),
  rud(2, 'single-stroke-four', 'Single Stroke Four', 'roll', IN4_TRIP,
    'R L R >L - - L R L >R - - | R L R >L - - L R L >R - -', { start: 70, goal: 140 },
    'Three-note pickup into an accented downbeat. Keep the pickups low.'),
  rud(3, 'single-stroke-seven', 'Single Stroke Seven', 'roll', IN4_TRIP,
    'R L R L R L >R - - - - - | L R L R L R >L - - - - -', { start: 70, goal: 140 },
    'Six even singles into the accent. The lead hand alternates each bar.'),

  // ---- I. Roll rudiments: multiple bounce ----------------------------------
  rud(4, 'multiple-bounce-roll', 'Multiple Bounce Roll', 'roll', IN4_16THS,
    `${x('zR zL', 8)} | ${x('zR zL', 8)}`, { start: 60, goal: 120 },
    'Press each stroke into a buzz. Hit timing is scored on the start of each buzz.'),
  rud(5, 'triple-stroke-roll', 'Triple Stroke Roll', 'roll', IN4_TRIP,
    `${x('R R R L L L', 2)} | ${x('R R R L L L', 2)}`, { start: 60, goal: 120 },
    'Three even strokes per hand. The third stroke is the one that drops off.'),

  // ---- I. Roll rudiments: double stroke ------------------------------------
  rud(6, 'double-stroke-roll', 'Double Stroke Open Roll', 'roll', IN4_16THS,
    `${x('R R L L', 4)} | ${x('R R L L', 4)}`, { start: 70, goal: 130 },
    'The second stroke of each double should be as loud as the first.'),
  rud(7, 'five-stroke-roll', 'Five Stroke Roll', 'roll', IN4_16THS,
    'R R L L >R - - - L L R R >L - - - | R R L L >R - - - L L R R >L - - -', { start: 70, goal: 120 },
    "Two clean diddles into an accent. Let the accent ring out rather than burying it."),
  rud(8, 'six-stroke-roll', 'Six Stroke Roll', 'roll', IN4_16THS,
    '>R L L R R >L - - >R L L R R >L - - | >R L L R R >L - - >R L L R R >L - -', { start: 70, goal: 120 },
    'Accent, two diddles, accent. The diddles stay low between the accents.'),
  rud(9, 'seven-stroke-roll', 'Seven Stroke Roll', 'roll', IN4_16THS,
    'L L R R L L >R - R R L L R R >L - | L L R R L L >R - R R L L R R >L -', { start: 70, goal: 120 },
    'Three diddles into the accent. The lead hand alternates each group.'),
  rud(10, 'nine-stroke-roll', 'Nine Stroke Roll', 'roll', IN4_16THS,
    'R R L L R R L L >R - - - - - - - | L L R R L L R R >L - - - - - - -', { start: 70, goal: 120 },
    'Four diddles into the accent.'),
  rud(11, 'ten-stroke-roll', 'Ten Stroke Roll', 'roll', IN4_16THS,
    'R R L L R R L L >R >L - - - - - - | R R L L R R L L >R >L - - - - - -', { start: 70, goal: 120 },
    'Four diddles, then two accented singles.'),
  rud(12, 'eleven-stroke-roll', 'Eleven Stroke Roll', 'roll', IN4_16THS,
    'R R L L R R L L R R >L - - - - - | L L R R L L R R L L >R - - - - -', { start: 70, goal: 120 },
    'Five diddles into the accent.'),
  rud(13, 'thirteen-stroke-roll', 'Thirteen Stroke Roll', 'roll', IN4_16THS,
    'R R L L R R L L R R L L >R - - - | L L R R L L R R L L R R >L - - -', { start: 70, goal: 120 },
    'Six diddles into the accent.'),
  rud(14, 'fifteen-stroke-roll', 'Fifteen Stroke Roll', 'roll', IN4_16THS,
    'R R L L R R L L R R L L R R >L - | L L R R L L R R L L R R L L >R -', { start: 70, goal: 120 },
    'Seven diddles into the accent.'),
  rud(15, 'seventeen-stroke-roll', 'Seventeen Stroke Roll', 'roll', IN4_16THS,
    `${x('R R L L', 4)} | >R ${x('-', 15)}`, { start: 70, goal: 120 },
    'Eight diddles, then the accent lands on the next downbeat.'),

  // ---- II. Diddle rudiments --------------------------------------------------
  rud(16, 'single-paradiddle', 'Single Paradiddle', 'diddle', IN4_16THS,
    `${x('>R L R R >L R L L', 2)} | ${x('>R L R R >L R L L', 2)}`, { start: 80, goal: 140 },
    'The accent drops straight to a tap. Watch the double at the end of each group.'),
  rud(17, 'double-paradiddle', 'Double Paradiddle', 'diddle', IN4_TRIP,
    '>R L R L R R >L R L R L L | >R L R L R R >L R L R L L', { start: 70, goal: 140 },
    'Two-beat groups in triplets. Feel the accent on beats 1 and 3.'),
  rud(18, 'triple-paradiddle', 'Triple Paradiddle', 'diddle', IN4_16THS,
    '>R L R L R L R R >L R L R L R L L | >R L R L R L R R >L R L R L R L L', { start: 70, goal: 140 },
    'Six singles and a diddle. The accent alternates hands every two beats.'),
  rud(19, 'paradiddle-diddle', 'Single Paradiddle-Diddle', 'diddle', IN4_TRIP,
    '>R L R R L L >R L R R L L | >R L R R L L >R L R R L L', { start: 70, goal: 150 },
    'Same lead hand every group. Both diddles should be even.'),

  // ---- III. Flam rudiments ---------------------------------------------------
  rud(20, 'flam', 'Flam', 'flam', IN4_8THS,
    `${x('fR fL', 4)} | ${x('fR fL', 4)}`, { start: 60, goal: 120 },
    'Grace note low, primary high. They should land close together, never at the same time.'),
  rud(21, 'flam-accent', 'Flam Accent', 'flam', IN4_TRIP,
    `${x('>fR L R >fL R L', 2)} | ${x('>fR L R >fL R L', 2)}`, { start: 60, goal: 120 },
    'Triplets. The flam is the accent, and the two taps after it stay low.'),
  rud(22, 'flam-tap', 'Flam Tap', 'flam', IN4_16THS,
    `${x('fR R fL L', 4)} | ${x('fR R fL L', 4)}`, { start: 60, goal: 110 },
    'The tap after each flam comes off the same hand. Let the stick rebound.'),
  rud(23, 'flamacue', 'Flamacue', 'flam', IN4_16THS,
    'fR >L R L fR - - - fL >R L R fL - - - | fR >L R L fR - - - fL >R L R fL - - -', { start: 60, goal: 110 },
    'The accent is on the second note, not the flam. That is the tricky part.'),
  rud(24, 'flam-paradiddle', 'Flam Paradiddle', 'flam', IN4_16THS,
    `${x('>fR L R R >fL R L L', 2)} | ${x('>fR L R R >fL R L L', 2)}`, { start: 60, goal: 120 },
    'A paradiddle with a flam on the accent. Keep the grace note low.'),
  rud(25, 'single-flammed-mill', 'Single Flammed Mill', 'flam', IN4_16THS,
    `${x('>fR R L R >fL L R L', 2)} | ${x('>fR R L R >fL L R L', 2)}`, { start: 60, goal: 120 },
    'The flam starts a double on the same hand, so the grace hand has to get out of the way fast.'),
  rud(26, 'flam-paradiddle-diddle', 'Flam Paradiddle-Diddle', 'flam', IN4_TRIP,
    '>fR L R R L L >fL R L L R R | >fR L R R L L >fL R L L R R', { start: 60, goal: 120 },
    'Paradiddle-diddle with a flam on the lead. The lead hand alternates each group.'),
  rud(27, 'pataflafla', 'Pataflafla', 'flam', IN4_16THS,
    `${x('fR L R fL', 4)} | ${x('fR L R fL', 4)}`, { start: 60, goal: 110 },
    'Flams on the first and fourth notes of each group. The two singles in the middle stay low.'),
  rud(28, 'swiss-army-triplet', 'Swiss Army Triplet', 'flam', IN4_TRIP,
    `${x('>fR R L', 4)} | ${x('>fR R L', 4)}`, { start: 60, goal: 130 },
    'A flam then a tap off the same hand. The right hand always leads.'),
  rud(29, 'inverted-flam-tap', 'Inverted Flam Tap', 'flam', IN4_16THS,
    `${x('fR L fL R', 4)} | ${x('fR L fL R', 4)}`, { start: 60, goal: 110 },
    'The tap after each flam comes from the other hand, unlike a regular flam tap.'),
  rud(30, 'flam-drag', 'Flam Drag', 'flam', IN3_16THS,
    'fR - L L R - fL - R R L - | fR - L L R - fL - R R L -', { start: 60, goal: 110 },
    'Flam, a quick double, then a tap. Written in 3/4: each group is three 8ths long.'),

  // ---- IV. Drag rudiments ----------------------------------------------------
  rud(31, 'drag', 'Drag', 'drag', IN4_QTR,
    'dR dL dR dL | dR dL dR dL', { start: 60, goal: 100 },
    'Two grace notes (a quick diddle) by the other hand, then a full primary stroke.'),
  rud(32, 'single-drag-tap', 'Single Drag Tap', 'drag', IN4_8THS,
    `${x('dR >L dL >R', 2)} | ${x('dR >L dL >R', 2)}`, { start: 60, goal: 110 },
    'The accent is on the tap after the drag.'),
  rud(33, 'double-drag-tap', 'Double Drag Tap', 'drag', IN4_16THS,
    `${x('dR dR >L - dL dL >R -', 2)} | ${x('dR dR >L - dL dL >R -', 2)}`, { start: 60, goal: 110 },
    'Two drags on the same hand, then the accented tap.'),
  rud(34, 'lesson-25', 'Lesson 25', 'drag', IN4_16THS,
    `${x('dR L >R - dL R >L -', 2)} | ${x('dR L >R - dL R >L -', 2)}`, { start: 60, goal: 120 },
    'Drag, tap, accent. The accent lands on the beat.'),
  rud(36, 'drag-paradiddle-1', 'Drag Paradiddle #1', 'drag', IN3_16THS,
    '>R - >dR L R R >L - >dL R L L | >R - >dR L R R >L - >dL R L L', { start: 60, goal: 110 },
    'An accented note, then a paradiddle with a drag on its first note. Written in 3/4.'),
  rud(37, 'drag-paradiddle-2', 'Drag Paradiddle #2', 'drag', IN4_16THS,
    '>R - >dR - >dR L R R >L - >dL - >dL R L L | >R - >dR - >dR L R R >L - >dL - >dL R L L', { start: 60, goal: 110 },
    'One note, two drags, then a paradiddle.'),
  rud(38, 'single-ratamacue', 'Single Ratamacue', 'drag', IN4_TRIP,
    `${x('dR L R >L - - dL R L >R - -', 1)} | ${x('dR L R >L - - dL R L >R - -', 1)}`, { start: 60, goal: 120 },
    'A single stroke four that starts with a drag. The accent is on the last note.'),
  rud(39, 'double-ratamacue', 'Double Ratamacue', 'drag', IN3_TRIP,
    'dR - - dR L R >L - - | dL - - dL R L >R - -', { start: 60, goal: 110 },
    'One drag, then a single ratamacue. Written in 3/4. The lead hand alternates each bar.'),
  rud(40, 'triple-ratamacue', 'Triple Ratamacue', 'drag', IN4_TRIP,
    'dR - - dR - - dR L R >L - - | dL - - dL - - dL R L >R - -', { start: 60, goal: 110 },
    'Two drags, then a single ratamacue. The lead hand alternates each bar.'),
];

export const RUDIMENTS: Rudiment[] = defs.map(parseRudiment);

export const FAMILY_LABEL: Record<Rudiment['family'], string> = {
  roll: 'Roll rudiments',
  diddle: 'Diddle rudiments',
  flam: 'Flam rudiments',
  drag: 'Drag rudiments',
};

export function getRudiment(id: string): Rudiment | undefined {
  return RUDIMENTS.find((r) => r.id === id);
}
