#!/usr/bin/env node
// Builds data/campus-lab.json for the Lab "Campus" tab: a white massing model of the two campuses
// (Morningside with Barnard, and Manhattanville), and the rules that tie a class location string
// to one of its buildings. The page adds this term's sections on top (seats, fill, who is in class when).
//
// Geometry comes from data/campus-3d.json (OpenStreetMap footprints and heights). Coordinates are
// metres on the Manhattan street grid: u runs crosstown (east positive), v runs uptown, both from
// the centre of Low Library, so avenues and streets come out axis-aligned.
// Buildings with no OSM height get 3.5 m per level, or 12 m.
//
// Output:
//   areas: { key: { label, box:[u0,v0,u1,v1], buildings:[[id, name|null, height, [u,v, u,v, ...]], ...] } }
//   places: { key: { label, area, ids:[osm id, ...] } }        teaching buildings
//   rules:  [[regex source, place key], ...]                     tried in order, case-insensitive
// Run: node build-campus-lab.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const OUTPUT = path.join(DATA_DIR, "campus-lab.json");
const ORIGIN = { lat: 40.80795, lng: -73.96215 };
const GRID = (29 * Math.PI) / 180;
const MARGIN = { ms: 90, mv: 130 }; // Manhattanville has few teaching buildings: show more of its blocks.

const source = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "campus-3d.json"), "utf8")).buildings;
// OSM has no footprint for these two teaching buildings.
// Hamilton Hall: NYC BUILDING footprint and roof height, BIN 1084846.
source.push({ id: 1084846, name: "Hamilton Hall", height: 30.1, poly: [
  [40.8065794, -73.961445], [40.8066241, -73.9614997], [40.8066695, -73.9614665], [40.8069155, -73.9620489],
  [40.8070435, -73.9619553], [40.8067693, -73.9613061], [40.8065794, -73.961445],
] });
const kx = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;
const ky = 110540;
const project = ([lat, lng]) => {
  const x = (lng - ORIGIN.lng) * kx;
  const y = (lat - ORIGIN.lat) * ky;
  return [x * Math.cos(GRID) - y * Math.sin(GRID), x * Math.sin(GRID) + y * Math.cos(GRID)];
};

