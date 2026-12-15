// ===================================
// caRamel# Official Site - Main JavaScript
// Minimal Redesign
// ===================================

document.addEventListener('DOMContentLoaded', () => {
    initHeader();
    initMobileNav();
    initMixWorks();
    initInstagramPhotos();
    initCopyButtons();
    initScrollAnimations();
    initFixedCTA();
    initSmoothScroll();
});

// ===================================
// Header Scroll Effect
// ===================================
function initHeader() {
    const header = document.getElementById('header');
    if (!header) return;

    const updateHeader = () => {
        if (window.scrollY > 80) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    };

    window.addEventListener('scroll', updateHeader, { passive: true });
    updateHeader();
}

// ===================================
// Mobile Navigation
// ===================================
function initMobileNav() {
    const toggle = document.getElementById('nav-toggle');
    const menu = document.getElementById('nav-menu');

    if (!toggle || !menu) return;

    let savedScrollY = 0;

    function openMenu() {
        savedScrollY = window.scrollY;
        menu.classList.add('active');
        toggle.classList.add('active');
        document.body.style.position = 'fixed';
        document.body.style.top = `-${savedScrollY}px`;
        document.body.style.left = '0';
        document.body.style.right = '0';
        document.body.style.overflow = 'hidden';
    }

    function closeMenu() {
        menu.classList.remove('active');
        toggle.classList.remove('active');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.overflow = '';
        window.scrollTo(0, savedScrollY);
    }

    toggle.addEventListener('click', () => {
        if (menu.classList.contains('active')) {
            closeMenu();
        } else {
            openMenu();
        }
    });

    // Close when clicking a link
    menu.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
            closeMenu();
        });
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
        if (!menu.contains(e.target) && !toggle.contains(e.target) && menu.classList.contains('active')) {
            closeMenu();
        }
    });

    // Accessibility: reflect state
    new MutationObserver(() => {
        toggle.setAttribute('aria-expanded', menu.classList.contains('active') ? 'true' : 'false');
    }).observe(menu, { attributes: true, attributeFilter: ['class'] });
}

// ===================================
// Mix Works (新着 / 再生数順)
// データ: assets/data/mix-works.js（scripts/update-mix-works.mjs で自動生成）
// ===================================
const WORKS_SHOW = 6;

function formatViews(n) {
    if (!n) return '';
    if (n >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}億回再生`;
    if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}万回再生`;
    return `${n.toLocaleString('ja-JP')}回再生`;
}

function formatDate(s) {
    if (!s) return '';
    const [y, m, d] = s.split('-');
    return `${y}.${m}.${d}`;
}

