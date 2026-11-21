/**
 * Pure EBML/WebM container duration patcher & MP4 finalization helpers.
 *
 * Fixes the well-known Chromium MediaRecorder issue where recorded .webm files
 * omit the EBML Segment -> Info -> Duration metadata element, causing Facebook
 * and other social platforms to interpret the video duration as Infinity
 * ("Os vídeos não podem ter mais de 241 minutos de duração").
 */

const EBML_ID = 0x1a45dfa3;
const SEGMENT_ID = 0x18538067;
const INFO_ID = 0x1549a966;
const TIMESTAMP_SCALE_ID = 0x2ad7b1;
const DURATION_ID = 0x4489;

interface EbmlVint {
  value: number;
  length: number;
  unknown: boolean;
}

function readElementId(buf: Uint8Array, offset: number): { id: number; length: number } | null {
  if (offset >= buf.length) return null;
  const first = buf[offset];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while ((first & mask) === 0) {
    mask >>= 1;
    length += 1;
    if (length > 4) return null;
  }
  if (offset + length > buf.length) return null;

  let id = 0;
  for (let i = 0; i < length; i++) {
    id = id * 256 + buf[offset + i];
  }
  return { id, length };
}

function readVintSize(buf: Uint8Array, offset: number): EbmlVint | null {
  if (offset >= buf.length) return null;
  const first = buf[offset];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while ((first & mask) === 0) {
    mask >>= 1;
    length += 1;
    if (length > 8) return null;
  }
  if (offset + length > buf.length) return null;

  const firstData = first & (mask - 1);
  let value = firstData;
  let allOnes = firstData === mask - 1;

  for (let i = 1; i < length; i++) {
    const b = buf[offset + i];
    value = value * 256 + b;
    if (b !== 0xff) allOnes = false;
  }

  return { value, length, unknown: allOnes };
}

function encodeVintSizeWithLength(value: number, targetLength: number): Uint8Array | null {
  const maxVal = Math.pow(2, 7 * targetLength) - 2;
  if (value < 0 || value > maxVal) return null;

  const out = new Uint8Array(targetLength);
  let rem = Math.floor(value);
  for (let i = targetLength - 1; i >= 0; i--) {
    out[i] = rem % 256;
    rem = Math.floor(rem / 256);
  }
  out[0] |= 1 << (8 - targetLength);
  return out;
}

