// YouTube AI Manager - Combined Content Script
// All content script code bundled together (no ES modules)

// =============================================================================
// YouTube Scraper Service
// =============================================================================
class YouTubeScraper {
    // Get all subscribed channels from the subscriptions page
    async getSubscriptions() {
        const channels = [];
        const channelItems = document.querySelectorAll('ytd-channel-renderer, ytd-grid-channel-renderer');

        channelItems.forEach(item => {
            const channelLink = item.querySelector('a#main-link, a.channel-link');
            const thumbnail = item.querySelector('img#img, yt-img-shadow img');
            const nameElement = item.querySelector('#channel-title, #text, yt-formatted-string.ytd-channel-name');
            const subscriberElement = item.querySelector('#subscribers, #video-count');

            if (channelLink && nameElement) {
                const channelId = this.extractChannelId(channelLink.href);
                channels.push({
                    channelId,
                    name: nameElement.textContent.trim(),
                    url: channelLink.href,
                    thumbnail: thumbnail?.src || '',
                    subscriberCount: subscriberElement?.textContent.trim() || ''
                });
            }
        });

        return channels;
    }

    // Get watch history from the history page
    async getWatchHistory(limit = 100) {
        const videos = [];
        const videoItems = document.querySelectorAll('ytd-video-renderer, ytd-compact-video-renderer');

        let count = 0;
        for (const item of videoItems) {
            if (count >= limit) break;
            const video = this.extractVideoData(item);
            if (video) {
                videos.push(video);
                count++;
            }
        }

        return videos;
    }

    // Get Watch Later playlist
    async getWatchLater() {
        const videos = [];
        const videoItems = document.querySelectorAll('ytd-playlist-video-renderer');

        videoItems.forEach(item => {
            const video = this.extractPlaylistVideoData(item);
            if (video) videos.push(video);
        });

        return videos;
    }

    // Get home feed videos
    getHomeFeedVideos() {
        const videos = [];
        const videoItems = document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer');

        videoItems.forEach(item => {
            const video = this.extractVideoData(item);
            if (video) {
                videos.push({ ...video, element: item });
            }
        });

        return videos;
    }

    // Extract video data from a video element
    extractVideoData(element) {
        try {
            const titleElement = element.querySelector('#video-title, h3 a, a#video-title');
            const channelElement = element.querySelector('#channel-name a, ytd-channel-name a, #text-container a');
            const thumbnailElement = element.querySelector('img#img, yt-img-shadow img');
            const durationElement = element.querySelector('span.ytd-thumbnail-overlay-time-status-renderer, ytd-thumbnail-overlay-time-status-renderer');
            const viewsElement = element.querySelector('#metadata-line span:first-child, .inline-metadata-item');
            const videoLink = titleElement?.closest('a') || element.querySelector('a#thumbnail');

            if (!titleElement || !videoLink) return null;

            const videoId = this.extractVideoId(videoLink.href);

            return {
                videoId,
                title: titleElement.textContent.trim(),
                channel: channelElement?.textContent.trim() || 'Unknown',
                channelUrl: channelElement?.href || '',
                channelId: channelElement ? this.extractChannelId(channelElement.href) : '',
                thumbnail: thumbnailElement?.src || '',
                duration: durationElement?.textContent.trim() || '',
                views: viewsElement?.textContent.trim() || '',
                url: `https://www.youtube.com/watch?v=${videoId}`
            };
        } catch (error) {
            console.error('Error extracting video data:', error);
            return null;
        }
    }

    // Extract video data from playlist item
    extractPlaylistVideoData(element) {
        try {
            const titleElement = element.querySelector('#video-title');
            const channelElement = element.querySelector('#channel-name a, #byline-container a');
            const thumbnailElement = element.querySelector('img#img');
            const durationElement = element.querySelector('ytd-thumbnail-overlay-time-status-renderer');
            const indexElement = element.querySelector('#index');

            const videoId = this.extractVideoId(titleElement?.closest('a')?.href || '');

            if (!titleElement || !videoId) return null;

            return {
                videoId,
                title: titleElement.textContent.trim(),
                channel: channelElement?.textContent.trim() || 'Unknown',
                channelId: channelElement ? this.extractChannelId(channelElement.href) : '',
                thumbnail: thumbnailElement?.src || '',
                duration: durationElement?.textContent.trim() || '',
                index: parseInt(indexElement?.textContent) || 0,
                url: `https://www.youtube.com/watch?v=${videoId}`
            };
        } catch (error) {
            return null;
        }
    }

