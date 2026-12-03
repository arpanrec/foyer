// Patch coverage of the working tree against PATCH_COVERAGE_BASE (default HEAD), the way Codecov's `codecov/patch` status counts it.
// Run from the clone after `pnpm test:coverage` wrote coverage/lcov.info.
//
// A changed line counts when the coverage report instruments it. It is a hit when it ran and every branch on
// it was taken, a partial when it ran but a branch was not taken, and a miss when it never ran. The percentage
// is hits / (hits + partials + misses). The check fails below PATCH_COVERAGE_MIN, which defaults to the 90%
// that .codecov.yml allows (a 100% patch target with a 10% threshold).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const root = process.cwd();
const min = Number(process.env.PATCH_COVERAGE_MIN ?? 90);
const base = process.env.PATCH_COVERAGE_BASE ?? "HEAD";
const lcovPath = resolve(root, "coverage/lcov.info");

if (!existsSync(lcovPath)) {
    console.error("coverage/lcov.info is missing; run `pnpm test:coverage` first");
    process.exit(1);
}

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// path -> Set of added or changed line numbers
const changed = new Map();
let file = null;
for (const line of git("diff", base, "-U0", "--diff-filter=AM", "--", "src").split("\n")) {
    if (line.startsWith("+++ ")) {
        file = line === "+++ /dev/null" ? null : line.slice(6);
        if (file) changed.set(file, new Set());
    } else if (file && line.startsWith("@@")) {
        const [, start, count] = /\+(\d+)(?:,(\d+))?/.exec(line) ?? [];
        const length = count === undefined ? 1 : Number(count);
        for (let i = 0; i < length; i++) changed.get(file).add(Number(start) + i);
    }
}
// New files are not in `git diff HEAD`; every line of one is changed
for (const path of git("ls-files", "--others", "--exclude-standard", "--", "src").split("\n").filter(Boolean)) {
    changed.set(path, "all");
}

// path -> { lines: Map<line, hits>, partial: Set<line> }
const coverage = new Map();
let current = null;
for (const line of readFileSync(lcovPath, "utf8").split("\n")) {
    if (line.startsWith("SF:")) {
        current = { lines: new Map(), partial: new Set() };
        coverage.set(relative(root, resolve(root, line.slice(3))), current);
    } else if (current && line.startsWith("DA:")) {
        const [number, hits] = line.slice(3).split(",");
        current.lines.set(Number(number), Number(hits));
    } else if (current && line.startsWith("BRDA:")) {
        const [number, , , taken] = line.slice(5).split(",");
        if (taken === "-" || Number(taken) === 0) current.partial.add(Number(number));
    }
}

let hits = 0;
let partials = 0;
let misses = 0;
const gaps = [];
for (const [path, wanted] of changed) {
    const report = coverage.get(path);
    if (!report) continue;
    const missing = [];
    for (const [number, count] of report.lines) {
        if (wanted !== "all" && !wanted.has(number)) continue;
        if (count === 0) {
            misses++;
            missing.push(`${number} (never runs)`);
        } else if (report.partial.has(number)) {
            partials++;
            missing.push(`${number} (branch not taken)`);
        } else {
            hits++;
        }
    }
    if (missing.length) gaps.push(`  ${path}: ${missing.join(", ")}`);
}

const total = hits + partials + misses;
const percent = total === 0 ? 100 : (hits / total) * 100;
console.log(
    `patch coverage: ${percent.toFixed(2)}% (${hits} hit, ${partials} partial, ${misses} missed of ${total} lines)`
);
if (gaps.length) console.log(`lines without full coverage:\n${gaps.join("\n")}`);
if (percent < min) {
    console.error(`patch coverage is below ${min}%`);
    process.exit(1);
}
