(() => {
  const list = document.querySelector("[data-posts-list]");
  if (!list) return;
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  let user = null;
  try { user = JSON.parse(localStorage.getItem("cu-auth-user") || "null"); } catch {}
  if (!user?.email) {
    try {
      const entry = document.cookie.split("; ").find((item) => item.startsWith("antivergil-auth="));
      user = entry ? JSON.parse(decodeURIComponent(entry.slice("antivergil-auth=".length))) : null;
      if (user?.email) localStorage.setItem("cu-auth-user", JSON.stringify(user));
    } catch {}
  }
  // Same test as the login page (an email): asking for more here sent a signed-in user without an
  // account id back and forth between /posts/ and /login/ forever.
  if (!user?.email) {
    try { sessionStorage.setItem("antivergil-next", "/posts/"); } catch {}
    location.replace("/login/");
    return;
  }

  let activity = [];
  let filter = "all";
  let query = "";
  let pendingDelete = "";
  let toastTimer = 0;

  const timeLabel = (value) => {
    const date = new Date(value || 0);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  function showToast(message) {
    const toast = document.querySelector("[data-posts-toast]");
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 2600);
  }

  function normalizeActivity(result) {
    const seen = new Set();
    const items = [];
    const add = (item) => {
      const key = `${item.kind}:${item.id}`;
      if (!item.id || seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };
    for (const item of Array.isArray(result?.activity) ? result.activity : []) {
      add({
        kind: item.kind === "reply" ? "reply" : "post",
        id: String(item.id || ""),
        postId: String(item.postId || ""),
        title: String(item.title || "Plaza discussion"),
        excerpt: String(item.excerpt || ""),
        createdAt: item.createdAt || "",
      });
    }
    for (const post of Array.isArray(result?.posts) ? result.posts : []) {
      if (!post?.canDelete) continue;
      add({
        kind: "post",
        id: String(post.id || ""),
        postId: String(post.id || ""),
        title: String(post.title || "Plaza discussion"),
        excerpt: String(post.body || ""),
        createdAt: post.createdAt || "",
      });
    }
    const postTitles = new Map((Array.isArray(result?.posts) ? result.posts : [])
      .map((post) => [String(post?.id || ""), String(post?.title || "Plaza discussion")]));
    for (const comment of Array.isArray(result?.comments) ? result.comments : []) {
      if (!comment?.canDelete) continue;
      add({
        kind: "reply",
        id: String(comment.id || ""),
        postId: String(comment.postId || ""),
        title: postTitles.get(String(comment.postId || "")) || "Plaza discussion",
        excerpt: String(comment.body || ""),
        createdAt: comment.createdAt || "",
      });
    }
    return items.sort((left, right) => Date.parse(right.createdAt || 0) - Date.parse(left.createdAt || 0));
  }

  function filteredItems() {
    const normalized = query.trim().toLowerCase();
    return activity.filter((item) =>
      (filter === "all" || item.kind === filter)
      && (!normalized || `${item.title} ${item.excerpt}`.toLowerCase().includes(normalized)));
  }

  function render() {
    const visible = filteredItems();
    const posts = activity.filter((item) => item.kind === "post").length;
    const replies = activity.filter((item) => item.kind === "reply").length;
    document.querySelector("[data-posts-count]").textContent = posts.toLocaleString();
    document.querySelector("[data-replies-count]").textContent = replies.toLocaleString();
    document.querySelectorAll("[data-posts-filter]").forEach((button) => {
      const active = button.dataset.postsFilter === filter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    if (!visible.length) {
      list.innerHTML = `<div class="posts-empty"><b>${activity.length ? "No matching activity." : "Nothing published yet."}</b><span>${activity.length ? "Try another search or filter." : "Start a discussion in Plaza and it will appear here."}</span></div>`;
      return;
    }
    list.innerHTML = visible.map((item) => {
      const href = `/plaza/#post-${encodeURIComponent(item.postId || item.id)}`;
      const confirming = pendingDelete === `${item.kind}:${item.id}`;
      return `<article class="posts-item" data-activity-key="${esc(item.kind)}:${esc(item.id)}">
        <span class="posts-kind">${item.kind === "post" ? "Post" : "Reply"}</span>
        <div class="posts-copy">
          <a href="${href}">${esc(item.title)}</a>
          <p>${esc(item.excerpt || "No preview text.")}</p>
          <div class="posts-meta"><span>${item.kind === "post" ? "Published" : "Replied"}</span><span>${esc(timeLabel(item.createdAt))}</span></div>
        </div>
        <div class="posts-actions">
          <a href="${href}">Open</a>
          ${confirming
            ? `<div class="posts-confirm"><span>Delete permanently?</span><button type="button" data-posts-cancel-delete>Cancel</button><button type="button" class="is-danger" data-posts-confirm-delete="${esc(item.kind)}" data-id="${esc(item.id)}" data-post-id="${esc(item.postId)}">Delete</button></div>`
            : `<button type="button" data-posts-delete="${esc(item.kind)}" data-id="${esc(item.id)}" data-post-id="${esc(item.postId)}">Delete</button>`}
        </div>
      </article>`;
    }).join("");
  }

  async function load() {
    list.innerHTML = '<div class="posts-loading"><i></i><i></i><i></i><span>Loading your Plaza activity…</span></div>';
    try {
      if (!window.AntivergilScheduleCloud?.plaza) throw new Error("Plaza is temporarily unavailable.");
      const result = await window.AntivergilScheduleCloud.plaza(user);
      activity = normalizeActivity(result);
      render();
    } catch (error) {
      list.innerHTML = `<div class="posts-empty"><b>Your activity could not be loaded.</b><span>${esc(error?.message || "Please try again in a moment.")}</span></div>`;
    }
  }

  async function deleteItem(kind, id, postId) {
    const key = `${kind}:${id}`;
    try {
      await window.AntivergilScheduleCloud.plaza(user, kind === "post"
        ? { action: "post-delete", postId: id || postId }
        : { action: "comment-delete", commentId: id });
      activity = activity.filter((item) => `${item.kind}:${item.id}` !== key
        && !(kind === "post" && item.postId === (id || postId)));
      pendingDelete = "";
      render();
      showToast(kind === "post" ? "Post deleted." : "Reply deleted.");
    } catch (error) {
      pendingDelete = "";
      render();
      showToast(error?.message || "The item could not be deleted.");
    }
  }

  list.addEventListener("click", (event) => {
    const deleteButton = event.target.closest("[data-posts-delete]");
    if (deleteButton) {
      pendingDelete = `${deleteButton.dataset.postsDelete}:${deleteButton.dataset.id}`;
      render();
      return;
    }
    if (event.target.closest("[data-posts-cancel-delete]")) {
      pendingDelete = "";
      render();
      return;
    }
    const confirmButton = event.target.closest("[data-posts-confirm-delete]");
    if (confirmButton) {
      confirmButton.disabled = true;
      deleteItem(confirmButton.dataset.postsConfirmDelete, confirmButton.dataset.id, confirmButton.dataset.postId);
    }
  });

  document.querySelectorAll("[data-posts-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      filter = button.dataset.postsFilter || "all";
      pendingDelete = "";
      render();
    });
  });
  document.querySelector("[data-posts-search]")?.addEventListener("input", (event) => {
    query = event.target.value;
    pendingDelete = "";
    render();
  });

  load();
})();
