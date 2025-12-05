// Dashboard - Subscription Manager Logic
// Handles loading, filtering, analyzing, and managing subscriptions

class SubscriptionManager {
    constructor() {
        this.channels = [];
        this.filteredChannels = [];
        this.selectedChannels = new Set();
        this.isLoading = false;

        this.init();
    }

    async init() {
        this.bindElements();
        this.bindEvents();
        await this.loadChannels();
    }

    bindElements() {
        // Stats
        this.totalSubs = document.getElementById('totalSubs');
        this.keepCount = document.getElementById('keepCount');
        this.unsubCountStat = document.getElementById('unsubCount');

        // Grid and states
        this.channelGrid = document.getElementById('channelGrid');
        this.loadingState = document.getElementById('loadingState');
        this.emptyState = document.getElementById('emptyState');

        // Actions
        this.refreshBtn = document.getElementById('refreshBtn');
        this.analyzeBtn = document.getElementById('analyzeBtn');
        this.selectAllBtn = document.getElementById('selectAllBtn');
        this.bulkUnsubBtn = document.getElementById('bulkUnsubBtn');
        this.selectedCountSpan = document.getElementById('selectedCount');

        // Filters
        this.searchInput = document.getElementById('searchInput');
        this.sortBy = document.getElementById('sortBy');
        this.filterBy = document.getElementById('filterBy');

        // Modal
        this.unsubModal = document.getElementById('unsubModal');
        this.unsubCount2 = document.getElementById('unsubCount2');
        this.cancelUnsubBtn = document.getElementById('cancelUnsubBtn');
        this.confirmUnsubBtn = document.getElementById('confirmUnsubBtn');
    }

    bindEvents() {
        this.refreshBtn.addEventListener('click', () => this.refreshChannels());
        this.analyzeBtn.addEventListener('click', () => this.analyzeAllChannels());
        this.selectAllBtn.addEventListener('click', () => this.toggleSelectAll());
        this.bulkUnsubBtn.addEventListener('click', () => this.showUnsubModal());

        this.searchInput.addEventListener('input', () => this.applyFilters());
        this.sortBy.addEventListener('change', () => this.applyFilters());
        this.filterBy.addEventListener('change', () => this.applyFilters());

        this.cancelUnsubBtn.addEventListener('click', () => this.hideUnsubModal());
        this.confirmUnsubBtn.addEventListener('click', () => this.confirmUnsubscribe());
    }

    async loadChannels() {
        this.setLoading(true);

        try {
            // Try to get cached channels from storage
            const response = await this.sendMessage({
                action: 'getCachedData',
                key: 'subscriptions'
            });

            if (response.success && response.data && response.data.length > 0) {
                this.channels = response.data;
                this.applyFilters();
                this.updateStats();
                this.setLoading(false);
            } else {
                // No cached data - show empty state
                this.setLoading(false);
                this.showEmpty();
            }
        } catch (error) {
            console.error('Failed to load channels:', error);
            this.setLoading(false);
            this.showEmpty();
        }
    }

    async refreshChannels() {
        // Open YouTube subscriptions page in new tab to trigger scraping
        window.open('https://www.youtube.com/feed/channels', '_blank');
    }

