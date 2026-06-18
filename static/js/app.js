// Global State
let allUpdates = [];
let filteredUpdates = [];
let selectedUpdates = new Set();
let currentFilterCategory = 'all';
let currentSortOrder = 'newest';
let currentSearchTerm = '';

// DOM Elements
const btnRefresh = document.getElementById('btn-refresh');
const spinner = document.getElementById('spinner');
const syncStatusText = document.getElementById('sync-status-text');
const syncStatusIndicator = document.querySelector('.status-indicator');

const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statAnnouncements = document.getElementById('stat-announcements');
const statIssues = document.getElementById('stat-issues');

const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');
const categoryFilter = document.getElementById('category-filter');
const sortFilter = document.getElementById('sort-filter');

const feedGrid = document.getElementById('feed-grid');
const loadingContainer = document.getElementById('loading-container');
const errorContainer = document.getElementById('error-container');
const errorMessage = document.getElementById('error-message');
const emptyContainer = document.getElementById('empty-container');
const btnErrorRetry = document.getElementById('btn-error-retry');
const btnClearFilters = document.getElementById('btn-clear-filters');

// Floating Action Bar (Multi-select)
const floatingActions = document.getElementById('floating-actions');
const selectedCountEl = document.getElementById('selected-count');
const btnClearSelection = document.getElementById('btn-clear-selection');
const btnTweetSelected = document.getElementById('btn-tweet-selected');

// Tweet Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCount = document.getElementById('char-count');
const charProgress = document.getElementById('char-progress');
const mockTweetText = document.getElementById('mock-tweet-text');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnCancelTweet = document.getElementById('btn-cancel-tweet');
const btnPostTweet = document.getElementById('btn-post-tweet');
const tagPills = document.querySelectorAll('.tag-pill');

// Toast Container
const toastContainer = document.getElementById('toast-container');

// Core Docs Link
const BQ_DOCS_URL = "https://cloud.google.com/bigquery/docs/release-notes";

/* ==========================================
   INITIALIZATION & EVENT LISTENERS
   ========================================== */
document.addEventListener('DOMContentLoaded', () => {
    // Load initial data
    loadReleaseNotes(false);
    
    // Refresh button
    btnRefresh.addEventListener('click', () => loadReleaseNotes(true));
    btnErrorRetry.addEventListener('click', () => loadReleaseNotes(true));
    
    // Search input
    searchInput.addEventListener('input', handleSearchInput);
    searchClear.addEventListener('click', clearSearch);
    
    // Filters and Sorting
    categoryFilter.addEventListener('change', handleCategoryFilterChange);
    sortFilter.addEventListener('change', handleSortFilterChange);
    btnClearFilters.addEventListener('click', clearAllFilters);
    
    // Dashboard Stats click to filter
    document.querySelectorAll('.stat-card').forEach(card => {
        card.addEventListener('click', () => {
            const filterVal = card.getAttribute('data-filter');
            
            // Toggle active styling
            document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            
            // Update dropdown filter and trigger change
            categoryFilter.value = filterVal;
            handleCategoryFilterChange();
        });
    });
    
    // Multi-select actions
    btnClearSelection.addEventListener('click', clearSelection);
    btnTweetSelected.addEventListener('click', openMultiTweetComposer);
    
    // Modal controls
    btnCloseModal.addEventListener('click', closeComposerModal);
    btnCancelTweet.addEventListener('click', closeComposerModal);
    tweetTextarea.addEventListener('input', handleTweetTextareaInput);
    btnPostTweet.addEventListener('click', postTweetToTwitter);
    
    // Hashtag shortcuts
    tagPills.forEach(pill => {
        pill.addEventListener('click', () => {
            const tag = pill.getAttribute('data-tag');
            insertHashtag(tag);
        });
    });
    
    // Setup outside click to close modal
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeComposerModal();
        }
    });
});

/* ==========================================
   DATA FETCHING & PARSING
   ========================================== */
