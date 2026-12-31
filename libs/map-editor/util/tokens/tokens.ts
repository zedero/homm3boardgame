import { CENTER_FIELD, Cell } from '../hex-grid/hex-grid';
import { BASE_TILE, Tile, TileHexArray } from '../types/tile';

// A token is a creature bank, monolith or whirlpool that lies on the grid by
// itself instead of on a field of a tile. It is stored as an ordinary tile
// entry, so that exported maps keep their format and still open in older
// versions of the editor:
// - the tileId is PLACEHOLDER and row/col is the cell of the token,
// - the centre field holds the creature bank or map location,
// - the rotation of the tile turns the token.
//
// The random map generator uses empty PLACEHOLDER entries as temporary tiles.
// Those are not tokens.

const TOKEN_TILE_ID = 'PLACEHOLDER';

export const GATE_UNDERGROUND = 'subterranean-gate-underground';
export const GATE_SURFACE = 'subterranean-gate-surface';

export interface TokenContent {
  kind: 'creature-bank' | 'map-location';
  id: string;
}

/**
 * Map locations that are not offered in lists, although maps can have them: gate
 * halves, because a gate is placed as a whole, and the second token of each pair
 * of two-way monoliths, because it looks and works like the first one.
 */
export const isUnlisted = (mapLocation: string): boolean =>
  /^subterranean-gate-|^monolith-2w-\d+b$/.test(mapLocation);

/**
 * The rotation that shows a map location upright. The images of whirlpools and
 * gates are stored turned. New ones start at this rotation; the images stay as
 * they are, because maps already store rotations for them.
 */
export const uprightRotation = (mapLocation: string): number => {
  if (mapLocation.startsWith('whirlpool-')) {
    return 4;
  }
  return mapLocation.startsWith('subterranean-gate-') ? 1 : 0;
};

/**
 * A placeholder tile that has something on any other field is not a token. It
 * can be left over from a generated map, and must keep all of its fields. A gate
 * only lies on tiles, so a placeholder tile with a gate is not a token either.
 */
export const isToken = (tile: Tile): boolean => {
  if (tile.tileId !== TOKEN_TILE_ID) {
    return false;
  }
  const mapLocation = tile.mapLocations[CENTER_FIELD];
  return (
    !!(tile.creaturebanks[CENTER_FIELD] || mapLocation) &&
    mapLocation !== GATE_UNDERGROUND &&
    mapLocation !== GATE_SURFACE &&
    !tile.cubes.some(Number) &&
    !tile.hero.some(Boolean) &&
    !tile.blockedHex.some(Boolean) &&
    tile.creaturebanks.every((id, i) => !id || i === CENTER_FIELD) &&
    tile.mapLocations.every((id, i) => !id || i === CENTER_FIELD)
  );
};

const centerField = <T>(value: T, others: T) =>
  Array.from({ length: 7 }, (_, i) =>
    i === CENTER_FIELD ? value : others
  ) as TileHexArray<T>;

export const createToken = (
  content: TokenContent,
  { row, col }: Cell,
  id: string
): Tile => {
  const token = { ...BASE_TILE, tileId: TOKEN_TILE_ID, row, col, id };
  return content.kind === 'creature-bank'
    ? { ...token, creaturebanks: centerField(content.id, '') }
    : {
        ...token,
        mapLocations: centerField(content.id, ''),
        fieldReplacementRotations: centerField(uprightRotation(content.id), 0),
      };
};
