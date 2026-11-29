"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui";
import { flowChart } from "@/lib/flowChart";

export function TransitionMap({ survey }) {
  const source = flowChart(survey);
  const reactId = useId().replace(/[^A-Za-z0-9]/g, "");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const host = document.getElementById(`flow-host-${reactId}`);
    if (host) host.innerHTML = "";
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "redux-color",
          securityLevel: "antiscript",
          themeVariables: {
            fontFamily: "var(--font-sans), sans-serif",
          },
          flowchart: {
            htmlLabels: true,
            curve: "basis",
            padding: 16,
            nodeSpacing: 40,
            rankSpacing: 52,
            diagramPadding: 8,
            wrappingWidth: 220,
          },
        });
        const { svg } = await mermaid.render(`flow${reactId}`, source);
        if (cancelled) return;
        const node = document.getElementById(`flow-host-${reactId}`);
        if (node) node.innerHTML = svg;
        setError("");
      } catch (renderError) {
        if (!cancelled) setError(renderError?.message || "Nie udało się narysować schematu");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, reactId]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`\`\`\`mermaid\n${source}\n\`\`\``);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button variant="secondary" icon="copy" onClick={copy}>
          {copied ? "Skopiowano" : "Kopiuj schemat"}
        </Button>
      </div>
      {error ? (
        <div className="rounded-2xl border border-line bg-card p-4 text-sm">
          <p>Nie udało się narysować schematu. {error}</p>
          <pre className="mt-3 overflow-auto whitespace-pre-wrap text-xs">{source}</pre>
        </div>
      ) : (
        <div className="survey-flow overflow-auto rounded-2xl border border-line bg-card p-4">
          <div id={`flow-host-${reactId}`} />
        </div>
      )}
    </div>
  );
}