// Teaching buildings: [key, label, area, OSM name or [lat, lng] inside the footprint, location pattern].
const PLACES = [
  ["hamilton", "Hamilton Hall", "ms", "Hamilton Hall", "hamilton hall"],
  ["milbank", "Milbank Hall", "ms", "Milbank Hall", "milbank"],
  ["schermerhorn", "Schermerhorn Hall", "ms", ["Schermerhorn Hall", "Schermerhorn Extension"], "schermerhorn"],
  ["pupin", "Pupin Hall", "ms", "Pupin Hall", "pupin"],
  ["uris", "Uris Hall", "ms", "Uris Hall", "uris hall"],
  ["milstein", "Milstein Center", "ms", "Milstein Center for Teaching and Learning", "milstein"],
  ["iab", "International Affairs Building", "ms", "International Affairs Building", "international affairs"],
  ["barnard", "Barnard Hall", "ms", "Barnard Hall", "barnard hall"],
  ["kent", "Kent Hall", "ms", "Kent Hall", "kent hall"],
  ["knox", "Knox Hall", "ms", "Knox Hall", "knox hall"],
  ["math", "Mathematics", "ms", "Mathematics", "mathematics"],
  ["philosophy", "Philosophy Hall", "ms", "Philosophy Hall", "philosophy hall"],
  ["mudd", "Mudd & Engineering Terrace", "ms", "Mudd Hall", "seeley|mudd|engineering terrace"],
  ["havemeyer", "Havemeyer Hall", "ms", "Havemeyer Hall", "havemeyer"],
  ["fayerweather", "Fayerweather Hall", "ms", "Fayerweather Hall", "fayerweather"],
  ["lewisohn", "Lewisohn Hall", "ms", "Lewisohn Hall", "lewisohn"],
  ["diana", "Diana Center", "ms", "The Diana Center", "diana"],
  ["nwc", "Northwest Corner Building", "ms", "Northwest Corner Building", "northwest corner"],
  ["fairchild", "Fairchild Life Sciences", "ms", "Fairchild Hall", "fairchild"],
  ["dodge", "Dodge Hall", "ms", "Dodge Hall", "dodge hall"],
  ["lerner", "Lerner Hall", "ms", "Alfred Lerner Hall", "lerne"],
  ["chandler", "Chandler Hall", "ms", "Chandler Hall", "chandler"],
  ["cs", "Computer Science Building", "ms", "Computer Science", "computer science"],
  ["schapiro", "Schapiro CEPSR", "ms", "Schapiro Center (CEPSR)", "schapiro|cepsr"],
  ["horacemann", "Horace Mann (TC)", "ms", "Horace Mann", "horace mann"],
  ["zankel", "Zankel (TC)", "ms", "Zankel", "zankel"],
  ["macy", "Macy (TC)", "ms", "Macy", "macy"],
  ["thompson", "Thompson (TC)", "ms", "Thompson", "thompson"],
  ["russell", "Russell (TC)", "ms", "Russell", "russell"],
  ["grace", "Grace Dodge (TC)", "ms", "Grace Dodge", "grace dodge"],
  ["kraft", "Kraft Center", "ms", "Robert K Kraft Center for Jewish Student Life", "kraft"],
  ["casa", "Casa Hispánica", "ms", "Casa Hispánica", "casa hisp"],
  ["casaitaliana", "Casa Italiana", "ms", "Casa Italiana", "casa italiana"],
  ["heyman", "Heyman Center", "ms", "Heyman Center for the Humanities", "heyman"],
  ["earl", "Earl Hall", "ms", "Earl Hall", "earl hall"],
  ["butler", "Butler Library", "ms", "Butler Library", "butler library"],
  ["avery", "Avery Hall", "ms", ["Avery Hall", "Avery Extension"], "avery"],
  ["buell", "Buell Hall", "ms", "Buell Hall", "buell"],
  ["low", "Low Library", "ms", "Low Memorial Library", "low memorial|low library"],
  ["pulitzer", "Pulitzer Hall", "ms", "Pulitzer Hall", "pulitzer|journalism"],
  ["greenehall", "Jerome Greene Hall", "ms", "Jerome Greene Hall", "jerome green(?!e? ?sci| l)|jg anex"],
  ["sulzberger", "Sulzberger Hall", "ms", "Sulzberger Hall", "sulzberger"],
  ["altschul", "Altschul Hall", "ms", "Altschul Hall", "altschul"],
  ["elliott", "Elliott Hall", "ms", "Elliott Hall", "elliott? hall"],
  ["ihouse", "International House", "ms", "International House", "international house"],
  ["ssw", "School of Social Work", "ms", "School of Social Work", "social work"],
  ["kravis", "Kravis Hall", "mv", "Henry R. Kravis Hall", "kravis"],
  ["geffen", "Geffen Hall", "mv", "David Geffen Hall", "geffen"],
  ["greenesci", "Greene Science Center", "mv", "Jerome L. Greene Science Center", "jerome l gre|greene science"],
  ["prentis", "Prentis Hall", "mv", "Prentis Hall", "prentis"],
  ["lenfest", "Lenfest Center for the Arts", "mv", "Lenfest Center for the Arts", "lenfest"],
  ["forum", "The Forum", "mv", "The Forum", "forum"],
];
const AREAS = { ms: "Morningside & Barnard", mv: "Manhattanville" };

