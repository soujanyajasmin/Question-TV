const PROD_BACKEND_URL = "https://question-tv-backend.onrender.com";
const BASE_URL = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
    ? "http://127.0.0.1:8000"
    : PROD_BACKEND_URL;
const API_URL = `${BASE_URL}/questions`;
const PREVIOUS_MONTH_API_URL = `${BASE_URL}/questions/previous-month`;
const ADMIN_LOGIN_URL = `${BASE_URL}/api/v1/admin/login`;
const ADMIN_VERIFY_CODE_URL = `${BASE_URL}/api/v1/admin/verify-code`;
const ADMIN_EMAIL = "questiontvtelugu@gmail.com";

const SESSION_DURATION_MS = 30 * 60 * 1000; // Half an hour (30 minutes)
const SESSION_EXPIRY_KEY = "qtv_admin_session_expires_at";
const ADMIN_TOKEN_KEY = "qtv_admin_access_token";

let sessionTimeoutId = null;
let isAdmin = hasValidSession();

let autoSyncTime = true;
let currentAdminStories = [];
let editingStoryId = null;
let adminFilterDate = "";
let viewingPreviousMonthInAdmin = false;

const adminHeaderDate = document.getElementById("adminHeaderDate");
const adminLoginSection = document.getElementById("adminLoginSection");
const adminPublishSection = document.getElementById("adminPublishSection");
const adminStoriesSection = document.getElementById("adminStoriesSection");
const adminStoriesList = document.getElementById("adminStoriesList");
const adminStoryPreview = document.getElementById("adminStoryPreview");
const adminLoginForm = document.getElementById("adminLoginForm");
const adminCodeForm = document.getElementById("adminCodeForm");
const backToPasswordBtn = document.getElementById("backToPasswordBtn");
const codeSentNotice = document.getElementById("codeSentNotice");
const adminLogoutBtn = document.getElementById("adminLogoutBtn");
const adminThemeBtn = document.getElementById("adminThemeBtn");
const addQuestionForm = document.getElementById("addQuestionForm");
const adminFormHeading = document.getElementById("adminFormHeading");
const submitNewsBtn = document.getElementById("submitNewsBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

const qDateInput = document.getElementById("qDate");
const qDistrictInput = document.getElementById("qDistrict");
const qTimeInput = document.getElementById("qTime");
const qTitleInput = document.getElementById("qTitle");
const qAuthorInput = document.getElementById("qAuthor");
const qCategoryInput = document.getElementById("qCategory");
const qLanguageInput = document.getElementById("qLanguage");
const qImageInput = document.getElementById("qImage");
const qImageFileInput = document.getElementById("qImageFile");
const imagePreviewContainer = document.getElementById("imagePreviewContainer");
const imagePreview = document.getElementById("imagePreview");

const qVideoInput = document.getElementById("qVideo");
const qVideoFileInput = document.getElementById("qVideoFile");
const videoPreviewContainer = document.getElementById("videoPreviewContainer");
const videoPreview = document.getElementById("videoPreview");
const richEditor = document.getElementById("richEditor");

function getAdminToken() {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
}

function getAuthHeaders(extraHeaders = {}) {
    const token = getAdminToken();
    return {
        ...extraHeaders,
        ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
}

function hasValidSession() {
    const expiryRaw = localStorage.getItem(SESSION_EXPIRY_KEY);
    if (!expiryRaw) {
        localStorage.removeItem("isAdmin");
        return false;
    }
    const expiryTime = Number(expiryRaw);
    if (!Number.isFinite(expiryTime) || Date.now() >= expiryTime) {
        localStorage.removeItem(SESSION_EXPIRY_KEY);
        localStorage.removeItem("isAdmin");
        sessionStorage.removeItem(ADMIN_TOKEN_KEY);
        return false;
    }
    return true;
}

function scheduleSessionExpiry() {
    if (sessionTimeoutId) {
        clearTimeout(sessionTimeoutId);
        sessionTimeoutId = null;
    }
    const expiryRaw = localStorage.getItem(SESSION_EXPIRY_KEY);
    if (!expiryRaw) return;
    const remaining = Number(expiryRaw) - Date.now();
    if (remaining <= 0) {
        logoutAdminSession();
        return;
    }
    sessionTimeoutId = setTimeout(() => {
        logoutAdminSession();
    }, remaining);
}

function startAdminSession(accessToken = "") {
    const expiresAt = Date.now() + SESSION_DURATION_MS;
    localStorage.setItem(SESSION_EXPIRY_KEY, String(expiresAt));
    localStorage.setItem("isAdmin", "true");
    if (accessToken) {
        sessionStorage.setItem(ADMIN_TOKEN_KEY, accessToken);
    }
    isAdmin = true;
    scheduleSessionExpiry();
}

function showPasswordStep() {
    adminLoginForm?.reset();
    adminCodeForm?.reset();
    adminLoginForm?.classList.remove("hidden");
    adminCodeForm?.classList.add("hidden");
    const adminPasswordInput = document.getElementById("adminPassword");
    const togglePasswordBtn = document.getElementById("togglePasswordBtn");
    if (adminPasswordInput) adminPasswordInput.type = "password";
    if (togglePasswordBtn) togglePasswordBtn.textContent = "👁️";
}

function showCodeStep(emailText = ADMIN_EMAIL) {
    adminLoginForm?.classList.add("hidden");
    adminCodeForm?.classList.remove("hidden");
    if (codeSentNotice) {
        codeSentNotice.textContent = `3-digit code sent to ${emailText}. Enter it below to open the Admin Desk.`;
    }
    document.getElementById("adminOtpCode")?.focus();
}

function logoutAdminSession() {
    if (sessionTimeoutId) {
        clearTimeout(sessionTimeoutId);
        sessionTimeoutId = null;
    }
    localStorage.removeItem(SESSION_EXPIRY_KEY);
    localStorage.removeItem("isAdmin");
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    isAdmin = false;
    adminFilterDate = "";
    viewingPreviousMonthInAdmin = false;
    showPasswordStep();
    resetEditorToCreateMode();
    updateAdminVisibility();
}

function getLocalDateString(dateObj = new Date()) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function getYesterdayDateString() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDateString(d);
}

function getPreviousMonthYearMonthString() {
    const now = new Date();
    let year = now.getFullYear();
    let month = now.getMonth();
    month -= 1;
    if (month < 0) {
        month = 11;
        year -= 1;
    }
    return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function getCurrentTimeString(dateObj = new Date()) {
    const hours = String(dateObj.getHours()).padStart(2, "0");
    const minutes = String(dateObj.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
}

function syncDateAndTime() {
    const now = new Date();
    const dateStr = getLocalDateString(now);
    if (adminHeaderDate) adminHeaderDate.textContent = `DATE: ${dateStr}`;
    if (qDateInput && !qDateInput.value) qDateInput.value = dateStr;
    if (autoSyncTime && !editingStoryId && qTimeInput) {
        qTimeInput.value = getCurrentTimeString(now);
    }
}

function ensureStoriesDateBar() {
    if (!adminStoriesSection || !adminStoriesList) return;
    if (document.getElementById("adminStoriesDateBar")) return;

    const bar = document.createElement("div");
    bar.id = "adminStoriesDateBar";
    bar.style.cssText = "display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px;";
    bar.innerHTML = `
        <input type="date" id="adminFilterDateInput" class="form-control" style="max-width: 180px;">
        <button type="button" id="adminYesterdayBtn" class="btn btn-sm btn-outline">Yesterday</button>
        <button type="button" id="adminTodayBtn" class="btn btn-sm btn-outline">Today</button>
        <button type="button" id="adminPrevMonthBtn" class="btn btn-sm btn-outline">Previous Month</button>
    `;
    adminStoriesList.parentNode.insertBefore(bar, adminStoriesList);

    const filterInput = document.getElementById("adminFilterDateInput");
    const initialDate = adminFilterDate || qDateInput?.value || getLocalDateString();
    if (filterInput) {
        filterInput.value = initialDate;
        filterInput.addEventListener("change", () => {
            viewingPreviousMonthInAdmin = false;
            adminFilterDate = filterInput.value || getLocalDateString();
            loadAdminStories(adminFilterDate);
        });
    }

    document.getElementById("adminYesterdayBtn")?.addEventListener("click", () => {
        viewingPreviousMonthInAdmin = false;
        const y = getYesterdayDateString();
        adminFilterDate = y;
        if (filterInput) filterInput.value = y;
        loadAdminStories(y);
    });

    document.getElementById("adminTodayBtn")?.addEventListener("click", () => {
        viewingPreviousMonthInAdmin = false;
        const t = getLocalDateString();
        adminFilterDate = t;
        if (filterInput) filterInput.value = t;
        loadAdminStories(t);
    });

    document.getElementById("adminPrevMonthBtn")?.addEventListener("click", () => {
        loadAdminPreviousMonthStories();
    });
}

function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function compressImageAsBase64(file, maxWidth = 800, quality = 0.7) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement("canvas");
                const scale = Math.min(1, maxWidth / img.width);
                canvas.width = img.width * scale;
                canvas.height = img.height * scale;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function updateImagePreview(src) {
    if (!imagePreviewContainer || !imagePreview) return;
    if (src && src.trim() !== "") {
        imagePreview.src = src.trim();
        imagePreviewContainer.style.display = "block";
    } else {
        imagePreview.removeAttribute("src");
        imagePreviewContainer.style.display = "none";
    }
}

function updateVideoPreview(src) {
    if (!videoPreviewContainer || !videoPreview) return;
    if (src && src.trim() !== "") {
        videoPreview.src = src.trim();
        videoPreviewContainer.style.display = "block";
    } else {
        videoPreview.removeAttribute("src");
        videoPreview.load();
        videoPreviewContainer.style.display = "none";
    }
}

function resetEditorToCreateMode() {
    editingStoryId = null;
    addQuestionForm?.reset();
    if (qImageInput) qImageInput.value = "";
    if (qVideoInput) qVideoInput.value = "";
    if (richEditor) richEditor.innerHTML = "";
    updateImagePreview("");
    updateVideoPreview("");
    autoSyncTime = true;
    if (qDateInput) qDateInput.value = getLocalDateString();
    if (qTimeInput) qTimeInput.value = getCurrentTimeString();
    if (adminFormHeading) adminFormHeading.textContent = "Publish News to User Page";
    if (submitNewsBtn) submitNewsBtn.textContent = "Publish News";
    cancelEditBtn?.classList.add("hidden");
}

function startEditingStory(story) {
    if (!story) return;
    editingStoryId = story.id ?? null;
    autoSyncTime = false;

    if (qDateInput) qDateInput.value = story.date || getLocalDateString();
    if (qDistrictInput) qDistrictInput.value = story.district || "";
    if (qTimeInput) qTimeInput.value = story.time || getCurrentTimeString();
    if (qTitleInput) qTitleInput.value = story.title || "";
    if (qAuthorInput) qAuthorInput.value = story.author || "Question TV News Desk";
    if (qCategoryInput) qCategoryInput.value = story.category || "National";
    if (qLanguageInput) qLanguageInput.value = story.language || "te";
    if (qImageInput) qImageInput.value = story.image || "";
    if (qImageFileInput) qImageFileInput.value = "";
    if (qVideoInput) qVideoInput.value = story.video || "";
    if (qVideoFileInput) qVideoFileInput.value = "";
    if (richEditor) richEditor.innerHTML = story.description || "";

    updateImagePreview(story.image || "");
    updateVideoPreview(story.video || "");

    if (adminFormHeading) adminFormHeading.textContent = "Edit Story";
    if (submitNewsBtn) submitNewsBtn.textContent = "Update News";
    cancelEditBtn?.classList.remove("hidden");

    adminPublishSection?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function initAdminTheme() {
    const isDark = localStorage.getItem("theme") === "dark";
    document.body.classList.toggle("dark-mode", isDark);
    if (adminThemeBtn) {
        adminThemeBtn.textContent = isDark ? "☀️ Light Mode" : "🌙 Dark Mode";
        adminThemeBtn.addEventListener("click", () => {
            const nextDark = document.body.classList.toggle("dark-mode");
            localStorage.setItem("theme", nextDark ? "dark" : "light");
            adminThemeBtn.textContent = nextDark ? "☀️ Light Mode" : "🌙 Dark Mode";
        });
    }
}

function updateAdminVisibility() {
    isAdmin = hasValidSession();
    if (isAdmin) {
        adminLoginSection?.classList.add("hidden");
        adminPublishSection?.classList.remove("hidden");
        adminStoriesSection?.classList.remove("hidden");
        adminLogoutBtn?.classList.remove("hidden");
        ensureStoriesDateBar();
        if (viewingPreviousMonthInAdmin) {
            loadAdminPreviousMonthStories();
        } else {
            loadAdminStories(adminFilterDate || qDateInput?.value || getLocalDateString());
        }
    } else {
        adminLoginSection?.classList.remove("hidden");
        adminPublishSection?.classList.add("hidden");
        adminStoriesSection?.classList.add("hidden");
        adminLogoutBtn?.classList.add("hidden");
    }
}

function renderAdminStoryDetails(story) {
    if (!adminStoryPreview || !story) return;
    adminStoryPreview.classList.remove("hidden");
    adminStoryPreview.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px;">
            <h4 style="margin: 0;">${story.title || "Untitled News"}</h4>
            <button type="button" id="closeStoryPreviewBtn" class="btn btn-sm btn-outline">Close</button>
        </div>
        <div style="font-size: 0.85rem; color: var(--color-text-muted); margin-bottom: 10px;">
            Language: <strong>${story.language || "te"}</strong> • Category: <strong>${story.category || "General"}</strong> • District: <strong>${story.district || "N/A"}</strong> • Date: <strong>${story.date || ""}</strong> ${story.time ? `• Time: <strong>${story.time}</strong>` : ""} • Author: <strong>${story.author || "Question TV News Desk"}</strong>
        </div>
        ${story.image ? `<img src="${story.image}" alt="Story image" style="max-width: 100%; max-height: 220px; border-radius: 6px; margin-bottom: 10px; object-fit: cover;">` : ""}
        ${story.video ? `<video src="${story.video}" controls style="max-width: 100%; max-height: 220px; border-radius: 6px; margin-bottom: 10px;"></video>` : ""}
        <div style="line-height: 1.5;">${story.description || "<em>No story body added.</em>"}</div>
    `;

    document.getElementById("closeStoryPreviewBtn")?.addEventListener("click", () => {
        adminStoryPreview.classList.add("hidden");
        adminStoryPreview.innerHTML = "";
    });
}

function renderAdminStoriesList(emptyLabel) {
    if (!adminStoriesList) return;

    if (currentAdminStories.length === 0) {
        adminStoriesList.innerHTML = `<p style='color: var(--color-text-muted);'>${emptyLabel}</p>`;
        adminStoryPreview?.classList.add("hidden");
        return;
    }

    adminStoriesList.innerHTML = currentAdminStories.map((story, idx) => `
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border-subtle);">
            <div style="cursor: pointer; flex: 1;" class="view-story-item" data-index="${idx}">
                <strong>${story.title || "Untitled News"}</strong>
                <div style="font-size: 0.8rem; color: var(--color-text-muted);">${story.language || "te"} • ${story.category || "General"} • ${story.district || "General"} • ${story.date || ""}</div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <button type="button" class="btn btn-sm btn-outline view-story-btn" data-index="${idx}">View</button>
                <button type="button" class="btn btn-sm btn-outline edit-story-btn" data-index="${idx}">Edit</button>
                ${story.id ? `<button type="button" class="btn btn-sm btn-danger delete-story-btn" data-id="${story.id}">Delete</button>` : ""}
            </div>
        </div>
    `).join("");

    adminStoriesList.querySelectorAll(".view-story-item, .view-story-btn").forEach(el => {
        el.addEventListener("click", () => {
            const idx = parseInt(el.getAttribute("data-index"), 10);
            renderAdminStoryDetails(currentAdminStories[idx]);
        });
    });

    adminStoriesList.querySelectorAll(".edit-story-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const idx = parseInt(btn.getAttribute("data-index"), 10);
            startEditingStory(currentAdminStories[idx]);
        });
    });

    adminStoriesList.querySelectorAll(".delete-story-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
            const id = btn.getAttribute("data-id");
            if (!confirm("Delete this story?")) return;
            const delRes = await fetch(`${API_URL}/${id}`, {
                method: "DELETE",
                headers: getAuthHeaders()
            });
            if (delRes.status === 401 || delRes.status === 403) {
                logoutAdminSession();
                alert("Session expired or unauthorized. Please log in again.");
                return;
            }
            if (delRes.ok) {
                if (String(editingStoryId) === String(id)) {
                    resetEditorToCreateMode();
                }
                adminStoryPreview?.classList.add("hidden");
                if (viewingPreviousMonthInAdmin) {
                    loadAdminPreviousMonthStories();
                } else {
                    loadAdminStories(adminFilterDate || qDateInput?.value || getLocalDateString());
                }
            } else {
                alert("Could not delete story.");
            }
        });
    });
}

async function loadAdminPreviousMonthStories() {
    if (!adminStoriesList) return;
    viewingPreviousMonthInAdmin = true;
    const prevMonth = getPreviousMonthYearMonthString();
    try {
        const res = await fetch(`${PREVIOUS_MONTH_API_URL}?target_month=${prevMonth}`);
        if (!res.ok) throw new Error("Failed to fetch previous month stories");
        const items = await res.json();
        currentAdminStories = Array.isArray(items) ? items : [];
        renderAdminStoriesList(`No stories published for ${prevMonth} yet.`);
    } catch (err) {
        adminStoriesList.innerHTML = "<p style='color: var(--color-text-muted);'>Unable to load previous month stories from backend.</p>";
    }
}

async function loadAdminStories(overrideDate = "") {
    if (!adminStoriesList) return;
    viewingPreviousMonthInAdmin = false;
    const dateStr = overrideDate || adminFilterDate || qDateInput?.value || getLocalDateString();
    adminFilterDate = dateStr;

    const filterInput = document.getElementById("adminFilterDateInput");
    if (filterInput && filterInput.value !== dateStr) {
        filterInput.value = dateStr;
    }

    try {
        const res = await fetch(`${API_URL}?selected_date=${dateStr}`);
        if (!res.ok) throw new Error("Failed to fetch stories");
        const items = await res.json();
        currentAdminStories = Array.isArray(items) ? items : [];
        renderAdminStoriesList(`No stories published for ${dateStr} yet.`);
    } catch (err) {
        adminStoriesList.innerHTML = "<p style='color: var(--color-text-muted);'>Unable to load stories from backend.</p>";
    }
}

document.addEventListener("DOMContentLoaded", () => {
    initAdminTheme();
    syncDateAndTime();
    setInterval(syncDateAndTime, 1000);
    updateAdminVisibility();

    if (isAdmin) {
        scheduleSessionExpiry();
    }

    const togglePasswordBtn = document.getElementById("togglePasswordBtn");
    const adminPasswordInput = document.getElementById("adminPassword");
    if (togglePasswordBtn && adminPasswordInput) {
        togglePasswordBtn.addEventListener("click", () => {
            const isPassword = adminPasswordInput.type === "password";
            adminPasswordInput.type = isPassword ? "text" : "password";
            togglePasswordBtn.textContent = isPassword ? "🙈" : "👁️";
        });
    }

    backToPasswordBtn?.addEventListener("click", () => {
        showPasswordStep();
    });

    cancelEditBtn?.addEventListener("click", () => {
        resetEditorToCreateMode();
    });

    const handleFormDateChange = () => {
        if (isAdmin && !editingStoryId) {
            viewingPreviousMonthInAdmin = false;
            adminFilterDate = qDateInput?.value || getLocalDateString();
            loadAdminStories(adminFilterDate);
        }
    };
    qDateInput?.addEventListener("change", handleFormDateChange);
    qDateInput?.addEventListener("input", handleFormDateChange);

    qTimeInput?.addEventListener("input", () => { autoSyncTime = false; });
    qTimeInput?.addEventListener("change", () => { autoSyncTime = false; });

    qImageFileInput?.addEventListener("change", async function () {
        if (this.files && this.files[0]) {
            const base64Str = await compressImageAsBase64(this.files[0]);
            if (qImageInput) qImageInput.value = base64Str;
            updateImagePreview(base64Str);
        }
    });

    qVideoFileInput?.addEventListener("change", async function () {
        if (this.files && this.files[0]) {
            const base64Vid = await readFileAsBase64(this.files[0]);
            if (qVideoInput) qVideoInput.value = base64Vid;
            updateVideoPreview(base64Vid);
        }
    });

    document.getElementById("richBoldBtn")?.addEventListener("click", () => document.execCommand("bold"));
    document.getElementById("richItalicBtn")?.addEventListener("click", () => document.execCommand("italic"));
    document.getElementById("richListBtn")?.addEventListener("click", () => document.execCommand("insertUnorderedList"));

    document.getElementById("saveDraftBtn")?.addEventListener("click", async () => {
        const draft = {
            date: qDateInput?.value || getLocalDateString(),
            district: qDistrictInput?.value || "",
            time: qTimeInput?.value || getCurrentTimeString(),
            title: qTitleInput?.value || "",
            author: qAuthorInput?.value || "",
            category: qCategoryInput?.value || "National",
            language: qLanguageInput?.value || "te",
            image: qImageInput?.value || "",
            video: qVideoInput?.value || "",
            description: richEditor?.innerHTML || ""
        };
        localStorage.setItem("admin_draft", JSON.stringify(draft));
        alert("Draft saved!");
    });

    document.getElementById("loadDraftBtn")?.addEventListener("click", () => {
        const raw = localStorage.getItem("admin_draft");
        if (!raw) return alert("No saved draft found.");
        const draft = JSON.parse(raw);
        autoSyncTime = false;
        if (qDateInput) qDateInput.value = draft.date || getLocalDateString();
        if (qDistrictInput) qDistrictInput.value = draft.district || "";
        if (qTimeInput) qTimeInput.value = draft.time || getCurrentTimeString();
        if (qTitleInput) qTitleInput.value = draft.title || "";
        if (qAuthorInput) qAuthorInput.value = draft.author || "";
        if (qCategoryInput) qCategoryInput.value = draft.category || "National";
        if (qLanguageInput) qLanguageInput.value = draft.language || "te";
        if (qImageInput) qImageInput.value = draft.image || "";
        if (qVideoInput) qVideoInput.value = draft.video || "";
        if (richEditor) richEditor.innerHTML = draft.description || "";
        updateImagePreview(draft.image || "");
        updateVideoPreview(draft.video || "");
    });
});

adminLoginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pwdInput = document.getElementById("adminPassword");
    const pwd = pwdInput?.value || "";

    try {
        const response = await fetch(ADMIN_LOGIN_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: ADMIN_EMAIL,
                password: pwd
            })
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            alert(data.detail || "Invalid Admin Password!");
            return;
        }

        if (pwdInput) pwdInput.value = "";
        showCodeStep(data.admin_email || ADMIN_EMAIL);
    } catch (error) {
        alert("Unable to reach backend server for admin login.");
    }
});

adminCodeForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const codeInput = document.getElementById("adminOtpCode");
    const code = codeInput?.value.trim() || "";

    try {
        const response = await fetch(ADMIN_VERIFY_CODE_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: ADMIN_EMAIL,
                code
            })
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            alert(data.detail || "Invalid or expired verification code!");
            return;
        }

        showPasswordStep();
        startAdminSession(data.access_token || "");
        updateAdminVisibility();
    } catch (error) {
        alert("Unable to reach backend server to verify code.");
    }
});

adminLogoutBtn?.addEventListener("click", () => {
    logoutAdminSession();
});

addQuestionForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    let finalImage = qImageInput?.value.trim() || "";
    let finalVideo = qVideoInput?.value.trim() || "";

    if (qImageFileInput?.files?.length) {
        finalImage = await compressImageAsBase64(qImageFileInput.files[0]);
    }
    if (qVideoFileInput?.files?.length) {
        finalVideo = await readFileAsBase64(qVideoFileInput.files[0]);
    }

    const payload = {
        date: qDateInput?.value || getLocalDateString(),
        district: qDistrictInput?.value.trim() || "General",
        time: qTimeInput?.value || getCurrentTimeString(),
        title: qTitleInput?.value.trim() || "Untitled News",
        author: qAuthorInput?.value.trim() || "Question TV News Desk",
        category: qCategoryInput?.value || "National",
        language: qLanguageInput?.value || "te",
        image: finalImage,
        video: finalVideo,
        description: richEditor?.innerHTML || ""
    };

    try {
        const isEditing = editingStoryId !== null && editingStoryId !== undefined && editingStoryId !== "";
        const targetUrl = isEditing ? `${API_URL}/${editingStoryId}` : API_URL;
        let response = await fetch(targetUrl, {
            method: isEditing ? "PUT" : "POST",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify(payload)
        });

        if (isEditing && response.status === 405) {
            response = await fetch(targetUrl, {
                method: "PATCH",
                headers: getAuthHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify(payload)
            });
        }

        if (response.status === 401 || response.status === 403) {
            logoutAdminSession();
            throw new Error("Admin session expired or unauthorized. Please log in again.");
        }

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || (isEditing ? "Failed to update news" : "Failed to publish news"));
        }

        alert(isEditing
            ? "News updated successfully! Refresh the user page to see the changes."
            : "News published successfully! Refresh the user page to view it.");

        const savedDate = payload.date;
        resetEditorToCreateMode();
        adminStoryPreview?.classList.add("hidden");
        loadAdminStories(savedDate);
    } catch (error) {
        alert(`Failed to save: ${error.message}`);
    }
});