    async analyzeAllChannels() {
        if (this.channels.length === 0) return;

        this.analyzeBtn.disabled = true;
        this.analyzeBtn.textContent = 'Analyzing...';

        try {
            const response = await this.sendMessage({
                action: 'analyzeChannels',
                data: this.channels.map(c => ({
                    channelId: c.channelId,
                    name: c.name,
                    watchedCount: c.watchedCount || 0,
                    totalVideos: c.totalVideos || 10,
                    lastWatched: c.lastWatched || 'Unknown'
                }))
            });

            if (response.success && response.data.recommendations) {
                // Apply recommendations to channels
                response.data.recommendations.forEach(rec => {
                    const channel = this.channels.find(c => c.channelId === rec.channelId);
                    if (channel) {
                        channel.recommendation = rec.recommendation;
                        channel.recommendationReason = rec.reason;
                    }
                });

                // Re-render and update
                this.applyFilters();
                this.updateStats();
            }
        } catch (error) {
            console.error('Analysis failed:', error);
        }

        this.analyzeBtn.disabled = false;
        this.analyzeBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"/>
      </svg>
      Analyze All
    `;
    }

    applyFilters() {
        const searchTerm = this.searchInput.value.toLowerCase();
        const sortKey = this.sortBy.value;
        const filterValue = this.filterBy.value;

        // Filter
        this.filteredChannels = this.channels.filter(channel => {
            const matchesSearch = channel.name.toLowerCase().includes(searchTerm);
            const matchesFilter = filterValue === 'all' ||
                channel.recommendation === filterValue;
            return matchesSearch && matchesFilter;
        });

        // Sort
        this.filteredChannels.sort((a, b) => {
            switch (sortKey) {
                case 'watchRate':
                    return (b.watchRate || 0) - (a.watchRate || 0);
                case 'lastWatched':
                    return new Date(b.lastWatched || 0) - new Date(a.lastWatched || 0);
                case 'name':
                    return a.name.localeCompare(b.name);
                case 'recommendation':
                    const order = { 'unsubscribe': 0, 'occasional': 1, 'keep': 2 };
                    return (order[a.recommendation] || 2) - (order[b.recommendation] || 2);
                default:
                    return 0;
            }
        });

        this.renderChannels();
    }

    renderChannels() {
        if (this.filteredChannels.length === 0) {
            this.channelGrid.innerHTML = '';
            this.emptyState.style.display = 'block';
            return;
        }

        this.emptyState.style.display = 'none';
        this.channelGrid.innerHTML = this.filteredChannels.map(channel =>
            this.createChannelCard(channel)
        ).join('');

        // Bind card events
        this.channelGrid.querySelectorAll('.channel-card').forEach(card => {
            const channelId = card.dataset.channelId;

            card.querySelector('.card-checkbox').addEventListener('change', (e) => {
                this.toggleChannelSelection(channelId, e.target.checked);
            });

            card.querySelector('.view-btn')?.addEventListener('click', () => {
                window.open(`https://www.youtube.com/channel/${channelId}`, '_blank');
            });

            card.querySelector('.unsub-btn')?.addEventListener('click', () => {
                this.selectedChannels.clear();
                this.selectedChannels.add(channelId);
                this.showUnsubModal();
            });
        });
    }

    createChannelCard(channel) {
        const isSelected = this.selectedChannels.has(channel.channelId);
        const watchRate = channel.watchRate || 0;
        const watchRateClass = watchRate > 50 ? 'good' : watchRate > 20 ? 'medium' : 'bad';
        const recommendation = channel.recommendation || 'keep';

        return `
      <div class="channel-card ${isSelected ? 'selected' : ''}" 
           data-channel-id="${channel.channelId}">
        <input type="checkbox" class="card-checkbox" ${isSelected ? 'checked' : ''}>
        
        <div class="card-header">
          <img src="${channel.thumbnail || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="%23333"/></svg>'}" 
               alt="${channel.name}" 
               class="channel-avatar">
          <div class="channel-info">
            <div class="channel-name">
              <a href="https://www.youtube.com/channel/${channel.channelId}" target="_blank">
                ${channel.name}
              </a>
            </div>
            <div class="channel-subs">${channel.subscriberCount || ''}</div>
          </div>
        </div>
        
        <div class="card-stats">
          <div class="stat-item">
            <span class="value ${watchRateClass}">${watchRate}%</span>
            <span class="label">Watch Rate</span>
          </div>
          <div class="stat-item">
            <span class="value">${channel.lastWatched || 'Never'}</span>
            <span class="label">Last Watched</span>
          </div>
        </div>
        
        <div class="card-recommendation">
          <span class="recommendation-badge ${recommendation}">${recommendation}</span>
          <span class="recommendation-reason">${channel.recommendationReason || 'Not analyzed yet'}</span>
        </div>
        
        <div class="card-actions">
          <button class="btn btn-ghost view-btn">View Channel</button>
          <button class="btn btn-danger unsub-btn">Unsubscribe</button>
        </div>
      </div>
    `;
    }

    toggleChannelSelection(channelId, selected) {
        if (selected) {
            this.selectedChannels.add(channelId);
        } else {
            this.selectedChannels.delete(channelId);
        }
        this.updateBulkActionState();
    }

    toggleSelectAll() {
        const allSelected = this.selectedChannels.size === this.filteredChannels.length;

        if (allSelected) {
            this.selectedChannels.clear();
        } else {
            this.filteredChannels.forEach(c => this.selectedChannels.add(c.channelId));
        }

        this.renderChannels();
        this.updateBulkActionState();
    }

    updateBulkActionState() {
        const count = this.selectedChannels.size;
        this.selectedCountSpan.textContent = count;
        this.bulkUnsubBtn.disabled = count === 0;
    }

    showUnsubModal() {
        this.unsubCount2.textContent = this.selectedChannels.size;
        this.unsubModal.classList.add('active');
    }

    hideUnsubModal() {
        this.unsubModal.classList.remove('active');
    }

    async confirmUnsubscribe() {
        // Note: Actually unsubscribing requires clicking on YouTube
        // For now, we'll just mark them as unsubscribed locally

        const channelIds = Array.from(this.selectedChannels);

        // Remove from local data
        this.channels = this.channels.filter(c => !channelIds.includes(c.channelId));
        this.selectedChannels.clear();

        // Update cache
        await this.sendMessage({
            action: 'setCachedData',
            key: 'subscriptions',
            data: this.channels,
            ttl: 24 * 60 * 60 * 1000
        });

        this.applyFilters();
        this.updateStats();
        this.hideUnsubModal();

        // Show instruction to user
        alert(`To complete unsubscription, visit each channel and click "Unsubscribe". 
           
Channels marked for removal: ${channelIds.length}

(Automatic unsubscription requires YouTube page interaction)`);
    }

    updateStats() {
        const total = this.channels.length;
        const keep = this.channels.filter(c => c.recommendation === 'keep').length;
        const unsub = this.channels.filter(c => c.recommendation === 'unsubscribe').length;

        this.totalSubs.textContent = total;
        this.keepCount.textContent = keep || '--';
        this.unsubCountStat.textContent = unsub || '--';
    }

    setLoading(loading) {
        this.isLoading = loading;
        this.loadingState.style.display = loading ? 'block' : 'none';
    }

    showEmpty() {
        this.channelGrid.innerHTML = '';
        this.emptyState.style.display = 'block';
    }

    sendMessage(message) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(message, response => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                } else {
                    resolve(response || { success: false });
                }
            });
        });
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    new SubscriptionManager();
});
