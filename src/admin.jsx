import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, DoorOpen, Eye, Gift, ImagePlus, LoaderCircle, LogOut, MessageCircle, Plus, Save, Settings2, Shield, Snowflake, Users, X } from 'lucide-react';
import { api } from './api';
import { Brand, Media } from './shared';
import { ShareCalendar } from './share';
import { AppearanceSettings, calendarPresets, DoorOptions, EventSettings } from './calendar-options';
import { LanguagePicker, useLanguage } from './i18n';
import './admin.css';

const images = 'image/jpeg,image/png,image/webp,image/gif,image/avif';
const audio = 'audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm,.mp3,.m4a,.wav,.ogg';
const sceneVideo = 'video/mp4,video/webm';
const media = images + ',' + audio + ',video/mp4,video/webm,video/ogg';
const ready = door => door.title && door.text && (door.image || door.extra || door.youtube || door.soundtrack);
const credentialFields = form => Object.fromEntries(new FormData(form).entries());
const calendarStatus = calendar => calendar.moderated ? 'Taken down' : calendar.published ? 'Published' : 'Draft';
const Operation = createContext(null);
const progressText = {
  login: 'Signing in…',
  logout: 'Signing out…',
  signup: 'Creating account…',
  register: 'Creating account…',
  setup: 'Creating account…',
  'create-calendar': 'Creating calendar…',
  'create-season': 'Creating season…',
  'feature-calendar': 'Updating the homepage…',
  'signup-email': 'Sending email…',
  'forgot-password': 'Sending email…',
  'request-account-verification': 'Sending email…',
  'verify-account-email': 'Verifying email…',
  'moderate-calendar': 'Updating calendar…',
};
const calendarEffects = {
  snow: 'Snowfall',
  petals: 'Falling pink petals',
  lighting: 'Animated lighting',
  sparkles: 'Door-opening sparkles',
  sound: 'Sound effects',
  vibration: 'Vibration',
};

function SubmitButton({ action, next = false, children, ...props }) {
  const { t } = useLanguage();
  const operation = useContext(Operation);
  const working = operation?.action === action && operation.next === next;
  return <button type="submit" {...props} disabled={Boolean(operation)} aria-busy={working || undefined}>
    {working ? <><LoaderCircle className="studio-spinner" size={17} aria-hidden="true" />
      {t(progressText[action] ?? 'Saving…')}</> : children}
  </button>;
}

function StudioFeedback({ message, dismiss, reload }) {
  const { t } = useLanguage();
  const operation = useContext(Operation);
  if (!operation && !message) return null;
  return <div className={'form-message studio-feedback' + (message?.error ? ' danger' : message?.text ? ' success' : '')}>
    {operation ? <LoaderCircle className="studio-spinner" size={17} aria-hidden="true" /> :
      message.text && <Check size={17} aria-hidden="true" />}
    <span role={message?.error ? 'alert' : 'status'}>
      {message ? translatedMessage(t, message.error || message.text) : t(progressText[operation.action] ?? 'Saving…')}
    </span>
    {message?.canReload && <button className="text-button" onClick={reload}>{t('Reload studio')}</button>}
    {message && <button className="studio-feedback-close" type="button" aria-label={t('Dismiss message')} onClick={dismiss}>
      <X size={15} aria-hidden="true" />
    </button>}
  </div>;
}

function translatedMessage(t, message) {
  const missing = /^Add a title, text, and media for doors ([0-9, ]+) before publishing\.$/.exec(message);
  return missing ? t('Add a title, text, and media for doors {days} before publishing.', { days: missing[1] }) : t(message);
}

function Auth({ session, run }) {
  const { t, language } = useLanguage();
  const account = session.account;
  const search = new URLSearchParams(window.location.search);
  const mode = search.get('mode');
  const signup = !account && mode === 'signup';
  const forgot = !account && session.emailAvailable && mode === 'forgot';
  const emailFirst = forgot || (signup && session.emailAvailable);
  const setup = !account && session.setup && (mode === 'setup' || !mode);
  const action = account ? 'change-password' : forgot ? 'forgot-password' :
    signup ? (emailFirst ? 'signup-email' : 'signup') : setup ? 'setup' : 'login';
  const route = mode => '?' + new URLSearchParams({ ...Object.fromEntries(search), mode });
  return <section className="studio-auth panel">
    <div className="studio-emblem"><Snowflake size={25} strokeWidth={1.5} /></div>
    <h1>{t(account ? 'Choose a new password' : forgot ? 'Reset your password' :
      signup ? 'Make your own calendar' : setup ? 'Set up the maintainer studio' : 'Sign in to the studio')}</h1>
    <p>{t(account ? 'Replace the temporary password before editing calendars.'
      : emailFirst ? (forgot ? 'Enter the email address you use to sign in.' : 'Enter your email address to receive a secure sign-up link.')
      : signup ? 'Create an account to make an Advent calendar and share its link with anyone.'
      : setup ? 'Create the owner account for this Advent calendar.' : 'Edit calendar seasons, surprises, and media.')}</p>
    {setup && !session.setupAvailable ? <p className="form-message danger">
      {t('Set a setup key in the PHP configuration to create the owner account.')}
    </p> : <form className="studio-form" onSubmit={event => {
      event.preventDefault();
      run(action, { ...credentialFields(event.currentTarget), language });
    }}>
      {setup && <label>{t('Setup key')}<input name="setupKey" type="password" autoComplete="off" required /></label>}
      {!account && <label>{t('Email address')}<input name="email" type="email" autoComplete="username" required /></label>}
      {account && <label>{t('Temporary password')}<input name="currentPassword" type="password" autoComplete="current-password" required /></label>}
      {!emailFirst && <label>{t(account ? 'New password' : 'Password')}
        <input name="password" type="password" autoComplete={action === 'login' ? 'current-password' : 'new-password'} minLength={12} maxLength={72}
          aria-describedby={signup ? 'signup-password-hint' : undefined} required />
      </label>}
      {signup && !emailFirst && <p className="form-hint" id="signup-password-hint">{t('Use at least 12 characters.')}</p>}
      <SubmitButton className="primary-button" action={action}>
        {t(account ? 'Save password' : emailFirst ? 'Send email link' : signup ? 'Create account' : setup ? 'Create owner account' : 'Sign in')}
      </SubmitButton>
    </form>}
    {!account && <div className="auth-links">
      {session.emailAvailable && action === 'login' && <a href={route('forgot')}>{t('Forgot password?')}</a>}
      <p className="auth-switch">
        {!forgot && t(signup ? 'Already have an account?' : 'New here?')}{' '}
        <a href={route(signup || forgot ? 'login' : 'signup')}>{t(signup || forgot ? 'Sign in' : 'Create an account')}</a>
      </p>
      {session.supportEmail && <a href={'mailto:' + session.supportEmail}>{t('Email support')}</a>}
    </div>}
  </section>;
}