    // Get video details from watch page
    getVideoDetails() {
        try {
            const titleElement = document.querySelector('h1.ytd-video-primary-info-renderer, h1.ytd-watch-metadata');
            const channelElement = document.querySelector('#channel-name a, ytd-channel-name a');
            const viewsElement = document.querySelector('#info-strings yt-formatted-string, .view-count');
            const descriptionElement = document.querySelector('#description-inner, ytd-text-inline-expander');

            return {
                videoId: this.extractVideoId(window.location.href),
                title: titleElement?.textContent.trim() || '',
                channel: channelElement?.textContent.trim() || '',
                channelId: channelElement ? this.extractChannelId(channelElement.href) : '',
                views: viewsElement?.textContent.trim() || '',
                description: descriptionElement?.textContent.trim() || ''
            };
        } catch (error) {
            return null;
        }
    }

    extractVideoId(url) {
        if (!url) return '';
        const match = url.match(/[?&]v=([^&]+)/) || url.match(/youtu\.be\/([^?&]+)/);
        return match ? match[1] : '';
    }

    extractChannelId(url) {
        if (!url) return '';
        const match = url.match(/\/(channel|c|user|@)\/([^/?]+)/);
        return match ? match[2] : '';
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// =============================================================================
// Feed Curator
// =============================================================================
class FeedCurator {
    constructor(scraper, settings) {
        this.scraper = scraper;
        this.settings = settings;
        this.mode = settings.feedMode || 'default';
        this.init();
    }

    init() {
        this.curateFeed();
        this.observeFeedChanges();
        this.addModeIndicator();
    }

    setMode(mode) {
        this.mode = mode;
        this.curateFeed();
        this.updateModeIndicator();
    }

    updateSettings(settings) {
        this.settings = settings;
        this.curateFeed();
    }

    curateFeed() {
        const videos = this.scraper.getHomeFeedVideos();
        videos.forEach(video => this.processVideo(video));
    }

    processVideo(video) {
        const element = video.element;
        if (!element || element.dataset.ytaiProcessed) return;

        element.dataset.ytaiProcessed = 'true';

        const classification = this.classifyVideo(video);
        const shouldHide = this.shouldHideVideo(video, classification);
        const shouldPromote = this.shouldPromoteVideo(video, classification);

        if (shouldHide) {
            this.hideVideo(element, classification.reason);
        } else if (shouldPromote) {
            this.promoteVideo(element);
        }

        this.addClassificationBadge(element, classification);
    }

    classifyVideo(video) {
        const title = video.title.toLowerCase();
        const result = {
            category: 'general',
            quality: 'medium',
            isClickbait: false,
            isEducational: false,
            isEntertainment: false,
            reason: ''
        };

        const clickbaitPatterns = [/you won't believe/i, /shocking/i, /gone wrong/i, /😱|🤯|😨/, /\?\?\?/, /!!!+/, /must watch/i];
        const educationalPatterns = [/tutorial/i, /how to/i, /learn/i, /explained/i, /guide/i, /course/i];
        const entertainmentPatterns = [/vlog/i, /reaction/i, /prank/i, /challenge/i, /gameplay/i];

        result.isClickbait = clickbaitPatterns.some(p => p.test(title));
        result.isEducational = educationalPatterns.some(p => p.test(title));
        result.isEntertainment = entertainmentPatterns.some(p => p.test(title));

        if (result.isEducational) { result.category = 'educational'; result.quality = 'high'; }
        else if (result.isEntertainment) { result.category = 'entertainment'; }
        if (result.isClickbait) { result.quality = 'low'; result.reason = 'Clickbait detected'; }

        return result;
    }

    shouldHideVideo(video, classification) {
        if (this.settings.autoHideClickbait && classification.isClickbait) return true;

        switch (this.mode) {
            case 'focus': return !classification.isEducational;
            case 'relax': return classification.isEducational && !classification.isEntertainment;
            case 'discovery': return classification.isClickbait;
            default: return false;
        }
    }

    shouldPromoteVideo(video, classification) {
        return (this.mode === 'focus' && classification.isEducational) || classification.quality === 'high';
    }

    hideVideo(element, reason) {
        element.style.opacity = '0.3';
        element.style.filter = 'grayscale(80%)';
        element.style.transform = 'scale(0.95)';
        element.style.transition = 'all 0.3s ease';

        const overlay = document.createElement('div');
        overlay.className = 'ytai-hidden-overlay';
        overlay.innerHTML = `<span class="ytai-hidden-reason">${reason || 'Hidden by AI Manager'}</span><button class="ytai-show-btn">Show anyway</button>`;

        overlay.querySelector('.ytai-show-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            element.style.opacity = '1';
            element.style.filter = 'none';
            element.style.transform = 'scale(1)';
            overlay.remove();
        });

        element.style.position = 'relative';
        element.appendChild(overlay);
    }

    promoteVideo(element) {
        element.style.boxShadow = '0 0 0 2px rgba(62, 166, 255, 0.5)';
        element.style.borderRadius = '12px';

        const badge = document.createElement('div');
        badge.className = 'ytai-promoted-badge';
        badge.innerHTML = '⭐ Recommended';

        const thumbnail = element.querySelector('#thumbnail, ytd-thumbnail');
        if (thumbnail) {
            thumbnail.style.position = 'relative';
            thumbnail.appendChild(badge);
        }
    }

    addClassificationBadge(element, classification) {
        if (classification.isClickbait) {
            this.addBadge(element, '⚠️', 'Clickbait', '#e74c3c');
        } else if (classification.isEducational) {
            this.addBadge(element, '📚', 'Educational', '#3ea6ff');
        }
    }

    addBadge(element, emoji, text, color) {
        const badge = document.createElement('div');
        badge.className = 'ytai-classification-badge';
        badge.style.cssText = `position:absolute;top:8px;left:8px;background:${color};color:white;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:600;z-index:100;display:flex;align-items:center;gap:4px;`;
        badge.innerHTML = `${emoji} ${text}`;

        const thumbnail = element.querySelector('#thumbnail, ytd-thumbnail');
        if (thumbnail && !thumbnail.querySelector('.ytai-classification-badge')) {
            thumbnail.style.position = 'relative';
            thumbnail.appendChild(badge);
        }
    }

    observeFeedChanges() {
        const feedContainer = document.querySelector('ytd-rich-grid-renderer, ytd-section-list-renderer');
        if (!feedContainer) return;

        const observer = new MutationObserver((mutations) => {
            mutations.forEach(mutation => {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === 1 && node.matches && (node.matches('ytd-rich-item-renderer') || node.matches('ytd-video-renderer'))) {
                        const video = this.scraper.extractVideoData(node);
                        if (video) this.processVideo({ ...video, element: node });
                    }
                });
            });
        });

