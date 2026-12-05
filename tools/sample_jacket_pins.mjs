// Emit the orbit sculpt's geometry in portrait-pixel coordinates for the
// offline relief builder. The story scene uses baked light like the original
// painted portrait; the orbit scene uses the underlying enamel materials.
import {Color, Matrix3, Vector3} from "../scene/vendor/three.module.min.js";
import {mergeVertices} from "../scene/vendor/BufferGeometryUtils.js";
import {jacketPins} from "../scene/jacket-pins.js";

const light = new Vector3(-.55,.8,.85).normalize();
const half = light.clone().add(new Vector3(0,0,1)).normalize();
const output = jacketPins.map(design => {
  const root = design.create();
  root.rotation.set(...design.tilt);
  root.scale.setScalar(design.pixelScale);
  root.updateMatrixWorld(true);
  const positions = [], colors = [], indices = [], pieceEnds = [];
  root.traverse(piece => {
    if (!piece.isMesh) return;
    const geometry = piece.geometry.clone();
    geometry.deleteAttribute("uv");
    const indexed = mergeVertices(geometry);
    const normalMatrix = new Matrix3().getNormalMatrix(piece.matrixWorld);
    const {position, normal} = indexed.attributes;
    const first = positions.length / 3;
    const vector = new Vector3(), tint = new Color();
    for (let i = 0; i < position.count; i++) {
      vector.fromBufferAttribute(position,i).applyMatrix4(piece.matrixWorld);
      positions.push(...vector.toArray().map(n => +n.toFixed(4)));
      vector.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
      const diffuse = .45 + .66 * Math.max(0, vector.dot(light));
      const glint = .087 * Math.max(0, vector.dot(half)) ** 32;
      tint.copy(piece.material.color).multiplyScalar(diffuse).addScalar(glint);
      colors.push(...tint.toArray().map(n => Math.round(255*Math.min(1,n))));
    }
    indices.push(...Array.from(indexed.index.array, i => first+i));
    pieceEnds.push(indices.length/3);
  });
  return {name:design.name, center:design.center, positions, colors, indices, pieceEnds};
});
process.stdout.write(JSON.stringify(output));
