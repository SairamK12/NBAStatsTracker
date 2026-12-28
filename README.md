# NBA Stats Tracker

**Live site: https://basketball-stats-tracker-opal.vercel.app**

Explore the current NBA season: look up players and teams, check the standings and playoff bracket, and see who leads the league. The app calls itself **HoopIndex**. It has a React frontend and a Python backend that gets its stats from ESPN's public data feeds, and it runs on Vercel.

![The Teams page, showing each team's record, seed, scoring averages, and last 10 games by conference and division.](docs/teams.png)

## Features

- **Search:** Press **Ctrl K** (or **Cmd K**) to find players, teams, and recent games.
- **Players:** See a player's profile, per-game averages, latest game, awards, career history, and 2-point and 3-point shooting.
- **Teams:** Compare standings by conference and division, then open a team for its roster, player stats, and games.
- **Schedule:** Browse playoff and recent regular season results, and click a finished game for its box score.
- **Bracket:** Follow every playoff series from the first round to the champion. Until the new playoffs start, it shows last season's.
- **Stats leaders:** See the top 10 in points, rebounds, assists, steals, blocks, and 3-pointers.
- **Favorites:** Star players to save them in your browser.
- **Game predictor:** Pick two teams and adjust how much each factor counts.

## Run it locally

You need [Node.js](https://nodejs.org/) 20 or later, [Python](https://www.python.org/) 3.10 or later, and an internet connection. You don't need an API key.

**1. Download the project and install its dependencies**

```sh
git clone https://github.com/SairamK12/NBAStatsTracker.git
cd NBAStatsTracker
npm ci
python -m pip install -r requirements.txt
```

**2. Start the backend**

```sh
python backend/server.py
```

**3. Start the frontend in a second terminal**

```sh
npm run dev
```

Open http://localhost:5173. The backend keeps the results in memory for a while.

## Deploy

The app is set up for [Vercel](https://vercel.com/) in `vercel.json`. To publish your changes, run this in the project folder:

```sh
npx vercel deploy --prod
```

## Good to know

- **The data feed is unofficial.** ESPN doesn't document these feeds, so they could change without notice.
- **Search covers current rosters only.** Retired players and free agents don't appear.
- **Some stats aren't available from ESPN.** Player pages don't show career highs, All-Star selections, championships, or shooting by zone.
- **The season updates itself.** The app switches to the new season each October.

## Tech

| Part | Built with |
| --- | --- |
| Frontend | React, React Router, Vite, Tailwind CSS, Recharts |
| Backend | Python, Flask, ESPN data feeds |
| Hosting | Vercel |

## Project structure

| Path | What it contains |
| --- | --- |
| `src/components/` | Pages and interface components |
| `src/api.js` | Requests from the frontend to the backend |
| `src/predictor.js` | Game prediction formula and factor weights |
| `backend/server.py` | API routes, ESPN requests, and caching |
| `api/index.py` | Runs the backend on Vercel |
| `vercel.json` | Vercel build and routing settings |

This project isn't affiliated with the NBA or ESPN.
