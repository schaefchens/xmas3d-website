import { useState } from 'react';
import { useLanguage } from './i18n';
import { calendarColors } from './calendar-appearance';

export const calendarPresets = {
  christmas: 'Christmas Advent calendar', easter: 'Easter egg hunt', event: 'Other event',
};

function Options({ values }) {
  const { t } = useLanguage();
  return Object.entries(values).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>);
}

export function AppearanceSettings({ calendar, children }) {
  const { t } = useLanguage();
  const [palette, setPalette] = useState(calendar.appearance?.palette ?? 'automatic');
  const [base, setBase] = useState(calendar.appearance?.base ?? '#3a1924');
  const [accent, setAccent] = useState(calendar.appearance?.accent ?? '#ef8794');
  const colors = calendarColors({ palette, base, accent }, calendar.design.theme);
  return <fieldset className="file-field event-fields">
    <legend>{t('Calendar appearance')}</legend>
    <div className="palette-options">
      <label>{t('Standard view colors')}
        <select name="appearance[palette]" value={palette} onChange={event => setPalette(event.target.value)}>
          <Options values={{
            automatic: 'Match the event theme', winter: 'Winter blue', cranberry: 'Cranberry red',
            honey: 'Honey yellow', spring: 'Spring green', midnight: 'Midnight violet', custom: 'Custom colors',
          }} />
        </select>
      </label>
      <div className="palette-swatches" aria-hidden="true">
        <span style={{ backgroundColor: colors.base }} />
        <span style={{ backgroundColor: colors.accent }} />
      </div>
    </div>
    {palette === 'custom' && <div className="form-columns">
      <label>{t('Base color')}<input type="color" name="appearance[base]" value={base} onChange={event => setBase(event.target.value)} /></label>
      <label>{t('Accent color')}<input type="color" name="appearance[accent]" value={accent} onChange={event => setAccent(event.target.value)} /></label>
    </div>}
    {children}
  </fieldset>;
}

export function EventSettings({ calendar }) {
  const { t } = useLanguage();
  const [mode, setMode] = useState(calendar.schedule.mode);
  const [visibility, setVisibility] = useState(calendar.design.visibility);
  return <>
    <fieldset className="file-field event-fields">
      <legend>{t('Release schedule')}</legend>
      <div className="form-columns">
        <label>{t('Number of doors')}<input type="number" min="1" max={calendar.maxDoors} name="doorCount" defaultValue={calendar.doorCount} required /></label>
        <label>{t('How doors unlock')}
          <select name="releaseMode" value={mode} onChange={event => setMode(event.target.value)}>
            <Options values={{ all: 'All at once', daily: 'One per day', custom: 'Custom per door' }} />
          </select>
        </label>
      </div>
      <div className="form-columns">
        <label>{t('Event start')}
          <input type="datetime-local" name="eventStart" defaultValue={calendar.schedule.start} required={mode === 'daily'} />
        </label>
        <label>{t('Event closes (optional)')}
          <input type="datetime-local" name="eventEnd" defaultValue={calendar.schedule.end} />
        </label>
      </div>
      <label>{t('After the event closes')}
        <select name="afterClose" defaultValue={calendar.schedule.afterClose}>
          <Options values={{ revisit: 'Previously opened doors can be revisited', closed: 'All doors close' }} />
        </select>
      </label>
      <p className="form-hint">{t(mode === 'custom' ? 'Set the opening time in each door editor. Times use the calendar timezone.' : 'Times use the calendar timezone.')}</p>
    </fieldset>
    <fieldset className="file-field event-fields">
      <legend>{t('Door appearance and discovery')}</legend>
      <div className="form-columns">
        <label>{t('Calendar theme')}
          <select name="theme" defaultValue={calendar.design.theme}><Options values={calendarPresets} /></select>
        </label>
        <label>{t('Door shape')}
          <select name="shape" defaultValue={calendar.design.shape}><Options values={{ rectangle: 'Rectangle', egg: 'Egg' }} /></select>
        </label>
      </div>
      <div className="form-columns">
        <label>{t('Door visibility')}
          <select name="visibility" value={visibility} onChange={event => setVisibility(event.target.value)}>
            <Options values={{ visible: 'Visible', hidden: 'Hidden', labels: 'Labels hidden', mixed: 'Mixed hunt' }} />
          </select>
        </label>
        <label>{t('Door placement')}
          <select name="placement" defaultValue={calendar.design.placement}>
            <Options values={{ automatic: 'Automatic', manual: 'Place on artwork' }} />
          </select>
        </label>
      </div>
      {visibility === 'mixed' && <p className="form-hint">{t('Choose which doors are hidden in each door editor.')}</p>}
      {visibility !== 'visible' && <label className="check-label">
        <input type="hidden" name="showCount" value="0" />
        <input type="checkbox" name="showCount" value="1" defaultChecked={calendar.design.showCount} />
        {t('Show visitors the total number of doors or eggs')}
      </label>}
    </fieldset>
  </>;
}

