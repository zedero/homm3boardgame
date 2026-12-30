import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { GatePlacementService } from '../../../../../domain/services/gate-placement/gate-placement.service';
import { TileMapStore } from '../../../../../domain/state/tile-map/tile-map.reducer';
import { MapLocationComponent } from '../../../../../ui/map-location/map-location.component';
import {
  gateCells,
  gateRotationTowards,
} from '../../../../../util/gates/gates';
import {
  Cell,
  cellId,
  cellPosition,
  HEX_HEIGHT,
  HEX_WIDTH,
  nearestCell,
  ROW_PITCH,
} from '../../../../../util/hex-grid/hex-grid';
import { isMapShortcut } from '../../../../../util/shortcuts/shortcuts';
import {
  GATE_SURFACE,
  GATE_UNDERGROUND,
  uprightRotation,
} from '../../../../../util/tokens/tokens';

/** The pointer has to move this far before a click becomes a drag. */
const DRAG_THRESHOLD = 5;

type Point = Pick<MouseEvent, 'clientX' | 'clientY'>;

/** The gate that follows the pointer, and the banner that explains it. */
@Component({
  selector: 'feature-gate-placer',
  imports: [MapLocationComponent],
  templateUrl: './gate-placer.component.html',
  styleUrl: './gate-placer.component.scss',
  host: {
    '(document:keydown)': 'onKey($event)',
    '(document:contextmenu)': 'onContextMenu($event)',
    '(document:pointermove)': 'onPointerMove($event)',
    '(document:pointerup)': 'onPointerUp()',
    '(document:pointercancel)': 'onPointerCancel()',
  },
})
export class GatePlacerComponent {
  private element: HTMLElement = inject(ElementRef).nativeElement;
  private dialog = inject(MatDialog);
  private signalStore = inject(TileMapStore);
  protected placement = inject(GatePlacementService);

  private isDragging = false;
  private isTouch = false;
  private lastPoint: Point | null = null;

  protected size = computed(() => {
    const { rows, columns } = this.signalStore.grid();
    return {
      width: columns * HEX_WIDTH,
      height: (rows - 1) * ROW_PITCH + HEX_HEIGHT,
    };
  });

  protected hexes = computed(() => {
    const gate = this.placement.preview()?.gate;
    return gate
      ? gateCells(gate).map((cell, half) => {
          const id = half ? GATE_SURFACE : GATE_UNDERGROUND;
          const rotation = uprightRotation(id) + gate.rotation;
          return { ...cellPosition(cell), id, rotation };
        })
      : [];
  });

  constructor() {
    // Scroll events do not bubble, and the page scrolls inside an element.
    document.addEventListener('scroll', this.onScroll, true);
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener('scroll', this.onScroll, true)
    );
  }

  /** For a new gate, or one that was clicked instead of dragged. */
  protected onMapPointer(event: PointerEvent) {
    this.isTouch = event.pointerType === 'touch';
    if (!this.isTouch) {
      this.follow(event);
    }
  }

  protected onMapClick(event: MouseEvent) {
    const cell = this.cellAt(event);
    const preview = this.placement.preview();
    const isOnPreview =
      !!preview?.fits &&
      gateCells(preview.gate).some((other) => cellId(other) === cellId(cell));
    // A touch has no pointer to follow, so the first tap only shows the gate.
    if (!this.isTouch) {
      this.pointTo(event);
      this.placement.place();
    } else if (isOnPreview) {
      this.placement.place();
    } else {
      this.pointTo(event);
    }
  }

  protected onPointerMove(event: PointerEvent) {
    const start = this.placement.grabbedAt;
    const origin = this.placement.origin();
    if (!start || !origin) {
      return;
    }
    const pointer = this.mapPoint(event);
    const corner = { x: pointer.x - start.x, y: pointer.y - start.y };
    const { x, y } = cellPosition(origin);
    this.isDragging ||= Math.hypot(corner.x - x, corner.y - y) > DRAG_THRESHOLD;
    if (this.isDragging) {
      this.placement.moveTo(nearestCell(corner));
    }
  }

  protected onPointerUp() {
    if (this.isDragging && !this.placement.place()) {
      this.placement.cancel();
    }
    this.placement.grabbedAt = null;
    this.isDragging = false;
  }

  protected onPointerCancel() {
    if (this.placement.grabbedAt) {
      this.placement.cancel();
    }
    this.isDragging = false;
  }

  /** The map moves under a pointer that stays where it is. */
  private onScroll = () => {
    if (this.lastPoint && !this.isTouch && !this.placement.grabbedAt) {
      this.follow(this.lastPoint);
    }
  };

  protected onKey(event: KeyboardEvent) {
    if (
      event.key === 'Escape' &&
      this.placement.isActive() &&
      isMapShortcut(event, this.dialog)
    ) {
      this.cancel();
    }
  }

  protected onContextMenu(event: MouseEvent) {
    // A long touch also asks for the menu, for example while a gate is dragged.
    const isTouch = (event as PointerEvent).pointerType === 'touch';
    if (this.placement.isActive() && !isTouch) {
      event.preventDefault();
      this.cancel();
    }
  }

  private cancel() {
    this.placement.cancel();
    this.isDragging = false;
  }

  private follow(point: Point) {
    this.lastPoint = { clientX: point.clientX, clientY: point.clientY };
    this.pointTo(point);
  }

  /**
   * Shows the underground half at the pointer, and the surface half on the side
   * of the hex that the pointer is closest to.
   */
  private pointTo(point: Point) {
    const cell = this.cellAt(point);
    const pointer = this.mapPoint(point);
    const corner = cellPosition(cell);
    this.placement.moveTo(
      cell,
      gateRotationTowards({
        x: pointer.x - corner.x - HEX_WIDTH / 2,
        y: pointer.y - corner.y - HEX_HEIGHT / 2,
      })
    );
  }

  private cellAt(point: Point): Cell {
    const { x, y } = this.mapPoint(point);
    return nearestCell({ x: x - HEX_WIDTH / 2, y: y - HEX_HEIGHT / 2 });
  }

  private mapPoint({ clientX, clientY }: Point) {
    const { left, top } = this.element.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  }
}
