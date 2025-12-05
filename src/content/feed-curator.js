// Feed Curator - Modifies YouTube feed based on user preferences
// Hides low-quality content, promotes valuable videos

export class FeedCurator {
    constructor(scraper, settings) {
        this.scraper = scraper;
        this.settings = settings;
        this.mode = settings.feedMode || 'default';
        this.hiddenCount = 0;
        this.promotedCount = 0;

        this.init();
    }

    init() {
        // Apply initial curation
        this.curateFeed();

        // Watch for new videos being loaded
        this.observeFeedChanges();

        // Add mode indicator to page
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

        videos.forEach(video => {
            this.processVideo(video);
        });
    }

    processVideo(video) {
        const element = video.element;
        if (!element || element.dataset.ytaiProcessed) return;

        element.dataset.ytaiProcessed = 'true';

        // Get video classification
        const classification = this.classifyVideo(video);

        // Apply mode-based filtering
        const shouldHide = this.shouldHideVideo(video, classification);
        const shouldPromote = this.shouldPromoteVideo(video, classification);

        if (shouldHide) {
            this.hideVideo(element, classification.reason);
        } else if (shouldPromote) {
            this.promoteVideo(element);
        }

        // Add classification badge
        this.addClassificationBadge(element, classification);
    }

    classifyVideo(video) {
        const title = video.title.toLowerCase();
        const channel = video.channel.toLowerCase();

        // Classification result
        const result = {
            category: 'general',
            quality: 'medium',
            isClickbait: false,
            isEducational: false,
            isEntertainment: false,
            reason: ''
        };

        // Clickbait patterns
        const clickbaitPatterns = [
            /you won't believe/i,
            /shocking/i,
            /gone wrong/i,
            /😱|🤯|😨/,
            /\?\?\?/,
            /!!!+/,
            /must watch/i,
            /don't watch/i,
            /secret/i,
            /they don't want you to know/i
        ];

        // Educational patterns
        const educationalPatterns = [
            /tutorial/i,
            /how to/i,
            /learn/i,
            /explained/i,
            /guide/i,
            /course/i,
            /lesson/i,
            /education/i,
            /programming/i,
            /coding/i
        ];

        // Entertainment patterns
        const entertainmentPatterns = [
            /vlog/i,
            /reaction/i,
            /prank/i,
            /challenge/i,
            /gameplay/i,
            /let's play/i,
            /unboxing/i,
            /haul/i
        ];

        // Check patterns
        result.isClickbait = clickbaitPatterns.some(p => p.test(title));
        result.isEducational = educationalPatterns.some(p => p.test(title));
        result.isEntertainment = entertainmentPatterns.some(p => p.test(title));

        // Determine category
        if (result.isEducational) {
            result.category = 'educational';
            result.quality = 'high';
        } else if (result.isEntertainment) {
            result.category = 'entertainment';
            result.quality = 'medium';
        }

        if (result.isClickbait) {
            result.quality = 'low';
            result.reason = 'Clickbait detected';
        }

        return result;
    }

    shouldHideVideo(video, classification) {
        // Auto-hide clickbait if enabled
        if (this.settings.autoHideClickbait && classification.isClickbait) {
            return true;
        }

        // Mode-based filtering
        switch (this.mode) {
            case 'focus':
                // Only show educational content
                return !classification.isEducational;

            case 'relax':
                // Only show entertainment
                return classification.isEducational && !classification.isEntertainment;

            case 'discovery':
                // Show everything but reduce clickbait
                return classification.isClickbait;

            default:
                return false;
        }
    }

    shouldPromoteVideo(video, classification) {
        if (this.mode === 'focus' && classification.isEducational) {
            return true;
        }
        if (classification.quality === 'high') {
            return true;
        }
        return false;
    }

    hideVideo(element, reason) {
        element.style.opacity = '0.3';
        element.style.filter = 'grayscale(80%)';
        element.style.transform = 'scale(0.95)';
        element.style.transition = 'all 0.3s ease';

        // Add "hidden" overlay
        const overlay = document.createElement('div');
        overlay.className = 'ytai-hidden-overlay';
        overlay.innerHTML = `
      <span class="ytai-hidden-reason">${reason || 'Hidden by AI Manager'}</span>
      <button class="ytai-show-btn">Show anyway</button>
    `;

        overlay.querySelector('.ytai-show-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            element.style.opacity = '1';
            element.style.filter = 'none';
            element.style.transform = 'scale(1)';
            overlay.remove();
        });

        element.style.position = 'relative';
        element.appendChild(overlay);

        this.hiddenCount++;
    }

    promoteVideo(element) {
        element.style.boxShadow = '0 0 0 2px rgba(62, 166, 255, 0.5)';
        element.style.borderRadius = '12px';

        // Add "promoted" badge
        const badge = document.createElement('div');
        badge.className = 'ytai-promoted-badge';
        badge.innerHTML = '⭐ Recommended';

        const thumbnail = element.querySelector('#thumbnail, ytd-thumbnail');
        if (thumbnail) {
            thumbnail.style.position = 'relative';
            thumbnail.appendChild(badge);
        }

        this.promotedCount++;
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
        badge.style.cssText = `
      position: absolute;
      top: 8px;
      left: 8px;
      background: ${color};
      color: white;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      z-index: 100;
      display: flex;
      align-items: center;
      gap: 4px;
    `;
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
                    if (node.nodeType === 1 && node.matches &&
                        (node.matches('ytd-rich-item-renderer') || node.matches('ytd-video-renderer'))) {
                        const video = this.scraper.extractVideoData(node);
                        if (video) {
                            this.processVideo({ ...video, element: node });
                        }
                    }
                });
            });
        });

        observer.observe(feedContainer, { childList: true, subtree: true });
    }

    addModeIndicator() {
        // Remove existing indicator
        document.querySelector('.ytai-mode-indicator')?.remove();

        const indicator = document.createElement('div');
        indicator.className = 'ytai-mode-indicator';
        indicator.innerHTML = `
      <span class="ytai-mode-icon">🎯</span>
      <span class="ytai-mode-text">${this.getModeLabel()}</span>
    `;

        document.body.appendChild(indicator);
    }

    updateModeIndicator() {
        const indicator = document.querySelector('.ytai-mode-indicator');
        if (indicator) {
            indicator.querySelector('.ytai-mode-text').textContent = this.getModeLabel();
        }
    }

    getModeLabel() {
        const labels = {
            default: 'Default Mode',
            focus: 'Focus Mode',
            relax: 'Relax Mode',
            discovery: 'Discovery Mode'
        };
        return labels[this.mode] || 'Default Mode';
    }
}

export default FeedCurator;
