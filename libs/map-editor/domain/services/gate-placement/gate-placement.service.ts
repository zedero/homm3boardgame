import { computed, inject, Injectable, signal } from '@angular/core';
import {
  fittingGate,
  Gate,
  placeGate,
  PlacedGate,
  removeGate,
} from '../../../util/gates/gates';
import { Cell, cellId, isOnGrid } from '../../../util/hex-grid/hex-grid';
import { TileMapStore } from '../../state/tile-map/tile-map.reducer';

interface Placement {
  /** The gate that is being moved, or null for a new one. */
  origin: PlacedGate | null;
  /** The cell for the underground half. */
  cell: Cell | null;
  /** The rotation to use if it fits. */
  rotation: number;
}

const isSameGate = (a: Gate, b: Gate) =>
  cellId(a) === cellId(b) && a.rotation === b.rotation;

/**
 * Placing or moving a Subterranean Gate. The map only changes when the gate is
 * put down.
 */
@Injectable({
  providedIn: 'root',
})
export class GatePlacementService {
  private signalStore = inject(TileMapStore);
  private state = signal<Placement | null>(null);

  /** Null when nothing is being placed, or when the moved gate is gone. */
  private placement = computed(() => {
    const state = this.state();
    const origin = state?.origin;
    return origin &&
      !this.signalStore.gates().some((gate) => isSameGate(gate, origin))
      ? null
      : state;
  });

  /** The map without the gate that is being moved. */
  private tileList = computed(() => {
    const origin = this.placement()?.origin;
    const tileList = this.signalStore.tileList();
    return origin ? removeGate(tileList, origin) : tileList;
  });

  readonly isActive = computed(() => this.placement() !== null);
  readonly origin = computed(() => this.placement()?.origin ?? null);

  /** The gate at the pointer, turned so that it fits if that is possible. */
  readonly preview = computed(() => {
    const placement = this.placement();
    if (!placement?.cell) {
      return null;
    }
    const gate = { ...placement.cell, rotation: placement.rotation };
    const fitting = fittingGate(this.tileList(), gate);
    return { gate: fitting ?? gate, fits: !!fitting };
  });

  /**
   * While a gate is dragged: the pointer's position on it, in pixels from the
   * corner of the underground half.
   */
  grabbedAt: { x: number; y: number } | null = null;

  /** Starts with a new gate, shown at the given place. */
  startNew({ row, col, rotation }: Gate) {
    this.grabbedAt = null;
    this.state.set({ origin: null, cell: { row, col }, rotation });
  }

  /** Starts to move a gate that is on the map. */
  startMove(origin: PlacedGate, grabbedAt: { x: number; y: number }) {
    const { row, col, rotation } = origin;
    this.grabbedAt = grabbedAt;
    this.state.set({ origin, cell: { row, col }, rotation });
  }

  /** Without a rotation, the gate stays turned as it is. */
  moveTo(cell: Cell, rotation = this.placement()?.rotation ?? 0) {
    const placement = this.placement();
    const target = isOnGrid(cell, this.signalStore.grid()) ? cell : null;
    const isSameCell =
      target && placement?.cell
        ? cellId(target) === cellId(placement.cell)
        : target === placement?.cell;
    if (placement && !(isSameCell && rotation === placement.rotation)) {
      this.state.set({ ...placement, cell: target, rotation });
    }
  }

  /** Puts the gate down if it fits. Returns whether it did. */
  place(): boolean {
    const preview = this.preview();
    if (!preview?.fits) {
      return false;
    }
    this.signalStore.setTileList(placeGate(this.tileList(), preview.gate));
    this.cancel();
    return true;
  }

  cancel() {
    this.grabbedAt = null;
    this.state.set(null);
  }
}
