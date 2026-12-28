# NBA Stats Tracker

Explore the 2025–26 NBA season: look up players and teams, check the final standings and playoff bracket, and see who led the league. The app calls itself **HoopIndex**. It has a React frontend and a Python backend that gets its stats from NBA.com through [nba_api](https://github.com/swar/nba_api).

![The Teams page, showing each team's record, seed, scoring averages, and last 10 games by conference and division.](docs/teams.png)

## Features

- **Search:** Press **Ctrl K** (or **Cmd K**) to find players, teams, and recent games.
- **Players:** See a player's profile, per-game averages, latest game, awards, and shooting by zone.
- **Teams:** Compare standings by conference and division, then open a team for its roster, player stats, and games.
- **Schedule:** Browse playoff and recent regular season results, and click a finished game for its box score.
- **Bracket:** Follow every playoff series from the first round to the champion.
- **Stats leaders:** See the top 10 in points, rebounds, assists, steals, blocks, and 3-pointers.
- **Favorites:** Star players to save them in your browser.
- **Game predictor:** Pick two teams and adjust how much each factor counts. See [Known issues](#known-issues).

## Run it locally

You need [Node.js](https://nodejs.org/) 20 or later, [Python](https://www.python.org/) 3.10 or later, and an internet connection. You don't need an API key.

**1. Download the project and install its dependencies**

```sh
git clone https://github.com/SairamK12/NBAStatsTracker.git
cd NBAStatsTracker
npm ci
python -m pip install nba_api flask flask-cors requests
```

**2. Start the backend**

```sh
python backend/server.py
```

**3. Start the frontend in a second terminal**

```sh
npm run dev
```

Open http://localhost:5173. Some pages take several seconds to load the first time. After that, the backend keeps the results in memory for a while.

## Known issues

- **Career stats don't load.** The backend asks `nba_api` for a `career_highs` table that it doesn't provide, so career history and career highs are missing from player pages.
- **The game predictor can't load team stats.** It requests them from ESPN directly in the browser, and the browser blocks the request (CORS).
- **The season is fixed.** The app always shows 2025–26. The season is set in `src/api.js` and `backend/server.py`, and some page headings also include it.

## Tech

| Part | Built with |
| --- | --- |
| Frontend | React, React Router, Vite, Tailwind CSS, Recharts |
| Backend | Python, Flask, nba_api |

## Project structure

| Path | What it contains |
| --- | --- |
| `src/components/` | Pages and interface components |
| `src/api.js` | Requests from the frontend to the backend |
| `src/predictor.js` | Game prediction formula and factor weights |
| `backend/server.py` | API routes, NBA.com requests, and caching |

This project isn't affiliated with the NBA or ESPN.