        observer.observe(feedContainer, { childList: true, subtree: true });
    }

    addModeIndicator() {
        document.querySelector('.ytai-mode-indicator')?.remove();
        const indicator = document.createElement('div');
        indicator.className = 'ytai-mode-indicator';
        indicator.innerHTML = `<span class="ytai-mode-icon">🎯</span><span class="ytai-mode-text">${this.getModeLabel()}</span>`;
        document.body.appendChild(indicator);
    }

    updateModeIndicator() {
        const indicator = document.querySelector('.ytai-mode-indicator');
        if (indicator) indicator.querySelector('.ytai-mode-text').textContent = this.getModeLabel();
    }

    getModeLabel() {
        const labels = { default: 'Default Mode', focus: 'Focus Mode', relax: 'Relax Mode', discovery: 'Discovery Mode' };
        return labels[this.mode] || 'Default Mode';
    }
}

// =============================================================================
// Video Analyzer
// =============================================================================
class VideoAnalyzer {
    constructor(scraper, settings) {
        this.scraper = scraper;
        this.settings = settings;
        this.analysisCache = new Map();
        this.currentOverlay = null;
        this.hoverTimeout = null;
        this.init();
    }

    init() {
        this.attachHoverListeners();
        this.observeNewVideos();
    }

    updateSettings(settings) { this.settings = settings; }

