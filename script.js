const PROD_BACKEND_URL = "https://question-tv-backend.onrender.com";
const BASE_URL = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
    ? "http://127.0.0.1:8000"
    : PROD_BACKEND_URL;

const API_URL = `${BASE_URL}/questions`;
const PREVIOUS_MONTH_API_URL = `${BASE_URL}/questions/previous-month`;

let selectedLanguage = localStorage.getItem("selectedLanguage") || "te";
let selectedCategory = localStorage.getItem("selectedCategory") || "All";

let questions = [];
let filteredQuestions = [];
let previousQuestions = [];
let currentIndex = 0;
let viewingPreviousMonth = false;
let currentSelectedDate = getLocalDateString();
let searchQuery = "";
let statusTimeout;

// DOM ELEMENTS
const newsStageWrapper = document.getElementById("newsStageWrapper");
const newsGridContainer = document.getElementById("newsGridContainer") || document.getElementById("newsGrid") || document.getElementById("newsContainer") || document.querySelector(".news-grid");
const editionSection = document.getElementById("editionSection");
const pricingSection = document.getElementById("pricingSection");
const contentHeading = document.getElementById("contentHeading");
const contentImage = document.getElementById("contentImage");
const contentVideoWrapper = document.getElementById("contentVideoWrapper");
const contentVideo = document.getElementById("contentVideo");
const contentDescription = document.getElementById("contentDescription");
const previousMonthButton = document.getElementById("previousMonthButton");
const previousDayButton = document.getElementById("previousDayButton");
const sectionTitle = document.getElementById("sectionTitle");
const currentDayButton = document.getElementById("currentDayButton");
const currentDayButtonNav = document.getElementById("currentDayButtonNav");
const pricingNavBtn = document.getElementById("pricingNavBtn");
const backToNewsBtn = document.getElementById("backToNewsBtn");
const subscribeNowMainBtn = document.getElementById("subscribeNowMainBtn");
const freeTierSelectBtn = document.getElementById("freeTierSelectBtn");

// Inshorts Deck Controls DOM
const prevStoryBtn = document.getElementById("prevStoryBtn");
const nextStoryBtn = document.getElementById("nextStoryBtn");
const storyDeckCounter = document.getElementById("storyDeckCounter");
const articleCard = document.getElementById("articleCard");

const headerDate = document.getElementById("headerDate");
const bylineDate = document.getElementById("bylineDate");
const bylineAuthor = document.getElementById("bylineAuthor");
const bylineCategory = document.getElementById("bylineCategory");
const metaBadge = document.getElementById("metaBadge");
const viewCountBadge = document.getElementById("viewCountBadge");
const actionStatusMessage = document.getElementById("actionStatusMessage");

// Saved Stories Modal DOM
const viewSavedBtn = document.getElementById("viewSavedBtn");
const savedStoriesModal = document.getElementById("savedStoriesModal");
const closeSavedModal = document.getElementById("closeSavedModal");
const savedStoriesList = document.getElementById("savedStoriesList");
const savedCountSpan = document.getElementById("savedCount");

// Interactive Elements DOM
const themeToggleBtn = document.getElementById("themeToggleBtn");
const searchInput = document.getElementById("searchInput");
const categoryPills = document.getElementById("categoryPills");
const commentsList = document.getElementById("commentsList");
const commentForm = document.getElementById("commentForm");
const langControls = document.getElementById("langControls");
const recommendedSidebarList = document.getElementById("recommendedSidebarList");

function setNewsStageVisible(visible) {
    if (newsStageWrapper) {
        newsStageWrapper.style.display = visible ? "block" : "none";
    } else if (newsGridContainer && newsGridContainer.parentNode) {
        newsGridContainer.parentNode.style.display = visible ? "block" : "none";
    }
}

function getLocalDateString(dateObj = new Date()) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function toShortBrief(htmlContent, maxWords = 60) {
    if (!htmlContent) return "";
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = htmlContent;
    const plainText = (tempDiv.textContent || tempDiv.innerText || "").replace(/\s+/g, " ").trim();
    if (!plainText) return "";
    const words = plainText.split(" ");
    if (words.length <= maxWords) return plainText;
    return `${words.slice(0, maxWords).join(" ")}…`;
}

function syncLiveDate() {
    const now = new Date();
    const currentDateStr = getLocalDateString(now);

    if (currentSelectedDate !== currentDateStr) {
        currentSelectedDate = currentDateStr;
    }

    if (headerDate) headerDate.textContent = `DATE: ${currentDateStr}`;
}

function startLiveClock() {
    syncLiveDate();
    setInterval(syncLiveDate, 1000);
}

