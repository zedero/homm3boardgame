import { effect, inject, Injectable, signal } from '@angular/core';
import { BASE_TILE, Tile, TileHexArray } from '../../../util/types/tile';
import {
  cellId,
  cellNeighbours,
  FIELD_BY_SIDE,
} from '../../../util/hex-grid/hex-grid';
import { isToken } from '../../../util/tokens/tokens';
import { Grid, TileMapStore } from './tile-map.reducer';
import { DataConfigService } from '@homm3boardgame/config';
import { storage } from '../../embed/embed-mode';

const storageKey = 'scenarioCreatorData';

@Injectable({
  providedIn: 'root',
})
export class TileMapService {
  private selectedMap = signal('default');
  private signalStore = inject(TileMapStore);
  private config = inject(DataConfigService);

  saveTileMap(tileList: Tile[], grid: Grid) {
    const save = {
      grid,
      default: tileList,
    };
    storage.setItem(storageKey, JSON.stringify(save));
  }

  loadTileMap() {
    const data = storage.getItem(storageKey);
    if (data) {
      const selectedMap = JSON.parse(data)?.[this.selectedMap()];
      if (selectedMap) {
        // this.updateTileListData(selectedMap);
        this.signalStore.setTileList(this.updateTileListData(selectedMap));
      }

      const grid = JSON.parse(data)['grid'];
      if (grid) {
        this.signalStore.setGrid(grid.rows, grid.columns);
      }
    }
  }

  updateTileListData(tileList: Tile[]) {
    const updatedTileList = tileList.map((tile) => {
      return {
        ...BASE_TILE,
        ...tile,
      };
    });

    // make sure that the 0 for heroes in the old format is converted to string
    return updatedTileList.map((tile) => {
      const hero = tile.hero.map((hero) => {
        // @ts-ignore
        if (hero === 0) {
          return '';
        }
        return hero;
      }) as TileHexArray<string>;
      return {
        ...tile,
        hero,
      };
    });
  }

  isValid() {
    const tileList = this.signalStore.tileList();
    const walkable = this.generateWalkableCellsList(tileList);

    if (!tileList.length) {
      return true;
    }

    const teleportLinks = this.generateTeleportLinks(tileList);
    const start = tileList[0].row + '.' + tileList[0].col;
    const frontier: string[] = [start];
    const reached = new Set<string>([start]);

    while (frontier.length > 0) {
      const current = frontier.shift() as string;
      const pos = current.split('.').map((a: string) => Number(a));
      const row = pos[0];
      const col = pos[1];

      const normalNeighbours = this.getCellNeighbours(row, col);
      const teleportNeighbours = [...(teleportLinks.get(current) ?? [])];

      [...normalNeighbours, ...teleportNeighbours].forEach((next: string) => {
        if (!reached.has(next) && walkable.has(next)) {
          frontier.push(next);
          reached.add(next);
        }
      });
    }

    return reached.size === walkable.size;
  }

  generateWalkableCellsList(tileList: Tile[]) {
    const walkableCells = new Set<string>();

    // Six-value legacy blocked arrays are clockwise, beginning at upper-right.
    // Seven-value Sea/Subterranean arrays are field-index based.
    tileList.forEach((tile) => {
      if (isToken(tile)) {
        walkableCells.add(cellId(tile));
        return;
      }

      const rawBlocked = this.config.TILES()[tile.tileId]?.blocked ?? [];
      const staticBlockedBySide =
        rawBlocked.length === 7
          ? FIELD_BY_SIDE.map((cellIndex) => !!rawBlocked[cellIndex])
          : Array.from({ length: 6 }, (_, index) => !!rawBlocked[index]);

      const cells = this.getCellNeighbours(tile.row, tile.col);
      walkableCells.add(tile.row + '.' + tile.col);

      cells.forEach((cell: string, worldSideIndex: number) => {
        const localSideIndex = (worldSideIndex + 6 - tile.rotation) % 6;
        const fieldIndex = FIELD_BY_SIDE[localSideIndex];

        const hasReplacement =
          !!tile.creaturebanks?.[fieldIndex] ||
          !!tile.mapLocations?.[fieldIndex];
        const manuallyBlocked = !!tile.blockedHex?.[fieldIndex];
        const staticallyBlocked = staticBlockedBySide[localSideIndex];

        // For structural map validity, a replacement supersedes the printed or
        // manually blocked field at that edge.
        if (hasReplacement || (!staticallyBlocked && !manuallyBlocked)) {
          walkableCells.add(cell);
        }
      });
    });

    return walkableCells;
  }

