import { View, Text, Platform } from "react-native";
import { parseBlocks, parseInline } from "../lib/chat-markdown.js";

const TEXT_STYLE = { fontSize: 13.5, lineHeight: 19, color: "#292524" };
const MONO = Platform.select({ ios: "Menlo", default: "monospace" });

// One line's text with its **bold**, *italic* and `code` pieces styled.
function Inline({ text, bold }) {
  return parseInline(text).map((p, i) => (
    <Text
      key={i}
      style={{
        fontWeight: bold || p.bold ? "700" : undefined,
        fontStyle: p.italic ? "italic" : undefined,
        ...(p.code ? { fontFamily: MONO, fontSize: 12.5, backgroundColor: "#F0F5E8" } : null),
      }}
    >
      {p.text}
    </Text>
  ));
}

// An assistant reply shown as formatted text (bold, lists, headings) instead of
// raw markdown with its asterisks. Everything lives in ONE selectable <Text> (blocks
// are nested Text separated by newlines) so the user can long-press and drag the
// selection handles across any part of the reply, not just copy a single block.
export default function ChatMessageText({ text }) {
  const blocks = parseBlocks(text);
  return (
    <Text selectable style={TEXT_STYLE}>
      {blocks.map((b, i) => {
        const nl = i < blocks.length - 1 ? "\n" : "";
        if (b.type === "gap") return <Text key={i} style={{ fontSize: 6, lineHeight: 6 }}>{nl}</Text>;
        let prefix = "";
        if (b.type === "bullet" || b.type === "number") {
          prefix = " ".repeat(b.indent * 3) + (b.type === "number" ? `${b.n}. ` : "•  ");
        }
        return (
          <Text key={i}>
            {prefix}
            <Inline text={b.text} bold={b.type === "heading"} />
            {nl}
          </Text>
        );
      })}
    </Text>
  );
}