// Initialization execution
function initApp() {
    initTheme();
    startLiveClock();
    setupDeckNavigation();
    setupUserInteractionButtons();
    setupSavedStoriesModal();
    setupSearchAndCategory();
    setupLanguageSelector();
    setupCommentsSystem();
    setupPricingNavigation();
    updateSavedCount();
    syncUIWithSavedPreferences();

    loadQuestions(currentSelectedDate);
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
} else {
    initApp();
}

function goToStoryAtIndex(nextIdx) {
    if (!filteredQuestions || filteredQuestions.length === 0) return;
    const total = filteredQuestions.length;
    currentIndex = ((nextIdx % total) + total) % total;
    displayCurrentQuestion();
}

function setupDeckNavigation() {
    if (prevStoryBtn) {
        prevStoryBtn.addEventListener("click", () => {
            goToStoryAtIndex(currentIndex - 1);
        });
    }

    if (nextStoryBtn) {
        nextStoryBtn.addEventListener("click", () => {
            goToStoryAtIndex(currentIndex + 1);
        });
    }

    document.addEventListener("keydown", (e) => {
        if (!editionSection || editionSection.classList.contains("hidden")) return;
        const activeTag = document.activeElement ? document.activeElement.tagName : "";
        if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;

        if (e.key === "ArrowRight") {
            goToStoryAtIndex(currentIndex + 1);
        } else if (e.key === "ArrowLeft") {
            goToStoryAtIndex(currentIndex - 1);
        }
    });

    if (articleCard) {
        let touchStartX = 0;
        let touchStartY = 0;

        articleCard.addEventListener("touchstart", (e) => {
            if (!e.touches || e.touches.length === 0) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
        }, { passive: true });

        articleCard.addEventListener("touchend", (e) => {
            if (!e.changedTouches || e.changedTouches.length === 0) return;
            const dx = e.changedTouches[0].clientX - touchStartX;
            const dy = e.changedTouches[0].clientY - touchStartY;

            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                if (dx < 0) {
                    goToStoryAtIndex(currentIndex + 1);
                } else {
                    goToStoryAtIndex(currentIndex - 1);
                }
            }
        }, { passive: true });
    }
}

