import { TestBed } from '@angular/core/testing';
import { GatePlacementService } from '../../../../../domain/services/gate-placement/gate-placement.service';
import { TileMapStore } from '../../../../../domain/state/tile-map/tile-map.reducer';
import {
  canPlaceGate,
  findGates,
  fittingGate,
  Gate,
  gateCells,
  gateFromTile,
  gateRotationTowards,
  moveTile,
  placeGate,
  removeGate,
  turnedGate,
} from '../../../../../util/gates/gates';
import {
  cellId,
  cellNeighbours,
  cellPosition,
  fieldCell,
} from '../../../../../util/hex-grid/hex-grid';
import {
  createToken,
  GATE_SURFACE,
  GATE_UNDERGROUND,
} from '../../../../../util/tokens/tokens';
import { BASE_TILE, Tile, TileHexArray } from '../../../../../util/types/tile';

const tile = (id: string, row: number, col: number, rotation = 0): Tile => ({
  ...BASE_TILE,
  id,
  tileId: 'F0',
  row,
  col,
  rotation,
});
const fields = <T>(value: T, others: T, ...at: number[]) =>
  Array.from({ length: 7 }, (_, i) =>
    at.includes(i) ? value : others
  ) as TileHexArray<T>;

// a and b are neighbours: 4.4 belongs to a, 4.5 to b.
const a = tile('a', 4, 3, 1);
const b = tile('b', 4, 6, 4);
// a and c touch at more than one field: 5.3 of a is next to 5.4 and 6.4 of c.
const c = tile('c', 6, 5);
const acrossBoth: Gate = { row: 4, col: 4, rotation: 5 };
const summary = (list: Tile[]) =>
  findGates(list).map(({ row, col, rotation }) => ({ row, col, rotation }));

