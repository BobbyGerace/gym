import { newWorkoutContents } from "./newWorkout";

const formattedDate = "Tue, Dec 01, 2026";

describe("newWorkoutContents", () => {
  test("creates front matter when there is no template", () => {
    expect(newWorkoutContents("", { formattedDate })).toEqual({
      contents: "---\ndate: Tue, Dec 01, 2026\n---\n\n",
      name: undefined,
    });
    expect(newWorkoutContents("", { name: "Squat", formattedDate })).toEqual({
      contents: "---\nname: Squat\ndate: Tue, Dec 01, 2026\n---\n\n",
      name: "Squat",
    });
  });

  test("replaces a template's date where it stands and uses its name", () => {
    const template = [
      "---",
      "name: Squat",
      "date: Tuesday, December 8, 2026",
      "program: Olympus",
      "deload: false",
      "---",
      "",
      "# Squat",
      "// 5x5",
    ].join("\n");

    expect(newWorkoutContents(template, { formattedDate })).toEqual({
      contents: template.replace(
        "date: Tuesday, December 8, 2026",
        "date: Tue, Dec 01, 2026"
      ),
      name: "Squat",
    });
  });

  test("replaces a template's name with --name", () => {
    const template = "---\nname: Max Effort Upper\n---\n\n# Bench Press\n";

    expect(
      newWorkoutContents(template, { name: "ME Upper", formattedDate })
    ).toEqual({
      contents:
        "---\nname: ME Upper\ndate: Tue, Dec 01, 2026\n---\n\n# Bench Press\n",
      name: "ME Upper",
    });
  });

  test("adds front matter to a template without any", () => {
    expect(newWorkoutContents("# Squat\n", { formattedDate }).contents).toBe(
      "---\ndate: Tue, Dec 01, 2026\n---\n\n# Squat\n"
    );
  });

  test("finds front matter after leading comments, like the parser", () => {
    const template = "// generated\n\n---\nname: Squat\n---\n";

    expect(newWorkoutContents(template, { formattedDate })).toEqual({
      contents: "// generated\n\n---\nname: Squat\ndate: Tue, Dec 01, 2026\n---\n",
      name: "Squat",
    });
  });

  test("ignores an empty template name", () => {
    expect(newWorkoutContents("---\nname:\n---\n", { formattedDate }).name).toBe(
      undefined
    );
  });

  test("keeps CRLF line endings and treats $ in values literally", () => {
    const template = "---\r\nname: Squat\r\ndate: old\r\n---\r\n";

    expect(
      newWorkoutContents(template, { name: "$1 Day", formattedDate }).contents
    ).toBe("---\r\nname: $1 Day\r\ndate: Tue, Dec 01, 2026\r\n---\r\n");
  });
});
