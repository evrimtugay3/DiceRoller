import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';

const DEFAULT_DICE = [{ sides: 20, value: 20 }];
const DEFAULT_COLOR = '#8858ee';
const VIEW_HEIGHT = 6;
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const shapeCache = new Map();
const finishes = {
  gloss: { metalness: 0.18, roughness: 0.29, clearcoat: 0.6, clearcoatRoughness: 0.2 },
  matte: { metalness: 0.04, roughness: 0.67, clearcoat: 0, clearcoatRoughness: 0.5 },
  metal: { metalness: 0.62, roughness: 0.28, clearcoat: 0.42, clearcoatRoughness: 0.24 },
};

function sortAround(center, points, normal) {
  const right = points[0].clone().sub(center).normalize();
  const up = new THREE.Vector3().crossVectors(normal, right);
  const offset = new THREE.Vector3();
  const angle = (point) => {
    offset.copy(point).sub(center);
    return Math.atan2(offset.dot(up), offset.dot(right));
  };
  return points.sort((first, second) => angle(first) - angle(second));
}

function regularFaces(geometry) {
  const positions = geometry.getAttribute('position');
  const planes = [];
  for (let index = 0; index < positions.count; index += 3) {
    const triangle = [0, 1, 2].map((offset) => new THREE.Vector3().fromBufferAttribute(positions, index + offset));
    const normal = new THREE.Vector3().subVectors(triangle[1], triangle[0])
      .cross(new THREE.Vector3().subVectors(triangle[2], triangle[0])).normalize();
    const distance = normal.dot(triangle[0]);
    let plane = planes.find((face) => face.normal.dot(normal) > 0.9999 && Math.abs(face.distance - distance) < 0.0001);
    if (!plane) {
      plane = { normal, distance, points: [] };
      planes.push(plane);
    }
    for (const point of triangle) {
      if (!plane.points.some((vertex) => vertex.distanceToSquared(point) < 0.000001)) {
        plane.points.push(point);
      }
    }
  }
  geometry.dispose();
  return planes.map(({ normal, points }) => sortAround(centroid(points), points, normal));
}

function centroid(points) {
  return points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).multiplyScalar(1 / points.length);
}

function trapezohedronFaces() {
  const angle = Math.PI / 5;
  const height = 1.12;
  const offset = height * (1 - Math.cos(angle)) / (1 + Math.cos(angle));
  const top = new THREE.Vector3(0, height, 0);
  const bottom = top.clone().negate();
  const ring = Array.from({ length: 10 }, (_, index) => new THREE.Vector3(
    Math.cos(index * angle), index % 2 === 0 ? offset : -offset, Math.sin(index * angle),
  ));
  return ring.map((point, index) => [index % 2 === 0 ? top : bottom, point, ring[(index + 1) % 10], ring[(index + 2) % 10]]);
}

function sphericalFaces() {
  const count = 100;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const points = Array.from({ length: count }, (_, index) => {
    const height = (index + 0.5) * 2 / count - 1;
    const radius = Math.sqrt(1 - height * height);
    return new THREE.Vector3(radius * Math.cos(index * goldenAngle), height, radius * Math.sin(index * goldenAngle));
  });
  const hull = new ConvexHull().setFromPoints(points);
  const cells = new Map(points.map((point) => [point, []]));
  for (const face of hull.faces) {
    const vertex = face.normal.clone().divideScalar(face.constant);
    let edge = face.edge;
    do {
      cells.get(edge.head().point).push(vertex);
      edge = edge.next;
    } while (edge !== face.edge);
  }
  return points.map((point) => sortAround(point, cells.get(point), point));
}

function getFaces(sides) {
  switch (sides) {
    case 4: return regularFaces(new THREE.TetrahedronGeometry(1));
    case 6: {
      const geometry = new THREE.BoxGeometry(2, 2, 2);
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      return regularFaces(expanded);
    }
    case 8: return regularFaces(new THREE.OctahedronGeometry(1));
    case 10: return trapezohedronFaces();
    case 12: return regularFaces(new THREE.DodecahedronGeometry(1));
    case 100: return sphericalFaces();
    default: return regularFaces(new THREE.IcosahedronGeometry(1));
  }
}

