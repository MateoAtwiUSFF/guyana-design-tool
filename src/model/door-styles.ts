// Door styles: what each one is, how many door slabs it takes, and whether it
// swings. Shared by the inspector, the plan symbols, 3D and the estimate.
import type { DoorStyle } from './types';

export interface DoorStyleSpec {
  id: DoorStyle;
  label: string;
  note: string;
  /** Door slabs to buy (0 for an opening without a door). */
  slabs: number;
  /** Hinged leaves that swing into the room. */
  swings: boolean;
  /** Typical width, feet: used when the style is chosen on a default-width door. */
  widthFt: number;
}

export const DOOR_STYLES: DoorStyleSpec[] = [
  { id: 'single', label: 'Single door', note: 'One hinged door.', slabs: 1, swings: true, widthFt: 3 },
  { id: 'double', label: 'Double doors', note: 'Two hinged doors meeting in the middle.', slabs: 2, swings: true, widthFt: 5 },
  { id: 'french', label: 'French doors', note: 'A pair of glass-panel doors: light and air between rooms or onto a gallery.', slabs: 2, swings: true, widthFt: 5 },
  { id: 'pocket', label: 'Pocket door', note: 'Slides into a pocket inside the wall, so it takes no floor space. Keep pipes and wiring out of that part of the wall.', slabs: 1, swings: false, widthFt: 2.67 },
  { id: 'barn', label: 'Barn door', note: 'Hangs from a track and slides across the face of the wall. Leave clear wall beside the opening for it.', slabs: 1, swings: false, widthFt: 3 },
  { id: 'bifold', label: 'Bifold door', note: 'Panels that fold in pairs: good for closets and laundry.', slabs: 1, swings: false, widthFt: 4 },
  { id: 'sliding', label: 'Glass sliding door', note: 'Two glass panels, one slides past the other.', slabs: 2, swings: false, widthFt: 6 },
  { id: 'cased', label: 'Cased opening', note: 'An open doorway with trim around it and no door.', slabs: 0, swings: false, widthFt: 4 },
  { id: 'arched', label: 'Arched opening', note: 'An open doorway with a curved top and trim, no door.', slabs: 0, swings: false, widthFt: 4 },
];

export const doorStyle = (id: string | undefined): DoorStyleSpec =>
  DOOR_STYLES.find((s) => s.id === id) ?? DOOR_STYLES[0]!;

/** Open doorways: no door, only trim. */
export const isOpenDoorway = (id: string | undefined) => id === 'cased' || id === 'arched';

/** Rise of the arch on an arched opening, feet. */
export const archRiseFt = (widthFt: number, heightFt: number) => Math.min(widthFt / 2, heightFt * 0.25, 1.5);
