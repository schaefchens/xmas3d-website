import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CircleDashed, Gift, LockKeyhole, Maximize, Move, RotateCcw, Snowflake, X } from 'lucide-react';
import { boardDimensions, doorsForLayout } from './geometry';
import { doorStatus } from './door-numbers';
import { rewardImage } from './door-media';
import { useLanguage } from './i18n';
import { BackdropButton, MotionToggle, SceneVideo } from './shared';

const baseline = { yaw: -5, pitch: 1.4 };
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const flakes = Array.from({ length: 44 }, (_, index) => {
  const i = index + 1;
  return { x: (i * 43.771) % 100, size: i % 11 === 0 ? 4 : i % 3 + 1, duration: 9 + (i * 7.61) % 15, offset: -(i * 5.853) % 24, opacity: 0.27 + (i * 0.135) % 0.58 };
});

export function Snow({ ambient = false }) {
  return <div className={ambient ? 'snow ambient-snow' : 'snow'} aria-hidden="true">
    {flakes.slice(0, ambient ? 22 : 44).map((flake, index) => <i key={index} style={{
      '--x': flake.x + '%', '--size': flake.size + 'px', '--duration': flake.duration + 's',
      '--delay': flake.offset + 's', '--opacity': flake.opacity,
    }} />)}
  </div>;
}

const petalPaths = Array.from({ length: 18 }, (_, index) => {
  const seed = index + 1;
  const duration = 13 + (seed * 3.71) % 9;
  const drift = (seed % 2 ? -1 : 1) * (18 + (seed * 6.27) % 29);
  return {
    '--x': 2 + (seed * 34.37) % 96 + '%',
    '--size': 6 + (seed * 2.73) % 10 + 'px',
    '--duration': duration + 's',
    '--delay': -((seed * 6.23) % duration) + 's',
    '--drift': drift + 'px',
    '--flutter': 3.8 + (seed * .71) % 3 + 's',
    '--opacity': .46 + (seed * .127) % .39,
  };
});

function FallingPetals() {
  return <div className="falling-petals" aria-hidden="true">
    {petalPaths.map((style, index) => <i key={index} style={style} />)}
  </div>;
}

