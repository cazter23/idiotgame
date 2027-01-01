// Backwards-compatible barrel re-exporting all custom level codec APIs.

export {
  CODEC_ITEM_KINDS,
  CUSTOM_CODE_PREFIX,
  CUSTOM_CODE_PREFIX_V2,
  assertCodecItemKindsInSync,
} from './custom-codec/tables';

export { encodeCustomLevel } from './custom-codec/encode';

export {
  decodeCustomLevel,
  type DecodeResult,
} from './custom-codec/decode';

export {
  buildCustomShareUrl,
  extractCustomParam,
} from './custom-codec/share';
