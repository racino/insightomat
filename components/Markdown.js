import { parseMarkdown } from "@/lib/markdown";

function Inlines({ nodes }) {
  return nodes.map((node, index) => <Inline key={index} node={node} />);
}

function Inline({ node }) {
  if (node.type === "text") return node.text;
  if (node.type === "break") return <br />;
  if (node.type === "code") {
    return <code className="rounded bg-card px-1 py-0.5 font-mono text-xs">{node.text}</code>;
  }
  if (node.type === "strong") return <strong className="font-semibold"><Inlines nodes={node.children} /></strong>;
  if (node.type === "em") return <em><Inlines nodes={node.children} /></em>;
  if (node.type === "link") {
    const external = /^https?:/i.test(node.href);
    return (
      <a
        href={node.href}
        className="break-all text-accent-dark underline underline-offset-2"
        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      >
        <Inlines nodes={node.children} />
      </a>
    );
  }
  return null;
}

function List({ block }) {
  const Tag = block.ordered ? "ol" : "ul";
  return (
    <Tag className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>
      {block.items.map((item, index) => (
        <li key={index}>
          {typeof item.checked === "boolean" ? (
            <input type="checkbox" defaultChecked={item.checked} disabled className="mr-1.5 align-text-bottom" />
          ) : null}
          <Inlines nodes={item.inlines} />
          {item.children ? <div className="mt-1"><List block={item.children} /></div> : null}
        </li>
      ))}
    </Tag>
  );
}

function Block({ block }) {
  if (block.type === "heading") {
    const Tag = `h${block.level}`;
    return <Tag className={block.level === 1 ? "text-base font-semibold" : "font-semibold"}><Inlines nodes={block.inlines} /></Tag>;
  }
  if (block.type === "paragraph") return <p><Inlines nodes={block.inlines} /></p>;
  if (block.type === "list") return <List block={block} />;
  if (block.type === "quote") {
    return <blockquote className="border-l-2 border-line pl-3 text-muted"><Inlines nodes={block.inlines} /></blockquote>;
  }
  if (block.type === "code") {
    return <pre className="overflow-x-auto rounded-lg bg-card px-2.5 py-2 font-mono text-xs leading-5 whitespace-pre"><code>{block.text}</code></pre>;
  }
  if (block.type === "rule") return <hr className="border-line" />;
  if (block.type === "table") {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr>
              {block.header.map((cell, index) => (
                <th key={index} className="border-b border-line px-2 py-1 font-semibold"><Inlines nodes={cell} /></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) => (
                  <td key={index} className="border-b border-line px-2 py-1 align-top"><Inlines nodes={cell} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return null;
}

export function Markdown({ text }) {
  const blocks = parseMarkdown(text);
  if (!blocks.length) return null;
  return (
    <div className="space-y-2 break-words text-sm leading-6">
      {blocks.map((block, index) => <Block key={index} block={block} />)}
    </div>
  );
}
