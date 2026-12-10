require('./polyfills');

const { Platform } = require('react-native');

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.id = 'mz-web-scroll-fix';
  style.textContent = `
    html, body { margin: 0; padding: 0; min-height: 100%; background: #FFF9F5; }
    body { overflow-x: hidden; overflow-y: auto; -webkit-overflow-scrolling: touch; }
    /* Let React Native Web manage layout/scrolling; avoid forcing nested scroll containers */
    #root { min-height: 100vh; display: flex; flex-direction: column; }
    #root > div { flex: 1 0 auto; display: flex; flex-direction: column; min-height: 100vh; }
    input, textarea, select { outline-color: #EC9C9D; font-family: inherit; }
  `;
  if (!document.getElementById('mz-web-scroll-fix')) {
    document.head.appendChild(style);
  }

  const fix = () => {
    document.documentElement.style.height = 'auto';
    document.documentElement.style.minHeight = '100%';
    document.body.style.height = 'auto';
    document.body.style.minHeight = '100%';
    document.body.style.overflowY = 'auto';
    document.body.style.overflowX = 'hidden';
    const root = document.getElementById('root');
    if (root) {
      root.style.minHeight = '100vh';
      root.style.height = 'auto';
      root.style.overflow = 'visible';
    }
  };
  fix();
  window.addEventListener('load', fix);
}

const { registerRootComponent } = require('expo');
const App = require('./App').default;

registerRootComponent(App);