async function loadReleaseNotes(forceRefresh = false) {
    showLoadingState();
    
    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Server returned status ${response.status}`);
        }
        
        const result = await response.json();
        
        if (!result.success) {
            throw new Error(result.error || "Failed to load release notes");
        }
        
        // Parse raw feed entries into individual update items
        allUpdates = [];
        result.data.forEach(entry => {
            const updatesFromEntry = parseEntryToUpdates(entry);
            allUpdates.push(...updatesFromEntry);
        });
        
        // Update sync status text
        updateSyncStatus(result.last_fetched, result.source);
        
        // Dynamically build category select options
        populateCategoryFilter();
        
        // Update dashboard stats
        updateDashboardStats();
        
        // Render notes
        applyFiltersAndRender();
        
        // Notify user
        if (forceRefresh) {
            showToast("Release notes refreshed successfully!", "success");
        }
        
    } catch (err) {
        console.error(err);
        showErrorState(err.message);
        showToast("Error loading updates: " + err.message, "error");
    } finally {
        hideLoadingState();
    }
}

/**
 * Parses the HTML content string of a single feed entry and splits it 
 * into individual update nodes based on <h3> tags.
 */
function parseEntryToUpdates(entry) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(entry.content, 'text/html');
    const children = Array.from(doc.body.children);
    
    // Extract any hyperlinks to use in tweets later
    const links = Array.from(doc.querySelectorAll('a')).map(a => a.href);
    const primaryLink = links.length > 0 ? links[0] : BQ_DOCS_URL;
    
    // Fallback: If no HTML tags are present or it is empty
    if (children.length === 0) {
        return [{
            id: `${entry.id}_0`,
            entryId: entry.id,
            date: entry.title,
            rawDate: entry.updated,
            type: 'General',
            contentHtml: entry.content,
            contentText: doc.body.textContent ? doc.body.textContent.trim() : '',
            primaryLink: primaryLink
        }];
    }
    
    // Check if there are H3 headers to split by. If not, treat as one block
    const h3Elements = doc.querySelectorAll('h3');
    if (h3Elements.length === 0) {
        return [{
            id: `${entry.id}_0`,
            entryId: entry.id,
            date: entry.title,
            rawDate: entry.updated,
            type: 'Announcement', // default type if not specified
            contentHtml: entry.content,
            contentText: doc.body.textContent ? doc.body.textContent.trim() : '',
            primaryLink: primaryLink
        }];
    }
    
    const updates = [];
    let currentType = 'General';
    let currentElements = [];
    let updateIndex = 0;
    
    children.forEach((child) => {
        if (child.tagName === 'H3') {
            // Save the previous section if we accumulated content
            if (currentElements.length > 0) {
                const tempDiv = document.createElement('div');
                currentElements.forEach(el => tempDiv.appendChild(el.cloneNode(true)));
                
                // Find sublinks
                const subLinks = Array.from(tempDiv.querySelectorAll('a')).map(a => a.href);
                const subPrimaryLink = subLinks.length > 0 ? subLinks[0] : BQ_DOCS_URL;
                
                updates.push({
                    id: `${entry.id}_${updateIndex++}`,
                    entryId: entry.id,
                    date: entry.title,
                    rawDate: entry.updated,
                    type: currentType,
                    contentHtml: tempDiv.innerHTML,
                    contentText: tempDiv.textContent ? tempDiv.textContent.trim() : '',
                    primaryLink: subPrimaryLink
                });
            }
            
            // Start a new section
            currentType = child.textContent.trim();
            currentElements = [];
        } else {
            currentElements.push(child);
        }
    });
    
    // Save final section
    if (currentElements.length > 0) {
        const tempDiv = document.createElement('div');
        currentElements.forEach(el => tempDiv.appendChild(el.cloneNode(true)));
        
        const subLinks = Array.from(tempDiv.querySelectorAll('a')).map(a => a.href);
        const subPrimaryLink = subLinks.length > 0 ? subLinks[0] : BQ_DOCS_URL;
        
        updates.push({
            id: `${entry.id}_${updateIndex++}`,
            entryId: entry.id,
            date: entry.title,
            rawDate: entry.updated,
            type: currentType,
            contentHtml: tempDiv.innerHTML,
            contentText: tempDiv.textContent ? tempDiv.textContent.trim() : '',
            primaryLink: subPrimaryLink
        });
    }
    
    return updates;
}

/* ==========================================
   UI STATE MANAGEMENT (LOADING/ERROR)
   ========================================== */
function showLoadingState() {
    btnRefresh.classList.add('loading');
    btnRefresh.disabled = true;
    syncStatusIndicator.className = "status-indicator loading";
    syncStatusText.textContent = "Fetching release notes...";
    
    feedGrid.style.display = 'none';
    loadingContainer.style.display = 'block';
    errorContainer.style.display = 'none';
    emptyContainer.style.display = 'none';
}

function hideLoadingState() {
    btnRefresh.classList.remove('loading');
    btnRefresh.disabled = false;
    loadingContainer.style.display = 'none';
}

function showErrorState(message) {
    errorContainer.style.display = 'flex';
    errorMessage.textContent = message;
    feedGrid.style.display = 'none';
    
    syncStatusIndicator.className = "status-indicator";
    syncStatusText.textContent = "Fetch failed";
}

function updateSyncStatus(timestamp, source) {
    syncStatusIndicator.className = "status-indicator live";
    const date = new Date(timestamp * 1000);
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    
    let sourceLabel = source === 'cache' ? 'cached' : 'live';
    syncStatusText.textContent = `Synced: ${dateStr} ${timeStr} (${sourceLabel})`;
}

/* ==========================================
   STATS & FILTER DYNAMIC BINDING
   ========================================== */
function populateCategoryFilter() {
    // Collect unique types
    const types = new Set();
    allUpdates.forEach(u => {
        if (u.type) types.add(u.type);
    });
    
    // Clear dynamic options (keep first "All Types" option)
    while (categoryFilter.options.length > 1) {
        categoryFilter.remove(1);
    }
    
    // Sort types alphabetically and append
    Array.from(types).sort().forEach(type => {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = type;
        categoryFilter.appendChild(option);
    });
    
    // Restore select value if it still exists, else reset to all
    if (types.has(currentFilterCategory)) {
        categoryFilter.value = currentFilterCategory;
    } else {
        currentFilterCategory = 'all';
        categoryFilter.value = 'all';
    }
}

function updateDashboardStats() {
    const total = allUpdates.length;
    let features = 0;
    let announcements = 0;
    let issues = 0;
    
    allUpdates.forEach(u => {
        const t = u.type.toLowerCase();
        if (t === 'feature') features++;
        else if (t === 'announcement') announcements++;
        else if (t === 'issue' || t === 'deprecated' || t === 'deprecation') issues++;
    });
    
    statTotal.textContent = total;
    statFeatures.textContent = features;
    statAnnouncements.textContent = announcements;
    statIssues.textContent = issues;
}

/* ==========================================
   SEARCH, SORT, AND FILTER ENGINE
   ========================================== */
function handleSearchInput(e) {
    currentSearchTerm = e.target.value.toLowerCase().trim();
    
    // Show/hide clear search button
    if (currentSearchTerm) {
        searchClear.style.display = 'block';
    } else {
        searchClear.style.display = 'none';
    }
    
    applyFiltersAndRender();
}

function clearSearch() {
    searchInput.value = '';
    currentSearchTerm = '';
    searchClear.style.display = 'none';
    applyFiltersAndRender();
}

function handleCategoryFilterChange() {
    currentFilterCategory = categoryFilter.value;
    
    // Sync active stats card border highlights
    document.querySelectorAll('.stat-card').forEach(card => {
        const filterVal = card.getAttribute('data-filter');
        if (filterVal === currentFilterCategory) {
            card.classList.add('active');
        } else {
            card.classList.remove('active');
        }
    });
    
    applyFiltersAndRender();
}

function handleSortFilterChange() {
    currentSortOrder = sortFilter.value;
    applyFiltersAndRender();
}

function clearAllFilters() {
    searchInput.value = '';
    currentSearchTerm = '';
    searchClear.style.display = 'none';
    
    categoryFilter.value = 'all';
    currentFilterCategory = 'all';
    
    document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active'));
    document.querySelector('.stat-card[data-filter="all"]').classList.add('active');
    
    applyFiltersAndRender();
}

function applyFiltersAndRender() {
    // 1. Filter
    filteredUpdates = allUpdates.filter(update => {
        // Category check
        let matchesCategory = true;
        if (currentFilterCategory !== 'all') {
            if (currentFilterCategory === 'Issue') {
                // Combine Issues and Deprecations
                const t = update.type.toLowerCase();
                matchesCategory = (t === 'issue' || t === 'deprecated' || t === 'deprecation');
            } else {
                matchesCategory = update.type === currentFilterCategory;
            }
        }
        
        // Search term check
        let matchesSearch = true;
        if (currentSearchTerm) {
            const dateStr = update.date.toLowerCase();
            const typeStr = update.type.toLowerCase();
            const contentStr = update.contentText.toLowerCase();
            
            matchesSearch = dateStr.includes(currentSearchTerm) || 
                            typeStr.includes(currentSearchTerm) || 
                            contentStr.includes(currentSearchTerm);
        }
        
        return matchesCategory && matchesSearch;
    });
    
    // 2. Sort
    filteredUpdates.sort((a, b) => {
        const dateA = new Date(a.rawDate);
        const dateB = new Date(b.rawDate);
        
        if (currentSortOrder === 'newest') {
            return dateB - dateA;
        } else {
            return dateA - dateB;
        }
    });
    
    // 3. Render
    renderUpdateCards();
}

/* ==========================================
   RENDER CARDS TO FEED GRID
   ========================================== */
function renderUpdateCards() {
    feedGrid.innerHTML = '';
    
    if (filteredUpdates.length === 0) {
        feedGrid.style.display = 'none';
        emptyContainer.style.display = 'flex';
        return;
    }
    
    emptyContainer.style.display = 'none';
    feedGrid.style.display = 'flex';
    
    filteredUpdates.forEach(update => {
        const card = document.createElement('article');
        const isSelected = selectedUpdates.has(update.id);
        
        card.className = `release-card ${isSelected ? 'selected' : ''}`;
        card.id = `card-${update.id}`;
        
        // Determine type pill class
        const typeLower = update.type.toLowerCase();
        let badgeClass = 'badge-general';
        let badgeIcon = 'info';
        
        if (typeLower === 'feature') {
            badgeClass = 'badge-feature';
            badgeIcon = 'sparkles';
        } else if (typeLower === 'announcement') {
            badgeClass = 'badge-announcement';
            badgeIcon = 'megaphone';
        } else if (typeLower === 'issue') {
            badgeClass = 'badge-issue';
            badgeIcon = 'alert-circle';
        } else if (typeLower === 'changed') {
            badgeClass = 'badge-changed';
            badgeIcon = 'refresh-cw';
        } else if (typeLower === 'deprecated' || typeLower === 'deprecation') {
            badgeClass = 'badge-deprecated';
            badgeIcon = 'trash-2';
        }
        
        card.innerHTML = `
            <div class="release-checkbox-col">
                <label class="checkbox-container">
                    <input type="checkbox" data-id="${update.id}" ${isSelected ? 'checked' : ''}>
                    <span class="checkmark"></span>
                </label>
            </div>
            
            <div class="release-details">
                <div class="release-header">
                    <div class="release-meta">
                        <span class="badge ${badgeClass}">
                            <i data-lucide="${badgeIcon}" class="inline-icon"></i>
                            ${update.type}
                        </span>
                        <span class="release-date">
                            <i data-lucide="calendar"></i>
                            ${update.date}
                        </span>
                    </div>
                    
                    <div class="card-actions">
                        <button class="btn-card-tweet" data-id="${update.id}" title="Draft tweet about this update">
                            <i data-lucide="twitter"></i>
                        </button>
                    </div>
                </div>
                
                <div class="release-body">
                    ${update.contentHtml}
                </div>
            </div>
        `;
        
        // Event Listeners for inside the card
        const checkbox = card.querySelector('input[type="checkbox"]');
        checkbox.addEventListener('change', (e) => toggleUpdateSelection(update.id, e.target.checked));
        
        const btnTweet = card.querySelector('.btn-card-tweet');
        btnTweet.addEventListener('click', () => openSingleTweetComposer(update));
        
        // Apply target="_blank" to all links in body
        card.querySelectorAll('.release-body a').forEach(a => {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener noreferrer');
        });
        
        feedGrid.appendChild(card);
    });
    
    // Trigger Lucide icon parsing for the newly added nodes
    lucide.createIcons();
}

/* ==========================================
   MULTI-SELECT WORKFLOW
   ========================================== */
function toggleUpdateSelection(updateId, isChecked) {
    const card = document.getElementById(`card-${updateId}`);
    
    if (isChecked) {
        selectedUpdates.add(updateId);
        if (card) card.classList.add('selected');
    } else {
        selectedUpdates.delete(updateId);
        if (card) card.classList.remove('selected');
    }
    
    // Sync the checkbox input DOM element status just in case (e.g. if updated programmatically)
    const checkbox = document.querySelector(`.release-card input[data-id="${updateId}"]`);
    if (checkbox) checkbox.checked = isChecked;
    
    updateFloatingActionBar();
}

function updateFloatingActionBar() {
    const count = selectedUpdates.size;
    
    if (count > 0) {
        selectedCountEl.textContent = count;
        floatingActions.classList.add('active');
    } else {
        floatingActions.classList.remove('active');
    }
}

function clearSelection() {
    selectedUpdates.forEach(id => {
        const card = document.getElementById(`card-${id}`);
        if (card) card.classList.remove('selected');
        
        const checkbox = document.querySelector(`.release-card input[data-id="${id}"]`);
        if (checkbox) checkbox.checked = false;
    });
    
    selectedUpdates.clear();
    updateFloatingActionBar();
    showToast("Selection cleared", "info");
}

/* ==========================================
   TWEET COMPOSER & MODAL ACTIONS
   ========================================== */
function openSingleTweetComposer(update) {
    // Auto generate a draft tweet
    const date = update.date;
    const type = update.type.toUpperCase();
    const cleanText = update.contentText;
    
    // Build draft template
    let textHeader = `📢 BigQuery Update - ${date} (${type}):\n\n`;
    let textFooter = `\n\nDetails: ${update.primaryLink}`;
    
    // Calculate max size for details to fit 280 chars
    const availableLength = 280 - textHeader.length - textFooter.length;
    let snippet = cleanText;
    
    if (snippet.length > availableLength) {
        snippet = snippet.substring(0, availableLength - 4) + '...';
    }
    
    const initialText = `${textHeader}${snippet}${textFooter}`;
    
    openComposer(initialText);
}

function openMultiTweetComposer() {
    if (selectedUpdates.size === 0) return;
    
    // Fetch updates that are selected
    const selectedList = [];
    allUpdates.forEach(u => {
        if (selectedUpdates.has(u.id)) {
            selectedList.push(u);
        }
    });
    
    // Sort them chronologically (oldest first or newest first) based on list order
    // Let's sort them newest first
    selectedList.sort((a, b) => new Date(b.rawDate) - new Date(a.rawDate));
    
    // Build draft template
    let header = `📢 Latest BigQuery Releases Summary:\n\n`;
    let footer = `\n\nFull release notes: ${BQ_DOCS_URL}`;
    
    // Formulate bullet points
    let bulletPoints = [];
    selectedList.forEach(u => {
        let snippet = u.contentText;
        if (snippet.length > 50) {
            snippet = snippet.substring(0, 47) + '...';
        }
        bulletPoints.push(`• [${u.type}] ${snippet}`);
    });
    
    let textBody = bulletPoints.join('\n');
    
    // Truncate bullet items if they exceed 280 characters
    let availableLength = 280 - header.length - footer.length;
    
    if (textBody.length > availableLength) {
        // We need to trim bullet points aggressively
        textBody = "";
        for (let i = 0; i < bulletPoints.length; i++) {
            let nextText = textBody + (textBody ? '\n' : '') + bulletPoints[i];
            if (nextText.length > availableLength - 5) {
                textBody += (textBody ? '\n' : '') + '• & more...';
                break;
            }
            textBody = nextText;
        }
    }
    
    const initialText = `${header}${textBody}${footer}`;
    openComposer(initialText);
}

function openComposer(text) {
    tweetTextarea.value = text;
    updateTweetCharacterCount();
    
    tweetModal.classList.add('active');
    tweetTextarea.focus();
    // Scroll cursor to start
    tweetTextarea.setSelectionRange(0, 0);
}

function closeComposerModal() {
    tweetModal.classList.remove('active');
}

function handleTweetTextareaInput() {
    updateTweetCharacterCount();
}

function updateTweetCharacterCount() {
    const text = tweetTextarea.value;
    const len = text.length;
    
    charCount.textContent = len;
    
    // Circular / Horizontal progress styling
    const percent = Math.min((len / 280) * 100, 100);
    charProgress.style.width = `${percent}%`;
    
    // Class indicators
    charProgress.className = "char-progress";
    if (len > 280) {
        charProgress.classList.add('danger');
        charCount.style.color = 'hsl(var(--color-issue))';
        btnPostTweet.disabled = true;
    } else if (len > 240) {
        charProgress.classList.add('warning');
        charCount.style.color = 'hsl(var(--color-deprecated))';
        btnPostTweet.disabled = false;
    } else {
        charCount.style.color = 'var(--text-secondary)';
        btnPostTweet.disabled = len === 0;
    }
    
    // Live Tweet Preview Rendering
    renderMockTweetPreview(text);
}

function renderMockTweetPreview(text) {
    if (!text) {
        mockTweetText.innerHTML = "Compose your tweet to see live preview here...";
        return;
    }
    
    // Escape XML/HTML special characters to prevent broken formatting/XSS in client
    let escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
        
    // Format hashtags
    const hashtagRegex = /(#[a-zA-Z0-9_]+)/g;
    escaped = escaped.replace(hashtagRegex, '<span class="hashtag-highlight">$1</span>');
    
    // Format URLs
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    escaped = escaped.replace(urlRegex, '<span class="link-highlight">$1</span>');
    
    mockTweetText.innerHTML = escaped;
}

function insertHashtag(tag) {
    let text = tweetTextarea.value;
    
    // If the tag is already in the text, do nothing
    if (text.includes(tag)) {
        showToast(`Hashtag ${tag} already included!`, "info");
        return;
    }
    
    // Try to insert cleanly
    if (text.endsWith('\n') || text.endsWith(' ')) {
        text += tag + ' ';
    } else {
        text += ' ' + tag + ' ';
    }
    
    tweetTextarea.value = text;
    updateTweetCharacterCount();
    tweetTextarea.focus();
}

function postTweetToTwitter() {
    const text = tweetTextarea.value;
    if (!text || text.length > 280) return;
    
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    
    // Open in a new tab
    window.open(tweetUrl, '_blank', 'noopener,noreferrer');
    
    showToast("Twitter intent launched in a new tab!", "success");
    closeComposerModal();
}

/* ==========================================
   TOAST NOTIFICATION ENGINE
   ========================================== */
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconName = 'check-circle';
    if (type === 'error') iconName = 'alert-triangle';
    else if (type === 'info') iconName = 'info';
    
    toast.innerHTML = `
        <i data-lucide="${iconName}"></i>
        <div class="toast-content">${message}</div>
    `;
    
    toastContainer.appendChild(toast);
    lucide.createIcons();
    
    // Trigger slide-in
    setTimeout(() => toast.classList.add('active'), 10);
    
    // Remove after 3.5s
    setTimeout(() => {
        toast.classList.remove('active');
        // Wait for slide-out transition
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}
