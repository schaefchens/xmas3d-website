const tile = 128;
const columns = 8;
const palettes = {
  available: { fill: '#281a12ed', edge: '#e6b968', number: '#ffebbd' },
  locked: { fill: '#101a2be8', edge: '#a5b6cdca', number: '#fbf7ee' },
  opened: { fill: '#152e43ed', edge: '#a7cff2', number: '#dcf0ff' },
  unfinished: { fill: '#161d29ed', edge: '#748198', number: '#b5c2d1' },
};

export function doorStatus(day, opened, available, unfinishedDoors) {
  if (unfinishedDoors?.includes(day)) return 'unfinished';
  return opened.has(day) ? 'opened' : available.has(day) ? 'available' : 'locked';
}

export function numberAtlas(count) {
  const rows = Math.ceil(count / columns);
  const canvas = document.createElement('canvas');
  canvas.width = tile * columns;
  canvas.height = tile * rows;
  const context = canvas.getContext('2d');

  return {
    canvas,
    uvs(day) {
      const col = (day - 1) % columns;
      const row = Math.floor((day - 1) / columns);
      const left = col / columns;
      const right = (col + 1) / columns;
      const top = row / rows;
      const bottom = (row + 1) / rows;
      return [left, bottom, right, bottom, right, top, left, top];
    },
    paint(day, status, label, showLabel) {
      const color = palettes[status];
      const x = (day - 1) % columns * tile;
      const y = Math.floor((day - 1) / columns) * tile;
      context.clearRect(x, y, tile, tile);
      context.save();
      context.translate(x, y);
      context.beginPath();
      context.roundRect(8, 8, 112, 112, 20);
      context.fillStyle = color.fill;
      context.fill();
      context.strokeStyle = color.edge;
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = color.number;
      context.font = '550 70px "Source Serif 4", Georgia, serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      if (showLabel) context.fillText(label, 64, 65, 92);
      if (status !== 'available') {
        context.beginPath();
        context.arc(109, 20, 13, 0, Math.PI * 2);
        context.fillStyle = status === 'locked' ? '#29394c' : '#385973';
        context.fill();
        context.strokeStyle = '#e6f4ff';
        context.lineWidth = 2;
        context.lineJoin = 'round';
        context.lineCap = 'round';
        context.beginPath();
        if (status === 'locked') {
          context.roundRect(104, 19, 10, 7, 1);
          context.moveTo(106, 19);
          context.lineTo(106, 17);
          context.arc(109, 17, 3, Math.PI, 0);
          context.lineTo(112, 19);
        } else {
          context.moveTo(104, 20);
          context.lineTo(108, 24);
          context.lineTo(114, 16);
        }
        context.stroke();
      }
      context.restore();
    },
  };
}
