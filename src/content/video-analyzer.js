// Video Analyzer - Hover overlay for video quality analysis
// Shows AI-powered insights before clicking on a video

export class VideoAnalyzer {
    constructor(scraper, settings) {
        this.scraper = scraper;
        this.settings = settings;
        this.analysisCache = new Map();
        this.currentOverlay = null;
        this.hoverTimeout = null;

        this.init();
    }

    init() {
        // Add hover listeners to video thumbnails
        this.attachHoverListeners();

        // Watch for new videos being added
        this.observeNewVideos();
    }

    updateSettings(settings) {
        this.settings = settings;
    }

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
                    if (node.nodeType === 1 && node.matches &&
                        (node.matches('ytd-rich-item-renderer') ||
                            node.matches('ytd-video-renderer') ||
                            node.matches('ytd-compact-video-renderer'))) {
                        hasNewVideos = true;
                    }
                });
            });

            if (hasNewVideos) {
                setTimeout(() => this.attachHoverListeners(), 100);
            }
        });

        observer.observe(document.body, { childList: true, subtree: true });
    }

    onHover(videoElement, event) {
        if (!this.settings.showHoverAnalysis) return;

        // Debounce hover
        clearTimeout(this.hoverTimeout);
        this.hoverTimeout = setTimeout(() => {
            this.showAnalysis(videoElement, event);
        }, 500);
    }

    onHoverEnd() {
        clearTimeout(this.hoverTimeout);
        this.hideOverlay();
    }

    async showAnalysis(videoElement, event) {
        const videoData = this.scraper.extractVideoData(videoElement);
        if (!videoData) return;

        // Check cache
        let analysis = this.analysisCache.get(videoData.videoId);

        if (!analysis) {
            // Get quick local analysis first
            analysis = this.getQuickAnalysis(videoData);

            // Show overlay with quick analysis
            this.showOverlay(videoElement, analysis, true);

            // Then get AI analysis if API key is set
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
        const duration = this.parseDuration(videoData.duration);

        // Quick quality score based on heuristics
        let qualityScore = 5;
        let clickbaitScore = 'low';
        const flags = [];

        // Title length check
        if (title.length > 80) {
            qualityScore -= 1;
            flags.push('Long title');
        }

        // Caps check
        const capsRatio = (title.match(/[A-Z]/g) || []).length / title.length;
        if (capsRatio > 0.5) {
            qualityScore -= 1;
            clickbaitScore = 'medium';
            flags.push('Excessive caps');
        }

        // Emoji check
        const emojiCount = (title.match(/[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{2600}-\u{26FF}]/gu) || []).length;
        if (emojiCount > 2) {
            qualityScore -= 1;
            clickbaitScore = 'medium';
            flags.push('Many emojis');
        }

        // Clickbait words
        const clickbaitWords = ['shocking', 'you won\'t believe', 'gone wrong', 'must see', 'insane'];
        if (clickbaitWords.some(w => title.toLowerCase().includes(w))) {
            qualityScore -= 2;
            clickbaitScore = 'high';
            flags.push('Clickbait language');
        }

        // Educational indicators (positive)
        const educationalWords = ['tutorial', 'how to', 'explained', 'guide', 'learn'];
        if (educationalWords.some(w => title.toLowerCase().includes(w))) {
            qualityScore += 2;
            flags.push('Educational content');
        }

        // Duration analysis
        let timeValue = 'Unknown';
        if (duration) {
            if (duration < 60) {
                timeValue = 'Quick watch';
            } else if (duration < 600) {
                timeValue = 'Short video';
            } else if (duration < 1800) {
                timeValue = 'Medium length';
            } else {
                timeValue = 'Long form';
            }
        }

        // Clamp quality score
        qualityScore = Math.max(1, Math.min(10, qualityScore));

        // Generate recommendation
        let recommendation = 'watch';
        if (qualityScore < 4) {
            recommendation = 'skip';
        } else if (qualityScore < 6) {
            recommendation = 'save for later';
        }

        return {
            qualityScore,
            clickbaitScore,
            timeValue,
            flags,
            recommendation,
            keyPoints: [],
            isAIAnalyzed: false
        };
    }

    async getAIAnalysis(videoData, apiKey) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({
                action: 'analyzeVideo',
                data: {
                    title: videoData.title,
                    channel: videoData.channel,
                    duration: videoData.duration,
                    views: videoData.views,
                    description: ''
                }
            }, response => {
                if (response.success) {
                    resolve(response.data);
                } else {
                    reject(new Error(response.error));
                }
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

        // Position overlay
        overlay.style.cssText = `
      position: fixed;
      top: ${rect.top}px;
      left: ${rect.right + 10}px;
      z-index: 10000;
    `;

        // Adjust if overlay goes off screen
        document.body.appendChild(overlay);

        const overlayRect = overlay.getBoundingClientRect();
        if (overlayRect.right > window.innerWidth) {
            overlay.style.left = `${rect.left - overlayRect.width - 10}px`;
        }
        if (overlayRect.bottom > window.innerHeight) {
            overlay.style.top = `${window.innerHeight - overlayRect.height - 10}px`;
        }

        this.currentOverlay = overlay;
    }

    getOverlayHTML(analysis, isLoading) {
        const qualityColor = analysis.qualityScore >= 7 ? '#2ecc71' :
            analysis.qualityScore >= 5 ? '#f39c12' : '#e74c3c';

        const clickbaitColor = analysis.clickbaitScore === 'low' ? '#2ecc71' :
            analysis.clickbaitScore === 'medium' ? '#f39c12' : '#e74c3c';

        const recommendationEmoji = {
            'watch': '✅',
            'skip': '⛔',
            'save for later': '📌'
        };

        return `
      <div class="ytai-overlay-content">
        <div class="ytai-overlay-header">
          <span class="ytai-ai-badge">${analysis.isAIAnalyzed ? '🤖 AI' : '⚡ Quick'}</span>
          ${isLoading ? '<span class="ytai-loading">Analyzing...</span>' : ''}
        </div>
        
        <div class="ytai-score-row">
          <div class="ytai-score">
            <span class="ytai-score-value" style="color: ${qualityColor}">${analysis.qualityScore}/10</span>
            <span class="ytai-score-label">Quality</span>
          </div>
          <div class="ytai-score">
            <span class="ytai-score-value" style="color: ${clickbaitColor}">${analysis.clickbaitScore}</span>
            <span class="ytai-score-label">Clickbait</span>
          </div>
        </div>
        
        <div class="ytai-info-row">
          <span class="ytai-time-value">⏱️ ${analysis.timeValue}</span>
        </div>
        
        ${analysis.flags && analysis.flags.length > 0 ? `
          <div class="ytai-flags">
            ${analysis.flags.map(f => `<span class="ytai-flag">${f}</span>`).join('')}
          </div>
        ` : ''}
        
        ${analysis.keyPoints && analysis.keyPoints.length > 0 ? `
          <div class="ytai-key-points">
            <strong>Key Points:</strong>
            <ul>
              ${analysis.keyPoints.map(p => `<li>${p}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        
        <div class="ytai-recommendation">
          ${recommendationEmoji[analysis.recommendation] || '🤔'} 
          <strong>${analysis.recommendation.charAt(0).toUpperCase() + analysis.recommendation.slice(1)}</strong>
        </div>
      </div>
    `;
    }

    updateOverlay(analysis) {
        if (this.currentOverlay) {
            this.currentOverlay.innerHTML = this.getOverlayHTML(analysis, false);
        }
    }

    hideOverlay() {
        if (this.currentOverlay) {
            this.currentOverlay.remove();
            this.currentOverlay = null;
        }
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
            chrome.storage.sync.get({
                apiKey: '',
                qualityThreshold: 6,
                showHoverAnalysis: true
            }, resolve);
        });
    }
}

export default VideoAnalyzer;
