import { Canvas, LineUtil, Polyline, type Bounds, type LatLng, type LatLngExpression, type Point, type PolylineOptions } from 'leaflet';

export class GradientPolyline extends Polyline {
  private strokeEnds: number[] = [];
  private strokeColors: string[] = [];

  constructor(latlngs: LatLngExpression[][], private readonly colors: readonly string[], options: PolylineOptions) {
    super(latlngs, options);
  }

  override _projectLatlngs(latlngs: LatLng[][], rings: Point[][], bounds: Bounds): void {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let previous: LatLng | undefined;
    let projected: Point;

    for (const segment of latlngs) {
      const ring = new Array<Point>(segment.length);

      for (let i = 0; i < segment.length; i++) {
        const coordinate = segment[i];

        if (!previous || coordinate.lat !== previous.lat || coordinate.lng !== previous.lng) {
          projected = this._renderer._latLngToLayerPoint(coordinate);
          if (projected.x < minX) minX = projected.x;
          if (projected.y < minY) minY = projected.y;
          if (projected.x > maxX) maxX = projected.x;
          if (projected.y > maxY) maxY = projected.y;
          previous = coordinate;
        }

        ring[i] = projected!;
      }

      rings.push(ring);
    }

    if (minX !== Infinity) {
      bounds.extend([minX, minY]);
      bounds.extend([maxX, maxY]);
    }
  }

  override _update(): void {
    if (!this._map) return;
    const rings = this._rings;
    const parts: Point[][] = [];

    this.strokeEnds = [];
    this.strokeColors = [];

    if (this._pxBounds?.intersects(this._renderer._bounds)) {
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];

        if (ring.length === 2) {
          const segment = LineUtil.clipSegment(ring[0], ring[1], this._renderer._bounds);

          if (segment) {
            parts.push(segment);
            this.strokeEnds.push(parts.length);
            this.strokeColors.push(this.colors[i]);
          }
        } else {
          this._rings = [ring];
          super._clipPoints();
          super._simplifyPoints();

          if (this._parts.length) {
            for (const part of this._parts) parts.push(part);
            this.strokeEnds.push(parts.length);
            this.strokeColors.push(this.colors[i]);
          }
        }
      }
    }

    this._rings = rings;
    this._parts = parts;
    this._updatePath();
  }

  override _updatePath(): void {

    if (!(this._renderer instanceof Canvas)) return;
    const { _drawing, _ctx: ctx } = this._renderer;

    if (!_drawing || !this.options.stroke || this.options.weight === 0) return;
    const options = this.options;

    ctx.lineDashOffset = Number(options.dashOffset ?? 0);
    ctx.setLineDash(this._dashArray ?? []);
    ctx.globalAlpha = options.opacity!;
    ctx.lineWidth = options.weight!;
    ctx.lineCap = options.lineCap;
    ctx.lineJoin = options.lineJoin;
    let firstPart = 0;

    for (let stroke = 0; stroke < this.strokeEnds.length; stroke++) {
      ctx.beginPath();
      const end = this.strokeEnds[stroke];

      for (let index = firstPart; index < end; index++) {
        const part = this._parts[index];

        if (!part.length) continue;
        ctx.moveTo(part[0].x, part[0].y);
        for (let i = 1; i < part.length; i++) ctx.lineTo(part[i].x, part[i].y);
      }

      ctx.strokeStyle = this.strokeColors[stroke];
      ctx.stroke();
      firstPart = end;
    }
  }
}
