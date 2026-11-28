function gcd(left, right) {
  let a = Math.abs(left);
  let b = Math.abs(right);
  while (b) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a || 1;
}

function buildSets(ids, perSet, setCount, step) {
  const sets = [];
  for (let index = 0; index < setCount; index += 1) {
    const set = [];
    const used = new Set();
    for (let slot = 0; slot < perSet; slot += 1) {
      const id = ids[(index + slot * step) % ids.length];
      if (used.has(id)) return null;
      used.add(id);
      set.push(id);
    }
    sets.push(set);
  }
  return sets;
}

function stepFor(count, perSet, setCount) {
  let bestStep = 1;
  let bestCoverage = -1;
  for (let candidate = 1; candidate < count; candidate += 1) {
    if (candidate > 1 && gcd(candidate, count) !== 1) continue;
    const sets = buildSets(Array.from({ length: count }, (_, index) => index), perSet, setCount, candidate);
    if (!sets) continue;
    const coverage = new Set(sets.flat()).size;
    const betterCoverage = coverage > bestCoverage;
    const sameCoveragePreferSmaller = coverage === bestCoverage && candidate > 1 && (bestStep === 1 || candidate < bestStep);
    if (betterCoverage || sameCoveragePreferSmaller) {
      bestCoverage = coverage;
      bestStep = candidate;
    }
  }
  return bestStep;
}

export function maxDiffPerSet(optionCount, requested) {
  const count = Number(optionCount) || 0;
  if (count < 3) return 2;
  const upper = Math.min(5, count - 1);
  const raw = Number(requested);
  const value = Number.isFinite(raw) ? Math.round(raw) : 4;
  return Math.min(upper, Math.max(2, value));
}

export function maxDiffDesign(question) {
  const ids = (question?.options || []).map((option) => String(option?.id || "")).filter(Boolean);
  const perSet = maxDiffPerSet(ids.length, question?.settings?.perSet);
  if (ids.length < perSet + 1) return { perSet, sets: [] };
  const setCount = Math.min(12, ids.length, Math.max(1, Math.ceil((ids.length * 3) / perSet)));
  const step = stepFor(ids.length, perSet, setCount);
  const sets = buildSets(ids, perSet, setCount, step) || [];
  return { perSet, sets };
}

export function maxDiffTouched(value) {
  if (!Array.isArray(value)) return value != null && value !== "";
  return value.some((entry) => entry && (entry.best || entry.worst));
}

export function maxDiffComplete(question, value) {
  const { sets } = maxDiffDesign(question);
  if (!sets.length || !Array.isArray(value) || value.length !== sets.length) return false;
  return sets.every((set, index) => {
    const best = value[index]?.best;
    const worst = value[index]?.worst;
    return set.includes(best) && set.includes(worst) && best !== worst;
  });
}
