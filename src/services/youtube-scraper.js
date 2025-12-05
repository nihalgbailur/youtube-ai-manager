// YouTube Scraper Service
// Extracts data from YouTube pages via DOM scraping

export class YouTubeScraper {

    // Get all subscribed channels from the subscriptions page
    async getSubscriptions() {
        const channels = [];

        // This runs on youtube.com/feed/channels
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

        // This runs on youtube.com/feed/history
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

        // This runs on youtube.com/playlist?list=WL
        const videoItems = document.querySelectorAll('ytd-playlist-video-renderer');

        videoItems.forEach(item => {
            const video = this.extractPlaylistVideoData(item);
            if (video) {
                videos.push(video);
            }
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
                videos.push({
                    ...video,
                    element: item // Keep reference to DOM element for modification
                });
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
            console.error('Error extracting playlist video data:', error);
            return null;
        }
    }

    // Get video details from watch page
    getVideoDetails() {
        try {
            const titleElement = document.querySelector('h1.ytd-video-primary-info-renderer, h1.ytd-watch-metadata');
            const channelElement = document.querySelector('#channel-name a, ytd-channel-name a');
            const viewsElement = document.querySelector('#info-strings yt-formatted-string, .view-count');
            const likesElement = document.querySelector('#segmented-like-button button, ytd-menu-renderer #top-level-buttons-computed .yt-spec-button-shape-next');
            const descriptionElement = document.querySelector('#description-inner, ytd-text-inline-expander');
            const uploadDateElement = document.querySelector('#info-strings yt-formatted-string:last-child');

            return {
                videoId: this.extractVideoId(window.location.href),
                title: titleElement?.textContent.trim() || '',
                channel: channelElement?.textContent.trim() || '',
                channelId: channelElement ? this.extractChannelId(channelElement.href) : '',
                views: viewsElement?.textContent.trim() || '',
                likes: likesElement?.getAttribute('aria-label') || '',
                description: descriptionElement?.textContent.trim() || '',
                uploadDate: uploadDateElement?.textContent.trim() || ''
            };
        } catch (error) {
            console.error('Error getting video details:', error);
            return null;
        }
    }

    // Get video transcript
    async getTranscript() {
        try {
            // Click on "more" button if description is collapsed
            const moreButton = document.querySelector('#expand, tp-yt-paper-button#expand');
            if (moreButton) moreButton.click();

            // Wait a bit for the description to expand
            await this.sleep(300);

            // Look for "Show transcript" button
            const transcriptButton = Array.from(document.querySelectorAll('button, yt-button-shape button'))
                .find(btn => btn.textContent.toLowerCase().includes('transcript'));

            if (transcriptButton) {
                transcriptButton.click();
                await this.sleep(500);

                // Get transcript segments
                const segments = document.querySelectorAll('ytd-transcript-segment-renderer');
                let transcript = '';

                segments.forEach(segment => {
                    const text = segment.querySelector('.segment-text')?.textContent || '';
                    transcript += text + ' ';
                });

                return transcript.trim();
            }

            return null;
        } catch (error) {
            console.error('Error getting transcript:', error);
            return null;
        }
    }

    // Get top comments
    async getTopComments(limit = 5) {
        const comments = [];

        const commentElements = document.querySelectorAll('ytd-comment-thread-renderer');

        let count = 0;
        for (const element of commentElements) {
            if (count >= limit) break;

            const authorElement = element.querySelector('#author-text');
            const contentElement = element.querySelector('#content-text');
            const likesElement = element.querySelector('#vote-count-middle');

            if (contentElement) {
                comments.push({
                    author: authorElement?.textContent.trim() || 'Unknown',
                    content: contentElement.textContent.trim(),
                    likes: likesElement?.textContent.trim() || '0'
                });
                count++;
            }
        }

        return comments;
    }

    // Helper: Extract video ID from URL
    extractVideoId(url) {
        if (!url) return '';
        const match = url.match(/[?&]v=([^&]+)/) || url.match(/youtu\.be\/([^?&]+)/);
        return match ? match[1] : '';
    }

    // Helper: Extract channel ID from URL
    extractChannelId(url) {
        if (!url) return '';
        const match = url.match(/\/(channel|c|user|@)\/([^/?]+)/);
        return match ? match[2] : '';
    }

    // Helper: Sleep function
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Scroll to load more items
    async scrollToLoadMore(times = 3) {
        for (let i = 0; i < times; i++) {
            window.scrollTo(0, document.body.scrollHeight);
            await this.sleep(1500);
        }
        window.scrollTo(0, 0);
    }
}

export default YouTubeScraper;
