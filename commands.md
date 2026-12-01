# Frenchie Commands

Frenchie ships two command surfaces:

- **Frenchie Kit** — MCP-first file and multimodal capabilities (`/ocr`, `/transcribe`, `/extract`, `/generate-image`, `/frenchie-status`).
- **Frenchie Method** — workflow/process commands for product development teams (`/frenchie-method`, `/requirement`, `/qa-analysis`, `/implement`, `/run-test`, `/pr-review`, `/release-check`, and more).

`/frenchie` is reserved for Kit/product capability behavior in agents that use a single Frenchie command. It is not a Method alias. `/frenchie-method` is the Method orchestrator.

Install skills alongside MCP tools:

```bash
npx @lab94/frenchie install
```

Use `npx @lab94/frenchie login` when you also want Kit MCP tools connected. If you already have a key, `npx @lab94/frenchie install --api-key fr_...` is the fallback.

## Frenchie Kit

Frenchie Kit is an MCP-first multimodal utility — today it ships OCR, transcription, extraction, and image generation commands below.

## `/ocr <file-or-url>`

Convert a PDF, image file, public HTTPS URL, or authorized Google Drive link into Markdown through the Frenchie MCP server.

Preferred tool:

- `ocr_to_markdown`

Inputs (use one, not both):

- `source_url` — public `https://` URL or Google Drive/Docs/Sheets/Slides link
- `uploaded_file_reference` — object key from the HTTP upload flow
- `file_path` — absolute path to the local file (stdio transport only)
- optional `api_key`

Hard rule: if the slash command argument is an `https://` URL or Drive link, pass it as `source_url` in both stdio and HTTP mode. Do not upload it first, and do not pass it as `file_path`.
Hard rule: if the MCP server is configured with `url` or `serverUrl`, NEVER send `file_path`. Upload first and use `uploaded_file_reference`.
Hard rule: in HTTP mode, MUST persist the final Markdown to `.frenchie/{name}/result.md` before concluding the task. This rule does not apply to stdio mode because the local MCP server already writes `.frenchie/...` automatically.

HTTP upload flow (use the `upload_file` MCP tool — never call the REST presign endpoint directly):

1. Call the `upload_file` MCP tool with `filename`, `file_size` (bytes), and `mime_type`
2. The tool returns `upload_url`, `object_key`, and `expires_in`
3. `PUT` the file to `upload_url` with the correct `Content-Type` header (e.g. `curl -X PUT -H "Content-Type: application/pdf" -T file.pdf "<upload_url>"`)
4. Pass `object_key` as `uploaded_file_reference` to `ocr_to_markdown`

Supported formats: PDF, PNG, JPG/JPEG, WebP

## `/transcribe <file-or-url>`

Convert an audio/video file, public HTTPS URL, or authorized Google Drive link into a Markdown transcript through the Frenchie MCP server.

Preferred tool:

- `transcribe_to_markdown`

Inputs (use one, not both):

- `source_url` — public `https://` URL or Google Drive/Docs/Sheets/Slides link
- `uploaded_file_reference` — object key from the HTTP upload flow
- `file_path` — absolute path to the local file (stdio transport only)
- optional `api_key`
- optional `language` — ISO 639-1 code (e.g. `th`, `en`, `ja`)

Hard rule: if the slash command argument is an `https://` URL or Drive link, pass it as `source_url` in both stdio and HTTP mode. Do not upload it first, and do not pass it as `file_path`.
Hard rule: if the MCP server is configured with `url` or `serverUrl`, NEVER send `file_path`. Upload first and use `uploaded_file_reference`.
Hard rule: in HTTP mode, MUST persist the final Markdown to `.frenchie/{name}/result.md` before concluding the task. This rule does not apply to stdio mode because the local MCP server already writes `.frenchie/...` automatically.

HTTP upload flow (use the `upload_file` MCP tool — never call the REST presign endpoint directly):

1. Call the `upload_file` MCP tool with `filename`, `file_size` (bytes), and `mime_type`
2. The tool returns `upload_url`, `object_key`, and `expires_in`
3. `PUT` the file to `upload_url` with the correct `Content-Type` header (e.g. `curl -X PUT -H "Content-Type: audio/mpeg" -T recording.mp3 "<upload_url>"`)
4. Pass `object_key` as `uploaded_file_reference` to `transcribe_to_markdown`

