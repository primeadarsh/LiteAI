import hljs from "highlight.js/lib/core";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import rust from "highlight.js/lib/languages/rust";
import cpp from "highlight.js/lib/languages/cpp";
import json from "highlight.js/lib/languages/json";
for (const [k, v] of Object.entries({
  python,
  javascript,
  typescript,
  rust,
  cpp,
  json,
}))
  hljs.registerLanguage(k, v);
export function paint(node: HTMLElement) {
  const name = node.className.match(/language-([\w-]+)/)?.[1];
  if (name && hljs.getLanguage(name) && !node.dataset.highlighted)
    hljs.highlightElement(node);
}