function EmailLinkForm({ mode, run }) {
  const { t } = useLanguage();
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
  const verify = mode === 'verify';
  const register = mode === 'register';
  const action = verify ? 'verify-account-email' : register ? 'register' : 'reset-password';
  const title = verify ? 'Verify your email address' : register ? 'Finish creating your account' : 'Reset your password';
  const login = '?' + new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(window.location.search)), mode: 'login' });
  return <section className="studio-auth panel">
    <div className="studio-emblem"><Snowflake size={25} strokeWidth={1.5} /></div>
    <h1>{t(title)}</h1>
    {token ? <form className="studio-form" onSubmit={event => {
      event.preventDefault();
      run(action, { ...credentialFields(event.currentTarget), token });
    }}>
      {!verify && <label>{t('New password')}
        <input name="password" type="password" autoComplete="new-password" aria-describedby="email-password-hint"
          minLength={12} maxLength={72} required />
      </label>}
      {!verify && <p className="form-hint" id="email-password-hint">{t('Use at least 12 characters.')}</p>}
      <SubmitButton className="primary-button" action={action}>{t(verify ? 'Verify email address' : register ? 'Create account' : 'Save password')}</SubmitButton>
    </form> : <p>{t('This email link is invalid or has expired. Request a new one.')}</p>}
    <p className="auth-switch"><a href={login}>{t('Back to sign-in')}</a></p>
  </section>;
}

function FileField({ name, label, accept, existing, remove = false, hint }) {
  const { t } = useLanguage();
  return <fieldset className="file-field">
    <legend>{t(label)}</legend>
    {existing && <div className="existing-file">{existing}</div>}
    <label className="upload-field"><ImagePlus size={18} />
      <span>{t(existing ? 'Choose replacement' : 'Choose file')}</span>
      <input type="file" name={name} accept={accept} aria-label={t(label)} />
    </label>
    {hint && <p className="form-hint">{t(hint)}</p>}
    {remove && existing && <label className="check-label"><input type="checkbox" name={'remove_' + name} value="1" /> {t('Remove current file')}</label>}
  </fieldset>;
}

function GiftReceivers({ initial, flagDirty, siteWide = false }) {
  const { t } = useLanguage();
  const [receivers, setReceivers] = useState(() => (initial ?? []).map((receiver, id) => ({ id, ...receiver })));
  const nextId = useRef(receivers.length);

  function addReceiver() {
    const id = nextId.current++;
    setReceivers(current => [...current, { id, title: '', text: '', textDe: '', link: '' }]);
    flagDirty();
  }

  function removeReceiver(id) {
    setReceivers(current => current.filter(receiver => receiver.id !== id));
    flagDirty();
  }

  function change(id, key, value) {
    setReceivers(current => current.map(receiver => receiver.id === id ? { ...receiver, [key]: value } : receiver));
  }

  return <fieldset className="file-field gift-receivers">
    <legend>{t('Gift receivers')}</legend>
    <p className="form-hint">{t(siteWide
      ? 'Calendars without their own list use these receivers. Clear this list to restore the three original receivers.'
      : 'One receiver is chosen at random when a visitor reveals a surprise. Leave the list empty to use the site defaults.')}</p>
    {receivers.map(({ id, title, text, textDe, link }, index) => <fieldset className="gift-receiver" key={id}>
      <legend>{t('Gift receiver {number}', { number: index + 1 })}</legend>
      <div className="form-columns">
        <label>{t('Receiver title')}
          <input value={title} onChange={event => change(id, 'title', event.target.value)} maxLength={100} required />
        </label>
        <label>{t('Gift link')}
          <input type="url" value={link} onChange={event => change(id, 'link', event.target.value)}
            placeholder="https://…" maxLength={2048} required />
        </label>
      </div>
      <label>{t('Gift message')}
        <textarea value={text} onChange={event => change(id, 'text', event.target.value)} rows={2} maxLength={500} required />
      </label>
      <label>{t('Gift message in German (optional)')}
        <textarea value={textDe ?? ''} onChange={event => change(id, 'textDe', event.target.value)} rows={2} maxLength={500} />
      </label>
      <button type="button" className="text-button" onClick={() => removeReceiver(id)}>{t('Remove gift receiver')}</button>
    </fieldset>)}
    <input type="hidden" name="giftReceivers" value={JSON.stringify(receivers.map(({ title, text, textDe, link }) => ({ title, text, textDe, link })))} />
    <button type="button" className="outline-button compact" onClick={addReceiver}><Plus size={16} /> {t('Add gift receiver')}</button>
  </fieldset>;
}

