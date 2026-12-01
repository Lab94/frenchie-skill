---
description: Convert a Word, Excel, CSV/TSV, or PowerPoint file into Markdown through Frenchie.
---

Use the `extract_to_markdown` MCP tool for `$ARGUMENTS`.

If `$ARGUMENTS` is an `https://` public URL, Google Drive file link, or Google Docs/Sheets/Slides link, call `extract_to_markdown` with `source_url` set to the URL. This works in both stdio and HTTP mode. Do not upload the URL first, and do not pass it as `file_path`.

For local files:
- If the MCP server is HTTP, upload first with `upload_file` and pass `uploaded_file_reference`.
- If the MCP server is stdio, pass the absolute local path as `file_path`.
