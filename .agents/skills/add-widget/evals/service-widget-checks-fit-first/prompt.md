---
tags: [skill-creator, needs-foyer-checkout]
max_turns: 80
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Add a service widget for Gatus showing how many endpoints are up and down. Its API is
GET /api/v1/endpoints/statuses, which returns a JSON array of objects like
{"name": "web", "results": [{"success": true}]}.
