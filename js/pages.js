// What is on the pages. Oldest first, four wins to a spread (two a page), then 40 blank spreads.
// Win text is only ever set with textContent; pictures are blob: URLs from storage.
// Each page of each spread is its own element; the spreads either side of the open one are built
// ahead of time and parked in a hidden holder, so a page can be picked up instantly.
import { $, prefs } from "./util.js";
import { book } from "./book.js";

const PER = 4, BLANK = 40;
const TILT = [-1.2, 1, 1.4, -0.9];
const TAPE = ["#d9bd85", "#8fbcae"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august",
                "september", "october", "november", "december"];

export const pages = { wins: [], store: null, spread: 0, pending: null };   // pending: a win whose print has not landed yet
export const slots = [$("slotL"), $("slotR")];
const holder = $("pre");
const built = new Map();                              // "spread:side" -> element

export const written = () => Math.ceil(total() / PER);          // spreads with something on them
export const spreadCount = () => Math.max(1, written()) + BLANK;
export const latest = () => Math.max(0, written() - 1);

// Long writing runs on into the next free space, like a paper notebook. One entry, shown in as many parts as it needs.
let items = [];
export const total = () => items.length;
export const indexOf = (w) => Math.max(0, items.findIndex((i) => i.id === w.id));
export function snap(els) {
  for (const el of els) {
    el.style.marginTop = "";
    const gap = parseFloat(getComputedStyle(el).lineHeight), base = parseFloat(getComputedStyle(el).marginTop);
    if (gap && el.offsetParent) el.style.marginTop = base + ((gap - (el.offsetTop % gap)) % gap) + "px";
  }
}
function fit(text, index, full, fresh) {
  const side = index % 4 < 2 ? 0 : 1;
  const page = make("div", "page " + (side ? "right" : "left"));
  if (!side && index % 4 === 0 && fresh) page.append(make("div", "month", "may"));
  let boxes_i = 0;
  const boxes = (full ? [0] : [0, 1]).map(() => { const dated = fresh && (full || index % 2 === boxes_i++);
    const s = make("div", dated ? "slot text" : "slot text cont"), cap = make("div", "cap"), w = make("div", "written");
    cap.append(make("span", "date", "\u00a0")); if (dated) s.append(cap); s.append(w); page.append(s); return w; });
  slots[side].append(page);
  snap(page.querySelectorAll(".cap, .written"));
  const box = boxes[full ? 0 : index % 2];
  const fits = (n) => { box.textContent = text.slice(0, n); return box.scrollHeight <= box.clientHeight + 1; };
  let n = text.length;
  if (box.clientHeight && !fits(n)) {
    let lo = 1, hi = n;
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; }
    const cut = Math.max(text.lastIndexOf(" ", lo), text.lastIndexOf("\n", lo));
    n = cut > lo / 2 ? cut + 1 : lo;
  }
  page.remove();
  return n;
}
function flow() {
  items = [];
  for (const w of pages.wins) {
    if (w.kind === "screenshot" || !w.text) { items.push({ ...w, fresh: newDay(w, items.at(-1)) }); continue; }
    let rest = w.text, cont = false;
    while (rest) { const fresh = !cont && newDay(w, items.at(-1));
      let n = fit(rest, items.length, false, fresh), full = false;
      if (n < rest.length && items.length % 2 === 0) { full = true; n = fit(rest, items.length, true, fresh); }   // long writing gets the whole page
      items.push({ ...w, text: rest.slice(0, n), cont, fresh });
      if (full) items.push({ id: w.id, createdAt: w.createdAt, filler: true }); rest = rest.slice(n); cont = true; }
  }
}
export const reflow = () => setWins(pages.wins, pages.store, { jump: false });

const day = (w) => new Date(w.createdAt).toDateString();
const newDay = (w, prev) => !w.cont && (!prev || day(w) !== day(prev));

const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// A picture fits a 27 x 14.5 unit box; a note long enough to wrap takes a line of that height for itself.
function size(img, win) {
  const w = win.width || 4, h = win.height || 3, k = Math.min(27 / w, (win.text.length > 20 ? 12.2 : 14.5) / h);
  img.style.width = `calc(var(--u) * ${(w * k).toFixed(2)})`;
  img.style.aspectRatio = `${w} / ${h}`;
}

