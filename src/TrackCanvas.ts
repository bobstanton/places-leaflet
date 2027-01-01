import { Canvas, Renderer, type Point } from 'leaflet';

export class TrackCanvas extends Canvas {
  override _resizeContainer(): Point {
    const size = Renderer.prototype._resizeContainer.call(this);
    const scale = this._container.ownerDocument.defaultView?.devicePixelRatio ?? 1;
    const width = Math.floor(scale * size.x), height = Math.floor(scale * size.y);
    const changed = this._container.width !== width || this._container.height !== height;

    this._ctxScale = scale;

    if (changed) {
      this._container.width = width;
      this._container.height = height;
      if (this._bounds) this._update();
    }

    return size;
  }
}
