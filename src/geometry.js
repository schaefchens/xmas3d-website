const gridOrder = [8, 17, 3, 21, 12, 6, 14, 1, 23, 10, 4, 19, 5, 16, 11, 24, 7, 13, 22, 9, 18, 2, 20, 15];
export const board = { width: 9, height: 6, innerWidth: 8.44, innerHeight: 5.42 };
const portrait = { width: 6, height: 9, innerWidth: 5.42, innerHeight: 8.44 };

export function boardDimensions(orientation) {
  return orientation === 'portrait' ? portrait : board;
}

const grid = gridOrder.map((day, index) => {
  const width = board.innerWidth / 6;
  const height = board.innerHeight / 4;
  return { day, width, height, x: (index % 6 - 2.5) * width, y: (1.5 - Math.floor(index / 6)) * height };
});

function randomForYear(year) {
  let state = Math.imul(year, 2654435761);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const scatterGap = 0.11;
const doorScale = { 'extra-small': 0.53, small: 0.65, medium: 0.86, large: 1.12, 'extra-large': 1.18 };

function chooseDoorScales(random, sizes, count) {
  return Array.from({ length: count }, (_, index) => {
    const varied = 0.65 + random() * 0.47;
    const size = sizes[index];
    return Object.hasOwn(doorScale, size) ? doorScale[size] : varied;
  });
}

function gridDoors(scales, random) {
  const count = scales.length;
  const columns = Math.ceil(Math.sqrt(count * 1.5));
  const rows = Math.ceil(count / columns);
  const width = board.innerWidth / columns;
  const height = board.innerHeight / rows;
  const cells = count === 24 ? grid : scales.map((_, index) => ({
    day: index + 1, width, height,
    x: (index % columns - (columns - 1) / 2) * width,
    y: ((rows - 1) / 2 - Math.floor(index / columns)) * height,
  }));
  return cells.map(cell => {
    const scale = 0.84 * scales[cell.day - 1];
    // A jittered fallback keeps the doors safely inside their cells.
    const wiggle = random ? (1 - scale) * 0.88 : 0;
    return {
      day: cell.day, width: cell.width * scale, height: cell.height * scale,
      x: cell.x + (random ? (random() - 0.5) * cell.width * wiggle : 0),
      y: cell.y + (random ? (random() - 0.5) * cell.height * wiggle : 0),
    };
  });
}

function placeDoors(random, requests, scale, dimensions = board, fixed = []) {
  const doors = [...fixed];
  for (const request of requests) {
    const { day } = request;
    const width = request.width * scale;
    const height = request.height * scale;
    let best;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 160; attempt++) {
      const x = (random() - 0.5) * (dimensions.innerWidth - width);
      const y = (random() - 0.5) * (dimensions.innerHeight - height);
      let clearance = Infinity;
      for (const other of doors) {
        const horizontal = Math.abs(other.x - x) - (other.width + width) / 2;
        const vertical = Math.abs(other.y - y) - (other.height + height) / 2;
        clearance = Math.min(clearance, Math.max(horizontal, vertical));
        if (clearance < scatterGap) break;
      }
      if (clearance < scatterGap) continue;
      const score = Math.min(clearance, 0.4) * (0.8 + random() * 0.4);
      if (score > bestScore) {
        bestScore = score;
        best = { day, x, y, width, height };
      }
    }
    if (!best) return null;
    doors.push(best);
  }
  return doors.sort((a, b) => a.day - b.day);
}

function scatter(random, scales) {
  // Seat the largest doors first, then shrink the whole layout together if needed.
  const requests = scales.map((size, index) => ({ day: index + 1, width: size * 1.2, height: size * 1.14 }))
    .sort((a, b) => b.width - a.width);
  for (const scale of [1, 0.92, 0.84, 0.76, 0.68]) {
    const doors = placeDoors(random, requests, scale);
    if (doors) return doors;
  }
  return gridDoors(scales, random);
}

function manualDoors(automatic, positions, dimensions, random) {
  const fixed = [];
  const placed = automatic.filter(door => positions[door.day - 1]).map(door => {
    const position = positions[door.day - 1];
    const limit = (value, size) => Math.min(size / 2 - .15, Math.max(-size / 2 + .15, value));
    return {
      ...door,
      x: limit((position.x / 100 - .5) * dimensions.width, dimensions.width),
      y: limit((.5 - position.y / 100) * dimensions.height, dimensions.height),
    };
  });
  if (!placed.length) return automatic;
  for (const door of placed) {
    let scale = Math.min(1, (dimensions.width - 2 * Math.abs(door.x)) / door.width,
      (dimensions.height - 2 * Math.abs(door.y)) / door.height);
    for (const other of placed) {
      if (other === door) continue;
      const separation = Math.max(
        2 * Math.abs(other.x - door.x) / (door.width + other.width),
        2 * Math.abs(other.y - door.y) / (door.height + other.height),
      );
      scale = Math.min(scale, .88 * separation);
    }
    fixed.push({ ...door, width: door.width * scale, height: door.height * scale });
  }
  const remaining = automatic.filter(door => !positions[door.day - 1]);
  for (const scale of [1, .84, .68, .52, .35, .2]) {
    const placed = placeDoors(random, remaining, scale, dimensions, fixed);
    if (placed) return placed;
  }
  return automatic;
}

export function doorsForLayout(year, layout, orientation, sizes = [], count = 24, positions = [], shape = 'rectangle') {
  const random = randomForYear(year);
  const scales = chooseDoorScales(random, sizes, count);
  const doors = layout === 'grid' ? gridDoors(scales) : scatter(random, scales);
  let oriented = orientation === 'portrait' ? doors.map(({ day, x, y, width, height }) => ({
    day, x: -y, y: x, width: height, height: width,
  })) : doors;
  if (shape === 'egg') oriented = oriented.map(door => ({ ...door, width: Math.min(door.width, door.height * .76) }));
  return positions.length ? manualDoors(oriented, positions, boardDimensions(orientation), random) : oriented;
}

export function doorBounds({ x, y, width, height }) {
  return { left: x - width / 2, bottom: y - height / 2, right: x + width / 2, top: y + height / 2 };
}

export function coverSections(doors, dimensions = board) {
  const edge = dimensions.width / 2;
  const openings = doors.map(doorBounds);
  const edges = new Set([-dimensions.height / 2, dimensions.height / 2]);
  for (const { top, bottom } of openings) {
    edges.add(top);
    edges.add(bottom);
  }
  const heights = [...edges].sort((a, b) => a - b);
  const sections = [];
  const epsilon = 0.000001;
  for (let index = 1; index < heights.length; index++) {
    const bottom = heights[index - 1];
    const top = heights[index];
    if (top - bottom < epsilon) continue;
    const middle = (bottom + top) / 2;
    const gaps = openings.filter(door => door.bottom < middle && middle < door.top)
      .sort((a, b) => a.left - b.left);
    let left = -edge;
    for (const gap of gaps) {
      if (gap.left - left > epsilon) sections.push({ left, bottom, right: gap.left, top });
      left = gap.right;
    }
    if (edge - left > epsilon) sections.push({ left, bottom, right: edge, top });
  }
  return sections;
}
