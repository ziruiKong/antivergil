(() => {
  const find = (id) => document.getElementById(id);
  const panel = find("community-chat-root");
  const street = find("campus-street-map");
  const baseButton = find("campus-base-switch");
  const locate = find("campus-locate");
  const share = find("campus-share-location");
  const locationStatus = find("campus-location-status");
  const RELEASE_BROADCAST_MESSAGE = "Antivergil 1.0 is here. Read the Community article for features and known issues.";
  const text = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  const center = [40.8077, -73.9621];
  let user, term, social, activeFriend, request, streetLoad, map, markers;
  let pendingMessages = [];
  let communityTab = 'chats';
  let communityPane = 'announcement';
  let stickToMessagesBottom = true;
  const readRequests = new Set();
  let watch, own, locationRefreshPending = false, sharing = false, locationWrites = Promise.resolve(), lastSent = 0, sentLocation = false;

  async function call(body) {
    return window.AntivergilScheduleCloud.social(user, body);
  }

  function releaseArticleMarkup(announcements) {
    const notices = announcements.length ? `<section class="community-article-notices"><h2>Community updates</h2>${announcements.map(entry => `<article><time>${text(entry.createdAt ? new Date(entry.createdAt).toLocaleString("en-US", {dateStyle:"medium",timeStyle:"short"}) : "")}</time><p>${text(entry.body)}</p></article>`).join("")}</section>` : "";
    return `<article class="community-release-article"><header class="community-article-header"><div class="community-article-meta">ANTIVERGIL · VERSION 1.0</div><h1>A clearer way to plan your semester</h1><p class="community-article-dek">Explore courses, build your schedule, and make plans with classmates—all in one place.</p><div class="community-article-byline">November 29, 2026 · Antivergil Team</div><figure class="community-article-hero"><img src="/assets/antivergil-1-dusk.png" alt="Antivergil 1.0 logo against a dusk sky"></figure></header><div class="community-article-body"><p class="community-article-lead">Choosing classes means balancing more than a list of course names. You need to understand what a class covers, whether you are eligible to register, how it fits your week, and where it meets. Antivergil brings those pieces together so you can make a more informed plan.</p><h2>Find the courses that matter to you</h2><p>Browse lets you search by course, department, or instructor and compare sections. Each course card brings together meeting days, time, instructor, credits, and available seats. Open a course to read its description, prerequisites, location, and other details. Course details also provide shared materials, history, and reviews where available.</p><h2>Understand registration restrictions</h2><p>Some sections are limited to particular schools, degree programs, or majors. Antivergil compares available restriction information with your academic profile and highlights courses that may not match. Restrictions can be nuanced and the available data is incomplete. Confirm the current rules in Vergil or with the department before registering.</p><h2>Build a schedule around your week</h2><p>Add sections to your schedule to see courses together and identify overlapping meeting times. Use the calendar view to understand your week and connect your account to synchronize your schedule when available. Adding a course here does not register you for it; complete registration through the university’s official system.</p><h2>Plan together in Community</h2><p>Connect with classmates using a friend code and start a conversation. Send messages, images, files, and course schedules. A recipient can add courses from a shared schedule to their own plan, making it easier to compare options and coordinate classes.</p><h2>See your courses on campus</h2><p>The campus map places scheduled classes alongside buildings and streets, helping you understand where classes meet and how your day is distributed across campus. Locations are intended to help with orientation and may not reflect every entrance or route.</p><h2>What we are still improving</h2><p>Version 1.0 is an early release. Program-level eligibility information, including restrictions affecting STAT and other graduate courses, is still being refined and can produce missing or incorrect warnings. Seat counts may lag behind university systems, and calendar synchronization depends on the connected account. For registration decisions, use the latest information from Vergil and your department.</p>${notices}<footer class="community-article-footer">Antivergil · Version 1.0</footer></div></article>`;
  }

  function renderFriends(message = "") {
    if (!panel || !user) return;
    const socialReady = Boolean(social);
    const needsGoogle = !user.sub;
    const visibleFriends = (social?.friends || []).filter((friend) => !friend.official);
    const incoming = visibleFriends.filter((friend) => !friend.accepted && !friend.outgoing);
    const outgoing = visibleFriends.filter((friend) => !friend.accepted && friend.outgoing);
    const accepted = visibleFriends.filter((friend) => friend.accepted);
    if (!accepted.some((friend) => friend.code === activeFriend)) activeFriend = accepted[0]?.code;
    const selected = accepted.find((friend) => friend.code === activeFriend);
    const announcements = (social?.messages || []).filter((entry) => entry.official && entry.attachment?.kind === "ad" && entry.body)
      .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
    const announcementEntry = `<button type="button" class="community-announcement-entry ${communityPane === "announcement" ? "is-active" : ""}" data-open-announcement aria-label="Read the Antivergil 1.0 community announcement"><span class="community-bulletin-icon" aria-hidden="true"><img src="/assets/favicon.png" alt=""></span><span class="community-announcement-copy"><b>Antivergil 1.0</b></span><span class="community-bulletin-tag" aria-label="Pinned" role="img"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 3 6 0-1 5 3 3v2H7v-2l3-3-1-5ZM12 13v8"/></svg></span></button>`;
    const incomingRows = incoming.map((friend) => `<li class="community-friend-row is-incoming">
      <span class="community-friend-avatar">${text(friend.name.trim().charAt(0).toUpperCase())}</span>
      <div class="community-friend-identity"><b>${text(friend.name)}</b><span>Wants to connect</span></div>
      <div class="community-friend-row-actions"><button data-friend-action="accept" data-code="${text(friend.code)}">Accept</button>
      <button data-friend-action="remove" data-code="${text(friend.code)}">Decline</button></div></li>`).join("");
    const outgoingRows = outgoing.map((friend) => `<li class="community-friend-row">
      <span class="community-friend-avatar">${text(friend.name.trim().charAt(0).toUpperCase())}</span>
      <div class="community-friend-identity"><b>${text(friend.name)}</b><span>Request sent</span></div>
      <div class="community-friend-row-actions"><button data-friend-action="remove" data-code="${text(friend.code)}">Cancel</button></div></li>`).join("");
    const acceptedRows = accepted.map((friend) => `<li class="community-friend-row">
      <span class="community-friend-avatar">${text(friend.name.trim().charAt(0).toUpperCase())}</span>
      <div class="community-friend-identity"><b>${text(friend.name)}</b><span>Friend</span></div>
      <div class="community-friend-row-actions"><button data-friend-action="open" data-code="${text(friend.code)}">Message</button>
      <button data-friend-action="remove" data-code="${text(friend.code)}">Remove</button></div></li>`).join("");
    const messages = (social?.messages || []).filter((entry) => entry.code === activeFriend && !entry.official);
    const conversations = accepted.map((friend) => {
      const last = (social?.messages || []).filter((entry) => entry.code === friend.code && !entry.official).at(-1);
      const unread = Math.max(0, Number(friend.unread) || 0);
      const preview = last?.attachment?.kind === "schedule"
        ? `${scheduleTermLabel(last.attachment.term)} schedule · ${last.attachment.sections?.length || 0} courses`
        : last?.body || "Start a conversation";
      return `<button type="button" class="community-conversation ${friend.code === activeFriend && communityPane !== "announcement" ? "is-active" : ""} ${unread ? "has-unread" : ""}" data-name="${text(friend.name.toLowerCase())}" data-friend-action="open" data-code="${text(friend.code)}"><span class="community-avatar" aria-hidden="true">${text(friend.name.trim().charAt(0).toUpperCase())}</span><span class="community-conversation-copy"><b>${text(friend.name)}</b><small>${text(preview)}</small></span>${unread ? `<span class="community-unread-count" aria-label="${unread} unread ${unread === 1 ? "message" : "messages"}">${unread > 99 ? "99+" : unread}</span>` : ""}${last ? `<time class="community-list-time">${text(new Date(last.createdAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))}</time>` : ''}</button>`;
    }).join("");
    const normalComposer = `<form id="community-message-form" class="community-compose"><details class="attachment-menu"><summary aria-label="Add attachment">＋</summary><div><label>File or photo<input type="file" data-upload hidden></label><button type="button" data-share-term>Share schedule</button></div></details><label class="community-sr-only" for="community-message-input">Message</label><textarea id="community-message-input" name="body" maxlength="2000" required></textarea><button type="submit" aria-label="Send message" title="Send (Enter)"><svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button></form>`;
    const broadcastButton = social?.officialAdmin ? `<button type="button" class="community-broadcast-open" data-broadcast-open aria-label="Publish an announcement" title="Publish an announcement"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v2a2 2 0 0 0 2 2h2l10 5V4L7 9H5a2 2 0 0 0-2 2Z"/><path d="m7 15 2 5h3l-2-6M20 9l2-2m-2 8 2 2"/></svg></button>` : "";
    const broadcastDialog = social?.officialAdmin ? `<dialog class="community-broadcast-dialog" aria-labelledby="community-broadcast-title"><form id="community-broadcast-form" class="community-broadcast-compose"><header><span class="community-broadcast-mark" aria-hidden="true">A</span><div><b id="community-broadcast-title">Broadcast to Community</b><span>Send an announcement to all connected Community accounts.</span></div></header><label class="community-sr-only" for="community-broadcast-input">Announcement</label><textarea id="community-broadcast-input" name="body" maxlength="2000" required>${text(RELEASE_BROADCAST_MESSAGE)}</textarea><footer><span data-broadcast-count>${RELEASE_BROADCAST_MESSAGE.length} / 2000</span><div><button type="button" data-broadcast-close>Cancel</button><button type="submit">Publish</button></div></footer></form></dialog>` : "";
    const articleOpen = communityPane === "announcement" || !selected;
    const composer = selected && !articleOpen ? normalComposer : "";
    const chat = articleOpen ? releaseArticleMarkup(announcements, selected) : `<header class="community-chat-head"><div><b>${text(selected.name)}</b></div></header>
      <div class="community-messages" aria-live="polite">${messages.length ? messages.map((entry) => `<div class="community-message ${entry.mine ? "is-mine" : ""} ${entry.official ? "is-official" : ""} ${entry.pending ? "is-pending" : ""} ${entry.attachment?.kind === "schedule" ? "has-schedule" : entry.attachment?.kind === "file" ? `has-file ${String(entry.attachment.mime || "").startsWith("image/") ? "has-image" : ""}` : entry.attachment?.kind === "ad" ? "has-ad" : ""}">${messageContent(entry)}<div class="community-message-meta"><time datetime="${text(entry.createdAt)}">${text(new Date(entry.createdAt).toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}))}</time>${entry.mine ? `<span class="community-read-state ${entry.pending ? "is-sending" : entry.readAt ? "is-read" : "is-delivered"}">${entry.pending ? "Sending" : entry.readAt ? "Read" : "Delivered"}</span>` : ""}</div></div>`).join("") : '<p class="community-chat-empty">Say hello to start your conversation.</p>'}</div>
      ${composer}`;
    const connectCard = `<a class="campus-friend-connect" href="/login/?next=%2Faccount%2F">${needsGoogle ? "Connect Google to add friends" : "Reconnect Google to sync friends"} <span aria-hidden="true">↗</span></a>`;
    const friendTools = socialReady
      ? `<section class="campus-friend-code"><div><span>Your invite code</span><code>${text(social.code)}</code></div><button type="button" data-copy-friend-code>Copy</button></section>
          <form id="campus-friend-invite" class="campus-friend-invite">
            <div class="community-friend-form-copy"><h4>Add a friend</h4><p>Enter their 12-character invite code.</p></div>
            <div class="campus-friend-invite-row"><label class="community-sr-only" for="campus-friend-code">Friend code</label><input id="campus-friend-code" name="code" required pattern="[A-Za-z0-9_\\-]{12}" maxlength="12" placeholder="Friend code"><button type="submit">Send request</button></div>
          </form>`
      : `<section class="campus-friend-code community-connect-card"><div><span>Add a friend</span><p>${text(message || (needsGoogle ? "Connect Google to create an invite code and manage friends." : "Sign in again to sync friends."))}</p></div>${connectCard}</section>`;
    panel.innerHTML = `<div class="community-tabs" hidden></div>
      <div id="community-panel-chats" ${communityTab === 'chats' ? '' : 'hidden'}><div class="community-layout"><aside class="community-sidebar"><header class="community-list-heading"><div class="community-search"><label class="community-sr-only" for="community-search-input">Search conversations</label><input id="community-search-input" type="search" placeholder="Search"></div><div class="community-heading-actions">${broadcastButton}<button type="button" class="community-add" data-community-tab="friends" aria-label="Add a friend" title="Add a friend">＋</button></div></header><div class="community-conversations">${announcementEntry}${conversations || '<p class="community-chat-empty">No conversations yet.</p>'}</div></aside><section class="community-chat ${articleOpen ? "is-article" : ""}" aria-label="${articleOpen ? "Community announcement" : "Conversation"}">${chat}</section></div></div>
      <p id="campus-friend-status" class="campus-friend-status ${message ? "has-update" : ""}" role="status" aria-live="polite">${text(message)}</p>
      ${broadcastDialog}
      <section id="community-panel-friends" class="community-friend-settings" ${communityTab === 'friends' ? '' : 'hidden'}>
        <header class="community-friends-heading">
          <button type="button" class="community-back-to-chats" data-community-tab="chats" aria-label="Back to chats">←</button>
          <div><span class="community-friends-kicker">Community</span><h3>Friends</h3><p>Connect with classmates and manage invitations.</p></div>
        </header>
        <div class="community-friends-tools">${friendTools}</div>
        <section class="campus-friend-group" aria-labelledby="campus-incoming-heading">
          <div class="campus-friend-group-head"><div><h3 id="campus-incoming-heading">Incoming requests</h3><p>People waiting to connect with you.</p></div>
            <span class="campus-friend-request-count ${incoming.length ? "has-requests" : ""}">${incoming.length || "0"}</span></div>
          ${incoming.length ? `<ul class="campus-friend-list">${incomingRows}</ul>` : '<p class="community-friend-empty">No new requests.</p>'}
        </section>
        ${outgoing.length ? `<section class="campus-friend-group" aria-labelledby="campus-outgoing-heading">
          <div class="campus-friend-group-head"><div><h3 id="campus-outgoing-heading">Sent requests</h3><p>Waiting for a response.</p></div><span class="campus-friend-request-count">${outgoing.length}</span></div>
          <ul class="campus-friend-list">${outgoingRows}</ul></section>` : ""}
        ${accepted.length ? `<section class="campus-friend-group" aria-labelledby="campus-accepted-heading">
          <div class="campus-friend-group-head"><div><h3 id="campus-accepted-heading">Your friends</h3><p>Your accepted Community connections.</p></div><span class="campus-friend-request-count">${accepted.length}</span></div>
          <ul class="campus-friend-list">${acceptedRows}</ul></section>` : ""}
      </section>
      <div id="community-toast" class="community-toast" role="status" aria-live="polite" hidden></div>`;
    const scroller = panel.querySelector(".community-messages");
    if (scroller) {
      stickToMessagesBottom = true;
      scroller.addEventListener("scroll", () => {
        stickToMessagesBottom =
          scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
      }, { passive: true });
      scroller.scrollTop = scroller.scrollHeight;
    }
    hydrateMediaAttachments();
    if (selected) markConversationRead(selected.code);
    if (messages.length) queueScheduleCatalogLoads(messages);
  }

  const OXFORD_DATA_VERSION = "20261127-oxford-1";
  const scheduleCatalogCache = new Map();
  const scheduleCatalogLoading = new Map();
  const scheduleCatalogFailures = new Set();
  const weekdayShort = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  function scheduleTermLabel(term) {
    const raw = String(term || "");
    const match = raw.replace(/^oxford:/, "").match(/^(\d{4})-(Spring|Summer|Fall|Winter)$/);
    return match ? `${match[2]} ${match[1]}` : String(term || "Course");
  }

  function scheduleCatalog(term) {
    if (scheduleCatalogCache.has(term)) return scheduleCatalogCache.get(term);
    const isOxford = /^oxford:/i.test(term);
    const plainTerm = String(term || "").replace(/^oxford:/i, "");
    const globalName = `${isOxford ? "OXFORD_" : ""}COURSES_${plainTerm.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
    const sources = isOxford
      ? [window[globalName]]
      : [window[globalName], window.COURSES_2027_SPRING, window.COURSES_2026_FALL, window.COURSES_2026_SPRING];
    const catalog = new Map();
    const key = (classId, code) => `${String(classId)}:${String(code || "").trim().toUpperCase().replace(/\s+/g, " ")}`;
    for (const course of sources.flatMap((source) => Array.isArray(source) ? source : [])) {
      if (!course?.classId) continue;
      catalog.set(key(course.classId, course.code), course);
    }
    if (sources.some((source) => Array.isArray(source))) scheduleCatalogCache.set(term, catalog);
    return catalog;
  }

  function loadScheduleCatalog(term) {
    if (!/^oxford:/i.test(term) || scheduleCatalogCache.has(term) || scheduleCatalogFailures.has(term)) return Promise.resolve(false);
    if (scheduleCatalogLoading.has(term)) return scheduleCatalogLoading.get(term);
    const plainTerm = String(term).replace(/^oxford:/i, "");
    const globalName = `OXFORD_COURSES_${plainTerm.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
    if (Array.isArray(window[globalName])) return Promise.resolve(false);
    const loading = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = `/data/oxford/courses-${plainTerm}.js?v=${OXFORD_DATA_VERSION}`;
      script.onload = () => {
        if (Array.isArray(window[globalName])) scheduleCatalogCache.delete(term);
        scheduleCatalogLoading.delete(term);
        resolve(true);
      };
      script.onerror = () => {
        scheduleCatalogFailures.add(term);
        scheduleCatalogLoading.delete(term);
        resolve(false);
      };
      document.head.append(script);
    });
    scheduleCatalogLoading.set(term, loading);
    return loading;
  }

  function queueScheduleCatalogLoads(messages) {
    const terms = [...new Set(messages
      .filter((entry) => entry.attachment?.kind === "schedule" && /^oxford:/i.test(entry.attachment.term || ""))
      .map((entry) => entry.attachment.term))];
    for (const scheduleTerm of terms) {
      if (scheduleCatalogCache.has(scheduleTerm) || scheduleCatalogFailures.has(scheduleTerm)) continue;
      loadScheduleCatalog(scheduleTerm).then((loaded) => {
        if (loaded && user && social) renderFriends();
      });
    }
  }

  function formatScheduleTime(section) {
    const minutes = (value) => {
      if (!Number.isFinite(value)) return "";
      const hour = Math.floor(value / 60);
      const minute = value % 60;
      const ampm = hour < 12 ? "am" : "pm";
      return `${hour % 12 || 12}:${String(minute).padStart(2, "0")}${ampm}`;
    };
    const start = section.startLabel || minutes(section.start);
    const end = section.endLabel || minutes(section.end);
    return start && end ? `${start}–${end}` : "Time TBA";
  }

  function scheduleRows(item) {
    const catalog = scheduleCatalog(item.term);
    return (Array.isArray(item.sections) ? item.sections : []).map((section) => {
      const classId = String(section.classId || "");
      const normalizedCode = String(section.code || "").trim().toUpperCase().replace(/\s+/g, " ");
      const course = catalog.get(`${classId}:${normalizedCode}`) || null;
      const days = (course?.days || section.days || [])
        .map((day) => weekdayShort[Number(day) - 1])
        .filter(Boolean);
      return {
        source: section,
        course,
        code: course?.code || section.code || "Course",
        title: course?.title || section.title || "",
        section: classId.split("-").pop() || section.callNumber || "—",
        instructor: course?.instructor || section.instructor || "",
        meeting: days.length ? `${days.join(" ")} · ${formatScheduleTime(course || section)}` : "Time TBA",
      };
    });
  }

  function scheduleAttachment(entry) {
    const item = entry.attachment;
    const rows = scheduleRows(item);
    const count = rows.length;
    const table = count ? `<div class="community-schedule-table-wrap"><table>
      <thead><tr><th>Course</th><th class="community-schedule-section-col">Section</th><th>Meeting</th></tr></thead>
      <tbody>${rows.map((row) => `<tr>
        <td><b>${text(row.code)}</b>${row.title ? `<span>${text(row.title)}</span>` : ""}</td>
        <td class="community-schedule-section-col"><b>${text(row.section)}</b>${row.instructor ? `<span>${text(row.instructor)}</span>` : ""}</td>
        <td>${text(row.meeting)}</td>
      </tr>`).join("")}</tbody>
    </table></div>` : '<p class="community-schedule-empty">No courses in this schedule.</p>';
    return `<section class="community-schedule-card" aria-label="${text(scheduleTermLabel(item.term))} course schedule">
      <header><div><b>${text(scheduleTermLabel(item.term))} schedule</b><span>${count} ${count === 1 ? "course" : "courses"}</span></div><span class="community-schedule-mark">SCHEDULE</span></header>
      ${table}
      <button type="button" data-attachment="${text(entry.id)}" data-schedule-count="${count}">Add ${count} ${count === 1 ? "course" : "courses"} to my calendar</button>
    </section>`;
  }

  function fileDetails(item, entry) {
    const name = String(item.name || entry.body || "File").trim();
    const mime = String(item.mime || "").toLowerCase();
    const fromName = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
    const extension = fromName || mime.split("/").pop() || "file";
    const kind = extension === "pdf" ? "pdf"
      : ["doc", "docx", "rtf", "pages"].includes(extension) ? "document"
        : ["xls", "xlsx", "csv", "numbers"].includes(extension) ? "spreadsheet"
          : ["ppt", "pptx", "key"].includes(extension) ? "presentation"
            : ["zip", "rar", "7z", "tar", "gz"].includes(extension) ? "archive"
              : mime.startsWith("image/") ? "image"
                : ["txt", "md", "json", "js", "ts", "html", "css"].includes(extension) ? "text"
                  : "file";
    const label = {
      pdf: "PDF document",
      document: "Document",
      spreadsheet: "Spreadsheet",
      presentation: "Presentation",
      archive: "Archive",
      image: "Image",
      text: "Text file",
      file: "File",
    }[kind];
    return { name, extension: extension.slice(0, 6).toUpperCase(), kind, label, isImage: mime.startsWith("image/") };
  }

  function fileAttachment(entry) {
    const item = entry.attachment;
    const file = fileDetails(item, entry);
    if (file.isImage) {
      return `<article class="community-image-message" data-download-attachment="${text(entry.id)}" role="button" tabindex="0" aria-label="Download ${text(file.name)}" title="Click to download ${text(file.name)}">
        <div class="community-image-preview" data-image-attachment="${text(entry.id)}"><span>Loading image…</span></div>
      </article>`;
    }
    return `<article class="community-file-card" data-file-kind="${file.kind}" data-download-attachment="${text(entry.id)}" role="button" tabindex="0" aria-label="Download ${text(file.name)}" title="Click to download ${text(file.name)}">
      <div class="community-file-info">
        <span class="community-file-icon" aria-hidden="true">${text(file.extension)}</span>
        <div class="community-file-copy"><b>${text(file.name)}</b><span>${text(file.label)}</span></div>
      </div>
    </article>`;
  }

  function officialAd(entry) {
    return `<article class="community-ad-card">
      <header><span class="community-official-mark" aria-hidden="true"><img src="/assets/favicon.png" alt=""></span><b>ANTIVERGIL Official</b><span class="community-official-badge">Official</span></header>
      <p>${text(entry.body)}</p>
    </article>`;
  }

  function messageContent(entry) {
    if (entry.attachment?.kind === "ad") return officialAd(entry);
    if (entry.attachment?.kind === "schedule") return scheduleAttachment(entry);
    if (entry.attachment?.kind === "file") return fileAttachment(entry);
    return `<p>${text(entry.body)}</p>`;
  }

  let attachmentObserver;
  async function loadCommunityImage(slot) {
    if (slot.dataset.loading === "true") return;
    slot.dataset.loading = "true";
    const scroller = slot.closest(".community-messages");
    const messages = scroller ? [...scroller.querySelectorAll(".community-message")] : [];
    const messageIndex = scroller ? messages.indexOf(slot.closest(".community-message")) : -1;
    const followBottom = scroller && (stickToMessagesBottom || messageIndex >= messages.length - 3);
    const entry = social?.messages?.find((message) => String(message.id) === slot.dataset.imageAttachment);
    try {
      const { data } = await window.AntivergilScheduleCloud.attachment(user, slot.dataset.imageAttachment);
      const blob = new Blob(
        [Uint8Array.from(atob(data), (character) => character.charCodeAt(0))],
        { type: entry?.attachment?.mime || "image/jpeg" },
      );
      const url = URL.createObjectURL(blob);
      const image = new Image();
      image.alt = entry?.attachment?.name || entry?.body || "Shared image";
      image.loading = "lazy";
      image.decoding = "async";
      image.onload = () => {
        URL.revokeObjectURL(url);
        if (followBottom) {
          requestAnimationFrame(() => {
            scroller.scrollTop = scroller.scrollHeight;
          });
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        slot.innerHTML = "<span>Preview unavailable</span>";
      };
      image.src = url;
      slot.replaceChildren(image);
    } catch {
      slot.innerHTML = "<span>Preview unavailable</span>";
    }
    slot.dataset.loading = "false";
  }

  function hydrateMediaAttachments() {
    attachmentObserver?.disconnect();
    const slots = [...(panel?.querySelectorAll("[data-image-attachment]") || [])];
    if (!slots.length) return;
    if (!("IntersectionObserver" in window)) {
      slots.forEach(loadCommunityImage);
      return;
    }
    attachmentObserver = new IntersectionObserver((entries, observer) => {
      for (const item of entries) {
        if (!item.isIntersecting) continue;
        observer.unobserve(item.target);
        loadCommunityImage(item.target);
      }
    }, { root: panel.querySelector(".community-messages"), rootMargin: "240px 0px" });
    slots.forEach((slot) => attachmentObserver.observe(slot));
  }

  async function attachmentAction(work) {
    try { await work(); }
    catch (error) {
      const status = find("campus-friend-status");
      if (status) status.textContent = "";
      showCommunityToast(error.message, true);
    }
  }

  let communityToastTimer;
  function showCommunityToast(message, error = false) {
    const toast = find("community-toast");
    if (!toast || !message) return;
    clearTimeout(communityToastTimer);
    toast.textContent = message;
    toast.classList.toggle("is-error", error);
    toast.hidden = false;
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    communityToastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
      setTimeout(() => { toast.hidden = true; }, 180);
    }, 2800);
  }

  function markConversationRead(code) {
    const friend = social?.friends?.find((entry) => entry.code === code);
    if (!friend) return;
    const unread = Math.max(0, Number(friend.unread) || 0);
    const unreadMessages = (social.messages || []).some((message) =>
      message.code === code && !message.mine && !message.readAt);
    if (!unread && !unreadMessages) return;
    friend.unread = 0;
    const readAt = new Date().toISOString();
    for (const message of social.messages || []) {
      if (message.code === code && !message.mine && !message.readAt) message.readAt = readAt;
    }
    const row = [...(panel?.querySelectorAll(".community-conversation") || [])]
      .find((item) => item.dataset.code === code);
    row?.classList.remove("has-unread");
    row?.querySelector(".community-unread-count")?.remove();
    if (readRequests.has(code)) return;
    readRequests.add(code);
    call({ action: "read", code })
      .catch(() => {})
      .finally(() => readRequests.delete(code));
  }

  panel?.addEventListener("change", event => {
    if (!event.target.matches("[data-upload]")) return;
    const file = event.target.files[0], code = activeFriend;
    if (!file) return;
    attachmentAction(async () => {
      if (!file.size || file.size > 2097152) throw new Error("Choose a nonempty file up to 2 MB.");
      const reader = new FileReader();
      const encoded = await new Promise((resolve,reject) => {
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
      await call({action:"file",code,name:file.name,mime:file.type,data:encoded});
      if (request) await request;
      await refresh();
    });
  });
  panel?.addEventListener("click", event => {
    const target = event.target.closest("[data-download-attachment]");
    if (!target) return;
    attachmentAction(async () => {
      target.setAttribute("aria-busy", "true");
      try {
        const entry = social.messages.find((message) => String(message.id) === target.dataset.downloadAttachment);
        if (!entry) throw new Error("Attachment unavailable.");
        const { data } = await window.AntivergilScheduleCloud.attachment(user, entry.id);
        const blob = new Blob(
          [Uint8Array.from(atob(data), (character) => character.charCodeAt(0))],
          { type: entry.attachment.mime || "application/octet-stream" },
        );
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = entry.attachment.name || entry.body || "attachment";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        showCommunityToast(`Downloading ${link.download}`);
      } finally {
        target.removeAttribute("aria-busy");
      }
    });
  });
  panel?.addEventListener("keydown", (event) => {
    const target = event.target.closest?.('[data-download-attachment][role="button"]');
    if (!target || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    target.click();
  });
  panel?.addEventListener("click", event => {
    const button = event.target.closest("[data-share-term],[data-attachment]");
    if (!button) return;
    attachmentAction(async () => {
      button.disabled = true;
      try {
        if (button.hasAttribute("data-share-term")) {
          const scheduleTerm = window.AntivergilSchool?.scheduleTerm?.() || term;
          await call({action:"schedule",code:activeFriend,term:scheduleTerm});
          if (request) await request;
          await refresh();
          return;
        }
        const entry = social.messages.find(m => String(m.id) === button.dataset.attachment);
        if (entry.attachment.kind === "schedule") {
          const rows = scheduleRows(entry.attachment);
          await window.importCommunitySchedule({
            term: entry.attachment.term,
            sections: rows.map((row) => row.course || row.source),
          });
          button.textContent = "Added to my calendar";
          button.classList.add("is-added");
          showCommunityToast(`${scheduleTermLabel(entry.attachment.term)} schedule added to your calendar.`);
          return;
        }
      } finally { button.disabled = false; }
    });
  });

  async function refresh() {
    if (!user?.sub || request) return request;
    const account = user.sub;
    request = call().then((response) => {
      if (user?.sub !== account) return;
      const previous = social;
      const acceptedByOther = previous?.friends.find((friend) => friend.outgoing && !friend.accepted
        && response.friends.some((next) => next.code === friend.code && next.accepted));
      const newIncoming = response.friends.filter((friend) => !friend.accepted && !friend.outgoing
        && !previous?.friends.some((old) => old.code === friend.code && !old.accepted && !old.outgoing));
      const responseMessages = response.messages || [];
      const matchedPending = new Set();
      for (const message of responseMessages) {
        const match = pendingMessages.find((pending) => !matchedPending.has(pending.id)
          && pending.userSub === account && pending.code === message.code
          && pending.body === message.body && Boolean(message.mine)
          && Math.abs(Date.parse(message.createdAt) - Date.parse(pending.createdAt)) < 10 * 60 * 1000);
        if (match) matchedPending.add(match.id);
      }
      pendingMessages = pendingMessages.filter((pending) => !matchedPending.has(pending.id));
      const visibleMessages = [
        ...responseMessages,
        ...pendingMessages.filter((pending) => pending.userSub === account),
      ];
      const changed = !previous || JSON.stringify([previous.code, previous.shares, previous.messages, previous.friends.map(({code, name, accepted, outgoing, unread}) => [code, name, accepted, outgoing, unread])])
        !== JSON.stringify([response.code, response.shares, response.messages, response.friends.map(({code, name, accepted, outgoing, unread}) => [code, name, accepted, outgoing, unread])]);
      social = { ...response, messages: visibleMessages };
      if (changed) {
        const draft = panel.querySelector('#community-message-input')?.value || '';
        const composing = document.activeElement === panel.querySelector('#community-message-input');
        const broadcastDraft = panel.querySelector('#community-broadcast-input')?.value;
        const broadcastOpen = Boolean(panel.querySelector('.community-broadcast-dialog')?.open);
        const message = acceptedByOther
          ? `${acceptedByOther.name} accepted your friend request. You are now friends.`
          : newIncoming.length === 1
            ? `${newIncoming[0].name} sent you a friend request.`
            : newIncoming.length > 1
              ? `You have ${newIncoming.length} new friend requests.`
              : "";
        renderFriends(message);
        if (panel.querySelector('#community-message-input')) panel.querySelector('#community-message-input').value = draft;
        if (composing) panel.querySelector('#community-message-input')?.focus();
        const broadcastInput = panel.querySelector('#community-broadcast-input');
        if (broadcastInput && broadcastDraft !== undefined) {
          broadcastInput.value = broadcastDraft;
          broadcastInput.form.querySelector('[data-broadcast-count]').textContent = `${broadcastDraft.length} / 2000`;
          broadcastInput.form.querySelector('[type="submit"]').disabled = !broadcastDraft.trim();
          if (broadcastOpen) panel.querySelector('.community-broadcast-dialog')?.showModal();
        }
      }
      share.hidden = false;
      renderPoints();
      document.dispatchEvent(new CustomEvent("antivergil-announcements-updated", {
        detail: { announcements: (social.messages || []).filter((entry) => entry.official && entry.attachment?.kind === "ad") },
      }));
      return social;
    }).catch((error) => {
      if (!social && user?.sub === account) renderFriends(error.message);
    }).finally(() => { request = null; });
    return request;
  }

  async function perform(action, code) {
    const friend = social?.friends.find((entry) => entry.code === code);
    const name = friend?.name || "your friend";
    try {
      await call({ action, code, term });
      if (request) await request;
      await refresh();
      const status = find("campus-friend-status");
      if (status) {
        status.textContent = action === "share" ? "" : ({
          share: "Courses shared.",
          invite: "Friend request sent. Waiting for a response.",
          accept: `You and ${name} are now friends.`,
          remove: friend?.accepted ? "Friend removed." : friend?.outgoing ? "Friend request canceled." : "Friend request declined.",
        })[action];
        status.classList.toggle("has-update", action !== "share");
        status.classList.remove("is-error");
      }
    } catch (error) {
      const status = find("campus-friend-status");
      if (status) {
        status.textContent = error.message;
        status.classList.remove("has-update");
        status.classList.add("is-error");
      }
    }
  }

  panel?.addEventListener("keydown", (event) => {
    const input = event.target;
    if (input.id !== "community-message-input" || event.key !== "Enter" ||
        event.shiftKey || event.ctrlKey || event.metaKey || event.altKey ||
        event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    const send = input.form.querySelector('button[type="submit"]');
    if (!event.repeat && input.value.trim() && !send.disabled) input.form.requestSubmit(send);
  });
  panel?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.id === "community-broadcast-form") {
      const form = event.target;
      const input = form.elements.body;
      const body = input.value.trim();
      if (!body) return;
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      call({ action: "broadcast", body }).then(async (result) => {
        input.value = "";
        panel.querySelector(".community-broadcast-dialog")?.close();
        await refresh();
        showCommunityToast(`Announcement published to ${result.delivered || 0} users.`);
      }).catch((error) => {
        showCommunityToast(error.message, true);
      }).finally(() => {
        const current = panel.querySelector("#community-broadcast-form [type='submit']");
        if (current) current.disabled = false;
      });
      return;
    }
    if (event.target.id === "community-message-form") {
      const form = event.target;
      const input = form.elements.body;
      const body = input.value.trim();
      if (!body || !activeFriend) return;
      const recipient = activeFriend;
      form.querySelector('[type="submit"]').disabled = true;
      const optimistic = {
        id: `pending-${crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`,
        userSub: user?.sub,
        code: recipient,
        mine: true,
        body,
        createdAt: new Date().toISOString(),
        pending: true,
      };
      pendingMessages.push(optimistic);
      social = { ...social, messages: [...(social.messages || []), optimistic] };
      input.value = '';
      renderFriends();
      panel.querySelector('#community-message-input')?.focus();
      call({action: 'message', code: recipient, body}).then(async () => {
        if (request) await request;
        await refresh();
      }).catch((error) => {
        pendingMessages = pendingMessages.filter((message) => message.id !== optimistic.id);
        if (social) social.messages = social.messages.filter((message) => message.id !== optimistic.id);
        renderFriends(error.message);
      }).finally(() => {
        const sendButton = panel.querySelector('#community-message-form [type="submit"]');
        if (sendButton) sendButton.disabled = false;
      });
      return;
    }
    if (event.target.matches("[data-campus-google-verify]")) {
      const code = new FormData(event.target).get("code").trim();
      document.dispatchEvent(new CustomEvent("campus-google-verification", { detail: { code } }));
      return;
    }
    if (event.target.id === "campus-friend-invite") {
      perform("invite", new FormData(event.target).get("code").trim());
    }
  });
  panel?.addEventListener('input', (event) => {
    if (event.target.id === "community-broadcast-input") {
      const form = event.target.form;
      form.querySelector("[data-broadcast-count]").textContent = `${event.target.value.length} / 2000`;
      form.querySelector('[type="submit"]').disabled = !event.target.value.trim();
      return;
    }
    if (event.target.id !== 'community-search-input') return;
    const query = event.target.value.trim().toLowerCase();
    panel.querySelectorAll('.community-conversation').forEach((row) => { row.hidden = !row.dataset.name.includes(query); });
  });
  panel?.addEventListener("click", (event) => {
    if (event.target.closest("[data-broadcast-open]")) {
      const dialog = panel.querySelector(".community-broadcast-dialog");
      if (dialog && typeof dialog.showModal === "function") {
        dialog.showModal();
        dialog.querySelector("textarea")?.focus();
      }
      return;
    }
    if (event.target.closest("[data-broadcast-close]")) {
      panel.querySelector(".community-broadcast-dialog")?.close();
      return;
    }
    if (event.target.closest("[data-open-announcement]")) {
      communityPane = "announcement";
      if (communityTab !== "chats") communityTab = "chats";
      renderFriends();
      return;
    }
    if (event.target.closest("[data-return-chat]")) {
      if (activeFriend) communityPane = "chat";
      renderFriends();
      return;
    }
    const tabButton = event.target.closest('[data-community-tab]');
    if (tabButton) {
      communityTab = tabButton.dataset.communityTab;
      renderFriends();
      panel.querySelector(`[data-community-tab="${communityTab}"]`)?.focus();
      return;
    }
    if (event.target.closest("[data-copy-friend-code]")) {
      const code = social?.code || "";
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code)
          .then(() => showCommunityToast("Invite code copied."))
          .catch(() => showCommunityToast("Could not copy the invite code.", true));
      } else {
        showCommunityToast("Copy is unavailable in this browser.", true);
      }
      return;
    }
    const button = event.target.closest("[data-friend-action]");
    if (!button) return;
    const { friendAction: action, code } = button.dataset;
    if (action === "open") {
      activeFriend = code;
      communityPane = "chat";
      if (communityTab === "friends") communityTab = "chats";
      renderFriends();
    } else {
      perform(action, code);
    }
  });

  function renderPoints() {
    const people = (social?.friends || []).filter((friend) => !friend.official && friend.accepted && Number.isFinite(friend.latitude) && Number.isFinite(friend.longitude) && Date.parse(friend.expiresAt) > Date.now());
    if (own) people.push(own);
    window.updateCampusLivePoints?.(people);
    if (!markers) return;
    markers.clearLayers();
    for (const point of people) {
      const coordinates = [point.latitude, point.longitude];
      const tooltip = document.createElement("span");
      tooltip.textContent = point.name;
      if (point.self && point.accuracy > 0) {
        L.circle(coordinates, { radius: point.accuracy, weight: 1, color: "#245d8e", fillOpacity: 0.09 }).addTo(markers);
      }
      L.circleMarker(coordinates, { radius: 7, color: "#fff", weight: 2,
        fillColor: point.self ? "#245d8e" : "#9b3151", fillOpacity: 1 }).bindTooltip(tooltip).addTo(markers);
    }
  }

  function loadStreetMap() {
    if (streetLoad) return streetLoad;
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
    css.crossOrigin = "anonymous";
    document.head.append(css);
    streetLoad = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
      script.crossOrigin = "anonymous";
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        css.remove();
        streetLoad = null;
        reject(new Error("Street map unavailable."));
      };
      document.head.append(script);
    }).then(() => {
      map = L.map(street, { zoomControl: false }).setView(center, 17);
      L.control.zoom({ position: "bottomleft" }).addTo(map);
      L.tileLayer(window.COLUMBIA_MAPS?.streetTiles || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      }).addTo(map);
      markers = L.layerGroup().addTo(map);
      renderPoints();
    });
    return streetLoad;
  }

  async function switchBase(showStreet) {
    street.hidden = !showStreet;
    baseButton.textContent = showStreet ? "Campus model" : "Street map";
    baseButton.setAttribute("aria-pressed", String(showStreet));
    if (!showStreet) return;
    try {
      await loadStreetMap();
      if (!street.hidden) map.invalidateSize();
    } catch (error) {
      switchBase(false);
      locationStatus.textContent = error.message;
    }
  }

  function sendLocation(point) {
    const account = user;
    if (!account?.sub) return;
    locationWrites = locationWrites.catch(() => {}).then(() =>
      window.AntivergilScheduleCloud.social(account, { action: "location", latitude: point?.latitude ?? null, longitude: point?.longitude ?? null })
    ).catch((error) => {
      if (sharing || !point) locationStatus.textContent = error.message;
    });
  }

  function shareCurrent() {
    if (!sharing || !own || Date.now() - own.timestamp > 45000 || Date.now() - lastSent < 15000) return;
    const { latitude, longitude } = own;
    if (latitude < 40.802 || latitude > 40.814 || longitude < -73.971 || longitude > -73.953) {
      if (sentLocation) sendLocation(null);
      sentLocation = false;
      locationStatus.textContent = "Live sharing is available near Morningside campus.";
      return;
    }
    locationStatus.textContent = "Sharing with accepted friends.";
    lastSent = Date.now();
    sentLocation = true;
    sendLocation(own);
  }

  function stopSharing() {
    if (sentLocation) sendLocation(null);
    sharing = false;
    sentLocation = false;
    lastSent = 0;
    share.textContent = "Share with friends";
    share.setAttribute("aria-pressed", "false");
  }

  function stop() {
    if (watch !== undefined) navigator.geolocation.clearWatch(watch);
    watch = undefined;
    own = null;
    stopSharing();
    locate.setAttribute("aria-pressed", "false");
    locate.textContent = "Locate me";
    locationStatus.textContent = "";
    renderPoints();
  }

  function start() {
    if (!navigator.geolocation) { locationStatus.textContent = "Location is unavailable in this browser."; return; }
    locationStatus.textContent = "Finding your location…";
    locate.setAttribute("aria-pressed", "true");
    locate.textContent = "Stop locating";
    watch = navigator.geolocation.watchPosition(updatePosition, (error) => {
      if (error.code === 1) stop();
      locationStatus.textContent = error.code === 1 ? "Location access denied." : "Waiting for a location fix.";
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 });
  }

  async function updatePosition({ coords, timestamp }) {
    if (watch === undefined) return;
    const first = !own;
    own = { name: "You", self: true, timestamp, latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
    locationStatus.textContent = "Your location · ±" + Math.round(coords.accuracy) + " m";
    renderPoints();
    if (first && street.hidden && (Math.abs(coords.latitude - center[0]) > 0.003 || Math.abs(coords.longitude - center[1]) > 0.005)) {
      await switchBase(true);
    }
    if (first && map && !street.hidden && own) map.setView([own.latitude, own.longitude], 17);
    shareCurrent();
  }

  baseButton?.addEventListener("click", () => switchBase(street.hidden));
  locate?.addEventListener("click", () => watch === undefined ? start() : stop());
  share?.addEventListener("click", () => {
    if (sharing) { stopSharing(); locationStatus.textContent = "Sharing stopped."; return; }
    sharing = true;
    share.textContent = "Stop sharing";
    share.setAttribute("aria-pressed", "true");
    if (!navigator.geolocation) { stopSharing(); start(); return; }
    if (watch === undefined) start();
    else shareCurrent();
  });
  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopSharing();
    else if (!find("view-map")?.hidden || !find("view-community")?.hidden) refresh();
  });
  setInterval(() => {
    if (document.hidden) return;
    renderPoints();
    if (!find("view-map")?.hidden || !find("view-community")?.hidden) refresh();
    if (!find("view-map")?.hidden) {
      shareCurrent();
      if (sharing && !locationRefreshPending && Date.now() - (own?.timestamp || 0) > 30000) {
        locationRefreshPending = true;
        navigator.geolocation.getCurrentPosition((position) => {
          locationRefreshPending = false;
          if (sharing) updatePosition(position);
        }, () => { locationRefreshPending = false; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 });
      }
    } else if (watch !== undefined) stop();
  }, 12000);

  window.CampusSocial = {
    getAnnouncements() {
      return (social?.messages || []).filter((entry) => entry.official && entry.attachment?.kind === "ad");
    },
    setGoogleConnectStatus(message, error = false) {
      const status = find("campus-friend-status");
      if (!status) return;
      status.textContent = message || "";
      status.classList.toggle("is-error", Boolean(error));
    },
    showGoogleVerification(email) {
      const status = find("campus-friend-status");
      const form = panel?.querySelector("[data-campus-google-verify]");
      if (status) {
        status.textContent = `A code was sent to ${email}. Enter it here to finish connecting.`;
        status.classList.remove("is-error");
      }
      if (form) {
        form.hidden = false;
        form.querySelector("input")?.focus();
      }
    },
    setAccount(account, currentTerm) {
      const changed = user?.sub !== account?.sub || term !== currentTerm;
      if (user?.sub !== account?.sub) pendingMessages = [];
      user = account;
      term = currentTerm;
      if (panel) panel.hidden = !user;
      if (changed) renderFriends();
      if (user?.sub) refresh();
    },
    stop,
  };
})();
