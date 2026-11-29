'use strict';
const assert = require('node:assert/strict');

(async () => {
 const T = await import('../vendor/lighting-preview/three/build/three.webgpu.js');
 const { skyTexture, exteriorGround } = await import('../src/render/progressive-daylight.js');
 const world = [.35, .38, .44];
 const sun = new T.Vector3(1, 0, 0);
 const read = (map, column, row, channel = 0) => {
  const { data, width } = map.image;
  return T.DataUtils.fromHalfFloat(data[4 * (row * width + column) + channel]);
 };
 const sky = skyTexture(T, world, 1, sun);
 const dusk = skyTexture(T, world, .5, sun);
 const night = skyTexture(T, world, 0, sun);
 assert.equal(sky.colorSpace, T.LinearSRGBColorSpace);
 assert.equal(read(sky, 32, 4), 0, 'lower hemisphere receives light through ground geometry');
 assert(read(sky, 32, 16) > read(sky, 0, 16), 'sky glow follows the sun azimuth');
 assert(read(sky, 32, 16) > read(sky, 32, 31), 'sky brighter near the horizon');
 assert(Math.abs(read(dusk, 32, 4) - world[0] / 2) < .001);
 assert(Math.abs(read(night, 32, 31) - world[0]) < .001);

 const ground = exteriorGround(T, { bounds: [-3, -2, 5, 4], elevation: -.08, sky: 1 });
 ground.updateMatrixWorld();
 const downward = (x, z) => new T.Raycaster(new T.Vector3(x, 1, z), new T.Vector3(0, -1, 0));
 assert.equal(downward(0, 0).intersectObject(ground).length, 0, 'building footprint has no exterior ground underneath');
 for (const [x, z] of [[-4, 0], [6, 0], [0, -3], [0, 5]]) {
  const [hit] = downward(x, z).intersectObject(ground);
  assert(Math.abs(hit.point.y + .08) < 1e-7);
  assert(hit.normal.y > .99);
 }
 assert.equal(ground.material.emissive.getHex(), 0);
 assert.equal(ground.material.roughness, 1);
 assert.equal(ground.material.transparent, false);
 const faded = exteriorGround(T, { bounds: [-3, -2, 5, 4], elevation: -.08, sky: .25 });
 assert.equal(faded.material.opacity, .25);
 assert.equal(faded.material.transparent, true);
 console.log('PASS directional linear sky, twilight blend, exterior ground footprint, elevation and non-emissive material');
})().catch(error => { console.error(error); process.exitCode = 1; });
