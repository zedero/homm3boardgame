import { Component, computed, input } from '@angular/core';
import { CENTER_FIELD } from '../../util/hex-grid/hex-grid';
import { Tile } from '../../util/types/tile';
import { CreatureBankComponent } from '../creature-bank/creature-bank.component';
import { MapLocationComponent } from '../map-location/map-location.component';

/** Draws a free-standing token. */
@Component({
  selector: 'app-token',
  imports: [CreatureBankComponent, MapLocationComponent],
  templateUrl: './token.component.html',
  styleUrl: './token.component.scss',
})
export class TokenComponent {
  token = input.required<Tile>();

  protected field = CENTER_FIELD;
  protected rotation = computed(
    () =>
      this.token().rotation +
      this.token().fieldReplacementRotations[CENTER_FIELD]
  );
}