function setupPricingNavigation() {
    if (pricingNavBtn) {
        pricingNavBtn.addEventListener("click", () => {
            setNewsStageVisible(false);
            const heroSection = document.getElementById("newsroomHero");
            if (heroSection) heroSection.classList.add("hidden");
            if (editionSection) editionSection.classList.add("hidden");
            if (pricingSection) pricingSection.classList.remove("hidden");
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    }

    if (backToNewsBtn) {
        backToNewsBtn.addEventListener("click", resetToMainNewsGrid);
    }

    if (freeTierSelectBtn) {
        freeTierSelectBtn.addEventListener("click", () => {
            localStorage.setItem("isSubscriber", "false");
            showToast("Switched to Free Edition", "info");
            resetToMainNewsGrid();
        });
    }

    if (subscribeNowMainBtn) {
        subscribeNowMainBtn.addEventListener("click", () => {
            localStorage.setItem("isSubscriber", "true");
            showToast("🎉 Success! Your Question TV Premium Subscription is active.", "success");
            resetToMainNewsGrid();
        });
    }
}

function resetToMainNewsGrid() {
    if (pricingSection) pricingSection.classList.add("hidden");
    if (editionSection) editionSection.classList.add("hidden");
    setNewsStageVisible(true);
    applyFilters();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateMastheadForLanguage(lang) {
    const defaultLogo = document.getElementById("defaultLogoImg");
    const teluguLogo = document.getElementById("teluguLogoImg");
    const hindiLogo = document.getElementById("hindiLogoImg");
    const mastheadTitle = document.getElementById("mastheadTitle");
    const taglineEl = document.getElementById("mastheadTagline");

    if (lang === "te") {
        if (defaultLogo) defaultLogo.classList.add("hidden");
        if (teluguLogo) teluguLogo.classList.remove("hidden");
        if (hindiLogo) hindiLogo.classList.add("hidden");

        if (mastheadTitle) {
            mastheadTitle.textContent = "క్వశ్చన్ టీవీ";
            mastheadTitle.classList.add("telugu-text");
            mastheadTitle.classList.remove("hindi-text");
        }
        if (taglineEl) {
            taglineEl.textContent = "నిరంతర ఇంటరాక్టివ్ డిజిటల్ దినపత్రిక";
        }
    } else if (lang === "hi") {
        if (defaultLogo) defaultLogo.classList.add("hidden");
        if (teluguLogo) teluguLogo.classList.add("hidden");
        if (hindiLogo) hindiLogo.classList.remove("hidden");

        if (mastheadTitle) {
            mastheadTitle.textContent = "क्वेश्चन टीवी";
            mastheadTitle.classList.add("hindi-text");
            mastheadTitle.classList.remove("telugu-text");
        }
        if (taglineEl) {
            taglineEl.textContent = "दैनिक डिजिटल समाचार पोर्टल";
        }
    } else {
        if (defaultLogo) defaultLogo.classList.remove("hidden");
        if (teluguLogo) teluguLogo.classList.add("hidden");
        if (hindiLogo) hindiLogo.classList.add("hidden");

        if (mastheadTitle) {
            mastheadTitle.textContent = "QUESTION TV";
            mastheadTitle.classList.remove("telugu-text");
            mastheadTitle.classList.remove("hindi-text");
        }
        if (taglineEl) {
            taglineEl.textContent = "The Interactive Daily Digital News Portal";
        }
    }
}

function reorderLanguageButtons(activeLang) {
    if (!langControls) return;
    const buttons = Array.from(langControls.querySelectorAll(".lang-btn"));
    const activeBtn = buttons.find(b => b.getAttribute("data-lang") === activeLang);
    if (activeBtn) {
        langControls.prepend(activeBtn);
    }
}

function syncUIWithSavedPreferences() {
    if (langControls) {
        document.querySelectorAll(".lang-btn").forEach(btn => {
            if (btn.getAttribute("data-lang") === selectedLanguage) {
                btn.classList.add("active");
            } else {
                btn.classList.remove("active");
            }
        });
        reorderLanguageButtons(selectedLanguage);
    }

    if (categoryPills) {
        document.querySelectorAll(".cat-pill").forEach(pill => {
            if (pill.getAttribute("data-category") === selectedCategory) {
                pill.classList.add("active");
            } else {
                pill.classList.remove("active");
            }
        });
    }

    updateMastheadForLanguage(selectedLanguage);
}

function setupLanguageSelector() {
    if (!langControls) return;

    langControls.addEventListener("click", (e) => {
        const btn = e.target.closest(".lang-btn");
        if (btn) {
            const lang = btn.getAttribute("data-lang");
            if (lang && lang !== selectedLanguage) {
                selectedLanguage = lang;
                localStorage.setItem("selectedLanguage", lang);
                document.querySelectorAll(".lang-btn").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                reorderLanguageButtons(lang);

                updateMastheadForLanguage(lang);
                showToast(`Switching language to ${getLanguageName(lang)}...`, "info");
                applyFilters();
            }
        }
    });
}

function getLanguageName(code) {
    if (code === "te") return "Telugu (తెలుగు)";
    if (code === "hi") return "Hindi (हिन्दी)";
    return "English";
}

function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => toast.classList.add("show"), 10);
    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function showActionNotification(message) {
    if (!actionStatusMessage) return;
    actionStatusMessage.textContent = message;
    actionStatusMessage.classList.add("show");

    clearTimeout(statusTimeout);
    statusTimeout = setTimeout(() => {
        actionStatusMessage.classList.remove("show");
    }, 2500);
}

function initTheme() {
    const currentThemeBtn = document.getElementById("themeToggleBtn");
    const savedTheme = localStorage.getItem("theme") || "light";
    if (savedTheme === "dark") {
        document.body.classList.add("dark-mode");
        if (currentThemeBtn) currentThemeBtn.textContent = "☀️ Light";
    } else {
        document.body.classList.remove("dark-mode");
        if (currentThemeBtn) currentThemeBtn.textContent = "🌙 Dark";
    }

    if (currentThemeBtn) {
        const newBtn = currentThemeBtn.cloneNode(true);
        currentThemeBtn.parentNode.replaceChild(newBtn, currentThemeBtn);
        newBtn.addEventListener("click", () => {
            const isDark = document.body.classList.toggle("dark-mode");
            localStorage.setItem("theme", isDark ? "dark" : "light");
            newBtn.textContent = isDark ? "☀️ Light" : "🌙 Dark";
        });
    }
}

function setupSearchAndCategory() {
    const clearBtn = document.getElementById("clearSearchBtn");

    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            searchQuery = e.target.value.toLowerCase().trim();
            if (clearBtn) {
                if (searchQuery.length > 0) clearBtn.classList.remove("hidden");
                else clearBtn.classList.add("hidden");
            }
            applyFilters();
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener("click", () => {
            if (searchInput) searchInput.value = "";
            searchQuery = "";
            clearBtn.classList.add("hidden");
            applyFilters();
        });
    }

    if (categoryPills) {
        categoryPills.addEventListener("click", (e) => {
            const pill = e.target.closest(".cat-pill");
            if (pill) {
                const targetCat = pill.getAttribute("data-category") || "All";
                selectedCategory = targetCat;
                localStorage.setItem("selectedCategory", targetCat);

                document.querySelectorAll(".cat-pill").forEach(p => {
                    if (p.getAttribute("data-category") === targetCat) {
                        p.classList.add("active");
                    } else {
                        p.classList.remove("active");
                    }
                });

                applyFilters();
            }
        });
    }
}

function applyFilters() {
    let sourceList = viewingPreviousMonth ? previousQuestions : questions;

    if (!sourceList || sourceList.length === 0) {
        sourceList = [];
    }

    let langFiltered = sourceList.filter(item => {
        const itemLang = item.language || "te";
        return itemLang === selectedLanguage;
    });

    let results = [];
    if (searchQuery) {
        results = langFiltered.filter(item => {
            return (item.title && item.title.toLowerCase().includes(searchQuery)) ||
                (item.description && item.description.toLowerCase().includes(searchQuery)) ||
                (item.category && item.category.toLowerCase().includes(searchQuery)) ||
                (item.district && item.district.toLowerCase().includes(searchQuery));
        });
    } else if (selectedCategory === "All") {
        results = langFiltered;
    } else {
        results = langFiltered.filter(item => {
            const itemCat = (item.category || "").toLowerCase();
            const selCat = selectedCategory.toLowerCase();
            return itemCat === selCat || itemCat.includes(selCat) || selCat.includes(itemCat);
        });
    }

    const maxLimit = viewingPreviousMonth ? 10 : 9;
    filteredQuestions = results.slice(0, maxLimit);
    currentIndex = 0;
    renderNewsGrid(filteredQuestions, viewingPreviousMonth);
}

function renderEmptyState(msg) {
    if (newsGridContainer) {
        newsGridContainer.innerHTML = `<p style='grid-column: 1/-1; text-align: center; color: var(--muted); padding: 40px; font-size: 1.05rem;'>${msg}</p>`;
    }
}

function getCurrentStoryId() {
    const list = filteredQuestions;
    if (!list || list.length === 0 || !list[currentIndex]) return null;
    const story = list[currentIndex];
    return story.id ? `story_${story.id}` : `story_${story.date}_${story.time || "00:00"}_${currentIndex}`;
}

function incrementAndRenderViews(storyId) {
    if (!storyId) return;
    let views = parseInt(localStorage.getItem(`views_${storyId}`) || "0", 10);
    views++;
    localStorage.setItem(`views_${storyId}`, views);
    if (viewCountBadge) viewCountBadge.textContent = `👁️ ${views} Views`;
}

function updateSavedCount() {
    const savedStories = JSON.parse(localStorage.getItem("savedStories") || "[]");
    if (savedCountSpan) savedCountSpan.textContent = savedStories.length;
}

function updateButtonStates() {
    const storyId = getCurrentStoryId();
    const likeCountSpan = document.getElementById("likeCount");
    const bookmarkBtn = document.getElementById("bookmarkBtn");

    if (!storyId) return;

    incrementAndRenderViews(storyId);

    const storedLikes = localStorage.getItem(`likes_${storyId}`) || 0;
    if (likeCountSpan) likeCountSpan.textContent = storedLikes;

    const savedStories = JSON.parse(localStorage.getItem("savedStories") || "[]");
    const isSaved = savedStories.some(s => s.id === storyId);

    if (bookmarkBtn) {
        if (isSaved) {
            bookmarkBtn.classList.add("active");
            bookmarkBtn.innerHTML = "🔖 Saved Story";
        } else {
            bookmarkBtn.classList.remove("active");
            bookmarkBtn.innerHTML = "🔖 Save Story";
        }
    }

    renderCommentsForCurrentStory(storyId);
}

function setupUserInteractionButtons() {
    const likeBtn = document.getElementById("likeBtn");
    if (likeBtn) {
        likeBtn.addEventListener("click", () => {
            const storyId = getCurrentStoryId();
            if (!storyId) return;

            let currentLikes = parseInt(localStorage.getItem(`likes_${storyId}`) || "0", 10);
            currentLikes++;
            localStorage.setItem(`likes_${storyId}`, currentLikes);

            const likeCountSpan = document.getElementById("likeCount");
            if (likeCountSpan) likeCountSpan.textContent = currentLikes;
            showActionNotification("Story liked!");
        });
    }

    const bookmarkBtn = document.getElementById("bookmarkBtn");
    if (bookmarkBtn) {
        bookmarkBtn.addEventListener("click", () => {
            const storyId = getCurrentStoryId();
            if (!storyId) return;

            const currentStory = filteredQuestions[currentIndex];
            let savedStories = JSON.parse(localStorage.getItem("savedStories") || "[]");
            const existingIndex = savedStories.findIndex(s => s.id === storyId);

            if (existingIndex > -1) {
                savedStories.splice(existingIndex, 1);
                localStorage.setItem("savedStories", JSON.stringify(savedStories));
                showActionNotification("Story removed from saved list");
            } else {
                savedStories.push({
                    id: storyId,
                    title: currentStory.title || "Untitled Story",
                    date: currentStory.date || getLocalDateString(),
                    time: currentStory.time || "",
                    district: currentStory.district || "",
                    image: currentStory.image || "",
                    video: currentStory.video || "",
                    description: currentStory.description || ""
                });
                localStorage.setItem("savedStories", JSON.stringify(savedStories));
                showActionNotification("The story is saved");
            }

            updateButtonStates();
            updateSavedCount();
        });
    }

    const shareBtn = document.getElementById("shareBtn");
    if (shareBtn) {
        shareBtn.addEventListener("click", () => {
            if (filteredQuestions.length === 0) return;
            const currentStory = filteredQuestions[currentIndex];
            const storyParam = currentStory.id || (currentIndex + 1);
            const shareUrl = `${window.location.origin + window.location.pathname}?story=${storyParam}`;

            navigator.clipboard.writeText(shareUrl).then(() => {
                showActionNotification("The link is copied");
            }).catch(() => {
                prompt("Copy this story link:", shareUrl);
            });
        });
    }
}

function setupCommentsSystem() {
    if (commentForm) {
        commentForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const storyId = getCurrentStoryId();
            if (!storyId) return;

            const authorInput = document.getElementById("commentAuthor");
            const textInput = document.getElementById("commentText");

            const author = authorInput ? authorInput.value.trim() : "";
            const text = textInput ? textInput.value.trim() : "";

            if (!author || !text) return;

            const commentsKey = `comments_${storyId}`;
            const comments = JSON.parse(localStorage.getItem(commentsKey) || "[]");

            comments.push({ author, text, date: new Date().toLocaleString() });
            localStorage.setItem(commentsKey, JSON.stringify(comments));
            if (textInput) textInput.value = "";
            renderCommentsForCurrentStory(storyId);
            showToast("Comment posted!", "success");
        });
    }
}