  generateTeleportLinks(tileList: Tile[]) {
    const links = new Map<string, Set<string>>();
    const groups = new Map<string, Set<string>>();

    const addToGroup = (group: string, tile: Tile) => {
      if (!groups.has(group)) {
        groups.set(group, new Set<string>());
      }
      groups.get(group)?.add(tile.row + '.' + tile.col);
    };

    tileList.forEach((tile) => {
      (tile.mapLocations ?? []).forEach((location) => {
        if (!location) {
          return;
        }

        const twoWay = location.match(/^monolith-2w-(\d{2})[ab]$/);
        if (twoWay) {
          addToGroup(`monolith-2w-${twoWay[1]}`, tile);
          return;
        }

        const oneWay = location.match(/^monolith-1w-(\d{2})-(?:in|out)$/);
        if (oneWay) {
          // isValid() is a structural connectivity check. Because its start tile
          // is arbitrary, one-way pairs are treated as weak/undirected links here.
          addToGroup(`monolith-1w-${oneWay[1]}`, tile);
          return;
        }

        if (location.startsWith('whirlpool-')) {
          // Every Whirlpool can lead to another Whirlpool; the die determines
          // which target is used during actual play.
          addToGroup('whirlpool-network', tile);
        }
      });
    });

    const addLink = (from: string, to: string) => {
      if (from === to) {
        return;
      }
      if (!links.has(from)) {
        links.set(from, new Set<string>());
      }
      links.get(from)?.add(to);
    };

    groups.forEach((positions) => {
      const nodes = [...positions];
      for (const from of nodes) {
        for (const to of nodes) {
          addLink(from, to);
        }
      }
    });

    return links;
  }

  getCellNeighbours(row: number, col: number): string[] {
    return cellNeighbours({ row, col }).map(cellId);
  }

  moveAllUpLeft() {
    this.moveAll(-1, -1);
  }

  moveAllUpRight() {
    this.moveAll(-1, 1);
  }

  moveAllLeft() {
    this.moveAll(0, -1);
  }

  moveAllRight() {
    this.moveAll(0, 1);
  }

  moveDownLeft() {
    this.moveAll(1, -1);
  }

  moveDownRight() {
    this.moveAll(1, 1);
  }

  /** Moves the whole map by one hex, unless something would leave the grid. */
  private moveAll(rowStep: -1 | 0 | 1, side: -1 | 1) {
    const tileList = this.signalStore.tileList();
    const { rows, columns } = this.signalStore.grid();
    const tiles = tileList.filter((tile) => !isToken(tile));
    const tokens = tileList.filter(isToken);

    const isBlocked =
      (rowStep === -1 &&
        (tiles.some((tile) => tile.row <= 1) ||
          tokens.some((token) => token.row <= 0))) ||
      (rowStep === 1 &&
        (tiles.some((tile) => tile.row >= rows - 2) ||
          tokens.some((token) => token.row >= rows - 1))) ||
      (side === -1 &&
        (tiles.some((tile) => tile.col <= 2) ||
          tokens.some((token) => token.col <= 0))) ||
      (side === 1 &&
        (tiles.some((tile) => tile.col >= columns - 2) ||
          tokens.some((token) => token.col >= columns - 1)));
    if (isBlocked) {
      return;
    }

    this.signalStore.setTileList(
      tileList.map((tile) => {
        // A diagonal step only changes the column in every other row.
        const isOddRow = !!(tile.row & 1);
        const changesColumn = rowStep === 0 || isOddRow === (side === 1);
        return {
          ...tile,
          row: tile.row + rowStep,
          col: tile.col + (changesColumn ? side : 0),
        };
      })
    );
  }

  constructor() {
    this.loadTileMap();
    effect(() => {
      this.saveTileMap(this.signalStore.tileList(), this.signalStore.grid());
    });
  }
}
