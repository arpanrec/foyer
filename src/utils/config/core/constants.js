import { resolve } from "path";

import { getEnv } from "utils/env";

// The config file is a Nunjucks template that renders to JSONC. Its object holds every config member.

export const DEFAULT_CONFIG_FILE = "foyer.config.jsonc.njk";

export const CONFIG_FILE = resolve(process.cwd(), getEnv("CONFIG_FILE") || DEFAULT_CONFIG_FILE);

export const CONFIG_NAMES = ["settings", "services", "bookmarks", "widgets", "docker", "kubernetes", "proxmox"];

// The stylesheet and script the dashboard loads, served by /api/config/<file> from these string members
export const CUSTOM_FILES = ["custom.css", "custom.js"];

export const CUSTOM_FILE_MEMBERS = { "custom.css": "customCss", "custom.js": "customJs" };
export const CONFIG_MEMBERS = [...CONFIG_NAMES, ...Object.values(CUSTOM_FILE_MEMBERS)];

// A top-level key editors read to find the JSON Schema; the loader skips it
export const SCHEMA_KEY = "$schema";
