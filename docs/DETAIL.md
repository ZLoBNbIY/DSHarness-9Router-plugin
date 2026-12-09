# 9router Connector

Interactive setup and automatic model catalog synchronization for **9router** in DeepSeek Harness.

## Features

- **Interactive Setup in Settings → 9router**: configure endpoint Base URL, provider display name, route key, credential key name, API key (stored securely in DSH Credentials), and sync interval.
- **Effort Grouping**: merges `-low`, `-medium`, `-high`, `-xhigh`, `-max`, and `-none` variants into a single base model entry with selectable `reasoningEfforts` in DSH.
- **Human-Readable Names & Provider Labels**: formats model IDs into clean titles with their upstream provider (e.g. `Gemini 4 Hydrogen (Antigravity)`, `GLM 5.3 (Cloudflare)`, `DeepSeek Chat (DeepSeek)`).
- **Deprecated Model Filtering**: automatically excludes known retired models and redundant duplicates.
- **5-Minute Auto-Sync**: polls `<baseURL>/models` on the configured interval (default: 5 minutes) and adds newly appeared models automatically without requiring a restart.
- **Agent Tool & Command**: exposes the `nine_router` tool and `/9router` slash command for status checks and manual sync.
