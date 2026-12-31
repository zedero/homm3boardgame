import { Component, computed, ElementRef, inject, input } from '@angular/core';
import { GatePlacementService } from '../../../../../domain/services/gate-placement/gate-placement.service';
import { TileMapStore } from '../../../../../domain/state/tile-map/tile-map.reducer';
import {
  gateCells,
  placeGate,
  PlacedGate,
  removeGate,
  turnedGate,
} from '../../../../../util/gates/gates';
import { cellId, cellPosition } from '../../../../../util/hex-grid/hex-grid';
import { PieceControlsComponent } from '../piece-controls/piece-controls.component';

/** The controls of a whole Subterranean Gate. The tiles draw its two halves. */
@Component({
  selector: 'feature-placed-gate',
  imports: [PieceControlsComponent],
  template: `<feature-piece-controls
    [cells]="cells()"
    [moving]="isMoving()"
    (grab)="grab($event)"
    (turn)="turn()"
    (delete)="delete()"
  ></feature-piece-controls>`,
  styleUrl: './placed-gate.component.scss',
  host: { '[style.translate]': 'offset()' },
})
export class PlacedGateComponent {
  private signalStore = inject(TileMapStore);
  private placement = inject(GatePlacementService);
  private element: HTMLElement = inject(ElementRef).nativeElement;

  gate = input.required<PlacedGate>();

  protected cells = computed(() => gateCells(this.gate()));
  protected offset = computed(() => {
    const { x, y } = cellPosition(this.gate());
    return `${x}px ${y}px`;
  });
  protected isMoving = computed(() => {
    const origin = this.placement.origin();
    return !!origin && cellId(origin) === cellId(this.gate());
  });

  /** The gate placer follows the pointer from here on. */
  protected grab(event: PointerEvent) {
    if (event.button === 0) {
      const { left, top } = this.element.getBoundingClientRect();
      this.placement.startMove(this.gate(), {
        x: event.clientX - left,
        y: event.clientY - top,
      });
    }
  }

  protected turn() {
    const gate = this.gate();
    const tileList = removeGate(this.signalStore.tileList(), gate);
    const next = turnedGate(tileList, gate);
    if (next) {
      this.signalStore.setTileList(placeGate(tileList, next));
    }
  }

  protected delete() {
    this.signalStore.setTileList(
      removeGate(this.signalStore.tileList(), this.gate())
    );
  }
}