function renderCommentsForCurrentStory(storyId) {
    if (!commentsList) return;
    commentsList.innerHTML = "";

    const commentsKey = `comments_${storyId}`;
    const comments = JSON.parse(localStorage.getItem(commentsKey) || "[]");

    if (comments.length === 0) {
        commentsList.innerHTML = "<p class='no-comments'>No comments yet. Be the first to start the discussion!</p>";
        return;
    }

    comments.forEach(c => {
        const item = document.createElement("div");
        item.className = "comment-item";
        item.innerHTML = `
            <div class="comment-header">
                <strong>${c.author}</strong>
                <small>${c.date}</small>
            </div>
            <p class="comment-body">${c.text}</p>
        `;
        commentsList.appendChild(item);
    });
}

function setupSavedStoriesModal() {
    if (viewSavedBtn) {
        viewSavedBtn.addEventListener("click", () => {
            renderSavedStoriesModal();
            if (savedStoriesModal) savedStoriesModal.classList.remove("hidden");
        });
    }

    if (closeSavedModal) {
        closeSavedModal.addEventListener("click", () => {
            if (savedStoriesModal) savedStoriesModal.classList.add("hidden");
        });
    }
}

function renderSavedStoriesModal() {
    const savedStories = JSON.parse(localStorage.getItem("savedStories") || "[]");
    updateSavedCount();

    if (!savedStoriesList) return;
    savedStoriesList.innerHTML = "";

    if (savedStories.length === 0) {
        savedStoriesList.innerHTML = "<p style='color: #666; font-style: italic; text-align: center;'>No saved stories yet.</p>";
        return;
    }

    savedStories.forEach((story) => {
        const item = document.createElement("div");
        item.className = "saved-story-card";
        item.innerHTML = `
            <div class="saved-story-info">
                <h4>${story.title || "Untitled Story"}</h4>
                <small>Date: ${story.date || "N/A"}${story.district ? ` • ${story.district}` : ""}</small>
            </div>
            <div class="saved-story-actions">
                <button class="btn btn-sm btn-primary read-saved-btn">Read</button>
                <button class="btn btn-sm btn-danger remove-saved-btn">Remove</button>
            </div>
        `;

        item.querySelector(".read-saved-btn").addEventListener("click", () => {
            loadSavedStoryIntoView(story);
            if (savedStoriesModal) savedStoriesModal.classList.add("hidden");
        });

        item.querySelector(".remove-saved-btn").addEventListener("click", () => {
            let saved = JSON.parse(localStorage.getItem("savedStories") || "[]");
            saved = saved.filter(s => s.id !== story.id);
            localStorage.setItem("savedStories", JSON.stringify(saved));
            renderSavedStoriesModal();
            updateButtonStates();
        });

        savedStoriesList.appendChild(item);
    });
}

