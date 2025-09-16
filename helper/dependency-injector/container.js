export class DependencyManager {
  constructor() {
    this.services = {};
  }

  register(name, factory) {
    this.services[name] = factory(this);
  }

  get(name) {
    return this.services[name];
  }
}
