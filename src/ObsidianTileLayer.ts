import { loggedRequestUrl as requestUrl } from "places-shared/utils";
import { recolorRasterTile, type RasterPalette } from 'places-shared/overlay';
import { TileLayer } from 'leaflet';
import type { Coords, DoneCallback, TileLayerOptions } from 'leaflet';
import { TileCache, type TileCacheFetchResult } from "places-shared/obsidian/map";
import { runWithServerPolicy, formatProviderApiError, type ServerRequestPolicy } from 'places-shared/services';

export interface ObsidianTileLayerOptions extends TileLayerOptions {
  cacheProviderId?: string;
  palette?: RasterPalette;
  resampling?: 'nearest' | 'linear';
  cacheMode?: 'default' | 'bypass';
  allowStale?: boolean;
  requestPolicy?: ServerRequestPolicy;
  userAgent?: string;
  onTileSuccess?: () => void;
  onTileFailure?: (url: string, error: unknown) => void;
}

// Electron app:// requests omit Referer. Mobile requestUrl needs an application
// User-Agent to avoid OpenStreetMap returning an access-blocked image with HTTP 200.
export class ObsidianTileLayer extends TileLayer<ObsidianTileLayerOptions> {
  private cacheProviderId: string | undefined;
  private userAgent: string | undefined;
  private onTileSuccess: (() => void) | undefined;
  private onTileFailure: ((url: string, error: unknown) => void) | undefined;

  constructor(urlTemplate: string, options?: ObsidianTileLayerOptions) {
    super(urlTemplate, options);
    this.cacheProviderId = options?.cacheProviderId;
    this.userAgent = options?.userAgent;
    this.onTileSuccess = options?.onTileSuccess;
    this.onTileFailure = options?.onTileFailure;
  }

  override createTile(coords: Coords, done: DoneCallback): HTMLElement {
    const tile = createEl('img');

    tile.alt = '';
    if (this.options.resampling === 'nearest') tile.classList.add('places-tile-pixelated');

    const url = this.getTileUrl(coords);

    this.fetchTile(url)
      .then(async response => {
        const bytes = this.options.palette ? await recolorRasterTile(response.arrayBuffer, this.options.palette) : response.arrayBuffer;
        const blob = new Blob([bytes], { type: response.contentType || 'image/png' });
        const objectUrl = URL.createObjectURL(blob);

        tile.addEventListener('load', () => {
          URL.revokeObjectURL(objectUrl);
          this.onTileSuccess?.();
          done(undefined, tile);
        }, { once: true });

        tile.addEventListener('error', () => {
          URL.revokeObjectURL(objectUrl);
          const error = new Error(`Failed to load tile: ${url}`);

          this.onTileFailure?.(url, error);
          done(error, tile);
        }, { once: true });

        tile.src = objectUrl;
      })
      .catch(err => {
        const error = err instanceof Error ? err : new Error(String(err));

        this.onTileFailure?.(url, error);
        done(error, tile);
      });

    return tile;
  }

  private fetchTile(url: string): Promise<TileCacheFetchResult> {
    const fetcher = async () => {
      const send = () => requestUrl({
        url,
        throw: false,
        headers: {
          'Referer': 'https://obsidian.md/',
          ...(this.options.cacheMode === 'bypass' ? { 'Cache-Control': 'no-cache, no-store' } : {}),
          ...(this.userAgent ? { 'User-Agent': this.userAgent } : {}),
        },
      });
      const policy = this.options.requestPolicy;
      const response = policy ? await runWithServerPolicy(policy, send) : await send();

      if (response.status >= 400) throw Object.assign(new Error(formatProviderApiError({ provider: policy?.label ?? this.cacheProviderId ?? 'Map provider', operation: 'tile', status: response.status, text: response.text })), { status: response.status });

      return {
        headers: response.headers,
        arrayBuffer: response.arrayBuffer,
        contentType: response.headers['content-type'] || 'image/png',
      };
    };

    return TileCache.getOrFetch(url, fetcher, this.cacheProviderId, undefined, { bypass: this.options.cacheMode === 'bypass', allowStale: this.options.allowStale, requestPolicy: this.options.requestPolicy });
  }
}
