import { useEffect, useRef, useState } from 'react';
import { Copy, Download, MessageCircle, Share2, X } from 'lucide-react';
import { useLanguage } from './i18n';

function drawCover(context, picture, x, y, width, height) {
  const scale = Math.max(width / picture.naturalWidth, height / picture.naturalHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  context.drawImage(picture, (picture.naturalWidth - cropWidth) / 2, (picture.naturalHeight - cropHeight) / 2,
    cropWidth, cropHeight, x, y, width, height);
}

function titleLines(context, title) {
  if (context.measureText(title).width <= 850 || !title.includes(' ')) return [title];
  const words = title.split(/\s+/);
  let shortestWidth = Infinity;
  let lines = [title];
  for (let split = 1; split < words.length; split++) {
    const first = words.slice(0, split).join(' ');
    const second = words.slice(split).join(' ');
    const width = Math.max(context.measureText(first).width, context.measureText(second).width);
    if (width < shortestWidth) {
      shortestWidth = width;
      lines = [first, second];
    }
  }
  return lines;
}

function drawSnowflake(context, x, y) {
  context.save();
  context.translate(x, y);
  context.strokeStyle = '#c9e6ff';
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.beginPath();
  for (let i = 0; i < 6; i++) {
    context.rotate(Math.PI / 3);
    context.moveTo(0, 0);
    context.lineTo(0, -30);
    context.moveTo(-8, -23);
    context.lineTo(0, -15);
    context.lineTo(8, -23);
  }
  context.stroke();
  context.restore();
}

async function makeStatusImage({ cover, title, year, orientation, design }, url, t = text => text) {
  const picture = new Image();
  picture.src = cover;
  await Promise.all([
    picture.decode(),
    document.fonts.load('550 94px "Source Serif 4"'),
    document.fonts.load('650 30px Inter'),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const context = canvas.getContext('2d');
  context.fillStyle = '#0a1424';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalAlpha = 0.3;
  drawCover(context, picture, 0, 0, canvas.width, canvas.height);
  context.globalAlpha = 1;
  const shade = context.createLinearGradient(0, 0, 0, 1920);
  shade.addColorStop(0, '#101f39');
  shade.addColorStop(0.52, '#0f1b30b0');
  shade.addColorStop(1, '#091424');
  context.fillStyle = shade;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.strokeStyle = '#7791ad92';
  context.lineWidth = 2;
  context.strokeRect(54, 158, 972, 1604);
  context.fillStyle = '#c9e6ff';
  for (let i = 1; i <= 63; i++) {
    context.globalAlpha = 0.15 + (i % 5) * 0.1;
    context.beginPath();
    context.arc(76 + (i * 2191) % 924, 188 + (i * 1607) % 1544, 1 + (i % 4) * .55, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  if (design?.theme === 'christmas') drawSnowflake(context, 540, 264);
  context.fillStyle = '#bedbf8';
  context.font = '650 29px Inter, sans-serif';
  context.fillText(t(design?.theme === 'christmas' ? 'ADVENT CALENDAR' : 'EVENT CALENDAR') + '  ·  ' + year, 540, 347, 840);

  context.fillStyle = '#fff5e0';
  context.font = '550 94px "Source Serif 4", Georgia, serif';
  const lines = titleLines(context, title);
  lines.forEach((line, index) => {
    context.fillText(line, 540, (lines.length > 1 ? 444 : 491) + index * 101, 876);
  });

  context.save();
  context.beginPath();
  const portrait = orientation === 'portrait';
  const frame = portrait ? [296, 615, 488, 732] : [100, 635, 880, 587];
  const offset = portrait ? 54 : 0;
  context.roundRect(...frame, 13);
  context.clip();
  drawCover(context, picture, ...frame);
  context.strokeStyle = '#f6d293';
  context.lineWidth = 5;
  context.stroke();
  context.restore();

  context.fillStyle = '#fff5e0';
  context.font = '520 56px "Source Serif 4", Georgia, serif';
  context.fillText(t(design?.theme === 'christmas' ? 'A new surprise every December day' : 'Discover the surprises'), 540, 1369 + offset, 870);
  context.strokeStyle = '#6284a8';
  context.fillStyle = '#182a44';
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(134, 1447 + offset, 812, 88, 18);
  context.fill();
  context.stroke();
  context.fillStyle = '#cde4fc';
  context.font = '580 33px Inter, sans-serif';
  context.fillText(url.host + url.pathname + url.search, 540, 1491 + offset, 754);

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('The Status image could not be created.');
  return new File([blob], 'advent-status-' + year + '.jpg', { type: 'image/jpeg' });
}

export function ShareCalendar({ calendar, onClose }) {
  const { t, field } = useLanguage();
  const title = field(calendar, 'title');
  const dialog = useRef(null);
  const linkField = useRef(null);
  const [poster, setPoster] = useState(null);
  const [notice, setNotice] = useState('');
  const [imageError, setImageError] = useState(false);
  const url = new URL(calendar.url, window.location.href);
  const address = url.href;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    let imageUrl;
    let cancelled = false;
    makeStatusImage({ ...calendar, title }, new URL(address), t).then(file => {
      if (cancelled) return;
      imageUrl = URL.createObjectURL(file);
      setPoster({ file, url: imageUrl });
    }).catch(() => { if (!cancelled) setImageError(true); });
    return () => {
      cancelled = true;
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [calendar, address, title, t]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(address);
      setNotice('Calendar link copied.');
    } catch {
      linkField.current?.focus();
      linkField.current?.select();
      setNotice('Copy the selected link.');
    }
  }

  const shareData = poster ? { files: [poster.file] } : null;
  const canShare = shareData && navigator.canShare?.(shareData);

  async function shareStatus() {
    try {
      await navigator.share({ ...shareData, text: address });
    } catch (error) {
      if (error.name !== 'AbortError') setNotice('Save the image and upload it in WhatsApp Status.');
    }
  }

  return <dialog ref={dialog} className="share-dialog" aria-labelledby="share-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="share-panel">
      <button type="button" className="icon-btn share-close" aria-label={t('Close sharing')} onClick={onClose} autoFocus><X size={19} /></button>
      <div className="share-information">
        <h2 id="share-title">{t('Share calendar')}</h2>
        <div className="share-section">
          <h3>{t('WhatsApp link')}</h3>
          <p>{t('Send the calendar with its cover preview in a chat or group.')}</p>
          <input ref={linkField} type="url" aria-label={t('Public calendar link')} value={address} readOnly />
          <div className="button-row">
            <a className="primary-button compact" href={'https://wa.me/?text=' + encodeURIComponent(address)}
              target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> {t('Share on WhatsApp')}</a>
            <button type="button" className="outline-button compact" onClick={copyLink}><Copy size={16} /> {t('Copy link')}</button>
          </div>
        </div>
        <div className="share-section">
          <h3>WhatsApp Status</h3>
          <p>{t('Post the portrait image to My Status and paste the calendar link as its caption.')}</p>
          <div className="button-row">
            {canShare && <button className="outline-button compact" type="button" onClick={shareStatus}><Share2 size={16} /> {t('Share image')}</button>}
            {poster && <a className="outline-button compact" href={poster.url} download={poster.file.name}><Download size={16} /> {t('Save Status image')}</a>}
          </div>
          {imageError && <p role="alert">{t('The Status image could not be prepared. Reopen sharing to try again.')}</p>}
        </div>
        {notice && <p role="status" className="share-notice">{t(notice)}</p>}
      </div>
      <figure className="status-preview">
        {poster ? <img src={poster.url} alt={t('WhatsApp Status image for {title}', { title })} />
          : <p>{t(imageError ? 'Preview unavailable' : 'Preparing preview…')}</p>}
        <figcaption>{t('Status preview')}</figcaption>
      </figure>
    </div>
  </dialog>;
}