function escapeHtml(s = '') {
    return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function initMixWorks() {
    const grid = document.getElementById('works-grid');
    if (!grid) return;

    const data = window.MIX_WORKS;
    const fallback = document.getElementById('works-fallback');
    const tabs = document.querySelectorAll('[data-works-tab]');

    if (!data || !data.recent || !data.recent.length) {
        // データが無ければプレイリスト埋め込みに切り替え
        grid.hidden = true;
        tabs.forEach(t => (t.parentElement.hidden = true));
        if (fallback) fallback.hidden = false;
        return;
    }

    // 実績数をヒーローに反映（10本単位で切り捨て）
    const totalEl = document.querySelector('[data-works-total]');
    if (totalEl && data.total >= 10) {
        totalEl.innerHTML = `${Math.floor(data.total / 10) * 10}<small>+</small>`;
    }

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'works-expand';
    moreBtn.textContent = 'さらに表示';
    moreBtn.addEventListener('click', () => {
        grid.classList.add('is-expanded');
        moreBtn.hidden = true;
    });
    grid.after(moreBtn);

    function render(kind) {
        const list = (data[kind] || []).slice(0, WORKS_SHOW);
        grid.innerHTML = list.map((v, i) => {
            const meta = kind === 'popular'
                ? [formatViews(v.views), v.channel].filter(Boolean)
                : [formatDate(v.published), v.channel].filter(Boolean);
            return `
            <article class="work-card">
                <button type="button" class="work-card__media" data-video="${escapeHtml(v.id)}" aria-label="${escapeHtml(v.title)} を再生">
                    <img src="https://i.ytimg.com/vi/${escapeHtml(v.id)}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360">
                    <span class="work-card__play" aria-hidden="true"></span>
                    ${kind === 'popular' ? `<span class="work-card__rank">#${i + 1}</span>` : ''}
                </button>
                <div class="work-card__body">
                    <h3 class="work-card__title">${escapeHtml(v.title)}</h3>
                    <p class="work-card__meta">${meta.map(escapeHtml).join(' ・ ')}</p>
                </div>
            </article>`;
        }).join('');
        grid.classList.remove('is-expanded');
        moreBtn.hidden = list.length <= 4;
    }

    // クリックでその場で再生（軽量化のため、クリックされるまで iframe を読み込まない）
    grid.addEventListener('click', (e) => {
        const btn = e.target.closest('.work-card__media');
        if (!btn || btn.querySelector('iframe')) return;
        const id = btn.dataset.video;
        btn.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0" title="YouTube video player" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
    });

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => {
                const active = t === tab;
                t.classList.toggle('is-active', active);
                t.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            render(tab.dataset.worksTab);
        });
    });

    render('recent');
}

// ===================================
// Instagram Photo Works (横スクロール／カルーセル + 拡大ライトボックス)
// データ: assets/data/instagram-photos.js（scripts/update-instagram.mjs で自動生成）
// ===================================
function safeHttpUrl(url, fallback) {
    return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : fallback;
}

function formatCardCaption(caption = '') {
    const lines = String(caption)
        .replace(/[\u200B-\u200F\u2060-\u206F\uFEFF]/g, '')
        .split(/\r?\n/)
        .map(l => l.replace(/^\.+/, '').trim())
        .filter(l => l && !/^[─━\-_=]+$/.test(l) && !/^#/.test(l));
    if (!lines.length) return '';
    return lines.length >= 2 ? `${lines[0]} — ${lines[1]}` : lines[0];
}

function initInstagramPhotos() {
    const track = document.getElementById('ig-carousel');
    const wrap = document.getElementById('ig-carousel-wrap');
    const controls = document.getElementById('ig-controls');
    const fallback = document.getElementById('ig-fallback');
    if (!track || !wrap) return;

    const data = window.INSTAGRAM_PHOTOS;
    const posts = Array.isArray(data?.posts) ? data.posts.filter(p => p && p.image) : [];
    if (!posts.length) return;

    const username = data.username || 'carameltp_cam';
    const profileUrl = `https://www.instagram.com/${encodeURIComponent(username)}/`;

    if (fallback) fallback.hidden = true;
    wrap.hidden = false;
    if (controls) controls.hidden = false;

    const prevBtn = document.getElementById('ig-prev');
    const nextBtn = document.getElementById('ig-next');
    const counterEl = document.getElementById('ig-counter');

    // カード描画
    track.innerHTML = posts.map((post, idx) => {
        const images = Array.isArray(post.images) && post.images.length ? post.images : [post.image];
        const firstLine = formatCardCaption(post.caption);
        const dateStr = formatDate(post.date);
        const altText = firstLine
            ? firstLine.slice(0, 60)
            : `@${username} の写真${dateStr ? ` (${dateStr})` : ''}`;

        let badge = '';
        if (post.mediaType === 'VIDEO') {
            badge = `<span class="ig-card__badge" aria-label="動画投稿"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>Video</span>`;
        } else if (images.length > 1) {
            badge = `<span class="ig-card__badge" aria-label="複数枚投稿 ${images.length}枚"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="7" width="13" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/></svg>${images.length}</span>`;
        }

        return `
        <button type="button" class="ig-card" data-ig-index="${idx}" aria-label="${escapeHtml(altText)} を拡大表示">
            <div class="ig-card__media">
                <img src="${escapeHtml(post.image)}" alt="${escapeHtml(altText)}" loading="lazy" decoding="async">
                ${badge}
            </div>
            ${(dateStr || firstLine) ? `
            <div class="ig-card__body">
                ${dateStr ? `<time class="ig-card__date" datetime="${escapeHtml(post.date)}">${escapeHtml(dateStr)}</time>` : ''}
                ${firstLine ? `<span class="ig-card__caption">${escapeHtml(firstLine)}</span>` : ''}
            </div>` : ''}
        </button>`;
    }).join('');

    // カルーセルのスクロール制御と状態更新
    let rafId = 0;
    function updateCarouselState() {
        rafId = 0;
        const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
        const atStart = track.scrollLeft <= 2;
        const atEnd = maxScroll <= 2 || track.scrollLeft >= maxScroll - 2;
        if (prevBtn) prevBtn.disabled = atStart;
        if (nextBtn) nextBtn.disabled = atEnd;

        if (counterEl) {
            const firstCard = track.querySelector('.ig-card');
            if (firstCard) {
                const gap = parseFloat(getComputedStyle(track).gap) || 16;
                const step = firstCard.offsetWidth + gap;
                const startIdx = Math.min(posts.length, Math.max(1, Math.round(track.scrollLeft / step) + 1));
                const visibleCount = Math.max(1, Math.floor((track.clientWidth + gap) / step));
                const endIdx = Math.min(posts.length, startIdx + visibleCount - 1);
                counterEl.textContent = startIdx === endIdx
                    ? `${startIdx} / ${posts.length}`
                    : `${startIdx}–${endIdx} / ${posts.length}`;
            }
        }
    }

    function scheduleStateUpdate() {
        if (!rafId) rafId = requestAnimationFrame(updateCarouselState);
    }

    function scrollByPage(direction) {
        const amount = Math.max(240, Math.round(track.clientWidth * 0.78));
        track.scrollBy({ left: direction * amount, behavior: 'smooth' });
    }

    if (prevBtn) prevBtn.addEventListener('click', () => scrollByPage(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => scrollByPage(1));
    track.addEventListener('scroll', scheduleStateUpdate, { passive: true });
    window.addEventListener('resize', scheduleStateUpdate, { passive: true });

    track.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            scrollByPage(-1);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            scrollByPage(1);
        }
    });

    // PCマウスドラッグによる横スクロール
    let isPointerDown = false;
    let isDragged = false;
    let dragStartX = 0;
    let dragStartScroll = 0;

    track.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        isPointerDown = true;
        isDragged = false;
        dragStartX = e.clientX;
        dragStartScroll = track.scrollLeft;
    });

    window.addEventListener('pointermove', (e) => {
        if (!isPointerDown) return;
        const dx = e.clientX - dragStartX;
        if (!isDragged && Math.abs(dx) > 8) {
            isDragged = true;
            track.classList.add('is-dragging');
        }
        if (isDragged) {
            track.scrollLeft = dragStartScroll - dx;
        }
    });

    window.addEventListener('pointerup', () => {
        if (!isPointerDown) return;
        isPointerDown = false;
        track.classList.remove('is-dragging');
        if (isDragged) {
            setTimeout(() => { isDragged = false; }, 0);
        }
    });

    updateCarouselState();

    // ライトボックス拡大表示
    const dialog = document.getElementById('ig-lightbox');
    if (!dialog) return;

    const lbImg = document.getElementById('ig-lb-img');
    const lbStage = document.getElementById('ig-lb-stage');
    const lbClose = document.getElementById('ig-lb-close');
    const lbSlidePrev = document.getElementById('ig-lb-slide-prev');
    const lbSlideNext = document.getElementById('ig-lb-slide-next');
    const lbDots = document.getElementById('ig-lb-dots');
    const lbAccount = document.getElementById('ig-lb-account');
    const lbDate = document.getElementById('ig-lb-date');
    const lbCaption = document.getElementById('ig-lb-caption');
    const lbVideoNote = document.getElementById('ig-lb-video-note');
    const lbLink = document.getElementById('ig-lb-link');
    const lbPostPrev = document.getElementById('ig-lb-post-prev');
    const lbPostNext = document.getElementById('ig-lb-post-next');
    const lbPostPos = document.getElementById('ig-lb-post-pos');

    let activePostIndex = 0;
    let activeSlideIndex = 0;
    let lastTrigger = null;

    function getPostImages(post) {
        return Array.isArray(post.images) && post.images.length ? post.images : [post.image];
    }

    function preloadImage(src) {
        if (!src) return;
        const img = new Image();
        img.src = src;
    }

    function renderLightbox() {
        const post = posts[activePostIndex];
        if (!post) return;

        const images = getPostImages(post);
        activeSlideIndex = Math.min(Math.max(0, activeSlideIndex), images.length - 1);
        const currentSrc = images[activeSlideIndex];

        lbImg.src = currentSrc;
        lbImg.alt = post.caption ? post.caption.split(/\r?\n/)[0].slice(0, 80) : `@${username} の写真`;

        if (lbAccount) {
            lbAccount.textContent = `@${username}`;
            lbAccount.href = profileUrl;
        }
        if (lbDate) {
            lbDate.textContent = formatDate(post.date);
            lbDate.setAttribute('datetime', post.date || '');
        }
        if (lbCaption) {
            const cap = (post.caption || '').trim();
            lbCaption.textContent = cap;
            lbCaption.hidden = !cap;
        }
        if (lbVideoNote) {
            lbVideoNote.hidden = post.mediaType !== 'VIDEO';
        }
        if (lbLink) {
            lbLink.href = safeHttpUrl(post.permalink, profileUrl);
            lbLink.textContent = post.mediaType === 'VIDEO' ? 'Instagram で動画を見る' : 'Instagram で見る';
        }

        // 複数枚投稿のスライド切替UI
        const hasMultiple = images.length > 1;
        if (lbSlidePrev) {
            lbSlidePrev.hidden = !hasMultiple;
            lbSlidePrev.disabled = activeSlideIndex <= 0;
        }
        if (lbSlideNext) {
            lbSlideNext.hidden = !hasMultiple;
            lbSlideNext.disabled = activeSlideIndex >= images.length - 1;
        }
        if (lbDots) {
            lbDots.hidden = !hasMultiple;
            lbDots.innerHTML = hasMultiple
                ? images.map((_, i) =>
                    `<button type="button" class="ig-lightbox__dot${i === activeSlideIndex ? ' is-active' : ''}" data-slide-index="${i}" aria-label="${i + 1}枚目の画像"></button>`
                ).join('')
                : '';
        }

        // 投稿間移動UI
        if (lbPostPrev) lbPostPrev.disabled = activePostIndex <= 0;
        if (lbPostNext) lbPostNext.disabled = activePostIndex >= posts.length - 1;
        if (lbPostPos) lbPostPos.textContent = `${activePostIndex + 1} / ${posts.length}`;

        // 次画像を先読み
        if (images[activeSlideIndex + 1]) preloadImage(images[activeSlideIndex + 1]);
        else if (posts[activePostIndex + 1]) preloadImage(posts[activePostIndex + 1].image);
    }

    function openLightbox(index, triggerEl) {
        activePostIndex = index;
        activeSlideIndex = 0;
        lastTrigger = triggerEl || null;
        renderLightbox();
        document.body.style.overflow = 'hidden';
        if (typeof dialog.showModal === 'function') {
            dialog.showModal();
        } else {
            dialog.setAttribute('open', '');
        }
    }

    function closeLightbox() {
        if (typeof dialog.close === 'function' && dialog.open) {
            dialog.close();
        } else {
            dialog.removeAttribute('open');
            document.body.style.overflow = '';
        }
    }

    function stepSlideOrPost(delta) {
        const images = getPostImages(posts[activePostIndex]);
        const nextSlide = activeSlideIndex + delta;
        if (nextSlide >= 0 && nextSlide < images.length) {
            activeSlideIndex = nextSlide;
            renderLightbox();
            return;
        }
        const nextPost = activePostIndex + delta;
        if (nextPost >= 0 && nextPost < posts.length) {
            activePostIndex = nextPost;
            const targetImages = getPostImages(posts[activePostIndex]);
            activeSlideIndex = delta < 0 ? targetImages.length - 1 : 0;
            renderLightbox();
        }
    }

    track.addEventListener('click', (e) => {
        if (isDragged) return;
        const card = e.target.closest('.ig-card');
        if (!card) return;
        const idx = Number(card.dataset.igIndex);
        if (Number.isInteger(idx) && posts[idx]) {
            openLightbox(idx, card);
        }
    });

    if (lbClose) lbClose.addEventListener('click', closeLightbox);

    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) closeLightbox();
    });

    dialog.addEventListener('close', () => {
        document.body.style.overflow = '';
        if (lastTrigger && typeof lastTrigger.focus === 'function') {
            lastTrigger.focus();
        }
    });

    if (lbSlidePrev) {
        lbSlidePrev.addEventListener('click', () => {
            if (activeSlideIndex > 0) {
                activeSlideIndex--;
                renderLightbox();
            }
        });
    }

    if (lbSlideNext) {
        lbSlideNext.addEventListener('click', () => {
            const images = getPostImages(posts[activePostIndex]);
            if (activeSlideIndex < images.length - 1) {
                activeSlideIndex++;
                renderLightbox();
            }
        });
    }

    if (lbDots) {
        lbDots.addEventListener('click', (e) => {
            const dot = e.target.closest('.ig-lightbox__dot');
            if (!dot) return;
            const i = Number(dot.dataset.slideIndex);
            if (Number.isInteger(i)) {
                activeSlideIndex = i;
                renderLightbox();
            }
        });
    }

    if (lbPostPrev) {
        lbPostPrev.addEventListener('click', () => {
            if (activePostIndex > 0) {
                activePostIndex--;
                activeSlideIndex = 0;
                renderLightbox();
            }
        });
    }

    if (lbPostNext) {
        lbPostNext.addEventListener('click', () => {
            if (activePostIndex < posts.length - 1) {
                activePostIndex++;
                activeSlideIndex = 0;
                renderLightbox();
            }
        });
    }

    dialog.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            stepSlideOrPost(-1);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            stepSlideOrPost(1);
        }
    });

    // スマホスワイプ対応（ステージ上）
    if (lbStage) {
        let touchStartX = 0;
        let touchStartY = 0;
        lbStage.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
        }, { passive: true });

        lbStage.addEventListener('touchend', (e) => {
            if (!e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - touchStartX;
            const dy = e.changedTouches[0].clientY - touchStartY;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                stepSlideOrPost(dx < 0 ? 1 : -1);
            }
        }, { passive: true });
    }
}

