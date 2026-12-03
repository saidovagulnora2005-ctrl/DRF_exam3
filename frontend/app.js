(() => {
  document.querySelector("#register-form").insertAdjacentHTML("beforeend", '<button class="form-switch" type="button" data-use-code>Уже зарегистрировался? <strong>Ввести код</strong></button>');
  document.querySelector("#register-form").insertAdjacentHTML("afterend", '<form class="auth-form confirmation-form" id="confirm-email-form" hidden><div class="eyebrow"><span class="eyebrow-star">✳</span> ПОСЛЕДНИЙ ШАГ</div><h2>Подтверди почту</h2><p class="form-intro">Введи шестизначный код из письма. Он действует 15 минут.</p><label class="field-label">Электронная почта<input name="email" type="email" autocomplete="email" required /></label><label class="field-label">Код из письма<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required placeholder="000000" /></label><button class="button button-primary form-submit" type="submit">Подтвердить почту <span>↗</span></button><p class="form-message" id="confirm-email-message" role="status"></p><button class="form-switch" type="button" data-resend-code>Отправить новый код</button><button class="form-switch" type="button" data-switch-auth="login">Вернуться ко <strong>входу</strong></button></form>');
  const profileMenuElement = document.querySelector("#profile-menu");
  profileMenuElement.querySelector('[data-action="change-password"]').insertAdjacentHTML("beforebegin", '<button type="button" data-action="open-admin" hidden>Панель администратора <span aria-hidden="true">↗</span></button>');
  document.body.insertAdjacentHTML("beforeend", '<dialog class="modal admin-modal" id="admin-modal" aria-labelledby="admin-title"><button class="modal-close" type="button" aria-label="Закрыть окно">×</button><div class="admin-panel"><header class="admin-header"><div><div class="eyebrow"><span class="eyebrow-star">✳</span> SG LMS · УПРАВЛЕНИЕ</div><h2 id="admin-title">Панель администратора</h2><p>Статистика платформы и проверка курсов.</p></div><button class="button button-outline" type="button" id="admin-refresh">Обновить <span aria-hidden="true">↻</span></button></header><div class="admin-stats" id="admin-stats"></div><div class="admin-list-heading"><div><h3>Курсы</h3><p>Одобряй новые предложения и управляй публикациями.</p></div><div class="admin-filters" role="group" aria-label="Фильтр курсов"><button class="selected" type="button" data-admin-filter="all">Все</button><button type="button" data-admin-filter="PENDING">На проверке</button><button type="button" data-admin-filter="ACCEPTED">Одобрены</button><button type="button" data-admin-filter="REJECTED">Отклонены</button></div></div><div class="admin-course-list" id="admin-course-list" aria-live="polite"><div class="course-loading"><span class="spinner"></span> Загружаем данные…</div></div></div></dialog>');
  const API_BASE = (window.LMS_API_BASE || "/api").replace(/\/$/, "");
  const AUTH_BASE = API_BASE.replace(/\/api\/?$/, "");
  const t = (value) => window.SG_I18N?.t(value) || value;
  const formatMessage = (value, params) => window.SG_I18N?.format(value, params) || value;
  const grid = document.querySelector("#course-grid");
  const searchInput = document.querySelector("#course-search");
  const categoryButtons = [...document.querySelectorAll(".filter-chip")];
  const loadMoreButton = document.querySelector("#load-more");
  const courseCount = document.querySelector("#course-count");
  const authDialog = document.querySelector("#auth-modal");
  const passwordDialog = document.querySelector("#password-modal");
  const courseDialog = document.querySelector("#course-modal");
  const createCourseDialog = document.querySelector("#create-course-modal");
  const adminDialog = document.querySelector("#admin-modal");
  const adminMenuButton = document.querySelector('[data-action="open-admin"]');
  const confirmEmailForm = document.querySelector("#confirm-email-form");
  const toast = document.querySelector("#toast");
  const state = {
    courses: [],
    page: 1,
    next: null,
    category: "all",
    query: "",
    demo: false,
    profile: null,
    categories: new Map(),
    pendingEmail: "",
    adminDashboard: null,
    adminFilter: "all",
  };
  const demoCourses = [
    { id: "demo-1", title: "Визуальный язык бренда", category: "Дизайн", description: "Собери визуальную систему: от первой идеи и мудборда до цельного брендбука.", price: "3900", creator: "Анна Миронова", demoKind: "design" },
    { id: "demo-2", title: "Веб-разработка с нуля", category: "Разработка", description: "Создай свой первый сайт и разберись в основах современной веб-разработки.", price: "4900", creator: "Илья Соколов", demoKind: "development" },
    { id: "demo-3", title: "Свой проект: от идеи до запуска", category: "Бизнес", description: "Проверь идею, найди первых клиентов и составь понятный план запуска.", price: "4500", creator: "Дарья Ким", demoKind: "business" },
    { id: "demo-4", title: "Контент, который замечают", category: "Маркетинг", description: "Научись рассказывать о проекте так, чтобы тебя услышали нужные люди.", price: "3200", creator: "Марк Левин", demoKind: "marketing" },
  ];
  let toastTimer;

  const getStored = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const setStored = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Хранилище может быть недоступно для локального файла. */ } };
  const removeStored = (key) => { try { localStorage.removeItem(key); } catch { /* Хранилище может быть недоступно для локального файла. */ } };
  const accessToken = () => getStored("sg-access");
  const refreshToken = () => getStored("sg-refresh");
  const normalizePath = (path) => path.replace(/^\/+/, "");
  const apiUrl = (path) => `${API_BASE}/${normalizePath(path)}`;
  const authUrl = (path) => `${AUTH_BASE}/${normalizePath(path)}`;

  function authHeaders(extra = {}) {
    const token = accessToken();
    return { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra };
  }

  async function readResponse(response) {
    const text = await response.text();
    if (!text) return {};
    try { return JSON.parse(text); } catch { return { detail: text }; }
  }

  async function send(url, options = {}, authenticated = false) {
    const headers = authenticated ? authHeaders(options.headers || {}) : { ...(options.headers || {}) };
    return fetch(url, { ...options, headers });
  }

  function errorText(data, fallback = "Не удалось выполнить запрос. Попробуй ещё раз.") {
    if (data?.error) return translateApiMessage(String(data.error), fallback);
    if (data?.detail) return translateApiMessage(String(data.detail), fallback);
    if (data && typeof data === "object") {
      const first = Object.values(data).flat().find((value) => typeof value === "string");
      if (first) return translateApiMessage(first, fallback);
    }
    return fallback;
  }

  function translateApiMessage(message, fallback) {
    const normalized = message.toLocaleLowerCase("en");
    if (normalized.includes("invalid username or password")) return "Неверная почта или пароль.";
    if (normalized.includes("подтверди электронную почту")) return message;
    if (normalized.includes("неверный код подтверждения")) return message;
    if (normalized.includes("срок действия кода истёк")) return message;
    if (normalized.includes("не удалось отправить код")) return message;
    if (normalized.includes("new passwords do not match")) return "Новые пароли не совпадают.";
    if (normalized.includes("passwords do not match")) return "Пароли не совпадают.";
    if (normalized.includes("email already exists")) return "Этот адрес электронной почты уже зарегистрирован.";
    if (normalized.includes("old password is incorrect")) return "Текущий пароль указан неверно.";
    if (normalized.includes("not enough balance")) return "На балансе недостаточно средств.";
    if (normalized.includes("already bought this course")) return "Ты уже записан на этот курс.";
    if (normalized.includes("course not found")) return "Курс не найден.";
    if (normalized.includes("password")) return "Пароль не прошёл проверку. Выбери более надёжный пароль.";
    if (normalized.trimStart().startsWith("<!doctype") || normalized.trimStart().startsWith("<html")) return fallback;
    return message;
  }

  function safeJson(value) {
    try { return JSON.stringify(value); } catch { return "{}"; }
  }

  function classifyCourse(course) {
    const category = String(course.category_name || course.category_title || (typeof course.category === "string" ? course.category : "")).toLocaleLowerCase("ru");
    const text = `${category} ${course.title || ""} ${course.description || ""}`.toLocaleLowerCase("ru");
    if (/design|дизайн|визуал|бренд|иллюстрац/.test(text)) return "design";
    if (/dev|разработ|программ|код|javascript|python|веб/.test(text)) return "development";
    if (/business|бизнес|предприним|проект|продаж/.test(text)) return "business";
    if (/marketing|маркетинг|контент|реклам|продвиж/.test(text)) return "marketing";
    return "other";
  }

  function normalizedCourse(course) {
    const categoryId = course.category;
    const kind = course.demoKind || classifyCourse(course);
    const categoryName = course.category_name || course.category_title || state.categories.get(String(categoryId)) || (typeof categoryId === "string" && !/^\d+$/.test(categoryId) ? categoryId : "Практика");
    return {
      ...course,
      kind,
      categoryName,
      authorName: course.creator_name || course.creator_username || course.creatorName || course.author || (typeof course.creator === "string" && !/^\d+$/.test(course.creator) ? course.creator : "Преподаватель"),
      price: Number(course.price) || 0,
    };
  }

  async function loadCategories() {
    if (!accessToken()) return;
    try {
      const response = await send(apiUrl("category/"), {}, true);
      if (!response.ok) return;
      const data = await readResponse(response);
      const rows = Array.isArray(data) ? data : (data.results || []);
      state.categories = new Map(rows.map((category) => [String(category.id), category.name]));
      fillCategorySelect();
      renderCourses();
    } catch { /* Категории нужны для форм автора; каталог остаётся доступен и без них. */ }
  }

  async function loadProfile() {
    if (!accessToken()) {
      state.profile = null;
      updateAccountUI();
      return;
    }
    try {
      const response = await send(authUrl("profile/"), {}, true);
      if (!response.ok) throw new Error("Токен истёк");
      state.profile = await readResponse(response);
      if (state.profile?.username) setStored("sg-user", state.profile.username);
    } catch {
      const username = getStored("sg-user");
      state.profile = username ? { username } : null;
    }
    updateAccountUI();
  }

  function updateAccountUI() {
    const isLoggedIn = Boolean(accessToken());
    const loginButton = document.querySelector("#open-login");
    const signupButton = document.querySelector("#header-signup");
    const profileButton = document.querySelector("#profile-trigger");
    const displayName = state.profile?.username || getStored("sg-user") || "Ученик";
    loginButton.hidden = isLoggedIn;
    signupButton.hidden = isLoggedIn;
    profileButton.hidden = !isLoggedIn;
    document.querySelector("#profile-trigger-name").textContent = displayName;
    document.querySelector("#profile-avatar").textContent = displayName.trim().slice(0, 1).toLocaleUpperCase("ru") || "У";
    document.querySelector("#profile-menu-name").textContent = displayName;
    document.querySelector("#profile-menu-email").textContent = state.profile?.email || "Аккаунт SG";
    document.querySelector("#profile-balance").textContent = state.profile?.balance !== undefined ? `${t("Баланс")}: ${formatPrice(state.profile.balance)} ₽` : "";
    document.querySelector("#open-create-course").hidden = !isLoggedIn;
    adminMenuButton.hidden = !Boolean(state.profile?.is_staff || state.profile?.role === "admin");
  }

  async function fetchCourses({ append = false } = {}) {
    if (!append) {
      state.page = 1;
      state.demo = false;
      grid.innerHTML = '<div class="course-loading"><span class="spinner"></span> Загружаем курсы…</div>';
    }
    try {
      const response = await send(apiUrl(`course/?page=${state.page}`), {}, Boolean(accessToken()));
      if (!response.ok) throw new Error(`API ${response.status}`);
      const data = await readResponse(response);
      const rows = Array.isArray(data) ? data : (data.results || []);
      state.courses = append ? [...state.courses, ...rows] : rows;
      state.next = Array.isArray(data) ? null : data.next;
      state.demo = false;
    } catch {
      if (!append) state.courses = demoCourses;
      state.next = null;
      state.demo = true;
    }
    renderCourses();
  }

  function renderCourses() {
    if (!grid) return;
    const query = state.query.trim().toLocaleLowerCase(window.SG_I18N?.language || "ru");
    const rows = state.courses.map(normalizedCourse).filter((course) => {
      const matchesCategory = state.category === "all" || course.kind === state.category;
      const matchesQuery = !query || `${course.title} ${t(course.title)} ${course.categoryName} ${t(course.categoryName)} ${course.authorName}`.toLocaleLowerCase(window.SG_I18N?.language || "ru").includes(query);
      return matchesCategory && matchesQuery;
    });
    if (!rows.length) {
      const title = state.query ? "По этому запросу ничего не нашлось" : "Новые курсы скоро появятся";
      const subtitle = state.query ? "Попробуй изменить запрос или выбрать другое направление." : "Загляни сюда чуть позже — здесь будут новые учебные маршруты.";
      grid.innerHTML = `<div class="course-empty"><span class="eyebrow-star">✳</span><strong>${title}</strong><span>${subtitle}</span></div>`;
    } else {
      grid.innerHTML = rows.map(courseCard).join("");
    }
    if (state.demo) {
      courseCount.textContent = "Пример оформления каталога · подключи API для загрузки курсов";
    } else {
      const language = window.SG_I18N?.language || "ru";
      const courseWord = language === "en" ? (rows.length === 1 ? "course" : "courses") : language === "de" ? (rows.length === 1 ? "Kurs" : "Kurse") : pluralize(rows.length, ["курс", "курса", "курсов"]);
      courseCount.textContent = `${rows.length} ${courseWord}`;
    }
    loadMoreButton.hidden = !state.next || Boolean(query) || state.demo;
  }

  function courseCard(course) {
    const symbol = { design: "◈", development: "⌘", business: "↗", marketing: "✳", other: "✦" }[course.kind] || "✦";
    const initials = String(course.authorName).trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("ru");
    const badge = state.demo ? "ПРИМЕР ОФОРМЛЕНИЯ" : "УЧЕБНЫЙ МАРШРУТ";
    const price = course.price > 0 ? `${formatPrice(course.price)} ₽` : t("Бесплатно");
    const title = t(course.title);
    return `<article class="course-card" tabindex="0" role="button" data-course-id="${escapeHtml(course.id)}" aria-label="${escapeHtml(t("Подробнее о курсе"))} ${escapeHtml(title)}"><div class="course-art ${course.kind}"><span class="art-badge">${badge}</span><span class="art-mini-orbit"></span><div class="course-shape">${symbol}</div></div><div class="course-body"><div class="course-meta"><span class="course-category">${escapeHtml(t(course.categoryName))}</span><span>${state.demo ? t("Пример") : t("Открыт")}</span></div><h3>${escapeHtml(title)}</h3><div class="course-card-foot"><span class="course-author"><span class="author-avatar">${escapeHtml(initials || "S")}</span>${escapeHtml(t(String(course.authorName)))}</span><span class="course-price ${course.price <= 0 ? "free" : ""}">${price}</span></div></div></article>`;
  }

  function openAuth(mode = "login") {
    document.querySelector("#profile-menu").hidden = true;
    selectAuthTab(mode);
    authDialog.showModal();
  }

  function selectAuthTab(mode) {
    const register = mode === "register";
    document.querySelectorAll(".auth-tab").forEach((tab) => {
      const selected = tab.dataset.authTab === mode;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", String(selected));
    });
    document.querySelector("#login-form").hidden = register;
    document.querySelector("#register-form").hidden = !register || Boolean(state.pendingEmail);
    confirmEmailForm.hidden = !register || !state.pendingEmail;
  }

  function openCourse(course) {
    const item = normalizedCourse(course);
    const price = item.price > 0 ? `${formatPrice(item.price)} ₽` : "Бесплатно";
    const symbol = { design: "◈", development: "⌘", business: "↗", marketing: "✳", other: "✦" }[item.kind] || "✦";
    const buttonText = state.demo ? "Каталог появится после подключения API" : (accessToken() ? "Записаться на курс" : "Войти для записи");
    const disabled = state.demo ? "disabled" : "";
    document.querySelector("#course-modal-content").innerHTML = `<div class="course-detail"><div class="course-art ${item.kind}"><span class="art-badge">${state.demo ? "ПРИМЕР ОФОРМЛЕНИЯ" : "УЧЕБНЫЙ МАРШРУТ"}</span><span class="art-mini-orbit"></span><div class="course-shape">${symbol}</div></div><div class="course-detail-top"><span class="course-category">${escapeHtml(item.categoryName)}</span><span>${state.demo ? "Пример курса" : "В своём темпе"}</span></div><h2 id="course-modal-title">${escapeHtml(item.title)}</h2><p class="course-detail-description">${escapeHtml(item.description || "Практический курс, который поможет освоить новое направление шаг за шагом.")}</p><div class="course-detail-foot"><strong>${price}</strong><button class="button button-primary" id="purchase-course" type="button" ${disabled}>${buttonText} <span>↗</span></button></div><section class="course-learning" id="course-learning"><h3>Уроки и материалы</h3><div class="resource-list" id="resource-list"><span class="form-intro">${accessToken() ? "Загружаем материалы…" : "Войди в аккаунт, чтобы увидеть материалы курса."}</span></div>${accessToken() && String(item.creator) === String(state.profile?.id) ? `<form class="lesson-form" id="lesson-form"><strong>Добавить урок</strong><input name="title" required maxlength="100" placeholder="Название урока" /><textarea name="description" rows="2" placeholder="Краткое описание"></textarea><input name="trailer" type="file" accept="video/*" required /><button class="button button-soft" type="submit">Загрузить урок</button><p class="form-message" id="lesson-message"></p></form>` : ""}</section><section class="course-learning"><h3>Обсуждение</h3><div class="resource-list" id="review-list"><span class="form-intro">${accessToken() ? "Загружаем комментарии…" : "Войди в аккаунт, чтобы читать и оставлять комментарии."}</span></div>${accessToken() ? `<form class="review-form" id="review-form"><textarea name="commentary" required rows="2" placeholder="Поделись впечатлением о курсе"></textarea><button class="button button-soft" type="submit">Отправить</button></form>` : ""}</section></div>`;
    courseDialog.showModal();
    document.querySelector("#purchase-course")?.addEventListener("click", () => purchaseCourse(item));
    document.querySelector("#review-form")?.addEventListener("submit", (event) => submitReview(event, item));
    document.querySelector("#lesson-form")?.addEventListener("submit", (event) => submitLesson(event, item));
    if (accessToken()) loadCourseExtras(item);
  }

  async function purchaseCourse(course) {
    if (!accessToken()) {
      courseDialog.close();
      openAuth("login");
      return;
    }
    try {
      const response = await send(apiUrl("purchase/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson({ course_title: course.title }) }, true);
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не получилось записаться на курс."));
      courseDialog.close();
      showToast(formatMessage("Ты записан на курс «{title}».", { title: t(course.title) }));
      await loadProfile();
    } catch (error) {
      showToast(error.message || "Не удалось связаться с платформой.");
    }
  }

  async function loadCourseExtras(course) {
    const resourceList = document.querySelector("#resource-list");
    const reviewList = document.querySelector("#review-list");
    if (!resourceList || !reviewList) return;
    const [resourcesResult, reviewsResult] = await Promise.allSettled([
      send(apiUrl("resourse/"), {}, true).then(async (response) => ({ ok: response.ok, data: await readResponse(response) })),
      send(apiUrl("review/"), {}, true).then(async (response) => ({ ok: response.ok, data: await readResponse(response) })),
    ]);
    if (resourcesResult.status === "fulfilled" && resourcesResult.value.ok) {
      const data = resourcesResult.value.data;
      const resources = (Array.isArray(data) ? data : (data.results || [])).filter((item) => String(item.course) === String(course.id) && item.is_active !== false);
      resourceList.innerHTML = resources.length ? resources.map(resourceCard).join("") : '<span class="form-intro">Материалы курса появятся здесь.</span>';
    } else {
      resourceList.innerHTML = '<span class="form-intro">Не удалось загрузить материалы. Попробуй обновить страницу.</span>';
    }
    if (reviewsResult.status === "fulfilled" && reviewsResult.value.ok) {
      const data = reviewsResult.value.data;
      const reviews = (Array.isArray(data) ? data : (data.results || [])).filter((item) => String(item.course) === String(course.id) && item.is_active !== false);
      reviewList.innerHTML = reviews.length ? reviews.map(reviewCard).join("") : '<span class="form-intro">Пока нет комментариев. Начни обсуждение.</span>';
    } else {
      reviewList.innerHTML = '<span class="form-intro">Не удалось загрузить обсуждение.</span>';
    }
  }

  function resourceCard(resource) {
    const url = safeMediaUrl(resource.trailer);
    return `<article class="resource-item"><strong>${escapeHtml(resource.title || "Урок")}</strong>${resource.description ? `<p>${escapeHtml(resource.description)}</p>` : ""}${url ? `<p><a class="resource-link" href="${escapeHtml(url)}" target="_blank" rel="noopener">Открыть материал ↗</a></p>` : ""}</article>`;
  }

  function reviewCard(review) {
    const name = review.user_name || review.username || "Участник курса";
    return `<article class="resource-item"><strong>${escapeHtml(name)}</strong><p>${escapeHtml(review.commentary || "")}</p></article>`;
  }

  async function submitReview(event, course) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const response = await send(apiUrl("review/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson({ course: course.id, user: state.profile?.id, commentary: new FormData(form).get("commentary") }) }, true);
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось отправить комментарий."));
      form.reset();
      showToast("Комментарий добавлен.");
      await loadCourseExtras(course);
    } catch (error) {
      showToast(error.message || "Не удалось отправить комментарий.");
    } finally { button.disabled = false; }
  }

  async function submitLesson(event, course) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type=submit]");
    const message = document.querySelector("#lesson-message");
    const body = new FormData(form);
    body.set("course", course.id);
    button.disabled = true;
    message.textContent = "Загружаем урок…";
    try {
      const response = await send(apiUrl("resourse/"), { method: "POST", body }, true);
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось загрузить урок."));
      form.reset();
      message.textContent = "Урок добавлен.";
      message.classList.add("success");
      await loadCourseExtras(course);
    } catch (error) {
      message.textContent = error.message || "Не удалось загрузить урок.";
      message.classList.remove("success");
    } finally { button.disabled = false; }
  }

  async function login(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.querySelector("#login-message");
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    setFormMessage(message, "Проверяем данные…");
    const values = Object.fromEntries(new FormData(form));
    try {
      const response = await send(authUrl("login/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson(values) });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось войти. Проверь почту и пароль."));
      setStored("sg-access", data.access);
      setStored("sg-refresh", data.refresh);
      setStored("sg-user", data.user);
      await loadProfile();
      await loadCategories();
      authDialog.close();
      form.reset();
      showToast(formatMessage("С возвращением, {name}!", { name: data.user || t("рады видеть тебя") }));
      fetchCourses();
    } catch (error) {
      setFormMessage(message, error.message || "Не удалось связаться с платформой.");
    } finally { button.disabled = false; }
  }

  async function register(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.querySelector("#register-message");
    const button = form.querySelector("button[type=submit]");
    const values = Object.fromEntries(new FormData(form));
    if (values.password !== values.password2) {
      setFormMessage(message, "Пароли не совпадают.");
      return;
    }
    button.disabled = true;
    setFormMessage(message, "Создаём аккаунт…");
    try {
      const response = await send(authUrl("register/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson(values) });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось создать аккаунт."));
      form.reset();
      state.pendingEmail = values.email;
      confirmEmailForm.elements.email.value = values.email;
      selectAuthTab("register");
      const codeMessage = data.confirmation_code ? ` Код для локальной разработки: ${data.confirmation_code}` : "";
      setFormMessage(document.querySelector("#confirm-email-message"), `Код отправлен на ${values.email}.${codeMessage}`, true);
    } catch (error) {
      setFormMessage(message, error.message || "Не удалось связаться с платформой.");
    } finally { button.disabled = false; }
  }

  async function confirmEmail(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.querySelector("#confirm-email-message");
    const button = form.querySelector("button[type=submit]");
    const values = Object.fromEntries(new FormData(form));
    button.disabled = true;
    setFormMessage(message, "Проверяем код…");
    try {
      const response = await send(authUrl("confirm-email/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson(values) });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось подтвердить почту."));
      const email = values.email;
      state.pendingEmail = "";
      form.reset();
      document.querySelector('#login-form input[name="username"]').value = email;
      selectAuthTab("login");
      setFormMessage(document.querySelector("#login-message"), "Почта подтверждена. Теперь войди в аккаунт.", true);
    } catch (error) {
      setFormMessage(message, error.message || "Не удалось подтвердить почту.");
    } finally { button.disabled = false; }
  }

  function openPendingConfirmation() {
    const email = document.querySelector('#register-form input[name="email"]').value.trim();
    if (!email) {
      setFormMessage(document.querySelector("#register-message"), "Сначала введи адрес электронной почты.");
      document.querySelector('#register-form input[name="email"]').focus();
      return;
    }
    state.pendingEmail = email;
    confirmEmailForm.elements.email.value = email;
    setFormMessage(document.querySelector("#confirm-email-message"), "Введи код из письма или запроси новый.");
    selectAuthTab("register");
  }

  async function resendConfirmationCode() {
    const form = document.querySelector("#confirm-email-form");
    const message = document.querySelector("#confirm-email-message");
    const email = form.elements.email.value.trim();
    if (!email) {
      setFormMessage(message, "Введи адрес электронной почты.");
      form.elements.email.focus();
      return;
    }
    const button = form.querySelector("[data-resend-code]");
    button.disabled = true;
    setFormMessage(message, "Отправляем новый код…");
    try {
      const response = await send(authUrl("resend-confirmation/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson({ email }) });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось отправить новый код."));
      const debugCode = data.confirmation_code ? ` Код для локальной разработки: ${data.confirmation_code}` : "";
      setFormMessage(message, `${data.message || "Новый код отправлен."}${debugCode}`, true);
    } catch (error) {
      setFormMessage(message, error.message || "Не удалось отправить новый код.");
    } finally { button.disabled = false; }
  }

  async function openAdminPanel() {
    if (!state.profile?.is_staff && state.profile?.role !== "admin") return;
    document.querySelector("#profile-menu").hidden = true;
    state.adminFilter = "all";
    adminDialog.showModal();
    await loadAdminDashboard();
  }

  async function loadAdminDashboard() {
    const courseList = document.querySelector("#admin-course-list");
    courseList.innerHTML = '<div class="course-loading"><span class="spinner"></span> Загружаем данные…</div>';
    try {
      const response = await send(apiUrl("admin/dashboard/"), {}, true);
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось загрузить панель администратора."));
      state.adminDashboard = data;
      renderAdminDashboard();
    } catch (error) {
      courseList.innerHTML = `<div class="course-empty"><strong>Не удалось загрузить данные</strong><span>${escapeHtml(error.message || "Проверь подключение и права доступа.")}</span></div>`;
    }
  }

  function renderAdminDashboard() {
    const stats = state.adminDashboard?.stats || {};
    const statCards = [
      ["Пользователи", stats.users, "◉"],
      ["Все курсы", stats.courses, "◈"],
      ["На проверке", stats.pending_courses, "◷"],
      ["Записи на курсы", stats.enrollments, "↗"],
    ];
    document.querySelector("#admin-stats").innerHTML = statCards.map(([label, value, icon]) => `<article class="admin-stat"><span class="admin-stat-icon">${icon}</span><span class="admin-stat-label">${label}</span><strong>${Number(value) || 0}</strong></article>`).join("");
    document.querySelectorAll("[data-admin-filter]").forEach((button) => button.classList.toggle("selected", button.dataset.adminFilter === state.adminFilter));
    const courses = (state.adminDashboard?.courses || []).filter((course) => state.adminFilter === "all" || course.status === state.adminFilter);
    const container = document.querySelector("#admin-course-list");
    if (!courses.length) {
      container.innerHTML = '<div class="course-empty"><span class="eyebrow-star">✳</span><strong>Здесь пока пусто</strong><span>Курсы появятся в этом списке после отправки.</span></div>';
      return;
    }
    const statusLabels = { PENDING: "На проверке", ACCEPTED: "Одобрен", REJECTED: "Отклонён" };
    container.innerHTML = courses.map((course) => {
      const date = course.created_at ? new Date(course.created_at).toLocaleDateString("ru-RU") : "";
      const actions = `<button class="button button-soft" type="button" data-admin-action="ACCEPTED" data-course-id="${escapeHtml(course.id)}">Одобрить</button><button class="button button-outline admin-reject" type="button" data-admin-action="REJECTED" data-course-id="${escapeHtml(course.id)}">Отклонить</button><button class="button button-outline" type="button" data-admin-action="toggle-active" data-active="${course.is_active}" data-course-id="${escapeHtml(course.id)}">${course.is_active ? "Скрыть" : "Опубликовать"}</button>`;
      return `<article class="admin-course"><div class="admin-course-copy"><div class="admin-course-meta"><span class="admin-status status-${String(course.status).toLowerCase()}">${statusLabels[course.status] || escapeHtml(course.status)}</span><span>${escapeHtml(course.category_name || "Без направления")}</span><span>${date}</span></div><h4>${escapeHtml(course.title)}</h4><p>${escapeHtml(course.description || "Описание не добавлено.")}</p><div class="admin-course-owner">Автор: <strong>${escapeHtml(course.creator_name)}</strong><span>${escapeHtml(course.creator_email)}</span><span>${formatPrice(course.price)} ₽</span></div></div><div class="admin-course-actions">${actions}</div></article>`;
    }).join("");
  }

  async function moderateCourse(event) {
    const button = event.target.closest("[data-admin-action]");
    if (!button) return;
    const id = button.dataset.courseId;
    const action = button.dataset.adminAction;
    const values = action === "toggle-active" ? { is_active: button.dataset.active !== "true" } : { status: action };
    button.disabled = true;
    try {
      const response = await send(apiUrl(`admin/courses/${id}/`), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: safeJson(values) }, true);
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось обновить курс."));
      await loadAdminDashboard();
      if (values.status === "ACCEPTED") fetchCourses();
      showToast("Изменения сохранены.");
    } catch (error) {
      showToast(error.message || "Не удалось обновить курс.");
      button.disabled = false;
    }
  }

  async function logout() {
    const refresh = refreshToken();
    try {
      if (accessToken() && refresh) {
        await send(authUrl("logout/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson({ refresh }) }, true);
      }
    } catch { /* Локальный выход завершается даже при временной недоступности сервера. */ }
    ["sg-access", "sg-refresh", "sg-user"].forEach(removeStored);
    state.profile = null;
    state.categories = new Map();
    updateAccountUI();
    document.querySelector("#profile-menu").hidden = true;
    await fetchCourses();
    showToast("Ты вышел из аккаунта.");
  }

  async function changePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.querySelector("#password-message");
    const button = form.querySelector("button[type=submit]");
    const values = Object.fromEntries(new FormData(form));
    if (values.new_password !== values.new_password2) {
      setFormMessage(message, "Новые пароли не совпадают.");
      return;
    }
    button.disabled = true;
    setFormMessage(message, "Сохраняем новый пароль…");
    try {
      const response = await send(authUrl("change-password/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson(values) }, true);
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось изменить пароль."));
      form.reset();
      setFormMessage(message, "Пароль успешно изменён.", true);
    } catch (error) {
      setFormMessage(message, error.message || "Не удалось изменить пароль. Проверь подключение.");
    } finally { button.disabled = false; }
  }

  async function openCreateCourse() {
    if (!accessToken()) {
      openAuth("login");
      showToast("Войди в аккаунт, чтобы предложить курс.");
      return;
    }
    await loadCategories();
    fillCategorySelect();
    createCourseDialog.showModal();
  }

  function fillCategorySelect() {
    const select = document.querySelector("#create-course-form select[name=category]");
    if (!select) return;
    const selected = select.value;
    const options = [...state.categories.entries()].map(([id, name]) => `<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`).join("");
    select.innerHTML = `<option value="">${state.categories.size ? "Выбери направление" : "Список направлений пока недоступен"}</option>${options}`;
    if ([...state.categories.keys()].includes(selected)) select.value = selected;
  }

  async function createCourse(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.querySelector("#create-course-message");
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    setFormMessage(message, "Отправляем курс на проверку…");
    const values = Object.fromEntries(new FormData(form));
    values.price = Number(values.price);
    try {
      const response = await send(apiUrl("course/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: safeJson(values) }, true);
      const data = await readResponse(response);
      if (!response.ok) throw new Error(errorText(data, "Не удалось отправить курс."));
      form.reset();
      setFormMessage(message, "Курс отправлен на проверку. После одобрения он появится в каталоге.", true);
    } catch (error) {
      setFormMessage(message, error.message || "Не удалось связаться с платформой.");
    } finally { button.disabled = false; }
  }

  function setFormMessage(element, text, success = false) {
    element.textContent = text;
    element.classList.toggle("success", success);
  }

  function safeMediaUrl(value) {
    if (!value) return "";
    try {
      const url = new URL(String(value), window.location.href);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  function pluralize(number, forms) {
    const n = Math.abs(number) % 100;
    const last = n % 10;
    if (n > 10 && n < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    return last === 1 ? forms[0] : forms[2];
  }
  function formatPrice(value) {
    const language = window.SG_I18N?.language || "ru";
    const locale = language === "en" ? "en-GB" : language === "de" ? "de-DE" : "ru-RU";
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Number(value) || 0);
  }
  function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3100);
  }

  window.addEventListener("sg-language-change", () => {
    renderCourses();
    updateAccountUI();
  });

  categoryButtons.forEach((button) => button.addEventListener("click", () => {
    categoryButtons.forEach((item) => item.classList.toggle("selected", item === button));
    state.category = button.dataset.category;
    renderCourses();
  }));
  searchInput.addEventListener("input", () => { state.query = searchInput.value; renderCourses(); });
  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { searchInput.value = ""; state.query = ""; renderCourses(); }
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") { event.preventDefault(); searchInput.focus(); }
  });
  loadMoreButton.addEventListener("click", () => { state.page += 1; fetchCourses({ append: true }); });
  grid.addEventListener("click", (event) => {
    const card = event.target.closest("[data-course-id]");
    if (!card) return;
    const course = state.courses.find((item) => String(item.id) === card.dataset.courseId);
    if (course) openCourse(course);
  });
  grid.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") event.target.closest("[data-course-id]")?.click();
  });
  document.querySelectorAll(".modal-close").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
  document.querySelectorAll("dialog").forEach((dialog) => dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }));
  document.querySelector("#open-login").addEventListener("click", () => openAuth("login"));
  document.querySelector("#header-signup").addEventListener("click", (event) => { event.preventDefault(); openAuth("register"); });
  document.querySelectorAll("[data-auth-tab]").forEach((tab) => tab.addEventListener("click", () => selectAuthTab(tab.dataset.authTab)));
  document.querySelectorAll("[data-switch-auth]").forEach((button) => button.addEventListener("click", () => selectAuthTab(button.dataset.switchAuth)));
  document.querySelector("#login-form").addEventListener("submit", login);
  document.querySelector("#register-form").addEventListener("submit", register);
  confirmEmailForm.addEventListener("submit", confirmEmail);
  confirmEmailForm.querySelector("[data-resend-code]").addEventListener("click", resendConfirmationCode);
  document.querySelector("#register-form [data-use-code]").addEventListener("click", openPendingConfirmation);
  document.querySelector("#change-password-form").addEventListener("submit", changePassword);
  document.querySelector("#create-course-form").addEventListener("submit", createCourse);
  document.querySelector("#open-create-course").addEventListener("click", openCreateCourse);
  const profileButton = document.querySelector("#profile-trigger");
  profileButton.addEventListener("click", () => {
    const menu = document.querySelector("#profile-menu");
    menu.hidden = !menu.hidden;
  });
  document.querySelector("#profile-menu").addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "logout") logout();
    if (action === "open-admin") openAdminPanel();
    if (action === "change-password") {
      document.querySelector("#profile-menu").hidden = true;
      document.querySelector("#password-message").textContent = "";
      passwordDialog.showModal();
    }
  });
  document.querySelector("#admin-refresh").addEventListener("click", loadAdminDashboard);
  document.querySelectorAll("[data-admin-filter]").forEach((button) => button.addEventListener("click", () => {
    state.adminFilter = button.dataset.adminFilter;
    renderAdminDashboard();
  }));
  document.querySelector("#admin-course-list").addEventListener("click", moderateCourse);
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#profile-menu") && !event.target.closest("#profile-trigger")) document.querySelector("#profile-menu").hidden = true;
  });
  const menuToggle = document.querySelector(".menu-toggle");
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") !== "true";
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    document.querySelector(".main-nav").classList.toggle("open", isOpen);
  });
  document.querySelectorAll(".main-nav a").forEach((link) => link.addEventListener("click", () => {
    menuToggle.setAttribute("aria-expanded", "false");
    document.querySelector(".main-nav").classList.remove("open");
  }));

  loadProfile().then(() => {
    if (accessToken()) loadCategories();
  });
  fetchCourses();
})();
