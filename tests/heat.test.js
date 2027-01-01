// Things that keep the phone cool. Lighting is most of the work in every frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ShaderChunk } from '../vendor/three.module.min.js';
import '../src/render/kit.js';
import { QUALITY, START } from '../src/render/quality.js';

test('a lamp or torch that cannot reach a pixel costs it nothing', () => {
  const [near, always] = ShaderChunk.lights_fragment_begin.split('#if ( NUM_DIR_LIGHTS > 0 )');
  assert.equal(near.match(/if \( directLight\.visible \) RE_Direct\(/g)?.length, 2);
  assert.equal(near.match(/RE_Direct\(/g).length, 2);
  assert.ok(always.includes('RE_Direct( directLight'), 'the moon still lights everything');
});

test('play starts at a sharpness the phone can hold without getting hot', () => assert.ok(QUALITY[START].sharp <= 1.5));
