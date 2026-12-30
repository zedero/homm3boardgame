import {
  Component,
  computed,
  effect,
  inject,
  OnInit,
  Signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Store } from '@ngrx/store';
import {
  cellId,
  HEX_HEIGHT,
  HEX_WIDTH,
  ROW_PITCH,
} from '../../../../../util/hex-grid/hex-grid';
import { isToken } from '../../../../../util/tokens/tokens';
import { Tile } from '../../../../../util/types/tile';
import {
  PlacedGateComponent,
  PlacedTokenComponent,
  TileComponent,
} from '@homm3boardgame/tile';
import { TileMapStore } from '../../../../../domain/state/tile-map/tile-map.reducer';

@Component({
  selector: 'placed-tiles',
  standalone: true,
  imports: [
    CommonModule,
    TileComponent,
    PlacedTokenComponent,
    PlacedGateComponent,
  ],
  templateUrl: './placed-tiles.component.html',
  styleUrl: './placed-tiles.component.scss',
})
export class PlacedTilesComponent implements OnInit {
  protected tiles$: Signal<Tile[]>;
  containerHeight$: Signal<string>;
  containerWidth$: Signal<string>;
  protected signalStore = inject(TileMapStore);
  protected isToken = isToken;

  constructor(private store: Store) {
    this.tiles$ = this.signalStore.tileList;
    // The last row and column that something lies on. An empty map keeps the
    // size of one tile.
    const lastRow = computed(() =>
      Math.max(
        1,
        ...this.tiles$().map((tile) =>
          isToken(tile) ? tile.row : tile.row + 1
        )
      )
    );
    const lastColumn = computed(() =>
      Math.max(
        1,
        ...this.tiles$().map((tile) =>
          isToken(tile) ? tile.col : tile.col + 1
        )
      )
    );
    this.containerHeight$ = computed(
      () => lastRow() * ROW_PITCH + HEX_HEIGHT + 'px'
    );
    this.containerWidth$ = computed(
      () => (lastColumn() + 1) * HEX_WIDTH + 'px'
    );
  }

  // A new tile object makes a new component, which moves to its cell. A token
  // keeps its component, so that it stays under the pointer when it is turned.
  protected trackTile = (tile: Tile) => (isToken(tile) ? tile.id : tile);
  protected cellId = cellId;

  ngOnInit() {}
}
