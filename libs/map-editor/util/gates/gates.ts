import { Cell, cellId, cellNeighbours, fieldCell } from '../hex-grid/hex-grid';
import {
  GATE_SURFACE,
  GATE_UNDERGROUND,
  isToken,
  uprightRotation,
} from '../tokens/tokens';
import { Tile, TileHexArray } from '../types/tile';

// A Subterranean Gate is one piece that connects two tiles: it lies on a field of
// each, next to each other. Maps store its halves as separate map locations, like
// any other field replacement. They are a whole gate if they turn towards each
// other. Older maps can have a gate on a single tile, which is left as it is.

/** The cell of the underground half, and how often the gate is turned. */
export interface Gate extends Cell {
  rotation: number;
}

interface FieldRef {
  tileId: string;
  field: number;
}

export interface PlacedGate extends Gate {
  /** The fields that hold the underground and the surface half. */
  halves: [FieldRef, FieldRef];
}

interface TopField extends FieldRef {
  tile: Tile;
}

/** The surface half is on this side when the gate is not turned: lower right. */
const SURFACE_SIDE = 2;
const HALVES = [GATE_UNDERGROUND, GATE_SURFACE];

const turned = (rotation: number) => ((rotation % 6) + 6) % 6;

/** The cells of the underground and the surface half. */
export const gateCells = (gate: Gate): [Cell, Cell] => [
  { row: gate.row, col: gate.col },
  cellNeighbours(gate)[turned(SURFACE_SIDE + gate.rotation)],
];

/** The visible field on every cell. Later tiles are drawn on top. */
const topFields = (tileList: Tile[]) => {
  const fields = new Map<string, TopField>();
  for (const tile of tileList) {
    if (!isToken(tile)) {
      tile.mapLocations.forEach((_, field) =>
        fields.set(cellId(fieldCell(tile, field, tile.rotation)), {
          tile,
          tileId: tile.id,
          field,
        })
      );
    }
  }
  return fields;
};

const locationOf = ({ tile, field }: TopField) => tile.mapLocations[field];

const gateRotationOf = ({ tile, field }: TopField) =>
  turned(
    tile.rotation +
      tile.fieldReplacementRotations[field] -
      uprightRotation(tile.mapLocations[field])
  );

export const findGates = (tileList: Tile[]): PlacedGate[] => {
  const fields = topFields(tileList);
  const gates: PlacedGate[] = [];
  for (const [id, underground] of fields) {
    if (locationOf(underground) !== GATE_UNDERGROUND) {
      continue;
    }
    const [row, col] = id.split('.').map(Number);
    const gate = { row, col, rotation: gateRotationOf(underground) };
    const surface = fields.get(cellId(gateCells(gate)[1]));
    if (
      surface &&
      locationOf(surface) === GATE_SURFACE &&
      gateRotationOf(surface) === gate.rotation
    ) {
      const halves = [underground, surface].map(({ tileId, field }) => ({
        tileId,
        field,
      })) as [FieldRef, FieldRef];
      gates.push({ ...gate, halves });
    }
  }
  return gates;
};

/** The rotation of a gate with its surface half in this direction. */
export const gateRotationTowards = ({ x, y }: { x: number; y: number }) => {
  // The neighbours are 60 degrees apart, clockwise from the upper right one.
  const side = Math.round((Math.atan2(y, x) * 180) / Math.PI / 60) + 1;
  return turned(side - SURFACE_SIDE);
};

/**
 * The gate itself if it lies on two free fields of different tiles, otherwise the
 * first one that does when it is turned by one of these numbers of steps.
 */
const firstFitting = (tileList: Tile[], gate: Gate, turns: number[]) => {
  const fields = topFields(tileList);
  const tokens = new Set(tileList.filter(isToken).map(cellId));
  const isFree = (cell: Cell) => {
    const top = fields.get(cellId(cell));
    return (
      !!top &&
      !tokens.has(cellId(cell)) &&
      !top.tile.creaturebanks[top.field] &&
      !locationOf(top)
    );
  };
  return turns
    .map((turn) => ({
      row: gate.row,
      col: gate.col,
      rotation: turned(gate.rotation + turn),
    }))
    .find((option) => {
      const cells = gateCells(option);
      const [a, b] = cells.map((cell) => fields.get(cellId(cell))?.tileId);
      return a !== b && cells.every(isFree);
    });
};

