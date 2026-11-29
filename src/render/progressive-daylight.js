import * as lighting from '../core/lighting-core.js';

const {skyGain,exteriorGroundColor}=globalThis.FurnishLighting||lighting.default;

// Preview radiance in linear RGB. The directional light supplies the solar disk.
export function skyTexture(T, world, daylight, sunDirection) {
 const width = 64, height = 32;
 const pixels = new Uint16Array(width * height * 4);
 for (let row = 0; row < height; row++) {
  // The path tracer maps +Y to v=1; DataTexture row zero is v=0.
  const polar = Math.PI * (1 - (row + .5) / height);
  const up = Math.cos(polar), horizontal = Math.sin(polar);
  for (let column = 0; column < width; column++) {
   const azimuth = 2 * Math.PI * ((column + .5) / width - .5);
   const towardSun = horizontal * (Math.cos(azimuth) * sunDirection.x + Math.sin(azimuth) * sunDirection.z) + up * sunDirection.y;
   const gain = skyGain(up,towardSun,daylight);
   const at = 4 * (row * width + column);
   for (let channel = 0; channel < 3; channel++) pixels[at + channel] = T.DataUtils.toHalfFloat(world[channel] * gain);
   pixels[at + 3] = T.DataUtils.toHalfFloat(1);
  }
 }
 const texture = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType);
 texture.colorSpace = T.LinearSRGBColorSpace;
 texture.wrapS = T.RepeatWrapping;
 texture.minFilter = texture.magFilter = T.LinearFilter;
 texture.needsUpdate = true;
 return texture;
}

export function exteriorGround(T, { bounds, elevation, sky }) {
 const [left, front, right, back] = bounds;
 const margin = 80;
 const rectangle = (x, z, X, Z) => [[x, -z], [X, -z], [X, -Z], [x, -Z]].map(p => new T.Vector2(...p));
 const shape = new T.Shape(rectangle(left - margin, front - margin, right + margin, back + margin));
 shape.holes.push(new T.Path(rectangle(left, front, right, back)));
 const geometry = new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
 // Light concrete is a preview assumption; this surface receives light normally.
 const material = new T.MeshStandardMaterial({ color: new T.Color().fromArray(exteriorGroundColor), roughness: 1, opacity: sky, transparent: sky < 1 });
 const ground = new T.Mesh(geometry, material);
 ground.name = 'Exterior daylight ground';
 ground.position.y = elevation;
 return ground;
}
