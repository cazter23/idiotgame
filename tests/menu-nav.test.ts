import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directionForKey, pickNavTarget, type NavBox } from '../src/ui/menu-nav';

function box(id: number, left: number, top: number, right: number, bottom: number): NavBox {
  return { id, left, top, right, bottom };
}

test('directionForKey maps WASD and arrow keys to menu directions', () => {
  assert.equal(directionForKey('w'), 'up');
  assert.equal(directionForKey('S'), 'down');
  assert.equal(directionForKey('a'), 'left');
  assert.equal(directionForKey('D'), 'right');
  assert.equal(directionForKey('ArrowUp'), 'up');
  assert.equal(directionForKey('arrowright'), 'right');
  assert.equal(directionForKey('Enter'), null);
  assert.equal(directionForKey(' '), null);
});

test('pickNavTarget moves through a vertical action list and stops at the edges', () => {
  const rows = [
    box(0, 100, 0, 300, 40),
    box(1, 100, 52, 300, 92),
    box(2, 100, 104, 300, 144),
  ];
  assert.equal(pickNavTarget(rows, rows[0], 'down'), 1);
  assert.equal(pickNavTarget(rows, rows[1], 'down'), 2);
  assert.equal(pickNavTarget(rows, rows[2], 'down'), null);
  assert.equal(pickNavTarget(rows, rows[1], 'up'), 0);
  assert.equal(pickNavTarget(rows, rows[0], 'up'), null);
  assert.equal(pickNavTarget(rows, rows[1], 'right'), null);
});

test('pickNavTarget prefers the same row/column in two-column action grids', () => {
  const grid = [
    box(0, 0, 0, 100, 40),
    box(1, 112, 0, 212, 40),
    box(2, 0, 52, 100, 92),
    box(3, 112, 52, 212, 92),
  ];
  assert.equal(pickNavTarget(grid, grid[0], 'right'), 1);
  assert.equal(pickNavTarget(grid, grid[1], 'left'), 0);
  assert.equal(pickNavTarget(grid, grid[0], 'down'), 2);
  assert.equal(pickNavTarget(grid, grid[1], 'down'), 3);
  assert.equal(pickNavTarget(grid, grid[3], 'up'), 1);
  assert.equal(pickNavTarget(grid, grid[0], 'left'), null);
  assert.equal(pickNavTarget(grid, grid[1], 'right'), null);
  assert.equal(pickNavTarget(grid, grid[3], 'down'), null);
});

test('pickNavTarget still reaches an offset control when nothing is aligned', () => {
  const boxes = [
    box(0, 0, 0, 100, 40),
    box(1, 320, 52, 420, 92),
  ];
  assert.equal(pickNavTarget(boxes, boxes[0], 'down'), 1);
  assert.equal(pickNavTarget(boxes, boxes[1], 'up'), 0);
});

test('pickNavTarget does not leave a row for a button far above or below when moving left/right', () => {
  const boxes = [
    box(0, 100, 100, 200, 140),
    box(1, 104, 0, 204, 40),
  ];
  assert.equal(pickNavTarget(boxes, boxes[0], 'right'), null);
  assert.equal(pickNavTarget(boxes, boxes[1], 'left'), null);
});

test('pickNavTarget moves down to the next row even when it sits far to the right', () => {
  const boxes = [
    box(0, 80, 0, 120, 30),
    box(1, 300, 50, 340, 70),
    box(2, 60, 200, 140, 240),
  ];
  assert.equal(pickNavTarget(boxes, boxes[0], 'down'), 1);
});