/** The gate, turned as little as possible to make it fit. */
export const fittingGate = (tileList: Tile[], gate: Gate): Gate | undefined =>
  firstFitting(tileList, gate, [0, 1, -1, 2, -2, 3]);

/** The gate, turned clockwise to the next rotation that fits. */
export const turnedGate = (tileList: Tile[], gate: Gate): Gate | undefined =>
  firstFitting(tileList, gate, [1, 2, 3, 4, 5]);

export const canPlaceGate = (tileList: Tile[], gate: Gate): boolean =>
  fittingGate(tileList, gate)?.rotation === turned(gate.rotation);

/** The first place for a gate that connects this tile to another one. */
export const gateFromTile = (
  tileList: Tile[],
  tileId: string
): Gate | undefined => {
  const tile = tileList.find(({ id }) => id === tileId);
  for (let field = 0; tile && field < tile.mapLocations.length; field++) {
    const cell = fieldCell(tile, field, tile.rotation);
    const gate = fittingGate(tileList, { ...cell, rotation: 0 });
    if (gate) {
      return gate;
    }
  }
  return undefined;
};

const withField = <T>(values: TileHexArray<T>, field: number, value: T) =>
  values.map((old, i) => (i === field ? value : old)) as TileHexArray<T>;

const updateField = (
  tileList: Tile[],
  { tileId, field }: FieldRef,
  update: (tile: Tile) => Partial<Tile>
) =>
  tileList.map((tile) =>
    tile.id === tileId ? { ...tile, ...update(tile) } : tile
  );

/** Puts a gate on two fields that are free, see fittingGate(). */
export const placeGate = (tileList: Tile[], gate: Gate): Tile[] => {
  const fields = topFields(tileList);
  return gateCells(gate).reduce((list, cell, half) => {
    const ref = fields.get(cellId(cell));
    if (!ref) {
      return list;
    }
    const { field } = ref;
    const location = HALVES[half];
    return updateField(list, ref, (tile) => ({
      mapLocations: withField(tile.mapLocations, field, location),
      fieldReplacementRotations: withField(
        tile.fieldReplacementRotations,
        field,
        turned(uprightRotation(location) + gate.rotation - tile.rotation)
      ),
      blockedHex: withField(tile.blockedHex, field, false),
    }));
  }, tileList);
};

export const removeGate = (tileList: Tile[], gate: PlacedGate): Tile[] =>
  gate.halves.reduce(
    (list, ref) =>
      updateField(list, ref, (tile) => ({
        mapLocations: withField(tile.mapLocations, ref.field, ''),
        fieldReplacementRotations: withField(
          tile.fieldReplacementRotations,
          ref.field,
          0
        ),
      })),
    tileList
  );

const isOnBlockedField = (tileList: Tile[], gate: Gate) => {
  const fields = topFields(tileList);
  return gateCells(gate).some((cell) => {
    const top = fields.get(cellId(cell));
    return !!top?.tile.blockedHex[top.field];
  });
};

/**
 * Moves or turns one tile. A gate that lies half on this tile stays where it is,
 * if it still fits there. Otherwise its half goes along with the tile. That is
 * also so for blocked fields: placing the gate there would unblock them, and
 * turning a tile must not change its fields.
 */
export const moveTile = (tileList: Tile[], moved: Tile): Tile[] => {
  const movedList = tileList.map((tile) =>
    tile.id === moved.id ? moved : tile
  );
  let staying = findGates(tileList).filter(
    ({ halves: [a, b] }) => (a.tileId === moved.id) !== (b.tileId === moved.id)
  );
  // A gate that does not fit puts its halves back, and these can be in the way
  // of another gate. So start again without it.
  for (;;) {
    let list = staying.reduce(removeGate, movedList);
    const fitting = staying.filter((gate) => {
      const fits = canPlaceGate(list, gate) && !isOnBlockedField(list, gate);
      if (fits) {
        list = placeGate(list, gate);
      }
      return fits;
    });
    if (fitting.length === staying.length) {
      return list;
    }
    staying = fitting;
  }
};
