import { ApplicationRef, effect, inject, Injectable } from '@angular/core';
import * as htmlToImage from 'html-to-image';
import * as zlib from 'pako';
import { Data, DeflateFunctionOptions } from 'pako';
import { contentCropOptions } from '../../features/placed-tiles/src/lib/placed-tiles/placed-tiles.effects';
import { Tile } from '../../util/types/tile';
import {
  initialTileMapState,
  TileMapStore,
} from '../state/tile-map/tile-map.reducer';
import { TileMapService } from '../state/tile-map/tile-map.service';
import { embedOrigin } from './embed-mode';

const SOURCE = 'homm3-map-editor';

/** The tile images hold about twice the pixels they are drawn at. */
const MAX_PIXEL_RATIO = 2;

/** What the page around the editor sends. */
type HostMessage =
  /** Replaces the map; `map` is an Import / Export string, or '' for an empty map. */
  | { type: 'load'; map: string }
  /** Asks for the map; the image is at most `maxWidth` pixels wide. */
  | { type: 'export'; maxWidth?: number };

/** What the editor sends to it. */
type EditorMessage =
  /** The editor listens. */
  | { type: 'ready' }
  /** Sent after every change; `dirty` compares with the last loaded map. */
  | { type: 'state'; dirty: boolean; empty: boolean }
  /** The answer to `export`: a PNG and its Import / Export string. */
  | { type: 'map'; png: ArrayBuffer; map: string }
  | { type: 'failed'; step: HostMessage['type'] };

const pakoOptions = { to: 'string' } as DeflateFunctionOptions;

const encode = (tileList: Tile[]): string =>
  btoa(
    zlib.deflate(JSON.stringify(tileList), pakoOptions) as unknown as string
  );

const decode = (map: string): Tile[] =>
  JSON.parse(
    zlib.inflate(atob(map) as unknown as Data, pakoOptions) as unknown as string
  );

/** Talks to the page that shows the editor in an iframe. Idle in normal use. */
@Injectable({
  providedIn: 'root',
})
export class EmbedService {
  private signalStore = inject(TileMapStore);
  private tileMapService = inject(TileMapService);
  private appRef = inject(ApplicationRef);
  private loaded = JSON.stringify([]);

  constructor() {
    if (embedOrigin === null) {
      return;
    }
    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source === window.parent && event.origin === embedOrigin) {
        this.receive(event.data);
      }
    });
    effect(() => {
      const tileList = this.signalStore.tileList();
      this.send({
        type: 'state',
        dirty: JSON.stringify(tileList) !== this.loaded,
        empty: tileList.length === 0,
      });
    });
    this.send({ type: 'ready' });
  }

  private receive(message: HostMessage | null) {
    if (message?.type === 'load') {
      this.load(message.map);
    } else if (message?.type === 'export') {
      this.export(message.maxWidth);
    }
  }

  private load(map: string) {
    try {
      const tileList = map
        ? this.tileMapService.updateTileListData(decode(map))
        : [];
      const { rows, columns } = initialTileMapState.grid;
      this.signalStore.setGrid(
        Math.max(rows, ...tileList.map((tile) => tile.row + 2)),
        Math.max(columns, ...tileList.map((tile) => tile.col + 2))
      );
      this.loaded = JSON.stringify(tileList);
      this.signalStore.setTileList(tileList);
    } catch (error) {
      console.error('The map could not be loaded', error);
      this.send({ type: 'failed', step: 'load' });
    }
  }

  private async export(maxWidth = Infinity) {
    try {
      // A load may not be on screen yet: one pass creates the tiles, the next
      // one moves them to their cells.
      this.appRef.tick();
      this.appRef.tick();
      const node = document.getElementById('placedTiles');
      const map = encode(this.signalStore.tileList());
      const options = node ? contentCropOptions(node) : {};
      if (!node || !options.width) {
        throw new Error('There is no map to draw');
      }
      const blob = await htmlToImage.toBlob(node, {
        ...options,
        // The buttons of a tile under the pointer are not part of the map.
        filter: (element) => !element.classList?.contains('controls'),
        pixelRatio: Math.min(MAX_PIXEL_RATIO, maxWidth / options.width),
      });
      if (!blob) {
        throw new Error('The canvas could not be encoded');
      }
      this.send({ type: 'map', png: await blob.arrayBuffer(), map });
    } catch (error) {
      console.error('The map image could not be made', error);
      this.send({ type: 'failed', step: 'export' });
    }
  }

  private send(message: EditorMessage) {
    window.parent.postMessage(
      { source: SOURCE, ...message },
      embedOrigin as string
    );
  }
}
