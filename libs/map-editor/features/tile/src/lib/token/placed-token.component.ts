import { Component, inject, input, linkedSignal } from '@angular/core';
import { CdkDrag, CdkDragEnd } from '@angular/cdk/drag-drop';
import { TileMapStore } from '../../../../../domain/state/tile-map/tile-map.reducer';
import { TokenComponent } from '../../../../../ui/token/token.component';
import {
  cellPosition,
  isOnGrid,
  nearestCell,
} from '../../../../../util/hex-grid/hex-grid';
import { Tile } from '../../../../../util/types/tile';
import { PieceControlsComponent } from '../piece-controls/piece-controls.component';

/** A free-standing token on the map, with its controls. */
@Component({
  selector: 'feature-placed-token',
  imports: [CdkDrag, PieceControlsComponent, TokenComponent],
  templateUrl: './placed-token.component.html',
  styleUrl: './placed-token.component.scss',
})
export class PlacedTokenComponent {
  private signalStore = inject(TileMapStore);

  token = input.required<Tile>();

  protected position = linkedSignal(() => cellPosition(this.token()));

  protected drop(event: CdkDragEnd) {
    const cell = nearestCell(event.source.getFreeDragPosition());
    if (isOnGrid(cell, this.signalStore.grid())) {
      this.signalStore.updateTile({ ...this.token(), ...cell });
    }
    // Also moves it back when it was dropped outside the grid.
    this.position.set(cellPosition(this.token()));
  }

  protected turn() {
    this.signalStore.updateTile({
      ...this.token(),
      rotation: (this.token().rotation + 1) % 6,
    });
  }

  protected delete() {
    this.signalStore.deleteTile(this.token().id);
  }
}