function CalendarSettings({ calendar, submit, dirty, flagDirty, maxUpload, featured, canFeature }) {
  const { t, language, field } = useLanguage();
  const [sharing, setSharing] = useState(false);
  return <section className="panel editor-panel">
    <div className="panel-heading"><div><p className="eyebrow"><Settings2 size={15} /> {t('SEASON SETTINGS')}</p><h2>{field(calendar, 'title')}</h2></div>
      <div className="button-row season-actions">
        <a className="outline-button" href={calendar.previewUrl + '&lang=' + language} target="_blank" rel="noreferrer">
          <Eye size={16} /> {t('Preview calendar')}
        </a>
        {calendar.published && !calendar.moderated && <>
          <a className="outline-button" href={calendar.url} target="_blank" rel="noreferrer">{t('View calendar')}</a>
          <button type="button" className="outline-button whatsapp-button" onClick={() => setSharing(true)}><MessageCircle size={16} /> {t('WhatsApp share')}</button>
        </>}
      </div></div>
    {canFeature && calendar.published && <SubmitButton type="button" className="outline-button compact featured-action"
      action="feature-calendar" onClick={() => submit('feature-calendar', { calendar: featured ? '' : calendar.id })}>
      {t(featured ? 'Remove from homepage' : 'Feature on homepage')}
    </SubmitButton>}
    <form className="studio-form" onChange={flagDirty} onSubmit={event => {
      event.preventDefault();
      submit('save-calendar', new FormData(event.currentTarget));
    }}>
      {calendar.moderated && <p className="form-message danger">{t('The supermaintainer has taken this calendar down.')}</p>}
      {dirty && <p className="form-hint">{t('Save your changes to see them in the preview.')}</p>}
      <input type="hidden" name="year" value={calendar.year} />
      <input type="hidden" name="calendar" value={calendar.id} />
      <input type="hidden" name="revision" value={calendar.revision} />
      <div className="form-columns">
        <label>{t('Calendar title')}<input name="title" defaultValue={calendar.title} maxLength={80} required /></label>
        <label>{t('Unlock timezone')}<input name="timezone" defaultValue={calendar.timezone} placeholder="Europe/Berlin" maxLength={100} required /></label>
      </div>
      <label>{t('Welcome text')}<textarea name="description" rows={3} defaultValue={calendar.description} maxLength={400} /></label>
      <label>{t('Calendar title in German (optional)')}
        <input name="titleDe" defaultValue={calendar.titleDe} maxLength={80} />
      </label>
      <label>{t('Welcome text in German (optional)')}
        <textarea name="descriptionDe" rows={3} defaultValue={calendar.descriptionDe} maxLength={400} />
      </label>
      <EventSettings calendar={calendar} />
      <div className="form-columns">
        <label>{t('Door layout')}
          <select name="layout" defaultValue={calendar.layout}>
            <option value="scattered">{t('Scattered')}</option>
            <option value="grid">{t('Grid')}</option>
          </select>
        </label>
        <label>{t('Calendar orientation')}
          <select name="orientation" defaultValue={calendar.orientation ?? 'landscape'}>
            <option value="landscape">{t('Landscape')}</option>
            <option value="portrait">{t('Portrait')}</option>
          </select>
        </label>
      </div>
      <label>{t('Visitor view')}
        <select name="viewerMode" defaultValue={calendar.viewerMode ?? 'optional'}>
          <option value="standard">{t('Standard view only')}</option>
          <option value="optional">{t('Let visitors switch to distraction-free view')}</option>
          <option value="focus">{t('Open in distraction-free view')}</option>
        </select>
      </label>
      <FileField name="cover" label="Full-cover artwork" accept={images}
        hint="Use a 3:2 image for landscape or a 2:3 image for portrait. Other proportions are cropped to fit."
        existing={calendar.cover && <img className="editor-cover" src={calendar.cover} alt={t('Current cover artwork')} />} />
      <AppearanceSettings calendar={calendar}>
        <FileField name="coverVideo" label="Animated cover (optional)" accept={sceneVideo} remove
          hint="Upload a short MP4 or WebM loop. The cover image is used as the still fallback and sharing preview."
          existing={calendar.coverVideo && <video className="editor-cover" src={calendar.coverVideo}
            poster={calendar.cover ?? undefined} aria-label={t('Current animated cover')} muted controls playsInline preload="none" />} />
        <FileField name="background" label="Background image (optional)" accept={images} remove
          hint="A wide image works well. It sits behind the board and moves gently for depth."
          existing={calendar.background && <img className="editor-cover editor-background" src={calendar.background}
            alt={t('Current background image')} />} />
        <FileField name="backgroundVideo" label="Parallax background video (optional)" accept={sceneVideo} remove
          hint="Upload a short MP4 or WebM loop. The background keeps its parallax motion, and the still image is used when playback is paused."
          existing={calendar.backgroundVideo && <video className="editor-cover editor-background" src={calendar.backgroundVideo}
            poster={calendar.background ?? undefined} aria-label={t('Current background video')} muted controls playsInline preload="none" />} />
      </AppearanceSettings>
      <FileField name="music" label="Background music" accept={audio} remove
        existing={calendar.music && <audio src={calendar.music} controls preload="metadata" />} />
      <label>{t('Music playback')}
        <select name="musicPlayback" defaultValue={calendar.musicPlayback ?? 'repeat'}>
          <option value="repeat">{t('Repeat')}</option>
          <option value="once">{t('Play once')}</option>
        </select>
      </label>
      <p className="form-hint">{t('The host allows {size} per upload, up to 100 MB per file in the studio.', { size: maxUpload })}</p>
      <fieldset className="file-field effects-field">
        <legend>{t('Calendar effects')}</legend>
        <div className="form-columns">
          {Object.entries(calendarEffects).map(([effect, label]) => <label key={effect} className="check-label">
            <input type="hidden" name={`effects[${effect}]`} value="0" />
            <input type="checkbox" name={`effects[${effect}]`} value="1" defaultChecked={calendar.effects?.[effect] ?? (effect !== 'petals')} />
            {t(label)}
          </label>)}
        </div>
      </fieldset>
      <GiftReceivers initial={calendar.giftReceivers} flagDirty={flagDirty} />
      <div className="publish-option">
        <label className="check-label"><input type="checkbox" name="published" value="1" defaultChecked={calendar.published} /> {t('Publish this season')}</label>
        <p className="form-hint">{t('Publishing requires a cover and all doors completed. Doors unlock on the release schedule.')}</p>
      </div>
      <SubmitButton className="primary-button" action="save-calendar"><Save size={17} /> {t('Save season')}</SubmitButton>
    </form>
    {sharing && <ShareCalendar calendar={calendar} onClose={() => setSharing(false)} />}
  </section>;
}

