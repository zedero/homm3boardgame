import {
  cellId,
  cellPosition,
  nearestCell,
} from '../../../../../util/hex-grid/hex-grid';
import {
  createToken,
  isToken,
  GATE_UNDERGROUND,
} from '../../../../../util/tokens/tokens';
import { BASE_TILE, Tile, TileHexArray } from '../../../../../util/types/tile';

const cell = { row: 5, col: 4 };
const bank = createToken({ kind: 'creature-bank', id: 'CB1' }, cell, 'bank');
const monolith = createToken(
  { kind: 'map-location', id: 'monolith-2w-01a' },
  cell,
  'monolith'
);
const placeholder: Tile = { ...BASE_TILE, id: 'placeholder' };

describe('tokens', () => {
  it('should be stored as ordinary tiles without extra fields', () => {
    for (const token of [bank, monolith]) {
      expect(Object.keys(token).sort()).toEqual(Object.keys(BASE_TILE).sort());
      expect(token.tileId).toBe('PLACEHOLDER');
    }
    expect(bank.creaturebanks).toEqual(['', '', '', 'CB1', '', '', '']);
    expect(monolith.mapLocations[3]).toBe('monolith-2w-01a');
  });

  it('should not change the base tile', () => {
    expect(BASE_TILE.mapLocations.every((id) => id === '')).toBe(true);
    expect(BASE_TILE.creaturebanks.every((id) => id === '')).toBe(true);
  });

  it('should be told apart from tiles', () => {
    expect([bank, monolith].every(isToken)).toBe(true);
    expect(isToken(placeholder)).toBe(false);
    expect(isToken({ ...bank, tileId: 'S0' })).toBe(false);
  });

  it('should not include placeholder tiles with other content', () => {
    const banks = ['CB1', '', '', 'CB1', '', '', ''] as TileHexArray<string>;
    const hero = ['x', '', '', '', '', '', ''] as TileHexArray<string>;
    expect(isToken({ ...placeholder, creaturebanks: banks })).toBe(false);
    expect(isToken({ ...bank, hero })).toBe(false);
  });

  it('should not include placeholder tiles with a gate', () => {
    expect(
      isToken(
        createToken({ kind: 'map-location', id: GATE_UNDERGROUND }, cell, 'x')
      )
    ).toBe(false);
  });
});

describe('hex grid', () => {
  it('should find the cell at a position', () => {
    for (const row of [0, 1, 6, 7]) {
      for (const col of [0, 1, 5]) {
        const { x, y } = cellPosition({ row, col });
        const found = [
          nearestCell({ x, y }),
          nearestCell({ x: x + 30, y: y - 20 }),
          nearestCell({ x: x - 30, y: y + 20 }),
        ];
        expect(found.map(cellId)).toEqual(Array(3).fill(`${row}.${col}`));
      }
    }
  });
});
