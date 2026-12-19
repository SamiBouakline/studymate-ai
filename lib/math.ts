/**
 * Language models often write math as \( ... \) and \[ ... \]. The Markdown
 * renderer only understands $...$ and $$...$$, and it treats a backslash before
 * ( or [ as an escape, which leaves stray brackets in the output. Convert the
 * delimiters before rendering, and leave fenced code blocks untouched.
 */
export function normalizeMath(text: string): string {
  return text
    .split(/(```[\s\S]*?```)/g)
    .map((part, i) => {
      if (i % 2 === 1) return part;
      return part
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, m: string) => "\n\n$$\n" + m.trim() + "\n$$\n\n")
        .replace(/\\\(([\s\S]+?)\\\)/g, (_, m: string) => "$" + m.trim() + "$");
    })
    .join("");
}
