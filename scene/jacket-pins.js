import * as THREE from "./vendor/three.module.min.js";

// These two enamel designs are also the source for the relief and poster.
// Coordinates are in design units, with the face of each pin pointing along +Z.
const cream = "#f3d8a0";

function outline(draw) {
  const shape = new THREE.Shape();
  draw(shape);
  shape.closePath();
  return shape;
}

function enamel(pin, name, shape, color, z, depth = 1.5, bevel = 1) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: Math.min(.92, bevel*.70),
    bevelSegments: 2, curveSegments: 7
  });
  const material = new THREE.MeshStandardMaterial({color, roughness: .53, metalness: .09});
  const piece = new THREE.Mesh(geometry, material);
  piece.name = name;
  piece.position.z = z;
  piece.castShadow = true;
  pin.add(piece);
  return piece;
}

function ellipse(x, y, width, height, angle = 0) {
  const shape = new THREE.Shape();
  shape.absellipse(x, y, width, height, 0, Math.PI * 2, false, angle);
  return shape;
}

function core() {
  const pin = new THREE.Group();
  pin.name = "Food waste · apple core";
  const apple = outline(s => {
    s.moveTo(-44, 16);
    s.bezierCurveTo(-48, 35, -27, 46, -9, 38);
    s.quadraticCurveTo(-2, 33, 6, 36);
    s.bezierCurveTo(27, 45, 44, 38, 45, 22);
    s.quadraticCurveTo(43, 17, 35, 16);
    s.bezierCurveTo(34, 9, 28, 7, 20, 8);
    s.bezierCurveTo(8, 0, 17, -12, 28, -14);
    s.quadraticCurveTo(33, -22, 40, -22);
    s.bezierCurveTo(38, -37, 23, -47, 11, -45);
    s.bezierCurveTo(2, -42, 1, -40, -8, -44);
    s.bezierCurveTo(-20, -50, -37, -39, -40, -25);
    s.quadraticCurveTo(-38, -19, -32, -18);
    s.bezierCurveTo(-26, -8, -19, -11, -18, -7);
    s.bezierCurveTo(-13, 4, -20, 9, -29, 9);
    s.quadraticCurveTo(-34, 16, -44, 16);
  });
  const leaf = outline(s => {
    s.moveTo(-1, 36); s.bezierCurveTo(3, 56, 26, 64, 37, 59);
    s.bezierCurveTo(34, 45, 21, 32, -1, 36);
  });
  const stalk = outline(s => {
    s.moveTo(-7, 31); s.quadraticCurveTo(-11, 45, -20, 52);
    s.quadraticCurveTo(-20, 57, -15, 56);
    s.quadraticCurveTo(-2, 46, 0, 33);
  });
  enamel(pin, "Cream leaf edging", leaf, cream, 0, 3, 3);
  enamel(pin, "Cream stalk edging", stalk, cream, .2, 2.6, 2.5);
  enamel(pin, "Cream apple edging", apple, cream, 0, 3.6, 4.4);
  enamel(pin, "Green leaf", leaf, "#4c995e", 3.1, 1.3, .7);
  enamel(pin, "Stem", stalk, "#65402d", 3.3, 1.4, .65);
  enamel(pin, "Flesh", apple, "#f8df97", 4.0, 1.1, .75);
  enamel(pin, "Red skin at crown", outline(s => {
    s.moveTo(-42, 20); s.bezierCurveTo(-45, 34, -27, 43, -9, 36);
    s.quadraticCurveTo(-1, 31, 6, 34); s.bezierCurveTo(25, 42, 41, 37, 43, 23);
    s.quadraticCurveTo(36, 20, 32, 21); s.quadraticCurveTo(24, 25, 18, 22);
    s.bezierCurveTo(5, 17, -4, 24, -15, 20); s.quadraticCurveTo(-31, 14, -42, 20);
  }), "#c94d34", 5.3, .8, .6);
  enamel(pin, "Red skin at base", outline(s => {
    s.moveTo(-38, -25); s.bezierCurveTo(-34, -40, -19, -47, -9, -42);
    s.quadraticCurveTo(1, -37, 11, -43); s.bezierCurveTo(22, -45, 35, -36, 38, -25);
    s.quadraticCurveTo(29, -29, 23, -25); s.bezierCurveTo(9, -20, -1, -31, -14, -27);
    s.quadraticCurveTo(-27, -24, -38, -25);
  }), "#c44d35", 5.3, .8, .6);
  const pip = outline(s => {
    s.moveTo(0, -6); s.bezierCurveTo(-5, -5, -4, 2, 1, 7);
    s.bezierCurveTo(4, 2, 5, -4, 0, -6);
  });
  const left = enamel(pin, "Apple pip", pip, "#543728", 5.6, 1.5, .65);
  left.position.x = -6; left.position.y = -3; left.rotation.z = -.34;
  const right = enamel(pin, "Second pip", pip, "#68402b", 5.6, 1.4, .6);
  right.position.x = 5; right.position.y = 3; right.rotation.z = .39;
  enamel(pin, "Leaf vein", outline(s => {
    s.moveTo(3, 38); s.quadraticCurveTo(17, 46, 29, 54);
    s.quadraticCurveTo(20, 44, 3, 37);
  }), "#b4c878", 5, .65, .33);
  return pin;
}