    attachHoverListeners() {
        const videos = document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer');
        videos.forEach(video => {
            if (video.dataset.ytaiHoverAttached) return;
            video.dataset.ytaiHoverAttached = 'true';

            const thumbnail = video.querySelector('#thumbnail, ytd-thumbnail');
            if (!thumbnail) return;

            thumbnail.addEventListener('mouseenter', (e) => this.onHover(video, e));
            thumbnail.addEventListener('mouseleave', () => this.onHoverEnd());
        });
    }

    observeNewVideos() {
        const observer = new MutationObserver((mutations) => {
            let hasNewVideos = false;
            mutations.forEach(mutation => {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === 1 && node.matches && (node.matches('ytd-rich-item-renderer') || node.matches('ytd-video-renderer') || node.matches('ytd-compact-video-renderer'))) {
                        hasNewVideos = true;
                    }
                });
            });
            if (hasNewVideos) setTimeout(() => this.attachHoverListeners(), 100);
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    onHover(videoElement, event) {
        if (!this.settings.showHoverAnalysis) return;
        clearTimeout(this.hoverTimeout);
        this.hoverTimeout = setTimeout(() => this.showAnalysis(videoElement, event), 500);
    }

    onHoverEnd() {
        clearTimeout(this.hoverTimeout);
        this.hideOverlay();
    }

    async showAnalysis(videoElement, event) {
        const videoData = this.scraper.extractVideoData(videoElement);
        if (!videoData) return;

        let analysis = this.analysisCache.get(videoData.videoId);
        if (!analysis) {
            analysis = this.getQuickAnalysis(videoData);
            this.showOverlay(videoElement, analysis, true);

            const settings = await this.getSettings();
            if (settings.apiKey) {
                try {
                    const aiAnalysis = await this.getAIAnalysis(videoData, settings.apiKey);
                    analysis = { ...analysis, ...aiAnalysis, isAIAnalyzed: true };
                    this.analysisCache.set(videoData.videoId, analysis);
                    this.updateOverlay(analysis);
                } catch (error) {
                    console.error('AI analysis failed:', error);
                }
            }
        } else {
            this.showOverlay(videoElement, analysis, false);
        }
    }

    getQuickAnalysis(videoData) {
        const title = videoData.title;
        let qualityScore = 5;
        let clickbaitScore = 'low';
        const flags = [];

        if (title.length > 80) { qualityScore -= 1; flags.push('Long title'); }

        const capsRatio = (title.match(/[A-Z]/g) || []).length / title.length;
        if (capsRatio > 0.5) { qualityScore -= 1; clickbaitScore = 'medium'; flags.push('Excessive caps'); }

        const emojiCount = (title.match(/[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{2600}-\u{26FF}]/gu) || []).length;
        if (emojiCount > 2) { qualityScore -= 1; clickbaitScore = 'medium'; flags.push('Many emojis'); }

        const clickbaitWords = ['shocking', 'you won\'t believe', 'gone wrong', 'must see', 'insane'];
        if (clickbaitWords.some(w => title.toLowerCase().includes(w))) { qualityScore -= 2; clickbaitScore = 'high'; flags.push('Clickbait language'); }

        const educationalWords = ['tutorial', 'how to', 'explained', 'guide', 'learn'];
        if (educationalWords.some(w => title.toLowerCase().includes(w))) { qualityScore += 2; flags.push('Educational content'); }

        qualityScore = Math.max(1, Math.min(10, qualityScore));

        let recommendation = 'watch';
        if (qualityScore < 4) recommendation = 'skip';
        else if (qualityScore < 6) recommendation = 'save for later';

        const duration = this.parseDuration(videoData.duration);
        let timeValue = 'Unknown';
        if (duration) {
            if (duration < 60) timeValue = 'Quick watch';
            else if (duration < 600) timeValue = 'Short video';
            else if (duration < 1800) timeValue = 'Medium length';
            else timeValue = 'Long form';
        }

        return { qualityScore, clickbaitScore, timeValue, flags, recommendation, keyPoints: [], isAIAnalyzed: false };
    }

