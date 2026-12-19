---
name: query-files
description: Extracts fields from large JSON, YAML and Markdown files with jq, yq and mq, without reading the whole file. This skill SHOULD be used to pull specific data from a large structured file, or to query many such files at once.
---

# Query Files

Read costs the whole file. When you need a few fields from a large structured file, or the same field from many files, a query returns only those fields. Read the file when it is small, when its overall shape matters, or when you are about to edit it.

| File | Tool |
|------|------|
| JSON | `jq` |
| YAML | `yq` |
| Markdown | `mq` |
| Text search the built-in Grep cannot express | `rg` in Bash |

## jq and yq

You know both. The patterns that pay off most:

```bash
jq -r '.scripts | keys[]' package.json
jq -r '.dependencies | to_entries[] | select(.value | startswith("^")) | "\(.key): \(.value)"' package.json
yq '.services.*.image' docker-compose.yml
yq '.jobs.build.steps[].name' .github/workflows/ci.yml
yq -o=json '.' config.yaml | jq '.services | keys[]'   # YAML to JSON
```

## mq: Markdown

`mq` queries Markdown structure with jq-like syntax. [mq reference](./references/mq-guide.md) has the selectors, filters and formats.

```bash
mq '.code("bash")' README.md          # code blocks in one language
mq '.h2' README.md                    # headers at one level
mq '.link.url' README.md              # link targets
mq '.yaml.value' file.md | yq '.description'   # one frontmatter field
mq -F json '.code' README.md | jq '.[0]'       # JSON for further processing
```

## rg in Bash

The built-in Grep covers most searches. Use `rg` through Bash for a fixed string with regex characters in it (`-F`), an inverted match (`-v`), whole words (`-w`), or a pipeline (`| sort -u`, `| wc -l`).

## Across tools

```bash
rg -l 'apiVersion' -t yaml | xargs -I {} yq '.kind' {}
fd -e md | xargs -I {} mq '.code("bash")' {}
```
