# PULSE

A clean, dark news reader for browsing and searching headlines from eight countries.

**Live site: [news-agg-plum.vercel.app](https://news-agg-plum.vercel.app)**

## Features

- **Browse** top headlines or six categories: technology, business, science, health, sports and entertainment
- **Choose a country:** United States, United Kingdom, India, Australia, Canada, Germany, France or Japan
- **Search** English-language headlines
- **Preview** an article before opening it at its source
- **Bookmark** articles, saved in your browser
- **Use it anywhere:** works on phones and desktops, with keyboard and screen reader support

Articles come from the GNews free plan, so they appear about 12 hours after publication.

## Built with

- HTML, CSS and JavaScript, with no framework or build step
- A [Vercel](https://vercel.com/) function that fetches the news
- The [GNews API](https://gnews.io/)

## How it works

The page asks `api/news.js` for articles. That function calls GNews using a key stored on the server, so the key never reaches the browser. Results are cached for 10 minutes and shared between visitors to save API requests.

| File | Purpose |
|---|---|
| `index.html` | Page structure and icons |
| `style.css` | Colors, layout and responsive styles |
| `script.js` | News, search, bookmarks and article preview |
| `api/news.js` | Server function that calls GNews |

## Run locally

You need [Node.js](https://nodejs.org/), a Vercel account and a free [GNews API key](https://gnews.io/).

1. Copy `.env.example` to `.env.local` and paste in your key.
2. Run `npx vercel dev` and open the address it prints.

A plain static server, such as Live Server, shows the page but can't load news.

## Deploy your own

1. Import this repository at [vercel.com/new](https://vercel.com/new) and leave the framework preset as "Other".
2. Add an environment variable named `GNEWS_API_KEY` with your key.
3. Deploy. If you change the key later, redeploy to apply it.
