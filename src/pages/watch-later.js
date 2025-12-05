// Watch Later Organizer Logic

class WatchLaterManager {
    constructor() {
        this.videos = [];
        this.filteredVideos = [];
        this.currentCategory = 'all';
        this.init();
    }

    async init() {
        this.bindElements();
        this.bindEvents();
        await this.loadVideos();
    }

    bindElements() {
        this.totalVideos = document.getElementById('totalVideos');
        this.totalTime = document.getElementById('totalTime');
        this.videoGrid = document.getElementById('videoGrid');
        this.loadingState = document.getElementById('loadingState');
        this.emptyState = document.getElementById('emptyState');
        this.digestVideos = document.getElementById('digestVideos');
        this.syncBtn = document.getElementById('syncBtn');
        this.organizeBtn = document.getElementById('organizeBtn');
        this.tabs = document.querySelectorAll('.tab');
    }

    bindEvents() {
        this.syncBtn.addEventListener('click', () => this.sync());
        this.organizeBtn.addEventListener('click', () => this.organizeAll());
        this.tabs.forEach(tab => {
            tab.addEventListener('click', () => this.setCategory(tab.dataset.category));
        });
    }

    async loadVideos() {
        try {
            const response = await this.sendMessage({ action: 'getCachedData', key: 'watchLater' });

            if (response.success && response.data?.length > 0) {
                this.videos = response.data;
                this.categorizeVideos();
                this.renderVideos();
                this.updateStats();
                this.generateDailyDigest();
                this.loadingState.style.display = 'none';
            } else {
                this.loadingState.style.display = 'none';
                this.emptyState.style.display = 'block';
            }
        } catch (error) {
            console.error('Failed to load videos:', error);
            this.loadingState.style.display = 'none';
            this.emptyState.style.display = 'block';
        }
    }

    categorizeVideos() {
        this.videos.forEach(video => {
            const duration = this.parseDuration(video.duration);

            // Categorize by duration
            if (duration < 600) {
                video.category = 'quick';
            } else if (duration > 1800) {
                video.category = 'long';
            }

            // Check if outdated (simple heuristic - tutorials more than 2 years old)
            const title = video.title.toLowerCase();
            if (title.includes('tutorial') || title.includes('guide')) {
                // Would check upload date in real implementation
                video.category = video.category || 'normal';
            }

            video.category = video.category || 'normal';
        });
    }

    setCategory(category) {
        this.currentCategory = category;
        this.tabs.forEach(t => t.classList.toggle('active', t.dataset.category === category));
        this.renderVideos();
    }

    renderVideos() {
        this.filteredVideos = this.currentCategory === 'all'
            ? this.videos
            : this.videos.filter(v => v.category === this.currentCategory);

        if (this.filteredVideos.length === 0) {
            this.videoGrid.innerHTML = '<p class="no-videos">No videos in this category</p>';
            return;
        }

        this.videoGrid.innerHTML = this.filteredVideos.map(video => `
      <div class="video-card" data-video-id="${video.videoId}">
        <div class="video-thumbnail">
          <img src="${video.thumbnail}" alt="${video.title}">
          <span class="video-duration">${video.duration}</span>
          ${video.category !== 'normal' ? `<span class="video-category-badge ${video.category}">${video.category}</span>` : ''}
        </div>
        <div class="video-content">
          <div class="video-title">
            <a href="${video.url}" target="_blank">${video.title}</a>
          </div>
          <div class="video-channel">${video.channel}</div>
          <div class="video-actions">
            <button class="btn btn-ghost watch-btn">▶ Watch</button>
            <button class="btn btn-ghost remove-btn">Remove</button>
          </div>
        </div>
      </div>
    `).join('');

        // Bind card events
        this.videoGrid.querySelectorAll('.video-card').forEach(card => {
            card.querySelector('.watch-btn').addEventListener('click', () => {
                window.open(card.querySelector('a').href, '_blank');
            });
            card.querySelector('.remove-btn').addEventListener('click', () => {
                this.removeVideo(card.dataset.videoId);
            });
        });
    }

    generateDailyDigest() {
        // Get 3-5 recommended videos
        const quick = this.videos.filter(v => v.category === 'quick').slice(0, 2);
        const priority = this.videos.filter(v => v.category === 'priority').slice(0, 2);
        const recommended = [...priority, ...quick].slice(0, 4);

        if (recommended.length === 0) {
            return;
        }

        this.digestVideos.innerHTML = recommended.map(video => `
      <div class="digest-video" onclick="window.open('${video.url}', '_blank')">
        <img src="${video.thumbnail}" alt="${video.title}">
        <div class="digest-video-info">
          <div class="digest-video-title">${video.title}</div>
          <div class="digest-video-meta">${video.duration} • ${video.channel}</div>
        </div>
      </div>
    `).join('');
    }

    async organizeAll() {
        this.organizeBtn.disabled = true;
        this.organizeBtn.textContent = 'Organizing...';

        try {
            const response = await this.sendMessage({
                action: 'generatePlaylists',
                data: { videos: this.videos }
            });

            if (response.success) {
                alert('AI organization complete! Check your AI Playlists page.');
            }
        } catch (error) {
            console.error('Organization failed:', error);
        }

        this.organizeBtn.disabled = false;
        this.organizeBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <path d="M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z"/>
      </svg>
      AI Organize
    `;
    }

    removeVideo(videoId) {
        this.videos = this.videos.filter(v => v.videoId !== videoId);
        this.renderVideos();
        this.updateStats();

        // Update cache
        this.sendMessage({
            action: 'setCachedData',
            key: 'watchLater',
            data: this.videos,
            ttl: 60 * 60 * 1000
        });
    }

    updateStats() {
        this.totalVideos.textContent = this.videos.length;

        const totalSeconds = this.videos.reduce((sum, v) => sum + this.parseDuration(v.duration), 0);
        const hours = Math.round(totalSeconds / 3600 * 10) / 10;
        this.totalTime.textContent = hours;
    }

    sync() {
        window.open('https://www.youtube.com/playlist?list=WL', '_blank');
    }

    parseDuration(durationStr) {
        if (!durationStr) return 0;
        const parts = durationStr.split(':').reverse();
        let seconds = parseInt(parts[0]) || 0;
        if (parts[1]) seconds += parseInt(parts[1]) * 60;
        if (parts[2]) seconds += parseInt(parts[2]) * 3600;
        return seconds;
    }

    sendMessage(message) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(message, response => {
                if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
                else resolve(response || { success: false });
            });
        });
    }
}

document.addEventListener('DOMContentLoaded', () => new WatchLaterManager());
