// Vercel function: GET /api/news?category=technology&country=us
//                  GET /api/news?q=climate&country=us
// Calls GNews with the key from the GNEWS_API_KEY environment variable,
// so the key never reaches the browser.

const CATEGORIES = ['general', 'technology', 'business', 'science', 'health', 'sports', 'entertainment'];
const COUNTRIES = ['us', 'gb', 'in', 'au', 'ca', 'de', 'fr', 'jp'];
const CACHE_SECONDS = 600; // visitors share each result for 10 minutes to save API requests

module.exports = async function handler(req, res) {
    const fail = (status, message) => {
        res.setHeader('Cache-Control', 'no-store');
        res.status(status).json({ errors: [message] });
    };

    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return fail(405, 'Method not allowed.');
    }

    const { q, category = 'general', country = 'us', ...extra } = req.query;

    // Unknown parameters are refused because each new URL would skip the shared cache
    if (Object.keys(extra).length) return fail(400, 'Unknown parameter.');
    if (!COUNTRIES.includes(country)) return fail(400, 'Unknown country.');
    if (!CATEGORIES.includes(category)) return fail(400, 'Unknown category.');
    if (q !== undefined && (typeof q !== 'string' || q.trim().length < 2 || q.length > 200)) {
        return fail(400, 'Search must be 2 to 200 characters.');
    }

    const apikey = process.env.GNEWS_API_KEY;
    if (!apikey) {
        console.error('GNEWS_API_KEY is not set');
        return fail(500, 'The news service is not configured yet.');
    }

    const params = new URLSearchParams({ lang: 'en', country, max: '10', apikey });
    if (q) params.set('q', q.trim());
    else params.set('category', category);

    try {
        const upstream = await fetch(`https://gnews.io/api/v4/${q ? 'search' : 'top-headlines'}?${params}`, {
            signal: AbortSignal.timeout(8000)
        });

        if (!upstream.ok) {
            console.error(`GNews returned HTTP ${upstream.status}`);
            if (upstream.status === 400) return fail(400, "That search didn't work. Try simpler words.");
            if (upstream.status === 403) return fail(503, 'The daily news limit has been reached. Please try again tomorrow.');
            if (upstream.status === 429) return fail(503, 'Too many requests at once. Please try again in a moment.');
            return fail(502, 'The news service is unavailable. Please try again later.');
        }

        const data = await upstream.json();
        res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${CACHE_SECONDS}`);
        return res.status(200).json({ articles: data.articles || [], fetchedAt: Date.now() });
    } catch (err) {
        console.error(`GNews request failed: ${err.name}`);
        return fail(502, 'The news service is unavailable. Please try again later.');
    }
};
