const NativeTextDecoder = globalThis.TextDecoder;

const normalizeEncoding = (encoding) =>
  String(encoding || 'utf-8')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');

const isLatin1Encoding = (encoding) => {
  const normalized = normalizeEncoding(encoding);
  return (
    normalized === 'latin1' ||
    normalized === 'latin-1' ||
    normalized === 'iso-8859-1' ||
    normalized === 'windows-1252' ||
    normalized === 'binary'
  );
};

const createLatin1Decoder = () => ({
  encoding: 'latin1',
  fatal: false,
  ignoreBOM: false,
  decode(input = new Uint8Array()) {
    const bytes =
      input instanceof ArrayBuffer
        ? new Uint8Array(input)
        : ArrayBuffer.isView(input)
          ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
          : Uint8Array.from(input || []);

    let output = '';
    const chunkSize = 8192;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      output += String.fromCharCode.apply(null, Array.from(chunk));
    }

    return output;
  },
});

if (NativeTextDecoder) {
  let supportsLatin1 = true;

  try {
    new NativeTextDecoder('latin1');
  } catch {
    supportsLatin1 = false;
  }

  if (!supportsLatin1) {
    globalThis.TextDecoder = function TextDecoder(encoding, options) {
      if (isLatin1Encoding(encoding)) {
        return createLatin1Decoder();
      }

      return new NativeTextDecoder(encoding, options);
    };

    globalThis.TextDecoder.prototype = NativeTextDecoder.prototype;
  }
}
