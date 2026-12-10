(function () {
  const store = window.AntivergilProfile;
  const stepsHost = document.querySelector("#profile-steps");
  const progressFill = document.querySelector("#profile-progress-fill");
  const progressRoot = progressFill?.closest(".profile-progress");
  const localOnboardingPreview = ["localhost", "127.0.0.1"].includes(location.hostname)
    && new URLSearchParams(location.search).get("preview") === "onboarding";
  const currentYear = new Date().getFullYear();
  const startYearOptions = Array.from({ length: 10 }, (_, index) => currentYear - 7 + index);
  const graduationYearOptions = Array.from({ length: 11 }, (_, index) => currentYear - 2 + index);
  const avatarChoices = [
    ["Landscape", "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=256"],
    ["Landscape", "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=256"],
    ["Landscape", "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=256"],
    ["Animal", "https://images.unsplash.com/photo-1517849845537-4d257902454a?w=256"],
    ["Animal", "https://images.unsplash.com/photo-1574158622682-e40e69881006?w=256"],
    ["Animal", "https://images.unsplash.com/photo-1518791841217-8f162f1e1131?w=256"],
    ["Landscape", "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=256"],
    ["Landscape", "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=256"],
    ["Animal", "https://images.unsplash.com/photo-1474511320723-9a56873867b5?w=256"],
    ["Animal", "https://images.unsplash.com/photo-1437622368342-7a3d73a34c8f?w=256"],
    ["Animal", "https://images.unsplash.com/photo-1444464666168-49d633b86797?w=256"],
    ["Object", "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=256"],
    ["Object", "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=256"],
  ];
  const avatarBuilderOptions = {
    hairVariant: [
      "short01", "short02", "short03", "short04", "short05", "short06", "short07", "short08",
      "short09", "short10", "short11", "short12", "short13", "short14", "short15", "short16",
      "short17", "short18", "short19", "long01", "long02", "long03", "long04", "long05", "long06",
      "long07", "long08", "long09", "long10", "long11", "long12", "long13", "long14", "long15",
      "long16", "long17", "long18", "long19", "long20", "long21", "long22", "long23", "long24",
      "long25", "long26",
    ],
    eyesVariant: Array.from({ length: 26 }, (_, index) => `variant${String(index + 1).padStart(2, "0")}`),
    eyebrowsVariant: Array.from({ length: 15 }, (_, index) => `variant${String(index + 1).padStart(2, "0")}`),
    mouthVariant: Array.from({ length: 30 }, (_, index) => `variant${String(index + 1).padStart(2, "0")}`),
    glassesVariant: ["none", "variant01", "variant02", "variant03", "variant04", "variant05"],
    earringsVariant: ["none", "variant01", "variant02", "variant03", "variant04", "variant05"],
    detailsVariant: ["none", "freckles", "blush", "birthmark", "mustache"],
    hairColor: ["171412", "4d2d1b", "7a3f24", "b77b45", "d9bc7a", "7a6d65", "c4c4c4", "2f6f6b", "385786", "664c7a"],
    skinColor: ["f5d0b5", "e8b894", "cf956d", "ad7048", "81512f", "5d3924", "f1c1a3", "d9a27f"],
    backgroundColor: ["f2efe6", "e9e6dd", "dfded8", "dfeadc", "e5edf6", "f5e6dc", "f0e4f2", "1f2327", "transparent"],
  };
  const avatarBuilderLabels = {
    hairVariant: {
      short01: "Side part", short02: "Tousled crop", short03: "Wavy crop", short04: "Short crop",
      short05: "Top knot", short06: "Long fringe", short07: "Messy side", short08: "Tapered crop",
      short09: "Layered short", short10: "Center part", short11: "Side swept", short12: "Mini side",
      short13: "Clean crop", short14: "Slick side", short15: "Faux hawk", short16: "Spiky",
      short17: "Curly crop", short18: "Curly top", short19: "Buzz cut", long01: "Classic bob",
      long02: "Wavy bob", long03: "Flower crown", long04: "Side bangs", long05: "Long bob",
      long06: "Long curls", long07: "Blunt bangs", long08: "Braided crown", long09: "Shoulder waves",
      long10: "Top bun", long11: "High bun", long12: "Side bun", long13: "Double buns",
      long14: "Low pigtails", long15: "High pigtails", long16: "Side braid", long17: "Short curls",
      long18: "Side flower", long19: "Ponytail", long20: "Curtain fringe", long21: "Curly bangs",
      long22: "Big curls", long23: "Space buns", long24: "Curly shoulder", long25: "Slick bun",
      long26: "Straight fringe",
    },
    eyesVariant: {
      variant01: "Wide round", variant02: "Bright side", variant03: "Curious up", variant04: "Narrow calm",
      variant05: "Sleepy soft", variant06: "Side glance", variant07: "Surprised", variant08: "Round side",
      variant09: "Wide curious", variant10: "Playful round", variant11: "Soft round", variant12: "Downcast",
      variant13: "Side sleepy", variant14: "Narrow gaze", variant15: "Glance up", variant16: "Cool side",
      variant17: "Low gaze", variant18: "Unimpressed", variant19: "Happy closed", variant20: "Peaceful closed",
      variant21: "Wink", variant22: "Side eye", variant23: "Big side", variant24: "Inquisitive",
      variant25: "Alarmed", variant26: "Confident side",
    },
    eyebrowsVariant: {
      variant01: "Bold straight", variant02: "Soft outward", variant03: "Soft straight", variant04: "Confident arch",
      variant05: "Rounded arch", variant06: "Raised thin", variant07: "Worried arch", variant08: "Raised",
      variant09: "Curved", variant10: "Relaxed flat", variant11: "High arch", variant12: "Inner raised",
      variant13: "Concerned", variant14: "Slim arch", variant15: "Soft angled",
    },
    mouthVariant: {
      variant01: "Small smile", variant02: "Neutral", variant03: "Tiny smile", variant04: "Straight",
      variant05: "Warm smile", variant06: "Rosy smile", variant07: "Surprised", variant08: "Calm",
      variant09: "Half smile", variant10: "Concerned", variant11: "Gritted teeth", variant12: "Tongue out",
      variant13: "Open frown", variant14: "Speaking", variant15: "Open gasp", variant16: "Playful tongue",
      variant17: "Serious", variant18: "O-shaped", variant19: "Closed smile", variant20: "Side smile",
      variant21: "Soft grin", variant22: "Wide grin", variant23: "Big smile", variant24: "Tongue grin",
      variant25: "Laughing", variant26: "Toothy smirk", variant27: "Open laugh", variant28: "Cheeky tongue",
      variant29: "Smirk", variant30: "Talking smile",
    },
    glassesVariant: { none: "None", variant01: "Sunglasses", variant02: "Round frames", variant03: "Wire glasses", variant04: "Aviators", variant05: "Reading glasses" },
    earringsVariant: { none: "None", variant01: "Statement", variant02: "Pearl stud", variant03: "Gold hoop", variant04: "Small stud", variant05: "Double stud" },
    detailsVariant: { none: "None", freckles: "Freckles", blush: "Blush", birthmark: "Birthmark", mustache: "Mustache" },
  };
  const avatarBuilderDefault = {
    hairVariant: "short05", eyesVariant: "variant07", eyebrowsVariant: "variant03",
    mouthVariant: "variant08", glassesVariant: "none", earringsVariant: "none",
    detailsVariant: "none", hairColor: "4d2d1b", skinColor: "e8b894",
    backgroundColor: "e9e6dd", flip: "none",
  };
  function generatedAvatar() {
    const pick = (items) => items[Math.floor(Math.random() * items.length)];
    return `https://api.dicebear.com/9.x/adventurer/png?${new URLSearchParams({
      seed: `antivergil-${Math.random().toString(36).slice(2, 10)}`,
      size: "256",
      hair: pick(["short05", "short10", "short15", "long01", "long19"]),
      hairColor: pick(["171412", "4d2d1b", "7a3f24", "2f6f6b", "385786"]),
      skinColor: pick(["f5d0b5", "e8b894", "cf956d", "ad7048", "81512f"]),
      eyes: pick(["variant07", "variant15", "variant19", "variant25"]),
      eyebrows: pick(["variant03", "variant05", "variant11"]),
      mouth: pick(["variant08", "variant23", "variant26"]),
      backgroundColor: pick(["f2efe6", "e9e6dd", "dfeadc", "e5edf6"]),
    })}`;
  }
  function avatarBuilderUrl(builder) {
    const params = new URLSearchParams({
      seed: "antivergil-avatar",
      size: "256",
      hair: builder.hairVariant,
      hairColor: builder.hairColor,
      skinColor: builder.skinColor,
      eyes: builder.eyesVariant,
      eyebrows: builder.eyebrowsVariant,
      mouth: builder.mouthVariant,
      backgroundColor: builder.backgroundColor,
    });
    if (builder.flip === "horizontal") params.set("flip", "true");
    for (const [key, probability] of [
      ["glassesVariant", "glassesProbability", "glasses"],
      ["earringsVariant", "earringsProbability", "earrings"],
      ["detailsVariant", "featuresProbability", "features"],
    ]) {
      if (builder[key] !== "none") {
        params.set(probability.slice(0, -"Probability".length), builder[key]);
        params.set(probability, "100");
      }
    }
    return `https://api.dicebear.com/9.x/adventurer/png?${params}`;
  }
  function avatarOptionLabel(key, value) {
    return avatarBuilderLabels[key]?.[value]
      || (value === "none" ? "None" : String(value).replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));
  }
  function builderFromUrl(value) {
    const builder = { ...avatarBuilderDefault };
    try {
      const url = new URL(value);
      if (url.hostname !== "api.dicebear.com") return builder;
      const params = url.searchParams;
      for (const [param, key] of [
        ["hair", "hairVariant"], ["eyes", "eyesVariant"], ["eyebrows", "eyebrowsVariant"],
        ["mouth", "mouthVariant"], ["glasses", "glassesVariant"], ["earrings", "earringsVariant"],
        ["features", "detailsVariant"], ["hairColor", "hairColor"], ["skinColor", "skinColor"],
        ["backgroundColor", "backgroundColor"],
      ]) {
        if (params.has(param)) builder[key] = params.get(param);
      }
      builder.flip = params.get("flip") === "true" ? "horizontal" : "none";
    } catch {}
    return builder;
  }
  let user = null;
  try { user = JSON.parse(localStorage.getItem("cu-auth-user") || "null"); } catch {}
  if (!user?.email) {
    try {
      const entry = document.cookie.split("; ").find((item) => item.startsWith("antivergil-auth="));
      user = entry ? JSON.parse(decodeURIComponent(entry.slice("antivergil-auth=".length))) : null;
      if (user?.email) localStorage.setItem("cu-auth-user", JSON.stringify(user));
    } catch {}
  }
  if (localOnboardingPreview) {
    const previewSchool = new URLSearchParams(location.search).get("school");
    user = {
      email: previewSchool === "miami" || previewSchool === "oxford" ? "preview@miamioh.edu" : "preview@student.ubc.ca",
      name: "Preview Student",
      sub: "local-onboarding-preview",
    };
  }

  if (!user?.email || !store) {
    try { sessionStorage.setItem("antivergil-next", "/onboarding/"); } catch {}
    location.replace("/login/");
    return;
  }

  const institution = store.institutionForEmail(user.email);
  const existing = localOnboardingPreview ? null : store.readDraft(user.email);
  const schoolOptions = store.schoolOptionsFor(existing?.stage || "", institution);
  const majorOptions = store.majorOptionsFor(institution);
  const interests = store.interestsFor(institution);
  const initialAvatarUrl = existing?.avatarUrl && !store.parseForestHeroAvatar?.(existing.avatarUrl)
    ? existing.avatarUrl
    : generatedAvatar();
  const state = {
    institution,
    stage: existing?.stage || "",
    school: schoolOptions.some((item) => item.id === existing?.school) ? existing.school : "",
    major: majorOptions.some((item) => item.id === existing?.major) ? existing.major : "",
    interests: Array.isArray(existing?.interests)
      ? existing.interests.filter((id) => interests.some((item) => item.id === id))
      : [],
    workload: existing?.workload || "",
    startYear: Number(existing?.startYear) || 0,
    graduationYear: Number(existing?.graduationYear) || 0,
    avatarUrl: initialAvatarUrl,
    avatarConfirmed: Boolean(existing?.avatarUrl),
    builderOpen: false,
    builder: builderFromUrl(initialAvatarUrl),
    step: existing ? 6 : 0,
    majorQuery: "",
  };

  document.body.dataset.institution = institution;
  document.title = institution === "miami" ? "Antivergil · Miami Oxford" : "Antivergil";
  const contextName = document.querySelector("#profile-school-context-name");
  const contextMark = document.querySelector("#profile-school-context-mark");
  if (contextName) contextName.textContent = store.institutionLabel(institution);
  if (contextMark) {
    const logo = institution === "miami" ? "/assets/miami-logo.png" : "/assets/columbia-crown.jpg";
    contextMark.classList.add("has-logo");
    contextMark.innerHTML = `<img src="${logo}" alt="">`;
  }

  const esc = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function choicesForStage(items) {
    return items.filter((item) => !item.stages || item.stages.includes(state.stage));
  }

  function majorsForSelection() {
    const allowedMajors = store.schoolMajorsFor(state.institution)?.[state.school];
    return choicesForStage(majorOptions).filter((item) => !allowedMajors || allowedMajors.includes(item.id));
  }

  function choiceMarkup(item, selected, extra = "") {
    return `<button class="profile-choice${selected ? " is-selected" : ""}" type="button" data-${extra || "choice"}="${esc(item.id)}" aria-pressed="${selected}">${esc(item.label)}</button>`;
  }

  function builderPicker(key, label) {
    const value = state.builder[key];
    return `<div class="profile-builder-field">
      <span>${esc(label)}</span>
      <details class="profile-builder-picker">
        <summary><span>${esc(avatarOptionLabel(key, value))}</span><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
        <div>${avatarBuilderOptions[key].map((option) => `<button type="button" class="${option === value ? "active" : ""}" data-builder-option-key="${key}" data-builder-option-value="${option}">${esc(avatarOptionLabel(key, option))}</button>`).join("")}</div>
      </details>
    </div>`;
  }

  function builderSwatches(key, label) {
    const customColor = state.builder[key] === "transparent" ? "f2efe6" : state.builder[key];
    return `<div class="profile-builder-field profile-builder-colors">
      <span>${esc(label)}</span>
      <div class="profile-builder-swatches">
        ${avatarBuilderOptions[key].map((value) => `<button type="button" class="profile-builder-swatch${state.builder[key] === value ? " is-selected" : ""}" data-builder-color-key="${key}" data-builder-color="${value}" style="${value === "transparent" ? "--swatch:repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 50% / 10px 10px" : `--swatch:#${value}`}" aria-label="${esc(label)} ${value}" aria-pressed="${state.builder[key] === value}">${value === "transparent" ? "×" : ""}</button>`).join("")}
      </div>
      <label class="profile-builder-custom-color${avatarBuilderOptions[key].includes(state.builder[key]) ? "" : " is-active"}" style="--custom-color:#${esc(customColor)}" title="Custom ${esc(label.toLowerCase())}">
        <input type="color" data-builder-color-input="${key}" value="#${esc(customColor)}" aria-label="Custom ${esc(label.toLowerCase())}">
      </label>
    </div>`;
  }

  const COLOR_TABS = [["hairColor", "Hair"], ["skinColor", "Skin"], ["backgroundColor", "Background"]];
  function swatchCss(key) {
    const value = state.builder[key];
    return value === "transparent" ? "repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 50% / 8px 8px" : `#${value}`;
  }
  function builderColorPanel() {
    const active = COLOR_TABS.some(([key]) => key === state.colorTab) ? state.colorTab : "hairColor";
    const label = COLOR_TABS.find(([key]) => key === active)[1];
    return `<div class="profile-builder-color-panel">
      <div class="profile-builder-color-tabs" role="tablist" aria-label="Colors">
        ${COLOR_TABS.map(([key, name]) => `<button type="button" role="tab" class="${key === active ? "is-active" : ""}" data-builder-color-tab="${key}" aria-selected="${key === active}"><i style="--swatch:${swatchCss(key)}"></i>${esc(name)}</button>`).join("")}
      </div>
      ${builderSwatches(active, `${label} color`)}
    </div>`;
  }
  function refreshColorTab(key) {
    document.querySelector(`[data-builder-color-tab="${key}"] i`)?.style.setProperty("--swatch", swatchCss(key));
  }

  function updateBuilderPreview() {
    const preview = document.querySelector("[data-builder-preview]");
    if (preview) preview.src = avatarBuilderUrl(state.builder);
  }

  function activePanel(index) {
    if (index === 0) {
      return `
        <h2 tabindex="-1">What stage are you studying at ${esc(store.institutionLabel(state.institution))}?</h2>
        <div class="profile-options">
          <button class="profile-choice${state.stage === "undergraduate" ? " is-selected" : ""}" type="button" data-stage="undergraduate">
            Undergraduate
          </button>
          <button class="profile-choice${state.stage === "graduate" ? " is-selected" : ""}" type="button" data-stage="graduate">
            Graduate
          </button>
        </div>`;
    }
    if (index === 1) {
      const schools = store.schoolOptionsFor(state.stage, state.institution);
      return `
        <h2 tabindex="-1">${state.institution === "miami" ? "Which Miami college are you in?" : "Which school are you in?"}</h2>
        <div class="profile-options">
          ${schools.map((school) => choiceMarkup(school, state.school === school.id, "school")).join("")}
        </div>`;
    }
    if (index === 2) {
      const majors = majorsForSelection();
      return `
        <h2 tabindex="-1">What do you study?</h2>
        <p class="profile-major-context">Fields for ${esc(store.schoolLabel(state))}</p>
        <input class="profile-major-search" id="profile-major-search" type="search" value="${esc(state.majorQuery)}" placeholder="Find your major or field" autocomplete="off">
        <div class="profile-major-grid" id="profile-major-grid">
          ${majors.filter((item) => item.label.toLowerCase().includes(state.majorQuery.toLowerCase())).map((major) => choiceMarkup(major, state.major === major.id, "major")).join("") || `<p class="profile-major-empty">No matching field for this school.</p>`}
        </div>`;
    }
    if (index === 3) {
      return `
        <h2 tabindex="-1">What are you curious about?</h2>
        <div class="profile-interest-grid">
          ${interests.map((interest) => `
            <button class="profile-interest${state.interests.includes(interest.id) ? " is-selected" : ""}" type="button" data-interest="${esc(interest.id)}" aria-pressed="${state.interests.includes(interest.id)}">${esc(interest.label)}</button>`).join("")}
        </div>`;
    }
    if (index === 4) {
      return `
        <h2 tabindex="-1">When did you start, and when do you expect to graduate?</h2>
        <div class="profile-year-dropdowns">
          <div class="profile-year-field">
            <span>Enrollment year</span>
            <details class="profile-year-dropdown">
              <summary><span>${state.startYear || "Select year"}</span><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
              <div role="listbox" aria-label="Enrollment year">
                ${startYearOptions.map((year) => `<button type="button" role="option" class="${state.startYear === year ? "active" : ""}" data-profile-year-option="startYear" data-profile-year-value="${year}" aria-selected="${state.startYear === year}">${year}</button>`).join("")}
              </div>
            </details>
          </div>
          <div class="profile-year-field">
            <span>Expected graduation year</span>
            <details class="profile-year-dropdown">
              <summary><span>${state.graduationYear || "Select year"}</span><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
              <div role="listbox" aria-label="Expected graduation year">
                ${graduationYearOptions.filter((year) => !state.startYear || year >= state.startYear).map((year) => `<button type="button" role="option" class="${state.graduationYear === year ? "active" : ""}" data-profile-year-option="graduationYear" data-profile-year-value="${year}" aria-selected="${state.graduationYear === year}">${year}</button>`).join("")}
              </div>
            </details>
          </div>
        </div>`;
    }
    if (index === 5) {
      if (state.builderOpen) {
        return `<section class="profile-avatar-builder">
          <header><button type="button" data-builder-back>Gallery</button><h2 tabindex="-1">Customize your avatar</h2></header>
          <div class="profile-avatar-builder-layout">
            <div class="profile-avatar-builder-side">
              <div class="profile-avatar-builder-preview">
                <img data-builder-preview src="${esc(avatarBuilderUrl(state.builder))}" alt="" referrerpolicy="no-referrer">
                <button type="button" data-builder-random>Surprise me</button>
              </div>
            </div>
            <div class="profile-avatar-builder-controls">
              <div class="profile-avatar-builder-row">${builderPicker("hairVariant", "Hair")}${builderPicker("eyesVariant", "Eyes")}</div>
              <div class="profile-avatar-builder-row">${builderPicker("eyebrowsVariant", "Eyebrows")}${builderPicker("mouthVariant", "Mouth")}</div>
              <div class="profile-avatar-builder-row">${builderPicker("glassesVariant", "Glasses")}${builderPicker("earringsVariant", "Earrings")}</div>
              <div class="profile-avatar-builder-row">${builderPicker("detailsVariant", "Face detail")}<button type="button" class="profile-builder-flip" data-builder-flip aria-pressed="${state.builder.flip === "horizontal"}"><span>Mirror</span><i aria-hidden="true"></i></button></div>
              ${builderColorPanel()}
            </div>
          </div>
          <footer><button type="button" data-builder-back>Cancel</button><button type="button" class="is-primary" data-builder-save>Save avatar</button></footer>
        </section>`;
      }
      return `
        <h2 tabindex="-1">Choose your profile avatar</h2>
        <p class="profile-avatar-help">Choose an illustrated character, scenery, animal, or object. You can customize it later from your Profile.</p>
        <div class="profile-avatar-picker avatar-picker">
          <div class="avatar-picker-toolbar">
            <span>Custom illustrated avatar</span>
            <button type="button" data-shuffle-onboarding-avatar>Surprise me</button>
          </div>
          <div class="avatar-picker-grid">
            <button type="button" class="avatar-choice avatar-choice-custom${state.avatarConfirmed && !avatarChoices.some(([, url]) => url === state.avatarUrl) ? " is-selected" : ""}" data-open-builder aria-pressed="${state.avatarConfirmed}">
              <img src="${esc(state.avatarUrl)}" alt="" referrerpolicy="no-referrer">
              <span>Custom avatar</span>
            </button>
            ${avatarChoices.map(([label, url]) => `<button type="button" class="avatar-choice${state.avatarUrl === url ? " is-selected" : ""}" data-onboarding-avatar="${esc(url)}" aria-label="${esc(label)} avatar" aria-pressed="${state.avatarUrl === url}"><img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="avatar-choice-category">${esc(label)}</span></button>`).join("")}
          </div>
        </div>`;
    }
    if (index === 6) {
      return `
        <h2 tabindex="-1">What course rhythm fits you?</h2>
        <div class="profile-options profile-workload-options">
          ${store.WORKLOAD_OPTIONS.map((option) => `
            <button class="profile-choice${state.workload === option.id ? " is-selected" : ""}" type="button" data-workload="${esc(option.id)}" aria-pressed="${state.workload === option.id}">
              ${esc(option.label)}
              <small>${esc(option.description)}</small>
            </button>`).join("")}
        </div>`;
    }
    return "";
  }

  function isComplete(index) {
    if (index === 0) return Boolean(state.stage);
    if (index === 1) return Boolean(state.school);
    if (index === 2) return Boolean(state.major);
    if (index === 3) return state.interests.length > 0;
    if (index === 4) {
      return Number.isInteger(state.startYear)
        && Number.isInteger(state.graduationYear)
        && state.startYear >= 2000
        && state.graduationYear >= state.startYear;
    }
    if (index === 5) return state.avatarConfirmed;
    if (index === 6) return Boolean(state.workload);
    return false;
  }

  const STEP_NAMES = ["Stage", "School", "Field", "Interests", "Years", "Avatar", "Rhythm"];
  const TOTAL_STEPS = STEP_NAMES.length;
  let renderedStep = -1;
  let renderedDirection = 1;
  let autoAdvanceTimer = 0;

  // The first step that still needs an answer: steps after it cannot be opened yet.
  function frontier() {
    const index = [0, 1, 2, 3, 4, 5, 6].find((step) => !isComplete(step));
    return index == null ? TOTAL_STEPS - 1 : index;
  }

  function stepHint(index) {
    if (index === 3) return `${state.interests.length} of 5 picked`;
    if (index === 4 && state.startYear && state.graduationYear) return `${state.graduationYear - state.startYear} year program`;
    if (index === 6) return "You can change any of this later in Profile";
    return "";
  }

  function recapMarkup() {
    const school = store.schoolOptionsFor(state.stage, state.institution).find((item) => item.id === state.school);
    const major = majorOptions.find((item) => item.id === state.major);
    const parts = [
      [0, state.stage ? state.stage[0].toUpperCase() + state.stage.slice(1) : ""],
      [1, school?.label || ""],
      [2, major?.label || ""],
      [4, state.startYear && state.graduationYear ? `${state.startYear}–${state.graduationYear}` : ""],
    ].filter(([, label]) => label);
    if (!parts.length) return "";
    return `<div class="profile-recap">${state.avatarConfirmed ? `<img src="${esc(state.avatarUrl)}" alt="" referrerpolicy="no-referrer">` : ""}${parts.map(([step, label]) => `<button type="button" data-profile-goto="${step}">${esc(label)}</button>`).join("")}</div>`;
  }

  function renderRail(position) {
    if (!progressRoot) return;
    const reach = frontier();
    progressRoot.removeAttribute("aria-hidden");
    progressRoot.classList.add("has-progress", "is-rail");
    const schoolLogo = state.institution === "miami" ? "/assets/miami-logo.png" : "/assets/columbia-crown.jpg";
    progressRoot.innerHTML = `<div class="profile-rail-school"><img src="${schoolLogo}" alt=""><span>${esc(store.institutionLabel(state.institution))}</span></div><div class="profile-rail-count"><b>${esc(STEP_NAMES[state.step])}</b><span>${state.step + 1} / ${TOTAL_STEPS}</span></div><ol class="profile-rail" aria-label="Setup steps">${STEP_NAMES.map((name, index) => {
      const done = isComplete(index);
      const current = index === state.step;
      const open = index <= reach || done;
      return `<li><button type="button" class="${current ? "is-current" : ""}${done ? (index > reach ? " is-done is-ahead" : " is-done") : ""}" data-profile-goto="${index}" ${open ? "" : "disabled"} aria-current="${current ? "step" : "false"}" title="${esc(name)}" aria-label="${esc(name)}"><i></i></button></li>`;
    }).join("")}</ol>`;
    progressRoot.style.setProperty("--rail-progress-n", String(position >= TOTAL_STEPS ? 1 : reach / (TOTAL_STEPS - 1)));
  }

  function render() {
    const allComplete = [0, 1, 2, 3, 4, 5, 6].every(isComplete);
    const index = state.step;
    const position = allComplete ? TOTAL_STEPS : Math.min(TOTAL_STEPS, index);
    renderRail(position);
    const entering = renderedStep !== index;
    const direction = renderedStep < 0 ? 0 : (index > renderedStep ? 1 : -1);
    if (entering) renderedDirection = direction;
    renderedStep = index;
    const complete = isComplete(index);
    const last = index === TOTAL_STEPS - 1;
    const builder = index === 5 && state.builderOpen;
    stepsHost.innerHTML = `<li class="profile-step is-active${entering ? (renderedDirection < 0 ? " is-entering-back" : renderedDirection > 0 ? " is-entering" : "") : ""}" data-step="${index}">
        <div class="profile-step-body">
          <p class="profile-step-kicker">Step ${index + 1} of ${TOTAL_STEPS}</p>
          ${last ? recapMarkup() : ""}
          ${activePanel(index)}
          ${builder ? "" : `<footer class="profile-step-nav">
            <button type="button" class="profile-nav-back" data-profile-back ${index === 0 ? "hidden" : ""}>Back</button>
            <span class="profile-step-hint">${esc(stepHint(index))}</span>
            <button type="button" class="profile-nav-next" data-profile-next ${complete ? "" : "disabled"}>${last ? "Finish setup" : "Continue"}</button>
          </footer>`}
        </div>
      </li>`;
    // The progress bar sits at the top of the card, as its header.
    const cardBody = stepsHost.querySelector(".profile-step-body");
    if (progressRoot && cardBody) cardBody.prepend(progressRoot);
    if (entering) stepsHost.querySelector(".profile-step.is-active h2")?.focus({ preventScroll: true });
  }

  function advance(index) {
    clearTimeout(autoAdvanceTimer);
    if (index > frontier() && !isComplete(index)) index = frontier();
    state.step = Math.max(0, Math.min(TOTAL_STEPS - 1, index));
    if (state.step !== 5) state.builderOpen = false;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Single-answer steps move on by themselves, after a beat so the choice is seen.
  function advanceSoon(index) {
    render();
    clearTimeout(autoAdvanceTimer);
    autoAdvanceTimer = setTimeout(() => advance(index), 280);
  }

  function goNext() {
    if (!isComplete(state.step)) return;
    if (state.step === TOTAL_STEPS - 1) finishProfile();
    else advance(state.step + 1);
  }

  async function finishProfile() {
    if (![0, 1, 2, 3, 4, 5, 6].every(isComplete)) return;
    if (localOnboardingPreview) return;
    const saved = store.save({
      email: user.email,
      institution: state.institution,
      stage: state.stage,
      school: state.school,
      major: state.major,
      interests: state.interests,
      workload: state.workload,
      startYear: state.startYear,
      graduationYear: state.graduationYear,
      avatarUrl: state.avatarUrl,
      completedAt: new Date().toISOString(),
    });
    if (window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.profile) {
      try {
        await window.AntivergilScheduleCloud.profile(user, store.cloudPayload(saved));
      } catch (error) {
        console.warn("Study profile was saved locally but could not sync.", error);
      }
    }
    let next = "/browse/";
    try { next = sessionStorage.getItem("antivergil-next") || next; sessionStorage.removeItem("antivergil-next"); } catch {}
    if (/^\/profile\/?/.test(next)) next = "/browse/";
    location.assign(next);
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-profile-goto]");
    if (!target || target.disabled) return;
    advance(Number(target.dataset.profileGoto));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest?.("button, summary, [data-builder-color-input]")) return;
    if (state.builderOpen) return;
    event.preventDefault();
    goNext();
  });

  stepsHost.addEventListener("click", (event) => {
    if (event.target.closest("[data-profile-back]")) {
      advance(state.step - 1);
      return;
    }
    if (event.target.closest("[data-profile-next]")) {
      goNext();
      return;
    }
    const stage = event.target.closest("[data-stage]");
    if (stage) {
      state.stage = stage.dataset.stage;
      if (!store.schoolOptionsFor(state.stage, state.institution).some((item) => item.id === state.school)) state.school = "";
      if (state.major && !majorsForSelection().some((item) => item.id === state.major)) state.major = "";
      advanceSoon(1);
      return;
    }
    const school = event.target.closest("[data-school]");
    if (school) {
      state.school = school.dataset.school;
      if (state.major && !majorsForSelection().some((item) => item.id === state.major)) state.major = "";
      state.majorQuery = "";
      advanceSoon(2);
      return;
    }
    const major = event.target.closest("[data-major]");
    if (major) {
      state.major = major.dataset.major;
      advanceSoon(3);
      return;
    }
    const interest = event.target.closest("[data-interest]");
    if (interest) {
      const id = interest.dataset.interest;
      const isSelected = state.interests.includes(id);
      if (!isSelected && state.interests.length >= 5) return;
      state.interests = isSelected
        ? state.interests.filter((value) => value !== id)
        : [...state.interests, id];
      render();
      return;
    }
    const yearOption = event.target.closest("[data-profile-year-option]");
    if (yearOption) {
      const field = yearOption.dataset.profileYearOption;
      state[field] = Number(yearOption.dataset.profileYearValue);
      if (field === "startYear" && state.graduationYear < state.startYear) state.graduationYear = 0;
      render();
      return;
    }
    const workload = event.target.closest("[data-workload]");
    if (workload) {
      state.workload = workload.dataset.workload;
      render();
      return;
    }
    if (event.target.closest("[data-open-builder]")) {
      state.builder = builderFromUrl(state.avatarUrl);
      state.builderOpen = true;
      render();
      return;
    }
    if (event.target.closest("[data-builder-back]")) {
      state.builderOpen = false;
      render();
      return;
    }
    const builderOption = event.target.closest("[data-builder-option-key]");
    if (builderOption) {
      state.builder[builderOption.dataset.builderOptionKey] = builderOption.dataset.builderOptionValue;
      render();
      return;
    }
    const colorTab = event.target.closest("[data-builder-color-tab]");
    if (colorTab) {
      state.colorTab = colorTab.dataset.builderColorTab;
      render();
      return;
    }
    const builderColor = event.target.closest("[data-builder-color-key]");
    if (builderColor) {
      const key = builderColor.dataset.builderColorKey;
      state.builder[key] = builderColor.dataset.builderColor;
      builderColor.closest(".profile-builder-colors")?.querySelector(".profile-builder-custom-color")?.classList.remove("is-active");
      document.querySelectorAll(`[data-builder-color-key="${key}"]`).forEach((swatch) => {
        const selected = swatch === builderColor;
        swatch.classList.toggle("is-selected", selected);
        swatch.setAttribute("aria-pressed", String(selected));
      });
      refreshColorTab(key);
      updateBuilderPreview();
      return;
    }
    if (event.target.closest("[data-builder-random]")) {
      state.builder = Object.fromEntries(Object.entries(avatarBuilderOptions)
        .map(([key, values]) => [key, values[Math.floor(Math.random() * values.length)]]));
      state.builder.flip = Math.random() > 0.5 ? "horizontal" : "none";
      render();
      return;
    }
    if (event.target.closest("[data-builder-flip]")) {
      state.builder.flip = state.builder.flip === "horizontal" ? "none" : "horizontal";
      event.target.closest("[data-builder-flip]").setAttribute("aria-pressed", String(state.builder.flip === "horizontal"));
      event.target.closest("[data-builder-flip]").setAttribute("aria-pressed", String(state.builder.flip === "horizontal"));
      updateBuilderPreview();
      return;
    }
    if (event.target.closest("[data-builder-save]")) {
      state.avatarUrl = avatarBuilderUrl(state.builder);
      state.avatarConfirmed = true;
      state.builderOpen = false;
      render();
      return;
    }
    if (event.target.closest("[data-shuffle-onboarding-avatar]")) {
      state.avatarUrl = generatedAvatar();
      state.avatarConfirmed = false;
      render();
      return;
    }
    const avatar = event.target.closest("[data-onboarding-avatar]");
    if (avatar) {
      state.avatarUrl = avatar.dataset.onboardingAvatar;
      state.avatarConfirmed = true;
      render();
      return;
    }
  });

  stepsHost.addEventListener("input", (event) => {
    if (event.target.matches("[data-builder-color-input]")) {
      const key = event.target.dataset.builderColorInput;
      state.builder[key] = event.target.value.replace(/^#/, "").toLowerCase();
      event.target.closest(".profile-builder-custom-color")?.classList.add("is-active");
      document.querySelectorAll(`[data-builder-color-key="${key}"]`).forEach((swatch) => {
        swatch.classList.remove("is-selected");
        swatch.setAttribute("aria-pressed", "false");
      });
      refreshColorTab(key);
      updateBuilderPreview();
      return;
    }
    if (event.target.id !== "profile-major-search") return;
    state.majorQuery = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const input = document.querySelector("#profile-major-search");
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  });

  const firstIncomplete = [0, 1, 2, 3, 4, 5, 6].find((index) => !isComplete(index));
  if (firstIncomplete != null) state.step = Math.min(state.step, firstIncomplete);
  let stickyFrame = 0;
  const updateStickyState = () => {
    stickyFrame = 0;
    if (!progressRoot) return;
    progressRoot.classList.toggle("is-stuck", progressRoot.getBoundingClientRect().top <= 0.5);
  };
  const queueStickyState = () => {
    if (stickyFrame) return;
    stickyFrame = requestAnimationFrame(updateStickyState);
  };
  window.addEventListener("scroll", queueStickyState, { passive: true });
  window.addEventListener("resize", queueStickyState);
  render();
  updateStickyState();
})();
