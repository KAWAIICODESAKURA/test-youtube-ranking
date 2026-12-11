/**
 * YouTube Channel Ranking — Shared Data Helpers, Pagination & Profile Logic
 * Data source: global CHANNELS_DATA from channels-data.js
 */
(function (global) {
    'use strict';

    const ITEMS_PER_PAGE = 20;
    const AVATAR_BASE = 'img/channel/500x500/';
    const BANNER_BASE = 'img/channel/banner/';
    const DEFAULT_AVATAR = AVATAR_BASE + 'default-channel-thumbnail.jpg';
    const DEFAULT_BANNER = BANNER_BASE + 'default-channel-banner.jpg';

    function getRawChannels() {
        if (typeof CHANNELS_DATA === 'undefined' || !Array.isArray(CHANNELS_DATA)) {
            return [];
        }
        return CHANNELS_DATA;
    }

    /**
     * Returns channels sorted by subscribers descending with their global rank (1-based).
     */
    function getRankedChannels() {
        const sorted = getRawChannels()
            .slice()
            .sort(function (a, b) {
                return (b.subscribers || 0) - (a.subscribers || 0);
            });

        return sorted.map(function (channel, index) {
            return Object.assign({}, channel, {
                globalRank: index + 1
            });
        });
    }

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function sanitizeUrl(url) {
        if (!url || typeof url !== 'string') return null;
        try {
            const parsed = new URL(url.trim());
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                return parsed.href;
            }
            return null;
        } catch (e) {
            return null;
        }
    }

    function getAvatarPath(filename) {
        if (!filename) return DEFAULT_AVATAR;
        return AVATAR_BASE + filename;
    }

    function getBannerPath(filename) {
        if (!filename) return DEFAULT_BANNER;
        return BANNER_BASE + filename;
    }

    function formatNumber(num) {
        if (typeof num !== 'number' || Number.isNaN(num)) return '0';
        return new Intl.NumberFormat('vi-VN').format(num);
    }

    function formatCompactNumber(num) {
        if (typeof num !== 'number' || Number.isNaN(num)) return '0';
        if (num >= 1000000000) return (num / 1000000000).toFixed(2).replace(/\.00$/, '') + 'B';
        if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
        return String(num);
    }

    function formatDateVi(isoString) {
        if (!isoString) return 'Chưa cập nhật';
        const date = new Date(isoString);
        if (Number.isNaN(date.getTime())) return 'Chưa cập nhật';
        return new Intl.DateTimeFormat('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }).format(date);
    }

    function getYear(isoString) {
        if (!isoString) return '';
        const date = new Date(isoString);
        if (Number.isNaN(date.getTime())) return '';
        return String(date.getFullYear());
    }

    function getYearsActive(isoString) {
        if (!isoString) return '';
        const date = new Date(isoString);
        if (Number.isNaN(date.getTime())) return '';
        const now = new Date();
        let years = now.getFullYear() - date.getFullYear();
        const m = now.getMonth() - date.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < date.getDate())) {
            years--;
        }
        return years > 0 ? years + ' năm hoạt động' : 'Dưới 1 năm';
    }

    function displayHostPath(url) {
        const safe = sanitizeUrl(url);
        if (!safe) return '';
        try {
            const parsed = new URL(safe);
            const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname;
            return parsed.hostname.replace(/^www\./, '') + cleanPath;
        } catch (e) {
            return safe;
        }
    }

    function attachImageFallback(imgEl, fallbackSrc) {
        imgEl.addEventListener('error', function onErr() {
            imgEl.removeEventListener('error', onErr);
            if (imgEl.getAttribute('src') !== fallbackSrc) {
                imgEl.src = fallbackSrc;
            }
        });
    }

    /* =========================================================
       INDEX PAGE INITIALIZATION
       ========================================================= */
    function initRankingPage() {
        const tableBody = document.getElementById('ranking-tbody');
        if (!tableBody) return;

        const allChannels = getRankedChannels();
        const tabsContainer = document.getElementById('category-tabs');
        const paginationList = document.getElementById('pagination-list');
        const paginationInfo = document.getElementById('pagination-info');
        const paginationBar = document.getElementById('pagination-bar');
        const searchInput = document.getElementById('channel-search');
        const searchClearBtn = document.getElementById('search-clear-btn');
        const countStatusEl = document.getElementById('ranking-count-status');
        const liveRegion = document.getElementById('ranking-live-status');
        const tableWrapper = document.getElementById('ranking-table-wrapper');
        const emptyState = document.getElementById('empty-state');

        // Render top summary strip
        const totalChannelsEl = document.getElementById('stat-total-channels');
        const totalSubsEl = document.getElementById('stat-total-subs');
        const totalCategoriesEl = document.getElementById('stat-total-categories');

        const categoryCounts = new Map();
        let totalSubs = 0;
        allChannels.forEach(function (ch) {
            totalSubs += ch.subscribers || 0;
            const cat = ch.category || 'Other';
            categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
        });

        if (totalChannelsEl) totalChannelsEl.textContent = formatNumber(allChannels.length);
        if (totalSubsEl) totalSubsEl.textContent = formatCompactNumber(totalSubs);
        if (totalCategoriesEl) totalCategoriesEl.textContent = formatNumber(categoryCounts.size);

        // Read initial URL params
        const params = new URLSearchParams(window.location.search);
        const initialCategory = params.get('category') || 'ALL';
        const initialQuery = params.get('q') || '';
        const parsedPage = parseInt(params.get('page') || '1', 10);

        const state = {
            category: categoryCounts.has(initialCategory) ? initialCategory : 'ALL',
            query: initialQuery,
            page: Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1
        };

        if (searchInput && state.query) {
            searchInput.value = state.query;
            searchClearBtn.classList.add('visible');
        }

        function syncUrl(push) {
            const nextParams = new URLSearchParams();
            if (state.category !== 'ALL') nextParams.set('category', state.category);
            if (state.query.trim()) nextParams.set('q', state.query.trim());
            if (state.page > 1) nextParams.set('page', String(state.page));
            const queryStr = nextParams.toString();
            const newUrl = window.location.pathname + (queryStr ? '?' + queryStr : '');
            if (push) {
                window.history.pushState(Object.assign({}, state), '', newUrl);
            } else {
                window.history.replaceState(Object.assign({}, state), '', newUrl);
            }
        }

        function buildCategoryTabs() {
            if (!tabsContainer) return;
            tabsContainer.innerHTML = '';

            const sortedCats = Array.from(categoryCounts.entries()).sort(function (a, b) {
                return b[1] - a[1];
            });

            const items = [{ key: 'ALL', label: 'Tất cả', count: allChannels.length }].concat(
                sortedCats.map(function (entry) {
                    return { key: entry[0], label: entry[0], count: entry[1] };
                })
            );

            items.forEach(function (item) {
                const li = document.createElement('li');
                li.className = 'nav-item';
                li.setAttribute('role', 'presentation');

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'nav-link' + (state.category === item.key ? ' active' : '');
                btn.setAttribute('role', 'tab');
                btn.setAttribute('aria-selected', state.category === item.key ? 'true' : 'false');
                btn.dataset.category = item.key;
                btn.innerHTML =
                    escapeHtml(item.label) +
                    ' <span class="tab-count-badge">' +
                    escapeHtml(item.count) +
                    '</span>';

                btn.addEventListener('click', function () {
                    if (state.category === item.key) return;
                    state.category = item.key;
                    state.page = 1;
                    syncUrl(true);
                    render();
                });

                li.appendChild(btn);
                tabsContainer.appendChild(li);
            });
        }

        function updateActiveTabUI() {
            if (!tabsContainer) return;
            const buttons = tabsContainer.querySelectorAll('button.nav-link');
            buttons.forEach(function (btn) {
                const isActive = btn.dataset.category === state.category;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
        }

        function getFilteredChannels() {
            const q = state.query.trim().toLowerCase();
            return allChannels.filter(function (ch) {
                if (state.category !== 'ALL' && ch.category !== state.category) {
                    return false;
                }
                if (!q) return true;
                const haystack = (
                    (ch.name || '') +
                    ' ' +
                    (ch.handle || '') +
                    ' ' +
                    (ch.category || '') +
                    ' ' +
                    (ch.description || '')
                ).toLowerCase();
                return haystack.includes(q);
            });
        }

        function createRankCell(displayRank, globalRank) {
            const th = document.createElement('th');
            th.setAttribute('scope', 'row');

            const wrap = document.createElement('div');
            wrap.className = 'event-date';

            if (displayRank <= 3) {
                const medal = document.createElement('div');
                medal.className = 'rank-medal rank-' + displayRank;
                medal.textContent = '#' + displayRank;
                wrap.appendChild(medal);
            } else {
                const span = document.createElement('span');
                span.className = 'rank-num';
                span.textContent = '#' + displayRank;
                wrap.appendChild(span);
            }

            const label = document.createElement('p');
            label.className = 'rank-label';
            label.textContent =
                state.category === 'ALL' && !state.query.trim()
                    ? 'Hạng ' + displayRank
                    : 'BXH #' + globalRank;
            wrap.appendChild(label);

            th.appendChild(wrap);
            return th;
        }

        function renderPagination(totalItems, totalPages, startIndex, endIndex) {
            if (!paginationList || !paginationBar) return;

            if (totalItems === 0) {
                paginationBar.hidden = true;
                return;
            }
            paginationBar.hidden = false;

            if (paginationInfo) {
                paginationInfo.textContent =
                    'Hiển thị ' +
                    (startIndex + 1) +
                    '–' +
                    endIndex +
                    ' trong tổng số ' +
                    totalItems +
                    ' kênh (Trang ' +
                    state.page +
                    ' / ' +
                    totalPages +
                    ')';
            }

            paginationList.innerHTML = '';

            function appendPageItem(label, targetPage, opts) {
                const li = document.createElement('li');
                li.className = 'page-item';
                if (opts && opts.active) li.classList.add('active');
                if (opts && opts.disabled) li.classList.add('disabled');

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'page-link';
                btn.innerHTML = label;
                if (opts && opts.ariaLabel) btn.setAttribute('aria-label', opts.ariaLabel);
                if (opts && opts.active) btn.setAttribute('aria-current', 'page');
                if (opts && opts.disabled) {
                    btn.disabled = true;
                } else {
                    btn.addEventListener('click', function () {
                        if (targetPage === state.page) return;
                        state.page = targetPage;
                        syncUrl(true);
                        render();
                        if (tableWrapper) {
                            tableWrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                    });
                }

                li.appendChild(btn);
                paginationList.appendChild(li);
            }

            appendPageItem('&laquo; Trước', state.page - 1, {
                disabled: state.page <= 1,
                ariaLabel: 'Trang trước'
            });

            for (let p = 1; p <= totalPages; p++) {
                appendPageItem(String(p), p, {
                    active: p === state.page,
                    ariaLabel: 'Trang ' + p
                });
            }

            appendPageItem('Sau &raquo;', state.page + 1, {
                disabled: state.page >= totalPages,
                ariaLabel: 'Trang sau'
            });
        }

        function render() {
            updateActiveTabUI();
            const filtered = getFilteredChannels();
            const totalItems = filtered.length;
            const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));

            if (state.page > totalPages) {
                state.page = totalPages;
                syncUrl(false);
            }

            const startIndex = (state.page - 1) * ITEMS_PER_PAGE;
            const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, totalItems);
            const pageItems = filtered.slice(startIndex, endIndex);

            if (countStatusEl) {
                if (state.category === 'ALL' && !state.query.trim()) {
                    countStatusEl.textContent =
                        'Tổng cộng ' + totalItems + ' kênh · 20 kênh / trang · Sắp xếp theo Subscribers giảm dần';
                } else {
                    countStatusEl.textContent = 'Tìm thấy ' + totalItems + ' kênh phù hợp';
                }
            }

            tableBody.innerHTML = '';

            if (totalItems === 0) {
                if (tableWrapper) tableWrapper.hidden = true;
                if (emptyState) emptyState.hidden = false;
                renderPagination(0, 1, 0, 0);
                if (liveRegion) liveRegion.textContent = 'Không tìm thấy kênh YouTube nào phù hợp.';
                return;
            }

            if (tableWrapper) tableWrapper.hidden = false;
            if (emptyState) emptyState.hidden = true;

            const fragment = document.createDocumentFragment();

            pageItems.forEach(function (channel, idx) {
                const displayRank = startIndex + idx + 1;
                const profileHref =
                    'profile.html?id=' +
                    encodeURIComponent(channel.id) +
                    (state.page > 1 ? '&fromPage=' + state.page : '');

                const tr = document.createElement('tr');
                tr.className = 'inner-box';

                // Col 1: Rank
                tr.appendChild(createRankCell(displayRank, channel.globalRank));

                // Col 2: Avatar
                const tdAvatar = document.createElement('td');
                const imgWrap = document.createElement('div');
                imgWrap.className = 'event-img';
                const imgLink = document.createElement('a');
                imgLink.href = profileHref;
                imgLink.setAttribute('aria-label', 'Xem chi tiết kênh ' + channel.name);

                const img = document.createElement('img');
                img.src = getAvatarPath(channel.avatar);
                img.alt = 'Ảnh đại diện kênh ' + channel.name;
                img.width = 82;
                img.height = 82;
                if (idx < 2) {
                    img.setAttribute('fetchpriority', 'high');
                } else if (idx >= 5) {
                    img.loading = 'lazy';
                }
                attachImageFallback(img, DEFAULT_AVATAR);

                imgLink.appendChild(img);
                imgWrap.appendChild(imgLink);
                tdAvatar.appendChild(imgWrap);
                tr.appendChild(tdAvatar);

                // Col 3: Channel Info
                const tdInfo = document.createElement('td');
                const infoWrap = document.createElement('div');
                infoWrap.className = 'event-wrap';

                const h3 = document.createElement('h3');
                const titleLink = document.createElement('a');
                titleLink.href = profileHref;
                titleLink.textContent = channel.name;
                h3.appendChild(titleLink);
                infoWrap.appendChild(h3);

                const meta = document.createElement('div');
                meta.className = 'meta';

                const handleSpan = document.createElement('span');
                handleSpan.className = 'meta-handle';
                handleSpan.innerHTML =
                    '<i class="fa fa-user-circle-o mr-1" aria-hidden="true"></i>' +
                    escapeHtml(channel.handle || '');
                meta.appendChild(handleSpan);

                const catSpan = document.createElement('span');
                catSpan.className = 'meta-category';
                catSpan.innerHTML =
                    '<i class="fa fa-folder-open-o" aria-hidden="true"></i>' +
                    escapeHtml(channel.category || 'Khác');
                meta.appendChild(catSpan);

                const vidSpan = document.createElement('span');
                vidSpan.className = 'meta-videos';
                vidSpan.innerHTML =
                    '<i class="fa fa-video-camera mr-1" aria-hidden="true"></i>' +
                    escapeHtml(formatNumber(channel.videos_count || 0)) +
                    ' video';
                meta.appendChild(vidSpan);

                const yearStr = getYear(channel.published_at);
                if (yearStr) {
                    const yearSpan = document.createElement('span');
                    yearSpan.className = 'meta-videos';
                    yearSpan.innerHTML =
                        '<i class="fa fa-calendar-o mr-1" aria-hidden="true"></i>Tham gia ' +
                        escapeHtml(yearStr);
                    meta.appendChild(yearSpan);
                }

                infoWrap.appendChild(meta);

                if (channel.description) {
                    const descP = document.createElement('p');
                    descP.className = 'channel-desc-preview';
                    descP.textContent = channel.description;
                    infoWrap.appendChild(descP);
                }

                tdInfo.appendChild(infoWrap);
                tr.appendChild(tdInfo);

                // Col 4: Subscribers
                const tdSubs = document.createElement('td');
                const subBox = document.createElement('div');
                subBox.className = 'sub-stat';
                subBox.innerHTML =
                    '<span class="sub-formatted">' +
                    escapeHtml(channel.subscribers_formatted || formatCompactNumber(channel.subscribers)) +
                    '</span>' +
                    '<span class="sub-exact">' +
                    escapeHtml(formatNumber(channel.subscribers || 0)) +
                    ' sub</span>';
                tdSubs.appendChild(subBox);
                tr.appendChild(tdSubs);

                // Col 5: Action
                const tdAction = document.createElement('td');
                const btnWrap = document.createElement('div');
                btnWrap.className = 'primary-btn';
                const detailLink = document.createElement('a');
                detailLink.className = 'btn btn-detail btn-sm';
                detailLink.href = profileHref;
                detailLink.innerHTML =
                    'Xem chi tiết <i class="fa fa-angle-right ml-1" aria-hidden="true"></i>';
                btnWrap.appendChild(detailLink);
                tdAction.appendChild(btnWrap);
                tr.appendChild(tdAction);

                fragment.appendChild(tr);
            });

            tableBody.appendChild(fragment);
            renderPagination(totalItems, totalPages, startIndex, endIndex);

            if (liveRegion) {
                liveRegion.textContent =
                    'Đang hiển thị trang ' +
                    state.page +
                    ' trên ' +
                    totalPages +
                    ', gồm ' +
                    pageItems.length +
                    ' kênh.';
            }
        }

        // Search handlers
        if (searchInput) {
            searchInput.addEventListener('input', function () {
                state.query = searchInput.value;
                state.page = 1;
                if (searchClearBtn) {
                    searchClearBtn.classList.toggle('visible', Boolean(state.query));
                }
                syncUrl(false);
                render();
            });
        }

        if (searchClearBtn && searchInput) {
            searchClearBtn.addEventListener('click', function () {
                searchInput.value = '';
                state.query = '';
                state.page = 1;
                searchClearBtn.classList.remove('visible');
                syncUrl(false);
                render();
                searchInput.focus();
            });
        }

        const resetFilterBtn = document.getElementById('reset-filter-btn');
        if (resetFilterBtn) {
            resetFilterBtn.addEventListener('click', function () {
                state.category = 'ALL';
                state.query = '';
                state.page = 1;
                if (searchInput) searchInput.value = '';
                if (searchClearBtn) searchClearBtn.classList.remove('visible');
                syncUrl(true);
                render();
            });
        }

        window.addEventListener('popstate', function () {
            const p = new URLSearchParams(window.location.search);
            const cat = p.get('category') || 'ALL';
            state.category = categoryCounts.has(cat) ? cat : 'ALL';
            state.query = p.get('q') || '';
            const pg = parseInt(p.get('page') || '1', 10);
            state.page = Number.isFinite(pg) && pg >= 1 ? pg : 1;
            if (searchInput) searchInput.value = state.query;
            if (searchClearBtn) searchClearBtn.classList.toggle('visible', Boolean(state.query));
            render();
        });

        buildCategoryTabs();
        render();
    }

    /* =========================================================
       PROFILE PAGE INITIALIZATION
       ========================================================= */
    function initProfilePage() {
        const profileRoot = document.getElementById('profile-content');
        if (!profileRoot) return;

        const allChannels = getRankedChannels();
        const notFoundBox = document.getElementById('profile-not-found');
        const params = new URLSearchParams(window.location.search);
        const channelId = params.get('id');
        const fromPage = parseInt(params.get('fromPage') || '1', 10);
        const backHref =
            Number.isFinite(fromPage) && fromPage > 1 ? 'index.html?page=' + fromPage : 'index.html';

        let channel = null;
        if (channelId) {
            channel = allChannels.find(function (c) {
                return c.id === channelId;
            });
        } else if (allChannels.length > 0) {
            channel = allChannels[0];
        }

        if (!channel) {
            profileRoot.hidden = true;
            if (notFoundBox) notFoundBox.hidden = false;
            document.title = 'Không tìm thấy kênh — Bảng Xếp Hạng YouTube';
            return;
        }

        profileRoot.hidden = false;
        if (notFoundBox) notFoundBox.hidden = true;

        document.title = channel.name + ' (#' + channel.globalRank + ') — Chi tiết kênh YouTube';

        // Breadcrumb & Back links
        const breadcrumbName = document.getElementById('breadcrumb-channel-name');
        const breadcrumbCategory = document.getElementById('breadcrumb-category-link');
        const backBtn = document.getElementById('back-to-ranking-btn');
        if (breadcrumbName) breadcrumbName.textContent = channel.name;
        if (breadcrumbCategory) {
            breadcrumbCategory.textContent = channel.category || 'Bảng xếp hạng';
            breadcrumbCategory.href =
                'index.html?category=' + encodeURIComponent(channel.category || 'ALL');
        }
        if (backBtn) backBtn.href = backHref;

        // Banner
        const bannerImg = document.getElementById('channel-banner-img');
        if (bannerImg) {
            bannerImg.src = getBannerPath(channel.banner);
            bannerImg.alt = 'Ảnh bìa kênh ' + channel.name;
            attachImageFallback(bannerImg, DEFAULT_BANNER);
        }
        const bannerRankBadge = document.getElementById('banner-rank-badge');
        if (bannerRankBadge) {
            bannerRankBadge.innerHTML =
                '<i class="fa fa-trophy text-warning" aria-hidden="true"></i> Hạng #' +
                escapeHtml(channel.globalRank) +
                ' / ' +
                escapeHtml(allChannels.length);
        }
        const bannerCatBadge = document.getElementById('banner-category-badge');
        if (bannerCatBadge) {
            bannerCatBadge.textContent = channel.category || 'YouTube';
        }

        // Left Card: Avatar + Identity
        const avatarImg = document.getElementById('channel-avatar-img');
        if (avatarImg) {
            avatarImg.src = getAvatarPath(channel.avatar);
            avatarImg.alt = 'Ảnh đại diện ' + channel.name;
            attachImageFallback(avatarImg, DEFAULT_AVATAR);
        }

        const setText = function (id, text) {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };

        setText('profile-name', channel.name);
        setText('profile-handle', channel.handle || '');
        setText(
            'profile-subtitle',
            (channel.category || 'YouTube') +
                ' · ' +
                (channel.subscribers_formatted || formatCompactNumber(channel.subscribers)) +
                ' người đăng ký'
        );

        const ytBtn = document.getElementById('youtube-channel-btn');
        const safeYtUrl = sanitizeUrl(channel.url);
        if (ytBtn) {
            if (safeYtUrl) {
                ytBtn.href = safeYtUrl;
            } else {
                ytBtn.classList.add('disabled');
                ytBtn.setAttribute('aria-disabled', 'true');
            }
        }

        // Left Card 2: Social Links List
        const socialList = document.getElementById('social-links-list');
        if (socialList) {
            const socials = [
                {
                    label: 'YouTube',
                    icon: 'fa fa-youtube-play text-danger',
                    url: channel.url
                },
                {
                    label: 'Website',
                    icon: 'fa fa-globe text-info',
                    url: channel.website
                },
                {
                    label: 'Twitter / X',
                    icon: 'fa fa-twitter text-primary',
                    url: channel.twitter
                },
                {
                    label: 'Facebook',
                    icon: 'fa fa-facebook-square text-primary',
                    url: channel.facebook
                },
                {
                    label: 'TikTok',
                    icon: 'fa fa-music text-dark',
                    url: channel.tiktok
                }
            ];

            socialList.innerHTML = '';
            socials.forEach(function (item) {
                const li = document.createElement('li');
                li.className =
                    'list-group-item d-flex justify-content-between align-items-center flex-wrap social-link-row';

                const heading = document.createElement('h6');
                heading.className = 'mb-0';
                heading.innerHTML =
                    '<i class="' +
                    item.icon +
                    ' mr-2" aria-hidden="true"></i>' +
                    escapeHtml(item.label);
                li.appendChild(heading);

                const safeUrl = sanitizeUrl(item.url);
                if (safeUrl) {
                    const a = document.createElement('a');
                    a.href = safeUrl;
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    a.className = 'text-primary social-link-value';
                    a.title = safeUrl;
                    a.textContent = displayHostPath(safeUrl);
                    li.appendChild(a);
                } else {
                    const span = document.createElement('span');
                    span.className = 'text-muted small';
                    span.textContent = 'Chưa cập nhật';
                    li.appendChild(span);
                }

                socialList.appendChild(li);
            });
        }

        // Right Card 1: Full Channel Details
        setText('detail-name', channel.name);
        setText('detail-handle', channel.handle || 'Chưa cập nhật');
        setText('detail-id', channel.id);
        setText('detail-category', channel.category || 'Chưa phân loại');
        setText(
            'detail-subscribers',
            (channel.subscribers_formatted || formatCompactNumber(channel.subscribers)) +
                ' (' +
                formatNumber(channel.subscribers || 0) +
                ' người đăng ký)'
        );
        setText('detail-videos', formatNumber(channel.videos_count || 0) + ' video');
        setText(
            'detail-views',
            channel.view_count && channel.view_count > 0
                ? formatNumber(channel.view_count) + ' lượt xem'
                : 'Chưa cập nhật'
        );
        setText(
            'detail-published',
            formatDateVi(channel.published_at) +
                (getYearsActive(channel.published_at)
                    ? ' (' + getYearsActive(channel.published_at) + ')'
                    : '')
        );
        setText(
            'detail-description',
            channel.description && channel.description.trim()
                ? channel.description
                : 'Chưa có mô tả chi tiết cho kênh này.'
        );

        // Copy Channel ID button
        const copyIdBtn = document.getElementById('copy-id-btn');
        if (copyIdBtn) {
            copyIdBtn.addEventListener('click', function () {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(channel.id).then(function () {
                        copyIdBtn.textContent = 'Đã sao chép!';
                        setTimeout(function () {
                            copyIdBtn.textContent = 'Sao chép';
                        }, 1800);
                    });
                }
            });
        }

        // Right Bottom Card 1: Ranking & Performance Bars
        const metricsContainer = document.getElementById('channel-metrics-bars');
        if (metricsContainer) {
            const maxSubs = Math.max.apply(
                null,
                allChannels.map(function (c) {
                    return c.subscribers || 0;
                })
            );
            const maxVideos = Math.max.apply(
                null,
                allChannels.map(function (c) {
                    return c.videos_count || 0;
                })
            );

            const sameCat = allChannels.filter(function (c) {
                return c.category === channel.category;
            });
            const catRank =
                sameCat.findIndex(function (c) {
                    return c.id === channel.id;
                }) + 1;

            const globalPercentile = Math.max(
                5,
                Math.round(((allChannels.length - channel.globalRank + 1) / allChannels.length) * 100)
            );

            // Log scale for subscribers so non-MrBeast channels remain visibly comparable
            const subsLogPct =
                maxSubs > 0 && channel.subscribers > 0
                    ? Math.max(6, Math.round((Math.log10(channel.subscribers) / Math.log10(maxSubs)) * 100))
                    : 0;

            const videosLogPct =
                maxVideos > 0 && channel.videos_count > 0
                    ? Math.max(6, Math.round((Math.log10(channel.videos_count) / Math.log10(maxVideos)) * 100))
                    : 0;

            const catPercentile = Math.max(
                10,
                Math.round(((sameCat.length - catRank + 1) / sameCat.length) * 100)
            );

            const socialFields = [channel.url, channel.website, channel.facebook, channel.twitter, channel.tiktok];
            const socialCount = socialFields.filter(function (u) {
                return Boolean(sanitizeUrl(u));
            }).length;
            const socialPct = Math.round((socialCount / socialFields.length) * 100);

            const bars = [
                {
                    label: 'Vị trí trên BXH toàn hệ thống',
                    valueText: 'Hạng #' + channel.globalRank + ' / ' + allChannels.length,
                    pct: globalPercentile,
                    colorClass: 'bg-primary'
                },
                {
                    label: 'Vị trí trong thể loại ' + (channel.category || ''),
                    valueText: 'Hạng #' + catRank + ' / ' + sameCat.length,
                    pct: catPercentile,
                    colorClass: 'bg-info'
                },
                {
                    label: 'Quy mô Subscribers (thang log)',
                    valueText: channel.subscribers_formatted || formatCompactNumber(channel.subscribers),
                    pct: subsLogPct,
                    colorClass: 'bg-danger'
                },
                {
                    label: 'Kho nội dung Video (thang log)',
                    valueText: formatNumber(channel.videos_count || 0) + ' video',
                    pct: videosLogPct,
                    colorClass: 'bg-success'
                },
                {
                    label: 'Liên kết mạng xã hội',
                    valueText: socialCount + ' / 5 kênh',
                    pct: socialPct,
                    colorClass: 'bg-warning'
                }
            ];

            metricsContainer.innerHTML = '';
            bars.forEach(function (bar) {
                const row = document.createElement('div');
                row.className = 'mb-3';
                row.innerHTML =
                    '<div class="d-flex justify-content-between mb-1">' +
                    '<small class="font-weight-bold text-dark">' +
                    escapeHtml(bar.label) +
                    '</small>' +
                    '<small class="text-muted">' +
                    escapeHtml(bar.valueText) +
                    '</small>' +
                    '</div>' +
                    '<div class="progress" style="height: 7px;">' +
                    '<div class="progress-bar ' +
                    bar.colorClass +
                    '" role="progressbar" style="width: ' +
                    bar.pct +
                    '%" aria-valuenow="' +
                    bar.pct +
                    '" aria-valuemin="0" aria-valuemax="100"></div>' +
                    '</div>';
                metricsContainer.appendChild(row);
            });
        }

        // Right Bottom Card 2: Related Channels in Same Category
        const relatedContainer = document.getElementById('related-channels-list');
        if (relatedContainer) {
            let related = allChannels
                .filter(function (c) {
                    return c.category === channel.category && c.id !== channel.id;
                })
                .slice(0, 4);

            if (related.length === 0) {
                related = allChannels
                    .filter(function (c) {
                        return c.id !== channel.id;
                    })
                    .slice(0, 4);
            }

            relatedContainer.innerHTML = '';
            related.forEach(function (rel) {
                const a = document.createElement('a');
                a.className = 'related-channel-item';
                a.href = 'profile.html?id=' + encodeURIComponent(rel.id);

                const img = document.createElement('img');
                img.src = getAvatarPath(rel.avatar);
                img.alt = rel.name;
                img.width = 44;
                img.height = 44;
                img.loading = 'lazy';
                attachImageFallback(img, DEFAULT_AVATAR);

                const info = document.createElement('div');
                info.className = 'flex-grow-1 min-width-0';
                info.innerHTML =
                    '<div class="related-channel-name">' +
                    escapeHtml(rel.name) +
                    '</div>' +
                    '<div class="related-channel-meta">#' +
                    escapeHtml(rel.globalRank) +
                    ' · ' +
                    escapeHtml(rel.subscribers_formatted || formatCompactNumber(rel.subscribers)) +
                    ' sub · ' +
                    escapeHtml(rel.category || '') +
                    '</div>';

                a.appendChild(img);
                a.appendChild(info);
                relatedContainer.appendChild(a);
            });
        }

        // Prev / Next Rank Navigation
        const neighborNav = document.getElementById('neighbor-channels-nav');
        if (neighborNav) {
            neighborNav.innerHTML = '';
            const currentIdx = channel.globalRank - 1;
            const prevCh = currentIdx > 0 ? allChannels[currentIdx - 1] : null;
            const nextCh = currentIdx < allChannels.length - 1 ? allChannels[currentIdx + 1] : null;

            if (prevCh) {
                const prevLink = document.createElement('a');
                prevLink.className = 'btn btn-outline-primary btn-sm';
                prevLink.href = 'profile.html?id=' + encodeURIComponent(prevCh.id);
                prevLink.innerHTML =
                    '<i class="fa fa-arrow-left mr-1" aria-hidden="true"></i> #' +
                    escapeHtml(prevCh.globalRank) +
                    ' ' +
                    escapeHtml(prevCh.name);
                neighborNav.appendChild(prevLink);
            } else {
                neighborNav.appendChild(document.createElement('span'));
            }

            if (nextCh) {
                const nextLink = document.createElement('a');
                nextLink.className = 'btn btn-outline-primary btn-sm';
                nextLink.href = 'profile.html?id=' + encodeURIComponent(nextCh.id);
                nextLink.innerHTML =
                    '#' +
                    escapeHtml(nextCh.globalRank) +
                    ' ' +
                    escapeHtml(nextCh.name) +
                    ' <i class="fa fa-arrow-right ml-1" aria-hidden="true"></i>';
                neighborNav.appendChild(nextLink);
            }
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        initRankingPage();
        initProfilePage();
    });
})(window);