    async getAIAnalysis(videoData, apiKey) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({
                action: 'analyzeVideo',
                data: { title: videoData.title, channel: videoData.channel, duration: videoData.duration, views: videoData.views, description: '' }
            }, response => {
                if (response?.success) resolve(response.data);
                else reject(new Error(response?.error || 'Unknown error'));
            });
        });
    }

    showOverlay(videoElement, analysis, isLoading) {
        this.hideOverlay();

        const thumbnail = videoElement.querySelector('#thumbnail, ytd-thumbnail');
        if (!thumbnail) return;

        const rect = thumbnail.getBoundingClientRect();
        const overlay = document.createElement('div');
        overlay.className = 'ytai-analysis-overlay';
        overlay.innerHTML = this.getOverlayHTML(analysis, isLoading);
        overlay.style.cssText = `position:fixed;top:${rect.top}px;left:${rect.right + 10}px;z-index:10000;`;

        document.body.appendChild(overlay);

        const overlayRect = overlay.getBoundingClientRect();
        if (overlayRect.right > window.innerWidth) overlay.style.left = `${rect.left - overlayRect.width - 10}px`;
        if (overlayRect.bottom > window.innerHeight) overlay.style.top = `${window.innerHeight - overlayRect.height - 10}px`;

        this.currentOverlay = overlay;
    }

    getOverlayHTML(analysis, isLoading) {
        const qualityColor = analysis.qualityScore >= 7 ? '#2ecc71' : analysis.qualityScore >= 5 ? '#f39c12' : '#e74c3c';
        const clickbaitColor = analysis.clickbaitScore === 'low' ? '#2ecc71' : analysis.clickbaitScore === 'medium' ? '#f39c12' : '#e74c3c';
        const recommendationEmoji = { 'watch': '✅', 'skip': '⛔', 'save for later': '📌' };

        return `
            <div class="ytai-overlay-content">
                <div class="ytai-overlay-header">
                    <span class="ytai-ai-badge">${analysis.isAIAnalyzed ? '🤖 AI' : '⚡ Quick'}</span>
                    ${isLoading ? '<span class="ytai-loading">Analyzing...</span>' : ''}
                </div>
                <div class="ytai-score-row">
                    <div class="ytai-score"><span class="ytai-score-value" style="color:${qualityColor}">${analysis.qualityScore}/10</span><span class="ytai-score-label">Quality</span></div>
                    <div class="ytai-score"><span class="ytai-score-value" style="color:${clickbaitColor}">${analysis.clickbaitScore}</span><span class="ytai-score-label">Clickbait</span></div>
                </div>
                <div class="ytai-info-row"><span class="ytai-time-value">⏱️ ${analysis.timeValue}</span></div>
                ${analysis.flags?.length ? `<div class="ytai-flags">${analysis.flags.map(f => `<span class="ytai-flag">${f}</span>`).join('')}</div>` : ''}
                <div class="ytai-recommendation">${recommendationEmoji[analysis.recommendation] || '🤔'} <strong>${analysis.recommendation.charAt(0).toUpperCase() + analysis.recommendation.slice(1)}</strong></div>
            </div>
        `;
    }

    updateOverlay(analysis) {
        if (this.currentOverlay) this.currentOverlay.innerHTML = this.getOverlayHTML(analysis, false);
    }

    hideOverlay() {
        if (this.currentOverlay) { this.currentOverlay.remove(); this.currentOverlay = null; }
    }

    parseDuration(durationStr) {
        if (!durationStr) return null;
        const parts = durationStr.trim().split(':').reverse();
        let seconds = 0;
        if (parts[0]) seconds += parseInt(parts[0]);
        if (parts[1]) seconds += parseInt(parts[1]) * 60;
        if (parts[2]) seconds += parseInt(parts[2]) * 3600;
        return seconds;
    }

    async getSettings() {
        return new Promise((resolve) => {
            chrome.storage.sync.get({ apiKey: '', qualityThreshold: 6, showHoverAnalysis: true }, resolve);
        });
    }
}

// =============================================================================
// Main YouTube AI Manager
// =============================================================================
class YouTubeAIManager {
    constructor() {
        this.scraper = new YouTubeScraper();
        this.feedCurator = null;
        this.videoAnalyzer = null;
        this.settings = {};
        this.init();
    }