function DoorEditor({ calendar, day, submit, flagDirty }) {
  const { t, date, language } = useLanguage();
  const door = calendar.doors[day - 1];
  const textLimit = calendar.doorTextLimit ?? 30000;
  const limitLabel = textLimit.toLocaleString(language);
  const validateText = event => {
    const textarea = event.currentTarget;
    textarea.setCustomValidity(Array.from(textarea.value).length > textLimit
      ? t('Use at most {limit} characters.', { limit: limitLabel }) : '');
  };
  return <section className="panel editor-panel">
    <div className="panel-heading"><div><p className="eyebrow"><DoorOpen size={15} /> {t('DOOR CONTENT')}</p>
      <h2>{calendar.design.theme === 'christmas' ? date(day) : t('Door {day}', { day })}</h2></div>
      <span className={'editor-chip ' + (ready(door) ? 'complete' : '')}>{t(ready(door) ? 'Complete' : 'Incomplete')}</span></div>
    <form className="studio-form" onChange={flagDirty} onSubmit={event => {
      event.preventDefault();
      submit('save-door', new FormData(event.currentTarget), event.nativeEvent.submitter?.value === 'next');
    }}>
      <input type="hidden" name="year" value={calendar.year} />
      <input type="hidden" name="calendar" value={calendar.id} />
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="revision" value={door.revision} />
      <DoorOptions calendar={calendar} door={door} flagDirty={flagDirty} />
      <div className="form-columns">
        <label>{t('Door size')}
          <select name="size" defaultValue={door.size ?? 'random'}>
            <option value="random">{t('Random')}</option>
            <option value="extra-small">{t('Extra small')}</option>
            <option value="small">{t('Small')}</option>
            <option value="medium">{t('Medium')}</option>
            <option value="large">{t('Large')}</option>
            <option value="extra-large">{t('Extra large')}</option>
          </select>
        </label>
        <label>{t('Surprise media format')}
          <select name="mediaFormat" defaultValue={door.mediaFormat ?? 'auto'}>
            <option value="auto">{t('Auto (use media proportions)')}</option>
            <option value="landscape">{t('Landscape')} (16:9)</option>
            <option value="portrait">{t('Portrait')} (9:16)</option>
            <option value="square">{t('Square')} (1:1)</option>
          </select>
        </label>
      </div>
      <label>{t('Surprise title')}<input name="title" defaultValue={door.title} maxLength={100} placeholder={t('The village wakes')} /></label>
      <label>{t('Text behind the door (Markdown)')}
        <textarea name="text" defaultValue={door.text} rows={8} maxLength={textLimit * 2}
          aria-describedby="markdown-hint" onInput={validateText} />
      </label>
      <p className="form-hint" id="markdown-hint">
        {t('Use Markdown for headings, lists, and links. Up to {limit} characters per language.', { limit: limitLabel })}
      </p>
      <label>{t('Surprise title in German (optional)')}
        <input name="titleDe" defaultValue={door.titleDe} maxLength={100} />
      </label>
      <label>{t('Text in German (Markdown, optional)')}
        <textarea name="textDe" defaultValue={door.textDe} rows={6} maxLength={textLimit * 2}
          aria-describedby="markdown-hint" onInput={validateText} />
      </label>
      <FileField name="image" label="Door artwork" accept={images} remove
        existing={door.image && <img className="editor-door-image" src={door.image} alt={t('Current door artwork')} />} />
      <FileField name="extra" label="Extra picture, video, or audio" accept={media} remove
        existing={door.extra && <Media content={door} editor />} />
      <label>{t('YouTube link')}
        <input type="url" name="youtube" maxLength={500} defaultValue={door.youtube ? 'https://www.youtube.com/watch?v=' + door.youtube : ''}
          placeholder="https://www.youtube.com/watch?v=…" />
      </label>
      <p className="form-hint">{t('Use a YouTube link or an extra upload. You can include door artwork with either option.')}</p>
      <FileField name="soundtrack" label="Door soundtrack (optional)" accept={audio} remove
        hint="Add music or sound for the open surprise."
        existing={door.soundtrack && <audio className="media-audio" src={door.soundtrack} controls preload="none"
          aria-label={t('Door soundtrack')} />} />
      <label>{t('Door soundtrack playback')}
        <select name="soundtrackPlayback" defaultValue={door.soundtrackPlayback ?? 'once'}>
          <option value="once">{t('Play once')}</option>
          <option value="repeat">{t('Repeat')}</option>
        </select>
      </label>
      <label>{t('Surprise link (optional)')}
        <input type="url" name="link" defaultValue={door.link} maxLength={2048} placeholder="https://…" />
      </label>
      <div className="button-row">
        <SubmitButton className="primary-button" action="save-door" value="save"><Save size={17} /> {t('Save door')}</SubmitButton>
        {day < calendar.doorCount && <SubmitButton className="outline-button" action="save-door" value="next" next>
          {t('Save and edit next door')}
        </SubmitButton>}
      </div>
    </form>
  </section>;
}

