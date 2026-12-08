import { useEffect, useRef } from 'react';

const palettes = {
  winter: { base: '#142640', accent: '#8bbbe5' },
  cranberry: { base: '#591f30', accent: '#ef8794' },
  honey: { base: '#59421d', accent: '#f5ce6c' },
  spring: { base: '#24493c', accent: '#a2d4a0' },
  midnight: { base: '#33265c', accent: '#b8a5ee' },
};

const themePalettes = { christmas: 'cranberry', easter: 'honey', event: 'midnight' };

export function calendarColors(appearance, theme) {
  const preset = appearance?.palette;
  if (preset === 'custom') return { base: appearance.base, accent: appearance.accent };
  return palettes[preset] ?? palettes[themePalettes[theme]] ?? palettes.winter;
}

export function useWorldMotion(background, reduced) {
  const layer = useRef(null);
  const pointer = useRef({ x: 0, y: 0 });
  const orbit = useRef({ x: 0, y: 0 });

  function update() {
    if (!layer.current) return;
    const x = reduced ? 0 : pointer.current.x + orbit.current.x;
    const y = reduced ? 0 : pointer.current.y + orbit.current.y;
    layer.current.style.setProperty('--world-x', x.toFixed(2) + 'px');
    layer.current.style.setProperty('--world-y', y.toFixed(2) + 'px');
  }

  useEffect(() => {
    pointer.current = { x: 0, y: 0 };
    update();
  }, [background, reduced]);

  function followPointer(event) {
    if (!layer.current || reduced || event.pointerType === 'touch') return;
    pointer.current = { x: (event.clientX / window.innerWidth - .5) * -19, y: (event.clientY / window.innerHeight - .5) * -13 };
    update();
  }

  function clearPointer() {
    pointer.current = { x: 0, y: 0 };
    update();
  }

  function followOrbit(yaw, pitch) {
    orbit.current = { x: yaw * -.24, y: pitch * .3 };
    update();
  }

  return { layer, followPointer, clearPointer, followOrbit };
}
