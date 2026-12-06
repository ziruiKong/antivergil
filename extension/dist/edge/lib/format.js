// Display helpers. Pure module. Missing data is always "Unknown".

export const UNKNOWN = "Unknown";
export const DAY_SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function clock(minutes) {
  if (typeof minutes !== "number") return UNKNOWN;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m).padStart(2, "0")}${suffix}`;
}

export function meetingTime(section) {
  if (!section || section.start === null || !section.days.length) return UNKNOWN;
  const days = section.days.map((d) => DAY_SHORT[d]).join(" ");
  return `${days} ${section.startLabel || clock(section.start)}–${section.endLabel || clock(section.end)}`;
}

export function creditsLabel(value) {
  if (typeof value !== "number") return UNKNOWN;
  return `${value} ${value === 1 ? "credit" : "credits"}`;
}

export function courseCredits(course) {
  if (typeof course.points === "number") return creditsLabel(course.points);
  if (course.pointsRange) return `${course.pointsRange[0]}–${course.pointsRange[1]} credits`;
  return UNKNOWN;
}

export function enrollment(section) {
  if (typeof section?.enrolled !== "number" || typeof section?.capacity !== "number") return UNKNOWN;
  return `${section.enrolled} / ${section.capacity}`;
}

export const orUnknown = (value) => (value === null || value === undefined || value === "" ? UNKNOWN : String(value));

export function titleCase(text) {
  if (!text) return UNKNOWN;
  // The catalog ships many titles in all caps; soften them without changing words.
  if (text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(And|Of|The|In|For|To|On|A|An|With)\b/g, (m, w, i) => (i === 0 ? m : m.toLowerCase()))
    .replace(/\b(Ii|Iii|Iv)\b/g, (m) => m.toUpperCase());
}

export function timeAgo(ms, now = Date.now()) {
  const minutes = Math.round((now - ms) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}