// Simplify a ring: drop points closer than 0.8 m to the last kept one and nearly straight corners.
function simplify(points) {
  const kept = [];
  for (const p of points) {
    const last = kept.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.8) kept.push(p);
  }
  if (kept.length > 3 && Math.hypot(kept[0][0] - kept.at(-1)[0], kept[0][1] - kept.at(-1)[1]) < 0.8) kept.pop();
  const out = kept.filter((p, i) => {
    const a = kept[(i - 1 + kept.length) % kept.length];
    const b = kept[(i + 1) % kept.length];
    const cross = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    return Math.abs(cross) / (Math.hypot(p[0] - a[0], p[1] - a[1]) * Math.hypot(b[0] - p[0], b[1] - p[1]) || 1) > 0.03;
  });
  return out.length >= 3 ? out : kept;
}

// OSM heights that are badly off for teaching buildings, replaced by the roof heights in NYC's
// BUILDING data set (5zhs-2jue, matched by footprint), or by storey count where NYC has none.
const HEIGHT_FIX = {
  738973812: 47.9, // Pupin Hall (OSM 14.1)
  274985956: 59.7, // Milstein Center (OSM 14)
  274995721: 37.1, // Butler Library
  274995757: 33, // Low Library, lantern above its own terrace
  274985964: 30, // Diana Center, seven storeys (OSM 5.4)
  274995776: 28, // Uris Hall, about seven storeys (OSM 13.2)
};
// Underground or below-grade parts that should not stand up as blocks.
const SKIP = new Set([398634902]); // Avery Extension, below the Avery lawn

const projected = source.filter((b) => !SKIP.has(b.id)).map((b) => {
  const ring = simplify(b.poly.map(project));
  const height = HEIGHT_FIX[b.id] || Number(b.height) || (Number(b.levels) ? Number(b.levels) * 3.5 : 12);
  const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
  return { id: b.id, name: b.name || null, height: Math.round(height * 10) / 10, ring, c };
});
const byId = new Map(projected.map((b) => [b.id, b]));
{
  const casa = projected.find((b) => b.name === "Casa Italiana");
  const u0 = Math.min(...casa.ring.map((p) => p[0]));
  const v0 = Math.max(...casa.ring.map((p) => p[1])) + 4;
  const iab = { id: -1, name: "International Affairs Building", height: 58, approx: true, ring: [[u0, v0], [u0 + 75, v0], [u0 + 75, v0 + 24], [u0, v0 + 24]] };
  iab.c = [u0 + 37.5, v0 + 12];
  // Drop OSM shapes that the slab covers (none expected), then add it.
  const covered = projected.filter((b) => b.c[0] > u0 && b.c[0] < u0 + 75 && b.c[1] > v0 && b.c[1] < v0 + 24);
  if (covered.length) console.warn("IAB slab covers", covered.map((b) => b.id + " " + b.name).join(", "));
  projected.push(iab);
  byId.set(iab.id, iab);
}

const places = {};
const rules = [];
for (const [key, label, area, where, pattern] of PLACES) {
  const hits = projected.filter((b) => [].concat(where).includes(b.name) && !SKIP.has(b.id));
  if (!hits.length) {
    console.warn(`No footprint for ${label}`);
    continue;
  }
  places[key] = { label, area, ids: hits.map((b) => b.id) };
  rules.push([pattern, key]);
}

// Street centre lines: kind 3 avenue / main road, 2 street, 1 pedestrian walk.
const ROAD_KIND = { primary: 3, secondary: 3, tertiary: 2, residential: 2, pedestrian: 1 };
const streets = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "campus-osm.json"), "utf8")).elements
  .filter((e) => e.type === "way" && e.tags?.name && ROAD_KIND[e.tags.highway] && e.geometry?.length > 1)
  .map((e) => ({ name: e.tags.name.replace(/^West /, "W ").replace(/ Street$/, " St").replace(/ Avenue$/, " Ave"), kind: ROAD_KIND[e.tags.highway], line: e.geometry.map((g) => project([g.lat, g.lon])) }));

// For the Map page: footpaths, steps and service lanes (the walking network), lawns and fields,
// and the campus grounds, all from the same OSM extract.
const osmWays = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "campus-osm.json"), "utf8")).elements
  .filter((e) => e.type === "way" && e.geometry?.length > 1);
