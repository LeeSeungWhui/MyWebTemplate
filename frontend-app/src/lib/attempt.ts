export class Attempt {
  private key?: string;
  edit() {
    this.key = undefined;
  }
  id(create: () => string) {
    return (this.key ??= create());
  }
}
