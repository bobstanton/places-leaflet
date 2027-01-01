import { CircleMarker, LayerGroup, Marker, Path, Point, type Layer, type LeafletPointerEvent, type Map as LeafletMap } from 'leaflet';
import { createMapHit, createOverlayPointHit, orderMapHits, type MapHit, type MapHitKind } from "places-shared/map";
import type { MapPlace } from "places-shared/overlay";
import type * as GeoJson from 'geojson';

export interface LeafletHitTarget {
  hit?: MapHit;
  place?: MapPlace;
  feature?: GeoJson.Feature;
  sourcePath?: string;
}

interface Registration {
  dispose: () => void;
  layer: Layer;
  kind: MapHitKind;
  resolve: (leaf: Layer) => LeafletHitTarget | undefined;
}

function isCircleMarker(layer: Layer): layer is CircleMarker {
  return layer instanceof CircleMarker;
}

const PATH_TOLERANCE_PX = 5;

function supportsHitTest(layer: object): layer is { _containsPoint(point: Point): boolean } {
  return '_containsPoint' in layer && typeof layer._containsPoint === 'function';
}

export class LeafletHitRegistry {
  private readonly registrations = new WeakMap<LeafletMap, Set<Registration>>();
  private readonly proximitySources = new WeakMap<LeafletMap, (event: LeafletPointerEvent) => MapPlace[]>();

  setProximitySource(map: LeafletMap, resolve: (event: LeafletPointerEvent) => MapPlace[]): void {
    this.proximitySources.set(map, resolve);
  }

  register(map: LeafletMap, layer: Layer, kind: MapHitKind, resolve: (leaf: Layer) => LeafletHitTarget | undefined): void {
    let entries = this.registrations.get(map);

    if (!entries) {
      entries = new Set<Registration>();
      this.registrations.set(map, entries);
    }

    const activate = () => { entries.add(registration); };
    const deactivate = () => { entries.delete(registration); };
    const registration: Registration = { layer, kind, resolve, dispose: () => {
      deactivate(); layer.off('add', activate); layer.off('remove', deactivate);
    } };

    activate();
    layer.on('add', activate);
    layer.on('remove', deactivate);
  }

  unregister(map: LeafletMap, layer: Layer): void {
    const leaves = new Set([layer, ...leavesOf(layer)]);

    for (const registration of this.registrations.get(map) ?? []) if (leaves.has(registration.layer)) registration.dispose();
  }

  collect(map: LeafletMap, event: LeafletPointerEvent): MapHit[] {
    const hits: MapHit[] = [];
    let order = 0;

    for (const place of this.proximitySources.get(map)?.(event) ?? []) {
      hits.push(createMapHit('marker', place, order));
      order += 1;
    }

    const entries = this.registrations.get(map);

    if (!entries || entries.size === 0) return orderMapHits(hits);

    const clicked: unknown = event.propagatedFrom ?? event.target;

    for (const registration of entries) {
      if (!map.hasLayer(registration.layer)) continue;

      for (const leaf of leavesOf(registration.layer)) {
        if (leaf !== clicked && !containsPoint(map, leaf, event)) continue;

        const target = registration.resolve(leaf);

        if (!target) continue;

        const hit = target.hit ?? (target.feature
          ? createOverlayPointHit(target.feature, order, target.sourcePath)
          : target.place && createMapHit(registration.kind, target.place, order));

        if (hit) {
          hits.push(hit);
          order += 1;
        }
      }
    }

    return orderMapHits(hits);
  }
}

function leavesOf(layer: Layer): Layer[] {
  if (!(layer instanceof LayerGroup)) return [layer];

  const leaves: Layer[] = [];

  layer.eachLayer((child: Layer) => leaves.push(...leavesOf(child)));

  return leaves;
}

function containsPoint(map: LeafletMap, layer: Layer, event: LeafletPointerEvent): boolean {
  if (layer instanceof Marker) {
    const element = layer.getElement();

    if (!element) return false;
    const box = element.getBoundingClientRect();

    if (box.width <= 0 || box.height <= 0) return false;
    const { clientX, clientY } = event.originalEvent;

    return clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
  }

  if (isCircleMarker(layer)) {
    const point = event.containerPoint;

    if (!point) return false;
    const center = map.latLngToContainerPoint(layer.getLatLng());
    const reach = layer.getRadius() + (layer.options.weight ?? 0) / 2 + PATH_TOLERANCE_PX;

    return center.distanceTo(point) <= reach;
  }

  if (layer instanceof Path) {
    if (!supportsHitTest(layer)) return false;

    const point = event.layerPoint;

    if (!point) return false;
    const probes = [
      point,
      new Point(point.x - PATH_TOLERANCE_PX, point.y),
      new Point(point.x + PATH_TOLERANCE_PX, point.y),
      new Point(point.x, point.y - PATH_TOLERANCE_PX),
      new Point(point.x, point.y + PATH_TOLERANCE_PX),
    ];

    return probes.some(probe => layer._containsPoint(probe));
  }

  return false;
}
