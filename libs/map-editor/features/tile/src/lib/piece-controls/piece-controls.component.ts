import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
} from '@angular/core';
import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { MatDialog } from '@angular/material/dialog';
import { Cell, cellPosition } from '../../../../../util/hex-grid/hex-grid';
import { isMapShortcut } from '../../../../../util/shortcuts/shortcuts';

/** The controls of a piece that lies on the map: a token or a whole gate. */
@Component({
  selector: 'feature-piece-controls',
  imports: [CdkDragHandle],
  templateUrl: './piece-controls.component.html',
  styleUrl: './piece-controls.component.scss',
})
export class PieceControlsComponent {
  private element: HTMLElement = inject(ElementRef).nativeElement;
  private dialog = inject(MatDialog);

  /** The hexes of the piece. The first one is at the corner of this element. */
  cells = input.required<Cell[]>();
  /** Shades the piece instead, while it is being moved. */
  moving = input(false);

  grab = output<PointerEvent>();
  turn = output<void>();
  delete = output<void>();

  protected hexes = computed(() => {
    const positions = this.cells().map(cellPosition);
    return positions.map(({ x, y }) => ({
      x: x - positions[0].x,
      y: y - positions[0].y,
    }));
  });

  @HostListener('document:keydown', ['$event'])
  protected onKey(event: KeyboardEvent) {
    if (
      event.key === 'Delete' &&
      !this.moving() &&
      this.element.matches(':hover') &&
      isMapShortcut(event, this.dialog)
    ) {
      this.delete.emit();
    }
  }
}