function CreateCalendarForm({ year, create, compact = false, chooseYear = false }) {
  const { t } = useLanguage();
  return <form className={'studio-form' + (compact ? ' create-form' : '')} onSubmit={event => {
    event.preventDefault();
    create(credentialFields(event.currentTarget));
  }}>
    {chooseYear ? <label>{t('Year')}<input type="number" min="1900" max="9999" name="year" defaultValue={year} required /></label> :
      <input type="hidden" name="year" value={year} />}
    <label>{t('Calendar preset')}
      <select name="preset">{Object.entries(calendarPresets).map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}</select>
    </label>
    <label>{t('Calendar title')}<input name="title" maxLength={80} required /></label>
    <SubmitButton className={'primary-button' + (compact ? ' compact' : '')} action="create-calendar">{t('Create calendar')}</SubmitButton>
  </form>;
}

function SeasonNavigation({ data, year, calendar, selection, selectYear, selectCalendar, select, pending, create, addSeason }) {
  const { t, field } = useLanguage();
  const [creatingSeason, setCreatingSeason] = useState(false);
  const [creatingCalendar, setCreatingCalendar] = useState(false);
  const calendars = data.calendars.filter(item => item.year === year);
  const suggestedYear = Math.min(9999, Math.max(new Date().getFullYear() - 1, ...data.seasons) + 1);
  return <aside className="panel studio-navigation">
    <div className="nav-heading"><h2>{t('Calendar seasons')}</h2>
      <button type="button" className="icon-btn" onClick={() => setCreatingSeason(!creatingSeason)}
        aria-label={t('Add a calendar season')} aria-expanded={creatingSeason}><Plus size={18} /></button>
    </div>
    {creatingSeason && <form className="studio-form create-form" onSubmit={async event => {
      event.preventDefault();
      if (await addSeason(credentialFields(event.currentTarget))) setCreatingSeason(false);
    }}>
      <label>{t('Year')}<input type="number" min="1900" max="9999" name="year" defaultValue={suggestedYear} required /></label>
      <SubmitButton action="create-season" className="primary-button compact">{t('Create season')}</SubmitButton>
    </form>}
    {data.seasons.length > 0 && <label className="studio-year">{t('Season')}
      <select value={year ?? ''} disabled={pending} onChange={event => { setCreatingCalendar(false); selectYear(Number(event.target.value)); }}>
        <option value="" disabled>{t('Choose season')}</option>
        {data.seasons.map(value => <option key={value} value={value}>{value}</option>)}
      </select>
    </label>}
    {calendars.length > 0 && <>
      <div className="nav-heading"><h3>{t('Calendars')}</h3>
        <button type="button" className="icon-btn" onClick={() => setCreatingCalendar(!creatingCalendar)}
          aria-label={t('Add calendar to this season')} aria-expanded={creatingCalendar}><Plus size={18} /></button>
      </div>
      {creatingCalendar && <CreateCalendarForm key={year} compact year={year}
        create={async body => { if (await create(body)) setCreatingCalendar(false); }} />}
      <label className="studio-year">{t('Calendar')}
        <select value={calendar?.id ?? ''} disabled={pending} onChange={event => selectCalendar(event.target.value)}>
          <option value="" disabled>{t('Choose calendar')}</option>
          {calendars.map(item => <option key={item.id} value={item.id}>{field(item, 'title')} · {t(calendarStatus(item))}</option>)}
        </select>
      </label>
    </>}
    {calendar && <>
      <button className={'studio-tab ' + (selection === 'settings' ? 'selected' : '')} onClick={() => select('settings')} type="button"><Settings2 size={17} /> {t('Season settings')}</button>
      <h3 className="door-grid-title">{t('Doors')} <span>{t('{ready} / {total} ready', { ready: calendar.doors.filter(ready).length, total: calendar.doorCount })}</span></h3>
      <div className="studio-door-grid">
        {calendar.doors.map(door => <button key={door.day} type="button" className={selection === door.day ? 'selected' : ''}
          aria-label={t('Edit door {day}, {status}', { day: door.day, status: t(ready(door) ? 'complete' : 'incomplete') })}
          aria-pressed={selection === door.day} onClick={() => select(door.day)}>
          {door.day}{ready(door) && <Check size={9} aria-hidden="true" />}
        </button>)}
      </div>
    </>}
    <button className={'studio-tab ' + (selection === 'team' ? 'selected' : '')} onClick={() => select('team')} type="button"><Users size={17} /> {t(data.maintainers.length > 0 ? 'Your account & team' : 'Your account')}</button>
    {data.moderation && <>
      <button className={'studio-tab ' + (selection === 'moderation' ? 'selected' : '')} onClick={() => select('moderation')} type="button"><Shield size={17} /> {t('Calendar moderation')}</button>
      <button className={'studio-tab ' + (selection === 'gifts' ? 'selected' : '')} onClick={() => select('gifts')} type="button"><Gift size={17} /> {t('Site gift receivers')}</button>
    </>}
  </aside>;
}

