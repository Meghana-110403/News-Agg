/* ============================================================
   PULSE — News Aggregator  |  script.js

   News comes from /api/news (see api/news.js), which calls GNews
   with a key kept on the server. Never put the key in this file.
   ============================================================ */

// ---- State ----
let currentCategory = 'general';
let currentCountry  = 'us';
let currentSearch   = '';
let allArticles     = [];
let bookmarks       = loadBookmarks();
let currentArticle  = null;
let activeRequest   = null;
let lastFocused     = null;

const CACHE_TTL = 10 * 60 * 1000; // reuse results for 10 minutes to save API requests

// ---- DOM ----
const newsGrid        = document.getElementById('newsGrid');
const loadingState    = document.getElementById('loadingState');
const errorState      = document.getElementById('errorState');
const emptyState      = document.getElementById('emptyState');
const sectionTitle    = document.getElementById('sectionTitle');
const articleCount    = document.getElementById('articleCount');
const searchForm      = document.getElementById('searchForm');
const searchInput     = document.getElementById('searchInput');
const clearSearch     = document.getElementById('clearSearch');
const categoryPills   = document.getElementById('categoryPills');
const countrySelect   = document.getElementById('countrySelect');
const bookmarkToggle  = document.getElementById('bookmarkToggle');
const bookmarksPanel  = document.getElementById('bookmarksPanel');
const bookmarksList   = document.getElementById('bookmarksList');
const bookmarkCount   = document.getElementById('bookmarkCount');
const clearAllBmBtn   = document.getElementById('clearAllBookmarks');
const refreshBtn      = document.getElementById('refreshBtn');
const retryBtn        = document.getElementById('retryBtn');
const modalOverlay    = document.getElementById('modalOverlay');
const articleModal    = document.getElementById('articleModal');
const modalClose      = document.getElementById('modalClose');
const modalTitle      = document.getElementById('modalTitle');
const modalSource     = document.getElementById('modalSource');
const modalMeta       = document.getElementById('modalMeta');
const modalImage      = document.getElementById('modalImage');
const modalDescription= document.getElementById('modalDescription');
const modalReadFull   = document.getElementById('modalReadFull');
const modalBookmarkBtn= document.getElementById('modalBookmarkBtn');
const modalBookmarkLabel = document.getElementById('modalBookmarkLabel');
const toast           = document.getElementById('toast');
const errorText       = document.getElementById('errorText');
const updatedAt       = document.getElementById('updatedAt');
const srStatus        = document.getElementById('srStatus');

// ---- Category labels ----
const categoryLabels = {
    general: 'Top Headlines',
    technology: 'Technology',
    business: 'Business',
    science: 'Science',
    health: 'Health',
    sports: 'Sports',
    entertainment: 'Entertainment'
};

