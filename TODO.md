# TODO

## Bugs

- **Double Git Push** (`src/lib/EditFile.ts` ~line 208): An unconditional `git push` runs after the conditional one, causing a push regardless of `afterSaveGitAction` config. Remove the second call.

## Issues

- **Separate transactions for every workout in `gym db sync`**: Adds a substantial amount of time when there are a lot of files, making the command multiple minutes for ~400 files when it should be sub-second.

- **Exercise rename is not atomic** (`src/controllers/exercise.ts`): Regex replacement is applied directly to `.gym` files with no rollback if the process fails mid-way. Files could be left partially renamed on crash or disk error.

- **Exercise names not regex-escaped** (`src/controllers/exercise.ts`): The rename command builds a regex from the raw exercise name. Names containing regex special characters (`.`, `*`, `(`, etc.) will misbehave.

- **Bad UX for auto-inserted front-matter**: Going off memory here, which is fuzzy, but iirc there is no way to configure the auto-inserted fields in the frontmatter, and there is some awkward behavior when combined with templates. Need to revisit.

## Minor

- **PR rep range is not configurable** (`src/lib/exercise.ts`): `MAX_REPS_FOR_PRS` is hardcoded to 12. Should be a config option.

- **Unreliable change detection** (`src/lib/findChangedFiles.ts`): Uses `Math.max(atime, mtime, ctime)` — `atime` is often disabled on modern systems and `ctime` changes on permission updates. Use `mtime` only.

- **`-N` flag undocumented** (`gym workout history`): The name filter flag exists in the CLI but is missing from the README.

- **Excercises can't start with certain characters**: `#`, `&`, and `//`. This is probably fine, but it should at least be documented.
