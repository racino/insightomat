"use client";

import { useEffect, useRef } from "react";

export function useServerSync(snapshot, apply) {
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const seen = useRef(snapshot);
  useEffect(() => {
    if (Object.is(seen.current, snapshot)) return;
    seen.current = snapshot;
    applyRef.current();
  }, [snapshot]);
}