function loadSavedStoryIntoView(story) {
    if (editionSection) editionSection.classList.remove("hidden");
    if (storyDeckCounter) storyDeckCounter.textContent = "Saved";
    if (contentHeading) contentHeading.textContent = story.title || "Saved Story";
    if (contentImage) {
        contentImage.src = story.image || "";
        contentImage.alt = story.title || "Saved Story Image";
        contentImage.style.display = story.image ? "block" : "none";
    }
    if (contentVideoWrapper && contentVideo) {
        if (story.video && story.video.trim() !== "") {
            contentVideo.src = story.video.trim();
            contentVideoWrapper.classList.remove("hidden");
        } else {
            contentVideo.removeAttribute("src");
            contentVideo.load();
            contentVideoWrapper.classList.add("hidden");
        }
    }
    if (contentDescription) contentDescription.innerHTML = story.description || "";
    if (bylineDate) {
        const metaItems = [
            story.date ? `📅 ${story.date}` : "",
            story.time ? `🕒 ${story.time}` : "",
            story.district ? `📍 ${story.district}` : ""
        ].filter(Boolean);

        bylineDate.innerHTML = metaItems.length > 0
            ? metaItems.map(item => `<span class="byline-meta-item">${item}</span>`).join("")
            : `<span class="byline-meta-item">Saved Issue</span>`;
    }
    if (metaBadge) metaBadge.textContent = "SAVED READING LIST";

    window.scrollTo({ top: editionSection.offsetTop - 20, behavior: "smooth" });
}

