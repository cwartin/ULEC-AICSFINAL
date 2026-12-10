/* Public site: renders published responses by theme and runs the submission flow. */
(function () {
  "use strict";

  const CONFIG = window.SITE_CONFIG || { themes: [], prompts: [], sheetEndpoint: "" };
  const PENDING_KEY = "aics.pending";
  const LOCAL_PUBLISHED_KEY = "aics.published.local";
  const CUSTOM = "__custom__";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ───────── helpers ───────── */
  const themeLabel = (id) => (CONFIG.themes.find((t) => t.id === id) || { label: "Unsorted" }).label;

  function formatDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    const day = d.toLocaleDateString("en-US", { weekday: "short" });
    const mon = d.toLocaleDateString("en-US", { month: "short" });
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const ap = h >= 12 ? "pm" : "am";
    h = h % 12 || 12;
    return `${day}, ${mon} ${d.getDate()} ${d.getFullYear()} ${h}:${m}${ap}`;
  }

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else node.setAttribute(k, v);
    });
    [].concat(children).forEach((c) => c && node.append(c));
    return node;
  }

  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
  }

  /* ───────── published feed ───────── */
  const published = (window.PUBLISHED_RESPONSES || []).slice();
  // Testing mode only: responses approved in admin.html on this browser, shown as a marked preview.
  // Once the Sheet is connected it is the only source of approvals, so these are ignored.
  if (!CONFIG.sheetEndpoint) readJSON(LOCAL_PUBLISHED_KEY).forEach((r) => {
    if (!published.some((p) => p.id === r.id)) published.push({ ...r, _preview: true });
  });
  const sortPublished = () => published.sort((a, b) => new Date(b.date) - new Date(a.date));
  sortPublished();

  // Accept either a theme id ("labor") or its label ("Labor & value") from the Sheet.
  function normalizeTheme(value) {
    const v = String(value || "").trim().toLowerCase();
    const t = CONFIG.themes.find((t) => t.id === v || t.label.toLowerCase() === v);
    return t ? t.id : v;
  }

  // Approved rows from the Google Sheet.
  async function loadFromSheet() {
    if (!CONFIG.sheetEndpoint) return;
    try {
      const res = await fetch(CONFIG.sheetEndpoint + "?action=published");
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.responses)) return;
      data.responses.forEach((r) => {
        const entry = { ...r, theme: normalizeTheme(r.theme) };
        const i = published.findIndex((p) => p.id === entry.id);
        i >= 0 ? (published[i] = entry) : published.push(entry);
      });
      sortPublished();
      renderThemeNav();
      renderFeed();
    } catch (err) {
      console.warn("Couldn't load responses from the Sheet:", err);
    }
  }

  let activeTheme = new URLSearchParams(location.search).get("theme") || "all";

  function renderThemeNav() {
    const nav = $("#theme-nav");
    nav.textContent = "";
    const counts = published.reduce((acc, r) => ((acc[r.theme] = (acc[r.theme] || 0) + 1), acc), {});
    const items = [{ id: "all", label: "All themes", count: published.length }]
      .concat(CONFIG.themes.map((t) => ({ ...t, count: counts[t.id] || 0 })));

    items.forEach((t) => {
      const b = el("button", { type: "button", class: "chip", "aria-pressed": String(activeTheme === t.id) }, [
        t.label,
        el("span", { class: "chip__count", text: `(${t.count})` }),
      ]);
      b.addEventListener("click", () => {
        activeTheme = t.id;
        const url = new URL(location.href);
        t.id === "all" ? url.searchParams.delete("theme") : url.searchParams.set("theme", t.id);
        history.replaceState(null, "", url);
        renderThemeNav();
        renderFeed();
        $("#feed").scrollTop = 0;
      });
      nav.append(b);
    });
  }

  const RATINGS = CONFIG.ratings || [];

  // "✶✶✶✶✶ 3/5" — filled ✶ for the score, dimmed ✶ for the rest.
  function stars(value) {
    const wrap = el("span", { class: "stars", "aria-label": `${value} out of 5` });
    for (let i = 1; i <= 5; i++) wrap.append(el("span", { class: i <= value ? "star is-on" : "star", "aria-hidden": "true", text: "✶" }));
    return wrap;
  }

  function ratingSummary(ratings) {
    if (!ratings) return null;
    const rows = RATINGS.filter((q) => ratings[q.id] >= 1 && ratings[q.id] <= 5);
    if (!rows.length) return null;
    return el("dl", { class: "card__ratings" }, rows.flatMap((q) => [
      el("dt", { text: q.short, title: q.question }),
      el("dd", {}, [stars(ratings[q.id]), el("span", { class: "stars__num", text: `${ratings[q.id]}/5` })]),
    ]));
  }

  function card(r) {
    const meta = [r.credit || "Anonymous", r.role].filter(Boolean).join(", ");
    return el("article", { class: "card" }, [
      el("p", { class: "card__meta", text: `${meta}  ◦  ${formatDate(r.date)}` }),
      el("h3", { class: "card__question", text: `# ${r.prompt}` }),
      el("ul", { class: "card__points" }, (r.points || []).map((p) => el("li", { text: p }))),
      ratingSummary(r.ratings),
      r._preview ? el("p", { class: "card__theme", text: "LOCAL PREVIEW — not live until data/responses.js is updated" }) : null,
    ]);
  }

  function renderFeed() {
    const feed = $("#feed");
    feed.textContent = "";

    if (activeTheme !== "all") {
      const list = published.filter((r) => r.theme === activeTheme);
      if (!list.length) {
        feed.append(el("p", { class: "empty", text: `Nothing published under “${themeLabel(activeTheme)}” yet. Be the first →` }));
        return;
      }
      list.forEach((r) => feed.append(card(r)));
      return;
    }

    if (!published.length) {
      feed.append(el("p", { class: "empty", text: "No responses published yet. Be the first →" }));
      return;
    }

    // "All" view: grouped by theme, in the order themes are defined.
    const order = CONFIG.themes.map((t) => t.id);
    const groups = {};
    published.forEach((r) => (groups[r.theme] = groups[r.theme] || []).push(r));
    Object.keys(groups)
      .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
      .forEach((id) => {
        feed.append(
          el("section", { class: "theme-group", "aria-label": themeLabel(id) }, [
            el("h3", { class: "theme-group__heading", text: `— ${themeLabel(id)}` }),
            ...groups[id].map(card),
          ])
        );
      });
  }

  /* ───────── submission flow ───────── */
  const modal = $("#submit-modal");
  const form = $("#submit-form");

  function fillSelects() {
    const ps = $("#prompt-select");
    CONFIG.prompts.forEach((p) => ps.append(el("option", { value: p, text: p })));
    ps.append(el("option", { value: CUSTOM, text: "✶ I want to ask my own question" }));
    ps.addEventListener("change", () => ($("#custom-prompt-field").hidden = ps.value !== CUSTOM));

    const ts = $("#theme-select");
    ts.append(el("option", { value: "", text: "Not sure — let the curator decide" }));
    CONFIG.themes.forEach((t) => ts.append(el("option", { value: t.id, text: t.label })));
  }

  function buildRatingInputs() {
    const box = $("#ratings");
    RATINGS.forEach((q) => {
      const row = el("div", { class: "rating__stars" });
      for (let i = 1; i <= 5; i++) {
        row.append(el("label", { class: "rating__star", title: `${i} / 5` }, [
          el("input", { type: "radio", name: `rating-${q.id}`, value: String(i) }),
          el("span", { "aria-hidden": "true", text: "✶" }),
          el("span", { class: "sr-only", text: `${i} out of 5` }),
        ]));
      }
      const num = el("span", { class: "rating__num", text: "– / 5" });
      row.append(num);
      row.addEventListener("change", (e) => (num.textContent = `${e.target.value} / 5`));

      box.append(el("fieldset", { class: "rating" }, [
        el("legend", { class: "field__label", text: q.question }),
        row,
        el("div", { class: "rating__anchors" }, [el("span", { text: `1 — ${q.low}` }), el("span", { text: `${q.high} — 5` })]),
      ]));
    });
  }

  function readRatings() {
    const out = {};
    RATINGS.forEach((q) => {
      const c = form.querySelector(`input[name="rating-${q.id}"]:checked`);
      if (c) out[q.id] = Number(c.value);
    });
    return out;
  }

  function showStep(n) {
    $$(".flow__step", form).forEach((s) => (s.hidden = s.dataset.step !== String(n)));
    $$("[data-step-label]", form).forEach((s) => s.classList.toggle("is-current", s.dataset.stepLabel === String(n)));
    const first = $(`.flow__step[data-step="${n}"] input, .flow__step[data-step="${n}"] select, .flow__step[data-step="${n}"] textarea, .flow__step[data-step="${n}"] .btn`, form);
    first && first.focus();
  }

  function setError(step, msg) {
    const e = $(`[data-error="${step}"]`, form);
    e.textContent = msg || "";
    e.hidden = !msg;
  }

  function validateStep1() {
    const f = form.elements;
    if (f.prompt.value === CUSTOM && !f.customPrompt.value.trim()) return "Please write your question.";
    if (f.response.value.trim().length < 20) return "Please write a little more (at least 20 characters).";
    return "";
  }

  function validateRatings() {
    const missing = RATINGS.length - Object.keys(readRatings()).length;
    return missing ? `Please rate ${missing === 1 ? "the last question" : `all ${RATINGS.length} questions`} (${missing} left).` : "";
  }

  function validateConsent() {
    const f = form.elements;
    if (f.credit.value !== "anonymous" && !f.name.value.trim()) return "Please add your name, or choose “Anonymous”.";
    if (!f.consentPublish.checked || !f.consentEdit.checked) return "Both consent boxes are needed to submit.";
    if (f.email.value && !f.email.checkValidity()) return "That email doesn’t look right.";
    return "";
  }

  function buildEntry() {
    const f = form.elements;
    return {
      id: "s-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      submittedAt: new Date().toISOString(),
      prompt: f.prompt.value === CUSTOM ? f.customPrompt.value.trim() : f.prompt.value,
      response: f.response.value.trim(),
      suggestedTheme: f.theme.value,
      credit: { mode: f.credit.value, name: f.credit.value === "anonymous" ? "" : f.name.value.trim() },
      role: f.role.value.trim(),
      email: f.email.value.trim(),
      ratings: readRatings(),
      consent: { publish: f.consentPublish.checked, proofread: f.consentEdit.checked },
    };
  }

  async function send(entry) {
    if (!CONFIG.sheetEndpoint) {
      const queue = readJSON(PENDING_KEY);
      queue.push(entry);
      localStorage.setItem(PENDING_KEY, JSON.stringify(queue));
      return { local: true };
    }
    // text/plain keeps this a "simple" request, which Apps Script accepts cross-origin.
    const res = await fetch(CONFIG.sheetEndpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...entry, website: form.elements.website.value }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error("Sheet rejected submission: " + data.error);
    return { local: false };
  }

  function wireFlow() {
    fillSelects();
    buildRatingInputs();

    $("#open-submit").addEventListener("click", () => {
      form.reset();
      $("#custom-prompt-field").hidden = true;
      $("#char-count").textContent = "0";
      $$(".rating__num", form).forEach((n) => (n.textContent = "– / 5"));
      [1, 2, 3].forEach((n) => setError(n));
      showStep(1);
      modal.showModal();
    });

    $$("[data-close]", form).forEach((b) => b.addEventListener("click", () => modal.close()));
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.close(); });

    form.elements.response.addEventListener("input", (e) => ($("#char-count").textContent = e.target.value.length));

    $$('input[name="credit"]', form).forEach((r) =>
      r.addEventListener("change", () => ($("#name-field").hidden = form.elements.credit.value === "anonymous"))
    );

    const validators = { 1: validateStep1, 2: validateRatings };
    $$("[data-next]", form).forEach((b) => b.addEventListener("click", () => {
      const step = Number(b.dataset.next);
      const err = validators[step]();
      setError(step, err);
      if (!err) showStep(step + 1);
    }));
    $$("[data-back]", form).forEach((b) => b.addEventListener("click", () => showStep(Number(b.dataset.back))));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = validateConsent();
      setError(3, err);
      if (err) return;

      const btn = $("#submit-btn");
      btn.disabled = true;
      btn.textContent = "Sending…";
      try {
        const { local } = await send(buildEntry());
        $("#local-note").hidden = !local;
        showStep(4);
      } catch (ex) {
        setError(3, "Something went wrong sending your response. Please try again in a moment.");
      } finally {
        btn.disabled = false;
        btn.textContent = "Send for review →";
      }
    });
  }

  renderThemeNav();
  renderFeed();
  wireFlow();
  loadFromSheet();
})();