// ===================================
// Copy Buttons (依頼テンプレート / クレジット)
// ===================================
function initCopyButtons() {
    document.querySelectorAll('[data-copy-target]').forEach(btn => {
        btn.addEventListener('click', async () => {
            const target = document.querySelector(btn.dataset.copyTarget);
            if (!target) return;
            const text = target.innerText.trim();
            try {
                await navigator.clipboard.writeText(text);
            } catch {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            const label = btn.textContent;
            btn.textContent = 'コピーしました';
            btn.classList.add('is-copied');
            setTimeout(() => {
                btn.textContent = label;
                btn.classList.remove('is-copied');
            }, 1800);
        });
    });
}

// ===================================
// Scroll Animations (IntersectionObserver)
// ===================================
function initScrollAnimations() {
    const elements = document.querySelectorAll('.fade-in');
    if (!elements.length) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.1,
        rootMargin: '0px 0px -40px 0px'
    });

    elements.forEach(el => observer.observe(el));
}

// ===================================
// Fixed CTA Button
// ===================================
function initFixedCTA() {
    const cta = document.getElementById('fixed-cta');
    const hero = document.getElementById('hero');

    if (!cta || !hero) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                cta.classList.remove('visible');
            } else {
                cta.classList.add('visible');
            }
        });
    }, {
        threshold: 0.1
    });

    observer.observe(hero);
}

// ===================================
// Smooth Scroll for Anchor Links
// ===================================
function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const targetId = this.getAttribute('href');
            if (targetId === '#') return;

            e.preventDefault();
            const target = document.querySelector(targetId);
            if (target) {
                const headerOffset = 80;
                const elementPosition = target.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.scrollY - headerOffset;

                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });
}
