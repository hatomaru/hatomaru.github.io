// works-renderer.js
let worksData = [];
const itemsPerPage = 6;
let currentPage = 1;

let presentationsData = [];
const presentationItemsPerPage = 3;
let currentPresentationPage = 1;

const remoteThumbnailCache = new Map();
function imageAlt(title) {
    return String(title).replace(/<[^>]*>/g, " ").replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}
const transparentPixel =
    "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=";

function getRemoteThumbnailSource(payload) {
    const data = payload && payload.data ? payload.data : null;
    return (
        data?.image?.url ||
        data?.image?.secureUrl ||
        data?.logo?.url ||
        data?.screenshot?.url ||
        data?.thumbnail?.url ||
        ""
    );
}

function applyRemoteThumbnail(img, src) {
    img.src = src;
    img.loading = "lazy";
    img.decoding = "async";
}

function ensureRemoteThumbnail(img, href) {
    if (!href) return Promise.resolve();
    const cached = remoteThumbnailCache.get(href);
    if (typeof cached === "string") {
            if (cached) applyRemoteThumbnail(img, cached);
        return Promise.resolve();
    }
    if (cached) {
        return cached.then((thumbnailUrl) => {
            if (!thumbnailUrl || !img.isConnected) return;
            applyRemoteThumbnail(img, thumbnailUrl);
        });
    }

    const request = fetch(
        `https://api.microlink.io/?url=${encodeURIComponent(href)}&screenshot=false&video=false&audio=false`,
    )
        .then((response) => (response.ok ? response.json() : null))
        .then(getRemoteThumbnailSource)
        .catch(() => "")
        .then((thumbnailUrl) => {
            remoteThumbnailCache.set(href, thumbnailUrl || "");
            return thumbnailUrl || "";
        });

    remoteThumbnailCache.set(href, request);
    return request.then((thumbnailUrl) => {
        if (!img.isConnected) return;
        applyRemoteThumbnail(
            img,
            thumbnailUrl || "src/default_thumbnail.svg"
        );
    });
}

function hydratePresentationThumbnails(container) {
    container.style.position = "relative";
    container.style.minHeight = "200px";

    const loaderId = "presentation-loader";
    let loader = document.getElementById(loaderId);
    if (!loader) {
        loader = document.createElement("div");
        loader.id = loaderId;
        loader.style.position = "absolute";
        loader.style.top = "0";
        loader.style.left = "0";
        loader.style.width = "100%";
        loader.style.height = "100%";
        loader.style.display = "flex";
        loader.style.justifyContent = "center";
        loader.style.alignItems = "center";
        loader.style.backgroundColor = "var(--bg-color, #ffffff)";
        loader.style.zIndex = "10";
        loader.innerHTML = '<div style="width:50px;height:50px;border:5px solid #e0e0e0;border-top:5px solid #3b82f6;border-radius:50%;animation:presentation-spin 1s linear infinite;"></div><style>@keyframes presentation-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>';
        container.insertBefore(loader, container.firstChild);
    }

    const thumbnails = Array.from(container.querySelectorAll("img.presentation-thumbnail"));
    const items = Array.from(container.querySelectorAll(".presentation-item"));
    
    const promises = thumbnails.map((img) => {
        const href = img.dataset.previewUrl;
        
        return new Promise(resolve => {
            const onImgLoadError = () => resolve();
            
            if (href) {
                ensureRemoteThumbnail(img, href).then(() => {
                    if (img.complete) {
                        resolve();
                    } else {
                        img.addEventListener("load", onImgLoadError, { once: true });
                        img.addEventListener("error", onImgLoadError, { once: true });
                    }
                });
            } else {
                if (img.complete) {
                    resolve();
                } else {
                    img.addEventListener("load", onImgLoadError, { once: true });
                    img.addEventListener("error", onImgLoadError, { once: true });
                }
            }
        });
    });

    Promise.all(promises).then(() => {
        if (loader && loader.parentNode) {
            loader.parentNode.removeChild(loader);
        }
        items.forEach(item => {
            if (item) item.style.visibility = "visible";
        });
    });
}

