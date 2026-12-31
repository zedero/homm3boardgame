import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { Store } from '@ngrx/store';
import * as zlib from 'pako';
import { Data, DeflateFunctionOptions } from 'pako';
import { TileMapStore } from '../../../../../domain/state/tile-map/tile-map.reducer';
import { placeGate } from '../../../../../util/gates/gates';
import { isToken } from '../../../../../util/tokens/tokens';
import { ImportExportComponent } from './import-export.component';

const options = { to: 'string' } as DeflateFunctionOptions;
const encode = (map: unknown) =>
  btoa(zlib.deflate(JSON.stringify(map), options) as unknown as string);
const decode = (map: string) =>
  JSON.parse(
    zlib.inflate(atob(map) as unknown as Data, options) as unknown as string
  );

const currentTile = {
  row: 4,
  col: 5,
  tileId: 'S0',
  id: 'A',
  cubes: [0, 0, 1, 0, 0, 0, 0],
  creaturebanks: ['', 'CB1', '', '', '', '', ''],
  mapLocations: ['', '', '', '', '', '', 'monolith-2w-01a'],
  fieldReplacementRotations: [0, 2, 0, 0, 0, 0, 0],
  hero: ['', '', '', '', '', '', ''],
  rotation: 3,
  suggestedPlacement: true,
  blockedHex: [true, false, false, false, false, false, false],
  faction: 'castle',
};

describe('import and export', () => {
  let store: InstanceType<typeof TileMapStore>;
  let component: ImportExportComponent;

  const importMap = (map: unknown) => {
    component.importValue.set(encode(map));
    component.import();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: Store, useValue: {} },
      ],
    });
    store = TestBed.inject(TileMapStore);
    store.setTileList([]);
    component = TestBed.runInInjectionContext(
      () =>
        new ImportExportComponent(
          TestBed.inject(Store),
          TestBed.inject(MatDialogRef)
        )
    );
  });

  it('should export an unmodified map with exactly the same JSON', () => {
    importMap([currentTile]);
    expect(JSON.stringify(store.tileList())).toBe(
      JSON.stringify([currentTile])
    );
    expect(component.exportValue()).toBe(encode([currentTile]));
  });

  it('should load a map in the old format', () => {
    const old = {
      row: 2,
      col: 3,
      tileId: 'F0',
      id: 'B',
      cubes: [0, 0, 0, 0, 0, 0, 0],
      hero: [0, 0, 0, 0, 0, 0, 0],
      rotation: 1,
    };
    importMap([old]);
    expect(decode(component.exportValue())).toEqual([
      {
        ...old,
        hero: ['', '', '', '', '', '', ''],
        creaturebanks: ['', '', '', '', '', '', ''],
        mapLocations: ['', '', '', '', '', '', ''],
        fieldReplacementRotations: [0, 0, 0, 0, 0, 0, 0],
        suggestedPlacement: false,
        blockedHex: [false, false, false, false, false, false, false],
        faction: '',
      },
    ]);
  });

  it('should keep tokens and gates, in the format that tiles have', () => {
    importMap([currentTile]);
    store.addToken({ kind: 'creature-bank', id: 'CB1' }, { row: 1, col: 1 });
    store.setTileList(
      placeGate(store.tileList(), { row: 4, col: 4, rotation: 5 })
    );
    expect(store.gates()).toHaveLength(1);
    const before = store.tileList();
    const exported = component.exportValue();

    for (const entry of decode(exported)) {
      expect(Object.keys(entry).sort()).toEqual(
        Object.keys(currentTile).sort()
      );
    }

    store.setTileList([]);
    component.importValue.set(exported);
    component.import();
    expect(store.tileList()).toEqual(before);
    expect(store.tileList().map(isToken)).toEqual([false, true]);
    expect(component.exportValue()).toBe(exported);
  });
});
