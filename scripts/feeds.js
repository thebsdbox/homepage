import { readFile, writeFile } from 'node:fs/promises';
import { XMLParser } from 'fast-xml-parser';

const output = new URL('../site/feeds.json', import.meta.url);
const hn = 'https://hacker-news.firebaseio.com/v0';

async function request(url, format = 'json') {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response[format]();
}

function item(title, url, detail = '') {
  if (typeof title !== 'string' || !title.trim() || !/^https?:$/.test(new URL(url).protocol)) {
    throw new Error('Invalid feed item');
  }
  return { title, url, detail };
}

export function parseBBC(xml) {
  const items = new XMLParser({ parseTagValue: false }).parse(xml).rss?.channel?.item;
  if (!items?.length) throw new Error('Missing BBC headlines');
  return items.slice(0, 10).map(({ title, link }) => item(title, link));
}

async function stories() {
  const ids = await request(`${hn}/topstories.json`);
  if (!Array.isArray(ids) || !ids.length) throw new Error('Missing top stories');
  return Promise.all(ids.slice(0, 10).map(async id => {
    const story = await request(`${hn}/item/${id}.json`);
    const discussion = `https://news.ycombinator.com/item?id=${id}`;
    return item(story.title, story.url || discussion, `${story.score} pts · ${story.descendants ?? 0} comments`);
  }));
}

async function activity() {
  const events = await request('https://api.github.com/users/thebsdbox/events/public');
  if (!Array.isArray(events)) throw new Error('Invalid GitHub events');
  return events.slice(0, 6).map(({ repo, type, payload, created_at }) => {
    const action = type.replace(/Event$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
    const ref = payload.ref?.replace(/^refs\/(heads|tags)\//, '');
    const description = [action, payload.ref_type, ref || payload.action].filter(Boolean).join(' ');
    const target = payload.pull_request ?? payload.issue ?? payload.release;
    return item(repo.name, target?.html_url ?? `https://github.com/${repo.name}`,
      `${description} · ${new Date(created_at).toISOString().slice(0, 10)}`);
  });
}

const sources = {
  hn: stories,
  bbc: async () => parseBBC(await request('https://feeds.bbci.co.uk/news/rss.xml', 'text')),
  github: activity
};

export async function collect(previous, loaders = sources) {
  const feeds = {};
  await Promise.all(Object.entries(loaders).map(async ([key, load]) => {
    try {
      feeds[key] = { items: await load(), updated: new Date().toISOString() };
    } catch (error) {
      console.error(`::warning::${key} refresh failed: ${error.message}`);
      feeds[key] = { ...previous[key], stale: true };
    }
  }));
  return feeds;
}

if (import.meta.main) {
  let previous = {};
  try {
    previous = process.env.SNAPSHOT_URL
      ? await request(process.env.SNAPSHOT_URL)
      : JSON.parse(await readFile(output, 'utf8'));
  } catch (error) {
    console.warn('No previous snapshot:', error.message);
  }
  const feeds = await collect(previous);
  await writeFile(output, JSON.stringify(feeds));
}
