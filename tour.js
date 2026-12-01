(() => {
  const key = "antivergil-interactive-tour-v2";
  let step = -1;
  let target = null;
  let waitingForMenu = false;
  let locateTimer = null;
  const steps = [
    { selector: "#term-menu-btn", title: "Choose a term", text: "Open the term selector.", event: "click" },
    { selector: '#term-menu [data-term-option="2027-Spring"]', title: "Switch terms", text: "Select Spring 2027 for this guide.", event: "click" },
    { selector: "#search", title: "Find a course", text: "Search for 4234 and press Enter to find STAT GU4234.", event: "keydown", accept: e => e.key === "Enter" && e.target.value.trim() === "4234" },
    { selector: '#search-results .course-card[data-code*="4234"]', title: "Read a course card", text: "", event: "click", accept: e => !e.target.closest("button") },
    { selector: "#m-tab-materials", title: "Course materials", text: "Select Materials to explore course resources.", event: "click" },
    { selector: "#m-tab-enrollment", title: "Enrollment history", text: "Select History to explore enrollment trends and compare course offerings across terms.", event: "click" },
    { selector: "#m-tab-reviews", title: "Course reviews", text: "Select Reviews to see student feedback and contribute your own.", event: "click" },
    { selector: "#modal-body [data-addcal]", title: "Add a course", text: "Add this section to your schedule to continue.", event: "schedule-added" },
    { selector: "#modal-close", title: "Your course is scheduled", text: "Close the course details to continue.", event: "click" },
    { selector: '.nav button[data-view="calendar"]', mobile: "#mobile-nav-toggle", title: "Open your calendar", text: "Select Calendar to see your scheduled course.", event: "click" },
    { selector: '[data-calview="month"]', title: "Choose a calendar view", text: "Select Month to view your schedule by month.", event: "click" },
    { selector: '.nav button[data-view="map"]', mobile: "#mobile-nav-toggle", title: "Find your way", text: "Select Map to explore course locations.", event: "click" },
    { selector: ".campus-model-main", title: "Explore the map", text: "See your scheduled courses and their campus locations on the map.", event: "next" },
    { selector: '.nav button[data-view="community"]', mobile: "#mobile-nav-toggle", title: "Connect with classmates", text: "Select Community to find friends and read announcements.", event: "click" },
    { selector: ".community-announcement-entry", title: "Read the announcement", text: "Open the pinned announcement.", event: "click" },
    { selector: "#topbar-account", title: "Open your profile", text: "Select your avatar to open your profile.", event: "click" },
    { selector: ".profile-notice summary", title: "Your profile", text: "Review your study profile, courses, plans and ratings here. Open About this project to finish the guide.", event: "click" }
  ];
  const overlay = document.createElement("div");
  overlay.className = "tour-overlay";
  overlay.hidden = true;
  overlay.innerHTML = '<div class="tour-shade tour-top"></div><div class="tour-shade tour-left"></div><div class="tour-shade tour-right"></div><div class="tour-shade tour-bottom"></div><div class="tour-ring"></div><div class="tour-pointer" aria-hidden="true">➜</div><section class="tour-card" role="dialog" aria-live="polite" aria-labelledby="tour-title"><button type="button" class="tour-exit" aria-label="Exit guide">×</button><h2 id="tour-title"></h2><p></p><button type="button" class="tour-next" hidden>Continue</button></section>';
  document.body.append(overlay);
  const card = overlay.querySelector(".tour-card");
  function layout() {
    if (overlay.hidden || !target) return;
    const r = target.getBoundingClientRect(), pad = 6;
    const l = Math.max(0, r.left-pad), t = Math.max(0, r.top-pad), right = Math.min(innerWidth, r.right+pad), bottom = Math.min(innerHeight, r.bottom+pad);
    Object.entries({"--left":l+"px","--top":t+"px","--right":right+"px","--bottom":bottom+"px"}).forEach(([name,value]) => overlay.style.setProperty(name,value));
    const width = Math.min(320, innerWidth-32);
    card.style.width = width+"px";
    const h = card.offsetHeight, gap = 16;
    let x, y;
    if (innerWidth-right >= width+gap+16) { x=right+gap; y=Math.max(16,Math.min(innerHeight-h-16,t)); }
    else if (l >= width+gap+16) { x=l-width-gap; y=Math.max(16,Math.min(innerHeight-h-16,t)); }
    else if (innerHeight-bottom >= h+gap+16) { x=Math.max(16,Math.min(innerWidth-width-16,l)); y=bottom+gap; }
    else { x=Math.max(16,Math.min(innerWidth-width-16,l)); y=Math.max(16,t-h-gap); }
    Object.assign(card.style,{left:x+"px",top:y+"px"});
    const pointer=overlay.querySelector(".tour-pointer");
    pointer.style.left=Math.max(4,Math.min(innerWidth-35,l-28))+"px";
    pointer.style.top=Math.max(4,Math.min(innerHeight-35,t+(bottom-t)/2-12))+"px";
  }
  function findTarget() {
    clearTimeout(locateTimer);
    if (overlay.hidden || !steps[step]) return;
    const s=steps[step];
    const desired=document.querySelector(s.selector);
    const menu=s.mobile && document.querySelector(s.mobile);
    waitingForMenu=Boolean(menu && getComputedStyle(menu).display!=="none" && menu.getAttribute("aria-expanded")!=="true");
    target=waitingForMenu ? menu : desired;
    if (!target || !target.getClientRects().length) { locateTimer=setTimeout(findTarget,150); return; }
    target.scrollIntoView({block:"nearest",inline:"nearest"});
    requestAnimationFrame(layout);
  }
  function showStep() {
    const s=steps[step];
    overlay.querySelector("h2").textContent=s.title;
    const p=overlay.querySelector("p");
    if (s.title==="Read a course card") {
      p.innerHTML='<span><b>Course</b> Code, section and title</span><span><b>Details</b> Instructor, term, format and credits</span><span><b>Meeting</b> Days and time</span><span><b>Seats</b> Enrollment and capacity</span><span><b>Change</b> Drop rate compares the opening peak with the drop deadline or latest snapshot. An upward arrow means enrollment grew.</span><span><b>!</b> Possible registration restriction</span><span><b>+</b> Add to schedule or plan</span><span class="tour-instruction">Select the course card to see more.</span>';
      p.classList.add("tour-card-guide");
    } else { p.textContent=s.text; p.classList.remove("tour-card-guide"); }
    overlay.querySelector(".tour-next").hidden = s.event !== "next";
    target=null;
    findTarget();
  }
  overlay.querySelector(".tour-next").addEventListener("click", () => {
    if (steps[step]?.event !== "next") return;
    step++; showStep();
  });
  function finish(completed = false) {
    if (completed) {
      try { localStorage.setItem(key,"done"); } catch {}
      button.hidden = true;
      button.classList.remove("is-incomplete");
      button.setAttribute("aria-label","Open guide");
      persistTourCompletion();
    }
    overlay.hidden=true; target=null; clearTimeout(locateTimer);
    document.removeEventListener("click",handle,true);
    document.removeEventListener("keydown",handle,true);
    document.removeEventListener("input",handle,true);
  }
  function handle(e) {
    if (e.type === "keydown" && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); finish(); return; }
    if (e.target.closest(".tour-card")) return;
    if (!target || !(e.target===target || target.contains(e.target))) {
      if (e.type!=="input" && !(e.type==="keydown" && e.key==="Tab")) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (waitingForMenu && e.type==="click") { setTimeout(findTarget,40); return; }
    const s=steps[step];
    if (s.event==="schedule-added" || e.type!==s.event) return;
    if (s.accept && !s.accept(e)) {
      if (e.type==="keydown" && e.key==="Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    target=null;
    setTimeout(()=>{step++; if(step>=steps.length) finish(true); else showStep();}, 350);
  }
  window.addEventListener("antivergil-schedule-added",()=>{
    if (overlay.hidden || steps[step]?.event!=="schedule-added") return;
    target=null; setTimeout(()=>{step++;showStep();},180);
  });
  overlay.querySelector(".tour-exit").addEventListener("click", () => finish());
  window.addEventListener("popstate", () => { if (!overlay.hidden) finish(); });
  function start() {
    if (!overlay.hidden) return;
    if (document.body.dataset.view!=="browse") document.querySelector('.nav button[data-view="browse"]')?.click();
    overlay.hidden=false; step=0;
    document.addEventListener("click",handle,true);
    document.addEventListener("keydown",handle,true);
    document.addEventListener("input",handle,true);
    showStep();
  }
  const button=document.createElement("button");
  button.type="button"; button.className="tour-restart"; button.innerHTML='<span>Guide</span><span class="tour-restart-alert" aria-hidden="true">!</span>';
  let completed = false;
  try { completed = localStorage.getItem(key) === "done"; } catch {}
  if (!completed) {
    try {
      const user = JSON.parse(localStorage.getItem("cu-auth-user") || "null");
      const profile = user?.email ? window.AntivergilProfile?.read(user.email) : null;
      const completedAt = Date.parse(profile?.completedAt || 0);
      if (profile?.tourCompleted || (!Object.hasOwn(profile || {}, "tourCompleted") && completedAt && completedAt < Date.parse("2026-12-01T00:00:00Z"))) {
        localStorage.setItem(key, "done");
        completed = true;
      }
    } catch {}
  }
  let cloudCheckComplete = false;
  function cachedUser() {
    try { return JSON.parse(localStorage.getItem("cu-auth-user") || "null"); } catch { return null; }
  }
  function applyCompletion(value) {
    completed = Boolean(value);
    try { if (completed) localStorage.setItem(key, "done"); } catch {}
    button.hidden = completed;
    button.classList.toggle("is-incomplete", !completed);
    button.setAttribute("aria-label", completed ? "Open guide" : "Guide incomplete");
  }
  function persistTourCompletion() {
    const user = cachedUser();
    const profile = user?.email ? window.AntivergilProfile?.read(user.email) : null;
    const cloud = window.AntivergilScheduleCloud;
    if (!user || !profile || !cloud?.profile) return;
    const next = window.AntivergilProfile.save({ ...profile, tourCompleted: true });
    cloud.profile(user, window.AntivergilProfile.cloudPayload(next)).catch(() => {});
  }
  async function syncCloudCompletion() {
    const user = cachedUser();
    const cloud = window.AntivergilScheduleCloud;
    if (!user?.sub || !cloud?.profile) {
      cloudCheckComplete = true;
      return;
    }
    try {
      const result = await cloud.profile(user);
      if (result?.profile) window.AntivergilProfile?.rememberRemote?.(result.profile, user.email);
      if (result?.profile?.tourCompleted) {
        applyCompletion(true);
      } else if (completed) {
        persistTourCompletion();
      }
    } catch {
      // Offline or an expired session falls back to the local guide state.
    } finally {
      cloudCheckComplete = true;
    }
  }
  button.hidden = completed;
  button.classList.toggle("is-incomplete", !completed);
  button.setAttribute("aria-label", completed ? "Open guide" : "Guide incomplete");
  button.addEventListener("click",start);
  document.querySelector(".topbar-actions")?.append(button);
  window.addEventListener("resize",layout);
  window.addEventListener("scroll",layout,true);
  syncCloudCompletion().finally(() => {
    if (!completed && cloudCheckComplete) setTimeout(start, 800);
  });
})();
