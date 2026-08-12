/**
 * Learned top→bottom order of Cursor's Alt+↓/↑ agent list.
 *
 * The Status dial order is not the same list, so we discover adjacency while
 * Focus Dial walks and cache it for exact shortest-path jumps next time.
 */
export class AltAgentMap {
  /** Top-to-bottom agent ids. */
  private order: string[] = [];

  get length(): number {
    return this.order.length;
  }

  clear(): void {
    this.order = [];
  }

  indexOf(id: string): number {
    return this.order.indexOf(id);
  }

  /**
   * Shortest Alt path between two known agents.
   * @returns undefined if either id has not been observed yet
   */
  path(
    fromId: string,
    toId: string,
  ): { dir: "next" | "prev"; steps: number } | undefined {
    const from = this.order.indexOf(fromId);
    const to = this.order.indexOf(toId);
    if (from < 0 || to < 0 || from === to) {
      return undefined;
    }
    if (to > from) {
      return { dir: "next", steps: to - from };
    }
    return { dir: "prev", steps: from - to };
  }

  /**
   * Record a walk: `startId` then each id visited in `dir` order.
   */
  recordWalk(
    startId: string,
    visited: string[],
    dir: "next" | "prev",
  ): void {
    if (visited.length === 0) {
      this.touch(startId);
      return;
    }
    const topToBottom =
      dir === "next"
        ? [startId, ...visited]
        : [...visited].reverse().concat(startId);
    this.mergeTopToBottom(topToBottom);
  }

  private touch(id: string): void {
    if (!this.order.includes(id)) {
      this.order.push(id);
    }
  }

  private mergeTopToBottom(seq: string[]): void {
    const unique = dedupeAdjacent(seq);
    if (unique.length === 0) {
      return;
    }
    if (this.order.length === 0) {
      this.order = unique;
      return;
    }

    const first = unique[0]!;
    const last = unique[unique.length - 1]!;
    const iFirst = this.order.indexOf(first);
    const iLast = this.order.indexOf(last);

    if (iFirst >= 0 && iLast >= 0 && iLast >= iFirst) {
      this.order = dedupeKeepOrder([
        ...this.order.slice(0, iFirst),
        ...unique,
        ...this.order.slice(iLast + 1),
      ]);
      return;
    }

    if (iFirst >= 0 && iLast < 0) {
      // Extends downward from a known head.
      this.order = dedupeKeepOrder([
        ...this.order.slice(0, iFirst),
        ...unique,
        ...this.order.slice(iFirst + 1).filter((id) => !unique.includes(id)),
      ]);
      return;
    }

    if (iLast >= 0 && iFirst < 0) {
      // Extends upward, ending at a known agent.
      this.order = dedupeKeepOrder([
        ...unique.slice(0, -1),
        ...this.order.slice(iLast),
      ]);
      return;
    }

    // Overlap on a middle id only (first/last unknown).
    for (let s = 0; s < unique.length; s++) {
      const at = this.order.indexOf(unique[s]!);
      if (at < 0) {
        continue;
      }
      this.order = dedupeKeepOrder([
        ...unique.slice(0, s),
        ...this.order.slice(0, at),
        ...unique.slice(s),
        ...this.order.slice(at + 1).filter((id) => !unique.includes(id)),
      ]);
      return;
    }

    if (unique.length > this.order.length) {
      this.order = unique;
    }
  }
}

function dedupeAdjacent(ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (out[out.length - 1] !== id) {
      out.push(id);
    }
  }
  return out;
}

function dedupeKeepOrder(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    out.push(id);
  }
  return out;
}

export const altAgentMap = new AltAgentMap();