function deduplicateQuestions(list) {
    if (!Array.isArray(list)) return [];
    const seenKeys = new Set();
    const uniqueList = [];
    for (const item of list) {
        const key = item.id ? `id-${item.id}` : `${item.date}-${item.title}-${item.language || "te"}`;
        if (!seenKeys.has(key)) {
            seenKeys.add(key);
            uniqueList.push(item);
        }
    }
    return uniqueList;
}

function renderNewsGrid(list, isArchive = false) {
    const heroSection = document.getElementById("newsroomHero");
    const leadCard = document.getElementById("leadStoryCard");
    const wireList = document.getElementById("liveWireList");
    const wireCount = document.getElementById("wireCount");
    const wireText = document.getElementById("liveWireText");

    if (heroSection && leadCard && wireList) {
        if (!isArchive && Array.isArray(list) && list.length > 0) {
            heroSection.classList.remove("hidden");
            const lead = list[0];
            const leadTitle = document.getElementById("leadStoryTitle");
            const leadSnippet = document.getElementById("leadStorySnippet");
            const leadBadge = document.getElementById("leadStoryBadge");
            const leadMeta = document.getElementById("leadStoryMeta");
            const leadImg = document.getElementById("leadStoryImg");

            if (leadTitle) leadTitle.textContent = lead.title || "Untitled News";
            if (leadSnippet) leadSnippet.textContent = toShortBrief(lead.description || "", 36);
            if (leadBadge) leadBadge.textContent = (lead.category || "LIVE").toUpperCase();
            if (leadMeta) leadMeta.textContent = `${lead.date || ""}${lead.district ? ` • ${lead.district}` : ""}`;
            if (leadImg) leadImg.src = lead.image && lead.image.trim() ? lead.image : "Assets/image.png";

            leadCard.onclick = () => {
                currentIndex = 0;
                if (pricingSection) pricingSection.classList.add("hidden");
                setNewsStageVisible(true);
                if (editionSection) editionSection.classList.remove("hidden");
                displayCurrentQuestion();
                editionSection?.scrollIntoView({ behavior: "smooth" });
            };

            if (wireText) wireText.textContent = `${lead.category || "BREAKING"}: ${lead.title || ""}`;
            if (wireCount) wireCount.textContent = `${list.length} updates`;

            wireList.innerHTML = list.slice(0, 4).map((story, idx) => `
                <div class="wire-item" data-wire-idx="${idx}">
                    <div class="wire-item-time">${story.time || "LIVE"} • ${story.district || story.category || "News"}</div>
                    <div class="wire-item-title">${story.title || "Untitled News"}</div>
                </div>
            `).join("");

            wireList.querySelectorAll(".wire-item").forEach(el => {
                el.addEventListener("click", () => {
                    currentIndex = parseInt(el.getAttribute("data-wire-idx"), 10) || 0;
                    if (pricingSection) pricingSection.classList.add("hidden");
                    setNewsStageVisible(true);
                    if (editionSection) editionSection.classList.remove("hidden");
                    displayCurrentQuestion();
                    editionSection?.scrollIntoView({ behavior: "smooth" });
                });
            });
        } else {
            heroSection.classList.add("hidden");
        }
    }

    if (!newsGridContainer) return;
    newsGridContainer.innerHTML = "";

    if (!list || list.length === 0) {
        renderEmptyState(`No stories found for category "${selectedCategory}" in ${getLanguageName(selectedLanguage)}.`);
        return;
    }

    const maxLimit = isArchive ? 10 : 9;
    const displayList = list.slice(0, maxLimit);

    displayList.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "news-grid-card inshorts-card";

        const imgSrc = item.image && item.image.trim() !== "" ? item.image : "";
        const title = item.title || "Untitled News";
        const category = item.category || selectedCategory;
        const date = item.date || getLocalDateString();
        const metaRight = item.district ? `${date} • ${item.district}` : date;
        const briefText = toShortBrief(item.description || "", 60);

        const imgHtml = imgSrc ? `
            <div class="news-grid-img-wrapper">
                <img src="${imgSrc}" alt="${title}" class="news-grid-img">
            </div>
        ` : "";

        card.innerHTML = `
            ${imgHtml}
            <div class="news-grid-body">
                <div class="news-grid-meta">
                    <span class="inshorts-badge">${category}</span>
                    <span>${metaRight}</span>
                </div>
                <h3 class="news-grid-title">${title}</h3>
                <p class="news-grid-snippet inshorts-brief">${briefText}</p>
                <div class="inshorts-card-footer">
                    <span>60s Brief</span>
                    <span class="inshorts-read-more">Full Story →</span>
                </div>
            </div>
        `;

        card.addEventListener("click", () => {
            if (pricingSection) pricingSection.classList.add("hidden");
            setNewsStageVisible(true);
            if (editionSection) editionSection.classList.remove("hidden");
            currentIndex = index;
            displayCurrentQuestion();
            editionSection.scrollIntoView({ behavior: "smooth", block: "start" });
        });

        newsGridContainer.appendChild(card);
    });
}

