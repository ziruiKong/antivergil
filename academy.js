/* Course modal "Academy" tab: free course sites, books and lecture videos for each course.
   Every item has a preview: a book cover, a site image, or a YouTube lecture that plays inline.
   Resources are matched by department and course number, so QMSS G4063 (old numbering) and
   QMSS GR5063 share one list. */
(function () {
  const T = { video: "Video", book: "Book", course: "Course", repo: "Class repo", listing: "Listing" };
  const gh = (repo) => `https://opengraph.githubassets.com/1/${repo}`;

  const DEPARTMENTS = {
    QMSS: {
      "010": [
        { type: "video", yt: "VPZD_aij8H0", title: "Introduction to Statistics", source: "MIT 18.650 · Lecture 1", url: "https://ocw.mit.edu/courses/18-650-statistics-for-applications-fall-2016/", note: "The full course is free on MIT OpenCourseWare." },
        { type: "book", img: "https://theeffectbook.net/files/cover.png", title: "The Effect", source: "Nick Huntington-Klein", url: "https://theeffectbook.net/", note: "Research design and causality, free online." },
        { type: "book", title: "Causal Inference: The Mixtape", source: "Scott Cunningham", url: "https://mixtape.scunning.com/", note: "Experiments, matching, DiD and RD with code." },
        { type: "video", yt: "yNaCudDVTkY", title: "Scott Cunningham on Causal Inference", source: "Interview · YouTube", url: "https://www.youtube.com/watch?v=yNaCudDVTkY", note: "The author of the Mixtape on how to think about causality." },
      ],
      "015": [
        { type: "video", yt: "7ArmBVF2dCs", title: "Linear Regression, Clearly Explained", source: "StatQuest", url: "https://www.youtube.com/watch?v=7ArmBVF2dCs", note: "Least squares, R² and p-values in one sitting." },
        { type: "book", img: "https://r4ds.hadley.nz/cover.jpg", title: "R for Data Science (2e)", source: "Wickham, Çetinkaya-Rundel & Grolemund", url: "https://r4ds.hadley.nz/", note: "Import, tidy, transform and visualize data in R." },
        { type: "book", title: "Regression and Other Stories: examples", source: "Gelman, Hill & Vehtari", url: "https://avehtari.github.io/ROS-Examples/", note: "Data and R code for every chapter." },
      ],
      "016": [
        { type: "video", yt: "zvd9oboayEc", title: "Forecasting: Getting started", source: "OTexts · Hyndman", url: "https://www.youtube.com/watch?v=zvd9oboayEc", note: "Video companion to the book's first chapter." },
        { type: "book", img: "https://otexts.com/fpp3/figs/fpp3_front_cover.jpg", title: "Forecasting: Principles and Practice (3e)", source: "Hyndman & Athanasopoulos", url: "https://otexts.com/fpp3/", note: "The standard free forecasting text, with the fpp3 R package." },
        { type: "book", title: "Causal Inference: The Mixtape", source: "Scott Cunningham", url: "https://mixtape.scunning.com/", note: "Panel data and difference-in-differences chapters." },
      ],
      "018": [
        { type: "video", yt: "FdnMWdICdRs", title: "Statistical Rethinking · The Golem of Prague", source: "Richard McElreath · Lecture 1", url: "https://github.com/rmcelreath/stat_rethinking_2024", note: "Opens a full course on modeling; the repo links every lecture." },
        { type: "book", title: "Regression and Other Stories: examples", source: "Gelman, Hill & Vehtari", url: "https://avehtari.github.io/ROS-Examples/", note: "GLMs, multilevel ideas and simulation in R." },
        { type: "book", img: "https://adv-r.hadley.nz/cover.png", title: "Advanced R (2e)", source: "Hadley Wickham", url: "https://adv-r.hadley.nz/", note: "For the statistical-computing half of the course." },
      ],
      "062": [
        { type: "video", yt: "JAB_plj2rbA", title: "CS224W · Why Graphs", source: "Stanford · Lecture 1.1", url: "https://web.stanford.edu/class/cs224w/", note: "Stanford's graph course; slides and notebooks on the site." },
        { type: "book", img: "https://networksciencebook.com/images/networksciencebook.jpg", title: "Network Science", source: "Albert-László Barabási", url: "https://networksciencebook.com/", note: "Free interactive textbook on network structure." },
        { type: "course", title: "CS224W 2021 archive", source: "Stanford SNAP", url: "https://snap.stanford.edu/class/cs224w-2021/", note: "An archived term with full materials." },
      ],
      "063": [
        { type: "video", yt: "r6-3_bdcofg", title: "Honest Data Visualization", source: "Kieran Healy · UMBC", url: "https://www.youtube.com/watch?v=r6-3_bdcofg", note: "A talk by the author of the socviz book." },
        { type: "book", img: "https://clauswilke.com/dataviz/cover.png", title: "Fundamentals of Data Visualization", source: "Claus O. Wilke", url: "https://clauswilke.com/dataviz/", note: "Design rules for honest, readable charts." },
        { type: "book", img: "https://socviz.co/assets/cover/dv-cover-2e.png", title: "Data Visualization: A Practical Introduction", source: "Kieran Healy", url: "https://socviz.co/", note: "ggplot2 for social scientists." },
        { type: "repo", img: gh("vrp/data-viz"), title: "QMSS G4063 class repository", source: "GitHub", url: "https://github.com/vrp/data-viz", note: "An earlier QMSS term's assignments and GitHub workflow." },
      ],
      "065": [
        { type: "video", yt: "iwVqiiXYeC4", title: "Statistical Rethinking · Multilevel Models", source: "Richard McElreath · Lecture 12", url: "https://github.com/rmcelreath/stat_rethinking_2024", note: "Part of a full Bayesian course; the repo links every lecture." },
        { type: "book", img: "https://www.bayesrulesbook.com/chapters/figs/index/book_cover.jpeg", title: "Bayes Rules!", source: "Johnson, Ott & Dogucu", url: "https://www.bayesrulesbook.com/", note: "An approachable Bayesian modeling text in R." },
        { type: "repo", img: gh("rmcelreath/stat_rethinking_2024"), title: "Statistical Rethinking course repo", source: "GitHub", url: "https://github.com/rmcelreath/stat_rethinking_2024", note: "Slides, homework and the lecture playlist." },
      ],
      "067": [
        { type: "video", yt: "rmVRLeJRkl4", title: "CS224N · Intro & Word Vectors", source: "Stanford · Lecture 1", url: "https://web.stanford.edu/class/cs224n/", note: "Stanford's NLP course; slides and notes on the site." },
        { type: "book", img: "https://www.tidytextmining.com/images/cover.png", title: "Text Mining with R", source: "Silge & Robinson", url: "https://www.tidytextmining.com/", note: "Tidy text, sentiment and topic models." },
        { type: "book", title: "Speech and Language Processing (3e draft)", source: "Jurafsky & Martin", url: "https://web.stanford.edu/~jurafsky/slp3/", note: "The reference NLP textbook, free online." },
      ],
      "069": [
        { type: "video", yt: "_T8LGqJtuGc", title: "pandas in 10 minutes", source: "Wes McKinney · PyData", url: "https://www.youtube.com/watch?v=_T8LGqJtuGc", note: "A walkthrough from pandas' creator." },
        { type: "repo", img: gh("marco-morales/QMSS-GR5069_Spring2024"), title: "GR5069 class repository (Spring 2024)", source: "Marco Morales · GitHub", url: "https://github.com/marco-morales/QMSS-GR5069_Spring2024", note: "Course outline, code and readings." },
        { type: "book", img: "https://wesmckinney.com/book/images/cover.png", title: "Python for Data Analysis (3e)", source: "Wes McKinney", url: "https://wesmckinney.com/book/", note: "pandas from its author, free online." },
      ],
      "070": [
        { type: "video", yt: "0K6e3E2BpaE", title: "Geocomputation with R", source: "Robin Lovelace · OpenGeoHub", url: "https://www.youtube.com/watch?v=0K6e3E2BpaE", note: "A lecture from one of the book's authors." },
        { type: "book", img: "https://r-spatial.org/book/images/cover.jpg", title: "Spatial Data Science", source: "Pebesma & Bivand", url: "https://r-spatial.org/book/", note: "sf, stars and spatial statistics in R." },
        { type: "book", img: "https://r.geocompx.org/images/cover2.png", title: "Geocomputation with R", source: "Lovelace, Nowosad & Muenchow", url: "https://r.geocompx.org/", note: "Hands-on mapping and spatial data handling." },
      ],
      "072": [
        { type: "video", yt: "CHhwJjR0mZA", title: "Data Structures and Dynamic Arrays", source: "MIT 6.006 · Lecture 2", url: "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/", note: "The full course is free on MIT OpenCourseWare." },
        { type: "book", img: "https://adv-r.hadley.nz/cover.png", title: "Advanced R (2e)", source: "Hadley Wickham", url: "https://adv-r.hadley.nz/", note: "Vectors, lists, functions and objects in R." },
        { type: "book", img: "https://r4ds.hadley.nz/cover.jpg", title: "R for Data Science (2e)", source: "r4ds.hadley.nz", url: "https://r4ds.hadley.nz/", note: "Rectangling, joins and working with APIs." },
      ],
      "073": [
        { type: "video", yt: "LvySJGj-88U", title: "Statistical Learning · Opening Remarks", source: "Hastie & Tibshirani · Stanford", url: "https://www.statlearning.com/", note: "Video course for the ISLR book; the book is free." },
        { type: "video", yt: "EuBBz3bI-aA", title: "Bias and Variance", source: "StatQuest", url: "https://www.youtube.com/watch?v=EuBBz3bI-aA", note: "The core trade-off behind every model." },
        { type: "video", yt: "_L39rN6gz7Y", title: "Decision and Classification Trees", source: "StatQuest", url: "https://www.youtube.com/watch?v=_L39rN6gz7Y", note: "The building block for random forests and boosting." },
      ],
      "074": [
        { type: "video", yt: "VMj-3S1tku0", title: "Building micrograd", source: "Andrej Karpathy · Zero to Hero", url: "https://karpathy.ai/zero-to-hero.html", note: "Backpropagation from scratch; the series ends with a small GPT." },
        { type: "video", yt: "aircAruvnKk", title: "But what is a neural network?", source: "3Blue1Brown", url: "https://www.3blue1brown.com/topics/neural-networks", note: "Visual intuition for deep learning." },
        { type: "video", yt: "rmVRLeJRkl4", title: "CS224N · Intro & Word Vectors", source: "Stanford · Lecture 1", url: "https://web.stanford.edu/class/cs224n/", note: "Transformers and project ideas later in the course." },
      ],
    },
  };

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  function parse(code) {
    const match = String(code || "").toUpperCase().match(/^([A-Z]{2,5})\s+[A-Z]{0,2}(\d{4})/);
    return match ? { dept: match[1], key: match[2].slice(-3) } : null;
  }

  function resourcesFor(code) {
    const parsed = parse(code);
    const items = parsed && DEPARTMENTS[parsed.dept]?.[parsed.key];
    return items ? { dept: parsed.dept, items } : null;
  }

  // ---- Display shelf: book covers, video case fronts and framed sites, all facing out.
  // Hovering an object shows a small preview card beside it; videos play above the shelf.
  const hash = (value) => [...String(value)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  // Cloth bindings: [cloth, lettering]. Dark cloth gets gold foil, light cloth gets ink.
  const BINDINGS = [["#2f4a3a", "foil"], ["#7a2e2a", "foil"], ["#23324a", "foil"], ["#c9b68c", "#2a2620"],
    ["#e6dfcd", "#2a2620"], ["#4f4262", "foil"], ["#3a3833", "foil"], ["#9c6a3a", "foil"]];
  // Printed inserts behind clear plastic: [insert, ink].
  const SLEEVES = [["#1f2a44", "#f2efe6"], ["#b23a2e", "#fbf4ea"], ["#e3b23c", "#1d1d1b"], ["#2b5d5a", "#eef3ef"], ["#f1efe8", "#1d1d1b"], ["#3a2f4f", "#efe9f5"]];
  const thumb = (item) => item.yt ? `https://i.ytimg.com/vi/${item.yt}/mqdefault.jpg` : item.img || "";
  const panels = new Map();

  // Every object faces out, like a shop display: book covers, video case fronts, framed sites.
  function front(item, i) {
    const h = hash(item.title);
    const tip = `${item.title} · ${item.source}`;
    if (item.type === "video") {
      const [sleeve, ink] = SLEEVES[h % SLEEVES.length];
      return `<button class="ac-item ac-dvd" type="button" data-ac-i="${i}" aria-label="Play ${esc(tip)}" style="--sleeve:${sleeve};--ink:${ink}">
        <span class="ac-dvd-hinge" aria-hidden="true"></span>
        <span class="ac-dvd-insert">
          <span class="ac-dvd-top"><i aria-hidden="true">▶</i>${esc(item.source)}</span>
          <span class="ac-dvd-art" style="background-image:url('${esc(thumb(item))}')"></span>
          <span class="ac-dvd-title">${esc(item.title)}</span>
        </span>
      </button>`;
    }
    if (item.type === "book") {
      const [cloth, letter] = BINDINGS[h % BINDINGS.length];
      return `<a class="ac-item ac-book" href="${esc(item.url)}" target="_blank" rel="noopener" data-ac-i="${i}" aria-label="${esc(tip)}" style="--cloth:${cloth};--letter:${letter === "foil" ? "#d9b866" : letter}">
        <span class="ac-book-cover">
          <span class="ac-book-plate"><b>${esc(item.title)}</b><small>${esc(item.source)}</small></span>
          ${item.img ? `<img src="${esc(item.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-academy-fallback>` : ""}
        </span>
      </a>`;
    }
    return `<a class="ac-item ac-frame" href="${esc(item.url)}" target="_blank" rel="noopener" data-ac-i="${i}" aria-label="${esc(tip)}">
      <span class="ac-frame-pic">${item.img ? `<img src="${esc(item.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-academy-fallback>` : ""}<span class="ac-frame-plate"><small>${esc(T[item.type] || item.type)}</small><b>${esc(item.title)}</b></span></span>
    </a>`;
  }

  // The object itself shows the cover, so the hover card only carries the words.
  function peekHTML(item) {
    return `<span class="academy-meta"><b>${esc(T[item.type] || item.type)}</b> · ${esc(item.source)}</span>
      <b class="ac-peek-title">${esc(item.title)}</b>
      ${item.note ? `<p>${esc(item.note)}</p>` : ""}
      <small class="ac-peek-hint">${item.yt ? "Click to play here" : "Click to open ↗"}</small>`;
  }

  function panelHTML(code) {
    const found = resourcesFor(code);
    if (!found) return "";
    const id = `ac-${hash(code)}`;
    panels.set(id, found.items);
    return `<div class="academy-panel" data-ac-panel="${id}">
      <header class="academy-panel-head"><h3>Learn ahead</h3><span>${found.items.length} picks · drag to rearrange</span></header>
      <div class="ac-stage" hidden></div>
      <div class="ac-case-room">
        <div class="ac-shelf" role="list">${found.items.map((item, i) => `<div role="listitem" class="ac-slot">${front(item, i)}</div>`).join("")}</div>
        <div class="ac-ledge" aria-hidden="true"></div>
        <div class="ac-peek" aria-hidden="true" hidden></div>
      </div>
      <p class="academy-disclaimer">Free public resources, not official course materials. Videos play here; books and sites open in a new tab.</p>
    </div>`;
  }

  // Preview card beside the hovered object, kept inside the shelf area.
  function peek(button) {
    if (button.closest(".is-sorting")) return;
    const panel = button.closest("[data-ac-panel]");
    const items = panel && panels.get(panel.dataset.acPanel);
    const item = items?.[Number(button.dataset.acI)];
    const card = panel?.querySelector(".ac-peek");
    if (!item || !card) return;
    if (card.dataset.for !== button.dataset.acI) {
      card.innerHTML = peekHTML(item);
      card.dataset.for = button.dataset.acI;
    }
    card.hidden = false;
    const room = panel.querySelector(".ac-case-room").getBoundingClientRect();
    const r = button.getBoundingClientRect();
    const width = 210;
    let left = r.right - room.left + 16;
    if (left + width > room.width - 8) left = r.left - room.left - width - 16;
    card.style.left = `${Math.max(8, left)}px`;
    card.classList.remove("is-in");
    void card.offsetWidth;
    card.classList.add("is-in");
  }
  function unpeek(panel) {
    const card = panel?.querySelector(".ac-peek");
    if (card) { card.hidden = true; card.dataset.for = ""; }
  }

  function play(panel, index) {
    const items = panels.get(panel.dataset.acPanel) || [];
    const item = items[index];
    if (!item?.yt) return;
    const stage = panel.querySelector(".ac-stage");
    stage.hidden = false;
    stage.innerHTML = `<iframe class="academy-frame" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.yt)}?autoplay=1&rel=0" title="${esc(item.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
      <button type="button" class="ac-stage-close" data-ac-stop aria-label="Stop video">×</button>`;
    panel.querySelectorAll(".ac-dvd.is-playing").forEach((node) => node.classList.remove("is-playing"));
    panel.querySelector(`.ac-item[data-ac-i="${index}"]`)?.classList.add("is-playing");
    unpeek(panel);
    stage.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  document.addEventListener("mouseover", (event) => {
    const item = event.target.closest?.(".ac-item");
    if (item) peek(item);
  });
  document.addEventListener("mouseout", (event) => {
    const item = event.target.closest?.(".ac-item");
    if (item && !item.contains(event.relatedTarget)) unpeek(item.closest("[data-ac-panel]"));
  });
  document.addEventListener("focusin", (event) => {
    const item = event.target.closest?.(".ac-item");
    if (item) peek(item);
  });
  document.addEventListener("focusout", (event) => {
    const item = event.target.closest?.(".ac-item");
    if (item) unpeek(item.closest("[data-ac-panel]"));
  });
  document.addEventListener("click", (event) => {
    const panel = event.target.closest("[data-ac-panel]");
    if (!panel) return;
    if (event.target.closest("[data-ac-stop]")) {
      const stage = panel.querySelector(".ac-stage");
      stage.hidden = true;
      stage.innerHTML = "";
      panel.querySelectorAll(".ac-dvd.is-playing").forEach((node) => node.classList.remove("is-playing"));
      return;
    }
    const button = event.target.closest(".ac-dvd");
    if (button) play(panel, Number(button.dataset.acI));
  });
  document.addEventListener("error", (event) => {
    const img = event.target;
    if (img?.matches?.("img[data-academy-fallback]")) img.remove();
  }, true);

  // ---- Rearranging: drag any object along the shelf; the others slide out of its way.
  // The order is not saved, so a refresh puts everything back.
  let drag = null;
  let swallowClick = false;
  const slide = (slots, before) => slots.forEach((slot) => {
    const dx = before.get(slot) - slot.getBoundingClientRect().left;
    if (!dx) return;
    slot.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.22, 1, .36, 1)" });
  });
  document.addEventListener("pointerdown", (event) => {
    const item = event.button === 0 && event.target.closest?.(".ac-shelf .ac-item");
    if (!item) return;
    drag = { item, slot: item.closest(".ac-slot"), shelf: item.closest(".ac-shelf"), id: event.pointerId, x: event.clientX, base: 0, moving: false };
  });
  document.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    let dx = event.clientX - drag.x;
    if (!drag.moving) {
      if (Math.abs(dx) < 6) return;
      drag.moving = true;
      drag.item.setPointerCapture?.(event.pointerId);
      drag.item.classList.add("is-dragging");
      drag.shelf.classList.add("is-sorting");
      unpeek(drag.item.closest("[data-ac-panel]"));
    }
    event.preventDefault();
    // Swap with a neighbour once the dragged object's centre passes the neighbour's centre.
    const slots = [...drag.shelf.querySelectorAll(".ac-slot")];
    const rect = drag.slot.getBoundingClientRect();
    const centre = rect.left + rect.width / 2 + dx - drag.base;
    const index = slots.indexOf(drag.slot);
    const next = slots[index + 1];
    const prev = slots[index - 1];
    let target = null;
    if (next) { const r = next.getBoundingClientRect(); if (centre > r.left + r.width / 2) target = ["after", next]; }
    if (!target && prev) { const r = prev.getBoundingClientRect(); if (centre < r.left + r.width / 2) target = ["before", prev]; }
    if (target) {
      const others = slots.filter((slot) => slot !== drag.slot);
      const before = new Map(others.map((slot) => [slot, slot.getBoundingClientRect().left]));
      const oldLeft = rect.left;
      target[1][target[0]](drag.slot);
      drag.base += drag.slot.getBoundingClientRect().left - oldLeft;
      slide(others, before);
    }
    dx = event.clientX - drag.x - drag.base;
    drag.item.style.transform = `translate(${dx}px, -18px) rotate(${Math.max(-6, Math.min(6, (event.movementX || 0) * .6))}deg)`;
  }, { passive: false });
  const drop = (event) => {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    const { item, shelf, moving } = drag;
    drag = null;
    if (!moving) return;
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 0);
    item.classList.remove("is-dragging");
    item.classList.add("is-settling");
    item.style.transform = "";
    shelf.classList.remove("is-sorting");
    setTimeout(() => item.classList.remove("is-settling"), 420);
  };
  document.addEventListener("pointerup", drop);
  document.addEventListener("pointercancel", drop);
  // A drag is not a click: don't open the book or play the video when it ends.
  document.addEventListener("click", (event) => {
    if (swallowClick && event.target.closest?.(".ac-shelf")) { event.preventDefault(); event.stopImmediatePropagation(); swallowClick = false; }
  }, true);
  document.addEventListener("dragstart", (event) => {
    if (event.target.closest?.(".ac-shelf")) event.preventDefault();
  });

  window.AntivergilAcademy = { resourcesFor, panelHTML };
})();