function ArtworkPlacement({ calendar, door, flagDirty }) {
  const { t } = useLanguage();
  const [position, setPosition] = useState(door.position ?? { x: '', y: '' });
  const points = calendar.doors.map(item => item.day === door.day ? { ...item, position } : item);
  const change = (axis, value) => {
    setPosition(previous => ({ ...previous, [axis]: value }));
    flagDirty();
  };
  return <fieldset className="file-field event-fields">
    <legend>{t('Position on the artwork')}</legend>
    {calendar.cover && <div className="placement-map" style={{ aspectRatio: calendar.orientation === 'portrait' ? '2 / 3' : '3 / 2' }}
      onClick={event => {
        const box = event.currentTarget.getBoundingClientRect();
        setPosition({ x: ((event.clientX - box.left) * 100 / box.width).toFixed(2), y: ((event.clientY - box.top) * 100 / box.height).toFixed(2) });
        flagDirty();
      }}>
      <img src={calendar.cover} alt={t('Calendar artwork for door placement')} draggable="false" />
      {points.filter(item => item.position && item.position.x !== '' && item.position.y !== '').map(item =>
        <span key={item.day} className={item.day === door.day ? 'chosen' : ''} style={{ left: item.position.x + '%', top: item.position.y + '%' }} aria-hidden="true">{item.day}</span>)}
    </div>}
    <p className="form-hint">{t(calendar.cover ? 'Click the artwork to mark the spot, or enter percentages. Clear the fields to place this door automatically.' : 'Upload your cover to place doors on it, or enter percentages.')}</p>
    <div className="form-columns">
      <label>{t('From the left (%)')}<input type="number" name="position[x]" value={position.x} min="0" max="100" step="0.01" onChange={event => change('x', event.target.value)} /></label>
      <label>{t('From the top (%)')}<input type="number" name="position[y]" value={position.y} min="0" max="100" step="0.01" onChange={event => change('y', event.target.value)} /></label>
    </div>
  </fieldset>;
}

export function DoorOptions({ calendar, door, flagDirty }) {
  const { t } = useLanguage();
  return <>
    <label>{t('Door label or emoji (optional)')}<input name="label" defaultValue={door.label} placeholder={String(door.day)} maxLength={24} /></label>
    {calendar.schedule.mode === 'custom' && <label>{t('Door opens at')}
      <input type="datetime-local" name="opensAt" defaultValue={door.opensAt} />
    </label>}
    {calendar.design.visibility === 'mixed' && <label className="check-label">
      <input type="hidden" name="huntHidden" value="0" />
      <input type="checkbox" name="huntHidden" value="1" defaultChecked={door.huntHidden} />
      {t('Hide this door in the hunt')}
    </label>}
    {calendar.design.placement === 'manual' && <ArtworkPlacement calendar={calendar} door={door} flagDirty={flagDirty} />}
  </>;
}