async function loadQuestions(dateStr = "") {
    try {
        const queryParam = dateStr ? `?selected_date=${dateStr}` : "";
        const response = await fetch(`${API_URL}${queryParam}`);
        if (response.ok) {
            const data = await response.json();
            questions = deduplicateQuestions(data);
        }
    } catch (error) {
        console.warn("Backend API unavailable:", error);
        questions = [];
    }

    applyFilters();
}

async function loadRecommendedSidebar(category, currentId) {
    if (!recommendedSidebarList) return;
    try {
        const response = await fetch(`${BASE_URL}/questions/related/${category}?exclude_id=${currentId || 0}&language=${selectedLanguage}`);
        if (!response.ok) throw new Error("Failed to fetch recommendations");
        const related = await response.json();

        if (!related || related.length === 0) {
            recommendedSidebarList.innerHTML = '<p class="recommended-placeholder">No related stories available.</p>';
            return;
        }

        recommendedSidebarList.innerHTML = related.map(story => `
            <div class="recommended-item" data-id="${story.id}">
                ${story.image ? `<img src="${story.image}" alt="Thumbnail" class="recommended-thumb">` : ""}
                <div class="recommended-item-body">
                    <span class="recommended-category">${(story.category || "GENERAL").toUpperCase()}</span>
                    <h4 class="recommended-title">${story.title}</h4>
                </div>
            </div>
        `).join("");

        recommendedSidebarList.querySelectorAll(".recommended-item").forEach(item => {
            item.addEventListener("click", () => {
                const sId = parseInt(item.getAttribute("data-id"), 10);
                const foundIndex = filteredQuestions.findIndex(q => q.id === sId);
                if (foundIndex !== -1) {
                    currentIndex = foundIndex;
                    displayCurrentQuestion();
                    window.scrollTo({ top: editionSection.offsetTop - 20, behavior: "smooth" });
                }
            });
        });
    } catch (err) {
        console.warn("Could not load recommendations sidebar:", err);
        recommendedSidebarList.innerHTML = '<p class="recommended-placeholder">Unable to load recommendations.</p>';
    }
}

function displayCurrentQuestion() {
    if (filteredQuestions.length === 0) return;

    const current = filteredQuestions[currentIndex];
    const imgSrc = current.image && current.image.trim() !== "" ? current.image : "";
    const vidSrc = current.video && current.video.trim() !== "" ? current.video.trim() : "";

    if (storyDeckCounter) {
        storyDeckCounter.textContent = `${currentIndex + 1} / ${filteredQuestions.length}`;
    }

    if (contentHeading) contentHeading.textContent = current.title || "News Headline";

    if (contentImage && contentImage.parentNode) {
        contentImage.parentNode.style.display = "block";
        if (imgSrc) {
            contentImage.src = imgSrc;
            contentImage.style.display = "block";
        } else {
            contentImage.style.display = "none";
        }
        contentImage.alt = current.title || "News image";
    }

    if (contentVideoWrapper && contentVideo) {
        if (vidSrc) {
            contentVideo.src = vidSrc;
            contentVideoWrapper.classList.remove("hidden");
        } else {
            contentVideo.removeAttribute("src");
            contentVideo.load();
            contentVideoWrapper.classList.add("hidden");
        }
    }

    if (contentDescription) contentDescription.innerHTML = current.description || "";

    if (bylineDate) {
        const metaItems = [
            current.date ? `📅 ${current.date}` : "",
            current.time ? `🕒 ${current.time}` : "",
            current.district ? `📍 ${current.district}` : ""
        ].filter(Boolean);

        bylineDate.innerHTML = metaItems.length > 0
            ? metaItems.map(item => `<span class="byline-meta-item">${item}</span>`).join("")
            : `<span class="byline-meta-item">Daily Issue</span>`;
    }

    if (bylineAuthor) bylineAuthor.textContent = current.author || "Question TV News Desk";
    if (bylineCategory) bylineCategory.textContent = `Category: ${current.category || selectedCategory}`;
    if (metaBadge) metaBadge.textContent = current.district ? `DAILY EDITION • ${current.district.toUpperCase()}` : "DAILY EDITION";

    updateButtonStates();
    loadRecommendedSidebar(current.category || "National", current.id || 0);
}

