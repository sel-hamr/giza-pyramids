// Hands figure work to a few background workers and gives back a promise for each piece.
const waiting = new Map(), workers = []; let next = 0;
const worker = () => {
  const w = new Worker(new URL("./figures.worker.js", import.meta.url), { type: "module" });
  w.onmessage = ({ data }) => { waiting.get(data.id)(data.out); waiting.delete(data.id); if (!waiting.size) { workers.forEach((x) => x.terminate()); workers.length = 0; } };
  return w;
};
/** kind "solid": mesh of relic `index`. kind "dots": `count` points on figure `index`. */
export const forge = (kind, index, count) => new Promise((done) => { const id = next++; waiting.set(id, done); (workers[id % 3] ??= worker()).postMessage({ id, kind, index, count }); });
