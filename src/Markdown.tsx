import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { invoke } from "@tauri-apps/api/core";
import { memo, isValidElement, useState, useEffect, useRef } from "react";
function Code({ children }: { children?: React.ReactNode }) {
  const language = isValidElement<{ className?: string }>(children)
    ? children.props.className?.match(/language-(\S+)/)?.[1]
    : undefined;
  const [feedback, notify] = useState("Copy code");
  useEffect(() => {
    if (feedback === "Copy code") return;
    const timer = setTimeout(() => notify("Copy code"), 1600);
    return () => clearTimeout(timer);
  }, [feedback]);
  const el = useRef<HTMLPreElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: highlight when the rendered code changes
  useEffect(() => {
    const node = el.current?.querySelector("code");
    if (
      !node ||
      !node.className.includes("language-") ||
      (node.textContent?.length ?? 0) > 32000
    )
      return;
    let mounted = true;
    const id = setTimeout(
      () =>
        import("./highlight").then(({ paint }) => {
          if (mounted) paint(node);
        }),
      220,
    );
    return () => {
      mounted = false;
      clearTimeout(id);
    };
  }, [children]);
  return (
    <div className="code">
      <div className="row">
        <section>{language || "text"}</section>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(el.current?.textContent || "").then(
              () => notify("Copied"),
              () => notify("Copy failed"),
            )
          }
        >
          {feedback}
        </button>
      </div>
      <pre ref={el}>{children}</pre>
    </div>
  );
}
export default memo(function Answer({
  text,
  offline,
}: {
  text: string;
  offline: boolean;
}) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[gfm, math]}
      rehypePlugins={[katex]}
      components={{
        pre: Code,
        img: () => null,
        a: ({ href, children }) =>
          href?.startsWith("https://") && !offline ? (
            <button
              type="button"
              className="link"
              title={href}
              onClick={() =>
                confirm("Open in browser? " + href) &&
                invoke("browse", { url: href }).catch(alert)
              }
            >
              {children}
            </button>
          ) : (
            <>{children}</>
          ),
      }}
    >
      {text}
    </Markdown>
  );
});
