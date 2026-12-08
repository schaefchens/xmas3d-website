import { Snowflake } from 'lucide-react';
import { useLanguage } from './i18n';

export function Brand({ href = './' }) {
  const { t } = useLanguage();
  return <a className="brand" href={href} aria-label={t('December After Dark home')}>
    <span className="brand-mark"><Snowflake size={20} strokeWidth={1.55} /></span>
    <span><span className="brand-title">December</span><span className="brand-sub">AFTER DARK</span></span>
  </a>;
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
