// Per le prove di velocità: il tempo di CPU di questo processo, non quello
// dell'orologio, che con bun run check (tutto in parallelo) cresce di parecchie volte.

/** Quanti ms di CPU servono a `run`. */
export function cpuMs(run: () => void): number {
  const start = process.cpuUsage();
  run();
  const { user, system } = process.cpuUsage(start);
  return (user + system) / 1000;
}
