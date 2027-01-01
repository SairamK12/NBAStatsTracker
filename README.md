# NBA Stats Tracker ([live site](https://basketball-stats-tracker-opal.vercel.app))

Explore the current NBA season: look up players and teams, check the standings and playoff bracket, and see who leads the league. The app calls itself **HoopIndex**. It has a React frontend and a Python backend that gets its stats from ESPN's public data feeds, and it runs on Vercel.

![The Teams page, showing each team's record, seed, scoring averages, and last 10 games by conference and division.](docs/teams.png)

## Features

- **Home:** Start with four featured games and who led each in points, rebounds, assists, and steals, then see the season leaders and the next games.
- **Search:** Press **Ctrl K** (or **Cmd K**) to find players, teams, and recent games.
- **Top players:** Browse the 20 most productive players, and hover over a card for their season averages.
- **Players:** See a player's profile, per-game averages, latest game, awards, career history, and 2-point and 3-point shooting.
- **Teams:** Compare standings by conference and division, then open a team for its roster, player stats, and games.
- **Schedule:** Browse playoff and recent regular season results, or pick a team for its full schedule. Click a finished game for its box score.
- **Bracket:** Follow every playoff series from the first round to the champion. Until the new playoffs start, it shows last season's.
- **Stats leaders:** See the top 10 in points, rebounds, assists, steals, blocks, and 3-pointers.
- **Favorites:** Star players to save them in your browser.
- **Award odds:** See who's favored for MVP, Defensive Player, Rookie, Sixth Man, Most Improved, Coach of the Year and Finals MVP, plus an unofficial Offensive Player award. Adjust what matters, look back at every past winner, and save your own ballot in your browser.
- **Game predictor:** Get win chances for upcoming games, or compare any two teams in a single game or best-of-7. Sit players out to see the effect, and check every team's title odds.
- **Playoff simulator:** Play out today's standings in separate East and West brackets, with the play-in included. Sim one game, one series, a round, or the whole playoffs to see who wins the Finals.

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
- **Award odds are estimates.** The models learned from NBA.com game logs and past winners. They can't see storylines or how voters feel, and Offensive Player of the Year is a HoopIndex formula, not an NBA award.
- **The season updates itself.** The app switches to the new season each October.

## Update the prediction models

Run this once a season, after the awards and Finals are over. It downloads NBA history to your computer (NBA.com blocks most cloud hosts), retrains the models, and rewrites `backend/data/`:

```sh
python -m pip install -r scripts/requirements.txt
python scripts/fetch_history.py
python scripts/train_models.py
```

Before you retrain, add that season's NBA Cup finalists to `CUP_FINALISTS` in `scripts/train_models.py`.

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
| `src/predictor.js` | Game and series prediction maths |
| `src/playoffs.js` | Playoff bracket and series simulator |
| `src/awardOdds.js` | Turns candidate scores and sliders into award odds |
| `backend/server.py` | API routes, ESPN requests, and caching |
| `backend/predictions.py` | Live award odds, upcoming games, and title odds |
| `backend/award_model.py` | Award features shared by the live site and training |
| `backend/data/` | Trained models and past award winners |
| `scripts/` | Downloads NBA history and trains the models |
| `api/index.py` | Runs the backend on Vercel |
| `vercel.json` | Vercel build and routing settings |

This project isn't affiliated with the NBA or ESPN.
