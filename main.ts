#!/usr/bin/env node
/**
 * make.fun entry writer — "The Perfect Iced Matcha Latte in Grams"
 *
 * Writes the fixed competition entry to /output/entry.txt as UTF-8 text.
 * The recipe text is frozen: it is emitted byte-for-byte, never reworded,
 * never wrapped, never trimmed beyond the single trailing newline.
 *
 * Contract enforced before exit:
 *   - /output exists (mode 0755)
 *   - entry.txt is valid UTF-8
 *   - character length is within [1, 500]
 *   - content is not whitespace-only
 */

import { chmodSync, mkdirSync, writeFileSync, readFileSync, statSync } from "node:fs";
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

const OUTPUT_DIR = "/output";
const OUTPUT_FILE = join(OUTPUT_DIR, "entry.txt");
const MIN_CHARS = 1;
const MAX_CHARS = 500;

function assertEntry(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function main(): void {
  mkdirSync(dirname(OUTPUT_FILE), { recursive: true, mode: 0o755 });
  chmodSync(dirname(OUTPUT_FILE), 0o755);
  writeFileSync(OUTPUT_FILE, ENTRY, { encoding: "utf8", mode: 0o644 });

  const onDisk = readFileSync(OUTPUT_FILE, "utf8");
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

  process.stdout.write(
    `wrote ${OUTPUT_FILE} — ${chars} chars, ${bytes} bytes, ${onDisk.split("\n").length - 1} lines\n`,
  );
  process.stdout.write(onDisk);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`entry writer: ${message}\n`);
  process.exit(1);
}
