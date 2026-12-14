// Antivergil Handbook · paper.
//
// A turning sheet drawn in WebGL as a real piece of paper. The sheet is a mesh bent around a cone
// (Hong et al., "Turning Pages of 3D Electronic Books", 2006) and swung about the spine:
//   · the cone's tip sits just past the corner you hold, so that corner lifts first and the fold
//     runs diagonally; hold the top corner and it is the other way round;
//   · hold the middle of the edge and the tip is far away, so the cone is all but a cylinder and
//     the page rolls over all but straight;
//   · as the page goes over, the tip slides away and the curl relaxes until the page lies flat.
// A cone is developable, so the paper never stretches. The sheet is lit by a lamp above the desk and
// throws a soft shadow (one from the lamp, one where it nearly touches) on the pages under it.
//
// The paper shows the very page it stands in for. Each face is drawn once from the live HTML
// (inside an SVG foreignObject, with its fonts and pictures inlined) into a texture, ahead of time
// and only while the book is still: a small picture of every sheet, for leafing, and sharp ones of
// the sheets around the open spread. Without WebGL2, or in a browser that will not draw HTML into a
// canvas, `create` gives up and the handbook keeps turning pages with its DOM strips.
(() => {
  "use strict";
  const PAGE_W = 600, PAGE_H = 860, TAB = 40, TEX_W = PAGE_W + TAB; // a face plus room for its index tab
  const SPINE = PAGE_W; // the spine, in the book's own coordinates (the spread is 1200 wide)
  const MARGIN = 110; // the canvas reaches this far past the spread: the tab, and a lifted corner seen in perspective
  const VIEW = [-MARGIN, -MARGIN, 2 * PAGE_W + 2 * MARGIN, PAGE_H + 2 * MARGIN];
  const EYE = [SPINE, PAGE_H / 2, 5000]; // looking down on the middle of the spread
  const LIGHT = (() => { const v = [-0.14, -0.36, 1]; const l = Math.hypot(...v); return v.map((c) => c / l); })();
  const CELL = 5; // page pixels per shadow-map texel
  const SW = Math.round(VIEW[2] / CELL), SH = Math.round(VIEW[3] / CELL);
  const GRID_U = 64, GRID_V = 40;
  const STACK = 0.05; // page pixels between sheets, so overlapping turns stack the right way

  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const smooth = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  const mix = (a, b, k) => a + (b - a) * k;

  // ── The shape of a sheet at turn position t (0 lying right … 1 lying left), turned in direction dir,
  // held at cy (-1 top corner … 0 middle of the edge … 1 bottom corner).
  function shape(t, dir, cy, hard) {
    const rho = Math.PI * clamp01(t);
    const curl = dir > 0 ? 1 : -1;
    if (hard) return { rho, sinT: 1, apex: 1e5, flip: 1, curl }; // covers are board: they swing, they do not bend
    const p = clamp01(dir > 0 ? t : 1 - t); // how far this turn has come
    const held = Math.min(1, Math.abs(cy));
    const g = smooth(0.12, 0.92, held); // 0 the middle of the edge … 1 a corner
    const flip = cy < 0 ? -1 : 1;
    // The tip starts close to a held corner and slides far away (cylinder) as the page goes over.
    const apex = mix(mix(4800, 210, g), 4800, smooth(0.05, 0.9, p));
    // How far the held point runs ahead of the paper at the spine: it rises at once as the page is
    // lifted, peaks a third of the way, and has gone by the time the page lands.
    const lead = (0.62 + 0.36 * g) * Math.sin(Math.PI * Math.pow(p, 0.6));
    const s = apex + (1 - held) * PAGE_H / 2; // the held point's distance from the tip, along the spine
    const phi = Math.atan2(PAGE_W, s);
    let sinT = lead > 1e-5 ? phi / (phi + lead) : 1;
    sinT = Math.max(sinT, Math.atan2(TEX_W, apex) / (0.9 * Math.PI)); // never roll a corner right over
    return { rho, sinT: Math.min(1, sinT), apex, flip, curl };
  }
  // Where a point of the sheet (u from the spine, v from the top) ends up: [x from the spine, y, height].
  function point(u, v, sh) {
    const s = sh.flip > 0 ? PAGE_H + sh.apex - v : v + sh.apex;
    const R = Math.hypot(u, s), b = Math.atan2(u, s) / sh.sinT, r = R * sh.sinT;
    const cosT = Math.sqrt(Math.max(0, 1 - sh.sinT * sh.sinT));
    const along = r * Math.sin(b);
    const S = R - r * (1 - Math.cos(b)) * sh.sinT;
    const up = r * (1 - Math.cos(b)) * cosT * sh.curl;
    const c = Math.cos(sh.rho), n = Math.sin(sh.rho);
    return [along * c - up * n, sh.flip > 0 ? PAGE_H + sh.apex - S : S - sh.apex, along * n + up * c];
  }

  // ── Shaders.
  const PAGE_VS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec2 aUV;
uniform vec4 uView;
uniform vec3 uEye;
uniform float uRho, uSinT, uApex, uFlip, uCurl, uLift;
uniform vec3 uLight;
uniform int uMode;
out vec2 vUV;
out vec3 vNormal;
out float vHeight;
const float PW = ${TEX_W.toFixed(1)}, PH = ${PAGE_H.toFixed(1)}, SPINE = ${SPINE.toFixed(1)};
vec3 bend(vec2 q) {
  float s = uFlip > 0.0 ? PH + uApex - q.y : q.y + uApex;
  float R = length(vec2(q.x, s));
  float b = atan(q.x, s) / uSinT;
  float r = R * uSinT;
  float cosT = sqrt(max(0.0, 1.0 - uSinT * uSinT));
  float along = r * sin(b);
  float S = R - r * (1.0 - cos(b)) * uSinT;
  float up = r * (1.0 - cos(b)) * cosT * uCurl;
  float c = cos(uRho), n = sin(uRho);
  return vec3(SPINE + along * c - up * n, uFlip > 0.0 ? PH + uApex - S : S - uApex, along * n + up * c);
}
vec4 project(vec3 p) {
  float w = (uEye.z - p.z) / uEye.z;
  vec2 q = uEye.xy * w + (p.xy - uEye.xy);
  return vec4(2.0 * (q.x - uView.x * w) / uView.z - w, w - 2.0 * (q.y - uView.y * w) / uView.w, -p.z / 3000.0 * w, w);
}
void main() {
  vec2 q = aUV * vec2(PW, PH);
  vec3 p = bend(q);
  vec3 n = normalize(cross(bend(q + vec2(0.5, 0.0)) - p, bend(q + vec2(0.0, 0.5)) - p));
  p += n * uLift;
  vUV = aUV;
  vNormal = n;
  vHeight = p.z;
  if (uMode == 1) gl_Position = project(vec3(p.xy - uLight.xy * (p.z / uLight.z), 0.0));
  else if (uMode == 2) gl_Position = project(vec3(p.xy, 0.0));
  else gl_Position = project(p);
}`;
  const PAGE_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUV;
in vec3 vNormal;
in float vHeight;
uniform sampler2D uFront, uBack;
uniform vec3 uLight;
uniform int uMode;
out vec4 outColor;
void main() {
  if (uMode != 0) {
    // Shadows: only paper casts them, and the higher it is, the fainter.
    float h = max(vHeight, 0.0);
    float paper = texture(uFront, vUV).a;
    float a = uMode == 1
      ? 0.5 * exp(-h / 560.0) * smoothstep(0.0, 18.0, h)
      : 0.42 * exp(-h / 130.0) * smoothstep(0.0, 6.0, h);
    outColor = vec4(a * paper);
    return;
  }
  vec3 n = normalize(vNormal);
  vec4 c;
  if (gl_FrontFacing) c = texture(uFront, vUV, -0.35);
  else { c = texture(uBack, vec2(1.0 - vUV.x, vUV.y), -0.35); n = -n; }
  if (c.a < 0.004) discard;
  // Lit by the lamp: exactly as printed where the paper lies flat, darker as it turns away,
  // with a faint sheen where the curl catches the light.
  float k = dot(n, uLight) / uLight.z;
  float shade = mix(0.56, 1.0, clamp(k, 0.0, 1.0));
  vec3 hv = normalize(uLight + vec3(0.0, 0.0, 1.0));
  float sheen = max(0.0, pow(max(dot(n, hv), 0.0), 36.0) - pow(hv.z, 36.0));
  outColor = vec4(c.rgb * shade + vec3(1.0, 0.98, 0.93) * sheen * 0.14 * c.a, c.a);
}`;
  const QUAD_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vPos;
void main() { vPos = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
  const BLUR_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vPos;
uniform sampler2D uTex;
uniform vec2 uStep;
out vec4 outColor;
const float W[7] = float[7](0.161, 0.1486, 0.1169, 0.0784, 0.0448, 0.0217, 0.009);
void main() {
  float a = texture(uTex, vPos).a * W[0];
  for (int i = 1; i < 7; i++) a += (texture(uTex, vPos + uStep * float(i)).a + texture(uTex, vPos - uStep * float(i)).a) * W[i];
  outColor = vec4(a);
}`;
  const SHADE_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vPos;
uniform sampler2D uTex;
uniform vec4 uView;
uniform vec2 uBase;
out vec4 outColor;
void main() {
  vec2 at = vec2(uView.x + vPos.x * uView.z, uView.y + (1.0 - vPos.y) * uView.w);
  float inside = step(uBase.x, at.x) * step(at.x, uBase.y) * step(0.0, at.y) * step(at.y, ${PAGE_H.toFixed(1)});
  float a = texture(uTex, vPos).a * inside;
  outColor = vec4(vec3(0.09, 0.055, 0.02) * a, a);
}`;

  // ── Faces into pictures: the live HTML, fonts and pictures inlined, drawn through an SVG image.
  const inlined = new Map();
  function dataURL(url) {
    if (!inlined.has(url)) {
      inlined.set(url, fetch(url, { credentials: "same-origin" })
        .then((res) => { if (!res.ok) throw new Error(`${res.status} ${url}`); return res.blob(); })
        .then((blob) => new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        })));
    }
    return inlined.get(url);
  }
  // Width-based rules would match the SVG's own small viewport, so they are left out.
  function dropMedia(css) {
    let out = "", from = 0;
    for (;;) {
      const at = css.indexOf("@media", from);
      if (at < 0) return out + css.slice(from);
      out += css.slice(from, at);
      let k = css.indexOf("{", at), depth = 0;
      for (; k < css.length; k += 1) {
        if (css[k] === "{") depth += 1;
        else if (css[k] === "}" && (depth -= 1) === 0) break;
      }
      from = k + 1;
    }
  }
  const RASTER_CSS = `
.paper-raster { position: relative; overflow: hidden; color: var(--ink); font: 15px/1.55 var(--sans); }
.paper-raster .face { visibility: visible !important; }
.paper-raster .face::after { content: none !important; }
.paper-raster .tab { right: auto !important; }
.paper-raster .tab span { -webkit-backface-visibility: visible !important; backface-visibility: visible !important; transform: none !important; filter: none !important; }
.paper-raster *, .paper-raster *::before, .paper-raster *::after { animation: none !important; transition: none !important; }
.paper-raster .ink-wrap canvas { display: none !important; }
.paper-raster .ink-wrap img { opacity: 1 !important; }`;
  let kit = null;
  function setup() {
    if (!kit) {
      kit = (async () => {
        const link = document.querySelector('link[rel="stylesheet"][href*="handbook.css"]');
        const href = link ? link.href : new URL("handbook.css", document.baseURI).href;
        let css = dropMedia(await (await fetch(href, { credentials: "same-origin" })).text());
        const ref = /url\(\s*(['"]?)((?!data:|#|%23)[^'")\s]+)\1\s*\)/g;
        const urls = new Set([...css.matchAll(ref)].map((m) => m[2]));
        const map = new Map(await Promise.all([...urls].map(async (u) => [u, await dataURL(new URL(u, href).href)])));
        css = css.replace(ref, (m, q, u) => (map.has(u) ? `url("${map.get(u)}")` : m));
        return { css: css + RASTER_CSS, sprite: document.querySelector("body > svg") };
      })();
      kit.catch(() => { kit = null; });
    }
    return kit;
  }
  async function picture(face, side, tab, k, calm) {
    const { css, sprite } = await setup();
    const root = document.createElement("div");
    root.className = "paper-raster";
    root.setAttribute("style", `width:${TEX_W}px;height:${PAGE_H}px`);
    const style = document.createElement("style");
    style.textContent = css;
    root.append(style);
    if (sprite) root.append(sprite.cloneNode(true));
    const leaf = document.createElement("div");
    leaf.className = `leaf ${side ? "gb" : "gf"}`;
    leaf.style.left = `${side ? TAB : 0}px`;
    const copy = face.cloneNode(true);
    copy.style.cssText += `;left:0;top:0;right:auto;bottom:auto;width:${PAGE_W}px;height:${PAGE_H}px`;
    // Pictures go in as data, and the state of the check boxes, which is not in the markup, is written in.
    const from = [...face.querySelectorAll("img")];
    await Promise.all([...copy.querySelectorAll("img")].map(async (img, n) => {
      const url = from[n].currentSrc || from[n].src;
      for (const name of ["srcset", "sizes", "loading"]) img.removeAttribute(name);
      if (url) img.setAttribute("src", await dataURL(url));
    }));
    const boxes = [...face.querySelectorAll("input")];
    copy.querySelectorAll("input").forEach((input, n) => input.toggleAttribute("checked", !!boxes[n]?.checked));
    leaf.append(copy);
    if (tab && getComputedStyle(tab).display !== "none") {
      const t = tab.cloneNode(true);
      t.removeAttribute("data-go");
      t.children[1 - side]?.remove();
      t.style.left = `${side ? -34 : PAGE_W}px`;
      leaf.append(t);
    }
    root.append(leaf);
    if (calm) await calm();
    const w = Math.round(TEX_W * k), h = Math.round(PAGE_H * k);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${TEX_W} ${PAGE_H}">`
      + `<foreignObject x="0" y="0" width="${TEX_W}" height="${PAGE_H}">${new XMLSerializer().serializeToString(root)}</foreignObject></svg>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    if (calm) await calm();
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    return canvas;
  }

  function create({ book, sheets }) {
    if (!book || !sheets?.length || typeof XMLSerializer === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.className = "paper-gl";
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false, powerPreference: "high-performance" });
    if (!gl) return null;

    // ── Programs, the sheet mesh, a screen quad, the shadow maps.
    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
      const u = new Proxy({}, { get: (cache, name) => (name in cache ? cache[name] : (cache[name] = gl.getUniformLocation(p, name))) });
      return { p, u };
    }
    let page, blur, shade;
    try {
      page = program(PAGE_VS, PAGE_FS);
      blur = program(QUAD_VS, BLUR_FS);
      shade = program(QUAD_VS, SHADE_FS);
    } catch (err) {
      console.warn("[handbook] paper: WebGL shaders failed, keeping strips", err);
      return null;
    }
    const mesh = gl.createVertexArray();
    gl.bindVertexArray(mesh);
    const uv = new Float32Array((GRID_U + 1) * (GRID_V + 1) * 2);
    for (let j = 0, k = 0; j <= GRID_V; j += 1) {
      for (let i = 0; i <= GRID_U; i += 1) { uv[k++] = i / GRID_U; uv[k++] = j / GRID_V; }
    }
    const idx = new Uint16Array(GRID_U * GRID_V * 6);
    for (let j = 0, k = 0; j < GRID_V; j += 1) {
      for (let i = 0; i < GRID_U; i += 1) {
        const a = j * (GRID_U + 1) + i, b = a + 1, c = a + GRID_U + 1, d = c + 1;
        idx.set([a, c, b, b, c, d], k);
        k += 6;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    function target() {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, SW, SH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fb };
    }
    const mapA = target(), mapB = target();
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    const maxAniso = aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 0;
    function upload(source) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      } catch (err) {
        gl.deleteTexture(tex);
        throw err;
      }
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
      return tex;
    }

    // ── State.
    const active = new Set(); // sheets being drawn
    const cache = new Map(); // sheet index → { front, back, k, stale }
    const edits = new Map(); // sheet index → how many times its pages have changed
    let broken = false, scale = 1, base = [0, 2 * PAGE_W];
    const cap = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096);
    let sharp = [], rastering = false, queued = false;
    const wantK = () => Math.min(1.75, Math.max(0.5, scale * (window.devicePixelRatio || 1)));
    function fail(err) {
      if (broken) return;
      broken = true;
      console.warn("[handbook] paper: cannot draw pages into WebGL here, keeping strips", err);
      for (const entry of cache.values()) { gl.deleteTexture(entry.front); gl.deleteTexture(entry.back); }
      cache.clear();
    }
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); fail(new Error("context lost")); });

    function size() {
      const dpr = window.devicePixelRatio || 1;
      let w = VIEW[2] * scale * dpr, h = VIEW[3] * scale * dpr;
      const over = Math.max(w / cap, h / cap, 1);
      w = Math.round(w / over);
      h = Math.round(h / over);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }

    // ── Drawing.
    function uniforms(h) {
      const sh = shape(h.t, h.dir, h.cy, h.hard);
      const u = page.u;
      gl.uniform1f(u.uRho, sh.rho);
      gl.uniform1f(u.uSinT, sh.sinT);
      gl.uniform1f(u.uApex, sh.apex);
      gl.uniform1f(u.uFlip, sh.flip);
      gl.uniform1f(u.uCurl, sh.curl);
      gl.uniform1f(u.uLift, mix((sheets.length - h.i) * STACK, -(h.i + 1) * STACK, clamp01(h.t)));
      const entry = cache.get(h.i);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.front);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, entry.back);
    }
    function draw() {
      queued = false;
      if (broken || gl.isContextLost()) return;
      size();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const live = [...active].filter((h) => cache.has(h.i));
      if (!live.length) return;
      gl.useProgram(page.p);
      gl.uniform4f(page.u.uView, ...VIEW);
      gl.uniform3f(page.u.uEye, ...EYE);
      gl.uniform3f(page.u.uLight, ...LIGHT);
      gl.uniform1i(page.u.uFront, 0);
      gl.uniform1i(page.u.uBack, 1);
      gl.bindVertexArray(mesh);
      // 1. Shadows into the shadow map: the strongest of all wins.
      gl.bindFramebuffer(gl.FRAMEBUFFER, mapA.fb);
      gl.viewport(0, 0, SW, SH);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const h of live) {
        uniforms(h);
        for (const mode of [1, 2]) {
          gl.uniform1i(page.u.uMode, mode);
          gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
        }
      }
      // 2. Soften them.
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
      gl.useProgram(blur.p);
      gl.uniform1i(blur.u.uTex, 0);
      gl.bindVertexArray(quad);
      gl.activeTexture(gl.TEXTURE0);
      for (const [from, to, step] of [[mapA, mapB, [1 / SW, 0]], [mapB, mapA, [0, 1 / SH]]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
        gl.bindTexture(gl.TEXTURE_2D, from.tex);
        gl.uniform2f(blur.u.uStep, ...step);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // 3. Lay them on the pages below.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(shade.p);
      gl.uniform1i(shade.u.uTex, 0);
      gl.uniform4f(shade.u.uView, ...VIEW);
      gl.uniform2f(shade.u.uBase, ...base);
      gl.bindTexture(gl.TEXTURE_2D, mapA.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // 4. The paper itself.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.useProgram(page.p);
      gl.uniform1i(page.u.uMode, 0);
      gl.bindVertexArray(mesh);
      for (const h of live) {
        uniforms(h);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null);
    }
    function redraw() { if (!queued) { queued = true; queueMicrotask(draw); } }

    // ── Pictures of the faces. Every sheet has one, so that leafing through the book is drawn too;
    // the sheets around the open spread (`sharp`, nearest first) have sharp ones, the rest small
    // ones. They are made one at a time, and each heavy step waits until no page is turning.
    const SMALL = 0.75;
    const want = (i) => (sharp.includes(i) ? wantK() : Math.min(SMALL, wantK()));
    const needs = (i) => { const e = cache.get(i); return !e || e.stale || Math.abs(e.k / want(i) - 1) > 0.25; };
    function job() {
      const first = sharp.find(needs);
      if (first != null) return first;
      const near = sharp[0] ?? 0;
      const order = [...sheets.keys()].sort((a, b) => Math.abs(a - near) - Math.abs(b - near));
      return order.find((i) => !cache.has(i)) ?? order.find(needs) ?? null;
    }
    const calm = () => new Promise((resolve) => {
      const check = () => {
        if (broken) resolve();
        else if (active.size) setTimeout(check, 150);
        else if ("requestIdleCallback" in window) requestIdleCallback(() => (active.size ? check() : resolve()), { timeout: 500 });
        else setTimeout(resolve, 16);
      };
      check();
    });
    async function pump() {
      if (broken || rastering) return;
      rastering = true;
      try {
        for (;;) {
          await calm();
          const i = broken ? null : job();
          if (i == null) return;
          const sheet = sheets[i], k = want(i), seen = edits.get(i) || 0;
          const tab = sheet.querySelector(":scope > .tab");
          const front = await picture(sheet.children[0], 0, tab, k, calm);
          const back = await picture(sheet.children[1], 1, tab, k, calm);
          await calm();
          if (broken) return;
          // A box ticked while the picture was being made: it is already out of date.
          const entry = { front: upload(front), back: upload(back), k, stale: (edits.get(i) || 0) !== seen };
          const old = cache.get(i);
          cache.set(i, entry);
          if (old) { gl.deleteTexture(old.front); gl.deleteTexture(old.back); }
        }
      } catch (err) {
        fail(err);
      } finally {
        rastering = false;
      }
    }

    book.append(canvas);
    size();
    return {
      ready: (i) => !broken && cache.has(i),
      // How sharp each sheet's picture is (its scale), for a look from the console.
      pictures: () => Object.fromEntries([...cache].map(([i, e]) => [i, +e.k.toFixed(2)])),
      get broken() { return broken; },
      prepare(list) { sharp = list.filter((i) => i >= 0 && i < sheets.length); pump(); },
      invalidate(i) {
        edits.set(i, (edits.get(i) || 0) + 1);
        const e = cache.get(i);
        if (e) e.stale = true;
        pump();
      },
      fit(s) { if (Math.abs(s - scale) > 1e-4) { scale = s; size(); redraw(); pump(); } },
      base(x0, x1) { base = [x0, x1]; },
      begin(i, { cy = 0.7, hard = false } = {}) {
        const handle = {
          gl: true, i, cy, hard, t: 0, dir: 1,
          set(t, dir) { this.t = t; this.dir = dir; redraw(); },
          end() { active.delete(this); redraw(); },
          // The turn position at which the point (u, v) of this sheet sits under x (book units from the spine).
          solve(u, v, x, dir) {
            let lo = 0, hi = 1;
            for (let n = 0; n < 26; n += 1) {
              const mid = (lo + hi) / 2;
              const p = point(u, v, shape(mid, dir, this.cy, this.hard));
              if (p[0] * EYE[2] / (EYE[2] - p[2]) > x) lo = mid; else hi = mid;
            }
            return (lo + hi) / 2;
          },
        };
        active.add(handle); // the caller takes the sheet itself out of sight
        redraw();
        return handle;
      },
    };
  }

  window.AntivergilPaper = { create, shape, point, picture };
})();
