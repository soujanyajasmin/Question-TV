const PROD_BACKEND_URL = "https://question-tv-backend.onrender.com";
const BASE_URL = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
    ? "http://127.0.0.1:8000"
    : PROD_BACKEND_URL;
const API_URL = `${BASE_URL}/questions`;

let isAdmin = localStorage.getItem("isAdmin") === "true";
let autoSyncTime = true;

const adminHeaderDate = document.getElementById("adminHeaderDate");
const adminLoginSection = document.getElementById("adminLoginSection");
const adminPublishSection = document.getElementById("adminPublishSection");
const adminStoriesSection = document.getElementById("adminStoriesSection");
const adminStoriesList = document.getElementById("adminStoriesList");
const adminLoginForm = document.getElementById("adminLoginForm");
const adminLogoutBtn = document.getElementById("adminLogoutBtn");
const adminThemeBtn = document.getElementById("adminThemeBtn");
const addQuestionForm = document.getElementById("addQuestionForm");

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

function getLocalDateString(dateObj = new Date()) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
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
    if (autoSyncTime && qTimeInput) qTimeInput.value = getCurrentTimeString(now);
}

function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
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
    if (isAdmin) {
        adminLoginSection?.classList.add("hidden");
        adminPublishSection?.classList.remove("hidden");
        adminStoriesSection?.classList.remove("hidden");
        adminLogoutBtn?.classList.remove("hidden");
        loadAdminStories();
    } else {
        adminLoginSection?.classList.remove("hidden");
        adminPublishSection?.classList.add("hidden");
        adminStoriesSection?.classList.add("hidden");
        adminLogoutBtn?.classList.add("hidden");
    }
}

async function loadAdminStories() {
    if (!adminStoriesList) return;
    const dateStr = qDateInput?.value || getLocalDateString();
    try {
        const res = await fetch(`${API_URL}?selected_date=${dateStr}`);
        if (!res.ok) throw new Error("Failed to fetch stories");
        const items = await res.json();

        if (!items || items.length === 0) {
            adminStoriesList.innerHTML = "<p style='color: var(--color-text-muted);'>No stories published for this date yet.</p>";
            return;
        }

        adminStoriesList.innerHTML = items.map(story => `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border-subtle);">
                <div>
                    <strong>${story.title || "Untitled News"}</strong>
                    <div style="font-size: 0.8rem; color: var(--color-text-muted);">${story.language || "te"} • ${story.category || "General"} • ${story.date || ""}</div>
                </div>
                ${story.id ? `<button type="button" class="btn btn-sm btn-danger delete-story-btn" data-id="${story.id}">Delete</button>` : ""}
            </div>
        `).join("");

        adminStoriesList.querySelectorAll(".delete-story-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                const id = btn.getAttribute("data-id");
                if (!confirm("Delete this story?")) return;
                const delRes = await fetch(`${API_URL}/${id}`, { method: "DELETE" });
                if (delRes.ok) {
                    loadAdminStories();
                } else {
                    alert("Could not delete story.");
                }
            });
        });
    } catch (err) {
        adminStoriesList.innerHTML = "<p style='color: var(--color-text-muted);'>Unable to load stories from backend.</p>";
    }
}

document.addEventListener("DOMContentLoaded", () => {
    initAdminTheme();
    syncDateAndTime();
    setInterval(syncDateAndTime, 1000);
    updateAdminVisibility();

    qTimeInput?.addEventListener("input", () => { autoSyncTime = false; });
    qTimeInput?.addEventListener("change", () => { autoSyncTime = false; });

    qImageFileInput?.addEventListener("change", async function () {
        if (this.files && this.files[0]) {
            const base64Str = await readFileAsBase64(this.files[0]);
            if (qImageInput) qImageInput.value = base64Str;
            if (imagePreview) imagePreview.src = base64Str;
            if (imagePreviewContainer) imagePreviewContainer.style.display = "block";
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
        if (draft.image && imagePreview && imagePreviewContainer) {
            imagePreview.src = draft.image;
            imagePreviewContainer.style.display = "block";
        }
        updateVideoPreview(draft.video || "");
    });
});

adminLoginForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const pwd = document.getElementById("adminPassword")?.value || "";
    if (pwd === "admin123") {
        localStorage.setItem("isAdmin", "true");
        isAdmin = true;
        updateAdminVisibility();
    } else {
        alert("Invalid Admin Password!");
    }
});

adminLogoutBtn?.addEventListener("click", () => {
    localStorage.removeItem("isAdmin");
    isAdmin = false;
    updateAdminVisibility();
});

addQuestionForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    let finalImage = qImageInput?.value.trim() || "";
    let finalVideo = qVideoInput?.value.trim() || "";

    if (qImageFileInput?.files?.length) {
        finalImage = await readFileAsBase64(qImageFileInput.files[0]);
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
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || "Failed to publish news");
        }

        alert("News published successfully! Refresh the user page to view it.");
        addQuestionForm.reset();
        if (qImageInput) qImageInput.value = "";
        if (qVideoInput) qVideoInput.value = "";
        if (richEditor) richEditor.innerHTML = "";
        if (imagePreviewContainer) imagePreviewContainer.style.display = "none";
        updateVideoPreview("");
        autoSyncTime = true;
        if (qDateInput) qDateInput.value = getLocalDateString();
        if (qTimeInput) qTimeInput.value = getCurrentTimeString();
        loadAdminStories();
    } catch (error) {
        alert(`Failed to publish: ${error.message}`);
    }
});