function AccountPanel({ account, data, submit, emailAvailable }) {
  const { t, language } = useLanguage();
  const [reset, setReset] = useState(null);
  return <section className="panel editor-panel">
    <div className="panel-heading"><div><p className="eyebrow"><Users size={15} /> {t('ACCOUNT SETTINGS')}</p><h2>{t(account.role !== 'editor' ? 'Your account & team' : 'Your account')}</h2></div></div>
    <p className="account-email">{account.email}</p>
    {emailAvailable && <div className="account-verification">
      {account.emailVerified ? <span className="editor-chip complete">{t('Email verified')}</span> :
        <SubmitButton type="button" className="outline-button compact" action="request-account-verification"
          onClick={() => submit('request-account-verification', { language })}>{t('Send email verification link')}</SubmitButton>}
    </div>}
    <form className="studio-form" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      submit('change-password', credentialFields(form)).then(ok => { if (ok) form.reset(); });
    }}>
      <div className="form-columns">
        <label>{t('Current password')}<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
        <label>{t('New password')}<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
      </div>
      <SubmitButton className="outline-button" action="change-password">{t('Change password')}</SubmitButton>
    </form>
    {account.role !== 'editor' && <div className="team-panel">
      <h3>{t('Maintainers')}</h3>
      <ul className="maintainer-list">
        {data.maintainers.map(member => <li key={member.email}><span>{member.email}</span>
          {member.role !== 'editor' ? <span className="editor-chip">{t(member.role === 'owner' ? 'Supermaintainer' : 'Owner')}</span>
            : <button className="text-button" type="button" onClick={() => setReset(member.email)}>{t(member.temporary ? 'Set temporary password' : 'Reset password')}</button>}
        </li>)}
      </ul>
      <h3>{t(reset ? 'Reset maintainer password' : 'Add a maintainer')}</h3>
      <p className="form-hint">{t('Share the temporary password with the maintainer. They will choose a new one when they sign in.')}</p>
      <form className="studio-form" key={reset || 'new'} onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        submit(reset ? 'reset-maintainer' : 'add-maintainer', credentialFields(form)).then(ok => {
          if (ok) { form.reset(); setReset(null); }
        });
      }}>
        <div className="form-columns">
          <label>{t('Email address')}<input type="email" name="email" autoComplete="off" defaultValue={reset || ''} readOnly={Boolean(reset)} required /></label>
          <label>{t('Temporary password')}<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
        </div>
        <div className="button-row">
          <SubmitButton className="primary-button" action={reset ? 'reset-maintainer' : 'add-maintainer'}>
            {t(reset ? 'Reset password' : 'Add maintainer')}
          </SubmitButton>
          {reset && <button type="button" className="outline-button" onClick={() => setReset(null)}>{t('Cancel')}</button>}
        </div>
      </form>
    </div>}
  </section>;
}

function ModerationPanel({ calendars, submit, pending }) {
  const { t } = useLanguage();
  return <section className="panel editor-panel">
    <div className="panel-heading"><h2>{t('Calendar moderation')}</h2></div>
    {calendars.length === 0 ? <p className="form-hint">{t('No calendars from other maintainers yet.')}</p> :
      <ul className="moderation-list">
        {calendars.map(calendar => <li key={calendar.id}>
          <div className="moderation-details">
            <h3>{calendar.title} <small>· {calendar.year}</small></h3>
            <span>{calendar.maintainer}</span>
            <span className="editor-chip">{t(calendarStatus(calendar))}</span>
          </div>
          <div className="button-row">
            {calendar.published && !calendar.moderated && <a className="outline-button compact" href={calendar.url}
              target="_blank" rel="noreferrer"><Eye size={16} /> {t('View calendar')}</a>}
            {(calendar.published || calendar.moderated) && <button className="outline-button compact" type="button" disabled={pending}
              onClick={() => submit('moderate-calendar', { calendar: calendar.id, moderated: !calendar.moderated })}>
              {t(calendar.moderated ? 'Restore publication' : 'Take down calendar')}
            </button>}
          </div>
        </li>)}
      </ul>}
  </section>;
}

