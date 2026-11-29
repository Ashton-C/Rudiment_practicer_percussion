// Render a 2-bar rudiment with VexFlow (PLAN.md §4.1). Loaded lazily — VexFlow
// plus its music font is most of the bundle.
//
// Notation rules, kept deliberately simple:
//   - Each beat renders at the grid's note value (8ths, triplets, 16ths), beamed.
//   - A beat that is one note then rests renders as a quarter; an empty beat as a quarter rest.
//   - In 16ths, a note followed by a rest on the same 8th renders as an 8th.
//   - Buzz strokes get a "z"-style tremolo on the stem.
//   - Flams/drags are slashed/beamed grace notes; accents are ">"; sticking sits below.

import {
  Annotation,
  AnnotationVerticalJustify,
  Articulation,
  Beam,
  Formatter,
  GraceNote,
  GraceNoteGroup,
  Modifier,
  Renderer,
  Stave,
  StaveNote,
  Tremolo,
  Tuplet,
  Voice,
} from 'vexflow/bravura';
import type { Rudiment, Slot } from '../rudiments/model';

const NOTE_KEY = 'c/5';
const REST_KEY = 'b/4';
const DURATION: Record<number, string> = { 1: 'q', 2: '8', 3: '8', 4: '16' };

export interface BarLayout {
  /** x for each slot in the bar, plus one extra entry for the bar's end. */
  slotX: number[];
  top: number;
  bottom: number;
}

export interface NotationLayout {
  width: number;
  height: number;
  bars: BarLayout[];
}

export interface RenderOptions {
  width: number;
  color: string;
  dimColor: string;
}

let fontsReady: Promise<unknown> | null = null;

