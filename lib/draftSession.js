const WAIT_MS = 45000;
const timers = new Map();
const dirtyIds = new Set();
let bound = false;

function bindHide() {
  if (bound || typeof window === "undefined") return;
  bound = true;
  window.addEventListener("pagehide", () => {
    for (const id of dirtyIds) sendCheckpoint(id, true);
  });
}

function sendCheckpoint(surveyId, keepalive) {
  fetch(`/api/surveys/${surveyId}/revisions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    keepalive,
  }).catch(() => {});
}

export function noteDraftSave(surveyId, { dirty, previewUrl } = {}) {
  if (typeof window === "undefined" || !surveyId) return;
  bindHide();
  window.dispatchEvent(
    new CustomEvent("survey-draft", {
      detail: { id: surveyId, dirty: Boolean(dirty), previewUrl: previewUrl || "" },
    })
  );
  const existing = timers.get(surveyId);
  if (existing) clearTimeout(existing);
  if (!dirty) {
    timers.delete(surveyId);
    dirtyIds.delete(surveyId);
    return;
  }
  dirtyIds.add(surveyId);
  timers.set(
    surveyId,
    setTimeout(() => {
      timers.delete(surveyId);
      sendCheckpoint(surveyId, false);
    }, WAIT_MS)
  );
}

export function clearDraftSession(surveyId) {
  const existing = timers.get(surveyId);
  if (existing) clearTimeout(existing);
  timers.delete(surveyId);
  dirtyIds.delete(surveyId);
}
