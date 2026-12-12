const refresh = 30 * 60 * 1000;
const clock = document.querySelector('#clock');
function tick() {
  clock.textContent = new Date().toLocaleTimeString('en-GB');
}
tick();
setInterval(tick, 1000);

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function json(url) {
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function status(data) {
  const updated = new Date(data.updated);
  const stale = data.stale || Date.now() - updated > 2 * refresh;
  return `${stale ? 'Stale · ' : ''}Updated ${updated.toLocaleString()}`;
}

let snapshot = {};
async function loadFeeds() {
  let offline = false;
  try {
    snapshot = await json('./feeds.json');
  } catch (error) {
    console.error('Feed refresh failed', error);
    offline = true;
  }
  for (const key of ['hn', 'bbc', 'github']) {
    const panel = document.getElementById(key);
    const feed = snapshot[key];
    const message = panel.querySelector('p');
    const list = panel.querySelector('ol');
    list.replaceChildren();
    if (!feed?.items) {
      message.textContent = 'Feed unavailable. Retrying on the next update.';
      continue;
    }
    message.textContent = status({ ...feed, stale: offline || feed.stale });
    if (!feed.items.length) message.append(' · No recent activity');
    for (const { title, url, detail } of feed.items) {
      const link = element('a', title);
      link.href = url;
      if (!['https:', 'http:'].includes(link.protocol)) continue;
      if (detail) link.append(element('small', detail));
      const row = document.createElement('li');
      row.append(link);
      list.append(row);
    }
  }
}

const form = document.querySelector('form');
const results = document.querySelector('#results');
const conditions = document.querySelector('#conditions');
const weatherStatus = document.querySelector('#weather-status');
const storageKey = 'lcars.weather';
let weather;
try {
  weather = JSON.parse(localStorage.getItem(storageKey));
} catch (error) {
  console.warn('Cannot restore weather', error);
}

function describe(code) {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorms';
}

function showWeather({ city, forecast }) {
  conditions.replaceChildren(element('strong', city.label));
  if (!forecast) return;
  const { current, daily } = forecast;
  conditions.append(element('b', `${Math.round(current.temperature_2m)}°C · ${describe(current.weather_code)}`));
  daily.time.forEach((date, i) => {
    const day = document.createElement('div');
    day.className = 'day';
    const weekday = new Date(`${date}T12:00`).toLocaleDateString('en', { weekday: 'short' });
    day.append(element('strong', weekday), element('span', describe(daily.weather_code[i])),
      element('span', `${Math.round(daily.temperature_2m_max[i])}° / ${Math.round(daily.temperature_2m_min[i])}°`));
    conditions.append(day);
  });
}

function remember() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(weather));
  } catch (error) {
    console.warn('Cannot save weather', error);
    weatherStatus.append(' · Browser storage unavailable');
  }
}

async function loadWeather() {
  if (!weather) return;
  const selected = weather;
  showWeather(selected);
  weatherStatus.textContent = selected.forecast ? status(selected) : 'Loading weather…';
  const { city } = selected;
  const params = new URLSearchParams({
    latitude: city.latitude, longitude: city.longitude, timezone: 'auto',
    current: 'temperature_2m,weather_code', forecast_days: 3,
    daily: 'weather_code,temperature_2m_max,temperature_2m_min'
  });
  try {
    const forecast = await json(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (selected !== weather) return;
    showWeather({ city, forecast });
    weather = { city, forecast, updated: new Date().toISOString() };
    weatherStatus.textContent = status(weather);
    remember();
  } catch (error) {
    if (selected !== weather) return;
    console.error('Weather refresh failed', error);
    showWeather(selected);
    weatherStatus.textContent = selected.forecast ? status({ ...selected, stale: true }) : 'Weather unavailable. Retrying on the next update.';
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const name = form.querySelector('input').value.trim();
  const submit = form.querySelector('button');
  submit.disabled = true;
  results.textContent = 'Searching…';
  try {
    const params = new URLSearchParams({ name, count: 5 });
    const data = await json(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    results.textContent = data.results?.length ? '' : 'No matching cities.';
    for (const { name, admin1, country, latitude, longitude } of data.results ?? []) {
      const label = [name, admin1, country].filter(Boolean).join(', ');
      const button = element('button', label);
      button.onclick = () => {
        weather = { city: { label, latitude, longitude } };
        results.replaceChildren();
        form.reset();
        submit.focus();
        remember();
        loadWeather();
      };
      results.append(button);
    }
  } catch (error) {
    console.error('City search failed', error);
    results.textContent = 'City search unavailable. Try again.';
  } finally {
    submit.disabled = false;
  }
});

loadWeather();
loadFeeds();
setInterval(loadWeather, refresh);
setInterval(loadFeeds, refresh);
