(() => {
  const API_BASE = window.LMS_API_BASE || "/api";
  const grid = document.querySelector("#course-grid");
  const searchInput = document.querySelector("#course-search");
  const categoryButtons = [...document.querySelectorAll(".category-chip")];
  const loadMoreButton = document.querySelector("#load-more");
  const countLabel = document.querySelector("#course-count");
  const courseDialog = document.querySelector("#course-modal");
  const authDialog = document.querySelector("#auth-modal");
  const toast = document.querySelector("#toast");
  const state = { courses: [], page: 1, next: null, category: "all", query: "", demo: false };
  const demoCourses = [
    { id: "d1", title: "Визуальный язык бренда", category_name: "Дизайн", category: 1, description: "Собери сильную визуальную систему: от идеи и мудборда до цельного брендбука.", price: "3900", creator_name: "Анна Миронова", rating: "4.9", duration: "8 уроков", demoCategory: "design" },
    { id: "d2", title: "Веб-разработка с нуля", category_name: "Разработка", category: 2, description: "Создай свой первый сайт на HTML, CSS и JavaScript — шаг за шагом, без лишней теории.", price: "4900", creator_name: "Илья Соколов", rating: "5.0", duration: "12 уроков", demoCategory: "development" },
    { id: "d3", title: "Свой проект: от идеи до запуска", category_name: "Бизнес", category: 3, description: "Проверь идею, найди первых клиентов и составь план запуска своего проекта.", price: "4500", creator_name: "Даша Ким", rating: "4.8", duration: "9 уроков", demoCategory: "business" },
    { id: "d4", title: "Контент, который замечают", category_name: "Маркетинг", category: 4, description: "Научись рассказывать о проекте так, чтобы тебя услышали нужные люди.", price: "3200", creator_name: "Марк Левин", rating: "4.9", duration: "7 уроков", demoCategory: "marketing" },
  ];
  const categoryNameByKind = { design: "Дизайн", development: "Разработка", business: "Бизнес", marketing: "Маркетинг" };
  let toastTimer;

  function normalizeCourse(course) {
    const rawCategory = course.category_name || course.category_title || (typeof course.category === "string" && !/^\d+$/.test(course.category) ? course.category : "");
    const searchable = `${rawCategory} ${course.title || ""} ${course.description || ""}`.toLowerCase();
    let kind = "other";
    if (/design|дизайн|визуал|бренд/.test(searchable)) kind = "design";
    else if (/dev|разработ|программ|код|javascript|python/.test(searchable)) kind = "development";
    else if (/business|бизнес|предприним|проект|продаж/.test(searchable)) kind = "business";
    else if (/marketing|маркетинг|контент|реклам|продвиж/.test(searchable)) kind = "marketing";
    const resolvedKind = course.demoCategory || kind;
    return { ...course, kind: resolvedKind, categoryLabel: rawCategory || categoryNameByKind[resolvedKind] || "Практика", author: course.creator_name || course.creator_username || course.author || "Команда NOVA", duration: course.duration || "В своём темпе", rating: course.rating || "Новый", price: course.price ?? 0 };
  }

  function requestHeaders(extra = {}) {
    const access = localStorage.getItem("nova-access");
    return { ...(access ? { Authorization: `Bearer ${access}` } : {}), ...extra };
  }

  async function fetchCourses({ append = false } = {}) {
    if (!append) {
      grid.innerHTML = '<div class="catalog-loading"><span class="loading-dot"></span> Подбираем курсы для тебя...</div>';
      state.page = 1;
      state.demo = false;
    }
    const params = new URLSearchParams({ page: String(state.page) });
    try {
      const response = await fetch(`${API_BASE}/course/?${params}`, { headers: requestHeaders() });
      if (!response.ok) throw new Error(`API ${response.status}`);
      const data = await response.json();
      const rows = Array.isArray(data) ? data : (data.results || []);
      state.courses = append ? [...state.courses, ...rows] : rows;
      state.next = Array.isArray(data) ? null : data.next;
      state.demo = false;
    } catch {
      state.courses = state.category === "all" ? demoCourses : demoCourses.filter((course) => course.demoCategory === state.category);
      state.next = null;
      state.demo = true;
    }
    renderCourses();
  }

  function renderCourses() {
    const query = state.query.trim().toLocaleLowerCase("ru");
    const filtered = state.courses.map(normalizeCourse).filter((course) => {
      const matchesCategory = state.category === "all" || course.kind === state.category;
      const matchesQuery = !query || `${course.title} ${course.categoryLabel} ${course.author}`.toLocaleLowerCase("ru").includes(query);
      return matchesCategory && matchesQuery;
    });
    if (!filtered.length) {
      grid.innerHTML = `<div class="catalog-empty"><span class="sparkle">✳</span><strong>${state.query ? "Ничего не нашлось" : "Новые курсы уже в пути"}</strong><span>${state.query ? "Попробуй изменить запрос или выбрать другое направление." : "Загляни сюда чуть позже — здесь появятся новые идеи."}</span></div>`;
    } else {
      grid.innerHTML = filtered.map(courseCard).join("");
    }
    countLabel.textContent = state.demo ? "Демо-подборка · курсы появятся после подключения API" : state.next ? `Показано ${filtered.length} курсов` : `${filtered.length} ${pluralize(filtered.length, ["курс", "курса", "курсов"])}`;
    loadMoreButton.hidden = !state.next || Boolean(query);
  }

  function courseCard(course) {
    const symbols = { design: "◈", development: "⌘", business: "↗", marketing: "✳" };
    const initials = course.author.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    const price = Number(course.price) > 0 ? `${formatPrice(course.price)} ₽` : "Бесплатно";
    return `<article class="course-card" tabindex="0" role="button" data-course-id="${escapeHtml(course.id)}" aria-label="Подробнее о курсе ${escapeHtml(course.title)}"><div class="course-art ${course.kind}"><span class="art-label">${state.demo ? "NOVA · CURATED" : "NOVA · LEARN"}</span><div class="art-orbit"></div><div class="art-shape">${symbols[course.kind] || "✳"}</div></div><div class="course-card-body"><div class="course-meta"><span class="course-category">${escapeHtml(course.categoryLabel)}</span><span class="course-rating">✦ ${escapeHtml(String(course.rating))}</span></div><h3>${escapeHtml(course.title)}</h3><div class="course-card-foot"><span class="course-author"><span class="author-avatar">${escapeHtml(initials || "N")}</span>${escapeHtml(course.author)}</span><span class="course-price ${Number(course.price) <= 0 ? "free" : ""}">${price}</span></div></div></article>`;
  }

  function showCourse(course) {
    const item = normalizeCourse(course);
    const symbols = { design: "◈", development: "⌘", business: "↗", marketing: "✳" };
    const price = Number(item.price) > 0 ? `${formatPrice(item.price)} ₽` : "Бесплатно";
    document.querySelector("#course-modal-content").innerHTML = `<div class="course-art ${item.kind}"><span class="art-label">${state.demo ? "NOVA · CURATED" : "NOVA · LEARN"}</span><div class="art-orbit"></div><div class="art-shape">${symbols[item.kind] || "✳"}</div></div><div class="course-meta" style="margin-top:18px"><span class="course-category">${escapeHtml(item.categoryLabel)}</span><span>✦ ${escapeHtml(String(item.rating))}</span></div><h2 id="modal-title">${escapeHtml(item.title)}</h2><p>${escapeHtml(item.description || "Практический курс, который поможет освоить новое направление в удобном для тебя темпе.")}</p><p><strong>Автор курса:</strong> ${escapeHtml(item.author)}<br /><strong>Формат:</strong> ${escapeHtml(item.duration)}</p><div class="modal-purchase-row"><strong>${price}</strong><button class="button button-dark" type="button" id="purchase-course" ${state.demo ? "disabled title=\"Подключи API, чтобы оформить покупку\"" : ""}>${state.demo ? "Скоро на NOVA" : "Записаться на курс"} <span>↗</span></button></div>`;
    courseDialog.showModal();
    document.querySelector("#purchase-course")?.addEventListener("click", () => purchaseCourse(item));
  }

  async function purchaseCourse(course) {
    const access = localStorage.getItem("nova-access");
    if (!access) {
      courseDialog.close();
      authDialog.showModal();
      return;
    }
    try {
      const response = await fetch(`${API_BASE}/purchase/`, { method: "POST", headers: requestHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ course_title: course.title }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не получилось записаться. Попробуй ещё раз.");
      courseDialog.close();
      showToast("Готово! Ты записан на курс ✳");
    } catch (error) {
      showToast(error.message || "Не удалось подключиться к платформе.");
    }
  }

  async function login(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.querySelector("#form-message");
    const submit = form.querySelector("button[type=submit]");
    message.textContent = "Проверяем данные...";
    message.classList.remove("success");
    submit.disabled = true;
    const values = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch(`${API_BASE.replace(/\/api\/?$/, "")}/login/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || Object.values(data).flat().join(" ") || "Не удалось войти. Проверь имя пользователя и пароль.");
      localStorage.setItem("nova-access", data.access);
      localStorage.setItem("nova-refresh", data.refresh);
      localStorage.setItem("nova-user", data.user);
      message.textContent = `С возвращением, ${data.user}!`;
      message.classList.add("success");
      window.setTimeout(() => { authDialog.close(); form.reset(); showToast(`Рады видеть тебя, ${data.user} ✳`); }, 650);
    } catch (error) {
      message.textContent = error.message || "Не удалось подключиться к платформе.";
    } finally {
      submit.disabled = false;
    }
  }

  function pluralize(number, forms) {
    const n = Math.abs(number) % 100;
    const last = n % 10;
    if (n > 10 && n < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    return last === 1 ? forms[0] : forms[2];
  }
  function formatPrice(value) { return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Number(value) || 0); }
  function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3000);
  }

  categoryButtons.forEach((button) => button.addEventListener("click", () => {
    categoryButtons.forEach((item) => item.classList.toggle("selected", item === button));
    state.category = button.dataset.category;
    if (!state.demo) fetchCourses(); else renderCourses();
  }));
  searchInput.addEventListener("input", () => { state.query = searchInput.value; renderCourses(); });
  searchInput.addEventListener("keydown", (event) => { if (event.key === "Escape") searchInput.value = state.query = ""; renderCourses(); });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); searchInput.focus(); }
  });
  loadMoreButton.addEventListener("click", () => { state.page += 1; fetchCourses({ append: true }); });
  grid.addEventListener("click", (event) => {
    const card = event.target.closest("[data-course-id]");
    if (!card) return;
    const course = state.courses.find((item) => String(item.id) === card.dataset.courseId);
    if (course) showCourse(course);
  });
  grid.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") event.target.closest("[data-course-id]")?.click(); });
  document.querySelectorAll(".modal-close").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
  document.querySelectorAll("dialog").forEach((dialog) => dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }));
  document.querySelectorAll(".login-open").forEach((button) => button.addEventListener("click", () => authDialog.showModal()));
  document.querySelector("#login-form").addEventListener("submit", login);
  const menuToggle = document.querySelector(".menu-toggle");
  menuToggle.addEventListener("click", () => {
    const open = menuToggle.getAttribute("aria-expanded") !== "true";
    menuToggle.setAttribute("aria-expanded", String(open));
    document.querySelector(".main-nav").classList.toggle("open", open);
  });
  document.querySelectorAll(".main-nav a").forEach((link) => link.addEventListener("click", () => {
    menuToggle.setAttribute("aria-expanded", "false");
    document.querySelector(".main-nav").classList.remove("open");
  }));

  fetchCourses();
})();
