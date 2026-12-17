#!/usr/bin/env node
/**
 * make.fun entry writer — "The Perfect Iced Matcha Latte in Grams"
 *
 * Writes the fixed competition entry to /output/entry.txt as UTF-8 text.
 * The recipe text is frozen: it is emitted byte-for-byte, never reworded,
 * never wrapped, never trimmed beyond the single trailing newline.
 *
 * Contract enforced before exit:
 *   - output directory exists and is mode 0755
 *   - entry.txt is written mode 0644 and is valid UTF-8
 *   - character length is within [1, 500]
 *   - byte length is within [1, 500]
 *   - content is not whitespace-only
 *   - read-back is byte-identical to the frozen entry
 */

import { mkdirSync, writeFileSync, readFileSync, statSync, chmodSync } from "node:fs";
import { join, dirname } from "node:path";

/** Frozen competition entry. Do not edit. */
const ENTRY = [
  "Perfect Iced Matcha Latte (1 serving)",
  "- 3 g ceremonial matcha",
  "- 30 g water at 75 C",
  "- 15 g simple syrup or honey",
  "- 150 g cold milk",
  "- 100 g ice",
  "1. Whisk the matcha with the 75 C water in a zigzag for 20 seconds until frothy.",
  "2. Stir the syrup into the matcha.",
  "3. Fill a glass with ice, pour in the milk, then pour the matcha slowly over the back of a spoon so it floats on top.",
  "Tip: keep matcha to water at 1:10 and the water at 75 C - cooler water keeps it sweet instead of bitter.",
].join("\n") + "\n";

const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const OUTPUT_FILE = join(OUTPUT_DIR, "entry.txt");
const MIN_CHARS = 1;
const MAX_CHARS = 500;
const DIR_MODE = 0o755;
const FILE_MODE = 0o644;

/** Throws unless `condition` holds. Keeps the pre-exit contract one shape. */
function assertEntry(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/**
 * Validate the frozen text before any filesystem write, so a bad entry never
 * leaves a half-satisfied /output behind.
 */
function preflight(): void {
  assertEntry(MIN_CHARS >= 1, "MIN_CHARS must be at least 1");
  assertEntry(MIN_CHARS <= MAX_CHARS, "MIN_CHARS must not exceed MAX_CHARS");
  assertEntry(ENTRY.endsWith("\n"), "entry must end with exactly one newline");
  assertEntry(!ENTRY.endsWith("\n\n"), "entry must not end with a blank line");
  assertEntry(!ENTRY.includes("\r"), "entry must not contain carriage returns");
  assertEntry(!ENTRY.includes("\0"), "entry must not contain NUL bytes");
  assertEntry(ENTRY.trim().length > 0, "entry is whitespace-only");
  assertEntry([...ENTRY].length <= MAX_CHARS, "entry exceeds MAX_CHARS");

  const encoded = Buffer.from(ENTRY, "utf8").toString("utf8");
  assertEntry(encoded === ENTRY, "entry is not round-trip valid UTF-8");
}

/** Rewrite filesystem failures into something a human can act on. */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const code = (error as { code?: string }).code;
  switch (code) {
    case "EACCES":
    case "EPERM":
      return `${error.message} (permission denied writing ${OUTPUT_FILE})`;
    case "ENOTDIR":
      return `${error.message} (${OUTPUT_DIR} exists but is not a directory)`;
    case "EEXIST":
      return `${error.message} (a non-directory blocks ${OUTPUT_DIR})`;
    case "EISDIR":
      return `${error.message} (${OUTPUT_FILE} is a directory)`;
    case "ENOSPC":
      return `${error.message} (no space left for ${OUTPUT_FILE})`;
    case "EROFS":
      return `${error.message} (filesystem is read-only)`;
    default:
      return error.message;
  }
}

/** Write to stdout, ignoring EPIPE so a closed pipe never crashes the writer. */
function emit(text: string): void {
  try {
    process.stdout.write(text);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== "EPIPE") throw error;
  }
}

/** Create the output directory if needed, then pin its mode. */
function ensureOutputDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: DIR_MODE });
  // mkdirSync is a no-op on an existing directory and both it and writeFileSync
  // pass the mode through the process umask, so pin it explicitly afterwards.
  chmodSync(dir, DIR_MODE);
}

/** Write the frozen entry, pin the file mode, and return the read-back. */
function writeEntry(file: string): string {
  writeFileSync(file, ENTRY, { encoding: "utf8", mode: FILE_MODE });
  chmodSync(file, FILE_MODE);
  return readFileSync(file, "utf8");
}

function main(): void {
  preflight();
  ensureOutputDir(dirname(OUTPUT_FILE));

  const onDisk = writeEntry(OUTPUT_FILE);
  assertEntry(onDisk === ENTRY, "read-back mismatch");
  assertEntry(!onDisk.includes("\r"), "carriage return found — CRLF not allowed");

  const chars = [...onDisk].length;
  assertEntry(
    chars >= MIN_CHARS && chars <= MAX_CHARS,
    `length ${chars} outside ${MIN_CHARS}..${MAX_CHARS}`,
  );
  assertEntry(onDisk.trim().length > 0, "content is whitespace-only");

  const bytes = statSync(OUTPUT_FILE).size;
  assertEntry(bytes === Buffer.byteLength(ENTRY, "utf8"), "byte length mismatch");
  assertEntry(bytes <= MAX_CHARS, `byte size ${bytes} exceeds ${MAX_CHARS}`);

  const dirMode = statSync(dirname(OUTPUT_FILE)).mode & 0o777;
  const fileMode = statSync(OUTPUT_FILE).mode & 0o777;
  assertEntry(dirMode === DIR_MODE, `dir mode ${dirMode.toString(8)} != ${DIR_MODE.toString(8)}`);
  assertEntry(fileMode === FILE_MODE, `file mode ${fileMode.toString(8)} != ${FILE_MODE.toString(8)}`);

  const lines = onDisk.split("\n").length - 1;
  emit(`wrote ${OUTPUT_FILE} — ${chars} chars, ${bytes} bytes, ${lines} lines\n`);
  emit(`mode ${dirMode.toString(8)} dir, ${fileMode.toString(8)} file — contract OK\n`);
  emit("--- entry ---\n");
  emit(onDisk);
  emit("--- end entry ---\n");
  emit(`VERIFIED: utf8, no CR, non-empty, read-back identical, ${chars}/${MAX_CHARS} chars\n`);
}

// Async EPIPE surfaces as an 'error' event, not a throw.
process.stdout.on("error", (error: { code?: string }) => {
  if (error.code !== "EPIPE") throw error;
});

try {
  main();
} catch (error) {
  process.stderr.write(`entry writer: ${describeError(error)}\n`);
  process.exit(1);
}
