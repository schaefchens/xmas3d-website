import { lazy, Suspense, useEffect, useRef } from 'react';
import { ExternalLink, Heart, Sparkles, X } from 'lucide-react';
import { destinationUrl, mediaAspect, rewardImage } from './door-media';
import { useLanguage } from './i18n';
import { Media } from './shared';

const DoorMarkdown = lazy(() => import('./markdown'));

export function Reward({ reward, dismiss, occasion, sound }) {
  const { t, field, language } = useLanguage();
  const title = field(reward, 'title');
  const artwork = rewardImage(reward);
  const hasVideo = Boolean(reward.youtube || reward.extraType?.startsWith('video/'));
  const destination = destinationUrl(reward.link);
  const receiver = reward.giftReceiver;
  const giftLink = destinationUrl(receiver?.link);
  const ratio = mediaAspect(reward.mediaFormat);
  const format = ratio ? reward.mediaFormat : 'auto';
  const ref = useRef(null);
  const soundtrack = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const track = soundtrack.current;
    if (!track) return;
    if (sound && !reward.youtube) track.play().catch(() => {});
    return () => track.pause();
  }, [sound, reward.soundtrack, reward.youtube]);

  function coordinateSoundtrack(event) {
    const track = soundtrack.current;
    if (event.target !== track) {
      track.pause();
      return;
    }
    for (const media of event.currentTarget.querySelectorAll('audio, video')) {
      if (media !== track) media.pause();
    }
  }

  const hasPrimaryMedia = artwork || hasVideo;
  const showCompanionMedia = reward.image || !hasPrimaryMedia;
  const Artwork = destination ? 'a' : 'div';
  const linkProps = destination ? {
    href: destination, target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('Open surprise link'),
  } : {};
  return <dialog ref={ref} className="reward-dialog" aria-labelledby="reward-title"
    onPlayCapture={reward.soundtrack ? coordinateSoundtrack : undefined}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <article className={'reward-card' + (hasPrimaryMedia ? ' has-reward-media' : '')}
      data-media-format={format} style={ratio ? { '--media-aspect': ratio, '--media-max-width': 'calc(58dvh * ' + ratio + ')' } : undefined}>
      <button type="button" className="icon-btn reward-close" aria-label={t('Close surprise')} onClick={dismiss} autoFocus><X size={20} /></button>
      {hasPrimaryMedia && <div className="reward-picture">
        <div className="reward-media-frame">
          {artwork ? <Artwork className="reward-artwork" {...linkProps}>
            <img src={artwork} alt={title} />
            {destination && <ExternalLink size={17} className="artwork-link-icon" />}
          </Artwork>
            : <Media content={{ ...reward, title }} />}
        </div>
      </div>}
      <div className="reward-copy">
        <p className="eyebrow"><Sparkles size={16} /> {occasion.toLocaleUpperCase(language)}</p>
        <h2 id="reward-title">{title}</h2>
        {destination && <a className="outline-button reward-link" href={destination} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> {t('Open surprise link')}</a>}
        {showCompanionMedia && (reward.extra || reward.youtube) &&
          <div className="reward-companion"><Media content={{ ...reward, title }} /></div>}
        {reward.soundtrack && <div className="reward-soundtrack">
          <span id="reward-soundtrack-label">{t('Door soundtrack')}</span>
          <audio ref={soundtrack} className="media-audio" src={reward.soundtrack} controls preload="none"
            loop={reward.soundtrackPlayback === 'repeat'} aria-labelledby="reward-soundtrack-label">
            {t('Your browser cannot play this audio.')}
          </audio>
        </div>}
        <Suspense fallback={<p className="reward-message" role="status">{t('Loading the surprise…')}</p>}>
          <DoorMarkdown text={field(reward, 'text')} />
        </Suspense>
        <button type="button" className="outline-button" onClick={dismiss}>{t('Back to the calendar')}</button>
      </div>
      {giftLink && <footer className="reward-giving" aria-label={t('Gift receiver')}>
        <p>{field(receiver, 'text')}</p>
        <a href={giftLink} target="_blank" rel="noopener noreferrer">
          <Heart size={15} aria-hidden="true" /> {t('Give to {receiver}', { receiver: receiver.title })}
        </a>
      </footer>}
    </article>
  </dialog>;
}
