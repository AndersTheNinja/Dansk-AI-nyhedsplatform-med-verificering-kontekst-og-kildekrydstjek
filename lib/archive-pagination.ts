/** Follow the server cursor until the whole matching archive has been read.
 * Never infer completion from a short/empty display page: deduplication can remove every row.
 */
export type ArchiveCursorPage = { asOf: string; nextOffset: number | null };
export async function loadCompleteArchive<T extends ArchiveCursorPage>(options: {
  initialOffset: number;
  maxPages?: number;
  initialAsOf?: string;
  signal: AbortSignal;
  read: (offset: number, asOf?: string) => Promise<T>;
  onPage: (page: T, offset: number) => void;
  pause: (signal: AbortSignal) => Promise<void>;
}): Promise<void> {
  let offset = options.initialOffset;
  let asOf = options.initialAsOf;
  let pages = 0;
  while (!options.signal.aborted) {
    const page = await options.read(offset, asOf);
    if (options.signal.aborted) return;
    if (!page.asOf || (asOf && page.asOf !== asOf) ||
        !(page.nextOffset === null || (Number.isSafeInteger(page.nextOffset) && page.nextOffset > offset))) {
      throw new Error("Invalid archive cursor");
    }
    options.onPage(page, offset);
    if (page.nextOffset === null || ++pages >= (options.maxPages ?? Infinity)) return;
    offset = page.nextOffset;
    asOf = page.asOf;
    await options.pause(options.signal);
  }
}

export function archivePause(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => { clearTimeout(timer); signal.removeEventListener("abort", finish); resolve(); };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  });
}