function telescope() {
  const pin = new THREE.Group();
  pin.name = "Caltech · radio dish";
  // The outline follows the dish, feed and mount. The dark blue enamel between
  // the stanchions makes the silhouette legible against the quilted fabric.
  const silhouette = outline(s => {
    s.moveTo(-43, 16); s.quadraticCurveTo(-52, 23, -50, 29);
    s.quadraticCurveTo(-47, 35, -39, 30); s.lineTo(-24, 21);
    s.lineTo(-20, 36); s.quadraticCurveTo(-23, 42, -18, 45);
    s.quadraticCurveTo(-10, 49, -7, 41); s.lineTo(-2, 29);
    s.lineTo(11, 16); s.lineTo(23, 23);
    s.quadraticCurveTo(34, 28, 36, 18); s.quadraticCurveTo(33, -3, 16, -13);
    s.lineTo(28, -34); s.lineTo(36, -36); s.quadraticCurveTo(42, -38, 41, -46);
    s.lineTo(-16, -46); s.quadraticCurveTo(-18, -38, -11, -35);
    s.lineTo(-5, -33); s.lineTo(1, -15);
    s.bezierCurveTo(-18, -17, -35, -4, -43, 16);
  });
  enamel(pin, "Cream dish edging", silhouette, cream, 0, 3.2, 4.0);
  enamel(pin, "Indigo enamel", silhouette, "#334563", 3.5, 1.4, .9);
  const bowl = outline(s => {
    s.moveTo(-46, 27); s.quadraticCurveTo(-13, -5, 32, 21);
    s.bezierCurveTo(28, 1, 12, -14, -5, -12);
    s.quadraticCurveTo(-31, -11, -46, 27);
  });
  enamel(pin, "Lavender reflector", bowl, "#9c9acd", 5, 1.7, 1.1);
  enamel(pin, "Reflector rib", outline(s => {
    s.moveTo(-28, 9); s.quadraticCurveTo(-16, -5, 1, -10);
    s.quadraticCurveTo(-16, -8, -30, 9);
  }), "#6b729d", 7.2, .35, .4);
  enamel(pin, "Reflector rib", outline(s => {
    s.moveTo(15, 10); s.quadraticCurveTo(11, -2, 4, -9);
    s.quadraticCurveTo(14, -3, 17, 11);
  }), "#737aa4", 7.2, .35, .4);
  enamel(pin, "Aperture rim", outline(s => {
    s.moveTo(-46, 27); s.quadraticCurveTo(-12, -2, 32, 21);
    s.quadraticCurveTo(30, 17, 25, 15); s.quadraticCurveTo(-15, -6, -44, 22);
  }), "#e8d2ac", 7.6, .8, .5);
  enamel(pin, "Feed strut", outline(s => {
    s.moveTo(-18, 39); s.lineTo(-15, 40); s.lineTo(7, 8); s.lineTo(3, 8);
  }), "#d3b477", 6.0, 1.1, .6);
  enamel(pin, "Feed horn", ellipse(-15.8, 40.5, 5.0, 4.7), "#e5ac5b", 6.3, 1.5, .6);
  enamel(pin, "Receiver pivot", ellipse(7, -12, 6, 6), "#deb06d", 5.8, 1.4, .65);
  enamel(pin, "Concrete footing", outline(s=>{
    s.moveTo(-12,-39);s.lineTo(34,-39);s.lineTo(37,-43);s.lineTo(-14,-43);
  }), "#beb8d2", 5.6, 1.3, .8);
  const star = outline(s => {
    s.moveTo(29, 57); s.quadraticCurveTo(29, 46, 39, 42);
    s.quadraticCurveTo(29, 40, 26, 30); s.quadraticCurveTo(24, 40, 14, 43);
    s.quadraticCurveTo(25, 45, 29, 57);
  });
  enamel(pin, "Source outline", star, cream, .4, 2.6, 2.2);
  enamel(pin, "Radio source", star, "#dc8b52", 3.4, 1.1, .5);
  return pin;
}

export const jacketPins = [
  {name: "FoodWasteFocus", center: [351,815], pixelScale: 1.22, tilt: [-.10,-.15,.12], create: core},
  {name: "CaltechFocus", center: [757,941], pixelScale: 1.28, tilt: [-.09,.19,-.12], create: telescope}
];
