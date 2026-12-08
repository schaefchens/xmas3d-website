import { useEffect, useState } from 'react';
import { CalendarDays, Image, Pause, Play, Snowflake } from 'lucide-react';
import { useLanguage } from './i18n';

export function Brand({ href = './', event = false }) {
  const { t } = useLanguage();
  return <a className="brand" href={href} aria-label={t(event ? 'Calendar home' : 'December After Dark home')}>
    <span className="brand-mark">{event ? <CalendarDays size={20} strokeWidth={1.55} /> : <Snowflake size={20} strokeWidth={1.55} />}</span>
    <span><span className="brand-title">{event ? t('Surprise') : 'December'}</span><span className="brand-sub">{event ? t('CALENDARS') : 'AFTER DARK'}</span></span>
  </a>;
}

export function SceneVideo({ src, videoRef, playOnMount, onPlaybackChange }) {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    video.defaultMuted = video.muted = true;
    if (!playOnMount) return;
    if (video.paused) video.play().catch(() => {});
    return () => video.pause();
  }, [videoRef, src, playOnMount]);

  function reportPlayback(active) {
    setPlaying(active);
    onPlaybackChange();
  }

  return <video ref={videoRef} className={'scene-video' + (playing ? ' is-playing' : '')}
    src={src} muted loop playsInline preload="metadata" disablePictureInPicture aria-hidden="true"
    onLoadedData={onPlaybackChange} onPlaying={() => reportPlayback(true)}
    onPause={() => reportPlayback(false)} onError={() => reportPlayback(false)} />;
}

export function MotionToggle({ paused, onToggle }) {
  const { t } = useLanguage();
  const label = t(paused ? 'Play video loops' : 'Pause video loops');
  return <button type="button" className="icon-btn video-motion-toggle" aria-label={label} title={label} onClick={onToggle}>
    {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
  </button>;
}

export function BackdropButton({ onClick }) {
  const { t } = useLanguage();
  const label = t('Show background');
  return <button type="button" className="icon-btn backdrop-toggle" aria-label={label} title={label} onClick={onClick}>
    <Image size={17} aria-hidden="true" />
  </button>;
}

export function Media({ content, editor = false }) {
  const { t } = useLanguage();
  const { extra, extraType, youtube } = content;
  if (extraType?.startsWith('video/') && extra) {
    return <video key={extra} className="media-video" src={extra} controls playsInline preload="metadata">{t('Your browser cannot play this video.')}</video>;
  }
  if (extraType?.startsWith('audio/') && extra) {
    return <audio key={extra} className="media-audio" src={extra} controls preload="metadata">{t('Your browser cannot play this audio.')}</audio>;
  }
  if (extraType?.startsWith('image/') && extra) {
    return <img className="media-extra-image" src={extra} alt={content.title || t('Door artwork')} />;
  }
  if (youtube) {
    const link = 'https://www.youtube.com/watch?v=' + youtube;
    return editor ? <a href={link} target="_blank" rel="noreferrer">{t('Watch on YouTube')}</a>
      : <div className="youtube-player">
        <iframe src={'https://www.youtube-nocookie.com/embed/' + youtube}
          title={content.title ? t('{title} on YouTube', { title: content.title }) : t('YouTube video')}
          allow="encrypted-media; picture-in-picture; web-share" allowFullScreen />
        <a href={link} target="_blank" rel="noreferrer">{t('Watch on YouTube')}</a>
      </div>;
  }
  return null;
}