function renderFeature(featureData) {
    if (!featureData) return;
    const container = document.getElementById("feature-container");
    if (!container) return;
    
    // Featureを配列化（3つの表示に対応）
    const featuresList = Array.isArray(featureData) ? featureData : [featureData];
    
    let html = '<div class="feature-scroll-wrapper" id="feature-scroll-wrapper"><div class="feature-scroll-track" id="feature-scroll-track">';
    
    const renderCard = (feature) => `
    <a href="${feature.link}" class="feature-card ticket-layout">
        <div class="feature-image-container">
            <img src="${feature.image}" alt="${imageAlt(feature.title)}" decoding="async">
        </div>
        <div class="ticket-divider"></div>
        <div class="feature-info">
            <div class="feature-badge">${feature.badge}</div>
            <h3>${feature.title}</h3>
            <div class="feature-reason">
                <h4><span class="material-symbols-outlined">${feature.reasonIcon}</span> ${feature.reasonTitle}</h4>
                <p>${feature.reasonDesc}</p>
            </div>
        </div>
    </a>`;

    const cardsHtml = featuresList.map(renderCard).join('');
    
    // 無限ループのために3倍にする（前・中・後）
    html += cardsHtml + cardsHtml + cardsHtml; 
    
    html += '</div></div>';
    container.innerHTML = html;

    // ドラッグスクロールの初期化
    initFeatureScroller(featuresList.length);
}

function initFeatureScroller(originalCount) {
    const wrapper = document.getElementById("feature-scroll-wrapper");
    const track = document.getElementById("feature-scroll-track");
    if (!wrapper || !track) return;

    let isDown = false;
    let startX;
    let scrollLeft;
    let isMoving = false;

    // 初期位置を中央（2セット目の開始位置）に設定
    const cardWidth = track.scrollWidth / 3;
    wrapper.scrollLeft = cardWidth;

    const startAction = (e) => {
        isDown = true;
        isMoving = false;
        wrapper.classList.add('active');
        startX = (e.pageX || e.touches[0].pageX) - wrapper.offsetLeft;
        scrollLeft = wrapper.scrollLeft;
    };

    const stopAction = () => {
        isDown = false;
        wrapper.classList.remove('active');
        // ドラッグ移動した場合はリンク遷移を抑制するためにフラグを使用（任意）
    };

    const moveAction = (e) => {
        if (!isDown) return;
        e.preventDefault();
        isMoving = true;
        const x = (e.pageX || e.touches[0].pageX) - wrapper.offsetLeft;
        const walk = (x - startX) * 2; // スクロール速度の調整
        wrapper.scrollLeft = scrollLeft - walk;
        checkInfiniteScroll();
    };

    const checkInfiniteScroll = () => {
        // 左端のセットに到達したら中央セットへワープ
        if (wrapper.scrollLeft <= 0) {
            wrapper.scrollLeft = cardWidth;
        } 
        // 右端のセット（2セット目以降）に到達したら中央セットへワープ
        else if (wrapper.scrollLeft >= cardWidth * 2) {
            wrapper.scrollLeft = cardWidth;
        }
    };

    wrapper.addEventListener('mousedown', startAction);
    wrapper.addEventListener('touchstart', startAction, { passive: true });
    
    window.addEventListener('mouseleave', stopAction);
    window.addEventListener('mouseup', stopAction);
    window.addEventListener('touchend', stopAction);

    wrapper.addEventListener('mousemove', moveAction);
    wrapper.addEventListener('touchmove', moveAction);

    // スムーズなスクロールのためのイベント
    wrapper.addEventListener('scroll', checkInfiniteScroll);

    // カードクリック時のドラッグ判定
    wrapper.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', (e) => {
            if (isMoving) e.preventDefault();
        });
    });
}

function renderWorks() {
    const container = document.getElementById("app-grid-container");
    if (!container) return;
    
    // pagination
    const startIdx = (currentPage - 1) * itemsPerPage;
    const endIdx = startIdx + itemsPerPage;
    const itms = worksData.slice(startIdx, endIdx);
    
    // 作品データがない場合のデバッグまたはガード
    if (itms.length === 0 && worksData.length > 0) {
        currentPage = 1;
        renderWorks();
        return;
    }

    container.innerHTML = "";

    let html = "";
    itms.forEach((work, index) => {
        // Page 01 starts at the oldest end of the archive.
        const folio = String(worksData.length - startIdx - index).padStart(2, "0");
        let tagsHtml = "";
        if (work.tags) {
            work.tags.forEach(tag => {
                let styleStr = 'background-color:' + (tag.bg || 'transparent') + ';color:' + (tag.fg || 'white') + ';';
                if (tag.border) styleStr += `border:${tag.border};font-weight:bold;`;
                
                let iconHtml = tag.icon ? `<span class="material-symbols-outlined" style="padding-right: 5px">${tag.icon}</span>` : "";
                tagsHtml += `<li><span class="app-genre" style="${styleStr}">${iconHtml}${tag.text}</span></li>\n`;
            });
        }
        
        // Ensure some properties have fallbacks
        let position = work.imagePos ? work.imagePos : "50% 50%";
        let authorTypeStr = work.authorType ? `<div class="glass-icon"><span class="material-symbols-outlined">${work.authorIcon}</span>${work.authorType}</div>` : '';
        let appealStr = work.appeal ? `<div class="app-appeal">${work.appeal}</div>` : '';
        let yearStr = work.year ? `<p class="Year">${work.year}</p>` : '';
        
        let imageSrc = work.image || "src/default_thumbnail.svg";
        html += `
        <div class="app-card animate-on-scroll fade-in-up delay-1">
          <a href="${work.link}">
            <span class="journey-folio">PAGE ${folio}</span>
            ${authorTypeStr}
            <div class="app-image-container">
              <img src="${imageSrc}" alt="${imageAlt(work.title)}" loading="lazy" decoding="async" style="object-position: ${position};">
            </div>
            <div class="app-info">
              <h3>${work.title}</h3>
              ${appealStr}
              <ul>
                ${tagsHtml}
              </ul>
              <p>${work.desc}</p>
              ${yearStr}
            </div>
          </a>
        </div>`;
    });
    
    container.innerHTML = html;
    
    renderPagination();
    if(typeof window.initScrollAnimation === 'function') {
        window.initScrollAnimation();
    }
}

