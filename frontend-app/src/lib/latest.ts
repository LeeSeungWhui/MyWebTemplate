// Only the latest request may publish rows, errors or page corrections.
export class Latest {
  private controller?: AbortController;
  start() {
    this.controller?.abort();
    this.controller = new AbortController();
    return this.controller.signal;
  }
  cancel() {
    this.controller?.abort();
  }
}
