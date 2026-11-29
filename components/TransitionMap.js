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
          theme: "base",
          securityLevel: "antiscript",
          themeVariables: {
            fontFamily: "var(--font-sans), sans-serif",
            fontSize: "14px",
            darkMode: false,
            background: "#ffffff",
            textColor: "#14212b",
            primaryColor: "#ffffff",
            primaryTextColor: "#14212b",
            primaryBorderColor: "#e3e9ed",
            secondaryColor: "#f3f6f7",
            secondaryTextColor: "#14212b",
            secondaryBorderColor: "#e3e9ed",
            tertiaryColor: "#f3e8ff",
            tertiaryTextColor: "#5d16cd",
            tertiaryBorderColor: "#e3e9ed",
            lineColor: "#5c6d7a",
            mainBkg: "#ffffff",
            nodeBorder: "#e3e9ed",
            nodeTextColor: "#14212b",
            clusterBkg: "#f3f6f7",
            clusterBorder: "#e3e9ed",
            titleColor: "#5c6d7a",
            edgeLabelBackground: "#ffffff",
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
        <Button variant="secondary" onClick={copy}>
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