Supported formats: MP3, M4A, WAV, MP4, MOV, WebM

## `/extract <file-or-url>`

Convert a Word, Excel, CSV/TSV, PowerPoint file, public HTTPS URL, or authorized Google Drive link into Markdown through the Frenchie MCP server.

Preferred tool:

- `extract_to_markdown`

Inputs (use one, not both):

- `source_url` — public `https://` URL or Google Drive/Docs/Sheets/Slides link
- `uploaded_file_reference` — object key from the HTTP upload flow
- `file_path` — absolute path to the local file (stdio transport only)
- optional `api_key`

Hard rule: if the slash command argument is an `https://` URL or Drive link, pass it as `source_url` in both stdio and HTTP mode. Do not upload it first, and do not pass it as `file_path`.
Hard rule: if the MCP server is configured with `url` or `serverUrl`, NEVER send `file_path`. Upload first and use `uploaded_file_reference`.
Hard rule: in HTTP mode, MUST persist the final Markdown to `.frenchie/{name}/result.md` before concluding the task. This rule does not apply to stdio mode because the local MCP server already writes `.frenchie/...` automatically.

HTTP upload flow (use the `upload_file` MCP tool — never call the REST presign endpoint directly):

1. Call the `upload_file` MCP tool with `filename`, `file_size` (bytes), and `mime_type`
2. The tool returns `upload_url`, `object_key`, and `expires_in`
3. `PUT` the file to `upload_url` with the correct `Content-Type` header (e.g. `curl -X PUT -H "Content-Type: text/csv" -T data.csv "<upload_url>"`)
4. Pass `object_key` as `uploaded_file_reference` to `extract_to_markdown`

Supported formats: DOCX, XLSX, CSV, TSV, PPTX

## `/generate-image <prompt>`

Generate a single image from a text prompt through the Frenchie MCP server.

Preferred tool:

- `generate_image`

Inputs:

- `prompt` — required; plain-language description of the image to generate
- optional `style` — free-text style direction (e.g. "flat vector, neon palette"); added to the generation instructions by Frenchie
- optional `size` — `"1024x1024" | "1536x1024" | "1024x1536" | "auto"`
- optional `quality` — `"low" | "medium" | "high" | "auto"`
- optional `format` — `"png" | "jpeg" | "webp"` (default `"png"`)
- optional `background` — `"transparent" | "opaque" | "auto"` (rejected with `format=jpeg`)
- optional `api_key`

Behaviour:

- **stdio mode** — the MCP server downloads the image and saves it to `.frenchie/<slug>/generated.<ext>` automatically. Return the relative path to the user.
- **HTTP mode** — the tool returns a presigned `imageUrl` (expires in 30 minutes). Download the image to the user's machine before the URL expires; do not just hand the user a URL and call the task done.

Pricing: 20 credits per image (refunded automatically on failure).
Rate limits: 50 images / hour and 250 images / day per user.

Hard rule: in HTTP mode you MUST download the image to the user's machine (or render it inline if the agent UI supports that). The presigned URL expires in 30 minutes and the underlying object is deleted shortly after.

## `fetch_result_file`

Get a temporary download URL for a result file stored on the server. Used in HTTP mode when OCR results contain `frenchie-result:` image references.

Preferred tool:

- `fetch_result_file`

Inputs:

- `object_key` — the object key from a `frenchie-result:` reference
- optional `api_key`

Returns a download URL (expires in 15 minutes) and a suggested curl command.

When using HTTP mode, fetching result files is only part of the job. The task is not complete until the final Markdown is persisted to `.frenchie/{name}/result.md`.

## `/frenchie-status`

Show Frenchie account status for the current user.

Use backend REST endpoints:

- `GET https://api.getfrenchie.dev/balance`
- `GET https://api.getfrenchie.dev/jobs?limit=10`

Summarize:

- available credits
- recent jobs
- whether any recent async jobs still need follow-up via `get_job_result`

## Frenchie Method

Frenchie Method commands are process commands. They do not require a Frenchie API key unless the workflow also uses Kit tools for files or generated media.

Tier 1 commands:

| Command | Purpose |
|---------|---------|
| `/frenchie-method` | Strict workflow orchestrator from requirement to release |
| `/method-check` | Read-only check for config, artifacts, gates, worktree, and next action |
| `/prepare-feature` | Create or resolve feature state and artifact folder |
| `/documenting-code` | Capture source context before analysis |
| `/requirement` | Produce scoped requirements and open questions |
| `/qa-analysis` / `/test-case` | Create test cases before implementation planning |
| `/design` | Produce UX/product design guidance for user-facing changes |
| `/security-review` | Review security/privacy risk before or after implementation |
| `/sa-analysis` / `/implementation-plan` | Analyze architecture and implementation approach |
| `/task-plan` | Convert artifacts into ordered implementation tasks |
| `/implement` | Instruct the executing agent to implement from Method artifacts |
| `/run-test` | Run repo-declared verification and record results |
| `/walkthrough` | Check the implemented result from the user's perspective |
| `/create-pr` | Create a PR only when explicitly requested |
| `/pr-review` / `/review-pr` | Review diff/result, tests, security, and artifact drift |
| `/quality-score` | Score readiness with evidence |
| `/fix-review` | Address review findings and rerun verification |
| `/systematic-debug` / `/debug` / `/fix-bug` | Root-cause debugging workflow |
| `/release-check` | Read-only release readiness gate |
| `/release` | Execute release only after explicit human invocation |
| `/job-done` | Close the workflow and ask before cleanup |

### Broader PRD Command Routing

These commands are recognized by Method and routed to the closest production-depth workflow. Some start as template-backed or wrapper commands so users get stable routing while deeper specialization lands over time.

| Command | Routed To | Maturity |
|---------|-----------|----------|
| `/refine-requirement` | `/requirement` | template-backed |
| `/user-story` | `/requirement` | template-backed |
| `/scope-check` | `/requirement` | template-backed |
| `/open-questions` | `/requirement` | template-backed |
| `/stakeholder-summary` | `/requirement` | template-backed |
| `/impact-analysis` | `/sa-analysis` | template-backed |
| `/api-design` | `/sa-analysis` | future deep specialization |
| `/db-design` | `/sa-analysis` | future deep specialization |
| `/architecture-review` | `/sa-analysis` | template-backed |
| `/risk-analysis` | `/security-review` | template-backed |
| `/regression-test` | `/qa-analysis` | template-backed |
| `/e2e-scenario` | `/qa-analysis` | template-backed |
| `/test-data` | `/qa-analysis` | template-backed |
| `/bug-repro` | `/systematic-debug` | template-backed |
| `/write-unit-test` | `/qa-analysis` | future deep specialization |
| `/update-docs` | `/task-plan` | template-backed |
| `/performance-review` | `/pr-review` | template-backed |
| `/rollback-plan` | `/release-check` | template-backed |
| `/changelog` | `/release-check` | template-backed |
| `/incident-report` | `/systematic-debug` | future deep specialization |
| `/postmortem` | `/job-done` | template-backed |

### Method Maturity Roadmap

| Maturity | Meaning | Commands |
|----------|---------|----------|
| production-depth | Full workflow guidance, gate behavior, and artifact expectations are encoded now. | `/frenchie-method`, `/method-check`, `/prepare-feature`, `/requirement`, `/qa-analysis`, `/design`, `/security-review`, `/sa-analysis`, `/task-plan`, `/implement`, `/run-test`, `/walkthrough`, `/pr-review`, `/quality-score`, `/fix-review`, `/systematic-debug`, `/release-check`, `/release`, `/job-done` |
| alias/wrapper | Alternate command names route to a production-depth command and also have `/frenchie-*` aliases. | `/test-case`, `/implementation-plan`, `/review-pr`, `/debug`, `/fix-bug` |
| template-backed | Stable command routing with built-in template guidance; outputs should still be written into the active Method artifact folder when a feature context exists. | `/refine-requirement`, `/user-story`, `/scope-check`, `/open-questions`, `/stakeholder-summary`, `/impact-analysis`, `/architecture-review`, `/risk-analysis`, `/regression-test`, `/e2e-scenario`, `/test-data`, `/bug-repro`, `/update-docs`, `/rollback-plan`, `/changelog`, `/postmortem` |
| future deep specialization | Recognized and routed now; expected to grow into dedicated production-depth command files. | `/api-design`, `/db-design`, `/write-unit-test`, `/performance-review`, `/incident-report` |
