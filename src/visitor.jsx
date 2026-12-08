import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, Gift, LockKeyhole, Minimize, Plus, Settings2, Snowflake, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { api, readPreference, storePreference } from './api';
import { Board, Snow } from './board';
import { Brand } from './shared';
import { Reward } from './reward';
import { playChime } from './sounds';
import { LanguagePicker, useLanguage } from './i18n';

const SOUND_KEY = 'advent:sound';
const count = 24;
const pad = number => String(number).padStart(2, '0');

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

function vibrate(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Haptic feedback depends on the device and browser.
  }
}

function playCalendarMusic(music) {
  if (music?.paused && (music.loop || !music.ended)) music.play().catch(() => {});
}

function SoundToggle({ sound, onSound, compact = false }) {
  const { t } = useLanguage();
  const label = t(sound ? 'Turn sound off' : 'Turn sound on');
  return <button className={compact ? 'icon-btn' : 'header-sound'} type="button" aria-pressed={sound}
    aria-label={label} title={label} onClick={onSound} data-sound-toggle>
    {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
    {!compact && <span>{t(sound ? 'Sound on' : 'Sound off')}</span>}
  </button>;
}

function Header({ seasons, year, sound, onSound }) {
  const { t } = useLanguage();
  return <header className="site-header">
    <div className="shell header-inner">
      <Brand />
      <div className="header-controls">
        {seasons.length > 0 && <label className="season-select">
          <CalendarDays size={16} aria-hidden="true" />
          <span className="season-prefix" aria-hidden="true">{t('Season')}</span>
          <select aria-label={t('Calendar year')} value={year || ''} onChange={event => {
            const season = seasons.find(item => item.year === Number(event.target.value));
            const url = new URL(season.url, window.location.href);
            const language = new URLSearchParams(window.location.search).get('lang');
            if (language) url.searchParams.set('lang', language);
            window.location.assign(url);
          }}>
            {!year && <option value="" disabled>{t('Year')}</option>}
            {seasons.map(season => <option value={season.year} key={season.year}>{season.year}</option>)}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>}
        {onSound && <SoundToggle sound={sound} onSound={onSound} />}
      </div>
    </div>
  </header>;
}

function SignupRibbon({ subtle = false }) {
  const { t } = useLanguage();
  const query = new URLSearchParams({ maintain: 1, mode: 'signup' });
  const language = new URLSearchParams(window.location.search).get('lang');
  if (language === 'de' || language === 'en') query.set('lang', language);
  return <a className={'calendar-signup' + (subtle ? ' calendar-signup-subtle' : '')} href={'./?' + query}>
    <Plus size={subtle ? 13 : 16} aria-hidden="true" /> {t('Make your own calendar')}
  </a>;
}

function Progress({ opened }) {
  const { t } = useLanguage();
  return <section className="progress-card" aria-label={t('Your calendar progress')}>
    <div className="progress-heading"><span><Gift size={16} /> {t('YOUR PROGRESS')}</span><strong>{pad(opened)} <small>/ {count}</small></strong></div>
    <div className="progress-track" role="progressbar" aria-label={t('Opened doors')} aria-valuenow={opened} aria-valuemin={0} aria-valuemax={count}>
      <span style={{ width: (100 * opened / count) + '%' }} />
    </div>
    <p>{t(opened === count ? 'Every surprise discovered.' : opened === 1 ? '1 door opened' : '{count} doors opened', { count: opened })}</p>
  </section>;
}

function Footer() {
  const { t } = useLanguage();
  return <footer className="site-footer shell">
    <span><Snowflake size={15} /> {t('A little wonder, every December.')}</span>
    <div className="footer-controls">
      <a href="./?maintain=1"><Settings2 size={15} /> {t('Maintainer studio')}</a>
      <LanguagePicker />
    </div>
  </footer>;
}

function CalendarExperience({ initial }) {
  const { t, date, field } = useLanguage();
  const preview = initial.preview === true;
  const [calendar, setCalendar] = useState(initial.calendar);
  const { snow = true, sound: soundEffects = true, vibration = true } = calendar.effects ?? {};
  const [seasons, setSeasons] = useState(initial.seasons);
  const { id, year } = calendar;
  const progressKey = preview ? null : 'advent:opened:' + (id.startsWith('main-') ? year : id);
  const [stored, setStored] = useState(() => {
    if (!progressKey) return [];
    const previous = readPreference(progressKey, []);
    return Array.isArray(previous) ? previous : [];
  });
  const opened = new Set(stored.filter(day => Number.isInteger(day) && day >= 1 && day <= calendar.unlockedThrough));
  const [active, setActive] = useState(null);
  const [sceneReward, setSceneReward] = useState(null);
  const [reward, setReward] = useState(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState('');
  const [sound, setSound] = useState(() => readPreference(SOUND_KEY, true) !== false);
  const chimes = sound && soundEffects;
  const hasSound = Boolean(calendar.music || soundEffects);
  const [focusOverride, setFocusOverride] = useState(null);
  const [showFocusTools, setShowFocusTools] = useState(false);
  const focusTimer = useRef(0);
  const markerFocus = useRef(null);
  const revealAfter = useRef(0);
  const audio = useRef(null);
  const request = useRef(null);
  const animation = useRef(0);
  const noticeTimer = useRef(0);
  const reduced = useReducedMotion();
  const allowsFocus = calendar.viewerMode !== 'standard';
  const focusView = allowsFocus && (focusOverride ?? calendar.viewerMode === 'focus');
  const title = field(calendar, 'title');
  const description = field(calendar, 'description');

  useEffect(() => { document.title = title; }, [title]);
  useEffect(() => () => clearTimeout(focusTimer.current), []);

  useEffect(() => {
    const pending = new AbortController();
    const params = preview ? { calendar: id, preview: 1 } : { calendar: id };
    const refresh = () => api('calendar', { params, signal: pending.signal }).then(data => {
      setCalendar(data.calendar);
      setSeasons(data.seasons);
    }).catch(error => {
      if (error.status === 404 || (preview && [401, 403].includes(error.status))) window.location.reload();
    });
    const timer = setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    const sync = event => {
      if (progressKey && event.key === progressKey) {
        const previous = readPreference(progressKey, []);
        if (Array.isArray(previous)) setStored(previous);
      }
    };
    window.addEventListener('storage', sync);
    return () => {
      pending.abort();
      clearInterval(timer);
      clearTimeout(animation.current);
      clearTimeout(noticeTimer.current);
      request.current?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', sync);
    };
  }, [id, progressKey, preview]);

  const mediaPlaying = Boolean(reward && (reward.youtube || /^(audio|video)\//.test(reward.extraType ?? '')));
  const repeatMusic = calendar.musicPlayback !== 'once';
  useEffect(() => {
    const music = audio.current;
    if (!music) return;
    music.volume = 0.32;
    if (!sound || mediaPlaying) {
      music.pause();
      return;
    }
    if (!repeatMusic && music.ended) return;
    const retry = event => {
      if (!event?.target?.closest?.('[data-sound-toggle]')) playCalendarMusic(music);
    };
    const interactions = ['click', 'pointerup', 'keydown'];
    const removeRetry = () => {
      for (const event of interactions) document.removeEventListener(event, retry, true);
    };
    for (const event of interactions) document.addEventListener(event, retry, true);
    music.addEventListener('playing', removeRetry, { once: true });
    retry();
    return () => {
      removeRetry();
      music.removeEventListener('playing', removeRetry);
    };
  }, [calendar.music, sound, mediaPlaying, repeatMusic]);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    storePreference(SOUND_KEY, next);
    if (next) {
      if (soundEffects) playChime('focus');
      if (!mediaPlaying) playCalendarMusic(audio.current);
    } else {
      audio.current?.pause();
    }
  }

  function showNotice(message) {
    clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(''), 4300);
  }

  function revealFocusTools() {
    if (!focusView || active) return;
    setShowFocusTools(true);
    clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => setShowFocusTools(false), 2200);
  }

  function leaveFocus() {
    setFocusOverride(false);
    setShowFocusTools(false);
    requestAnimationFrame(() => document.querySelector('.enter-focus')?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    if (!focusView || active || reward) return;
    const escape = event => { if (event.key === 'Escape') leaveFocus(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [focusView, active, reward]);

  function choose(day) {
    if (active || working) return;
    if (calendar.unfinishedDoors?.includes(day)) {
      showNotice(t('This door is still being set up.'));
      return;
    }
    if (day > calendar.unlockedThrough) {
      showNotice(t('Door {day} opens on {date}.', { day, date: date(day, year) }));
      if (vibration) vibrate(19);
      if (chimes) playChime('locked');
      return;
    }
    markerFocus.current = day;
    revealAfter.current = !reduced && opened.has(day) ? performance.now() + 430 : 0;
    setNotice('');
    setActive(day);
    if (chimes) playChime('focus');
    if (!focusView && window.innerWidth <= 760) {
      document.querySelector('.calendar-view')?.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
    }
  }

  function dismiss() {
    request.current?.abort();
    request.current = null;
    clearTimeout(animation.current);
    setWorking(false);
    setReward(null);
    setSceneReward(null);
    setActive(null);
  }

  useEffect(() => {
    if (!active || reward) return;
    const escape = event => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', escape);
    document.querySelector('.active-door-target')?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', escape);
  }, [active, reward]);

  async function open(day) {
    if (!day || request.current || performance.now() < revealAfter.current) return;
    const attempt = new AbortController();
    request.current = attempt;
    setWorking(true);
    const revisiting = opened.has(day);
    if (!revisiting) {
      if (vibration) vibrate([18, 30, 25]);
      if (chimes) playChime('open');
    }
    try {
      const params = preview ? { calendar: id, day, preview: 1 } : { calendar: id, day };
      const result = await api('door', { params, signal: attempt.signal });
      if (attempt.signal.aborted) return;
      setSceneReward(result.door);
      const previous = progressKey ? readPreference(progressKey, stored) : stored;
      const next = Array.from(new Set([...(Array.isArray(previous) ? previous : stored), ...stored, day]));
      if (progressKey) storePreference(progressKey, next);
      setStored(next);
      animation.current = setTimeout(() => {
        request.current = null;
        setWorking(false);
        setReward(result.door);
      }, reduced ? 0 : revisiting ? 420 : 610);
    } catch (error) {
      if (attempt.signal.aborted) return;
      request.current = null;
      setWorking(false);
      if (error.status === 404 || (preview && [401, 403].includes(error.status))) {
        window.location.reload();
      } else {
        showNotice(error.status === 423 ? t('Door {day} opens on {date}.', { day, date: date(day, year) }) : t(error.message));
      }
    }
  }

  const [nowYear, month, dayOfMonth] = calendar.today.split('-').map(Number);
  const isDecember = nowYear === year && month === 12;
  const isAdvent = isDecember && dayOfMonth <= count;
  const latest = !preview && isAdvent ? dayOfMonth : null;
  const availableDays = Array.from({ length: calendar.unlockedThrough }, (_, i) => i + 1)
    .filter(day => !calendar.unfinishedDoors?.includes(day));
  const next = latest || availableDays.find(day => !opened.has(day)) || availableDays.at(-1);
  const standardTitle = title.toLowerCase() === 'december after dark';
  return <div className={'visitor-page' + (focusView ? ' focus-view' : '') + (preview ? ' calendar-preview' : '')}
    onPointerMove={revealFocusTools} onPointerDown={revealFocusTools}>
    {snow && <Snow ambient />}
    {!focusView && <Header year={year} seasons={seasons} sound={sound} onSound={hasSound ? toggleSound : undefined} />}
    {preview ? <div className="preview-toolbar">
      <div className="shell">
        <strong>{t('Private preview')}</strong>
        <a href={'./?maintain=1&year=' + year}>{t('Back to studio')}</a>
      </div>
    </div> : <SignupRibbon subtle={focusView} />}
    <main className="shell calendar-layout">
      {!focusView && <aside className="calendar-intro">
        <p className="eyebrow intro-label"><Sparkles size={15} /> {t('THE ADVENT CALENDAR')}</p>
        <h1>{standardTitle ? <>December <em>After Dark</em></> : title}</h1>
        {description && <p className="intro-description">{description}</p>}
        <div className="intro-actions">
          {(!preview || next) && <button type="button" className="primary-button today-button"
            onClick={() => choose(next)} disabled={!next || Boolean(active)}>
            {next ? <Gift size={18} /> : <LockKeyhole size={17} />}
            {t(preview ? 'Try a finished door' :
              latest ? (opened.has(latest) ? 'Revisit today’s door' : 'Open today’s door') : next ? 'Explore the doors' : 'Doors open December 1')}
          </button>}
          {preview ? <p className="season-status">{t('{count} of 24 doors ready to preview', { count: availableDays.length })}</p> :
            <p className="season-status"><span aria-hidden="true" />{t(isAdvent ? '{date} · Door {day} is available'
            : calendar.unlockedThrough ? 'All 24 doors are available' : 'The season begins December 1',
            { date: date(dayOfMonth), day: pad(dayOfMonth) })}</p>}
        </div>
        <Progress opened={opened.size} />
      </aside>}
      <Board key={[calendar.cover, calendar.layout, calendar.orientation, calendar.doorSizes?.join(',')].join(':')}
        calendar={calendar} opened={opened} active={active} working={working} feedback={notice}
        focusView={focusView} onFocusView={allowsFocus ? () => setFocusOverride(true) : undefined}
        onChoose={choose} onOpen={() => open(active)} onCancel={dismiss} sceneReward={sceneReward} reduced={reduced} markerFocus={markerFocus}
        onThreshold={() => { if (vibration) vibrate(15); if (chimes) playChime('threshold'); }} />
    </main>
    {focusView ? !active && <div className={'focus-tools' + (showFocusTools ? ' focus-tools-visible' : '')}>
      {hasSound && <SoundToggle sound={sound} onSound={toggleSound} compact />}
      <button type="button" className="icon-btn" onClick={leaveFocus} aria-label={t('Leave distraction-free view')}
        title={t('Leave distraction-free view')}><Minimize size={19} /></button>
    </div> : <Footer />}
    {calendar.music && <audio ref={audio} src={calendar.music} loop={repeatMusic} preload="none" />}
    {reward && <Reward reward={reward} dismiss={dismiss} year={year} />}
  </div>;
}

export function Visitor({ initial }) {
  const { t } = useLanguage();
  if (initial.calendar) return <CalendarExperience initial={initial} />;
  return <div className="visitor-page">
    <Header seasons={initial.seasons ?? []} />
    {!initial.preview && <SignupRibbon />}
    <main className="empty-calendar shell">
      <Snowflake size={38} />
      <h1>{t(initial.preview ? 'Preview unavailable' : 'The village is quiet')}</h1>
      <p>{t(initial.error || 'This calendar is unavailable. Check back when the next season is published.')}</p>
      <a className="outline-button" href={initial.preview ? './?maintain=1' : './'}>
        {t(initial.preview ? 'Back to studio' : 'See the Advent calendar')}
      </a>
    </main>
    <Footer />
  </div>;
}
