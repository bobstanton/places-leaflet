import type { Map as LeafletMap, Marker } from 'leaflet';

export interface MarkerInfo {
  marker: Pick<Marker, 'getLatLng'>;
  labelElement: HTMLElement | null;
  // Same semantics as the vector layers' symbol-sort-key: lower is placed first and wins label collisions.
  labelSortKey?: number;
  measureLabel?: boolean;
}

export class LabelVisibilityManager {
  // Horizontal spacing threshold in pixels between labels
  private static readonly LABEL_PADDING = 100;
  // Vertical spacing threshold in pixels between labels
  private static readonly LABEL_HEIGHT_THRESHOLD = 40;
  private static readonly HIDDEN_CLASS = 'places-marker-label-hidden';
  private static readonly labelVisibility = new WeakMap<HTMLElement, boolean>();

  private static setLabelVisible(labelElement: HTMLElement, visible: boolean): void {
    if (this.labelVisibility.get(labelElement) === visible) {
      return;
    }

    this.labelVisibility.set(labelElement, visible);
    labelElement.toggleClass(this.HIDDEN_CLASS, !visible);
  }

  static updateLabelsOnce(markers: MarkerInfo[], getMarkerPosition: (marker: MarkerInfo) => { x: number; y: number } | null): void {
    let cellW = this.LABEL_PADDING;
    let cellH = this.LABEL_HEIGHT_THRESHOLD;

    for (const { measureLabel, labelElement } of markers) {
      if (!measureLabel || !labelElement) continue;
      cellW = Math.max(cellW, labelElement.offsetWidth + 8);
      cellH = Math.max(cellH, labelElement.offsetHeight + 4);
    }

    const grid = new Map<number, Array<{ x: number; y: number }>>();

    const toKey = (cx: number, cy: number) => cx * 10000 + cy;

    const ordered = [...markers].sort((a, b) => (a.labelSortKey ?? 0) - (b.labelSortKey ?? 0));

    for (const markerInfo of ordered) {
      if (!markerInfo.labelElement) continue;

      const position = getMarkerPosition(markerInfo);

      if (!position) {
        this.setLabelVisible(markerInfo.labelElement, false);
        continue;
      }

      const cx = Math.floor(position.x / cellW);
      const cy = Math.floor(position.y / cellH);

      let collides = false;

      for (let dx = -1; dx <= 1 && !collides; dx++) {
        for (let dy = -1; dy <= 1 && !collides; dy++) {
          const cell = grid.get(toKey(cx + dx, cy + dy));

          if (!cell) continue;

          for (let i = 0; i < cell.length; i++) {
            if (Math.abs(cell[i].x - position.x) < cellW && Math.abs(cell[i].y - position.y) < cellH) {
              collides = true;
              break;
            }
          }
        }
      }

      if (collides) {
        this.setLabelVisible(markerInfo.labelElement, false);
      } else {
        const key = toKey(cx, cy);
        const cell = grid.get(key);

        if (cell) cell.push(position);
        else grid.set(key, [position]);

        this.setLabelVisible(markerInfo.labelElement, true);
      }
    }
  }

  static setupLabelVisibility(map: LeafletMap, markers: MarkerInfo[], getMarkerPosition: (marker: MarkerInfo) => { x: number; y: number } | null): () => void {
    let rafId = 0;
    let initialTimeoutId = 0;

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        this.updateLabelsOnce(markers, getMarkerPosition);
      });
    };

    map.on('zoomend tooltipopen tooltipclose', scheduleUpdate);
    map.on('moveend', scheduleUpdate);

    initialTimeoutId = window.setTimeout(() => {
      initialTimeoutId = 0;
      this.updateLabelsOnce(markers, getMarkerPosition);
    }, 100);

    return () => {
      map.off('zoomend tooltipopen tooltipclose', scheduleUpdate);
      map.off('moveend', scheduleUpdate);

      if (initialTimeoutId) {
        window.clearTimeout(initialTimeoutId);
        initialTimeoutId = 0;
      }

      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }

  static createLeafletPositionGetter(map: LeafletMap) {
    return ({ marker }: MarkerInfo) => {
      const coordinate = marker.getLatLng();

      return map.getBounds().contains(coordinate) ? map.latLngToContainerPoint(coordinate) : null;
    };
  }
}
