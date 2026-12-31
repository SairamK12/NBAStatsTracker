import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { CURRENT_SEASON } from '../api';
import AwardsTab from './predict/AwardsTab';
import GamesTab from './predict/GamesTab';

const TABS = [
  { key: 'awards', label: 'Awards' },
  { key: 'games',  label: 'Games' },
];

export default function PredictPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'games' ? 'games' : 'awards';

  return (
    <div className="hi-search-screen hi-predict">
      <p className="hi-search-kicker">{CURRENT_SEASON} Season</p>
      <h1 className="hi-search-title">Predict <em>{tab === 'awards' ? 'the awards.' : 'the games.'}</em></h1>
      <div className="hi-tabs" role="tablist" aria-label="Prediction type">
        {TABS.map(t => (
          <button
            key={t.key} role="tab" aria-selected={tab === t.key}
            className={tab === t.key ? 'on' : ''}
            onClick={() => setParams(t.key === 'games' ? { tab: 'games' } : {})}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'awards' ? <AwardsTab /> : <GamesTab />}
    </div>
  );
}
