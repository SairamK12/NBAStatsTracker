import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CURRENT_SEASON, getSchedule, getTeamSchedule, loadAllTeams } from '../api';
import { useLoad } from '../hooks';
import { logoUrl, teamFill } from '../teams';
import GameList from './GameList';
import BoxScoreModal from './BoxScoreModal';

function TeamPicker({ teams, picked }) {
  return (
    <nav className="hi-sched-teams" aria-label="Team schedules">
      <header>
        <h2>Team schedules</h2>
        {picked && <Link className="hi-sched-all" to="/schedule">All games</Link>}
      </header>
      <div className="hi-sched-confs">
        {['East', 'West'].map(conf => (
          <section key={conf}>
            <h3>{conf}</h3>
            <div>
              {teams.filter(t => t.conference === conf).sort((a, b) => a.name.localeCompare(b.name)).map(t => (
                <Link
                  key={t.id}
                  to={`/schedule/${t.abbreviation}`}
                  className={t.abbreviation === picked ? 'on' : ''}
                  aria-current={t.abbreviation === picked ? 'page' : undefined}
                  style={{ '--team': teamFill(t.abbreviation) }}
                >
                  <img src={logoUrl(t.abbreviation)} alt="" width="26" height="26" />{t.name}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </nav>
  );
}

/** Tabs of games. `tabs` is [{ label, games, foot, empty, soonestFirst }]. */
function Games({ tabs, onOpen }) {
  const [on, setOn] = useState(0);
  const { games, foot, empty, soonestFirst } = tabs[on];
  return (
    <>
      <div className="hi-sched-tabs">
        {tabs.map((t, i) => (
          <button key={t.label} className={i === on ? 'on' : ''} aria-pressed={i === on} onClick={() => setOn(i)}>{t.label}</button>
        ))}
      </div>
      <div className="hi-sched-list">
        <GameList games={games} onSelectGame={onOpen} soonestFirst={soonestFirst} emptyLabel={empty} />
        {games.length > 0 && <p className="hi-sched-foot">{foot}</p>}
      </div>
    </>
  );
}

function Status({ load, what }) {
  if (load.loading) return <p className="hi-note" role="status">Loading {what}…</p>;
  if (!load.error) return null;
  return (
    <p className="hi-note" role="alert">
      The {what} didn’t load. <button className="hi-text-btn" onClick={load.retry}>Try again</button>
    </p>
  );
}

function LeagueGames({ onOpen }) {
  const load = useLoad(getSchedule);
  if (!load.data) return <Status load={load} what="schedule" />;
  const { regular, playoffs, playoffs_season: year } = load.data;
  const click = 'Click a game for the box score.';
  return (
    <Games onOpen={onOpen} tabs={[
      { label: 'Regular season', games: regular, foot: `The last ${regular.length} games. ${click}` },
      { label: 'Playoffs', games: playoffs, foot: `${playoffs.length} playoff games, ${year}. ${click}` },
    ]} />
  );
}

function TeamGames({ team, onOpen }) {
  const load = useLoad(useCallback(() => getTeamSchedule(team.id), [team.id]));
  const { upcoming = [], results = [] } = load.data || {};
  const tabs = [
    { label: `Upcoming (${upcoming.length})`, games: upcoming, soonestFirst: true, empty: 'No games left on the schedule.', foot: 'Away team on the left. Times are in your time zone.' },
    { label: `Results (${results.length})`, games: results, empty: 'No games played yet.', foot: 'Click a game for the box score.' },
  ];
  return (
    <>
      <div className="hi-sched-team">
        <img src={logoUrl(team.abbreviation)} alt="" width="64" height="64" />
        <div>
          <h2>{team.city} {team.name}</h2>
          <p>{team.wins}-{team.losses} · <Link to={`/team/${team.id}`}>Team page</Link></p>
        </div>
      </div>
      {load.data
        ? <Games onOpen={onOpen} tabs={upcoming.length ? tabs : tabs.reverse()} />
        : <Status load={load} what="schedule" />}
    </>
  );
}

export default function SchedulePage() {
  const { team: abbr } = useParams();
  const teams = useLoad(loadAllTeams);
  const [game, setGame] = useState(null);
  const team = abbr && teams.data?.find(t => t.abbreviation === abbr.toUpperCase());

  // Team links can be far down the page on a phone.
  useEffect(() => { if (abbr) window.scrollTo(0, 0); }, [abbr]);

  return (
    <div className="hi-search-screen">
      <p className="hi-search-kicker">{CURRENT_SEASON} Season</p>
      <h1 className="hi-search-title">Season <em>Schedule.</em></h1>

      <div className="hi-sched">
        <div>
          {!abbr && <LeagueGames onOpen={setGame} />}
          {team && <TeamGames key={team.id} team={team} onOpen={setGame} />}
          {abbr && teams.data && !team && (
            <p className="hi-note">There’s no team called “{abbr}”. Pick one from the list.</p>
          )}
          {abbr && !teams.data && <Status load={teams} what="teams" />}
        </div>
        {teams.data
          ? <TeamPicker teams={teams.data} picked={team?.abbreviation} />
          : !abbr && <Status load={teams} what="teams" />}
      </div>

      {game && <BoxScoreModal gameId={game.game_id} fallbackGame={game} onClose={() => setGame(null)} />}
    </div>
  );
}
