// Cutest Kitten Picture Showdown entry: "Hold On".
//
// Writes the pre-rendered picture (kitten.jpg.b64: base64 of a 1024x1024
// JPEG, generated at build time and shipped in this repository) to
// $MAKEFUN_OUTPUT_DIR/entry.png. The same bytes are written on every run:
// deterministic, no network, no third-party imports, Node standard
// library only. The picture itself: a tiny cream kitten gripping a
// person's fingertip with both front paws, looking straight up at the
// camera with huge amber eyes in warm golden-hour light.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1024 * 1024;
const MAX_DIM = 1024;

function jpegDimensions(data: Buffer): { width: number; height: number } {
  // Walk the JPEG markers to the first Start-Of-Frame segment, which
  // carries the image dimensions (height then width, big-endian).
  let offset = 2; // skip the SOI marker (FF D8)
  while (offset + 9 < data.length) {
    if (data[offset] !== 0xff) {
      throw new Error("bad JPEG marker at offset " + offset);
    }
    const marker = data[offset + 1];
    if (marker === 0xff) {
      offset += 1; // fill byte before a marker
      continue;
    }
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2; // stuffed byte or a standalone marker: no length field
      continue;
    }
    const length = data.readUInt16BE(offset + 2);
    if (length < 2) {
      throw new Error("bad JPEG segment length at offset " + offset);
    }
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      return {
        height: data.readUInt16BE(offset + 5),
        width: data.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error("no JPEG SOF marker found");
}

function main(): number {
  const here = dirname(fileURLToPath(import.meta.url));
  const encoded = readFileSync(join(here, "kitten.jpg.b64"), "utf8").replace(
    /\s+/g,
    "",
  );
  const data = Buffer.from(encoded, "base64");
  if (data.length < 3 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) {
    console.error("error: decoded bytes are not a JPEG");
    return 1;
  }
  if (data.length > MAX_BYTES) {
    console.error(
      `error: image is ${data.length} bytes, over the 1 MiB gate`,
    );
    return 1;
  }
  const { width, height } = jpegDimensions(data);
  if (width > MAX_DIM || height > MAX_DIM) {
    console.error(
      `error: image is ${width}x${height}, over the 1024x1024 gate`,
    );
    return 1;
  }
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, data);
  // Read the file back and confirm the bytes on disk are exactly the
  // picture we decoded: a short write must never silently corrupt it.
  const written = readFileSync(outPath);
  if (!written.equals(data)) {
    console.error("error: bytes on disk differ from the decoded picture");
    return 1;
  }
  const hash = createHash("sha256").update(data).digest("hex");
  console.log(`wrote ${outPath} (${data.length} bytes, ${width}x${height})`);
  console.log(`sha256 ${hash}`);
  return 0;
}

process.exit(main());
