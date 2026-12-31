import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { getTitleOdds } from '../../api';
import { useLoad } from '../../hooks';
import { percent } from '../../awardOdds';
import { logoUrl } from '../../teams';

export default function TitleOdds() {
  const odds = useLoad(getTitleOdds);
  const [all, setAll] = useState(false);
  if (odds.loading) return <div className="hi-skeleton" style={{ height: 320 }} role="status" aria-label="Loading title odds" />;
  if (odds.error) {
    return <p role="alert">Couldn’t load title odds. <button className="hi-link" onClick={odds.retry}>Try again</button></p>;
  }
  const { teams, sims } = odds.data;
  return (
    <>
      <p className="hi-lede">
        We played out the rest of the season and the playoffs {sims.toLocaleString()} times. This is how often each team got there.
      </p>
      <div className="hi-table-wrap">
        <table className="hi-history hi-title-odds">
          <thead><tr><th>Team</th><th>Projected wins</th><th>Playoffs</th><th>Finals</th><th>Title</th></tr></thead>
          <tbody>
            {(all ? teams : teams.slice(0, 10)).map(t => (
              <tr key={t.abbr}>
                <td>
                  <Link to={`/team/${t.id}`}>
                    <img src={logoUrl(t.abbr)} alt="" width="26" height="26" /><b>{t.name}</b>
                  </Link>
                </td>
                <td>{Math.round(t.projected_wins)}</td>
                <td>{percent(t.playoffs)}</td><td>{percent(t.finals)}</td><td><b>{percent(t.title)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="hi-link" onClick={() => setAll(!all)}>
        {all ? 'Show top 10' : `Show all ${teams.length} teams`}
      </button>
    </>
  );
}
