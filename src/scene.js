import {
  ADDRESS_CLAMP_TO_EDGE, AppBase, AppOptions, BLEND_NORMAL, CameraComponentSystem, Color,
  createGraphicsDevice, DEVICETYPE_WEBGL2, Entity, LightComponentSystem, Mesh, MeshInstance,
  PIXELFORMAT_SRGBA8, RenderComponentSystem, StandardMaterial, Texture, Vec3,
} from 'playcanvas';
import { coverSections, doorBounds } from './geometry';
import { doorStatus, numberAtlas } from './door-numbers';
import { mediaAspect, rewardImage } from './door-media';
const zFace = 0.145;
const homeYaw = -5;
const homePitch = 1.4;

export async function makeScene(canvas, cover, dimensions, doors, controls, markers, signals, abort) {
  const { width, height } = dimensions;
  const device = await createGraphicsDevice(canvas, {
    deviceTypes: [DEVICETYPE_WEBGL2], alpha: true, antialias: true, powerPreference: 'low-power',
  });
  if (abort.aborted) {
    device.destroy();
    return null;
  }
  device.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
  const app = new AppBase(canvas);
  const options = new AppOptions();
  options.graphicsDevice = device;
  options.componentSystems = [RenderComponentSystem, CameraComponentSystem, LightComponentSystem];
  app.init(options);
  app.scene.ambientLight = new Color(0.55, 0.63, 0.78);
  const materials = [];
  const textures = new Set();
  const meshes = [];
  let started = false;
  let disposed = false;

  function material(properties) {
    const value = new StandardMaterial();
    Object.assign(value, properties);
    materials.push(value);
    value.update();
    return value;
  }

  function box(parent, mat, x, y, z, w, h, depth) {
    const object = new Entity();
    object.addComponent('render', { type: 'box', material: mat });
    object.setLocalPosition(x, y, z);
    object.setLocalScale(w, h, depth);
    parent.addChild(object);
    return object;
  }

  function surface(parent, mat, positions, uvs, indices) {
    const mesh = new Mesh(device);
    const normals = new Float32Array(positions.length);
    for (let index = 2; index < normals.length; index += 3) normals[index] = 1;
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setUvs(0, uvs);
    mesh.setIndices(indices);
    mesh.update();
    meshes.push(mesh);
    const object = new Entity();
    object.addComponent('render', { meshInstances: [new MeshInstance(mesh, mat)] });
    parent.addChild(object);
    return object;
  }

  function quad(parent, mat, left, bottom, right, top, z, uv) {
    return surface(parent, mat, [left, bottom, z, right, bottom, z, right, top, z, left, top, z], uv, [0, 1, 2, 0, 2, 3]);
  }

  function coverUV(left, bottom, right, top) {
    const l = left / width + 0.5;
    const r = right / width + 0.5;
    const b = 0.5 - bottom / height;
    const t = 0.5 - top / height;
    return [l, b, r, b, r, t, l, t];
  }

  function eggGeometry(cell, hinge, face, paper, outline, root) {
    const steps = 40;
    const vectors = Array.from({ length: steps }, (_, index) => {
      const angle = index * Math.PI * 2 / steps;
      const x = Math.cos(angle), y = Math.sin(angle);
      return {
        egg: [x * (1 - 0.14 * y) * 0.97, y],
        box: [x / Math.max(Math.abs(x), Math.abs(y)), y / Math.max(Math.abs(x), Math.abs(y))],
      };
    });
    const point = ([x, y]) => [x * cell.width / 2, y * cell.height / 2];
    const uv = (x, y) => [0.5 + (cell.x + x) / width, 0.5 - (cell.y + y) / height];
    const panel = [cell.width / 2, 0, .003], backing = [cell.width / 2, 0, .001];
    const panelUVs = uv(0, 0), triangles = [];
    const patch = [], patchUVs = [], rim = [], ring = [];
    for (let index = 0; index < steps; index++) {
      const [x, y] = point(vectors[index].egg);
      const [bx, by] = point(vectors[index].box);
      panel.push(x + cell.width / 2, y, .003);
      backing.push(x + cell.width / 2, y, .001);
      panelUVs.push(...uv(x, y));
      patch.push(cell.x + x, cell.y + y, zFace, cell.x + bx, cell.y + by, zFace);
      patchUVs.push(...uv(x, y), ...uv(bx, by));
      rim.push(x * .965 + cell.width / 2, y * .965, .006, x + cell.width / 2, y, .006);
      const next = (index + 1) % steps;
      triangles.push(0, index + 1, next + 1);
      ring.push(2 * index, 2 * index + 1, 2 * next + 1, 2 * index, 2 * next + 1, 2 * next);
    }
    surface(root, face, patch, patchUVs, ring);
    surface(hinge, face, panel, panelUVs, triangles);
    surface(hinge, paper, backing, panelUVs, [...triangles].reverse());
    return surface(hinge, outline, rim, new Array(steps * 4).fill(0), ring);
  }

  function artworkFrame(sourceWidth, sourceHeight, aspect, limit) {
    const ratio = aspect || sourceWidth / sourceHeight;
    const width = Math.min(limit, limit * ratio, Math.max(sourceWidth, sourceHeight * ratio));
    const frame = document.createElement('canvas');
    frame.width = Math.max(2, Math.round(width));
    frame.height = Math.max(2, Math.round(width / ratio));
    return frame;
  }

  function drawArtwork(frame, source, sourceWidth, sourceHeight, contain) {
    const context = frame.getContext('2d');
    const fit = contain ? Math.min : Math.max;
    const scale = fit(frame.width / sourceWidth, frame.height / sourceHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    if (contain) {
      context.fillStyle = '#141d2e';
      context.fillRect(0, 0, frame.width, frame.height);
    }
    context.drawImage(source, (frame.width - drawWidth) / 2, (frame.height - drawHeight) / 2, drawWidth, drawHeight);
  }

  function artworkTexture(frame, mipmaps) {
    const texture = new Texture(device, {
      name: mipmaps ? 'Calendar artwork' : 'Animated calendar artwork',
      width: frame.width, height: frame.height, format: PIXELFORMAT_SRGBA8,
      addressU: ADDRESS_CLAMP_TO_EDGE, addressV: ADDRESS_CLAMP_TO_EDGE, anisotropy: mipmaps ? 4 : 1, mipmaps,
    });
    textures.add(texture);
    texture.setSource(frame);
    return texture;
  }

  function loadArtwork(url, aspect, limit = 1536, contain = false) {
    return new Promise((resolve, reject) => {
      const source = new Image();
      source.onload = () => {
        if (disposed || abort.aborted) {
          resolve(null);
          return;
        }
        try {
          const frame = artworkFrame(source.naturalWidth, source.naturalHeight, aspect, limit);
          drawArtwork(frame, source, source.naturalWidth, source.naturalHeight, contain);
          resolve(artworkTexture(frame, true));
        } catch (error) {
          reject(error);
        }
      };
      source.onerror = () => reject(new Error('Calendar artwork could not be loaded.'));
      source.src = url;
    });
  }

  const root = new Entity('Calendar');
  app.root.addChild(root);
  const camera = new Entity('Camera');
  camera.addComponent('camera', { fov: 36, clearColor: new Color(0, 0, 0, 0), nearClip: 0.1, farClip: 50 });
  app.root.addChild(camera);

  function light(color, intensity, x, y, z) {
    const lamp = new Entity();
    lamp.addComponent('light', { type: 'directional', color, intensity });
    lamp.setEulerAngles(x, y, z);
    app.root.addChild(lamp);
    return lamp;
  }

  light(new Color(0.66, 0.79, 1), 1.4, 47, -38, -20);
  const steadyWarmLight = 1.7;
  const warm = light(new Color(1, 0.65, 0.31), steadyWarmLight, 21, 53, -8);
  const edge = material({ diffuse: new Color(0.105, 0.145, 0.215), metalness: 0.48, useMetalness: true, gloss: 0.55 });
  const copper = material({ diffuse: new Color(0.22, 0.155, 0.09), emissive: new Color(0.16, 0.117, 0.068), gloss: 0.6 });
  const crease = material({ emissive: new Color(0.52, 0.58, 0.66), useLighting: false, opacity: 0.44, blendType: BLEND_NORMAL, depthWrite: false });
  const hollow = material({ diffuse: new Color(0.027, 0.042, 0.072), emissive: new Color(0.026, 0.042, 0.068) });
  const paper = material({ diffuse: new Color(0.44, 0.235, 0.102), emissive: new Color(0.11, 0.057, 0.022) });
  const whiteCover = new Color(1, 1, 1);
  const stillCoverColor = cover ? whiteCover : new Color(0.14, 0.21, 0.30);
  const face = material({
    diffuse: new Color(0, 0, 0),
    emissive: stillCoverColor,
    useLighting: false,
  });
  const inset = material({ emissive: new Color(0.31, 0.15, 0.051), useLighting: false });
  const atlas = numberAtlas(doors.length);
  const numbers = new Texture(device, {
    name: 'Door numbers', width: atlas.canvas.width, height: atlas.canvas.height,
    format: PIXELFORMAT_SRGBA8, addressU: ADDRESS_CLAMP_TO_EDGE, addressV: ADDRESS_CLAMP_TO_EDGE,
    anisotropy: 4, mipmaps: true,
  });
  textures.add(numbers);
  numbers.setSource(atlas.canvas);
  const numberMaterial = material({
    diffuse: new Color(0, 0, 0), emissive: new Color(1, 1, 1), emissiveMap: numbers,
    opacityMap: numbers, opacityMapChannel: 'a', blendType: BLEND_NORMAL, depthWrite: false, useLighting: false,
  });

  box(root, edge, 0, 0, -0.25, width + 0.105, height + 0.105, 0.48);
  box(root, hollow, 0, 0, -0.075, width, height, 0.16);
  const border = 0.038;
  box(root, copper, 0, height / 2 + border / 2, zFace - 0.005, width + border * 2, border, 0.052);
  box(root, copper, 0, -height / 2 - border / 2, zFace - 0.005, width + border * 2, border, 0.052);
  box(root, copper, -width / 2 - border / 2, 0, zFace - 0.005, border, height, 0.052);
  box(root, copper, width / 2 + border / 2, 0, zFace - 0.005, border, height, 0.052);

  // Both the fixed cover and the hinged doors sample the same full-board artwork.
  const positions = [];
  const uvs = [];
  const indices = [];
  for (const { left, bottom, right, top } of coverSections(doors, dimensions)) {
    const first = positions.length / 3;
    positions.push(left, bottom, zFace, right, bottom, zFace, right, top, zFace, left, top, zFace);
    uvs.push(...coverUV(left, bottom, right, top));
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  surface(root, face, positions, uvs, indices);

  const panelByDay = new Map();
  for (const cell of doors) {
    const { day, x, y } = cell;
    const { left, bottom, right, top } = doorBounds(cell);
    box(root, inset, x, y, 0.016, cell.width - 0.049, cell.height - 0.049, 0.02);
    const hinge = new Entity('Door ' + day);
    root.addChild(hinge);
    hinge.setLocalPosition(left, y, zFace - 0.003);
    const borders = [];
    const egg = controls.current.shape === 'egg';
    if (egg) {
      borders.push(eggGeometry(cell, hinge, face, paper, crease, root));
    } else {
      box(hinge, paper, cell.width / 2, 0, -0.015, cell.width - 0.017, cell.height - 0.017, 0.031);
      quad(hinge, face, 0, -cell.height / 2, cell.width, cell.height / 2, 0.003, coverUV(left, bottom, right, top));
      const s = 0.012, pad = 0.014;
      for (const [x0, y0, x1, y1] of [
        [pad, -cell.height / 2 + pad, cell.width - pad, -cell.height / 2 + pad + s],
        [pad, cell.height / 2 - pad - s, cell.width - pad, cell.height / 2 - pad],
        [pad, -cell.height / 2 + pad + s, pad + s, cell.height / 2 - pad - s],
        [cell.width - pad - s, -cell.height / 2 + pad + s, cell.width - pad, cell.height / 2 - pad - s],
      ]) {
        borders.push(quad(hinge, crease, x0, y0, x1, y1, .005, [0, 0, 1, 0, 1, 1, 0, 1]));
      }
    }
    const halfBadge = Math.min(cell.width, cell.height) * (egg ? .31 : .41);
    const badge = quad(hinge, numberMaterial, cell.width / 2 - halfBadge, -halfBadge, cell.width / 2 + halfBadge,
      halfBadge, 0.008, atlas.uvs(day));
    panelByDay.set(day, { hinge, cell, borders, badge, angle: 0 });
  }

  let yaw = homeYaw;
  let pitch = homePitch;
  let cameraX = 0;
  let cameraY = 0;
  let distance;
  let viewportWidth = 1;
  let viewportHeight = 1;
  let time = 0;
  const world = new Vec3();
  const point = new Vec3();
  const center = new Vec3();
  const edgePoint = new Vec3();
  const vertical = new Vec3();
  let stillCover = null;
  let motionTexture = null;
  let motionFrame = null;
  let previousVideo = null;
  let previousVideoTime = -1;

  function updateAnimatedCover(video) {
    if (!video || video.paused || video.readyState < 2 || !video.videoWidth) {
      if (motionTexture && face.emissiveMap === motionTexture) {
        face.emissiveMap = stillCover;
        face.emissive = stillCoverColor;
        face.update();
      }
      return;
    }
    const currentTime = video.currentTime;
    if (previousVideo === video && Math.abs(currentTime - previousVideoTime) < .035 && face.emissiveMap === motionTexture) return;
    motionFrame ??= artworkFrame(video.videoWidth, video.videoHeight, width / height, 1024);
    drawArtwork(motionFrame, video, video.videoWidth, video.videoHeight, false);
    if (motionTexture) motionTexture.upload();
    else motionTexture = artworkTexture(motionFrame, false);
    previousVideo = video;
    previousVideoTime = currentTime;
    if (face.emissiveMap !== motionTexture) {
      face.emissiveMap = motionTexture;
      face.emissive = whiteCover;
      face.update();
    }
  }

  function showSurpriseImage(panel, reward) {
    const url = rewardImage(reward);
    const aspect = mediaAspect(reward.mediaFormat);
    const source = url ? url + '|' + aspect : null;
    if (source === panel.reward) return;
    panel.reward = source;
    if (panel.imageEntity) panel.imageEntity.enabled = false;
    if (!url) return;

    loadArtwork(url, aspect, 640, true).then(texture => {
      if (!texture || disposed) return;
      if (panel.reward !== source) {
        textures.delete(texture);
        texture.destroy();
        return;
      }
      if (!panel.imageMaterial) {
        panel.imageMaterial = material({ diffuse: new Color(0, 0, 0), emissive: new Color(1, 1, 1), useLighting: false });
        panel.imageEntity = quad(root, panel.imageMaterial, -0.5, -0.5, 0.5, 0.5, 0, [0, 1, 1, 1, 1, 0, 0, 0]);
        panel.imageEntity.setLocalPosition(panel.cell.x, panel.cell.y, 0.034);
      }
      const ratio = texture.width / texture.height;
      const imageWidth = Math.min(panel.cell.width - 0.074, (panel.cell.height - 0.074) * ratio);
      panel.imageEntity.setLocalScale(imageWidth, imageWidth / ratio, 1);
      panel.imageEntity.enabled = true;
      const old = panel.imageMaterial.emissiveMap;
      panel.imageMaterial.emissiveMap = texture;
      panel.imageMaterial.update();
      if (old) {
        textures.delete(old);
        old.destroy();
      }
    }).catch(() => {});
  }

  function project(x, y, z, result) {
    world.set(x, y, z);
    root.getWorldTransform().transformPoint(world, point);
    camera.camera.worldToScreen(point, result, viewportWidth, viewportHeight);
  }

  function resize() {
    viewportWidth = Math.max(1, canvas.clientWidth);
    viewportHeight = Math.max(1, canvas.clientHeight);
    device.resizeCanvas(viewportWidth, viewportHeight);
    camera.camera.aspectRatio = viewportWidth / viewportHeight;
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  function frame(dt) {
    const input = controls.current;
    updateAnimatedCover(input.coverVideo?.current);
    const active = panelByDay.get(input.active);
    const step = input.reduced ? 1 : 1 - Math.exp(-7.3 * dt);
    const stretch = camera.camera.aspectRatio;
    const fovHalf = Math.tan(18 * Math.PI / 180);
    const overview = Math.max(width / (stretch * 0.922), height / 0.91) / (2 * fovHalf) + 0.19;
    const targetDistance = active
      ? Math.max(1.95, Math.max(active.cell.width * 2.15 / stretch, active.cell.height * 2.25) / (2 * fovHalf))
      : overview;
    distance = distance === undefined ? targetDistance : distance + (targetDistance - distance) * step;
    yaw += ((active ? 0 : input.yaw) - yaw) * step;
    pitch += ((active ? 0 : input.pitch) - pitch) * step;
    root.setLocalEulerAngles(pitch, yaw, 0);
    cameraX += ((active?.cell.x ?? 0) - cameraX) * step;
    cameraY += ((active ? active.cell.y - 0.07 : -0.02) - cameraY) * step;
    camera.setPosition(cameraX, cameraY, distance);
    time += dt;
    if (input.animatedLighting && !input.reduced) {
      warm.light.intensity = 1.65 + Math.sin(time * 1.12) * 0.28;
    } else if (warm.light.intensity !== steadyWarmLight) {
      warm.light.intensity = steadyWarmLight;
    }

    let updatedNumbers = false;
    for (const [day, panel] of panelByDay) {
      const { cell, hinge } = panel;
      const isActive = input.active === day;
      const status = doorStatus(day, input.opened, input.available, input.unfinishedDoors);
      const visible = !input.hidden.has(day);
      const showLabel = !input.masked.has(day);
      const label = input.labels[day - 1] || String(day);
      const appearance = [status, label, showLabel, visible].join(':');
      if (panel.appearance !== appearance) {
        panel.appearance = appearance;
        panel.badge.enabled = visible;
        for (const border of panel.borders) border.enabled = visible;
        atlas.paint(day, status, label, showLabel);
        updatedNumbers = true;
      }
      const aim = input.opened.has(day) ? (isActive ? -108 : -39) : isActive ? -109 * input.gesture : 0;
      const doorStep = input.reduced ? 1 : 1 - Math.exp(-15 * dt);
      panel.angle += (aim - panel.angle) * doorStep;
      hinge.setLocalEulerAngles(0, panel.angle, 0);
      if (isActive && input.reward?.day === day) showSurpriseImage(panel, input.reward);
      const marker = markers.current.get(day);
      if (!marker || (active && !isActive)) continue;
      project(cell.x, cell.y, zFace, center);
      project(cell.x + cell.width / 2, cell.y, zFace, edgePoint);
      project(cell.x, cell.y + cell.height / 2, zFace, vertical);
      marker.style.left = center.x + 'px';
      marker.style.top = center.y + 'px';
      marker.style.width = Math.max(1, Math.abs(edgePoint.x - center.x) * 1.98) + 'px';
      marker.style.height = Math.max(1, Math.abs(vertical.y - center.y) * 1.98) + 'px';
    }
    if (updatedNumbers) numbers.upload();
    if (!started) {
      started = true;
      signals.ready();
    }
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    app.off('update', frame);
    app.destroy();
    // The app owns the render components and their geometry.
    for (const mesh of meshes) {
      if (mesh.vertexBuffer) mesh.destroy();
    }
    for (const value of materials) value.destroy();
    for (const texture of textures) texture.destroy();
  }

  try {
    const [texture] = await Promise.all([
      cover ? loadArtwork(cover, width / height) : null,
      document.fonts.load('550 70px "Source Serif 4"').catch(() => {}),
    ]);
    if ((cover && !texture) || abort.aborted) {
      destroy();
      return null;
    }
    stillCover = texture;
    face.emissiveMap = stillCover;
    face.update();
    canvas.addEventListener('webglcontextlost', signals.lost, { signal: abort });
    app.on('update', frame);
    app.start();
    return { destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
