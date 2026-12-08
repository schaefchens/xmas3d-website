import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Snowflake } from 'lucide-react';
import { Visitor } from './visitor';
import { LanguageProvider, useLanguage } from './i18n';
import './style.css';

const Admin = lazy(() => import('./admin'));
const root = document.getElementById('root');
const initial = JSON.parse(root.dataset.initial);

function LoadingStudio() {
  const { t } = useLanguage();
  return <div className="loading-screen"><Snowflake /> {t('Loading the maintainer studio…')}</div>;
}

createRoot(root).render(<LanguageProvider initial={initial.language ?? 'en'} explicit={initial.explicitLanguage}>
  {initial.admin
    ? <Suspense fallback={<LoadingStudio />}><Admin /></Suspense>
    : <Visitor initial={initial} />}
</LanguageProvider>);
