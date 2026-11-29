"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { fileExtension, fileMaxBytes, formatFileSize, normalizeFileSettings } from "@/lib/files";
import { buttonInk } from "@/lib/theme";

export function FileUpload({ question, value, onChange, onBusy, primary, slug, mode, recipientToken, locale, t }) {
  const settings = normalizeFileSettings(question.settings);
  const files = Array.isArray(value) ? value : [];
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const inputRef = useRef(null);
  const busyRef = useRef(false);
  const onBusyRef = useRef(onBusy);
  onBusyRef.current = onBusy;
  const ink = buttonInk(primary || "#0f6f6a");
  const accept = settings.extensions.length ? settings.extensions.map((ext) => `.${ext}`).join(",") : undefined;
  const full = files.length >= settings.maxFiles;

  useEffect(() => {
    return () => {
      if (busyRef.current) onBusyRef.current?.(false);
    };
  }, []);

  function rejectReason(file) {
    if (!file || file.size < 1) return "chrome.file_failed";
    if (file.size > fileMaxBytes(question)) return "chrome.file_too_big";
    const ext = fileExtension(file.name);
    if (settings.extensions.length && !settings.extensions.includes(ext)) return "chrome.file_type";
    return "";
  }

  async function uploadAll(list) {
    const incoming = [...list];
    const room = settings.maxFiles - files.length;
    if (room <= 0) {
      setMessage(t("chrome.file_count"));
      return;
    }
    const batch = incoming.slice(0, room);
    setMessage(incoming.length > room ? t("chrome.file_count") : "");
    busyRef.current = true;
    onBusyRef.current?.(true);
    setUploading(true);
    const next = [...files];
    try {
      for (const file of batch) {
        const reason = rejectReason(file);
        if (reason) {
          setMessage(t(reason));
          continue;
        }
        if (mode === "preview") {
          next.push({ preview: true, name: file.name, size: file.size, contentType: file.type || "application/octet-stream" });
          continue;
        }
        const form = new FormData();
        form.set("file", file, file.name);
        form.set("questionId", question.id);
        form.set("recipientToken", recipientToken || "");
        form.set("locale", locale || "");
        const response = await fetch(`/api/public/${slug}/files`, { method: "POST", body: form });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || t("chrome.file_failed"));
        next.push({ key: data.key, name: data.name, contentType: data.contentType, size: data.size });
      }
      onChange(next);
    } catch (error) {
      onChange(next);
      setMessage(error.message || t("chrome.file_failed"));
    } finally {
      busyRef.current = false;
      onBusyRef.current?.(false);
      setUploading(false);
    }
  }

  function remove(index) {
    onChange(files.filter((_, item) => item !== index));
    setMessage("");
  }

  return (
    <div className="space-y-3">
      <p className="text-sm opacity-75">
        {t("chrome.file_size_limit", { max: settings.maxMb })} · {t("chrome.file_count_limit", { max: settings.maxFiles })}
      </p>
      {settings.extensions.length ? <p className="text-sm opacity-75">{settings.extensions.join(", ")}</p> : null}
      {files.length ? (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.key || file.name}-${index}`}
              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm"
              style={{ border: "1px solid color-mix(in srgb, currentColor 16%, transparent)" }}
            >
              <span className="min-w-0 truncate">
                {file.name}
                {file.size ? <span className="opacity-60"> · {formatFileSize(file.size)}</span> : null}
              </span>
              <button type="button" className="inline-flex shrink-0 items-center gap-1 text-sm underline opacity-80 disabled:opacity-40" onClick={() => remove(index)} disabled={uploading}>
                <Icon name="trash" className="h-3.5 w-3.5" />
                {t("chrome.file_remove")}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {uploading ? <p className="text-sm">{t("chrome.file_uploading")}</p> : null}
      {message ? <p className="text-sm text-rose-600">{message}</p> : null}
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple={settings.maxFiles > 1}
        disabled={uploading || full}
        onChange={(event) => {
          const list = [...(event.target.files || [])];
          event.target.value = "";
          if (list.length) uploadAll(list);
        }}
      />
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
        style={{ background: primary, color: ink }}
        disabled={uploading || full}
        onClick={() => inputRef.current?.click()}
      >
        <Icon name="upload" />
        {files.length ? t("chrome.file_add") : t("chrome.file_choose")}
      </button>
    </div>
  );
}
