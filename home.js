(() => {
  "use strict";
  // Screenshot wall for the home hero. The shots are rendered into #wall-data at build time;
  // this script only builds the animated columns and the pause control.
  const WALL_FIRST_MS = 2000;
  const WALL_SHOW_MS = 14000;
  const WALL_ART_MS = 8000;

  const data = document.querySelector("#wall-data");
  const wall = document.querySelector("#hero-wall");
  const pause = document.querySelector("#wall-pause");
  if (!data || !wall || !pause) return;

  let shots = [];
  try { shots = JSON.parse(data.textContent); } catch { return; }
  // With reduced motion or Data Saver the card art stays put.
  if (shots.length < 4 || matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.connection?.saveData) return;

  const make = (tag, className) => { const node = document.createElement(tag); if (className) node.className = className; return node; };
  const columns = [shots.filter((_, n) => n % 2 === 0), shots.filter((_, n) => n % 2 === 1)];
  wall.replaceChildren(...columns.map((column, n) => {
    const track = make("div", `wall-track wall-track-${n + 1}`);
    for (const shot of [...column, ...column]) {
      const tile = make("figure", "wall-tile");
      const img = make("img");
      img.src = shot.src;
      img.alt = "";
      img.width = 960;
      img.height = 600;
      img.decoding = "async";
      img.loading = "lazy";
      img.fetchPriority = "low";
      const caption = make("figcaption");
      caption.textContent = shot.title;
      tile.append(img, caption);
      track.append(tile);
    }
    const holder = make("div", "wall-column");
    holder.append(track);
    return holder;
  }));
  wall.hidden = false;

  const art = wall.parentElement;
  art.classList.add("has-wall");
  let timer;
  const cycle = showWall => {
    art.classList.toggle("show-wall", showWall);
    timer = setTimeout(() => cycle(!showWall), showWall ? WALL_SHOW_MS : WALL_ART_MS);
  };
  timer = setTimeout(() => cycle(true), WALL_FIRST_MS);
  pause.hidden = false;
  // Hovering the animation with a mouse pauses it (the scroll and the card/wall crossfade) until the pointer leaves.
  art.addEventListener("pointerenter", event => {
    if (event.pointerType !== "mouse") return;
    art.classList.add("wall-hover");
    clearTimeout(timer);
  });
  art.addEventListener("pointerleave", event => {
    if (event.pointerType !== "mouse" || !art.classList.contains("wall-hover")) return;
    art.classList.remove("wall-hover");
    if (!art.classList.contains("wall-paused")) timer = setTimeout(() => cycle(!art.classList.contains("show-wall")), 5000);
  });
  pause.addEventListener("click", () => {
    const paused = art.classList.toggle("wall-paused");
    pause.setAttribute("aria-pressed", String(paused));
    pause.textContent = paused ? "Play animation" : "Pause animation";
    clearTimeout(timer);
    if (!paused) timer = setTimeout(() => cycle(!art.classList.contains("show-wall")), WALL_ART_MS);
  });
})();
