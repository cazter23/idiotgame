import Phaser from 'phaser';
import { GameScene } from './GameScene';
import { VIEW_H, VIEW_W } from './config';

const debug = new URLSearchParams(location.search).has('debug');

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#8fc1ea',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: 60, limit: 60 },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 1 },
      debug,
      runner: { fps: 60 },
      positionIterations: 8,
      velocityIterations: 6,
    },
  },
  scene: [GameScene],
});
