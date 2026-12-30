import { TestBed } from '@angular/core/testing';
import { DataConfigService } from '@homm3boardgame/config';
import { TileMapStore } from '../../../../../domain/state/tile-map/tile-map.reducer';
import { TileMapService } from '../../../../../domain/state/tile-map/tile-map.service';
import { placeGate } from '../../../../../util/gates/gates';
import { createToken, TokenContent } from '../../../../../util/tokens/tokens';
import { BASE_TILE, Tile, TileHexArray } from '../../../../../util/types/tile';

const tile = (row: number, col: number, values: Partial<Tile> = {}): Tile => ({
  ...BASE_TILE,
  id: `${row}.${col}`,
  tileId: 'F0',
  row,
  col,
  ...values,
});
const token = (row: number, col: number, content: TokenContent) =>
  createToken(content, { row, col }, `token ${row}.${col}`);
const bank: TokenContent = { kind: 'creature-bank', id: 'CB1' };
const monolith = (id: string): TokenContent => ({ kind: 'map-location', id });

describe('TileMapService with tokens', () => {
  let store: InstanceType<typeof TileMapStore>;
  let service: TileMapService;

  const isValid = (...tileList: Tile[]) => {
    store.setTileList(tileList);
    return service.isValid();
  };
  const cells = () => store.tileList().map(({ row, col }) => [row, col]);

  // The service converts the imported JSON in place, so it is only created once.
  const config = new DataConfigService();

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: DataConfigService, useValue: config }],
    });
    store = TestBed.inject(TileMapStore);
    service = TestBed.inject(TileMapService);
  });

  it('should make only the hexes of a token walkable', () => {
    const walkable = (entry: Tile) => [
      ...service.generateWalkableCellsList([entry]),
    ];
    expect(walkable(token(5, 5, bank))).toEqual(['5.5']);
    expect(walkable(tile(5, 5))).toHaveLength(7);
  });

  it('should need a connection to the token', () => {
    expect(isValid(tile(4, 4), token(4, 6, bank))).toBe(true);
    expect(isValid(tile(4, 4), token(4, 8, bank))).toBe(false);
  });

  it('should let a token connect two tiles', () => {
    expect(isValid(tile(4, 3), tile(4, 7))).toBe(false);
    expect(isValid(tile(4, 3), tile(4, 7), token(4, 5, bank))).toBe(true);
  });

  it('should let a token open a blocked field', () => {
    const blockedHex = Array(7).fill(true) as TileHexArray<boolean>;
    const blocked = tile(4, 6, { blockedHex });
    expect(isValid(tile(4, 3), blocked)).toBe(false);
    expect(isValid(tile(4, 3), blocked, token(4, 5, bank))).toBe(true);
  });

  it('should connect distant tiles with a pair of monoliths', () => {
    const near = tile(2, 2);
    const far = tile(8, 8);
    const entrance = token(2, 4, monolith('monolith-1w-01-in'));
    const exit = token(8, 10, monolith('monolith-1w-01-out'));
    const other = token(8, 10, monolith('monolith-1w-02-out'));
    expect(isValid(near, far)).toBe(false);
    expect(isValid(near, far, entrance, exit)).toBe(true);
    expect(isValid(near, far, entrance, other)).toBe(false);
  });

  it('should let a gate open the blocked fields under it', () => {
    const blockedHex = Array(7).fill(true) as TileHexArray<boolean>;
    const tiles = [tile(4, 3, { blockedHex }), tile(4, 6, { blockedHex })];
    expect(isValid(...tiles)).toBe(false);
    const gate = { row: 4, col: 4, rotation: 5 };
    expect(isValid(...placeGate(tiles, gate))).toBe(true);
  });

  it('should move tiles and tokens together', () => {
    store.setGrid(12, 14);
    store.setTileList([tile(4, 4), token(5, 6, bank)]);
    service.moveAllUpRight();
    expect(cells()).toEqual([
      [3, 4],
      [4, 7],
    ]);
    service.moveDownLeft();
    expect(cells()).toEqual([
      [4, 4],
      [5, 6],
    ]);
    service.moveAllLeft();
    service.moveAllRight();
    service.moveAllRight();
    expect(cells()).toEqual([
      [4, 5],
      [5, 7],
    ]);
  });

  it('should keep tiles and tokens on the grid', () => {
    store.setGrid(8, 12);
    store.setTileList([tile(4, 4), token(0, 0, bank)]);
    service.moveAllLeft();
    service.moveAllUpRight();
    expect(cells()[1]).toEqual([0, 0]);

    for (let i = 0; i < 20; i++) service.moveAllRight();
    expect(cells()[0]).toEqual([4, 10]);
    for (let i = 0; i < 20; i++) service.moveDownLeft();
    expect(cells()[0][0]).toBe(6);

    store.setTileList([token(7, 3, bank), token(6, 11, bank)]);
    service.moveDownLeft();
    service.moveAllRight();
    expect(cells()).toEqual([
      [7, 3],
      [6, 11],
    ]);
  });
});
