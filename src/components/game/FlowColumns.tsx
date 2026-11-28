"use client";
import { Children, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const COL_WIDTH = 320; // w-80
const GAP = 16; // gap-4
const BOTTOM_MARGIN = 24;

/**
 * Stacks blocks top to bottom and never scrolls: when the next block would run
 * off the bottom of the window it starts a new column beside the previous one.
 * Blocks are absolutely positioned so moving between columns never remounts them.
 */
export function FlowColumns({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);
  const keys = items.map((c, i) => String((c as { key?: string | null }).key ?? i));
  const keyList = keys.join("|");
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [layout, setLayout] = useState<{ pos: { left: number; top: number }[]; width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const compute = () => {
      const top = container.getBoundingClientRect().top + window.scrollY;
      const maxHeight = Math.max(200, window.innerHeight - top - BOTTOM_MARGIN);
      const pos: { left: number; top: number }[] = [];
      let col = 0;
      let y = 0;
      let height = 0;
      for (const el of itemRefs.current.slice(0, items.length)) {
        const h = el?.offsetHeight ?? 0;
        if (y > 0 && y + h > maxHeight) {
          col++;
          y = 0;
        }
        pos.push({ left: col * (COL_WIDTH + GAP), top: y });
        height = Math.max(height, y + h);
        if (h > 0) y += h + GAP;
      }
      const width = (col + 1) * COL_WIDTH + col * GAP;
      setLayout((prev) =>
        prev && prev.width === width && prev.height === height && JSON.stringify(prev.pos) === JSON.stringify(pos)
          ? prev
          : { pos, width, height },
      );
    };

    compute();
    const ro = new ResizeObserver(compute);
    for (const el of itemRefs.current.slice(0, items.length)) if (el) ro.observe(el);
    window.addEventListener("resize", compute);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", compute);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyList]);

  return (
    <div
      ref={containerRef}
      className="relative shrink-0 transition-[width] duration-200"
      style={{ width: layout?.width ?? COL_WIDTH, height: layout?.height ?? 0 }}
    >
      {items.map((child, i) => (
        <div
          key={keys[i]}
          ref={(el) => {
            itemRefs.current[i] = el;
          }}
          className="absolute"
          style={{
            width: COL_WIDTH,
            left: layout?.pos[i]?.left ?? 0,
            top: layout?.pos[i]?.top ?? 0,
            visibility: layout ? "visible" : "hidden",
          }}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