const PATH_KIND = { footway: "f", path: "f", pedestrian: "f", steps: "s", service: "v" };
const footpaths = osmWays
  .filter((e) => PATH_KIND[e.tags?.highway] && !(e.tags.highway === "pedestrian" && e.tags.name))
  .map((e) => ({ kind: PATH_KIND[e.tags.highway], line: e.geometry.map((g) => project([g.lat, g.lon])) }));
const greenKind = (t = {}) => (t.leisure === "pitch" ? "p" : t.leisure === "park" || t.landuse === "recreation_ground" ? "k"
  : t.landuse === "grass" || t.leisure === "garden" || t.natural === "grass" || t.landuse === "village_green" ? "g" : "");
const greens = osmWays
  .filter((e) => greenKind(e.tags) && e.geometry.length > 3)
  .map((e) => ({ kind: greenKind(e.tags), ring: e.geometry.map((g) => project([g.lat, g.lon])) }));
const grounds = osmWays
  .filter((e) => ["university", "college", "school"].includes(e.tags?.amenity) && !e.tags.building && e.geometry.length > 3)
  .map((e) => e.geometry.map((g) => project([g.lat, g.lon])));
const flat = (line) => line.flatMap(([u, v]) => [Math.round(u * 2) / 2, Math.round(v * 2) / 2]);

const areas = {};
for (const [area, label] of Object.entries(AREAS)) {
  const pts = Object.values(places).filter((p) => p.area === area).flatMap((p) => p.ids.flatMap((id) => byId.get(id).ring));
  const box = [
    Math.min(...pts.map((p) => p[0])) - MARGIN[area], Math.min(...pts.map((p) => p[1])) - MARGIN[area],
    Math.max(...pts.map((p) => p[0])) + MARGIN[area], Math.max(...pts.map((p) => p[1])) + MARGIN[area],
  ].map((n) => Math.round(n));
  const inBox = (p) => p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3];
  // Named streets and walks (OpenStreetMap, data/campus-osm.json), clipped loosely to the box.
  const roads = streets
    .map(({ name, kind, line }) => [name, kind, line])
    .filter(([, , line]) => line.some(inBox))
    .map(([name, kind, line]) => [name, kind, line.flatMap(([u, v]) => [Math.round(u), Math.round(v)])]);
  // Context sheds, kiosks and slivers under 80 m² are left out; teaching buildings always stay.
  const teachingIds = new Set(Object.values(places).flatMap((p) => p.ids));
  const footprint = (ring) => Math.abs(ring.reduce((sum, q, j) => sum + q[0] * ring[(j + 1) % ring.length][1] - ring[(j + 1) % ring.length][0] * q[1], 0)) / 2;
  const buildings = projected
    .filter((b) => inBox(b.c) && b.ring.length >= 3 && (teachingIds.has(b.id) || footprint(b.ring) >= 80))
    .map((b) => [b.id, b.name, b.height, b.ring.flatMap(([u, v]) => [Math.round(u * 2) / 2, Math.round(v * 2) / 2])]);
  const paths = footpaths.filter(({ line }) => line.some(inBox)).map(({ kind, line }) => [kind, flat(line)]);
  const lawns = greens.filter(({ ring }) => ring.some(inBox)).map(({ kind, ring }) => [kind, flat(ring)]);
  const campus = grounds.filter((ring) => ring.some(inBox)).map(flat);
  areas[area] = { label, box, buildings, roads, paths, greens: lawns, grounds: campus };
  console.log(`${label}: ${buildings.length} buildings, ${paths.length} paths, ${lawns.length} greens, ${campus.length} grounds, ${box[2] - box[0]} x ${box[3] - box[1]} m`);
}

fs.writeFileSync(OUTPUT, JSON.stringify({ version: 1, builtAt: new Date().toISOString(), areas, places, rules }));
console.log(`Wrote ${path.relative(ROOT, OUTPUT)}: ${Object.keys(places).length} teaching buildings, ${(fs.statSync(OUTPUT).size / 1024).toFixed(0)} KB`);