function getBasis(normal) {
  const vertical = Math.abs(normal.dot(UP)) < 0.96 ? UP : FORWARD;
  const right = new THREE.Vector3().crossVectors(vertical, normal).normalize();
  const up = new THREE.Vector3().crossVectors(normal, right).normalize();
  return { right, up };
}

function distanceToSegment(point, start, end) {
  const edge = end.clone().sub(start);
  const progress = THREE.MathUtils.clamp(point.clone().sub(start).dot(edge) / edge.lengthSq(), 0, 1);
  return point.distanceTo(start.clone().addScaledVector(edge, progress));
}

function assignNumbers(faces) {
  if (faces.length === 4 || faces.length === 100) {
    faces.forEach((face, index) => { face.value = index + 1; });
    return;
  }
  const remaining = new Set(faces);
  for (let value = 1; remaining.size > 0; value += 1) {
    const face = remaining.values().next().value;
    remaining.delete(face);
    const opposite = [...remaining].reduce((best, candidate) => (
      !best || candidate.normal.dot(face.normal) < best.normal.dot(face.normal) ? candidate : best
    ), null);
    face.value = value;
    opposite.value = faces.length + 1 - value;
    remaining.delete(opposite);
  }
}

function makeLabelGeometry(faces) {
  const vertices = [];
  const uv = [];
  for (const { center, normal, right, up, labelSize, value } of faces) {
    const size = labelSize / 2;
    const anchor = center.clone().addScaledVector(normal, 0.0022);
    const tile = value - 1;
    const column = tile % 10;
    const row = Math.floor(tile / 10);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      vertices.push(...anchor.clone().addScaledVector(right, x * size).addScaledVector(up, y * size));
      uv.push((column + (x + 1) / 2) / 10, 1 - (row + (1 - y) / 2) / 10);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

function getShape(sides) {
  if (shapeCache.has(sides)) return shapeCache.get(sides);
  const polygons = getFaces(sides);
  const radius = Math.max(...polygons.flat().map((point) => point.length()));
  const bevel = sides === 100 ? 0.025 : 0.061;
  const faces = polygons.map((polygon) => {
    const scaled = polygon.map((point) => point.clone().divideScalar(radius));
    const center = centroid(scaled);
    const normal = new THREE.Vector3().subVectors(scaled[1], scaled[0])
      .cross(new THREE.Vector3().subVectors(scaled[2], scaled[0])).normalize();
    if (center.dot(normal) < 0) normal.negate();
    const vertices = sortAround(center, scaled, normal).map((point) => point.lerp(center, bevel));
    const edgeDistance = Math.min(...vertices.map((point, index) => distanceToSegment(center, point, vertices[(index + 1) % vertices.length])));
    return { vertices, normal, center, labelSize: edgeDistance * 2.21, ...getBasis(normal) };
  });
  assignNumbers(faces);

  const body = new ConvexGeometry(faces.flatMap((face) => face.vertices));
  const normals = body.getAttribute('normal');
  const direction = new THREE.Vector3();
  const colors = [];
  for (let index = 0; index < normals.count; index += 3) {
    direction.fromBufferAttribute(normals, index);
    const face = faces.find(({ normal }) => normal.dot(direction) > 0.9999);
    const tint = face ? 0.72 + (face.value * 37 % 13) * 0.018 : 1.12;
    for (let vertex = 0; vertex < 3; vertex += 1) colors.push(tint, tint, tint);
  }
  body.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const shape = { faces, body, labels: makeLabelGeometry(faces) };
  shapeCache.set(sides, shape);
  return shape;
}

function makeAtlas(document) {
  const canvas = document.createElement('canvas');
  const tile = 128;
  canvas.width = tile * 10;
  canvas.height = tile * 10;
  const context = canvas.getContext('2d');
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.fillStyle = '#faf4ff';
  context.strokeStyle = '#24113c';
  context.lineWidth = 2.2;
  for (let value = 1; value <= 100; value += 1) {
    const x = (value - 1) % 10 * tile + tile / 2;
    const y = Math.floor((value - 1) / 10) * tile + tile / 2;
    context.font = `750 ${value === 100 ? 62 : 77}px system-ui, sans-serif`;
    context.strokeText(value, x, y + 2);
    context.fillText(value, x, y);
    if (value === 6 || value === 9) context.fillRect(x - 11, y + 33, 22, 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeShadow(document) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 5, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0, 0, 0, .78)');
  gradient.addColorStop(0.43, 'rgba(0, 0, 0, .53)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function makeCanvas(container) {
  const canvas = container.ownerDocument.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', pointerEvents: 'none' });
  return canvas;
}

function addSurfaceDetail(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDiceSurface;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDiceSurface = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDiceSurface;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float waves = sin(dot(vDiceSurface, vec3(9.0, 13.0, 8.0)) + 2.2 * sin(dot(vDiceSurface, vec3(3.0, -8.0, 6.0))));
      float fibers = sin(dot(vDiceSurface, vec3(18.0, -23.0, 5.0)) + 3.5 * waves);
      float grain = sin(dot(vDiceSurface, vec3(203.0, 183.0, 171.0))) * sin(dot(vDiceSurface, vec3(91.0, 179.0, 153.0)));
      diffuseColor.rgb *= 0.98 + 0.065 * waves + 0.038 * fibers + 0.025 * grain;
    `);
}

function makeWebGL(container) {
  const canvas = makeCanvas(container);
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return null;
  const document = container.ownerDocument;
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 50);
  camera.position.set(0, 0, 14);
  camera.lookAt(0, 0, 0);
  const generator = new THREE.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  const environment = generator.fromScene(studio, 0.06, 0.1, 100, { size: 128 });
  studio.dispose();
  generator.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.64;
  scene.add(new THREE.HemisphereLight(0xe9dcff, 0x392458, 0.9));
  for (const [color, intensity, position] of [
    [0xece2ff, 2.3, [-3, 5, 5]],
    [0xb173ff, 2.4, [3, 1.6, -2]],
    [0x745cff, 0.8, [0.2, -4, 3]],
  ]) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(...position);
    scene.add(light);
  }

  const atlas = makeAtlas(document);
  const shadowMap = makeShadow(document);
  const labelMaterial = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, alphaTest: 0.25, toneMapped: false, depthWrite: false });
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false });
  const bodyMaterial = new THREE.MeshPhysicalMaterial({ vertexColors: true });
  bodyMaterial.onBeforeCompile = addSurfaceDetail;
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const groups = new THREE.Group();
  const shadowGroup = new THREE.Group();
  scene.add(shadowGroup, groups);
  const visible = [];

  container.append(canvas);
  return {
    canvas,
    resize(width, height, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      camera.left = -VIEW_HEIGHT / 2 * width / height;
      camera.right = -camera.left;
      camera.updateProjectionMatrix();
    },
    replace(dice, { color = DEFAULT_COLOR, finish = 'gloss' }) {
      bodyMaterial.color.set(color);
      bodyMaterial.emissive.copy(bodyMaterial.color);
      bodyMaterial.emissiveIntensity = 0.105;
      Object.assign(bodyMaterial, finishes[finish] ?? finishes.gloss);
      bodyMaterial.needsUpdate = true;
      groups.clear();
      shadowGroup.clear();
      visible.length = 0;
      for (const { shape } of dice) {
        const group = new THREE.Group();
        const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
        group.add(new THREE.Mesh(shape.body, bodyMaterial), new THREE.Mesh(shape.labels, labelMaterial));
        groups.add(group);
        shadowGroup.add(shadow);
        visible.push({ group, shadow });
      }
    },
    render(dice) {
      dice.forEach(({ x, y, lift, size, orientation }, index) => {
        const { group, shadow } = visible[index];
        group.position.set(x, y + lift, lift * 0.3);
        group.scale.setScalar(size);
        group.quaternion.copy(orientation);
        shadow.position.set(x + 0.1 * size, y - 0.75 * size, -2);
        shadow.scale.set(size * (2.57 + lift * 0.2), size * (0.69 + lift * 0.13), 1);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      labelMaterial.dispose();
      bodyMaterial.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      shadowMap.dispose();
      atlas.dispose();
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

function makeCanvas2D(container) {
  const canvas = makeCanvas(container);
  const context = canvas.getContext('2d');
  if (!context) return null;
  container.append(canvas);
  const color = new THREE.Color(DEFAULT_COLOR);
  const light = new THREE.Vector3(-0.5, 0.72, 0.6).normalize();
  const fill = new THREE.Color();
  let scale = 1;

  return {
    canvas,
    resize(width, height, pixelRatio) {
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      scale = canvas.height / VIEW_HEIGHT;
    },
    replace(_dice, options) {
      color.set(options.color ?? DEFAULT_COLOR);
    },
    render(dice) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      for (const { x, y, lift, size, shape, orientation } of dice) {
        const radius = size * scale;
        const centerX = canvas.width / 2 + x * scale;
        const centerY = canvas.height / 2 - (y + lift) * scale;
        const shadow = context.createRadialGradient(0, 0, 0.1, 0, 0, radius * 1.19);
        shadow.addColorStop(0, '#0009');
        shadow.addColorStop(1, '#0000');
        context.save();
        context.translate(centerX + radius * 0.1, centerY + radius * 0.76 + lift * scale);
        context.scale(1, 0.27);
        context.fillStyle = shadow;
        context.fillRect(-radius * 1.3, -radius * 1.3, radius * 2.6, radius * 2.6);
        context.restore();

        const visible = shape.faces.map((face) => ({ face, normal: face.normal.clone().applyQuaternion(orientation) }))
          .filter(({ normal }) => normal.z > 0.02).sort((first, second) => first.normal.z - second.normal.z);
        const project = (point) => point.clone().applyQuaternion(orientation);
        for (const { face, normal } of visible) {
          const brightness = 0.34 + Math.max(0, normal.dot(light)) * 1.08 + normal.y * 0.11;
          const faceColor = fill.copy(color).multiplyScalar(brightness).getStyle();
          context.beginPath();
          face.vertices.forEach((point, index) => {
            const projected = project(point);
            const px = centerX + projected.x * radius;
            const py = centerY - projected.y * radius;
            if (index === 0) context.moveTo(px, py);
            else context.lineTo(px, py);
          });
          context.closePath();
          context.fillStyle = faceColor;
          context.strokeStyle = faceColor;
          context.lineWidth = Math.max(1, radius * 0.043);
          context.lineJoin = 'round';
          context.stroke();
          context.fill();

          const middle = project(face.center);
          const right = project(face.right);
          const up = project(face.up);
          const fontSize = radius * face.labelSize * 0.59;
          if (fontSize > 2) {
            context.save();
            context.translate(centerX + middle.x * radius, centerY - middle.y * radius);
            context.transform(right.x, -right.y, -up.x, up.y, 0, 0);
            context.fillStyle = '#faf4ff';
            context.font = `750 ${fontSize}px system-ui, sans-serif`;
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            context.fillText(face.value, 0, 0);
            context.restore();
          }
        }
      }
    },
    dispose() { canvas.remove(); },
  };
}

function getOrientation(face, index, sides) {
  const tilt = index % 3 - 1;
  const angle = sides === 4 ? 0.49 : 0.22;
  const destination = new THREE.Vector3(-angle + tilt * 0.04, angle + tilt * 0.035, 1).normalize();
  const { right, up } = getBasis(destination);
  const turn = new THREE.Quaternion().setFromAxisAngle(destination, -0.06 + tilt * 0.035);
  right.applyQuaternion(turn);
  up.applyQuaternion(turn);
  const source = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(face.right, face.up, face.normal));
  const target = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, destination));
  return target.multiply(source.invert());
}

function arrange(count, width, height) {
  const worldWidth = VIEW_HEIGHT * width / height;
  let best = { columns: 1, size: 0, score: 0 };
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);
    const size = Math.min(worldWidth * 0.92 / (columns * 2.27), VIEW_HEIGHT * 0.82 / (rows * 2.2), count === 1 ? 2.04 : 1.7);
    const score = size - (rows * columns - count) * 0.002;
    if (score > best.score) best = { columns, rows, size, score };
  }
  return best;
}

function getPose(dice, width, height) {
  const { columns, rows, size } = arrange(dice.length, width, height);
  dice.forEach((die, index) => {
    const row = Math.floor(index / columns);
    const populated = Math.min(columns, dice.length - row * columns);
    die.endX = (index % columns - (populated - 1) / 2) * size * 2.27;
    die.endY = ((rows - 1) / 2 - row) * size * 2.2 + (rows > 1 ? -0.24 : size * 0.07);
    die.size = size;
  });
}

function poseDice(dice, elapsed, duration) {
  for (const [index, die] of dice.entries()) {
    const delay = Math.min(125, index * 30);
    const time = duration ? THREE.MathUtils.clamp((elapsed - delay) / (duration - delay), 0, 1) : 1;
    const ease = 1 - (1 - time) ** 3;
    const bounce = Math.abs(Math.sin((time * 2.4 + 0.24) * Math.PI)) * (1 - time) ** 1.5;
    die.x = die.endX + die.startX * die.size * (1 - ease);
    die.y = die.endY + 0.36 * die.size * (1 - ease);
    die.lift = die.size * 0.77 * bounce;
    die.spin.setFromAxisAngle(die.axis, die.turns * (1 - time) ** 1.37);
    die.orientation.copy(die.spin).multiply(die.endOrientation);
  }
}

export function createDiceVisual(container) {
  let engine;
  try {
    engine = makeWebGL(container);
  } catch {
    engine = null;
  }
  engine ??= makeCanvas2D(container);
  if (!engine) return { available: false, preview() {}, roll: async () => {}, dispose() {} };

  const view = container.ownerDocument.defaultView;
  let dice = [];
  let settings = {};
  let width = 640;
  let height = 360;
  let frame;
  let finishRoll;
  let elapsed = 0;
  let duration = 0;
  let disposed = false;

  function render() {
    poseDice(dice, elapsed, duration);
    engine.render(dice);
  }

  function resize() {
    if (disposed) return;
    const bounds = container.getBoundingClientRect();
    width = Math.max(1, Math.round(bounds.width));
    height = Math.max(1, Math.round(bounds.height));
    engine.resize(width, height, Math.min(view.devicePixelRatio || 1, 2));
    getPose(dice, width, height);
    render();
  }

  function stop() {
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    frame = undefined;
    finishRoll?.();
    finishRoll = undefined;
  }

  function replace(results, options) {
    settings = options;
    dice = results.map(({ sides, value }, index) => {
      const shape = getShape(sides);
      const face = shape.faces.find((entry) => entry.value === value) ?? shape.faces[0];
      return {
        shape,
        endOrientation: getOrientation(face, index, sides),
        orientation: new THREE.Quaternion(),
        spin: new THREE.Quaternion(),
        axis: new THREE.Vector3(0.46 + Math.random(), 0.25 + Math.random(), Math.random() - 0.5).normalize(),
        turns: (Math.PI * 2) * (1.02 + Math.random() * 0.43) * (index % 2 === 0 ? 1 : -1),
        startX: (index % 2 === 0 ? -1 : 1) * (0.55 + Math.random() * 0.57),
      };
    });
    getPose(dice, width, height);
    engine.replace(dice, settings);
  }

  function onContextLost(event) {
    event.preventDefault();
    const fallback = makeCanvas2D(container);
    if (!fallback) return;
    engine.dispose();
    engine = fallback;
    engine.replace(dice, settings);
    resize();
  }

  engine.canvas.addEventListener('webglcontextlost', onContextLost, { once: true });
  const observer = new view.ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    available: true,
    preview(results = DEFAULT_DICE, options = {}) {
      if (disposed) return;
      stop();
      duration = 0;
      replace(results, options);
      render();
    },
    roll(results, options = {}) {
      if (disposed) return Promise.resolve();
      stop();
      duration = options.reducedMotion || results.length === 0 ? 0 : Math.min(1060, 900 + results.length * 20);
      elapsed = 0;
      replace(results, options);
      render();
      if (duration === 0) return Promise.resolve();
      const started = view.performance.now();
      return new Promise((resolve) => {
        finishRoll = resolve;
        function tick(now) {
          elapsed = now - started;
          render();
          if (elapsed < duration) frame = view.requestAnimationFrame(tick);
          else stop();
        }
        frame = view.requestAnimationFrame(tick);
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      observer.disconnect();
      engine.canvas.removeEventListener('webglcontextlost', onContextLost);
      engine.dispose();
    },
  };
}