export function Board({ calendar, opened, available, doorName, active, onChoose, onOpen, onCancel, onThreshold, onOrbit, working, sceneReward, reduced, feedback, markerFocus, focusView, onFocusView, onShowBackdrop, coverVideo, videoPaused, videoPlaying, onVideoToggle, onVideoPlaybackChange }) {
  const { t } = useLanguage();
  const { snow = true, petals = false, lighting = true, sparkles = true } = calendar.effects ?? {};
  const canvas = useRef(null);
  const markers = useRef(new Map());
  const controls = useRef({ ...baseline, gesture: 0 });
  const drag = useRef(null);
  const holdTimer = useRef(0);
  const ignoreClickUntil = useRef(0);
  const [canvasReady, setCanvasReady] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [flat, setFlat] = useState(baseline);
  const [pull, setPull] = useState(0);
  const [discovered, setDiscovered] = useState(() => new Set());
  const [shownLabel, setShownLabel] = useState(null);
  const [hold, setHold] = useState(null);
  const [huntMessage, setHuntMessage] = useState('');
  const { shape, visibility = 'visible', placement, theme } = calendar.design ?? {};
  const hunting = visibility !== 'visible';
  const count = calendar.doorCount ?? 24;
  const orientation = calendar.orientation;
  const board = boardDimensions(orientation);
  const sizeKey = calendar.doorSizes?.join(',') ?? '';
  const placementKey = JSON.stringify(placement === 'manual' ? calendar.doorPositions ?? [] : []);
  const doors = useMemo(() => doorsForLayout(calendar.year, calendar.layout, orientation, sizeKey.split(','), count, JSON.parse(placementKey), shape),
    [calendar.year, calendar.layout, orientation, sizeKey, count, placementKey, shape]);
  const hidden = new Set(doors.map(cell => cell.day).filter(day =>
    (visibility === 'hidden' || (visibility === 'mixed' && calendar.hiddenDoors?.includes(day))) && !opened.has(day) && !discovered.has(day)));
  const masked = new Set(visibility === 'labels' ? doors.map(cell => cell.day).filter(day => !opened.has(day) && shownLabel !== day) : []);
  Object.assign(controls.current, {
    opened, active, reduced, available, hidden, masked, shape, coverVideo, labels: calendar.doorLabels ?? [],
    reward: sceneReward, unfinishedDoors: calendar.unfinishedDoors, animatedLighting: lighting,
  });

  useEffect(() => {
    const controller = new AbortController();
    let scene;
    setCanvasReady(false);
    const resetMarkers = () => {
      for (const marker of markers.current.values()) {
        for (const property of ['left', 'top', 'width', 'height']) marker.style.removeProperty(property);
      }
    };
    import('./scene').then(({ makeScene }) => {
      if (controller.signal.aborted) return null;
      return makeScene(canvas.current, calendar.cover, board, doors, controls, markers, {
        ready: () => { if (!controller.signal.aborted) setCanvasReady(true); },
        lost: () => {
          resetMarkers();
          setFlat({ yaw: controls.current.yaw, pitch: controls.current.pitch });
          setCanvasReady(false);
        },
      }, controller.signal);
    }).then(result => {
      scene = result;
      if (controller.signal.aborted) scene?.destroy();
    }).catch(() => { if (!controller.signal.aborted) resetMarkers(); });
    return () => { controller.abort(); scene?.destroy(); resetMarkers(); };
  }, [calendar.cover, board, doors, shape]);

  useEffect(() => () => clearTimeout(holdTimer.current), []);

  useEffect(() => {
    if (!active && markerFocus.current) {
      const marker = markers.current.get(markerFocus.current);
      marker?.focus({ preventScroll: true });
      markerFocus.current = null;
    }
  }, [active, markerFocus]);

  function updateGesture(next) {
    controls.current.gesture = next;
    setPull(next);
  }

  function orbit(yaw, pitch) {
    Object.assign(controls.current, { yaw, pitch });
    if (!canvasReady) setFlat({ yaw, pitch });
    onOrbit?.(yaw - baseline.yaw, pitch - baseline.pitch);
  }

  function discover(day) {
    if (visibility === 'labels') {
      setShownLabel(day);
    } else {
      setDiscovered(previous => new Set([...previous, day]));
    }
    setHuntMessage(t('Found {door}. Tap it to open.', { door: doorName(day) }));
  }

  function findAt(x, y) {
    let best;
    let distance = Infinity;
    for (const day of [...hidden, ...masked]) {
      const position = markers.current.get(day)?.getBoundingClientRect();
      if (!position || position.width === 0) continue;
      const dx = x - position.left - position.width / 2;
      const dy = y - position.top - position.height / 2;
      const normalized = (dx / Math.max(12, position.width * .57)) ** 2 + (dy / Math.max(12, position.height * .57)) ** 2;
      if (normalized <= 1 && normalized < distance) {
        best = day;
        distance = normalized;
      }
    }
    return best;
  }

  function cancelHold() {
    clearTimeout(holdTimer.current);
    setHold(null);
  }

  function begin(event) {
    if (working || event.button !== 0 || drag.current || event.target.closest('[data-stage-control]')) return;
    ignoreClickUntil.current = 0;
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      yaw: controls.current.yaw, pitch: controls.current.pitch, moved: false, threshold: false,
    };
    if (active || (!hidden.size && !masked.size)) return;
    const pointer = drag.current;
    const stage = event.currentTarget.getBoundingClientRect();
    setHuntMessage('');
    setHold({ x: pointer.x - stage.left, y: pointer.y - stage.top });
    holdTimer.current = setTimeout(() => {
      if (drag.current !== pointer || pointer.moved) return;
      pointer.holdDone = true;
      setHold(null);
      const day = findAt(pointer.x, pointer.y);
      if (day) discover(day);
      else setHuntMessage(t('Try holding another spot.'));
    }, 1000);
  }

  function move(event) {
    const pointer = drag.current;
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.moved && Math.abs(dx) + Math.abs(dy) > 8) {
      pointer.moved = true;
      cancelHold();
      setGrabbing(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!pointer.moved) return;
    if (!active) {
      orbit(clamp(pointer.yaw + dx * 0.15, -50, 50), clamp(pointer.pitch - dy * 0.13, -24, 24));
    } else if (!opened.has(active)) {
      const next = clamp(Math.max(Math.abs(dx), Math.max(0, -dy) * 0.9) / 112, 0, 0.89);
      updateGesture(next);
      if (next >= 0.55 && !pointer.threshold) {
        pointer.threshold = true;
        onThreshold();
      }
    }
  }

  function end(event) {
    const pointer = drag.current;
    if (pointer?.id !== event.pointerId) return;
    drag.current = null;
    cancelHold();
    setGrabbing(false);
    if (pointer.moved || pointer.holdDone) ignoreClickUntil.current = performance.now() + 300;
    if (active && controls.current.gesture >= 0.55 && event.type === 'pointerup') {
      onOpen();
    } else {
      updateGesture(0);
    }
  }

  useEffect(() => {
    if (!active || !working) updateGesture(0);
  }, [active, working]);

  function keyOrbit(event) {
    if (active || event.target !== event.currentTarget || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const cx = controls.current.yaw;
    const cy = controls.current.pitch;
    orbit(clamp(cx + (event.key === 'ArrowLeft' ? -9 : event.key === 'ArrowRight' ? 9 : 0), -50, 50),
      clamp(cy + (event.key === 'ArrowUp' ? -7 : event.key === 'ArrowDown' ? 7 : 0), -24, 24));
  }

  const cell = doors.find(value => value.day === active);
  const focusedLeft = cell ? (cell.x / board.width + 0.5) * 100 : 50;
  const focusedTop = cell ? (0.5 - cell.y / board.height) * 100 : 50;
  const cropWidth = cell ? cell.width / board.width : 0;
  const cropHeight = cell ? cell.height / board.height : 0;
  const revealedImage = sceneReward?.day === active ? rewardImage(sceneReward) : null;
  const coverUrl = calendar.cover && new URL(calendar.cover, document.baseURI).href;
  const message = feedback || (!active ? huntMessage : '');
  const discoverable = [...hidden, ...masked];
  return <section className={'calendar-view' + (orientation === 'portrait' ? ' portrait-board' : '')} aria-label={t('Interactive calendar')}>
    {!focusView && <div className="stage-head">
      <span className="stage-label"><span /> {t('THE CALENDAR')}</span>
      <span className="stage-date">{theme === 'christmas' ? t('DECEMBER') + ' ' : ''}{calendar.year}</span>
    </div>}
    {hunting && !active && <div className="hunt-guide">
      <span>{t(visibility === 'labels' ? 'Hold a door to see its label.' : 'Press and hold a spot to search.')}</span>
      {calendar.design?.showCount && visibility !== 'labels' && <strong>{t(shape === 'egg' ? '{count} eggs to discover' : '{count} doors to discover', { count })}</strong>}
      {discoverable.length > 0 && <button className="hunt-keyboard" type="button" onClick={() => discover(discoverable[0])}>
        {t('Discover a door with the keyboard')}
      </button>}
    </div>}
    <div className={['stage', active ? 'stage-focused' : '', grabbing ? 'is-grabbing' : '', canvasReady ? 'has-canvas' : '', shape === 'egg' ? 'egg-stage' : ''].join(' ')}
      style={{ '--yaw': flat.yaw + 'deg', '--pitch': flat.pitch + 'deg' }}
      onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onLostPointerCapture={end} onPointerLeave={event => {
        if (drag.current && !drag.current.moved) end(event);
      }}
      onContextMenu={event => { if (hunting && !active) event.preventDefault(); }}
      aria-label={t('Advent calendar board. Use arrow keys or drag to rotate. Press Tab to choose a door.')}
      tabIndex={active ? -1 : 0} onKeyDown={keyOrbit}>
      <div className="stage-glow" aria-hidden="true" />
      <div className="flat-board" aria-hidden="true" style={{
        '--origin-x': focusedLeft + '%',
        '--origin-y': focusedTop + '%', '--push-x': (50 - focusedLeft) + '%', '--push-y': (50 - focusedTop) + '%',
        '--cover': coverUrl ? 'url("' + coverUrl + '")' : 'none',
      }}>
        {calendar.cover && <img src={calendar.cover} alt="" draggable="false" />}
        {calendar.coverVideo && !reduced && <SceneVideo key={calendar.coverVideo} src={calendar.coverVideo} videoRef={coverVideo}
          playOnMount={!videoPaused} onPlaybackChange={onVideoPlaybackChange} />}
        {cell && <div className="flat-window" style={{
          left: focusedLeft + '%', top: focusedTop + '%',
          width: 100 * cropWidth + '%', height: 100 * cropHeight + '%',
        }}>
          {revealedImage && <img src={revealedImage} alt="" />}
          <div className="flat-flap" style={{
            transform: 'rotateY(' + (opened.has(active) ? -108 : -109 * pull) + 'deg)',
            backgroundSize: (100 / cropWidth) + '% ' + (100 / cropHeight) + '%',
            backgroundPosition: ((focusedLeft - 50 * cropWidth) / (1 - cropWidth)) + '% ' +
              ((focusedTop - 50 * cropHeight) / (1 - cropHeight)) + '%',
          }}><span className="door-number">{calendar.doorLabels?.[active - 1] || active}</span></div>
        </div>}
      </div>
      <canvas id="calendar-canvas" ref={canvas} aria-hidden="true" />
      {snow && <Snow />}
      {petals && !reduced && <FallingPetals />}
      {hold && <div className="hunt-hold" aria-hidden="true" style={{ left: hold.x, top: hold.y }}>
        <svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="18" /><circle cx="21" cy="21" r="18" pathLength="100" /></svg>
      </div>}
      <div className="door-markers">
        {doors.map(({ day, x, y, width, height }) => {
          const status = doorStatus(day, opened, available, calendar.unfinishedDoors);
          const target = active === day;
          const undiscovered = hidden.has(day);
          const maskedLabel = masked.has(day);
          const inaccessible = undiscovered || Boolean(active && !target);
          return <button key={day} ref={element => {
            if (element) markers.current.set(day, element); else markers.current.delete(day);
          }} className={'door-marker ' + status + (target ? ' active-door-target' : '') + (undiscovered ? ' undiscovered' : '')} type="button"
          tabIndex={inaccessible ? -1 : undefined} aria-hidden={inaccessible || undefined} aria-disabled={(target && working) || undefined}
          style={{
            '--door-x': (x / board.width + 0.5) * 100 + '%', '--door-y': (0.5 - y / board.height) * 100 + '%',
            '--door-width': (width / board.width) * 100 + '%', '--door-height': (height / board.height) * 100 + '%',
          }}
          aria-label={target ? t('Reveal the {date} surprise', { date: doorName(day) })
            : maskedLabel ? t('Door with a hidden label') : t('{date}, {status}', { date: doorName(day), status: t(status) })}
          onClick={event => {
            if (undiscovered || working || (event.detail !== 0 && performance.now() <= ignoreClickUntil.current)) return;
            if (target) onOpen();
            else if (maskedLabel) {
              if (event.detail === 0) discover(day);
              else setHuntMessage(t('Hold a door to see its label.'));
            }
            else if (!active) onChoose(day);
          }}>
            <span className="door-number">{maskedLabel ? '' : calendar.doorLabels?.[day - 1] || day}</span>
            {status === 'locked' && <LockKeyhole className="door-state-icon" aria-hidden="true" size={9} />}
            {status === 'opened' && <Check className="door-state-icon" aria-hidden="true" size={11} />}
          </button>;
        })}
      </div>
      {active && <div className="stage-actions" data-stage-control>
        <button aria-label={t('Back to the calendar')} className="icon-btn stage-back" onClick={onCancel}><X size={19} /></button>
        <div className="door-instruction">
          <div><strong>{doorName(active)}</strong><span>{t(opened.has(active) ? 'Tap inside to see the surprise' : 'Tap, swipe, or drag to open')}</span></div>
          <button type="button" className="primary-button compact" onClick={onOpen} disabled={working}>
            <Gift size={16} /> {t(working ? 'Opening…' : opened.has(active) ? 'See surprise' : 'Open door')}
          </button>
        </div>
      </div>}
      {message && <div className="stage-feedback" role="status">
        {hunting || calendar.unfinishedDoors ? <CircleDashed size={15} /> : <LockKeyhole size={15} />}{message}
      </div>}
      {sparkles && sceneReward && <div className="magic-flash" aria-hidden="true"><Snowflake /></div>}
    </div>
    {!focusView && <div className="stage-controls">
      <span className="rotate-instruction"><Move size={15} /> {t('Drag to rotate')}</span>
      <span className="legend" aria-label={t('Door statuses')}>
        <span><i className="legend-available" />{t('Available')}</span>
        <span><i className="legend-opened" />{t('Opened')}</span>
        {calendar.unfinishedDoors ? <span><CircleDashed size={12} />{t('Unfinished')}</span> :
          <span><LockKeyhole size={12} />{t('Locked')}</span>}
      </span>
      <div className="stage-utility">
        {onShowBackdrop && <BackdropButton onClick={onShowBackdrop} />}
        {onVideoToggle && <MotionToggle paused={!videoPlaying} onToggle={onVideoToggle} />}
        <button className="icon-btn reset-view" type="button" aria-label={t('Reset camera view')} title={t('Reset camera view')} onClick={() => {
          if (active) onCancel();
          orbit(baseline.yaw, baseline.pitch);
        }}><RotateCcw size={17} /></button>
        {onFocusView && <button className="icon-btn enter-focus" type="button" aria-label={t('Distraction-free view')}
          title={t('Distraction-free view')} onClick={onFocusView}><Maximize size={17} /></button>}
      </div>
    </div>}
  </section>;
}
