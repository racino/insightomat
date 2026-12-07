"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, Button, Notice, SelectField, TextArea, TextField } from "@/components/ui";
import { CONTACT_TOPICS } from "@/lib/site";

export function ContactForm({ topic = "self-hosted", captchaSiteKey = "" }) {
  const router = useRouter();
  const captchaBox = useRef(null);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!captchaSiteKey) return undefined;
    let widgetId = null;
    let alive = true;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => {
      if (!alive || !captchaBox.current || !window.turnstile) return;
      widgetId = window.turnstile.render(captchaBox.current, {
        sitekey: captchaSiteKey,
        callback: (value) => alive && setToken(value),
        "expired-callback": () => alive && setToken(""),
      });
    };
    document.body.appendChild(script);
    return () => {
      alive = false;
      if (widgetId != null && window.turnstile) window.turnstile.remove(widgetId);
      script.remove();
    };
  }, [captchaSiteKey]);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    if (captchaSiteKey && !token) {
      setError("Please complete the captcha.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      await api("/api/public/contact", {
        method: "POST",
        body: {
          name: form.get("name"),
          email: form.get("email"),
          company: form.get("company"),
          topic: form.get("topic"),
          message: form.get("message"),
          website: form.get("website"),
          page: document.referrer || window.location.pathname,
          token,
        },
      });
      router.push("/contact/thanks");
    } catch (err) {
      setError(err.message);
      setPending(false);
      if (captchaSiteKey && window.turnstile) {
        window.turnstile.reset();
        setToken("");
      }
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" name="name" autoComplete="name" required maxLength={120} />
        <TextField label="Work email" name="email" type="email" autoComplete="email" required maxLength={200} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Company" name="company" autoComplete="organization" maxLength={160} />
        <SelectField label="Topic" name="topic" defaultValue={topic}>
          {CONTACT_TOPICS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </SelectField>
      </div>
      <TextArea label="Message" name="message" rows={6} required minLength={10} maxLength={4000} placeholder="Tell us about your team, your feedback program and where you would like to run Insightomat." />
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {captchaSiteKey ? <div ref={captchaBox} /> : null}
      <Notice>{error}</Notice>
      <Button type="submit" icon="send" disabled={pending}>
        {pending ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}
