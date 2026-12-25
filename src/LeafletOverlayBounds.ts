import type * as GeoJson from 'geojson';
import { LatLng, LatLngBounds } from 'leaflet';
import { PlacesBoundingBox } from 'places-shared/geo';
import { extendBoundingBoxWithOverlays } from 'places-shared/overlay';
import type { MapRenderRequest } from 'places-shared/settings';
import { logger } from 'places-shared/utils';

export function extendBoundsWithOverlays(boundingBox: PlacesBoundingBox, overlays: MapRenderRequest['runtime']['overlays'], debug: boolean): void {
  const result = extendBoundingBoxWithOverlays(boundingBox, overlays);

  if (debug) {
    logger.scope('Places').info('[Leaflet Bounds] Processed overlays:', result.overlays.length, 'bounds:', boundingBox.getConventionalLatLngBounds());
  }
}

export function calculateOverlayBounds(geojson: GeoJson.GeoJSON): { bounds: LatLngBounds; center: LatLng } | null {
  const bounds = PlacesBoundingBox.fromGeoJSON(geojson);

  if (!bounds.isValid()) return null;

  return {
    bounds: new LatLngBounds([bounds.minLat, bounds.minLng], [bounds.maxLat, bounds.maxLng]),
    center: new LatLng((bounds.minLat + bounds.maxLat) / 2, (bounds.minLng + bounds.maxLng) / 2)
  };
}
