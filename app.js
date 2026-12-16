(function () {
  'use strict';

  const STORAGE_KEYS = {
    theme: 'fm_theme_v1',
    completed: 'fm_completed_v1',
    favorites: 'fm_favorites_v1',
    customFatwas: 'fm_custom_fatwas_v1',
    lastRead: 'fm_last_read_v1',
    fontSize: 'fm_font_size_v1'
  };

  const state = {
    categories: window.FERKOUS_CATEGORIES || [],
    customFatwas: [],
    allFatwas: [],
    completedIds: new Set(),
    favoriteIds: new Set(),
    lastReadId: null,
    activeCategory: 'all',
    activeSubCategory: 'all',
    headerQuery: '',
    deepQuery: '',
    currentModalId: null,
    visibleList: [],
    fontSize: 1.08
  };

  // أدوات مساعدة آمنة
  const $ = (id) => document.getElementById(id);

  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeArabic(text) {
    return String(text || '')
      .replace(/[\u064B-\u065F\u0670]/g, '') // إزالة التشكيل للبحث الذكي
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .toLowerCase()
      .trim();
  }

  function highlightText(rawText, query) {
    const safe = escapeHTML(rawText);
    const q = String(query || '').trim();
    if (!q) return safe;
    const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      const regex = new RegExp(`(${escapedQ})`, 'gi');
      return safe.replace(regex, '<mark>$1</mark>');
    } catch {
      return safe;
    }
  }

  function showToast(msg) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2600);
  }

  function loadStorage() {
    try {
      const theme = localStorage.getItem(STORAGE_KEYS.theme) || 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      $('themeToggleBtn').textContent = theme === 'dark' ? '☾' : '☀';

      const comp = JSON.parse(localStorage.getItem(STORAGE_KEYS.completed) || '[]');
      state.completedIds = new Set(Array.isArray(comp) ? comp : []);

      const fav = JSON.parse(localStorage.getItem(STORAGE_KEYS.favorites) || '[]');
      state.favoriteIds = new Set(Array.isArray(fav) ? fav : []);

      const custom = JSON.parse(localStorage.getItem(STORAGE_KEYS.customFatwas) || '[]');
      state.customFatwas = Array.isArray(custom) ? custom : [];

      state.lastReadId = localStorage.getItem(STORAGE_KEYS.lastRead) || null;

      const savedFont = parseFloat(localStorage.getItem(STORAGE_KEYS.fontSize));
      if (!Number.isNaN(savedFont) && savedFont >= 0.9 && savedFont <= 1.6) {
        state.fontSize = savedFont;
      }
    } catch (e) {
      console.warn('تعذر قراءة التخزين المحلي:', e);
    }
    rebuildFatwasList();
  }

  function saveProgress() {
    localStorage.setItem(STORAGE_KEYS.completed, JSON.stringify([...state.completedIds]));
    localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify([...state.favoriteIds]));
    localStorage.setItem(STORAGE_KEYS.customFatwas, JSON.stringify(state.customFatwas));
    if (state.lastReadId) {
      localStorage.setItem(STORAGE_KEYS.lastRead, state.lastReadId);
    }
  }

  function rebuildFatwasList() {
    const base = Array.isArray(window.INITIAL_FATWAS) ? window.INITIAL_FATWAS : [];
    state.allFatwas = [...state.customFatwas, ...base];
  }

  function getCategoryObj(catId) {
    return state.categories.find((c) => c.id === catId);
  }

  function getFilteredFatwas() {
    const hq = normalizeArabic(state.headerQuery);
    const dq = normalizeArabic(state.deepQuery);

    return state.allFatwas.filter((item) => {
      if (state.activeCategory === 'favorites') {
        if (!state.favoriteIds.has(item.id)) return false;
      } else if (state.activeCategory !== 'all') {
        if (item.categoryId !== state.activeCategory) return false;
        if (state.activeSubCategory !== 'all' && item.subCategory !== state.activeSubCategory) {
          return false;
        }
      }

      if (hq) {
        const cat = getCategoryObj(item.categoryId);
        const hay = normalizeArabic(`${item.title} ${item.subCategory} ${cat ? cat.name : ''} ${item.source || ''}`);
        if (!hay.includes(hq)) return false;
      }

      if (dq) {
        const compText = (item.comparisons || []).map((c) => `${c.label} ${c.text}`).join(' ');
        const fullHay = normalizeArabic(`${item.title} ${item.content} ${compText}`);
        if (!fullHay.includes(dq)) return false;
      }

      return true;
    });
  }

  function renderStatsAndHero() {
    const total = state.allFatwas.length;
    const completedCount = state.allFatwas.filter((f) => state.completedIds.has(f.id)).length;
    const favCount = state.allFatwas.filter((f) => state.favoriteIds.has(f.id)).length;
    const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

    $('statCategories').textContent = state.categories.length;
    $('statFatwas').textContent = total;
    $('statCompleted').textContent = completedCount;
    $('statFavorites').textContent = favCount;
    $('heroProgressText').textContent = `${pct}%`;

    const circumference = 326.73;
    const offset = circumference - (pct / 100) * circumference;
    $('heroProgressCircle').style.strokeDashoffset = offset.toFixed(2);

    // بطاقة المتابعة
    const lastItem = state.allFatwas.find((f) => f.id === state.lastReadId);
    if (lastItem) {
      const cat = getCategoryObj(lastItem.categoryId);
      $('resumeTitle').textContent = lastItem.title;
      $('resumeCategory').textContent = `${cat ? cat.name : ''} • ${lastItem.subCategory}`;
      $('resumeCard').classList.remove('hidden');
    } else {
      $('resumeCard').classList.add('hidden');
    }
  }

  function renderCategoryPills() {
    const container = $('categoryPills');
    const counts = { all: state.allFatwas.length, favorites: state.favoriteIds.size };
    state.categories.forEach((c) => { counts[c.id] = 0; });
    state.allFatwas.forEach((f) => {
      if (counts[f.categoryId] !== undefined) counts[f.categoryId] += 1;
    });

    const pills = [
      { id: 'all', name: 'الكل', count: counts.all },
      { id: 'favorites', name: '★ المفضلة', count: counts.favorites },
      ...state.categories.map((c) => ({ id: c.id, name: c.name, count: counts[c.id] }))
    ];

    container.innerHTML = pills
      .map((p) => `
        <button class="pill-btn ${state.activeCategory === p.id ? 'active' : ''}" data-cat="${escapeHTML(p.id)}">
          <span>${escapeHTML(p.name)}</span>
          <span class="pill-count">${p.count}</span>
        </button>
      `)
      .join('');

    renderSubCategories();
  }

  function renderSubCategories() {
    const subBar = $('subCategoryBar');
    if (state.activeCategory === 'all' || state.activeCategory === 'favorites') {
      subBar.classList.add('hidden');
      subBar.innerHTML = '';
      return;
    }

    const cat = getCategoryObj(state.activeCategory);
    if (!cat || !cat.subs || cat.subs.length === 0) {
      subBar.classList.add('hidden');
      return;
    }

    const html = [
      `<button class="subpill-btn ${state.activeSubCategory === 'all' ? 'active' : ''}" data-sub="all">كل الأبواب</button>`,
      ...cat.subs.map((sub) => `
        <button class="subpill-btn ${state.activeSubCategory === sub ? 'active' : ''}" data-sub="${escapeHTML(sub)}">${escapeHTML(sub)}</button>
      `)
    ].join('');

    subBar.innerHTML = html;
    subBar.classList.remove('hidden');
  }

  function renderFatwas() {
    const list = getFilteredFatwas();
    state.visibleList = list;

    // تحديث رأس القسم وشريط تقدمه
    if (state.activeCategory === 'all') {
      $('sectionHeaderTitle').textContent = 'جميع الفوائد والمسائل';
      $('sectionHeaderDesc').textContent = 'اضغط على أي مسألة لقراءتها كاملة وتحديد ما أتممته.';
    } else if (state.activeCategory === 'favorites') {
      $('sectionHeaderTitle').textContent = 'الفوائد المفضلة';
      $('sectionHeaderDesc').textContent = 'المسائل التي حفظتها للرجوع السريع.';
    } else {
      const cat = getCategoryObj(state.activeCategory);
      $('sectionHeaderTitle').textContent = cat ? cat.name : '';
      $('sectionHeaderDesc').textContent = cat ? cat.desc : '';
    }

    const readInList = list.filter((f) => state.completedIds.has(f.id)).length;
    const pct = list.length > 0 ? Math.round((readInList / list.length) * 100) : 0;
    $('sectionProgressText').textContent = `${readInList} / ${list.length} مقروءة`;
    $('sectionProgressBar').style.width = `${pct}%`;

    // حالة البحث العميق
    if (state.deepQuery.trim()) {
      $('deepSearchStatus').textContent = `نتائج البحث عن "${state.deepQuery.trim()}": ${list.length} فائدة مطابقة.`;
      $('deepSearchStatus').classList.remove('hidden');
      $('deepSearchClearBtn').classList.remove('hidden');
    } else {
      $('deepSearchStatus').classList.add('hidden');
      $('deepSearchClearBtn').classList.add('hidden');
    }

    const grid = $('fatwasGrid');
    const empty = $('emptyState');

    if (list.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    const highlightQ = state.deepQuery.trim() || state.headerQuery.trim();

    grid.innerHTML = list
      .map((item) => {
        const cat = getCategoryObj(item.categoryId);
        const isRead = state.completedIds.has(item.id);
        const isFav = state.favoriteIds.has(item.id);
        const compSnippet = (item.comparisons || []).map((c) => `${c.label}: ${c.text}`).join(' — ');
        const snippetText = `${item.content} ${compSnippet}`.trim();

        return `
          <article class="fatwa-card ${isRead ? 'is-read' : ''}" data-id="${escapeHTML(item.id)}">
            <div>
              <div class="card-top-meta">
                <span class="card-cat-badge">${escapeHTML(cat ? cat.name : '')} • ${escapeHTML(item.subCategory)}</span>
                ${item.source ? `<span class="card-source-tag">${escapeHTML(item.source)}</span>` : ''}
              </div>
              <h3 class="card-title" data-open="${escapeHTML(item.id)}">${highlightText(item.title, highlightQ)}</h3>
              <p class="card-snippet">${highlightText(snippetText, highlightQ)}</p>
            </div>
            <div class="card-actions">
              <div class="card-actions-right">
                <button class="btn-teal ${isRead ? 'completed' : ''}" data-open="${escapeHTML(item.id)}">
                  ${isRead ? 'مقروءة ✓' : 'اقرأ'}
                </button>
                <button class="btn-ghost ${isFav ? 'active' : ''}" data-fav="${escapeHTML(item.id)}" aria-label="مفضلة">
                  ${isFav ? '★' : '☆'}
                </button>
              </div>
              <button class="btn-ghost" data-toggle-read="${escapeHTML(item.id)}">
                ${isRead ? 'إلغاء الإتمام' : 'تحديد كمقروءة'}
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function openReader(id) {
    const item = state.allFatwas.find((f) => f.id === id);
    if (!item) return;

    state.currentModalId = id;
    state.lastReadId = id;
    saveProgress();
    renderStatsAndHero();

    const cat = getCategoryObj(item.categoryId);
    $('readerBreadcrumb').textContent = `${cat ? cat.name : ''} > ${item.subCategory}`;
    $('readerSource').textContent = item.source || '';
    $('readerTitle').textContent = item.title;

    const highlightQ = state.deepQuery.trim();
    let bodyHTML = `<div>${highlightText(item.content, highlightQ)}</div>`;
    if (Array.isArray(item.comparisons) && item.comparisons.length > 0) {
      bodyHTML += `
        <div class="reader-compare-grid">
          ${item.comparisons
            .map((c) => `
              <div class="compare-box">
                <strong>${highlightText(c.label, highlightQ)}</strong>
                <span>${highlightText(c.text, highlightQ)}</span>
              </div>
            `)
            .join('')}
        </div>
      `;
    }

    const bodyEl = $('readerBody');
    bodyEl.innerHTML = bodyHTML;
    bodyEl.style.fontSize = `${state.fontSize}rem`;

    updateReaderButtons();
    $('readerModal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function updateReaderButtons() {
    const id = state.currentModalId;
    if (!id) return;
    const isRead = state.completedIds.has(id);
    const isFav = state.favoriteIds.has(id);

    const doneBtn = $('readerDoneBtn');
    doneBtn.textContent = isRead ? 'تمت القراءة ✓' : 'تحديد كمقروءة ✓';
    doneBtn.classList.toggle('completed', isRead);

    const favBtn = $('readerFavBtn');
    favBtn.textContent = isFav ? '★ في المفضلة' : '☆ مفضلة';
    favBtn.classList.toggle('active', isFav);

    const idx = state.visibleList.findIndex((f) => f.id === id);
    $('readerPrevBtn').disabled = idx <= 0;
    $('readerNextBtn').disabled = idx === -1 || idx >= state.visibleList.length - 1;
  }

  function closeModal(modalId) {
    $(modalId).classList.add('hidden');
    document.body.style.overflow = '';
  }

  function toggleCompleted(id) {
    if (state.completedIds.has(id)) {
      state.completedIds.delete(id);
    } else {
      state.completedIds.add(id);
    }
    saveProgress();
    renderStatsAndHero();
    renderFatwas();
    if (state.currentModalId === id) updateReaderButtons();
  }

  function toggleFavorite(id) {
    if (state.favoriteIds.has(id)) {
      state.favoriteIds.delete(id);
    } else {
      state.favoriteIds.add(id);
    }
    saveProgress();
    renderStatsAndHero();
    renderCategoryPills();
    renderFatwas();
    if (state.currentModalId === id) updateReaderButtons();
  }

  function populateAddCategorySelects() {
    const catSelect = $('newCategory');
    catSelect.innerHTML = state.categories
      .map((c) => `<option value="${escapeHTML(c.id)}">${escapeHTML(c.name)}</option>`)
      .join('');
    updateAddSubSelect();
  }

  function updateAddSubSelect() {
    const catId = $('newCategory').value;
    const cat = getCategoryObj(catId);
    const subSelect = $('newSubCategory');
    const subs = cat && cat.subs ? cat.subs : ['عام'];
    subSelect.innerHTML = subs
      .map((s) => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`)
      .join('');
  }

  function exportBackup() {
    const payload = {
      app: 'ferkous-majalis',
      version: 1,
      exportedAt: new Date().toISOString(),
      completedIds: [...state.completedIds],
      favoriteIds: [...state.favoriteIds],
      lastReadId: state.lastReadId,
      customFatwas: state.customFatwas
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ferkous-majalis-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم حفظ النسخة الاحتياطية بنجاح');
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(data.completedIds)) state.completedIds = new Set(data.completedIds);
        if (Array.isArray(data.favoriteIds)) state.favoriteIds = new Set(data.favoriteIds);
        if (Array.isArray(data.customFatwas)) state.customFatwas = data.customFatwas;
        if (typeof data.lastReadId === 'string') state.lastReadId = data.lastReadId;

        saveProgress();
        rebuildFatwasList();
        renderStatsAndHero();
        renderCategoryPills();
        renderFatwas();
        showToast('تم استرجاع بياناتك وتقدّمك بنجاح');
      } catch {
        showToast('تعذر قراءة الملف: تأكد أنه ملف نسخة احتياطية صالح');
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    // تبديل الثيم
    $('themeToggleBtn').addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(STORAGE_KEYS.theme, next);
      $('themeToggleBtn').textContent = next === 'dark' ? '☾' : '☀';
    });

    // البحث العلوي الفوري
    $('headerSearchInput').addEventListener('input', (e) => {
      state.headerQuery = e.target.value;
      renderFatwas();
    });

    // البحث العميق
    const triggerDeepSearch = () => {
      state.deepQuery = $('deepSearchInput').value;
      renderFatwas();
    };
    $('deepSearchBtn').addEventListener('click', triggerDeepSearch);
    $('deepSearchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') triggerDeepSearch();
    });
    $('deepSearchClearBtn').addEventListener('click', () => {
      $('deepSearchInput').value = '';
      state.deepQuery = '';
      renderFatwas();
    });

    // إعادة ضبط الفلاتر
    $('resetFiltersBtn').addEventListener('click', () => {
      state.activeCategory = 'all';
      state.activeSubCategory = 'all';
      state.headerQuery = '';
      state.deepQuery = '';
      $('headerSearchInput').value = '';
      $('deepSearchInput').value = '';
      renderCategoryPills();
      renderFatwas();
    });

    // الأقسام الرئيسية والفرعية
    $('categoryPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      state.activeCategory = btn.getAttribute('data-cat');
      state.activeSubCategory = 'all';
      renderCategoryPills();
      renderFatwas();
    });

    $('subCategoryBar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sub]');
      if (!btn) return;
      state.activeSubCategory = btn.getAttribute('data-sub');
      renderSubCategories();
      renderFatwas();
    });

    // تفاعلات البطاقات (تفويض الأحداث)
    $('fatwasGrid').addEventListener('click', (e) => {
      const openEl = e.target.closest('[data-open]');
      if (openEl) {
        openReader(openEl.getAttribute('data-open'));
        return;
      }
      const favEl = e.target.closest('[data-fav]');
      if (favEl) {
        toggleFavorite(favEl.getAttribute('data-fav'));
        return;
      }
      const readEl = e.target.closest('[data-toggle-read]');
      if (readEl) {
        toggleCompleted(readEl.getAttribute('data-toggle-read'));
      }
    });

    // متابعة القراءة
    $('resumeBtn').addEventListener('click', () => {
      if (state.lastReadId) openReader(state.lastReadId);
    });

    // نافذة القراءة
    $('readerDoneBtn').addEventListener('click', () => {
      if (state.currentModalId) toggleCompleted(state.currentModalId);
    });
    $('readerFavBtn').addEventListener('click', () => {
      if (state.currentModalId) toggleFavorite(state.currentModalId);
    });
    $('readerCopyBtn').addEventListener('click', async () => {
      const item = state.allFatwas.find((f) => f.id === state.currentModalId);
      if (!item) return;
      const compText = (item.comparisons || []).map((c) => `\n• ${c.label}: ${c.text}`).join('');
      const fullText = `${item.title}\n\n${item.content}${compText}`;
      try {
        await navigator.clipboard.writeText(fullText);
        showToast('تم نسخ نص الفائدة');
      } catch {
        showToast('تعذر النسخ التلقائي');
      }
    });
    $('readerPrevBtn').addEventListener('click', () => {
      const idx = state.visibleList.findIndex((f) => f.id === state.currentModalId);
      if (idx > 0) openReader(state.visibleList[idx - 1].id);
    });
    $('readerNextBtn').addEventListener('click', () => {
      const idx = state.visibleList.findIndex((f) => f.id === state.currentModalId);
      if (idx !== -1 && idx < state.visibleList.length - 1) openReader(state.visibleList[idx + 1].id);
    });

    // تكبير وتصغير الخط
    $('fontIncBtn').addEventListener('click', () => {
      state.fontSize = Math.min(1.55, +(state.fontSize + 0.08).toFixed(2));
      $('readerBody').style.fontSize = `${state.fontSize}rem`;
      localStorage.setItem(STORAGE_KEYS.fontSize, state.fontSize);
    });
    $('fontDecBtn').addEventListener('click', () => {
      state.fontSize = Math.max(0.9, +(state.fontSize - 0.08).toFixed(2));
      $('readerBody').style.fontSize = `${state.fontSize}rem`;
      localStorage.setItem(STORAGE_KEYS.fontSize, state.fontSize);
    });

    // نافذة الإضافة
    $('openAddModalBtn').addEventListener('click', () => {
      populateAddCategorySelects();
      $('addModal').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    });
    $('newCategory').addEventListener('change', updateAddSubSelect);

    $('addForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const newFatwa = {
        id: `custom-${Date.now()}`,
        categoryId: $('newCategory').value,
        subCategory: $('newSubCategory').value,
        title: $('newTitle').value.trim(),
        source: $('newSource').value.trim() || 'إضافة شخصية',
        content: $('newContent').value.trim()
      };
      if (!newFatwa.title || !newFatwa.content) return;

      state.customFatwas.unshift(newFatwa);
      saveProgress();
      rebuildFatwasList();
      renderStatsAndHero();
      renderCategoryPills();
      renderFatwas();

      $('addForm').reset();
      closeModal('addModal');
      showToast('تمت إضافة الفائدة وحفظها');
    });

    // نافذة المساعدة
    $('helpBtn').addEventListener('click', () => {
      $('helpModal').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    });

    // إغلاق النوافذ
    document.addEventListener('click', (e) => {
      const closeTarget = e.target.closest('[data-close]');
      if (closeTarget) {
        closeModal(closeTarget.getAttribute('data-close'));
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['readerModal', 'addModal', 'helpModal'].forEach(closeModal);
      }
    });

    // النسخ الاحتياطي
    $('exportDataBtn').addEventListener('click', exportBackup);
    $('quickExportBtn').addEventListener('click', exportBackup);
    $('importDataInput').addEventListener('change', (e) => {
      importBackup(e.target.files[0]);
      e.target.value = '';
    });
  }

  function setupPWA() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    let deferredPrompt = null;
    const installBtn = $('installAppBtn');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      installBtn.classList.remove('hidden');
    });

    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.classList.add('hidden');
    });
  }

  // تشغيل التطبيق
  loadStorage();
  renderStatsAndHero();
  renderCategoryPills();
  renderFatwas();
  bindEvents();
  setupPWA();
})();