if (previousDayButton) {
    previousDayButton.addEventListener("click", function () {
        viewingPreviousMonth = false;

        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = getLocalDateString(yesterday);

        if (currentDayButtonNav) currentDayButtonNav.classList.remove("active");
        if (previousMonthButton) previousMonthButton.classList.remove("active");
        previousDayButton.classList.add("active");

        if (sectionTitle) sectionTitle.textContent = `ARCHIVE EDITION: ${yesterdayStr}`;
        if (currentDayButton) currentDayButton.classList.remove("hidden");

        const headingEl = document.getElementById("highlightsHeading") || document.querySelector(".news-grid-section h2");
        if (headingEl) headingEl.textContent = `⚡ Today's Highlights (${yesterdayStr})`;

        loadQuestions(yesterdayStr);
        showToast(`Loaded edition for ${yesterdayStr}`, "success");
    });
}

if (previousMonthButton) {
    previousMonthButton.addEventListener("click", async function () {
        try {
            const now = new Date();
            let year = now.getFullYear();
            let month = now.getMonth();

            month -= 1;
            if (month < 0) {
                month = 11;
                year -= 1;
            }

            const formattedMonth = String(month + 1).padStart(2, "0");
            const prevYearMonth = `${year}-${formattedMonth}`;

            const response = await fetch(`${PREVIOUS_MONTH_API_URL}?target_month=${prevYearMonth}`);
            if (!response.ok) throw new Error("Previous month API error");

            const rawData = await response.json();
            previousQuestions = deduplicateQuestions(rawData);

            viewingPreviousMonth = true;
            selectedCategory = "All";

            if (categoryPills) {
                document.querySelectorAll(".cat-pill").forEach(p => {
                    if (p.getAttribute("data-category") === "All") {
                        p.classList.add("active");
                    } else {
                        p.classList.remove("active");
                    }
                });
            }

            if (currentDayButtonNav) currentDayButtonNav.classList.remove("active");
            if (previousDayButton) previousDayButton.classList.remove("active");
            previousMonthButton.classList.add("active");

            if (sectionTitle) sectionTitle.textContent = `ARCHIVE EDITION: ${prevYearMonth}`;
            if (currentDayButton) currentDayButton.classList.add("hidden");

            const headingEl = document.getElementById("highlightsHeading") || document.querySelector(".news-grid-section h2");
            if (headingEl) headingEl.textContent = `⚡ PREVIOUS MONTH BRIEFS (${prevYearMonth})`;

            applyFilters();
            showToast(`Loaded archive for ${prevYearMonth}`, "success");
        } catch (error) {
            console.warn("Previous month API unavailable or failed to connect to database.", error);
            showToast("Failed to fetch archive from database.", "error");
            previousQuestions = [];
        }
    });
}

function resetToCurrentDay() {
    viewingPreviousMonth = false;
    if (pricingSection) pricingSection.classList.add("hidden");
    setNewsStageVisible(true);
    if (currentDayButtonNav) currentDayButtonNav.classList.add("active");
    if (previousDayButton) previousDayButton.classList.remove("active");
    if (previousMonthButton) previousMonthButton.classList.remove("active");
    if (sectionTitle) sectionTitle.textContent = "STORY BRIEF DECK";
    if (currentDayButton) currentDayButton.classList.add("hidden");

    const headingEl = document.getElementById("highlightsHeading") || document.querySelector(".news-grid-section h2");
    if (headingEl) headingEl.textContent = "⚡ resetToCurrentDay";

    loadQuestions(currentSelectedDate);
}

if (currentDayButton) currentDayButton.addEventListener("click", resetToCurrentDay);
if (currentDayButtonNav) currentDayButtonNav.addEventListener("click", resetToCurrentDay);