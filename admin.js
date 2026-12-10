/* Review desk: proofread → theme → approve → export data/responses.js */
(function () {
  "use strict";

  const CONFIG = window.SITE_CONFIG || { themes: [] };
  const PENDING_KEY = "aics.pending";
  const LOCAL_PUBLISHED_KEY = "aics.published.local";
  const REMOVED_KEY = "aics.removed";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  function el(tag, props = {}, children = []) {
    const n = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "value") n.value = v;
      else n.setAttribute(k, v);
    });
    [].concat(children).forEach((c) => c && n.append(c));
    return n;
  }

  const initials = (name) =>
    name.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + ".").join("");

  function defaultCredit(entry) {
    const c = entry.credit || {};
    if (c.mode === "anonymous" || !c.name) return "Anonymous";
    return c.mode === "initials" ? initials(c.name) : c.name;
  }

  /* Published = committed file − removed + approved in this browser */
  function publishedList() {
    const removed = new Set(read(REMOVED_KEY));
    const map = new Map();
    (window.PUBLISHED_RESPONSES || []).forEach((r) => map.set(r.id, r));
    read(LOCAL_PUBLISHED_KEY).forEach((r) => map.set(r.id, r));
    return [...map.values()].filter((r) => !removed.has(r.id)).sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  let view = "queue";

  /* ───────── queue ───────── */
  function reviewCard(entry) {
    const themeSel = el("select", { class: "admin-input", name: "theme" }, [
      el("option", { value: "", text: "— choose a theme —" }),
      ...CONFIG.themes.map((t) => el("option", { value: t.id, text: t.label })),
    ]);
    themeSel.value = entry.suggestedTheme || "";

    const consentOk = entry.consent && entry.consent.publish && entry.consent.proofread;
    const metaBits = [
      `Submitted ${new Date(entry.submittedAt).toLocaleString()}`,
      `credit: ${entry.credit ? entry.credit.mode : "?"}`,
      entry.email ? `email (private): ${entry.email}` : "no email",
    ];

    const card = el("article", { class: "review" }, [
      el("p", { class: "review__meta" }, [
        metaBits.join("  ◦  "),
        consentOk ? null : el("span", { class: "review__flag", text: " NO CONSENT — do not publish " }),
      ]),
      el("label", { text: "Question" }),
      el("input", { class: "admin-input", name: "prompt", value: entry.prompt || "" }),
      el("label", { text: "Response — proofread here. One point per line." }),
      el("textarea", { class: "admin-input", name: "points", rows: "7" }),
      el("div", { class: "review__grid" }, [
        el("div", {}, [el("label", { text: "Credit as" }), el("input", { class: "admin-input", name: "credit", value: defaultCredit(entry) })]),
        el("div", {}, [el("label", { text: "Role (optional)" }), el("input", { class: "admin-input", name: "role", value: entry.role || "" })]),
      ]),
      el("label", { text: "Theme" }),
      themeSel,
      el("div", { class: "review__actions" }, [
        el("button", { type: "button", class: "btn btn--small btn--ghost", "data-act": "reject", text: "Reject ×" }),
        el("button", { type: "button", class: "btn btn--small", "data-act": "approve", text: "Approve & publish →" }),
      ]),
    ]);
    $("textarea", card).value = entry.response || "";

    $('[data-act="reject"]', card).addEventListener("click", () => {
      if (!confirm("Reject and delete this submission from the queue?")) return;
      write(PENDING_KEY, read(PENDING_KEY).filter((e) => e.id !== entry.id));
      render();
    });

    $('[data-act="approve"]', card).addEventListener("click", () => {
      if (!consentOk) return alert("This submission doesn’t have both consents, so it can’t be published.");
      const theme = themeSel.value;
      if (!theme) return alert("Choose a theme first.");
      const points = $("textarea", card).value.split(/\n+/).map((s) => s.trim()).filter(Boolean);
      if (!points.length) return alert("The response is empty.");

      const approved = {
        id: entry.id.replace(/^s-/, "r-"),
        credit: $('[name="credit"]', card).value.trim() || "Anonymous",
        role: $('[name="role"]', card).value.trim(),
        date: entry.submittedAt,
        theme,
        prompt: $('[name="prompt"]', card).value.trim(),
        points,
        ratings: entry.ratings || {},
      };
      write(LOCAL_PUBLISHED_KEY, read(LOCAL_PUBLISHED_KEY).filter((r) => r.id !== approved.id).concat(approved));
      write(PENDING_KEY, read(PENDING_KEY).filter((e) => e.id !== entry.id));
      $("#export-status").textContent = "Approved. Download responses.js to make it live.";
      render();
    });

    return card;
  }

  /* ───────── published ───────── */
  function publishedCard(r) {
    const theme = (CONFIG.themes.find((t) => t.id === r.theme) || { label: r.theme }).label;
    const card = el("article", { class: "card" }, [
      el("p", { class: "card__meta", text: `${r.credit}  ◦  ${theme}` }),
      el("h3", { class: "card__question", text: `# ${r.prompt}` }),
      el("ul", { class: "card__points" }, r.points.map((p) => el("li", { text: p }))),
      el("div", { class: "review__actions" }, [
        el("button", { type: "button", class: "btn btn--small btn--ghost", text: "Unpublish ×" }),
      ]),
    ]);
    $("button", card).addEventListener("click", () => {
      if (!confirm("Remove this response from the published file?")) return;
      write(LOCAL_PUBLISHED_KEY, read(LOCAL_PUBLISHED_KEY).filter((x) => x.id !== r.id));
      write(REMOVED_KEY, read(REMOVED_KEY).concat(r.id));
      $("#export-status").textContent = "Removed. Download responses.js to apply.";
      render();
    });
    return card;
  }

  function render() {
    const feed = $("#admin-feed");
    feed.textContent = "";
    const queue = read(PENDING_KEY);
    $("#queue-count").textContent = `(${queue.length})`;
    $$("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));

    if (view === "queue") {
      if (!queue.length) feed.append(el("p", { class: "empty", text: "Queue is empty. ✶" }));
      queue.forEach((e) => feed.append(reviewCard(e)));
    } else {
      const list = publishedList();
      if (!list.length) feed.append(el("p", { class: "empty", text: "Nothing published yet." }));
      list.forEach((r) => feed.append(publishedCard(r)));
    }
  }

  /* ───────── intake + export ───────── */
  function fileContents() {
    const list = publishedList().map(({ _preview, ...r }) => r);
    return `/*
 * PUBLISHED RESPONSES — only reviewed, approved entries go here.
 * Generated by admin.html on ${new Date().toLocaleString()}.
 */
window.PUBLISHED_RESPONSES = ${JSON.stringify(list, null, 2)};
`;
  }

  $("#paste-add").addEventListener("click", () => {
    const err = $("#paste-error");
    err.hidden = true;
    try {
      let entry = JSON.parse($("#paste-box").value.trim());
      if (typeof entry === "string") entry = JSON.parse(entry); // double-encoded
      if (!entry.id || !entry.response) throw new Error("missing fields");
      const queue = read(PENDING_KEY);
      if (queue.some((e) => e.id === entry.id) || publishedList().some((r) => r.id === entry.id.replace(/^s-/, "r-"))) {
        throw new Error("already added");
      }
      write(PENDING_KEY, queue.concat(entry));
      $("#paste-box").value = "";
      view = "queue";
      render();
    } catch (e) {
      err.textContent = e.message === "already added" ? "That submission is already in the queue or published." : "That doesn’t look like a submission entry. Paste the whole “entry” value.";
      err.hidden = false;
    }
  });

  $("#download").addEventListener("click", () => {
    const blob = new Blob([fileContents()], { type: "text/javascript" });
    const a = el("a", { href: URL.createObjectURL(blob), download: "responses.js" });
    document.body.append(a);
    a.click();
    a.remove();
    $("#export-status").textContent = "Downloaded. Replace data/responses.js with it.";
  });

  $("#copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(fileContents());
      $("#export-status").textContent = "Copied to clipboard.";
    } catch {
      $("#export-status").textContent = "Couldn’t copy — use Download instead.";
    }
  });

  $$("[data-view]").forEach((b) => b.addEventListener("click", () => { view = b.dataset.view; render(); }));

  render();
})();