function slot(win, index) {
  const s = make("div", "slot");
  s.dataset.id = win.id;
  if (pages.pending === win.id && !win.cont) s.classList.add("pending");
  const d = new Date(win.createdAt);
  const date = make("span", "date", !win.fresh ? "" : `${DAYS[d.getDay()]} ${d.getDate()}`);
  if (win.kind === "screenshot" && win.image) {
    const print = make("div", "print");
    print.style.setProperty("--tilt", TILT[index % 4] + "deg");
    const tape = make("div", "tape");
    tape.style.setProperty("--tape", TAPE[index % 2]);
    const img = make("img");
    img.alt = ""; img.draggable = false;
    size(img, win);
    const store = pages.store;
    img.onerror = () => {                              // the link did not load: try the picture another way, once each
      const step = (img.dataset.tried = String(+(img.dataset.tried || 0) + 1));
      const shipped = () => { if (win.id === prefs.get("example", null)) img.src = "art/example.png"; };
      if (step === "1" && store.plain) store.plain(win).then((u) => (u ? (img.src = u) : shipped()), shipped);
      else if (step === "1" || step === "2") { img.dataset.tried = "3"; shipped(); }
    };
    store.url(win).then((u) => { if (u) img.src = u; }).catch(() => {});
    print.append(tape, img);
    const cap = make("div", "cap");
    cap.append(date, win.text ? make("span", "note", win.text) : make("span", "add", "+ note"));
    s.append(print, cap);
  } else {                                           // a text-only win is written straight onto the page
    s.classList.add("text");
    if (win.fresh) { const cap = make("div", "cap"); cap.append(date); s.append(cap); } else s.classList.add("cont");
    s.append(make("div", "written", win.text));
  }
  return s;
}

// One page of one spread. side 0 = left, 1 = right.
function build(spread, side) {
  const el = make("div", "page " + (side ? "right" : "left"));
  const first = spread * PER + side * 2;
  const wins = items.slice(first, first + 2);
  if (side === 0) {
    const lead = items[spread * PER];
    if (!lead || lead.fresh) el.append(make("div", "month", lead ? MONTHS[new Date(lead.createdAt).getMonth()] : ""));
  }
  wins.forEach((w, i) => { if (!w.filler) el.append(slot(w, side * 2 + i)); });
  for (let i = wins.length; i < 2; i++) {
    const s = make("div", "slot empty");
    if (first + i === items.length) {             // the next free place: a pencilled frame that takes a picture
      s.classList.add("next");
      const b = make("div", "plus");
      b.append(make("span", "cross", "+"), make("span", null, "add a win"));
      s.append(b);
    }
    el.append(s);
  }
  const onlyExample = pages.wins.length === 1 && pages.wins[0].id === prefs.get("example", null);
  if ((!pages.wins.length || onlyExample) && spread === 0 && side === 1)
    el.append(make("div", "firstline", onlyExample ? "that one is an example. drop a screenshot on the book and yours gets taped in here"
      : "drop a screenshot on the book and it gets taped in here"));
  el.append(make("div", "aa", "Aa"));

  el.dataset.spread = spread;
  return el;
}

export function pageEl(spread, side) {
  const key = spread + ":" + side;
  if (!built.has(key)) { const el = build(spread, side); built.set(key, el); holder.append(el); }
  return built.get(key);
}
export const stash = (el) => { if (el) holder.append(el); };

// Keep the open spread and its neighbours built; drop the rest.
export function tidy() {
  const keep = new Set();
  for (let s = pages.spread - 1; s <= pages.spread + 1; s++) {
    if (s < 0 || s >= spreadCount()) continue;
    for (const side of [0, 1]) { keep.add(s + ":" + side); pageEl(s, side); }
  }
  for (const [key, el] of built) if (!keep.has(key)) { el.remove(); built.delete(key); }
  if (pages.wins.length) prefs.set("at", pages.spread);
  $("flat").classList.toggle("marked", pages.spread === latest());   // the ribbon keeps your place: the latest spread
}

export function show(spread = pages.spread) {
  pages.spread = Math.max(0, Math.min(spread, spreadCount() - 1));
  for (const side of [0, 1]) {
    const old = slots[side].firstElementChild, el = pageEl(pages.spread, side);
    if (old !== el) { slots[side].replaceChildren(el); stash(old); }
  }
  tidy();
}

// Put the page boxes where the render says the paper is, as fractions of the flat book.
export function placePages() {
  const O = book.meta.open, pc = (v) => (v * 100).toFixed(3) + "%";
  for (const [el, b] of [[slots[0], O.leftPage], [slots[1], O.rightPage], [holder, O.rightPage]]) {
    el.style.left = pc(b.x); el.style.top = pc(b.y); el.style.width = pc(b.w); el.style.height = pc(b.h);
  }
}

// Only call when no page is in the air (turn.js whenIdle).
export function setWins(wins, store, { jump = true } = {}) {
  pages.wins = wins; pages.store = store;
  for (const el of built.values()) el.remove();
  built.clear();
  flow();
  slots.forEach((s) => s.replaceChildren());
  show(jump ? latest() : pages.spread);
}

export const slotFor = (id) => slots.map((s) => [...s.querySelectorAll(".slot[data-id]")].find((e) => e.dataset.id === id)).find(Boolean);

// A note changed: rewrite just that caption, wherever the win is built.
export function patchCaption(win) {
  for (const el of document.querySelectorAll(".slot[data-id]")) {
    if (el.dataset.id !== win.id) continue;
    const words = el.querySelector(".written"), cap = el.querySelector(".cap");
    if (words) words.textContent = win.text;
    else if (cap) {
      cap.replaceChildren(cap.firstChild, win.text ? make("span", "note", win.text) : make("span", "add", "+ note"));
      const img = el.querySelector(".print img");
      if (img) size(img, win);
    }
  }
}