export async function renderRudiment(el: HTMLElement, r: Rudiment, opts: RenderOptions): Promise<NotationLayout> {
  fontsReady ??= Promise.all([document.fonts.load('30px Bravura'), document.fonts.load('12px Academico')]);
  await fontsReady;

  el.innerHTML = '';
  const oneLine = opts.width >= 620;
  const staveH = 130;
  const height = oneLine ? staveH : staveH * 2;
  const renderer = new Renderer(el as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(opts.width, height);
  const ctx = renderer.getContext();
  ctx.setFillStyle(opts.color);
  ctx.setStrokeStyle(opts.color);

  const bars: BarLayout[] = [];
  for (let bar = 0; bar < 2; bar++) {
    const first = bar === 0 || !oneLine;
    const x = oneLine ? (bar === 0 ? 0 : opts.width / 2) : 0;
    const w = oneLine ? opts.width / 2 - (bar === 1 ? 1 : 0) : opts.width - 1;
    const y = oneLine ? 10 : 10 + bar * staveH;
    const stave = new Stave(x, y, w);
    if (first) stave.addClef('percussion');
    if (bar === 0) stave.addTimeSignature(`${r.beatsPerBar}/4`);
    stave.setContext(ctx).draw();

    const slots = r.slots.filter((s) => s.bar === bar);
    const { tickables, beams, tuplets, slotNote } = buildBar(r, slots);
    const voice = new Voice({ numBeats: r.beatsPerBar, beatValue: 4 }).setMode(Voice.Mode.SOFT);
    voice.addTickables(tickables);
    new Formatter().joinVoices([voice]).format([voice], stave.getNoteEndX() - stave.getNoteStartX() - 10);
    voice.draw(ctx, stave);
    beams.forEach((b) => b.setContext(ctx).draw());
    tuplets.forEach((t) => t.setContext(ctx).draw());

    bars.push({
      slotX: slotPositions(slotNote, stave),
      top: stave.getYForLine(0) - 30,
      bottom: stave.getBottomLineY() + 30,
    });
  }
  return { width: opts.width, height, bars };
}

function buildBar(r: Rudiment, slots: Slot[]) {
  const tickables: StaveNote[] = [];
  const beams: Beam[] = [];
  const tuplets: Tuplet[] = [];
  /** Rendered note for each slot (undefined when merged into a longer note). */
  const slotNote: (StaveNote | undefined)[] = [];

  for (let beat = 0; beat < r.beatsPerBar; beat++) {
    const group = slots.slice(beat * r.subdivision, (beat + 1) * r.subdivision);
    const restAfterFirst = group.slice(1).every((s) => !s.hand);

    if (r.subdivision === 1 || restAfterFirst) {
      const n = makeNote(group[0], 'q');
      tickables.push(n);
      slotNote.push(n, ...group.slice(1).map(() => undefined));
      continue;
    }

    if (r.subdivision === 4) {
      // Pair up 16ths: (note, rest) on the same 8th → one 8th note.
      const notes: StaveNote[] = [];
      for (let i = 0; i < 4; i += 2) {
        const [a, b] = [group[i], group[i + 1]];
        if (!b.hand) {
          // (note, rest) → 8th note; (rest, rest) → 8th rest.
          const n = makeNote(a, '8');
          notes.push(n);
          slotNote.push(n, undefined);
        } else {
          const na = makeNote(a, '16');
          const nb = makeNote(b, '16');
          notes.push(na, nb);
          slotNote.push(na, nb);
        }
      }
      tickables.push(...notes);
      const beamable = notes.filter((n) => !n.isRest());
      if (beamable.length >= 2) beams.push(new Beam(beamable));
      continue;
    }

    const notes = group.map((s) => makeNote(s, DURATION[r.subdivision]));
    tickables.push(...notes);
    slotNote.push(...notes);
    const beamable = notes.filter((_, i) => group[i].hand);
    if (beamable.length >= 2) beams.push(new Beam(beamable));
    if (r.subdivision === 3) tuplets.push(new Tuplet(notes, { numNotes: 3, notesOccupied: 2, bracketed: false }));
  }
  return { tickables, beams, tuplets, slotNote };
}

function makeNote(s: Slot, duration: string): StaveNote {
  if (!s.hand) {
    return new StaveNote({ keys: [REST_KEY], duration: duration + 'r', clef: 'percussion' });
  }
  const n = new StaveNote({ keys: [NOTE_KEY], duration, clef: 'percussion', stemDirection: 1 });
  if (s.accent) n.addModifier(new Articulation('a>').setPosition(Modifier.Position.ABOVE), 0);
  if (s.buzz) n.addModifier(new Tremolo(3), 0);
  n.addModifier(new Annotation(s.hand).setVerticalJustification(AnnotationVerticalJustify.BOTTOM), 0);
  if (s.grace) {
    const count = s.grace === 'flam' ? 1 : 2;
    const graces = Array.from(
      { length: count },
      () => new GraceNote({ keys: [NOTE_KEY], duration: count === 1 ? '8' : '16', slash: count === 1, clef: 'percussion' }),
    );
    const group = new GraceNoteGroup(graces, false);
    if (count > 1) group.beamNotes();
    n.addModifier(group, 0);
  }
  return n;
}

/** x of every slot: real note positions where rendered, interpolated inside merged beats. */
function slotPositions(slotNote: (StaveNote | undefined)[], stave: Stave): number[] {
  const center = (n: StaveNote) => (n.getNoteHeadBeginX() + n.getNoteHeadEndX()) / 2;
  const known: (number | undefined)[] = slotNote.map((n) => (n ? center(n) : undefined));
  known.push(stave.getNoteEndX() - 6);
  // Fill gaps linearly between known neighbours.
  const xs = [...known] as number[];
  for (let i = 0; i < xs.length; i++) {
    if (known[i] !== undefined) continue;
    let a = i - 1;
    while (known[a] === undefined) a--;
    let b = i + 1;
    while (known[b] === undefined) b++;
    xs[i] = known[a]! + ((known[b]! - known[a]!) * (i - a)) / (b - a);
  }
  return xs;
}
