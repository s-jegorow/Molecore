![Molecore Screenshot](molecorehero.png)

**A minimalist, self-hosted workspace. Block-based, multi-user, no subscriptions, no cloud lock-in.**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.128-009688?logo=fastapi)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)](https://www.typescriptlang.org)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker)](https://hub.docker.com)

> Built out of frustration with the overblown feature sets of tools like Notion and Obsidian.
> No AI, no templates, no collaboration noise. Just your workspace.

**[Live Demo](https://www.mymolecore.com)**

---

## Why Molecore?

Most note-taking tools make you choose: power or simplicity. Cloud or local. Personal or multi-user.

Molecore is self-hosted, runs entirely on your own infrastructure, and supports multiple users with fully isolated workspaces. No data leaves your server.

- No subscription fees
- No AI features you didn't ask for
- No shared databases, templates, or collaboration bloat
- Your data, your server, your rules

---

## Features

- **Block-based editor** - Text, Headers, Lists, Code, Tables, Images, Audio, Files, Embeds
- **Hierarchical pages** with subpages and page blocks
- **Multi-user support** with isolated workspaces via Keycloak/JWT
- **Optional tools** - Notepad, Calendar, Focus Timer, To-Do List, Dashboard, Toolbox (image, PDF, video, audio)
- **Notion import** - bring over your Notion export as a ZIP
- **File uploads** with per-user quotas (50 MB per file, 500 MB per user)
- **MCP server (optional)** - let Claude or any other MCP client read, search and write your pages

![Molecore Screenshot](molecorescreenshot.png)


## Tech Stack

**Frontend:** TypeScript + EditorJS + Vite
**Backend:** Python + FastAPI + SQLAlchemy + PostgreSQL
**Auth:** Keycloak (battle-tested, self-hosted, enterprise-grade)
**Deployment:** Docker + Nginx

---

## Installation

Molecore is deployed via Docker Compose and requires a running Keycloak instance for authentication.

1. Set up your Keycloak server and create a realm + client (see [Keycloak quickstart](https://www.keycloak.org/getting-started/getting-started-docker))
2. Clone this repo
3. Copy `.env.example` to `.env` and fill in your values. `VITE_KEYCLOAK_URL` has to be the public Keycloak URL your browser can reach.
4. Run `docker-compose up -d --build`

Default upload limits (configurable in `backend/uploads.py`):
- Max file size: 50 MB per upload
- Max storage per user: 500 MB total

### MCP (optional)

Molecore can expose an MCP endpoint at `/mcp`, so an AI assistant like Claude can read, search and edit your pages. It stays off unless you set the variables below, and logins go through your own Keycloak.

1. Create a second client in your Keycloak realm (e.g. `molecore-mcp`): client authentication on, standard flow only, redirect URI `https://claude.ai/api/mcp/auth_callback`
2. Set `MCP_SERVER_URL` (e.g. `https://your-app-domain.com/mcp`) and `KEYCLOAK_MCP_CLIENT_ID` in your `.env` and rebuild
3. In Claude, add a custom connector with that URL and enter the client ID and secret under *Advanced settings*

Pages are exchanged as Markdown. Deleting pages isn't possible through MCP.

---

## License

AGPL-3.0 - see [LICENSE](LICENSE) for details.

## Acknowledgments

- Built with [EditorJS](https://editorjs.io/)
- Authentication via [Keycloak](https://www.keycloak.org/)
- Backend powered by [FastAPI](https://fastapi.tiangolo.com/)
