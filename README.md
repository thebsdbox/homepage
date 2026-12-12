# LCARS daily briefing

A static dashboard for Hacker News and BBC top stories, recent public GitHub
activity from `thebsdbox`, and a three-day Celsius forecast including today.
Search for a city and select a result to set or change the forecast. The browser
sends searches and forecast coordinates to Open-Meteo and stores the selected
city and latest weather locally, not in the published site.

## Preview

With Node.js 24.2+ and Python 3, run:

```sh
npm ci
npm test
npm run feeds
python3 -m http.server 8000 --directory site
```

Open http://localhost:8000. Run `npm run feeds` again to refresh the local
snapshot. No API keys are required.

## Publish

In **Settings → Pages**, select **GitHub Actions** as the source. Push to
`main` or run **Publish briefing** manually from Actions. The workflow also
runs at minutes 12 and 42 of each hour (scheduled runs may be delayed).
Only `site/` is published. The open page checks for updates every 30 minutes.

If a feed fails, the collector reuses that source from the previous published
`feeds.json` when available. Failed refreshes and data over an hour old are
marked stale. A source without a previous result shows as unavailable.