function renderPagination() {
    const c = document.getElementById("pagination-controls");
    if (!c) return;
    
    const totalPages = Math.ceil(worksData.length / itemsPerPage);
    if (totalPages <= 1) {
        c.innerHTML = "";
        return;
    }

    let buttonsHtml = "";
    
    const prevDisabled = currentPage === 1 ? "disabled" : "";
    buttonsHtml += `<button class="page-btn nav-btn" ${prevDisabled} onclick="changePage(${currentPage - 1})"><span class="material-symbols-outlined" style="font-size: 18px">chevron_left</span> Prev</button>`;
    
    for(let i = 1; i <= totalPages; i++) {
        const active = i === currentPage ? "active" : "";
        const current = i === currentPage ? ' aria-current="page"' : "";
        buttonsHtml += `<button class="page-btn ${active}"${current} onclick="changePage(${i})">${i}</button>`;
    }
    
    const nextDisabled = currentPage === totalPages ? "disabled" : "";
    buttonsHtml += `<button class="page-btn nav-btn" ${nextDisabled} onclick="changePage(${currentPage + 1})">Next <span class="material-symbols-outlined" style="font-size: 18px">chevron_right</span></button>`;
    
    c.innerHTML = buttonsHtml;
}

window.changePage = function(page) {
    const totalPages = Math.ceil(worksData.length / itemsPerPage);
    if (page < 1 || page > totalPages || page === currentPage) return;
    
    currentPage = page;
    renderWorks();
    
    // Return to the JOURNEY heading after changing shelves.
    const target = document.getElementById("app");
    if (target) {
        document.getElementById("journey-title")?.focus({ preventScroll: true });
        const offset = 88; // Leave room for the fixed navigation.
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = target.getBoundingClientRect().top;
        const elementPosition = elementRect - bodyRect;
        const offsetPosition = elementPosition - offset;
        window.scrollTo({
             top: offsetPosition,
             behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
        });
    }
}

function renderPresentations() {
    const container = document.getElementById("presentation-list-container");
    if (!container) return;
    
    const startIdx = (currentPresentationPage - 1) * presentationItemsPerPage;
    const endIdx = startIdx + presentationItemsPerPage;
    const items = presentationsData.slice(startIdx, endIdx);
    
    if (items.length === 0 && presentationsData.length > 0) {
        currentPresentationPage = 1;
        renderPresentations();
        return;
    }

    container.innerHTML = "";

    let html = "";
    items.forEach(pres => {
        const linkUrl = pres.youtubeUrl || pres.linkUrl || "#";
        const linkText = pres.linkText || (pres.youtubeUrl ? "YouTubeで見る" : "見る");
        
        let thumbnail = pres.thumbnail;
        let previewUrl = "";
        if (!pres.linkOnly && (!thumbnail || thumbnail === "src/default_thumbnail.svg")) {
            const ytMatch = linkUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|live\/))([\w-]{11})/);
            if (ytMatch) {
                thumbnail = `https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg`;
            } else {
                if (pres.badgeClass === "media" && linkUrl && linkUrl !== "#") {
                    previewUrl = linkUrl;
                    thumbnail = transparentPixel;
                } else {
                    thumbnail = "src/default_thumbnail.svg";
                }
            }
        }

        const metaHtml = pres.meta ? `<span class="presentation-meta-text" style="font-size: 0.85rem; color: #6b7280; font-weight: 600; margin-left: 8px;">${pres.meta}</span>` : "";
        
        html += `
                        <div class="presentation-item animate-on-scroll fade-in-up delay-1" style="visibility:hidden;">
          ${pres.linkOnly ? "" : `<a href="${linkUrl}" target="_blank" rel="noopener noreferrer" class="presentation-video-link">
            <div class="presentation-thumbnail-wrapper">
                                    <img src="${thumbnail}" alt="Thumbnail" class="presentation-thumbnail" ${!pres.thumbnail ? 'style="object-fit: cover;"' : ''} ${previewUrl ? `data-preview-url="${previewUrl}"` : ""}>
            </div>
          </a>`}
          <div class="presentation-content">
            <div class="presentation-meta">
              ${pres.date ? `<span class="presentation-date">${pres.date}</span>` : ""}
              <span class="presentation-badge ${pres.badgeClass}">${pres.badgeText}</span>
              ${metaHtml}
            </div>
            <h3 class="presentation-title">${pres.title}</h3>
            ${pres.desc ? `<p class="presentation-desc">${pres.desc}</p>` : ""}
            <a href="${linkUrl}" target="_blank" rel="noopener noreferrer" class="presentation-link-btn">${linkText}</a>
          </div>
        </div>`;
    });
    
    container.innerHTML = html;
    hydratePresentationThumbnails(container);
    renderPresentationPagination();
    
    if(typeof window.initScrollAnimation === 'function') {
        window.initScrollAnimation();
    }
}

