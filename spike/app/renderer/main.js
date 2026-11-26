import { loadProject } from './project.js';
import { Player } from './player.js';

window.spike = {
  ready: (async () => {
    const project = await loadProject();
    const player = new Player(project, document.getElementById('c'));
    await player.init();
    window.spike.player = player;
    return { videos: Object.fromEntries(Object.entries(player.cv).map(([id, c]) => [id, `${c.vw}x${c.vh}`])) };
  })(),
  runPlayback: (o) => window.spike.player.runPlayback(o),
  randomSeeks: (n, seed) => window.spike.player.randomSeeks(n, seed),
  renderOnly: (s) => window.spike.player.renderOnly(s),
  capture: (t) => window.spike.player.capture(t),
  seekTo: (t) => window.spike.player.seekTo(t),
};
