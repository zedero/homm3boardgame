export interface Cell {
  row: number;
  col: number;
}

/** Drawn size of one grid hex in pixels, and the distance between two rows. */
export const HEX_WIDTH = 86;
export const HEX_HEIGHT = 100;
export const ROW_PITCH = 74;

/**
 * Field layout inside one physical tile:
 *       0   1
 *     2   3   4
 *       5   6
 * This lists the edge fields clockwise, beginning at the upper-right one.
 */
export const FIELD_BY_SIDE = [1, 4, 6, 5, 2, 0];
export const CENTER_FIELD = 3;

/** [column, row] steps to the neighbours, in the order of FIELD_BY_SIDE. */
const NEIGHBOUR_STEPS = [
  // even rows
  [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
  ],
  // odd rows
  [
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 0],
    [0, -1],
  ],
];

export const cellId = ({ row, col }: Cell): string => `${row}.${col}`;

export const cellNeighbours = ({ row, col }: Cell): Cell[] =>
  NEIGHBOUR_STEPS[row & 1].map(([colStep, rowStep]) => ({
    row: row + rowStep,
    col: col + colStep,
  }));

/** The grid cell under one field of a tile that is turned `rotation` times. */
export const fieldCell = (center: Cell, field: number, rotation = 0): Cell => {
  if (field === CENTER_FIELD) {
    return { row: center.row, col: center.col };
  }
  const side = (FIELD_BY_SIDE.indexOf(field) + rotation) % 6;
  return cellNeighbours(center)[side];
};

export const isOnGrid = (
  { row, col }: Cell,
  grid: { rows: number; columns: number }
): boolean => row >= 0 && row < grid.rows && col >= 0 && col < grid.columns;

/** The top left corner of a cell, in pixels from the corner of the grid. */
export const cellPosition = ({ row, col }: Cell) => ({
  x: col * HEX_WIDTH - (row & 1 ? 0 : HEX_WIDTH / 2),
  y: row * ROW_PITCH,
});

/** The cell whose top left corner is closest to the given one. */
export const nearestCell = ({ x, y }: { x: number; y: number }): Cell => {
  const candidates = [Math.floor(y / ROW_PITCH), Math.ceil(y / ROW_PITCH)].map(
    (row) => {
      const start = cellPosition({ row, col: 0 });
      const cell = { row, col: Math.round((x - start.x) / HEX_WIDTH) };
      const position = cellPosition(cell);
      return {
        cell,
        distance: Math.hypot(position.x - x, position.y - y),
      };
    }
  );
  return candidates[0].distance <= candidates[1].distance
    ? candidates[0].cell
    : candidates[1].cell;
};
