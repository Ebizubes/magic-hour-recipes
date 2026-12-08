"use client";

import { Fragment } from "react";

/** Tiny tokenizer for bash / python / js snippets. Enough for crisp, readable highlighting. */
type Lang = "bash" | "python" | "js" | "json";

const KEYWORDS: Record<Lang, string[]> = {
  bash: ["curl"],
  python: ["import", "from", "as", "while", "if", "for", "in", "not", "print", "True", "False", "None", "def", "return"],
  js: ["const", "let", "await", "async", "while", "if", "for", "of", "new", "return", "true", "false", "null"],
  json: ["true", "false", "null"],
};

const RE = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(#[^\n]*|\/\/[^\n]*)|(\s--?[a-zA-Z][\w-]*)|(\$[A-Z_][A-Z0-9_]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w]*)|([^\w\s]+)|(\s+)/g;

function tokens(src: string, lang: Lang) {
  const out: { t: string; c: string }[] = [];
  const kw = new Set(KEYWORDS[lang]);
  for (const m of src.matchAll(RE)) {
    const [text, str, comment, flag, env, num, word, punct] = m;
    let c = "text-fg-2";
    if (str) c = lang === "json" && /^\s*:/.test(src.slice((m.index ?? 0) + text.length)) ? "text-fg" : "text-accent-3";
    else if (comment && lang !== "json" && !(lang === "bash" && comment.startsWith("//"))) c = "text-fg-4 italic";
    else if (flag && lang === "bash") c = "text-fg";
    else if (env) c = "text-[#e6d8ff]";
    else if (num) c = "text-[#e6d8ff]";
    else if (word && kw.has(word)) c = "text-fg font-medium";
    else if (word && /^[A-Z]/.test(word)) c = "text-fg";
    else if (punct) c = "text-fg-4";
    else if (comment) c = "text-fg-2";
    out.push({ t: text, c });
  }
  return out;
}

export function Code({ src, lang }: { src: string; lang: Lang }) {
  const lines = src.split("\n");
  return (
    <pre className="py-3 font-mono text-[12px] leading-[20px]">
      <code>
        {lines.map((line, i) => (
          <div key={i} className="flex">
            <span className="tabular w-10 shrink-0 select-none pr-4 text-right text-fg-4/60">{i + 1}</span>
            <span className="min-w-0 whitespace-pre-wrap pr-4 [overflow-wrap:anywhere]">
              {tokens(line, lang).map((tk, j) => (
                <Fragment key={j}>
                  <span className={tk.c}>{tk.t}</span>
                </Fragment>
              ))}
            </span>
          </div>
        ))}
      </code>
    </pre>
  );
}