describe('gates', () => {
  it('should turn the surface half around the underground half', () => {
    expect(gateCells({ row: 5, col: 4, rotation: 0 }).map(cellId)).toEqual([
      '5.4',
      '6.5',
    ]);
    const surface = Array.from(
      { length: 6 },
      (_, rotation) => gateCells({ row: 4, col: 4, rotation })[1]
    );
    expect(new Set(surface.map(cellId))).toEqual(
      new Set(cellNeighbours({ row: 4, col: 4 }).map(cellId))
    );
  });

  it('should place, find and remove a gate at every rotation', () => {
    for (let turn = 0; turn < 6; turn++) {
      const list = [tile('t', 5, 5, turn)];
      for (let rotation = 0; rotation < 6; rotation++) {
        const gate = { row: 5, col: 5, rotation };
        const placed = placeGate(list, gate);
        expect(summary(placed)).toEqual([gate]);
        expect(placed[0].fieldReplacementRotations[3]).toBe(
          (1 + rotation - turn + 6) % 6
        );
        expect(removeGate(placed, findGates(placed)[0])).toEqual(list);
      }
    }
  });

  it('should store the halves in the fields of two tiles', () => {
    const placed = placeGate([a, b], acrossBoth);
    expect(summary(placed)).toEqual([acrossBoth]);
    expect(placed.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(placed[0].mapLocations.filter(Boolean)).toEqual([GATE_UNDERGROUND]);
    expect(placed[1].mapLocations.filter(Boolean)).toEqual([GATE_SURFACE]);
  });

  it('should only find halves that face each other', () => {
    const placed = placeGate([a, b], acrossBoth);
    const turned = placed[1].fieldReplacementRotations.map(
      (rotation) => (rotation + 1) % 6
    ) as TileHexArray<number>;
    expect(
      findGates([
        placed[0],
        { ...placed[1], fieldReplacementRotations: turned },
      ])
    ).toEqual([]);
    expect(findGates([placed[0]])).toEqual([]);
  });

  it('should need a free field on each of two tiles', () => {
    expect(canPlaceGate([a, b], acrossBoth)).toBe(true);
    expect(canPlaceGate([a], acrossBoth)).toBe(false);
    expect(canPlaceGate([a, b], { ...acrossBoth, col: 3 })).toBe(false);
    expect(canPlaceGate([a, b], { ...acrossBoth, row: 9 })).toBe(false);

    const all = [0, 1, 2, 3, 4, 5, 6];
    for (const taken of [
      { creaturebanks: fields('CB1', '', ...all) },
      { mapLocations: fields('monolith-2w-01a', '', ...all) },
      { mapLocations: fields(GATE_SURFACE, '', ...all) },
    ]) {
      expect(canPlaceGate([a, { ...b, ...taken }], acrossBoth)).toBe(false);
    }
    const bank = { kind: 'creature-bank' as const, id: 'CB1' };
    const token = createToken(bank, { row: 4, col: 5 }, 'token');
    expect(canPlaceGate([a, b, token], acrossBoth)).toBe(false);
  });

  it('should unblock the fields under the gate only', () => {
    const list = [{ ...a, blockedHex: fields(true, true) }, b];
    expect(canPlaceGate(list, acrossBoth)).toBe(true);
    const [placed] = placeGate(list, acrossBoth);
    expect(placed.blockedHex.filter((blocked) => !blocked)).toHaveLength(1);
  });

  it('should use the tile that is drawn on top', () => {
    const below = { ...a, id: 'below', creaturebanks: fields('CB1', 'CB1') };
    expect(canPlaceGate([a, b, below], acrossBoth)).toBe(false);
    const placed = placeGate([below, a, b], acrossBoth);
    expect(placed[0]).toEqual(below);
    expect(summary(placed)).toEqual([acrossBoth]);
  });

  it('should turn to the first rotation that fits', () => {
    const gate = { row: 5, col: 3, rotation: 2 };
    // 0 and 5 fit
    expect(fittingGate([a, c], gate)?.rotation).toBe(0);
    expect(fittingGate([a, c], { ...gate, rotation: 4 })?.rotation).toBe(5);
    expect(turnedGate([a, c], gate)?.rotation).toBe(5);
    expect(turnedGate([a, c], { ...gate, rotation: 5 })?.rotation).toBe(0);
    expect(turnedGate([a, b], acrossBoth)).toBeUndefined();
    expect(fittingGate([a, c], { ...gate, row: 4 })).toBeUndefined();
    expect(fittingGate([a], gate)).toBeUndefined();
  });

  it('should point the surface half in a direction', () => {
    const gate = { row: 5, col: 3, rotation: 0 };
    const start = cellPosition(gate);
    for (let rotation = 0; rotation < 6; rotation++) {
      const surface = cellPosition(gateCells({ ...gate, rotation })[1]);
      const towards = { x: surface.x - start.x, y: surface.y - start.y };
      expect(gateRotationTowards(towards)).toBe(rotation);
    }
  });

  it('should suggest a place that connects a tile to another one', () => {
    expect(gateFromTile([a, b], 'a')).toEqual(acrossBoth);
    expect(gateFromTile([a, b], 'b')).toEqual({ row: 4, col: 5, rotation: 2 });
    expect(gateFromTile([a], 'a')).toBeUndefined();
    expect(gateFromTile(placeGate([a, b], acrossBoth), 'a')).toBeUndefined();
  });
});

describe('moving a tile with a gate', () => {
  it('should leave a gate where it is when it still fits', () => {
    const list = moveTile(placeGate([a, b], acrossBoth), { ...a, rotation: 2 });
    expect(summary(list)).toEqual([acrossBoth]);
    expect(list[0].mapLocations.filter(Boolean)).toHaveLength(1);
    expect(list).toEqual(placeGate([{ ...a, rotation: 2 }, b], acrossBoth));
  });

  it('should take the half along when the gate does not fit', () => {
    const placed = placeGate([a, b], acrossBoth);
    const moved = { ...placed[0], row: 9 };
    expect(moveTile(placed, moved)).toEqual([moved, placed[1]]);

    const underground = placed[0].mapLocations.indexOf(GATE_UNDERGROUND);
    const other = [0, 1, 2, 3, 4, 5, 6].filter((i) => i !== underground);
    const banks = [
      { ...placed[0], creaturebanks: fields('CB1', '', ...other) },
      placed[1],
    ];
    const turned = { ...banks[0], rotation: 2 };
    expect(moveTile(banks, turned)).toEqual([turned, banks[1]]);
  });

  it('should keep all blocked fields through a full turn', () => {
    const [placed, other] = placeGate([a, b], acrossBoth);
    const underground = placed.mapLocations.indexOf(GATE_UNDERGROUND);
    const start = [
      {
        ...placed,
        blockedHex: placed.blockedHex.map(
          (_, i) => i !== underground
        ) as TileHexArray<boolean>,
      },
      other,
    ];
    let list = start;
    for (let i = 0; i < 6; i++) {
      list = moveTile(list, {
        ...list[0],
        rotation: (list[0].rotation + 1) % 6,
      });
      expect(list[0].blockedHex).toEqual(start[0].blockedHex);
    }
    expect(list).toEqual(start);
  });

  it('should take a gate along that lies on the tile only', () => {
    const placed = placeGate([a, b], { row: 4, col: 3, rotation: 5 });
    expect(summary(moveTile(placed, { ...placed[0], rotation: 2 }))).toEqual([
      { row: 4, col: 3, rotation: 0 },
    ]);
    expect(summary(moveTile(placed, { ...placed[0], row: 10 }))).toEqual([
      { row: 10, col: 3, rotation: 5 },
    ]);
  });

  it('should be a single change in the store', () => {
    const store = TestBed.inject(TileMapStore);
    store.setTileList(placeGate([a, b], acrossBoth));
    store.updateTile({ ...store.tileList()[0], rotation: 3 });
    expect(store.gates()).toHaveLength(1);
    expect(store.pieceCells()).toEqual(new Set(['4.4', '4.5']));
  });
});

describe('GatePlacementService', () => {
  let store: InstanceType<typeof TileMapStore>;
  let placement: GatePlacementService;

  beforeEach(() => {
    store = TestBed.inject(TileMapStore);
    placement = TestBed.inject(GatePlacementService);
    store.setTileList([a, b]);
  });

  it('should show a gate that fits, close to the wanted rotation', () => {
    store.setTileList([a, c]);
    placement.startNew({ row: 5, col: 3, rotation: 0 });
    expect(placement.preview()?.fits).toBe(true);
    placement.moveTo({ row: 5, col: 3 }, 4);
    expect(placement.preview()?.gate.rotation).toBe(5);
    placement.moveTo({ row: 4, col: 4 });
    expect(placement.preview()).toEqual({
      gate: { row: 4, col: 4, rotation: 0 },
      fits: true,
    });
  });

  it('should not change the map until the gate is placed', () => {
    const before = store.tileList();
    placement.startNew(acrossBoth);
    placement.moveTo({ row: 4, col: 3 });
    expect(placement.preview()?.fits).toBe(false);
    expect(placement.place()).toBe(false);
    expect(placement.isActive()).toBe(true);
    placement.cancel();
    expect(store.tileList()).toBe(before);

    placement.startNew(acrossBoth);
    expect(placement.place()).toBe(true);
    expect(placement.isActive()).toBe(false);
    expect(store.gates()).toHaveLength(1);
  });

  it('should move a gate to a place that overlaps the old one', () => {
    store.setTileList(placeGate([a, c], { row: 5, col: 3, rotation: 5 }));
    placement.startMove(store.gates()[0], { x: 0, y: 0 });
    placement.moveTo({ row: 4, col: 4 });
    expect(placement.place()).toBe(true);
    expect(summary(store.tileList())).toEqual([
      { row: 4, col: 4, rotation: 0 },
    ]);
  });

  it('should stop when the moved gate is gone', () => {
    store.setTileList(placeGate([a, b], acrossBoth));
    placement.startMove(store.gates()[0], { x: 0, y: 0 });
    store.setTileList([]);
    expect(placement.isActive()).toBe(false);
    expect(placement.place()).toBe(false);
  });
});
