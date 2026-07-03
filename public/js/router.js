/**
 * SPA 路由 - 简单哈希路由
 */
class Router {
  constructor() {
    this.routes = {};
    this.currentPage = null;
    this.params = {};

    window.addEventListener('hashchange', () => this.resolve());
  }

  register(path, renderer) {
    this.routes[path] = renderer;
  }

  navigate(path) {
    window.location.hash = '#' + path;
  }

  resolve() {
    const hash = window.location.hash.slice(1) || 'connect';
    const parts = hash.split('/');
    const base = parts[0];
    this.params = {};

    // Extract route params
    let matched = false;
    for (const [pattern, renderer] of Object.entries(this.routes)) {
      const patternParts = pattern.split('/');
      if (patternParts.length !== parts.length) continue;

      let match = true;
      const extracted = {};
      for (let i = 0; i < patternParts.length; i++) {
        if (patternParts[i].startsWith(':')) {
          extracted[patternParts[i].slice(1)] = parts[i];
        } else if (patternParts[i] !== parts[i]) {
          match = false;
          break;
        }
      }

      if (match) {
        this.params = extracted;
        this.render(renderer);
        matched = true;
        break;
      }
    }

    if (!matched) {
      this.navigate('connect');
    }
  }

  render(renderer) {
    const container = document.getElementById('page-content');
    container.innerHTML = '';
    this.currentPage = renderer;
    renderer(container);

    // Update bottom nav
    const hash = window.location.hash.slice(1) || 'connect';
    const base = hash.split('/')[0];
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.route === base);
    });
  }

  start() {
    this.resolve();
  }
}

const router = new Router();
