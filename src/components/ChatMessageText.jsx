import { parseBlocks, parseInline } from "../lib/chat-markdown.js";

// One line's text with its **bold**, *italic* and `code` pieces styled.
function Inline({ text, bold }) {
  return parseInline(text).map((p, i) => (
    <span
      key={i}
      style={{
        fontWeight: bold || p.bold ? 700 : undefined,
        fontStyle: p.italic ? "italic" : undefined,
        ...(p.code ? { fontFamily: "monospace", fontSize: 12.5, background: "#F0F5E8" } : null),
      }}
    >
      {p.text}
    </span>
  ));
}

// An assistant reply shown as formatted text (bold, lists, headings) instead
// of raw markdown with its asterisks.
export default function ChatMessageText({ text }) {
  return (
    <div>
      {parseBlocks(text).map((b, i) => {
        if (b.type === "gap") return <div key={i} style={{ height: 6 }} />;
        if (b.type === "bullet" || b.type === "number") {
          return (
            <div key={i} className="flex" style={{ paddingLeft: b.indent * 12 }}>
              <span className="text-[13.5px]" style={{ lineHeight: "19px", width: b.type === "number" ? 22 : 14, flexShrink: 0 }}>
                {b.type === "number" ? `${b.n}.` : "•"}
              </span>
              <span className="text-[13.5px]" style={{ lineHeight: "19px" }}>
                <Inline text={b.text} />
              </span>
            </div>
          );
        }
        return (
          <div key={i} className="text-[13.5px]" style={{ lineHeight: "19px" }}>
            <Inline text={b.text} bold={b.type === "heading"} />
          </div>
        );
      })}
    </div>
  );
}