function renderPresentationPagination() {
    const c = document.getElementById("presentation-pagination-controls");
    if (!c) return;
    
    const totalPages = Math.ceil(presentationsData.length / presentationItemsPerPage);
    if (totalPages <= 1) {
        c.innerHTML = "";
        return;
    }

    let buttonsHtml = "";
    
    const prevDisabled = currentPresentationPage === 1 ? "disabled" : "";
    buttonsHtml += `<button class="page-btn nav-btn ${prevDisabled}" onclick="changePresentationPage(${currentPresentationPage - 1})"><span class="material-symbols-outlined" style="font-size: 18px">chevron_left</span> Prev</button>`;
    
    for(let i = 1; i <= totalPages; i++) {
        const active = i === currentPresentationPage ? "active" : "";
        buttonsHtml += `<button class="page-btn ${active}" onclick="changePresentationPage(${i})">${i}</button>`;
    }
    
    const nextDisabled = currentPresentationPage === totalPages ? "disabled" : "";
    buttonsHtml += `<button class="page-btn nav-btn ${nextDisabled}" onclick="changePresentationPage(${currentPresentationPage + 1})">Next <span class="material-symbols-outlined" style="font-size: 18px">chevron_right</span></button>`;
    
    c.innerHTML = buttonsHtml;
}

window.changePresentationPage = function(page) {
    const totalPages = Math.ceil(presentationsData.length / presentationItemsPerPage);
    if(page < 1 || page > totalPages) return;
    
    currentPresentationPage = page;
    renderPresentations();
    
    const target = document.getElementById("activity");
    if (target) {
        const offset = 140;
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = target.getBoundingClientRect().top;
        const elementPosition = elementRect - bodyRect;
        const offsetPosition = elementPosition - offset;
        window.scrollTo({
             top: offsetPosition,
             behavior: "smooth"
        });
    }
}

// Fetch JSON on load
fetch('works.json')
  .then(res => res.json())
  .then(data => {
      renderFeature(data.feature);
      worksData = data.works;
      renderWorks();
      
      let combinedPresentations = [];
      if (data.presentations) {
          combinedPresentations = combinedPresentations.concat(data.presentations);
      }
      if (data.activityLinks) {
          combinedPresentations = combinedPresentations.concat(data.activityLinks.map(item => ({
              ...item,
              date: item.date || "",
              badgeClass: item.badgeClass || "activity",
              badgeText: item.badgeText || "活動",
              linkOnly: true,
          })));
      }
      
      if (window.__MEDIA_DATA) {
          const mappedMedia = window.__MEDIA_DATA.map(m => {
              let dateStr = m.published || "";
              if (dateStr.includes('-')) {
                  const parts = dateStr.split('-');
                  dateStr = `${parts[0]}.${parts[1]}`;
              }
              return {
                  date: dateStr,
                  badgeClass: "media",
                  badgeText: "メディア",
                  meta: m.meta,
                  title: m.title,
                  desc: m.desc,
                  linkUrl: m.href,
                  dynamicThumbnail: true,
                  previewUrl: m.href,
                  thumbnail: m.image || "src/default_thumbnail.svg",
              };
          });
          combinedPresentations = combinedPresentations.concat(mappedMedia);
      }
      
      if (combinedPresentations.length > 0) {
          combinedPresentations.sort((a, b) => {
              let dateA = a.date;
              let dateB = b.date;
              if (dateA === "TGS2024") dateA = "2024.09";
              if (dateB === "TGS2024") dateB = "2024.09";
              return dateA < dateB ? 1 : (dateA > dateB ? -1 : 0);
          });
          presentationsData = combinedPresentations;
          renderPresentations();
      }
  })
  .catch(err => {
      console.error("Failed to load works.json", err);
  });
