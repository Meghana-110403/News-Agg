# PULSE

A news reader with categories, countries, search and bookmarks. Plain HTML, CSS and JavaScript, plus one Vercel function (`api/news.js`) that calls [GNews](https://gnews.io/) and keeps the API key off the page.

## Run locally

1. Copy `.env.example` to `.env.local` and paste in your GNews API key.
2. Run `npx vercel dev` and open the address it prints.

A plain static server, such as Live Server, shows the page but can't load news.

## Deploy

1. Import this repository at [vercel.com/new](https://vercel.com/new). Leave the framework preset as "Other"; there is no build step.
2. Add an environment variable named `GNEWS_API_KEY` with your key.
3. Deploy. If you change the key later, redeploy to apply it.

Results are cached for 10 minutes and shared between visitors to save API requests.
