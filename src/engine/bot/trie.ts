/**
 * Compact prefix tree over word keys (one char per tile, IJ = "Ĳ").
 *
 * Stored in typed arrays (first-child / next-sibling) so the full Dutch list
 * (~300k words) costs a few MB instead of hundreds of MB of JS objects.
 * Node 0 is the root.
 */
export class Trie {
  private constructor(
    private readonly firstChild: Int32Array,
    private readonly nextSibling: Int32Array,
    private readonly chars: Uint16Array,
    private readonly terminal: Uint8Array,
    readonly size: number,
  ) {}

  /** Build from keys sorted ascending (default JS sort) without duplicates. */
  static fromSortedKeys(keys: readonly string[]): Trie {
    let capacity = 1;
    for (const k of keys) capacity += k.length;
    const firstChild = new Int32Array(capacity).fill(-1);
    const nextSibling = new Int32Array(capacity).fill(-1);
    const lastChild = new Int32Array(capacity).fill(-1);
    const chars = new Uint16Array(capacity);
    const terminal = new Uint8Array(capacity);
    let size = 1;

    // Nodes on the path of the previous word; sorted input means a new word
    // shares a prefix with it and only appends nodes after that prefix.
    const path: number[] = [0];
    let previous = "";

    for (const key of keys) {
      let common = 0;
      while (common < key.length && common < previous.length && key[common] === previous[common]) common++;
      path.length = common + 1;
      for (let i = common; i < key.length; i++) {
        const parent = path[i];
        const node = size++;
        chars[node] = key.charCodeAt(i);
        if (lastChild[parent] === -1) firstChild[parent] = node;
        else nextSibling[lastChild[parent]] = node;
        lastChild[parent] = node;
        path.push(node);
      }
      terminal[path[key.length]] = 1;
      previous = key;
    }

    return new Trie(firstChild.slice(0, size), nextSibling.slice(0, size), chars.slice(0, size), terminal.slice(0, size), size);
  }

  child(node: number, char: string): number {
    const code = char.charCodeAt(0);
    for (let c = this.firstChild[node]; c !== -1; c = this.nextSibling[c]) {
      if (this.chars[c] === code) return c;
    }
    return -1;
  }

  /** Calls fn(char, childNode) for every child. */
  forEachChild(node: number, fn: (char: string, child: number) => void) {
    for (let c = this.firstChild[node]; c !== -1; c = this.nextSibling[c]) fn(String.fromCharCode(this.chars[c]), c);
  }

  isTerminal(node: number): boolean {
    return this.terminal[node] === 1;
  }

  has(key: string): boolean {
    let node = 0;
    for (const ch of key) {
      node = this.child(node, ch);
      if (node === -1) return false;
    }
    return this.isTerminal(node);
  }
}
