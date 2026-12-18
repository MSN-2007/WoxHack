import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/jost/300.css';
import '@fontsource/jost/400.css';
import './style.css';
import { Application } from 'pixi.js';
import { Game } from './game/scenes/Game';
import { layout } from './game/display';

(async () => {
  await Promise.all([document.fonts.load('300 30px "Cormorant Garamond"'), document.fonts.load('300 19px "Jost"')]).catch(() => {});
  const l = layout(); const app = new Application();
  await app.init({ width: l.W, height: l.H, background: '#000000', antialias: true, resolution: 1, autoDensity: false, preference: 'webgl' });
  const game = new Game(app); game.init(); (window as any).__game = game;
})();
