"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { buttonInk } from "@/lib/theme";
import { MEDIA_MAX_BYTES, MEDIA_MIN_MS, formatClock, recordingMaxMs } from "@/lib/recording";

function baseType(mime) {
  return String(mime || "").split(";")[0].trim().toLowerCase();
}

function pickMime(kind) {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = kind === "video" ? ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

export function MediaCapture({ question, value, onChange, onBusy, primary, slug, mode, recipientToken, locale, t }) {
  const kind = question.type === "video" ? "video" : "audio";
  const maxMs = recordingMaxMs(question);
  const [phase, setPhase] = useState(value?.key || value?.preview ? "ready" : "idle");
  const [elapsed, setElapsed] = useState(0);
  const [localUrl, setLocalUrl] = useState(() => (String(value?.url || "").startsWith("blob:") ? value.url : ""));
  const [message, setMessage] = useState("");
  const recorderRef = useRef(null);
  const sessionRef = useRef(0);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startedRef = useRef(0);
  const previewRef = useRef(null);
  const localUrlRef = useRef(localUrl);
  const busyRef = useRef(false);
  const onBusyRef = useRef(onBusy);
  localUrlRef.current = localUrl;
  onBusyRef.current = onBusy;
  const ink = buttonInk(primary || "#0f6f6a");

  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (busyRef.current) onBusyRef.current?.(false);
    };
  }, []);

  useEffect(() => {
    const node = previewRef.current;
    if (!node || phase !== "recording" || !streamRef.current) return undefined;
    node.srcObject = streamRef.current;
    node.play?.().catch(() => {});
    return () => {
      node.srcObject = null;
    };
  }, [phase]);

  function say(key) {
    return t(key);
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  function remember(url) {
    if (localUrlRef.current && localUrlRef.current !== url) URL.revokeObjectURL(localUrlRef.current);
    localUrlRef.current = url;
    setLocalUrl(url);
  }

  async function upload(blob, durationMs, contentType) {
    if (mode === "preview") {
      const url = URL.createObjectURL(blob);
      remember(url);
      onChange({ preview: true, durationMs, contentType, size: blob.size, url });
      setPhase("ready");
      return;
    }
    setPhase("uploading");
    const form = new FormData();
    const extension = contentType === "audio/mp4" ? "m4a" : contentType.split("/")[1] || "webm";
    form.set("file", blob, `nagranie.${extension}`);
    form.set("questionId", question.id);
    form.set("durationMs", String(durationMs));
    form.set("recipientToken", recipientToken || "");
    form.set("locale", locale || "");
    const response = await fetch(`/api/public/${slug}/media`, { method: "POST", body: form });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "chrome.media_failed");
    const url = URL.createObjectURL(blob);
    remember(url);
    onChange({ key: data.key, contentType: data.contentType, durationMs, size: blob.size });
    setPhase("ready");
  }

  async function finish(recorder) {
    clearInterval(timerRef.current);
    stopStream();
    const durationMs = Math.max(0, Date.now() - startedRef.current);
    const mime = baseType(recorder.mimeType) || (kind === "video" ? "video/webm" : "audio/webm");
    const blob = new Blob(chunksRef.current, { type: mime });
    chunksRef.current = [];
    setElapsed(Math.round(durationMs / 1000));
    if (durationMs < MEDIA_MIN_MS || !blob.size) {
      setMessage(say("chrome.media_short"));
      setPhase("idle");
      return;
    }
    if (blob.size > MEDIA_MAX_BYTES) {
      setMessage(say("chrome.media_too_big"));
      setPhase("idle");
      return;
    }
    busyRef.current = true;
    onBusyRef.current?.(true);
    try {
      await upload(blob, durationMs, mime);
      setMessage("");
    } catch (error) {
      const text = String(error?.message || "");
      setMessage(text.startsWith("chrome.") ? say(text) : text || say("chrome.media_failed"));
      setPhase(value?.key || value?.preview ? "ready" : "idle");
    } finally {
      busyRef.current = false;
      onBusyRef.current?.(false);
    }
  }

  async function start() {
    if (phase === "recording" || phase === "uploading" || phase === "starting") return;
    const session = sessionRef.current + 1;
    sessionRef.current = session;
    setPhase("starting");
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMessage(say("chrome.media_unsupported"));
      setPhase(value?.key || value?.preview ? "ready" : "idle");
      return;
    }
    const mime = pickMime(kind);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(kind === "video" ? { audio: true, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } } : { audio: true });
      if (sessionRef.current !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        audioBitsPerSecond: 64000,
        ...(kind === "video" ? { videoBitsPerSecond: 700000 } : {}),
      });
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (sessionRef.current !== session) return;
        finish(recorder);
      };
      recorderRef.current = recorder;
      startedRef.current = Date.now();
      setElapsed(0);
      setPhase("recording");
      recorder.start(250);
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        const passed = Date.now() - startedRef.current;
        setElapsed(Math.floor(passed / 1000));
        if (passed >= maxMs && recorder.state === "recording") recorder.stop();
      }, 250);
    } catch {
      stopStream();
      if (sessionRef.current !== session) return;
      setMessage(say("chrome.media_denied"));
      setPhase(value?.key || value?.preview ? "ready" : "idle");
    }
  }

  function stop() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording") recorder.stop();
  }

  const saved = phase === "ready" && (value?.key || value?.preview || localUrl);
  const playback = localUrl || (String(value?.url || "").startsWith("blob:") ? value.url : "");
  const durationMs = value?.durationMs || elapsed * 1000;

  return (
    <div className="space-y-3">
      <p className="text-sm opacity-75">{t("chrome.media_limit", { max: Math.round(maxMs / 1000) })}</p>
      {kind === "video" && phase === "recording" ? <video ref={previewRef} autoPlay muted playsInline className="max-h-64 w-full rounded-xl bg-black" /> : null}
      {phase === "recording" ? <p className="text-sm font-medium">{formatClock(elapsed * 1000)} / {formatClock(maxMs)}</p> : null}
      {phase === "uploading" ? <p className="text-sm">{t("chrome.media_uploading")}</p> : null}
      {saved && playback ? (
        kind === "video" ? <video src={playback} controls playsInline className="max-h-80 w-full rounded-xl bg-black" /> : <audio src={playback} controls className="w-full" />
      ) : null}
      {saved && !playback ? <p className="text-sm">{t("chrome.media_saved")} · {formatClock(durationMs)}</p> : null}
      {message ? <p className="text-sm text-rose-600">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        {phase === "recording" ? (
          <button type="button" className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium" style={{ background: primary, color: ink }} onClick={stop}>
            <Icon name="stop" />
            {t("chrome.media_stop")}
          </button>
        ) : (
          <button type="button" className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60" style={{ background: primary, color: ink }} onClick={start} disabled={phase === "uploading" || phase === "starting"}>
            <Icon name={saved ? "refresh" : "play"} />
            {saved ? t("chrome.media_again") : t("chrome.media_start")}
          </button>
        )}
      </div>
    </div>
  );
}
