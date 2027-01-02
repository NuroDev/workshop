---
'@nurodev/vlr-gg': patch
---

Parse a page with deeply nested elements in time that fits its size. Before, each level of nesting multiplied the work of `parseMatch`, so a page of 19 KB could take 10 seconds. The parsers now skip a list item, such as a map or a player row, that is inside another one of its kind. The pages of the site do not nest them, so their results stay the same.
