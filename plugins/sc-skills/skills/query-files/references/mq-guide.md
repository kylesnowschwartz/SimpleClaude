# mq: Markdown Query Reference

`mq '.selector' file.md` queries the structure of a Markdown document with jq-like syntax.

## Selectors

```bash
mq '.code' file.md                    # all code blocks
mq '.code("python")' file.md          # code blocks in one language
mq '.code.lang' file.md               # the language names only
mq '.h' file.md                       # all headers; .h1, .h2, .h3 for one level
mq '.link' file.md                    # links; .link.url and .link.text for one part
mq '.image' file.md                   # images; .image.url and .image.alt for one part
mq '.[][]' file.md                    # table cells
mq '.list' file.md                    # list items
mq '.blockquote' file.md              # blockquotes
mq '.p' file.md                       # paragraphs
```

## Filters and combinations

```bash
mq '.code | select(contains("import"))' file.md   # code blocks that contain a string
mq 'select(!.code)' file.md                       # everything except code blocks
mq 'select(!.code("js"))' file.md                 # everything except JS code blocks
mq '.code, .link' file.md                         # code blocks and links
mq '.h | toc' file.md                             # a table of contents from the headers
```

## Frontmatter

`.yaml.value` gives the raw YAML text of the frontmatter. Pipe it to `yq` for a field.

```bash
mq '.yaml.value' file.md                          # raw frontmatter
mq '.yaml.value' file.md | yq '.description'      # one field
mq '.yaml.value' file.md | yq -o json             # as JSON
mq --yaml '.yaml' file.md                         # with the --- delimiters
fd -e md | xargs -I {} sh -c 'echo "=== {} ===" && mq ".yaml.value" "{}"'
```

## Input and output formats

```bash
mq --from mdx '.code' file.mdx        # also: html, text
mq -F json '.code' file.md            # also: html, text, none; markdown is the default
cat README.md | mq '.h1'              # reads stdin
```

`-I FORMAT` sets the input format (markdown, mdx, html, text, null, raw).

## With other tools

```bash
mq -F json '.code' README.md | jq '.[0]'
rg -l "API" --type md | xargs -I {} mq '.code("bash")' {}
mq '.link.url' README.md | sort | uniq
```
