require('./polyfills');

const { Platform } = require('react-native');

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.id = 'mz-web-scroll-fix';
  style.textContent = `
    html, body, #root { height: 100%; min-height: 100%; margin: 0; padding: 0; }
    body { overflow: auto !important; background: #FFF9F5; -webkit-overflow-scrolling: touch; }
    #root { display: flex; flex-direction: column; min-height: 100%; height: 100%; overflow: visible; }
    /* Make RNW ScrollView scroll reliably on web */
    .r-webkit-overflow-scrolling-touch { -webkit-overflow-scrolling: touch; }
    [data-testid], .css-view-175oi2r { }
    input, textarea, select { outline-color: #EC9C9D; font-family: inherit; }
    /* ensure scrollviews can shrink and scroll */
    .rn-scrollview { overflow-y: auto !important; }
  `;
  if (!document.getElementById('mz-web-scroll-fix')) {
    document.head.appendChild(style);
  }

  // Ensure body/root can scroll if any framework sets overflow hidden
  const fix = () => {
    document.documentElement.style.height = '100%';
    document.body.style.minHeight = '100%';
    document.body.style.overflowY = 'auto';
    const root = document.getElementById('root');
    if (root) {
      root.style.minHeight = '100%';
      root.style.height = '100%';
      root.style.display = 'flex';
      root.style.flexDirection = 'column';
    }
  };
  fix();
  window.addEventListener('load', fix);
}

const { registerRootComponent } = require('expo');
const App = require('./App').default;

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
