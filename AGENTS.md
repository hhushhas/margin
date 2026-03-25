<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Margin Notes

- arXiv Atom `search_query` values need normal search syntax with spaces, e.g. `cat:cs.AI OR cat:cs.LG`; do not pre-insert literal `+OR+` before `URLSearchParams` encoding or the API returns zero results.
