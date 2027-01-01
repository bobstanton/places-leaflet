import { rasterTileUrl, type RasterTileOverlay } from 'places-shared/overlay';

export function leafletRasterGrid({ tiles, tileSize, tileZoom }: Pick<RasterTileOverlay, 'tiles' | 'tileSize' | 'tileZoom'>) {
  const offset = tileSize === 512 ? 1 : 0;

  return {
    minNativeZoom: (tileZoom?.minZoom ?? 0) + offset,
    maxNativeZoom: tileZoom?.maxZoom === undefined ? undefined : tileZoom.maxZoom + offset,
    getTileUrl: ({ x, y, z }: { x: number; y: number; z: number }) =>
      rasterTileUrl(tiles[Math.abs(x + y) % tiles.length], x, y, z - offset),
  };
}
