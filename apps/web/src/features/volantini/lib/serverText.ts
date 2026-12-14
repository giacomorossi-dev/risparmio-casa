// Messages from the server (the queue notice, a flyer's error) mark commands
// with backticks, as in Markdown: "lancia `bun run dev`".

export interface TextPart {
  text: string;
  code: boolean;
}

/** The text split into plain and code parts; an unpaired backtick stays as it is. */
export const codeParts = (text: string): TextPart[] =>
  text
    .split(/`([^`]+)`/)
    .map((part, i) => ({ text: part, code: i % 2 === 1 }))
    .filter((p) => p.text !== '');
