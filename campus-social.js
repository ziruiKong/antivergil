(() => {
  const find = (id) => document.getElementById(id);
  const panel = find("community-chat-root");
  const street = find("campus-street-map");
  const baseButton = find("campus-base-switch");
  const locate = find("campus-locate");
  const share = find("campus-share-location");
  const locationStatus = find("campus-location-status");
  const text = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  const avatarFrameCss = (url) => {
    try {
      const parsed = new URL(url);
      const frame = new URLSearchParams(parsed.hash.slice(1));
      const clamp = (value) => Math.min(30, Math.max(-30, Math.round(Number(value) || 0)));
      const background = parsed.searchParams.get("backgroundColor") || frame.get("bg");
      return [
        `--avatar-x:${clamp(frame.get("ax"))}%`,
        `--avatar-y:${clamp(frame.get("ay"))}%`,
        /^[0-9a-f]{6}$/i.test(background || "") ? `--avatar-background:#${background}` : "",
      ].filter(Boolean).join(";");
    } catch { return ""; }
  };
  const center = [40.8077, -73.9621];
  const pointLevels = [
    { level: 0, label: "Newcomer", min: 0 },
    { level: 1, label: "Contributor", min: 1 },
    { level: 2, label: "Curator", min: 10 },
    { level: 3, label: "Archivist", min: 25 },
    { level: 4, label: "Luminary", min: 50 },
  ];
  const pointLevel = (points) => pointLevels.slice().reverse()
    .find((level) => Number(points) >= level.min) || pointLevels[0];
  let user, term, social, activeFriend, activeGroup, request, streetLoad, map, markers;
  let pendingMessages = [];
  let communityPane = 'announcement';
  let stickToMessagesBottom = true;
  let sidebarCollapsed = false;
  try { sidebarCollapsed = localStorage.getItem("antivergil-community-sidebar-collapsed") === "true"; } catch {}
  let mentionState = null;
  let mentionMenuIndex = 0;
  const CHAT_REFRESH_MS = 60000;
  const IDLE_REFRESH_MS = 900000;
  const REFRESH_TICK_MS = 10000;
  const USER_ACTIVITY_WINDOW_MS = 300000;
  const readRequests = new Set();
  let avatarSyncAccount = "";
  let watch, own, locationRefreshPending = false, sharing = false, locationWrites = Promise.resolve(), lastSent = 0, sentLocation = false, lastRefreshAt = 0, lastUserActivityAt = Date.now();

  async function call(body) {
    return window.AntivergilScheduleCloud.social(user, body);
  }

  function personInitials(person) {
    const source = String(person?.name || person?.email || "U").replace(/@.*/, "").trim();
    const parts = source.split(/[\s._-]+/).filter(Boolean);
    return (parts.length >= 2 ? parts[0][0] + parts[1][0] : source.slice(0, 2)).toUpperCase() || "U";
  }

  function personAvatar(person, extraClass = "") {
    const className = `community-avatar${extraClass ? ` ${extraClass}` : ""}`;
    if (person?.official || person?.code === "ANTIVERGIL01") {
      return `<span class="${className} is-official" aria-hidden="true"><i class="community-avatar-fallback">A</i><img src="/assets/favicon.png" alt=""></span>`;
    }
    const avatarUrl = String(person?.avatarUrl || "").startsWith("data:image/svg+xml;base64,")
      ? ""
      : String(person?.avatarUrl || "");
    return `<span class="${className}" aria-hidden="true"${avatarUrl ? ` style="${avatarFrameCss(avatarUrl)}"` : ""}><i class="community-avatar-fallback">${text(personInitials(person))}</i>${avatarUrl
      ? `<img src="${text(avatarUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : ""}</span>`;
  }

  function groupAvatarColor(value) {
    const palette = ["#76675a", "#687866", "#6f7087", "#86676d", "#5f747b", "#83745f", "#74658a", "#786f5f"];
    let hash = 0;
    for (const character of String(value || "group")) hash = (hash * 31 + character.codePointAt(0)) >>> 0;
    return palette[hash % palette.length];
  }

  function groupAvatar(group, extraClass = "") {
    const className = `community-avatar is-group${extraClass ? ` ${extraClass}` : ""}`;
    const name = String(group?.name || "Group").trim();
    const initial = Array.from(name)[0]?.toUpperCase() || "G";
    return `<span class="${className}" style="--group-avatar-color:${groupAvatarColor(group?.id || name)}" aria-hidden="true">${text(initial)}</span>`;
  }

  function groupMessageText(value, group) {
    let html = text(value);
    const names = [...new Set((group?.members || []).map((member) => String(member.name || "")).filter(Boolean))]
      .sort((left, right) => right.length - left.length);
    for (const name of names) {
      const escapedName = text(name);
      const pattern = new RegExp(`@${escapedName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$|[.,!?])`, "g");
      html = html.replace(pattern, (match) => `<span class="community-mention">${match}</span>`);
    }
    return html;
  }

  function messageMarkup(entry, { group = null } = {}) {
    const attachmentClass = entry.attachment?.kind === "schedule"
      ? "has-schedule"
      : entry.attachment?.kind === "file"
        ? `has-file ${String(entry.attachment.mime || "").startsWith("image/") ? "has-image" : ""}`
        : entry.attachment?.kind === "ad" ? "has-ad" : "";
    const friend = !group ? social?.friends?.find((person) => person.code === entry.code) : null;
    const authorPerson = entry.mine
      ? { name: "You", avatarUrl: entry.senderAvatarUrl || social?.avatarUrl || "" }
      : group
        ? { name: entry.senderName, avatarUrl: entry.senderAvatarUrl }
        : friend;
    const authorName = entry.mine ? "You" : group ? entry.senderName || "Group member" : friend?.name || "Classmate";
    const authorAvatar = authorPerson ? personAvatar(authorPerson, "community-group-author-avatar") : "";
    const author = !entry.official && authorPerson
      ? `<div class="community-group-author${entry.mine ? " is-mine" : ""}">${entry.mine
        ? `<span>${text(authorName)}</span>${authorAvatar}`
        : `${authorAvatar}<span>${text(authorName)}</span>`}</div>`
      : "";
    const selfName = group?.members?.find((member) => member.code === social?.code)?.name;
    const mentionsMe = Boolean(group && selfName && !entry.mine && String(entry.body || "").includes(`@${selfName}`));
    const content = !entry.attachment && group
      ? `<p>${groupMessageText(entry.body, group)}</p>`
      : messageContent(entry);
    return `<div class="community-message ${entry.mine ? "is-mine" : ""} ${entry.official ? "is-official" : ""} ${entry.pending ? "is-pending" : ""} ${mentionsMe ? "mentions-me" : ""} ${attachmentClass}">${author}${content}<div class="community-message-meta"><time datetime="${text(entry.createdAt)}">${text(new Date(entry.createdAt).toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}))}</time>${entry.mine ? `<span class="community-read-state ${entry.pending ? "is-sending" : entry.readAt ? "is-read" : "is-delivered"}">${entry.pending ? "Sending" : entry.readAt ? "Read" : "Delivered"}</span>` : ""}</div></div>`;
  }

  function releaseArticleMarkup(announcements) {
    const notices = announcements.length ? `<section class="community-article-notices"><h2>Community updates</h2>${announcements.map(entry => `<article><time>${text(entry.createdAt ? new Date(entry.createdAt).toLocaleString("en-US", {dateStyle:"medium",timeStyle:"short"}) : "")}</time><p>${text(entry.body)}</p></article>`).join("")}</section>` : "";
    return `<article class="community-release-article"><header class="community-article-header"><h1>A clearer way to plan your semester</h1><p class="community-article-dek">Explore courses, build your schedule, and make plans with classmates—all in one place.</p><div class="community-article-byline">November 29, 2026 · Antivergil Team</div><figure class="community-article-hero"><img src="/assets/antivergil-1-frosted-glass.png" alt="Frosted glass Antivergil 1.0 badge on a blue background"></figure></header><div class="community-article-body"><p class="community-article-lead">Choosing classes means balancing more than a list of course names. You need to understand what a class covers, whether you are eligible to register, how it fits your week, and where it meets. Antivergil brings those pieces together so you can make a more informed plan.</p><h2>Find the courses that matter to you</h2><p>Browse lets you search by course, department, or instructor and compare sections. Each course card brings together meeting days, time, instructor, credits, and available seats. Open a course to read its description, prerequisites, location, and other details. Course details also provide shared materials, history, and reviews where available.</p><h2>Understand registration restrictions</h2><p>Some sections are limited to particular schools, degree programs, or majors. Antivergil compares available restriction information with your academic profile and highlights courses that may not match. Restrictions can be nuanced and the available data is incomplete. Confirm the current rules in Vergil or with the department before registering.</p><h2>Build a schedule around your week</h2><p>Add sections to your schedule to see courses together and identify overlapping meeting times. Use the calendar view to understand your week and connect your account to synchronize your schedule when available. Adding a course here does not register you for it; complete registration through the university’s official system.</p><h2>Plan together in Community</h2><p>Connect with classmates using a friend code and start a conversation. Send messages, images, files, and course schedules. A recipient can add courses from a shared schedule to their own plan, making it easier to compare options and coordinate classes.</p><h2>See your courses on campus</h2><p>The campus map places scheduled classes alongside buildings and streets, helping you understand where classes meet and how your day is distributed across campus. Locations are intended to help with orientation and may not reflect every entrance or route.</p><h2>What we are still improving</h2><p>Version 1.0 is an early release. Program-level eligibility information, including restrictions affecting STAT and other graduate courses, is still being refined and can produce missing or incorrect warnings. Seat counts may lag behind university systems, and calendar synchronization depends on the connected account. For registration decisions, use the latest information from Vergil and your department.</p>${notices}<footer class="community-article-footer">Antivergil · Version 1.0</footer></div></article>`;
  }

  function renderFriends(message = "") {
    if (!panel || !user) return;
    const socialReady = Boolean(social);
    const visibleFriends = (social?.friends || []).filter((friend) => !friend.official);
    const incoming = visibleFriends.filter((friend) => !friend.accepted && !friend.outgoing);
    const outgoing = visibleFriends.filter((friend) => !friend.accepted && friend.outgoing);
    const accepted = visibleFriends.filter((friend) => friend.accepted);
    const groups = social?.groups || [];
    if (communityPane === "chat" && !accepted.some((friend) => friend.code === activeFriend)) {
      activeFriend = accepted[0]?.code;
    }
    let selected = accepted.find((friend) => friend.code === activeFriend);
    let selectedGroup = groups.find((group) => group.id === String(activeGroup || ""));
    if (communityPane === "group" && !selectedGroup && groups.length) {
      selectedGroup = groups[0];
      activeGroup = selectedGroup.id;
    }
    const showingGroup = communityPane === "group" && Boolean(selectedGroup);
    const showingFriend = communityPane === "chat" && Boolean(selected);
    const announcements = (social?.messages || []).filter((entry) => entry.official && entry.attachment?.kind === "ad" && entry.body)
      .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
    const plazaNotifications = social?.plazaNotifications || [];
    const plazaUnread = Math.max(0, Number(social?.plazaUnread) || plazaNotifications.filter((item) => !item.readAt).length);
    const showingPlazaNotifications = communityPane === "plaza-notifications";
    const latestPlazaNotification = plazaNotifications[0];
    const plazaPreview = latestPlazaNotification
      ? latestPlazaNotification.kind === "reply"
        ? `${latestPlazaNotification.actorName || "A student"} replied to “${latestPlazaNotification.title || "a discussion"}”`
        : latestPlazaNotification.kind === "vote"
          ? `${latestPlazaNotification.actorName || "A student"} ${Number(latestPlazaNotification.vote) > 0 ? "upvoted" : "downvoted"} “${latestPlazaNotification.title || "a discussion"}”`
        : `${latestPlazaNotification.actorName || "A student"} posted “${latestPlazaNotification.title || "a discussion"}”`
      : "Replies and new discussions";
    const announcementPinned = true;
    const announcementEntry = {
      order: 0,
      pinned: announcementPinned,
      markup: `<div class="community-chat-row is-pinned"><button type="button" class="community-announcement-entry ${communityPane === "announcement" ? "is-active" : ""}" data-open-announcement aria-label="Read the Antivergil 1.0 community announcement"><span class="community-bulletin-icon" aria-hidden="true"><img src="/assets/favicon.png" alt=""></span><span class="community-announcement-copy"><b>Antivergil 1.0</b></span></button></div>`,
    };
    const plazaNotificationEntry = {
      order: 1,
      pinned: plazaNotifications.length > 0,
      lastMessageAt: latestPlazaNotification ? Date.parse(latestPlazaNotification.createdAt) || 0 : 0,
      markup: `<div class="community-chat-row"><button type="button" class="community-conversation is-plaza-notifications ${showingPlazaNotifications ? "is-active" : ""} ${plazaUnread ? "has-unread" : ""}" data-name="plaza updates notifications replies posts" data-open-plaza-notifications aria-label="Open Plaza updates">${personAvatar({ name: "Plaza", official: true }, "community-plaza-update-avatar")}<span class="community-conversation-copy"><span><b>Plaza updates</b></span><small>${text(plazaPreview)}</small></span>${plazaUnread ? `<span class="community-unread-count" aria-label="${plazaUnread} unread Plaza ${plazaUnread === 1 ? "update" : "updates"}">${plazaUnread > 99 ? "99+" : plazaUnread}</span>` : ""}</button></div>`,
    };
    const requestRows = [
      ...incoming.map((friend) => `<div class="community-request-row is-incoming" data-name="${text(`${friend.name} ${friend.code}`.toLowerCase())}" role="group" aria-label="Friend request from ${text(friend.name)}">
        ${personAvatar(friend)}
        <span class="community-request-copy"><span><b>${text(friend.name)}</b></span></span>
        <span class="community-request-actions"><button type="button" data-friend-action="accept" data-code="${text(friend.code)}" aria-label="Accept friend request" title="Accept"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.3 8.2 3 3 6.4-6.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" class="is-quiet" data-friend-action="remove" data-code="${text(friend.code)}" aria-label="Decline friend request" title="Decline"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></span>
      </div>`),
      ...outgoing.map((friend) => `<div class="community-request-row is-outgoing" data-name="${text(`${friend.name} ${friend.code}`.toLowerCase())}" role="group" aria-label="Friend request sent to ${text(friend.name)}">
        ${personAvatar(friend)}
        <span class="community-request-copy"><span><b>${text(friend.name)}</b></span></span>
        <span class="community-request-actions"><button type="button" class="is-quiet" data-friend-action="remove" data-code="${text(friend.code)}" aria-label="Cancel friend request" title="Cancel"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></span>
      </div>`),
    ].join("");
    const requestFeed = requestRows ? `<section class="community-request-feed" aria-label="Friend requests"><header><b>Friend requests</b><span>${incoming.length + outgoing.length}</span></header>${requestRows}</section>` : "";
    const messages = (social?.messages || []).filter((entry) => entry.code === activeFriend && !entry.official);
    const groupMessages = social?.groupMessages || [];
    const friendConversations = accepted.map((friend, index) => {
      const last = (social?.messages || []).filter((entry) => entry.code === friend.code && !entry.official).at(-1);
      const unread = Math.max(0, Number(friend.unread) || 0);
      const preview = last?.attachment?.kind === "schedule"
        ? `${scheduleTermLabel(last.attachment.term)} schedule · ${last.attachment.sections?.length || 0} courses`
        : last?.body || "Start a conversation";
      return {
        order: 10 + index,
        pinned: false,
        lastMessageAt: last ? Date.parse(last.createdAt) || 0 : 0,
        markup: `<div class="community-chat-row"><button type="button" class="community-conversation ${showingFriend && friend.code === selected.code ? "is-active" : ""} ${unread ? "has-unread" : ""}" data-name="${text(friend.name.toLowerCase())}" data-friend-action="open" data-code="${text(friend.code)}">${personAvatar(friend)}<span class="community-conversation-copy"><span><b>${text(friend.name)}</b></span><small>${text(preview)}</small></span>${unread ? `<span class="community-unread-count" aria-label="${unread} unread ${unread === 1 ? "message" : "messages"}">${unread > 99 ? "99+" : unread}</span>` : ""}${last ? `<time class="community-list-time">${text(new Date(last.createdAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))}</time>` : ''}</button></div>`,
      };
    });
    const groupConversations = groups.map((group, index) => {
      const last = groupMessages.filter((entry) => entry.groupId === group.id).at(-1);
      const unread = Math.max(0, Number(group.unread) || 0);
      const memberNames = (group.members || []).map((member) => member.name).join(" ");
      const preview = last?.body || `${group.memberCount || group.members?.length || 0} members`;
      return {
        order: 100 + index,
        pinned: false,
        lastMessageAt: last ? Date.parse(last.createdAt) || 0 : 0,
        markup: `<div class="community-chat-row"><button type="button" class="community-conversation is-group ${showingGroup && group.id === selectedGroup.id ? "is-active" : ""} ${unread ? "has-unread" : ""}" data-name="${text(`${group.name} ${memberNames}`.toLowerCase())}" data-open-group="${text(group.id)}">${groupAvatar(group)}<span class="community-conversation-copy"><span><b>${text(group.name)}</b></span><small>${text(group.memberCount || group.members?.length || 0)} members · ${text(preview)}</small></span>${unread ? `<span class="community-unread-count" aria-label="${unread} unread ${unread === 1 ? "message" : "messages"}">${unread > 99 ? "99+" : unread}</span>` : ""}${last ? `<time class="community-list-time">${text(new Date(last.createdAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))}</time>` : ''}</button></div>`,
      };
    });
    const conversations = [announcementEntry, plazaNotificationEntry, ...friendConversations, ...groupConversations]
      .sort((left, right) =>
        Number(Boolean(right.pinned)) - Number(Boolean(left.pinned))
        || (right.lastMessageAt || 0) - (left.lastMessageAt || 0)
        || left.order - right.order)
      .map((entry) => entry.markup)
      .join("");
    const normalComposer = `<form id="community-message-form" class="community-compose"><details class="attachment-menu"><summary aria-label="Add attachment">＋</summary><div><label>File or photo<input type="file" data-upload hidden></label><button type="button" data-share-term>Share schedule</button></div></details><label class="community-sr-only" for="community-message-input">Message</label><textarea id="community-message-input" name="body" maxlength="2000" required></textarea><button type="submit" aria-label="Send message" title="Send (Enter)"><svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button></form>`;
    const groupComposer = `<form id="community-message-form" class="community-compose is-group"><div class="community-mention-menu" data-mention-menu role="listbox" aria-label="Mention a group member" hidden></div><details class="attachment-menu"><summary aria-label="Add attachment">＋</summary><div><label>File or photo<input type="file" data-upload hidden></label><button type="button" data-share-term>Share schedule</button></div></details><label class="community-sr-only" for="community-message-input">Message group</label><textarea id="community-message-input" name="body" maxlength="2000" placeholder="Message group — type @ to mention" required></textarea><button type="submit" aria-label="Send group message" title="Send (Enter)"><svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button></form>`;
    const articleOpen = communityPane === "announcement" || (!showingFriend && !showingGroup && !showingPlazaNotifications);
    const composer = showingGroup ? groupComposer : showingFriend ? normalComposer : "";
    const activeMessages = showingGroup
      ? groupMessages.filter((entry) => entry.groupId === selectedGroup.id)
      : messages;
    const groupMembers = showingGroup
      ? (selectedGroup.members || []).map((member) =>
        `<span class="community-chat-member" title="${text(member.name)}">${personAvatar(member, "community-chat-member-avatar")}</span>`).join("")
      : "";
    const chatHeader = showingGroup
      ? `<header class="community-chat-head"><div class="community-chat-title"><div><b>${text(selectedGroup.name)}</b><span class="community-chat-level community-group-count">${text(selectedGroup.memberCount || selectedGroup.members?.length || 0)} members</span></div></div><div class="community-chat-members" aria-label="Group members">${groupMembers}</div><button type="button" class="community-group-manage" data-group-manage="${selectedGroup.mine ? "delete" : "leave"}" data-group-id="${text(selectedGroup.id)}" aria-label="${selectedGroup.mine ? "Delete group" : "Leave group"}" title="${selectedGroup.mine ? "Delete group" : "Leave group"}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${selectedGroup.mine ? '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>' : '<path d="M9 4h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9m5-8H3m3-3-3 3 3 3"/>'}</svg></button></header>`
      : showingFriend
        ? `<header class="community-chat-head"><div class="community-chat-title">${personAvatar(selected, "community-chat-person-avatar")}<div><b>${text(selected.name)}</b></div></div></header>`
        : showingPlazaNotifications
          ? `<header class="community-chat-head"><div class="community-chat-title"><span class="community-plaza-update-mark" aria-hidden="true">P</span><div><b>Plaza updates</b></div></div></header>`
          : "";
    const plazaNotificationList = plazaNotifications.length
      ? `<div class="community-plaza-notifications">${plazaNotifications.map((notification) => `<a class="community-plaza-notification ${notification.readAt ? "" : "is-unread"}" href="/plaza/#post-${encodeURIComponent(notification.postId)}">
          ${personAvatar({ name: notification.actorName, avatarUrl: notification.actorAvatarUrl })}
          <span><b>${text(notification.actorName || "Student")} ${notification.kind === "reply" ? "replied" : notification.kind === "vote" ? Number(notification.vote) > 0 ? "upvoted" : "downvoted" : "posted"}</b><strong>${text(notification.title || "Plaza discussion")}</strong>${notification.kind === "reply" && notification.replyPreview ? `<small>${text(notification.replyPreview)}</small>` : ""}</span>
          <time datetime="${text(notification.createdAt)}">${text(new Date(notification.createdAt).toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}))}</time>
        </a>`).join("")}</div>
        <div class="community-plaza-notification-foot"><button type="button" data-plaza-notifications-read>Mark all as read</button></div>`
      : '<p class="community-chat-empty">No Plaza updates yet.</p>';
    const chat = articleOpen
      ? releaseArticleMarkup(announcements)
      : showingPlazaNotifications
        ? `${chatHeader}<div class="community-messages community-plaza-notification-pane" aria-live="polite">${plazaNotificationList}</div>`
      : `${chatHeader}<div class="community-messages" aria-live="polite">${activeMessages.length
        ? activeMessages.map((entry) => messageMarkup(entry, { group: showingGroup ? selectedGroup : null })).join("")
        : `<p class="community-chat-empty">${showingGroup ? "Start the group conversation." : "Say hello to start your conversation."}</p>`}</div>${composer}`;
    const groupCreateButton = socialReady
      ? `<button type="button" class="community-group-open" data-open-create-group aria-label="Create a group chat" title="${accepted.length >= 2 ? "Create a group chat" : "Add at least two accepted friends to create a group"}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-4 2.3-6 5.5-6s5 2 5.5 6"/><path d="M18 7v6M15 10h6"/></svg></button>`
      : "";
    const groupDialog = socialReady
      ? `<dialog class="community-group-dialog" aria-labelledby="community-group-title"><form id="community-group-form"><header><span class="community-group-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-4 2.3-6 5.5-6s5 2 5.5 6"/><circle cx="17" cy="9" r="2.3"/><path d="M15.5 14.2c2.8-.5 4.5 1.1 5 4.1"/></svg></span><div><b id="community-group-title">Create a group chat</b><span>Choose at least two accepted friends. You will be added automatically.</span></div></header><label class="community-group-name"><span>Group name</span><input name="name" maxlength="80" autocomplete="off" required></label><fieldset><legend>Choose friends</legend><div class="community-group-people">${accepted.length ? accepted.map((friend) => `<label class="community-group-person"><input type="checkbox" name="member" value="${text(friend.code)}">${personAvatar(friend)}<span><b>${text(friend.name)}</b><small>Lv. ${pointLevel(friend.lifetimePoints ?? friend.points).level}</small></span></label>`).join("") : '<p class="community-group-empty">Accept at least two friends before creating a group.</p>'}</div></fieldset><footer><span data-group-selection>Select 2 or more friends</span><div><button type="button" data-close-create-group>Cancel</button><button type="submit" disabled>Create group</button></div></footer></form></dialog>`
      : "";
    const friendSearchTools = socialReady
      ? `<form id="community-friend-search" class="community-search community-friend-search" novalidate>
          <label class="community-sr-only" for="community-search-input">Search conversations or enter a friend code</label>
          <input id="community-search-input" name="code" type="search" maxlength="40" autocomplete="off" placeholder="Search or enter friend code">
          <p id="community-invite-hint" class="community-invite-hint" aria-live="polite">Press Enter to send a friend request</p>
        </form>`
      : `<form class="community-search community-friend-search"><label class="community-sr-only" for="community-search-input">Search conversations</label><input id="community-search-input" type="search" placeholder="Search conversations"></form>`;
    panel.innerHTML = `<div id="community-panel-chats"><div class="community-layout${sidebarCollapsed ? " is-sidebar-collapsed" : ""}"><button type="button" class="community-sidebar-toggle" data-community-sidebar-toggle aria-expanded="${!sidebarCollapsed}" aria-label="${sidebarCollapsed ? "Show conversation sidebar" : "Hide conversation sidebar"}" title="${sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${sidebarCollapsed ? "m6 3 5 5-5 5" : "m10 3-5 5 5 5"}"/></svg></button><aside class="community-sidebar"><header class="community-list-heading">${friendSearchTools}${groupCreateButton ? `<div class="community-heading-actions">${groupCreateButton}</div>` : ""}</header><div class="community-conversations">${conversations || (!requestRows ? '<p class="community-chat-empty">No conversations yet.</p>' : "")}${requestFeed}</div></aside><section class="community-chat ${articleOpen ? "is-article" : ""}" aria-label="${articleOpen ? "Community announcement" : showingGroup ? "Group conversation" : "Conversation"}">${chat}</section></div></div>
      <p id="campus-friend-status" class="campus-friend-status ${message ? "has-update" : ""}" role="status" aria-live="polite">${text(message)}</p>
      ${groupDialog}
      <div id="community-toast" class="community-toast" role="status" aria-live="polite" hidden></div>`;
    panel.closest(".community-app")?.classList.toggle("is-sidebar-collapsed", sidebarCollapsed);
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
    if (showingGroup) markGroupRead(selectedGroup.id);
    else if (showingFriend) markConversationRead(selected.code);
    else if (showingPlazaNotifications) markPlazaNotificationsRead();
    if (activeMessages.length) queueScheduleCatalogLoads(activeMessages);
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
    const entry = [...(social?.messages || []), ...(social?.groupMessages || [])]
      .find((message) => String(message.id) === slot.dataset.imageAttachment);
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

  function markGroupRead(groupId) {
    const group = social?.groups?.find((entry) => entry.id === String(groupId));
    if (!group) return;
    const unread = Math.max(0, Number(group.unread) || 0);
    if (!unread) return;
    group.unread = 0;
    const row = [...(panel?.querySelectorAll(".community-conversation[data-open-group]") || [])]
      .find((item) => item.dataset.openGroup === String(groupId));
    row?.classList.remove("has-unread");
    row?.querySelector(".community-unread-count")?.remove();
    const key = `group:${groupId}`;
    if (readRequests.has(key)) return;
    readRequests.add(key);
    call({ action: "group-read", groupId: String(groupId) })
      .catch(() => {})
      .finally(() => readRequests.delete(key));
  }

  function markPlazaNotificationsRead() {
    const notifications = social?.plazaNotifications || [];
    if (!notifications.some((notification) => !notification.readAt)) {
      social.plazaUnread = 0;
      return;
    }
    const readAt = new Date().toISOString();
    for (const notification of notifications) {
      if (!notification.readAt) notification.readAt = readAt;
    }
    social.plazaUnread = 0;
    const row = panel?.querySelector("[data-open-plaza-notifications]");
    row?.classList.remove("has-unread");
    row?.querySelector(".community-unread-count")?.remove();
    panel?.querySelectorAll(".community-plaza-notification.is-unread")
      .forEach((item) => item.classList.remove("is-unread"));
    const key = "plaza-notifications";
    if (readRequests.has(key)) return;
    readRequests.add(key);
    call({ action: "plaza-notifications-read" })
      .catch(() => {})
      .finally(() => readRequests.delete(key));
  }

  function mentionCandidates(query) {
    const group = social?.groups?.find((entry) => entry.id === String(activeGroup || ""));
    if (!group) return [];
    const normalized = String(query || "").toLowerCase();
    return (group.members || [])
      .filter((member) => member.code !== social?.code)
      .filter((member) => String(member.name || "").toLowerCase().includes(normalized))
      .slice(0, 6);
  }

  function hideMentionMenu() {
    const menu = panel?.querySelector("[data-mention-menu]");
    if (menu) menu.hidden = true;
    mentionState = null;
    mentionMenuIndex = 0;
  }

  function updateMentionMenu(input) {
    const menu = panel?.querySelector("[data-mention-menu]");
    if (!menu || communityPane !== "group") return hideMentionMenu();
    const beforeCaret = input.value.slice(0, input.selectionStart);
    const match = beforeCaret.match(/(?:^|\s)@([^@\s]*)$/);
    if (!match) return hideMentionMenu();
    const query = match[1];
    const candidates = mentionCandidates(query);
    if (!candidates.length) return hideMentionMenu();
    mentionState = {
      start: beforeCaret.length - query.length - 1,
      end: input.selectionStart,
    };
    mentionMenuIndex = Math.min(mentionMenuIndex, candidates.length - 1);
    menu.innerHTML = candidates.map((member, index) => `<button type="button" role="option" aria-selected="${index === mentionMenuIndex}" class="${index === mentionMenuIndex ? "is-active" : ""}" data-mention-name="${text(member.name)}">${personAvatar(member, "community-mention-avatar")}<span>${text(member.name)}</span><small>@${text(member.code)}</small></button>`).join("");
    menu.hidden = false;
  }

  function chooseMention(name) {
    const input = panel?.querySelector("#community-message-input");
    if (!input || !mentionState) return;
    const before = input.value.slice(0, mentionState.start);
    const after = input.value.slice(mentionState.end);
    input.value = `${before}@${name} ${after}`;
    const caret = before.length + name.length + 2;
    input.focus();
    input.setSelectionRange(caret, caret);
    hideMentionMenu();
  }

  panel?.addEventListener("error", (event) => {
    if (event.target instanceof HTMLImageElement && event.target.closest(".community-avatar")) {
      event.target.hidden = true;
    }
  }, true);

  panel?.addEventListener("change", event => {
    if (!event.target.matches("[data-upload]")) return;
    const file = event.target.files[0];
    const isGroup = communityPane === "group" && Boolean(activeGroup);
    const code = activeFriend;
    if (!file) return;
    attachmentAction(async () => {
      if (!file.size || file.size > 2097152) throw new Error("Choose a nonempty file up to 2 MB.");
      const reader = new FileReader();
      const encoded = await new Promise((resolve,reject) => {
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
      await call(isGroup
        ? { action: "group-message", groupId: String(activeGroup), name: file.name, mime: file.type, data: encoded }
        : { action: "file", code, name: file.name, mime: file.type, data: encoded });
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
        const entry = [...(social.messages || []), ...(social.groupMessages || [])]
          .find((message) => String(message.id) === target.dataset.downloadAttachment);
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
          const isGroup = communityPane === "group" && Boolean(activeGroup);
          await call(isGroup
            ? { action: "group-message", groupId: String(activeGroup), term: scheduleTerm }
            : { action: "schedule", code: activeFriend, term: scheduleTerm });
          if (request) await request;
          await refresh();
          return;
        }
        const entry = [...(social.messages || []), ...(social.groupMessages || [])]
          .find((message) => String(message.id) === button.dataset.attachment);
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
    if (!user?.sub || request || document.hidden) return request;
    lastRefreshAt = Date.now();
    const account = user.sub;
    request = call().then((response) => {
      if (user?.sub !== account) return;
      const previous = social;
      const acceptedByOther = previous?.friends.find((friend) => friend.outgoing && !friend.accepted
        && response.friends.some((next) => next.code === friend.code && next.accepted));
      const newIncoming = response.friends.filter((friend) => !friend.accepted && !friend.outgoing
        && !previous?.friends.some((old) => old.code === friend.code && !old.accepted && !old.outgoing));
      const responseMessages = response.messages || [];
      const responseGroupMessages = response.groupMessages || [];
      const matchedPending = new Set();
      for (const message of responseMessages) {
        const match = pendingMessages.find((pending) => !matchedPending.has(pending.id)
          && pending.userSub === account && !pending.groupId && pending.code === message.code
          && pending.body === message.body && Boolean(message.mine)
          && Math.abs(Date.parse(message.createdAt) - Date.parse(pending.createdAt)) < 10 * 60 * 1000);
        if (match) matchedPending.add(match.id);
      }
      for (const message of responseGroupMessages) {
        const match = pendingMessages.find((pending) => !matchedPending.has(pending.id)
          && pending.userSub === account && pending.groupId === message.groupId
          && pending.body === message.body && Boolean(message.mine)
          && Math.abs(Date.parse(message.createdAt) - Date.parse(pending.createdAt)) < 10 * 60 * 1000);
        if (match) matchedPending.add(match.id);
      }
      pendingMessages = pendingMessages.filter((pending) => !matchedPending.has(pending.id));
      const currentPending = pendingMessages.filter((pending) => pending.userSub === account);
      const visibleMessages = [
        ...responseMessages,
        ...currentPending.filter((pending) => !pending.groupId),
      ];
      const visibleGroupMessages = [
        ...responseGroupMessages,
        ...currentPending.filter((pending) => pending.groupId),
      ];
      const changed = !previous || JSON.stringify([
        previous.avatarUrl, previous.code, previous.shares, previous.messages,
        previous.friends.map(({code, name, avatarUrl, accepted, outgoing, unread}) => [code, name, avatarUrl, accepted, outgoing, unread]),
        previous.groups.map(({id, name, mine, memberCount, unread, members}) => [
          id, name, mine, memberCount, unread,
          (members || []).map(({code, name, role, avatarUrl}) => [code, name, role, avatarUrl]),
        ]),
        previous.groupMessages.map(({id, groupId, senderName, senderAvatarUrl, body, createdAt}) =>
          [id, groupId, senderName, senderAvatarUrl, body, createdAt]),
        (previous.pins || []).map(({kind, targetId}) => [kind, targetId]),
      ]) !== JSON.stringify([
        response.avatarUrl, response.code, response.shares, response.messages,
        response.friends.map(({code, name, avatarUrl, accepted, outgoing, unread}) => [code, name, avatarUrl, accepted, outgoing, unread]),
        response.groups.map(({id, name, mine, memberCount, unread, members}) => [
          id, name, mine, memberCount, unread,
          (members || []).map(({code, name, role, avatarUrl}) => [code, name, role, avatarUrl]),
        ]),
        responseGroupMessages.map(({id, groupId, senderName, senderAvatarUrl, body, createdAt}) =>
          [id, groupId, senderName, senderAvatarUrl, body, createdAt]),
        (response.pins || []).map(({kind, targetId}) => [kind, targetId]),
      ]);
      social = { ...response, messages: visibleMessages, groupMessages: visibleGroupMessages };
      if (changed) {
        const draft = panel.querySelector('#community-message-input')?.value || '';
        const composing = document.activeElement === panel.querySelector('#community-message-input');
        const groupForm = panel.querySelector("#community-group-form");
        const groupOpen = Boolean(groupForm?.closest("dialog")?.open);
        const groupNameDraft = groupForm?.elements.name?.value || "";
        const groupMembersDraft = new Set(
          [...(groupForm?.querySelectorAll('input[name="member"]:checked') || [])].map((input) => input.value),
        );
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
        if (groupOpen) {
          const nextGroupForm = panel.querySelector("#community-group-form");
          const nextGroupDialog = nextGroupForm?.closest("dialog");
          if (nextGroupForm && nextGroupDialog) {
            nextGroupForm.elements.name.value = groupNameDraft;
            nextGroupForm.querySelectorAll('input[name="member"]').forEach((input) => {
              input.checked = groupMembersDraft.has(input.value);
            });
            nextGroupForm.elements.name.dispatchEvent(new Event("input", { bubbles: true }));
            if (!nextGroupDialog.open) nextGroupDialog.showModal();
          }
        }
      }
      share.hidden = false;
      renderPoints();
      document.dispatchEvent(new CustomEvent("antivergil-announcements-updated", {
        detail: { announcements: (social.messages || []).filter((entry) => entry.official && entry.attachment?.kind === "ad") },
      }));
      document.dispatchEvent(new CustomEvent("antivergil-profile-record-updated", {
        detail: { ready: true, code: social.code || "", points: Number(social.points) || 0 },
      }));
      return social;
    }).catch((error) => {
      if (!social && user?.sub === account) renderFriends(error.message);
      document.dispatchEvent(new CustomEvent("antivergil-profile-record-updated", {
        detail: { ready: true, code: social?.code || "", points: Number(social?.points) || 0 },
      }));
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
      return true;
    } catch (error) {
      const status = find("campus-friend-status");
      if (status) {
        status.textContent = error.message;
        status.classList.remove("has-update");
        status.classList.add("is-error");
      }
      return false;
    }
  }

  panel?.addEventListener("keydown", (event) => {
    const input = event.target;
    if (input.id === "community-message-input") {
      const menu = panel.querySelector("[data-mention-menu]");
      if (menu && !menu.hidden) {
        const options = [...menu.querySelectorAll("[data-mention-name]")];
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          mentionMenuIndex = (mentionMenuIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
          options.forEach((option, index) => {
            option.classList.toggle("is-active", index === mentionMenuIndex);
            option.setAttribute("aria-selected", String(index === mentionMenuIndex));
          });
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          hideMentionMenu();
          return;
        }
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          chooseMention(options[mentionMenuIndex]?.dataset.mentionName || "");
          return;
        }
      }
    }
    if (input.id !== "community-message-input" || event.key !== "Enter" ||
        event.shiftKey || event.ctrlKey || event.metaKey || event.altKey ||
        event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    const send = input.form.querySelector('button[type="submit"]');
    if (!event.repeat && input.value.trim() && !send.disabled) input.form.requestSubmit(send);
  });
  panel?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.id === "community-group-form") {
      const form = event.target;
      const data = new FormData(form);
      const name = String(data.get("name") || "").trim();
      const selectedMembers = data.getAll("member").filter((value) => typeof value === "string");
      if (!name || selectedMembers.length < 2) return;
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      call({ action: "group-create", name, members: selectedMembers }).then(async (result) => {
        form.closest(".community-group-dialog")?.close();
        activeGroup = result.group?.id || null;
        communityPane = "group";
        await refresh();
        renderFriends();
        showCommunityToast(`${name} created.`);
      }).catch((error) => {
        showCommunityToast(error.message, true);
      }).finally(() => {
        const current = panel.querySelector("#community-group-form [type='submit']");
        if (current) current.disabled = false;
      });
      return;
    }
    if (event.target.id === "community-message-form") {
      const form = event.target;
      const input = form.elements.body;
      const body = input.value.trim();
      const isGroup = communityPane === "group" && Boolean(activeGroup);
      if (!body || (!activeFriend && !isGroup)) return;
      if (isGroup) hideMentionMenu();
      const recipient = isGroup ? null : activeFriend;
      form.querySelector('[type="submit"]').disabled = true;
      const optimistic = {
        id: `pending-${crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`,
        userSub: user?.sub,
        code: recipient,
        groupId: isGroup ? String(activeGroup) : null,
        senderName: user?.name || "You",
        senderAvatarUrl: social?.avatarUrl || "",
        mine: true,
        body,
        createdAt: new Date().toISOString(),
        pending: true,
      };
      pendingMessages.push(optimistic);
      social = isGroup
        ? { ...social, groupMessages: [...(social.groupMessages || []), optimistic] }
        : { ...social, messages: [...(social.messages || []), optimistic] };
      input.value = '';
      renderFriends();
      panel.querySelector('#community-message-input')?.focus();
      call({
        action: isGroup ? "group-message" : "message",
        ...(isGroup ? { groupId: String(activeGroup) } : { code: recipient }),
        body,
      }).then(async () => {
        if (request) await request;
        await refresh();
      }).catch((error) => {
        pendingMessages = pendingMessages.filter((message) => message.id !== optimistic.id);
        if (social) {
          if (isGroup) social.groupMessages = social.groupMessages.filter((message) => message.id !== optimistic.id);
          else social.messages = social.messages.filter((message) => message.id !== optimistic.id);
        }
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
    if (event.target.id === "community-friend-search") {
      const friendCode = new FormData(event.target).get("code").trim();
      if (!/^[A-Za-z0-9_-]{12}$/.test(friendCode)) {
        showCommunityToast("Enter a 12-character friend code to send a request.", true);
        return;
      }
      perform("invite", friendCode);
      event.target.reset();
      event.target.classList.remove("has-code");
      return;
    }
  });
  panel?.addEventListener('input', (event) => {
    if (event.target.id === "community-message-input" && communityPane === "group") {
      updateMentionMenu(event.target);
      return;
    }
    if (event.target.form?.id === "community-group-form") {
      const form = event.target.form;
      const data = new FormData(form);
      const selected = data.getAll("member").length;
      const name = String(data.get("name") || "").trim();
      form.querySelector("[data-group-selection]").textContent = selected
        ? `${selected} ${selected === 1 ? "friend" : "friends"} selected`
        : "Select 2 or more friends";
      form.querySelector('[type="submit"]').disabled = !name || selected < 2;
      return;
    }
    if (event.target.id !== 'community-search-input') return;
    const value = event.target.value.trim();
    const query = value.toLowerCase();
    event.target.form?.classList.toggle("has-code", /^[A-Za-z0-9_-]{12}$/.test(value));
    panel.querySelectorAll('.community-conversation, .community-request-row').forEach((row) => {
      row.hidden = !row.dataset.name.includes(query);
    });
  });
  panel?.addEventListener("click", (event) => {
    if (event.target.closest("[data-community-sidebar-toggle]")) {
      sidebarCollapsed = !sidebarCollapsed;
      try { localStorage.setItem("antivergil-community-sidebar-collapsed", String(sidebarCollapsed)); } catch {}
      const layout = panel.querySelector(".community-layout");
      const toggle = panel.querySelector("[data-community-sidebar-toggle]");
      layout?.classList.toggle("is-sidebar-collapsed", sidebarCollapsed);
      panel.closest(".community-app")?.classList.toggle("is-sidebar-collapsed", sidebarCollapsed);
      if (toggle) {
        toggle.setAttribute("aria-expanded", String(!sidebarCollapsed));
        toggle.setAttribute("aria-label", sidebarCollapsed ? "Show conversation sidebar" : "Hide conversation sidebar");
        toggle.title = sidebarCollapsed ? "Show sidebar" : "Hide sidebar";
        const path = toggle.querySelector("path");
        if (path) path.setAttribute("d", sidebarCollapsed ? "m6 3 5 5-5 5" : "m10 3-5 5 5 5");
      }
      return;
    }
    const mentionOption = event.target.closest("[data-mention-name]");
    if (mentionOption) {
      chooseMention(mentionOption.dataset.mentionName || "");
      return;
    }
    if (event.target.closest("[data-open-create-group]")) {
      const dialog = panel.querySelector(".community-group-dialog");
      if (dialog && typeof dialog.showModal === "function") {
        dialog.showModal();
        dialog.querySelector('input[name="name"]')?.focus();
      }
      return;
    }
    if (event.target.closest("[data-close-create-group]")) {
      panel.querySelector(".community-group-dialog")?.close();
      return;
    }
    const groupManage = event.target.closest("[data-group-manage]");
    if (groupManage) {
      const group = social?.groups?.find((entry) => entry.id === groupManage.dataset.groupId);
      if (!group) return;
      const deleting = groupManage.dataset.groupManage === "delete";
      const prompt = deleting
        ? `Delete “${group.name}” for everyone? Group messages and shared files will be permanently removed.`
        : `Leave “${group.name}”? You will stop receiving its messages.`;
      if (!window.confirm(prompt)) return;
      groupManage.disabled = true;
      call({ action: deleting ? "group-delete" : "group-leave", groupId: group.id }).then(async () => {
        social.groups = social.groups.filter((entry) => entry.id !== group.id);
        social.groupMessages = (social.groupMessages || []).filter((entry) => entry.groupId !== group.id);
        social.pins = (social.pins || []).filter((pin) => !(pin.kind === "group" && pin.targetId === group.id));
        activeGroup = null;
        communityPane = "group";
        renderFriends();
        await refresh();
        showCommunityToast(deleting ? "Group deleted." : "You left the group.");
      }).catch((error) => {
        groupManage.disabled = false;
        showCommunityToast(error.message || "Could not update the group.", true);
      });
      return;
    }
    if (event.target.closest("[data-open-announcement]")) {
      communityPane = "announcement";
      renderFriends();
      return;
    }
    if (event.target.closest("[data-open-plaza-notifications]")) {
      communityPane = "plaza-notifications";
      renderFriends();
      return;
    }
    if (event.target.closest("[data-plaza-notifications-read]")) {
      markPlazaNotificationsRead();
      renderFriends();
      return;
    }
    if (event.target.closest("[data-return-chat]")) {
      if (activeFriend) communityPane = "chat";
      renderFriends();
      return;
    }
    const groupConversation = event.target.closest("[data-open-group]");
    if (groupConversation) {
      activeGroup = groupConversation.dataset.openGroup;
      communityPane = "group";
      renderFriends();
      refresh();
      return;
    }
    const button = event.target.closest("[data-friend-action]");
    if (!button) return;
    const { friendAction: action, code } = button.dataset;
    if (action === "open") {
      activeFriend = code;
      activeGroup = null;
      communityPane = "chat";
      renderFriends();
      refresh();
    } else if (action === "accept") {
      perform(action, code).then((accepted) => {
        if (!accepted) return;
        activeFriend = code;
        activeGroup = null;
        communityPane = "chat";
        renderFriends();
      });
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
  const markUserActivity = () => {
    lastUserActivityAt = Date.now();
  };
  const refreshVisibleSocial = () => {
    const visible = !find("view-community")?.hidden
      || !find("view-map")?.hidden
      || !find("view-me")?.hidden;
    if (visible && user?.sub && Date.now() - lastRefreshAt > 5000) refresh();
  };
  window.addEventListener("focus", () => {
    markUserActivity();
    refreshVisibleSocial();
  });
  window.addEventListener("pageshow", refreshVisibleSocial);
  document.addEventListener("pointerdown", markUserActivity, { passive: true });
  document.addEventListener("keydown", markUserActivity);
  document.addEventListener("scroll", markUserActivity, { passive: true, capture: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopSharing();
    else {
      markUserActivity();
      refreshVisibleSocial();
    }
  });
  setInterval(() => {
    if (document.hidden) return;
    renderPoints();
    const communityVisible = !find("view-community")?.hidden && !find("community-chat-root")?.hidden;
    const mapVisible = !find("view-map")?.hidden;
    const activeConversation = communityVisible
      && ((communityPane === "chat" && Boolean(activeFriend)) || (communityPane === "group" && Boolean(activeGroup)));
    const userIsActive = Date.now() - lastUserActivityAt <= USER_ACTIVITY_WINDOW_MS;
    const refreshInterval = activeConversation || (mapVisible && sharing)
      ? CHAT_REFRESH_MS
      : IDLE_REFRESH_MS;
    if (userIsActive && (communityVisible || mapVisible) && Date.now() - lastRefreshAt >= refreshInterval) refresh();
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
  }, REFRESH_TICK_MS);

  window.CampusSocial = {
    getFriendCode() {
      return social?.code || "";
    },
    getPoints() {
      return Number(social?.points) || 0;
    },
    getNameChangeCount() {
      return Math.max(0, Number(social?.nameChangeCount) || 0);
    },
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
      const avatarSyncKey = `${account?.sub || ""}:${account?.avatarUrl || ""}`;
      if (account?.avatarUrl && avatarSyncAccount !== avatarSyncKey && window.AntivergilScheduleCloud?.profileAvatar) {
        avatarSyncAccount = avatarSyncKey;
        window.AntivergilScheduleCloud.profileAvatar(account, account.avatarUrl, { onlyIfMissing: true })
          .catch(() => { if (avatarSyncAccount === avatarSyncKey) avatarSyncAccount = ""; });
      }
      if (panel) panel.hidden = !user;
      if (changed) renderFriends();
      const socialSurfaceVisible = (!find("view-community")?.hidden && !find("community-chat-root")?.hidden)
        || !find("view-map")?.hidden
        || !find("view-me")?.hidden;
      if (user?.sub && socialSurfaceVisible) refresh();
    },
    stop,
  };
})();
