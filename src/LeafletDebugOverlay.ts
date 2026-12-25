import type { Map as LeafletMap } from "leaflet";
import { getCommonDebugMapState, rafCoalesced, rafCoalescedLatLng, type DebugOverlayAdapter } from "places-shared/map";

export function createLeafletDebugOverlayAdapter(map: LeafletMap): DebugOverlayAdapter {
  return {
    interactive: false,
    getState: () => getCommonDebugMapState(map),
    onStateChange: handler => {
      const coalesced = rafCoalesced(handler);

      map.on('zoom', coalesced);
      map.on('zoomend', coalesced);
      map.on('move', coalesced);
      map.on('moveend', coalesced);
    },
    onMouseMove: handler => {
      const coalesced = rafCoalescedLatLng(handler);

      map.on('pointermove', event => {
        if (event.latlng) coalesced(event.latlng.lat, event.latlng.lng);
      });
    },
    onMouseOut: handler => {
      map.on('pointerout', handler);
    }
  };
}
