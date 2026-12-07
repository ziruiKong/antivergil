(() => {
  const motion = matchMedia("(prefers-reduced-motion: no-preference)").matches;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* Nav: border once scrolled, highlight the section in view. */
  const nav = $("[data-nav]");
  addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 8), { passive: true });
  const links = new Map($$(".ft-links a").map((a) => [a.getAttribute("href").slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) links.forEach((a, id) => a.classList.toggle("active", id === e.target.id));
  }, { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  /* Reveal on scroll. */
  const reveal = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("in");
      reveal.unobserve(e.target);
    }
  }, { threshold: .12 });
  $$(".reveal").forEach((n) => reveal.observe(n));

  /* Count-up numbers. */
  const fmt = new Intl.NumberFormat("en-US");
  const counter = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      counter.unobserve(e.target);
      const end = Number(e.target.dataset.countup);
      if (!motion) continue;
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 1600);
        e.target.textContent = fmt.format(Math.round(end * (1 - Math.pow(1 - p, 4))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }, { threshold: .6 });
  $$("[data-countup]").forEach((n) => counter.observe(n));


  /* Lab: switch between three real views of the Lab. */
  const lab = $("[data-lab]");
  if (lab) {
    const tabs = $$("[data-lab-tab]", lab);
    const shots = $$("[data-lab-shot]", lab);
    const show = (key) => {
      tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.labTab === key)));
      shots.forEach((s) => s.classList.toggle("on", s.dataset.labShot === key));
    };
    tabs.forEach((t) => t.addEventListener("click", () => show(t.dataset.labTab)));
  }
})();