function encodeMinimalVintSize(value: number): Uint8Array {
  for (let len = 1; len <= 8; len++) {
    const encoded = encodeVintSizeWithLength(value, len);
    if (encoded) return encoded;
  }
  return encodeVintSizeWithLength(value, 8) || new Uint8Array([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
}

function readUnsignedInt(buf: Uint8Array, offset: number, length: number): number {
  let val = 0;
  for (let i = 0; i < length; i++) {
    val = val * 256 + buf[offset + i];
  }
  return val;
}

/**
 * Inspects a WebM/Matroska binary buffer and ensures Segment -> Info contains
 * an exact IEEE-754 Duration element matching `durationMs`.
 * Returns the original buffer untouched if the input is not a valid WebM container.
 */
export function patchWebmDurationBytes(input: Uint8Array, durationMs: number): Uint8Array {
  if (!input || input.length < 16 || !Number.isFinite(durationMs) || durationMs <= 0) {
    return input;
  }

  // 1. Validate EBML header
  const ebmlId = readElementId(input, 0);
  if (!ebmlId || ebmlId.id !== EBML_ID) return input;
  const ebmlSize = readVintSize(input, ebmlId.length);
  if (!ebmlSize || ebmlSize.unknown) return input;

  let pos = ebmlId.length + ebmlSize.length + ebmlSize.value;

  // 2. Locate Segment element
  let segmentSizeOffset = -1;
  let segmentSizeInfo: EbmlVint | null = null;
  let segmentDataStart = -1;
  let segmentDataEnd = input.length;

  while (pos < input.length) {
    const elId = readElementId(input, pos);
    if (!elId) return input;
    const elSize = readVintSize(input, pos + elId.length);
    if (!elSize) return input;

    const dataStart = pos + elId.length + elSize.length;
    if (elId.id === SEGMENT_ID) {
      segmentSizeOffset = pos + elId.length;
      segmentSizeInfo = elSize;
      segmentDataStart = dataStart;
      segmentDataEnd = elSize.unknown ? input.length : Math.min(input.length, dataStart + elSize.value);
      break;
    }

    if (elSize.unknown) return input;
    pos = dataStart + elSize.value;
  }

  if (segmentDataStart < 0 || !segmentSizeInfo) return input;

  // 3. Locate Info element inside Segment
  let infoOffset = -1;
  let infoSizeOffset = -1;
  let infoSizeInfo: EbmlVint | null = null;
  let infoDataStart = -1;
  let infoDataEnd = -1;

  pos = segmentDataStart;
  while (pos < segmentDataEnd) {
    const elId = readElementId(input, pos);
    if (!elId) break;
    const elSize = readVintSize(input, pos + elId.length);
    if (!elSize || elSize.unknown) break;

    const dataStart = pos + elId.length + elSize.length;
    const dataEnd = Math.min(segmentDataEnd, dataStart + elSize.value);

    if (elId.id === INFO_ID) {
      infoOffset = pos;
      infoSizeOffset = pos + elId.length;
      infoSizeInfo = elSize;
      infoDataStart = dataStart;
      infoDataEnd = dataEnd;
      break;
    }

    pos = dataEnd;
  }

  if (infoOffset < 0 || !infoSizeInfo) return input;

  // 4. Scan Info children for TimestampScale and optional existing Duration
  let timestampScaleNs = 1_000_000; // Default Matroska/WebM TimestampScale = 1ms
  let existingDurationDataOffset = -1;
  let existingDurationLength = 0;

  pos = infoDataStart;
  while (pos < infoDataEnd) {
    const childId = readElementId(input, pos);
    if (!childId) break;
    const childSize = readVintSize(input, pos + childId.length);
    if (!childSize || childSize.unknown) break;

    const childDataStart = pos + childId.length + childSize.length;
    const childDataEnd = Math.min(infoDataEnd, childDataStart + childSize.value);

    if (childId.id === TIMESTAMP_SCALE_ID && childSize.value > 0 && childSize.value <= 8) {
      const parsedScale = readUnsignedInt(input, childDataStart, childSize.value);
      if (parsedScale > 0) timestampScaleNs = parsedScale;
    } else if (childId.id === DURATION_ID && (childSize.value === 4 || childSize.value === 8)) {
      existingDurationDataOffset = childDataStart;
      existingDurationLength = childSize.value;
    }

    pos = childDataEnd;
  }

  const durationInTicks = (durationMs * 1_000_000) / timestampScaleNs;

  // Case A: Duration element already exists -> patch value in-place
  if (existingDurationDataOffset >= 0) {
    const out = new Uint8Array(input);
    const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
    if (existingDurationLength === 8) {
      view.setFloat64(existingDurationDataOffset, durationInTicks, false);
    } else {
      view.setFloat32(existingDurationDataOffset, durationInTicks, false);
    }
    return out;
  }

  // Case B: Duration element is missing -> inject 11-byte Float64 Duration at end of Info
  const durationElement = new Uint8Array(11);
  durationElement[0] = 0x44;
  durationElement[1] = 0x89;
  durationElement[2] = 0x88; // VINT size = 8 bytes
  new DataView(durationElement.buffer).setFloat64(3, durationInTicks, false);

  const newInfoBodyLength = infoSizeInfo.value + durationElement.length;
  const newInfoSizeBytes =
    encodeVintSizeWithLength(newInfoBodyLength, infoSizeInfo.length) ||
    encodeMinimalVintSize(newInfoBodyLength);
  const infoSizeDelta = newInfoSizeBytes.length - infoSizeInfo.length;
  const totalDelta = durationElement.length + infoSizeDelta;

  const out = new Uint8Array(input.length + totalDelta);
  let writePos = 0;

  // Copy bytes before Info size field
  out.set(input.subarray(0, infoSizeOffset), writePos);
  writePos += infoSizeOffset;

  // Write updated Info VINT size
  out.set(newInfoSizeBytes, writePos);
  writePos += newInfoSizeBytes.length;

  // Copy existing Info payload
  out.set(input.subarray(infoDataStart, infoDataEnd), writePos);
  writePos += infoDataEnd - infoDataStart;

  // Append Duration element
  out.set(durationElement, writePos);
  writePos += durationElement.length;

  // Copy remainder of WebM file
  out.set(input.subarray(infoDataEnd), writePos);

  // If Segment had a finite size (not unknown), update it by totalDelta if it fits
  if (!segmentSizeInfo.unknown && segmentSizeOffset >= 0) {
    const updatedSegSize = encodeVintSizeWithLength(
      segmentSizeInfo.value + totalDelta,
      segmentSizeInfo.length
    );
    if (updatedSegSize) {
      out.set(updatedSegSize, segmentSizeOffset);
    }
  }

  return out;
}

export async function patchWebmDurationBlob(blob: Blob, durationMs: number): Promise<Blob> {
  try {
    const buffer = await blob.arrayBuffer();
    const patched = patchWebmDurationBytes(new Uint8Array(buffer), durationMs);
    const copy = new Uint8Array(patched.byteLength);
    copy.set(patched);
    return new Blob([copy.buffer], { type: blob.type || 'video/webm' });
  } catch {
    return blob;
  }
}

export function clampFinalizeDurationSec(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 10;
  return Math.max(2, Math.min(20, Math.round(num * 10) / 10));
}
