// Fills in the front matter of a file made by `gym workout new`. The date
// line always shows the workout's date, and --name sets the name line; each
// replaces the template's line where it stands. Without --name, the
// template's name is returned so it can name the file.
export const newWorkoutContents = (
  template: string,
  options: { name?: string; formattedDate: string }
): { contents: string; name?: string } => {
  const fields: [string, string][] = [];
  if (options.name) fields.push(["name", options.name]);
  fields.push(["date", options.formattedDate]);

  return {
    contents: setFrontMatterFields(template, fields),
    name: options.name || getFrontMatterField(template, "name") || undefined,
  };
};

const delimiter = /^\s*---\s*$/;

// Like the parser, front matter is the block between two --- lines, which may
// follow blank lines and // comments at the top of the file.
const findFrontMatter = (lines: string[]) => {
  let start = 0;
  while (start < lines.length && /^\s*(\/\/.*)?$/.test(lines[start])) start++;
  if (start === lines.length || !delimiter.test(lines[start])) return null;

  for (let end = start + 1; end < lines.length; end++) {
    if (delimiter.test(lines[end])) return { start, end };
  }
  return null;
};

const fieldLine = (key: string) => new RegExp(`^(\\s*)${key}\\s*:(.*?)(\\r?)$`);

const getFrontMatterField = (contents: string, key: string) => {
  const lines = contents.split("\n");
  const frontMatter = findFrontMatter(lines);
  if (!frontMatter) return undefined;

  for (let i = frontMatter.start + 1; i < frontMatter.end; i++) {
    const match = lines[i].match(fieldLine(key));
    if (match) return match[2].trim();
  }
  return undefined;
};

// Replaces each field's line where it stands, or adds it at the end of the
// front matter, which is created when the file has none.
const setFrontMatterFields = (contents: string, fields: [string, string][]) => {
  const lines = contents.split("\n");
  const frontMatter = findFrontMatter(lines);
  if (!frontMatter) {
    const added = fields.map(([key, value]) => `${key}: ${value}`);
    return ["---", ...added, "---", "", contents].join("\n");
  }

  const { start, end } = frontMatter;
  const cr = lines[end].endsWith("\r") ? "\r" : "";
  const added: string[] = [];
  for (const [key, value] of fields) {
    const i = lines
      .slice(start + 1, end)
      .findIndex((line) => fieldLine(key).test(line));
    if (i === -1) {
      added.push(`${key}: ${value}${cr}`);
    } else {
      lines[start + 1 + i] = lines[start + 1 + i].replace(
        fieldLine(key),
        (_line, indent, _oldValue, cr) => `${indent}${key}: ${value}${cr}`
      );
    }
  }
  lines.splice(end, 0, ...added);
  return lines.join("\n");
};
