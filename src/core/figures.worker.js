// Works the figures out away from the page, so the intro can start at once.
import { relics, sample, shapes, solid } from "./figures.js";

onmessage = ({ data: { id, kind, index, count } }) => {
  let seed = 7 + index; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const out = kind === "solid" ? solid(relics[index]) : sample(shapes[index], count, rnd);
  postMessage({ id, out }, Object.values(out).map((a) => a.buffer));
};