function SiteGifts({ data, submit, flagDirty }) {
  const { t } = useLanguage();
  return <section className="panel editor-panel">
    <div className="panel-heading"><h2>{t('Site gift receivers')}</h2></div>
    <form className="studio-form" onChange={flagDirty} onSubmit={event => {
      event.preventDefault();
      submit('save-default-gifts', new FormData(event.currentTarget));
    }}>
      <input type="hidden" name="revision" value={data.defaultGiftRevision} />
      <GiftReceivers initial={data.defaultGiftReceivers} flagDirty={flagDirty} siteWide />
      <SubmitButton className="primary-button" action="save-default-gifts"><Save size={17} /> {t('Save site gift receivers')}</SubmitButton>
    </form>
  </section>;
}

export default function Admin() {
  const { t } = useLanguage();
  const [session, setSession] = useState(null);
  const [data, setData] = useState(null);
  const [year, setYear] = useState(null);
  const [calendarId, setCalendarId] = useState(null);
  const [selection, setSelection] = useState('settings');
  const [message, setMessage] = useState(null);
  const [operation, setOperation] = useState(null);
  const pending = operation !== null;
  const [dirty, setDirty] = useState(false);
  const [loadKey, reload] = useState(0);
  const [emailMode, setEmailMode] = useState(() => {
    const mode = new URLSearchParams(location.search).get('mode');
    return ['register', 'reset', 'verify'].includes(mode) ? mode : null;
  });
  const inFlight = useRef(false);

  useEffect(() => { document.title = t('Maintainer studio'); }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    api('session', { signal: controller.signal }).then(setSession).catch(error => {
      if (!controller.signal.aborted) setMessage({ error: error.message });
    });
    return () => controller.abort();
  }, [loadKey]);

  const email = session?.account?.email;
  const temporary = session?.account?.temporary;
  useEffect(() => {
    if (!email || temporary) return;
    const controller = new AbortController();
    api('editor', { signal: controller.signal }).then(editor => {
      setData(editor);
      const request = new URLSearchParams(location.search);
      const requested = editor.calendars.find(item => item.id === request.get('calendar'));
      const requestedYear = Number(request.get('year'));
      const season = requested?.year ?? (editor.seasons.includes(requestedYear) ? requestedYear : editor.seasons[0]) ?? null;
      setYear(previous => previous ?? season);
      setCalendarId(previous => previous ?? requested?.id ?? editor.calendars.find(item => item.year === season)?.id ?? null);
    }).catch(error => { if (!controller.signal.aborted) setMessage({ error: error.message }); });
    return () => controller.abort();
  }, [email, temporary, loadKey]);

  useEffect(() => {
    if (!message?.text || message.persistent) return;
    const timer = setTimeout(() => setMessage(null), 6500);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!dirty) return;
    const protect = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);

  async function run(action, body, next = false) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setOperation({ action, next });
    setMessage(null);
    try {
      const result = await api(action, { body, csrf: session.csrf });
      if ('csrf' in result) setSession(previous => ({ ...previous, ...result }));
      if (result.emailRequested) {
        setMessage({ persistent: true, text: action === 'signup-email' ? 'If this address can be used, a sign-up link will arrive shortly.' :
          action === 'forgot-password' ? 'If a verified account matches that address, a reset link will arrive shortly.' :
          'Check your email for the verification link.' });
      }
      if (['register', 'reset-password', 'verify-account-email'].includes(action)) {
        const url = new URL(location.href);
        url.hash = '';
        url.searchParams.set('mode', 'login');
        history.replaceState(history.state, '', url);
        setEmailMode(null);
        if (result.emailVerified) {
          setMessage({ text: 'Your email address is verified.' });
        } else {
          setData(null);
          setYear(null);
          setCalendarId(null);
          setSelection('settings');
          setDirty(false);
        }
        reload(value => value + 1);
        if (action === 'reset-password') setMessage({ text: 'Password updated.' });
      }
      if (action === 'logout') {
        setData(null);
        setYear(null);
        setCalendarId(null);
        setSelection('settings');
        setDirty(false);
      }
      if (result.calendar) {
        setData(previous => ({
          ...previous,
          seasons: Array.from(new Set([...previous.seasons, result.calendar.year])).sort((a, b) => b - a),
          calendars: [...previous.calendars.filter(item => item.id !== result.calendar.id), result.calendar].sort((a, b) => b.year - a.year || a.title.localeCompare(b.title)),
        }));
        setDirty(false);
        if (action === 'create-calendar') {
          setYear(result.calendar.year);
          setCalendarId(result.calendar.id);
          updateStudioRoute(result.calendar.year, result.calendar.id);
          setSelection('settings');
        } else if (next) {
          setSelection(Number(body.get('day')) + 1);
        }
        setMessage({ text: action === 'create-calendar' ? 'Calendar created.' : action === 'save-door' ? 'Door saved.' : 'Season saved.' });
      }
      if (result.season) {
        setData(previous => ({ ...previous, seasons: Array.from(new Set([...previous.seasons, result.season])).sort((a, b) => b - a) }));
        const existing = data.calendars.find(item => item.year === result.season)?.id ?? null;
        setYear(result.season);
        setCalendarId(existing);
        updateStudioRoute(result.season, existing);
        setDirty(false);
        setSelection('settings');
        setMessage({ text: 'Season created.' });
      }
      if ('featuredCalendar' in result) {
        setData(previous => ({ ...previous, featuredCalendar: result.featuredCalendar }));
        setMessage({ text: 'Homepage updated.' });
      }
      if (result.maintainer) {
        setData(previous => ({
          ...previous, maintainers: [...previous.maintainers.filter(item => item.email !== result.maintainer.email), result.maintainer],
        }));
        setMessage({ text: action === 'add-maintainer' ? 'Maintainer added.' : 'Temporary password saved.' });
      }
      if (result.moderation) {
        setData(previous => ({ ...previous, moderation: result.moderation }));
        setMessage({ text: body.moderated ? 'Calendar taken down.' : 'Calendar restored.' });
      }
      if (result.defaultGiftReceivers) {
        setData(previous => ({ ...previous, ...result }));
        setDirty(false);
        setMessage({ text: 'Site gift receivers saved.' });
      }
      if (action === 'change-password') setMessage({ text: 'Password updated.' });
      return true;
    } catch (error) {
      setMessage({ error: error.message, canReload: [401, 403, 409].includes(error.status) && Boolean(email) });
      return false;
    } finally {
      inFlight.current = false;
      setOperation(null);
    }
  }

  function canLeave() {
    return !dirty || window.confirm(t('Discard the changes you have not saved?'));
  }

  function nav(next) {
    if (pending || next === selection || !canLeave()) return;
    setDirty(false);
    setSelection(next);
    setMessage(null);
  }

  function updateStudioRoute(season, id) {
    const url = new URL(location.href);
    if (id) url.searchParams.set('calendar', id); else url.searchParams.delete('calendar');
    if (season) url.searchParams.set('year', season); else url.searchParams.delete('year');
    history.replaceState(history.state, '', url);
  }

  function selectYear(next) {
    if (pending || next === year || !canLeave()) return;
    const id = data.calendars.find(item => item.year === next)?.id ?? null;
    setDirty(false);
    setYear(next);
    setCalendarId(id);
    updateStudioRoute(next, id);
    setSelection('settings');
    setMessage(null);
  }

  function selectCalendar(next) {
    if (pending || next === calendarId || !canLeave()) return;
    setDirty(false);
    setCalendarId(next);
    updateStudioRoute(year, next);
    setSelection('settings');
    setMessage(null);
  }

  const calendar = data?.calendars.find(c => c.id === calendarId);
  const create = body => canLeave() ? run('create-calendar', body) : Promise.resolve(false);
  return <Operation.Provider value={operation}><div className="studio-page">
    <header className="site-header"><div className="shell header-inner">
      <Brand event />
      <div className="header-controls">
        <a className="studio-back" href="./"><ChevronLeft size={17} /> {t('Calendar')}</a>
        {session?.account && <button className="header-sound" type="button" disabled={pending}
          onClick={() => { if (canLeave()) run('logout', {}); }}><LogOut size={17} /> <span>{t('Sign out')}</span></button>}
      </div>
    </div></header>
    <main className="shell studio-main">
      <div className="studio-language"><LanguagePicker /></div>
      <StudioFeedback message={message} dismiss={() => setMessage(null)} reload={() => {
        if (canLeave()) { setDirty(false); setMessage(null); reload(value => value + 1); }
      }} />
      {!session && !message && <p className="loading-screen">{t('Loading the maintainer studio…')}</p>}
      {session && emailMode && <EmailLinkForm mode={emailMode} run={run} />}
      {session && !emailMode && (!session.account || session.account.temporary) && <Auth session={session} run={run} />}
      {!emailMode && session?.account && !session.account.temporary && data && <>
        <div className="studio-title"><p className="eyebrow"><CalendarDays size={16} /> {t('ADVENT ADMINISTRATION')}</p>
          <h1>{t('Maintainer studio')}</h1></div>
        <div className="studio-layout">
          <SeasonNavigation data={data} year={year} calendar={calendar} selection={selection} selectYear={selectYear}
            selectCalendar={selectCalendar} select={nav} pending={pending} create={create}
            addSeason={body => canLeave() ? run('create-season', body) : Promise.resolve(false)} />
          {selection === 'team' ? <AccountPanel account={session.account} data={data} submit={run}
            emailAvailable={session.emailAvailable} /> :
            selection === 'moderation' ? <ModerationPanel calendars={data.moderation} submit={run} pending={pending} /> :
            selection === 'gifts' ? <SiteGifts key={data.defaultGiftRevision + ':' + loadKey} data={data} submit={run}
              flagDirty={() => setDirty(true)} /> :
            calendar ? typeof selection === 'number' ?
              <DoorEditor key={calendar.id + ':' + selection + ':' + calendar.doors[selection - 1].revision + ':' + loadKey}
                calendar={calendar} day={selection} submit={run} flagDirty={() => setDirty(true)} /> :
              <CalendarSettings key={calendar.id + ':' + calendar.revision + ':' + loadKey} calendar={calendar} submit={run}
                dirty={dirty} flagDirty={() => setDirty(true)} maxUpload={data.maxUpload}
                canFeature={'featuredCalendar' in data} featured={data.featuredCalendar === calendar.id} />
              : <section className="panel editor-panel">
                <div className="panel-heading"><h2>{t(year ? 'Create a calendar for {year}' : 'Create your first calendar', { year })}</h2></div>
                <CreateCalendarForm key={year ?? 'first'} year={year ?? new Date().getFullYear()} chooseYear={!year} create={create} />
              </section>}
        </div>
      </>}
    </main>
  </div></Operation.Provider>;
}
