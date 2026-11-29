(() => {
  "use strict";

  const STORAGE_KEY = "noto_personal_notes_v1";
  const $ = (id) => document.getElementById(id);
  let notes = loadNotes();
  let editingId = null;
  let pendingDeleteId = null;
  let activeView = "all";
  let toastTimer;

  function loadNotes() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter(n => n && typeof n.id === "string" && typeof n.name === "string" && typeof n.description === "string") : [];
    } catch { return []; }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
      return true;
    } catch {
      showToast("ذخیره‌سازی انجام نشد؛ فضای مرورگر ممکن است پر باشد.");
      return false;
    }
  }

  function showToast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function faNumber(value) {
    return new Intl.NumberFormat("fa-IR").format(value);
  }

  function formatDate(value) {
    try {
      return new Intl.DateTimeFormat("fa-IR", { year:"numeric", month:"short", day:"numeric" }).format(new Date(value));
    } catch { return "تاریخ نامشخص"; }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    })[char]);
  }

  function normalizeTitle(value) {
    return String(value || "")
      .toLocaleLowerCase("fa")
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[\\u064B-\\u065F\\u0670]/g, "")
      .replace(/[\\sـ]+/g, " ")
      .trim();
  }

  function findTitleMatches(value) {
    const title = normalizeTitle(value);
    if (title.length < 2) return [];
    return notes
      .filter(note => note.id !== editingId)
      .map(note => {
        const candidate = normalizeTitle(note.name);
        const exact = candidate === title;
        const similar = !exact && (
          (title.length >= 3 && (candidate.includes(title) || title.includes(candidate))) ||
          title.split(" ").filter(Boolean).some(word => word.length >= 3 && candidate.split(" ").includes(word))
        );
        return { note, exact, similar };
      })
      .filter(item => item.exact || item.similar)
      .sort((a, b) => Number(b.exact) - Number(a.exact))
      .slice(0, 4);
  }

  function renderDuplicateSuggestions() {
    const panel = $("duplicatePanel");
    const matches = findTitleMatches($("noteName").value);
    if (!matches.length) {
      panel.hidden = true;
      panel.innerHTML = "";
      return;
    }
    panel.hidden = false;
    panel.innerHTML = `
      <div class="duplicate-head">${matches.some(m => m.exact) ? "⚠ عنوان تکراری پیدا شد" : "✦ عنوان‌های مشابه پیدا شدند"}</div>
      ${matches.map(({note, exact}) => `
        <div class="duplicate-item">
          <div class="duplicate-info">
            <strong>${escapeHTML(note.name)} ${exact ? "· عنوان یکسان" : "· عنوان مشابه"}</strong>
            <span>${escapeHTML(note.description.slice(0, 105))}${note.description.length > 105 ? "…" : ""}</span>
          </div>
          <div class="duplicate-actions">
            <button type="button" data-duplicate-action="edit" data-id="${escapeHTML(note.id)}">بارگذاری و ویرایش</button>
            <button type="button" class="new-copy" data-duplicate-action="new" data-id="${escapeHTML(note.id)}">ثبت جداگانه</button>
          </div>
        </div>
      `).join("")}
    `;
  }

  function render() {
    const sorted = [...notes].sort((a,b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
    const query = $("searchInput").value.trim().toLocaleLowerCase("fa");
    const filtered = sorted.filter(note =>
      note.name.toLocaleLowerCase("fa").includes(query) ||
      note.description.toLocaleLowerCase("fa").includes(query)
    );

    $("totalCount").textContent = faNumber(notes.length);
    $("sideCount").textContent = faNumber(notes.length);
    $("lastSaved").textContent = sorted.length ? formatDate(sorted[0].updatedAt || sorted[0].createdAt) : "—";
    $("resultsLabel").textContent = `${faNumber(filtered.length)} مورد`;
    $("notesGrid").innerHTML = filtered.map(note => `
      <article class="note-card">
        <div class="note-card-top">
          <div class="note-symbol">▤</div>
          <div class="note-heading">
            <h3>${escapeHTML(note.name)}</h3>
            <span class="note-date">${formatDate(note.updatedAt || note.createdAt)}</span>
          </div>
        </div>
        <p class="note-description">${escapeHTML(note.description)}</p>
        <div class="note-actions">
          <button class="text-action" data-action="edit" data-id="${escapeHTML(note.id)}">✎ ویرایش</button>
          <button class="text-action delete" data-action="delete" data-id="${escapeHTML(note.id)}">⌫ حذف</button>
        </div>
      </article>
    `).join("");

    const empty = $("emptyState");
    empty.hidden = filtered.length !== 0;
    $("emptyTitle").textContent = notes.length === 0 ? "هنوز چیزی ثبت نکردی" : "نتیجه‌ای پیدا نشد";
    $("emptyText").textContent = notes.length === 0
      ? "اولین اطلاعاتت را ثبت کن تا آرشیوت شکل بگیرد."
      : "عنوان یا عبارت دیگری را امتحان کن.";
    $("emptyAdd").hidden = notes.length !== 0;
  }

  function showView(view) {
    activeView = view;
    const isEditor = view === "add";
    $("listView").hidden = isEditor;
    $("editorView").hidden = !isEditor;
    $("pageTitle").textContent = isEditor ? (editingId ? "ویرایش اطلاعات" : "ثبت اطلاعات جدید") : "همه یادداشت‌ها";
    $("pageSubtitle").textContent = isEditor ? "جزئیات را وارد کن و در آرشیو شخصی‌ات نگه دار." : "اطلاعاتت را یک‌جا نگه دار و هر وقت خواستی پیدایشان کن.";
    $("eyebrow").textContent = isEditor ? "ثبت و مدیریت اطلاعات" : "آرشیو شخصی تو";
    $("headingAdd").hidden = isEditor;
    document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  }

  function openEditor(note = null) {
    editingId = note ? note.id : null;
    $("editorTitle").textContent = note ? "ویرایش اطلاعات" : "ثبت اطلاعات";
    $("saveButton").innerHTML = note ? "ذخیره تغییرات <span>←</span>" : "ذخیره اطلاعات <span>←</span>";
    $("noteName").value = note ? note.name : "";
    $("noteDescription").value = note ? note.description : "";
    updateCounters();
    showView("add");
    renderDuplicateSuggestions();
    $("noteName").focus();
  }

  function closeEditor() {
    editingId = null;
    $("noteForm").reset();
    $("duplicatePanel").hidden = true;
    $("duplicatePanel").innerHTML = "";
    updateCounters();
    showView("all");
  }

  function updateCounters() {
    $("nameCounter").textContent = `${faNumber($("noteName").value.length)} / ۱۲۰`;
    $("descCounter").textContent = `${faNumber($("noteDescription").value.length)} کاراکتر`;
  }

  $("noteForm").addEventListener("submit", event => {
    event.preventDefault();
    const name = $("noteName").value.trim();
    const description = $("noteDescription").value.trim();
    if (!name || !description) return showToast("عنوان و توضیحات را کامل کن.");

    const wasEditing = Boolean(editingId);
    const exactDuplicate = findTitleMatches(name).find(match => match.exact);
    if (!wasEditing && exactDuplicate) {
      const proceed = confirm(`عنوان «${exactDuplicate.note.name}» قبلاً ثبت شده است.\\n\\nمی‌توانی از بخش پیشنهادها اطلاعات قبلی را ویرایش کنی.\\nاگر مطمئنی می‌خواهی یک مورد جداگانه بسازی، تأیید را بزن.`);
      if (!proceed) return;
    }

    const now = new Date().toISOString();
    if (editingId) {
      const index = notes.findIndex(n => n.id === editingId);
      if (index !== -1) notes[index] = { ...notes[index], name, description, updatedAt: now };
    } else {
      notes.push({ id: (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`), name, description, createdAt: now, updatedAt: now });
    }
    if (persist()) {
      closeEditor();
      render();
      showToast(wasEditing ? "تغییرات ذخیره شد." : "اطلاعات با موفقیت ثبت شد.");
    }
  });

  $("notesGrid").addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const note = notes.find(n => n.id === button.dataset.id);
    if (!note) return;
    if (button.dataset.action === "edit") openEditor(note);
    if (button.dataset.action === "delete") {
      pendingDeleteId = note.id;
      $("confirmModal").hidden = false;
    }
  });

  $("keepNote").addEventListener("click", () => { $("confirmModal").hidden = true; pendingDeleteId = null; });
  $("confirmModal").addEventListener("click", event => {
    if (event.target === $("confirmModal")) $("keepNote").click();
  });
  $("deleteNote").addEventListener("click", () => {
    if (!pendingDeleteId) return;
    notes = notes.filter(n => n.id !== pendingDeleteId);
    persist();
    $("confirmModal").hidden = true;
    pendingDeleteId = null;
    render();
    showToast("اطلاعات حذف شد.");
  });

  $("headingAdd").addEventListener("click", () => openEditor());
  $("emptyAdd").addEventListener("click", () => openEditor());
  $("cancelEdit").addEventListener("click", closeEditor);
  $("searchInput").addEventListener("input", render);
  $("noteName").addEventListener("input", () => {
    updateCounters();
    renderDuplicateSuggestions();
  });
  $("duplicatePanel").addEventListener("click", event => {
    const button = event.target.closest("button[data-duplicate-action]");
    if (!button) return;
    const existing = notes.find(note => note.id === button.dataset.id);
    if (!existing) return;
    if (button.dataset.duplicateAction === "edit") {
      openEditor(existing);
      showToast("اطلاعات قبلی برای ویرایش بارگذاری شد.");
    } else if (button.dataset.duplicateAction === "new") {
      showToast("می‌توانی این مورد را به‌عنوان یک اطلاعات جداگانه ذخیره کنی.");
      $("noteDescription").focus();
    }
  });
  $("noteDescription").addEventListener("input", updateCounters);
  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => button.dataset.view === "add" ? openEditor() : showView("all"));
  });

  $("exportButton").addEventListener("click", () => {
    const payload = { app: "Noto", version: 1, exportedAt: new Date().toISOString(), notes };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `noto-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("فایل پشتیبان آماده شد.");
  });

  $("importButton").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = Array.isArray(parsed) ? parsed : parsed.notes;
      if (!Array.isArray(incoming)) throw new Error("ساختار فایل معتبر نیست.");
      const valid = incoming.filter(n => n && typeof n.name === "string" && typeof n.description === "string")
        .map(n => ({
          id: typeof n.id === "string" ? n.id : (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
          name: n.name.trim(),
          description: n.description,
          createdAt: n.createdAt || new Date().toISOString(),
          updatedAt: n.updatedAt || n.createdAt || new Date().toISOString()
        })).filter(n => n.name);
      if (!valid.length && incoming.length) throw new Error("یادداشت معتبری در فایل پیدا نشد.");
      const shouldReplace = confirm("برای وارد کردن فایل، «تأیید» را بزن تا اطلاعات فعلی با اطلاعات فایل جایگزین شود.\nبرای لغو، «لغو» را بزن.");
      if (shouldReplace) {
        notes = valid;
        persist();
        render();
        showToast(`${faNumber(valid.length)} مورد وارد شد.`);
      }
    } catch (error) {
      showToast(error.message || "خواندن فایل ناموفق بود.");
    } finally {
      event.target.value = "";
    }
  });

  $("themeToggle").addEventListener("click", () => {
    document.body.classList.toggle("dark");
    const dark = document.body.classList.contains("dark");
    $("themeToggle").textContent = dark ? "☀" : "☾";
    localStorage.setItem("noto_theme", dark ? "dark" : "light");
  });

  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (activeView !== "all") showView("all");
      $("searchInput").focus();
    }
    if (event.key === "Escape" && !$("confirmModal").hidden) $("keepNote").click();
  });

  if (localStorage.getItem("noto_theme") === "dark") {
    document.body.classList.add("dark");
    $("themeToggle").textContent = "☀";
  }
  render();
  showView("all");
})(); 