// ---- Icons (symbols are defined at the top of index.html) ----
function icon(name, size) {
    return `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// ============================================================
// FETCH
// ============================================================
async function fetchNews({ force = false } = {}) {
    // Cancel any older request so it can't overwrite this one
    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;

    sectionTitle.textContent = currentSearch
        ? `Results for "${currentSearch}"`
        : categoryLabels[currentCategory] || 'Top Headlines';

    const cacheKey = `pulse_cache:${currentCountry}:${currentSearch ? 'q:' + currentSearch.toLowerCase() : currentCategory}`;
    const cached = force ? null : readCache(cacheKey);
    if (cached) {
        allArticles = cached.articles;
        showUpdatedAt(cached.time);
        renderNews(allArticles);
        return;
    }

    showLoading();

    try {
        const params = new URLSearchParams({ country: currentCountry });
        if (currentSearch) params.set('q', currentSearch);
        else params.set('category', currentCategory);

        const res = await fetch(`/api/news?${params}`, { signal: controller.signal });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.errors?.[0] || `HTTP ${res.status}`);
        }

        const data = await res.json();
        allArticles = data.articles || [];
        writeCache(cacheKey, allArticles, data.fetchedAt);
        showUpdatedAt(data.fetchedAt);
        renderNews(allArticles);

    } catch (err) {
        if (controller.signal.aborted) return; // replaced by a newer request
        showError(err.message);
    }
}

function readCache(key) {
    try {
        const entry = JSON.parse(sessionStorage.getItem(key));
        return entry && Date.now() - entry.time < CACHE_TTL ? entry : null;
    } catch { return null; }
}

function writeCache(key, articles, time) {
    try {
        sessionStorage.setItem(key, JSON.stringify({ time, articles }));
    } catch { /* storage full or blocked: carry on without a cache */ }
}

// ============================================================
// RENDER
// ============================================================
function renderNews(articles) {
    hideAll();
    newsGrid.innerHTML = '';

    if (!articles || articles.length === 0) {
        emptyState.classList.remove('hidden');
        announce('No articles found');
        return;
    }

    articleCount.textContent = `${articles.length} article${articles.length !== 1 ? 's' : ''}`;
    announce(`${sectionTitle.textContent}: ${articleCount.textContent}`);

    newsGrid.classList.remove('hidden');

    articles.forEach((article, index) => {
        const isFeatured = index === 0 && !currentSearch;
        const card = createCard(article, isFeatured, index);
        newsGrid.appendChild(card);
    });
}

function createCard(article, featured = false, index = 0) {
    const card = document.createElement('div');
    card.className = `news-card${featured ? ' featured' : ''}`;
    card.style.animationDelay = `${Math.min(index * 0.05, 0.4)}s`;

    const timeAgo = formatTimeAgo(article.publishedAt);
    const sourceName = article.source?.name || 'Unknown';
    // Search looks across all news, so its results aren't tied to a category
    const category = currentSearch ? 'general' : currentCategory;
    const placeholder = `<div class="no-image-placeholder">${icon(category, 44)}</div>`;
    card.dataset.category = category;

    card.innerHTML = `
        <div class="card-image-wrap">
            ${article.image ? `<img src="${escapeHtml(article.image)}" alt="" loading="lazy">` : placeholder}
            <span class="card-category-badge">${category === 'general' ? 'News' : categoryLabels[category]}</span>
            <button class="card-bookmark-btn" data-url="${escapeHtml(article.url)}" aria-label="Bookmark: ${escapeHtml(article.title || 'article')}">
                ${icon('bookmark', 15)}
            </button>
        </div>
        <div class="card-body">
            <div class="card-source-row">
                <span class="card-source">${escapeHtml(sourceName)}</span>
                <span class="card-time">${timeAgo}</span>
            </div>
            <h3 class="card-title"><a class="card-link" href="${escapeHtml(safeUrl(article.url))}">${escapeHtml(article.title || 'No title')}</a></h3>
            <p class="card-desc">${escapeHtml(article.description || '')}</p>
        </div>
    `;

    // Swap a broken image for the category icon
    card.querySelector('img')?.addEventListener('error', (e) => { e.target.outerHTML = placeholder; });

    // The link's click area covers the whole card (see .card-link::after)
    bindArticleLink(card.querySelector('.card-link'), article);

    const btn = card.querySelector('.card-bookmark-btn');
    setBookmarkButton(btn, isArticleBookmarked(article.url));
    btn.addEventListener('click', () => toggleBookmark(article));

    return card;
}

// Plain click opens the preview; Ctrl/Cmd/Shift-click opens the article itself
function bindArticleLink(link, article) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        openModal(article);
    });
}

function setBookmarkButton(btn, bookmarked) {
    btn.classList.toggle('bookmarked', bookmarked);
    btn.setAttribute('aria-pressed', bookmarked);
}

// Update every visible bookmark button without re-rendering the cards
function syncBookmarkButtons() {
    newsGrid.querySelectorAll('.card-bookmark-btn').forEach(btn => {
        setBookmarkButton(btn, isArticleBookmarked(btn.dataset.url));
    });
    if (currentArticle) {
        const bookmarked = isArticleBookmarked(currentArticle.url);
        setBookmarkButton(modalBookmarkBtn, bookmarked);
        modalBookmarkLabel.textContent = bookmarked ? 'Bookmarked' : 'Bookmark';
    }
}

// ============================================================
// MODAL
// ============================================================
function openModal(article) {
    currentArticle = article;
    lastFocused = document.activeElement;

    modalSource.textContent = article.source?.name || 'Unknown Source';
    modalTitle.textContent = article.title || '';
    modalMeta.textContent = `${formatDate(article.publishedAt)}`;
    modalDescription.textContent = article.description || article.content || 'No description available.';
    modalReadFull.href = safeUrl(article.url);

    if (article.image) {
        modalImage.src = article.image;
        modalImage.style.display = '';
    } else {
        modalImage.style.display = 'none';
    }

    syncBookmarkButtons();

    modalOverlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    articleModal.scrollTop = 0;
    modalClose.focus();
}

function closeModal() {
    if (!currentArticle) return;
    modalOverlay.classList.add('hidden');
    document.body.style.overflow = '';
    currentArticle = null;
    // Return to where the reader was; that item may be gone if they removed a bookmark
    (lastFocused?.isConnected ? lastFocused : bookmarkToggle).focus();
}

modalClose.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });
document.addEventListener('keydown', (e) => {
    if (!currentArticle) return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'Tab') {
        // Keep keyboard focus inside the dialog
        const items = [...articleModal.querySelectorAll('button, a[href]')];
        const first = items[0], last = items[items.length - 1];
        const inside = articleModal.contains(document.activeElement);
        if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
    }
});

modalBookmarkBtn.addEventListener('click', () => {
    if (currentArticle) toggleBookmark(currentArticle);
});

// ============================================================
// BOOKMARKS
// ============================================================
function loadBookmarks() {
    try {
        return JSON.parse(localStorage.getItem('pulse_bookmarks') || '[]');
    } catch { return []; }
}

function saveBookmarks() {
    localStorage.setItem('pulse_bookmarks', JSON.stringify(bookmarks));
    bookmarkCount.textContent = bookmarks.length;
    renderBookmarks();
    syncBookmarkButtons();
}

function isArticleBookmarked(url) {
    return bookmarks.some(b => b.url === url);
}

function toggleBookmark(article) {
    const idx = bookmarks.findIndex(b => b.url === article.url);
    if (idx === -1) {
        bookmarks.unshift(article);
        showToast('Bookmarked');
    } else {
        bookmarks.splice(idx, 1);
        showToast('Removed from bookmarks');
    }
    saveBookmarks();
}

function renderBookmarks() {
    if (bookmarks.length === 0) {
        bookmarksList.innerHTML = '<div class="empty-bookmarks">No bookmarks yet.<br>Click the bookmark icon on any article.</div>';
        return;
    }

    bookmarksList.innerHTML = '';
    bookmarks.forEach((article, i) => {
        const item = document.createElement('div');
        item.className = 'bookmark-item';
        item.innerHTML = `
            ${article.image ? `<img class="bm-img" src="${escapeHtml(article.image)}" alt="" onerror="this.style.display='none'">` : ''}
            <div class="bm-text">
                <div class="bm-source">${escapeHtml(article.source?.name || 'Source')}</div>
                <div class="bm-title"><a class="card-link" href="${escapeHtml(safeUrl(article.url))}">${escapeHtml(article.title || 'No title')}</a></div>
            </div>
            <button class="bm-remove" aria-label="Remove bookmark: ${escapeHtml(article.title || 'article')}">${icon('close', 14)}</button>
        `;

        bindArticleLink(item.querySelector('.card-link'), article);

        item.querySelector('.bm-remove').addEventListener('click', () => {
            bookmarks.splice(i, 1);
            saveBookmarks();
            showToast('Removed from bookmarks');
            // Keep keyboard focus in the list after this row disappears
            const rest = bookmarksList.querySelectorAll('.bm-remove');
            (rest[Math.min(i, rest.length - 1)] || bookmarkToggle).focus();
        });

        bookmarksList.appendChild(item);
    });
}

bookmarkToggle.addEventListener('click', () => {
    const isOpen = !bookmarksPanel.classList.contains('hidden');
    bookmarksPanel.classList.toggle('hidden', isOpen);
    bookmarkToggle.classList.toggle('active', !isOpen);
    bookmarkToggle.setAttribute('aria-expanded', !isOpen);
});

clearAllBmBtn.addEventListener('click', () => {
    bookmarks = [];
    saveBookmarks();
    showToast('All bookmarks cleared');
});

// ============================================================
// FILTERS & SEARCH
// ============================================================
categoryPills.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    categoryPills.querySelectorAll('.pill').forEach(p => {
        p.classList.toggle('active', p === pill);
        p.setAttribute('aria-pressed', p === pill);
    });
    pill.scrollIntoView({ block: 'nearest', inline: 'center' });
    currentCategory = pill.dataset.category;
    currentSearch = '';
    searchInput.value = '';
    clearSearch.classList.add('hidden');
    fetchNews();
});

countrySelect.addEventListener('change', () => {
    currentCountry = countrySelect.value;
    fetchNews();
});

searchInput.addEventListener('input', () => {
    clearSearch.classList.toggle('hidden', searchInput.value.trim().length === 0);
});

// Search on Enter (or the search button) rather than on every pause in typing
searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = searchInput.value.trim();
    if (val.length === 1) {
        showToast('Type at least 2 characters to search');
        return;
    }
    if (!val && !currentSearch) return;
    currentSearch = val;
    fetchNews();
});

clearSearch.addEventListener('click', () => {
    const wasSearching = currentSearch !== '';
    searchInput.value = '';
    currentSearch = '';
    clearSearch.classList.add('hidden');
    searchInput.focus();
    if (wasSearching) fetchNews();
});

refreshBtn.addEventListener('click', () => {
    refreshBtn.classList.add('spinning');
    fetchNews({ force: true }).finally(() => {
        setTimeout(() => refreshBtn.classList.remove('spinning'), 600);
    });
});

retryBtn.addEventListener('click', () => fetchNews());

// ============================================================
// UI HELPERS
// ============================================================
function showLoading() {
    newsGrid.classList.add('hidden');
    loadingState.classList.remove('hidden');
    errorState.classList.add('hidden');
    emptyState.classList.add('hidden');
    articleCount.textContent = '';
}

function hideAll() {
    loadingState.classList.add('hidden');
    errorState.classList.add('hidden');
    emptyState.classList.add('hidden');
}

function showError(msg) {
    hideAll();
    newsGrid.classList.add('hidden');
    errorState.classList.remove('hidden');
    errorText.textContent = msg || 'Unable to load news. Please try again.';
    announce(`Couldn't fetch news. ${errorText.textContent}`);
}

// When the articles on screen were fetched (not when they were published)
function showUpdatedAt(time) {
    updatedAt.textContent = `Updated at ${new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

function announce(message) {
    srStatus.textContent = message;
}

let toastTimer;
function showToast(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    announce(message);
    toast.classList.remove('hidden', 'hide');
    toast.classList.add('show');
    toastTimer = setTimeout(() => {
        toast.classList.remove('show');
        toast.classList.add('hide');
        setTimeout(() => toast.classList.add('hidden'), 320);
    }, 2500);
}

// ============================================================
// UTILS
// ============================================================
function formatTimeAgo(dateStr) {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins  = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days  = Math.floor(diff / 86400000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Only allow web links from the news feed
function safeUrl(url) {
    return /^https?:\/\//i.test(url || '') ? url : '#';
}

// ============================================================
// INIT
// ============================================================
bookmarkCount.textContent = bookmarks.length;
renderBookmarks();
fetchNews();