    async init() {
        console.log('YouTube AI Manager initializing...');
        await this.loadSettings();
        this.initModules();
        this.observePageChanges();
        this.setupMessageListener();
        console.log('YouTube AI Manager ready!');
    }

    async loadSettings() {
        return new Promise((resolve) => {
            chrome.storage.sync.get({
                feedMode: 'default',
                qualityThreshold: 6,
                showHoverAnalysis: true,
                autoHideClickbait: false
            }, (settings) => {
                this.settings = settings;
                resolve();
            });
        });
    }

    initModules() {
        const path = window.location.pathname;

        if (path === '/' || path === '/feed/subscriptions') {
            this.feedCurator = new FeedCurator(this.scraper, this.settings);
        }

        if (this.settings.showHoverAnalysis) {
            this.videoAnalyzer = new VideoAnalyzer(this.scraper, this.settings);
        }

        this.scrapeCurrentPage();
    }

    async scrapeCurrentPage() {
        const path = window.location.pathname;

        if (path === '/feed/channels') {
            setTimeout(async () => {
                const channels = await this.scraper.getSubscriptions();
                this.sendToBackground('setCachedData', { key: 'subscriptions', data: channels, ttl: 24 * 60 * 60 * 1000 });
                this.updateStats({ subscriptions: channels.length });
            }, 2000);
        }

        if (path === '/playlist' && window.location.search.includes('list=WL')) {
            setTimeout(async () => {
                const videos = await this.scraper.getWatchLater();
                this.sendToBackground('setCachedData', { key: 'watchLater', data: videos, ttl: 60 * 60 * 1000 });
                this.updateStats({ watchLater: videos.length });
            }, 2000);
        }

        if (path === '/feed/history') {
            setTimeout(async () => {
                const videos = await this.scraper.getWatchHistory(200);
                this.sendToBackground('setCachedData', { key: 'watchHistory', data: videos, ttl: 60 * 60 * 1000 });
            }, 2000);
        }
    }

    updateStats(partialStats) {
        chrome.runtime.sendMessage({ action: 'getCachedData', key: 'stats' }, (response) => {
            const currentStats = response?.data || {};
            const newStats = { ...currentStats, ...partialStats };
            chrome.runtime.sendMessage({ action: 'setCachedData', key: 'stats', data: newStats, ttl: 24 * 60 * 60 * 1000 });
        });
    }

    observePageChanges() {
        let lastPath = window.location.pathname;
        const observer = new MutationObserver(() => {
            if (window.location.pathname !== lastPath) {
                lastPath = window.location.pathname;
                this.onPageChange();
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        window.addEventListener('popstate', () => this.onPageChange());
    }

    onPageChange() {
        console.log('YouTube AI Manager: Page changed to', window.location.pathname);
        setTimeout(() => this.initModules(), 1000);
    }

    setupMessageListener() {
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            switch (request.action) {
                case 'setFeedMode':
                    this.settings.feedMode = request.mode;
                    if (this.feedCurator) this.feedCurator.setMode(request.mode);
                    sendResponse({ success: true });
                    break;
                case 'settingsUpdated':
                    this.settings = { ...this.settings, ...request.settings };
                    if (this.feedCurator) this.feedCurator.updateSettings(this.settings);
                    if (this.videoAnalyzer) this.videoAnalyzer.updateSettings(this.settings);
                    sendResponse({ success: true });
                    break;
                case 'getPageData':
                    this.handleGetPageData(request.type, sendResponse);
                    return true;
                default:
                    sendResponse({ success: false, error: 'Unknown action' });
            }
        });
    }

    async handleGetPageData(type, sendResponse) {
        try {
            let data;
            switch (type) {
                case 'subscriptions': data = await this.scraper.getSubscriptions(); break;
                case 'watchHistory': data = await this.scraper.getWatchHistory(); break;
                case 'watchLater': data = await this.scraper.getWatchLater(); break;
                case 'videoDetails': data = this.scraper.getVideoDetails(); break;
                default: data = null;
            }
            sendResponse({ success: true, data });
        } catch (error) {
            sendResponse({ success: false, error: error.message });
        }
    }

    sendToBackground(action, data) {
        chrome.runtime.sendMessage({ action, ...data });
    }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new YouTubeAIManager());
} else {
    new YouTubeAIManager();
}
