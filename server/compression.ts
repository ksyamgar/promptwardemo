import { gzipSync } from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';

const COMPRESSIBLE_RE =
  /^(?:text\/|application\/(?:json|javascript|xml|x-javascript|manifest\+json)|image\/svg\+xml)/i;

const MIN_COMPRESS_BYTES = 1024;

function appendVaryAcceptEncoding(res: Response): void {
  const existing = res.getHeader('Vary');
  if (!existing) {
    res.setHeader('Vary', 'Accept-Encoding');
    return;
  }
  const value = Array.isArray(existing) ? existing.join(', ') : String(existing);
  if (!/accept-encoding/i.test(value)) {
    res.setHeader('Vary', `${value}, Accept-Encoding`);
  }
}

/**
 * Minimal zero-dependency gzip response middleware using Node's built-in zlib.
 * Compresses single-shot JSON/text/JS/CSS/SVG responses >= 1 KB when the client
 * advertises `Accept-Encoding: gzip`, leaving streamed or tiny responses untouched.
 */
export function gzipCompression() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const acceptEncoding = req.get('accept-encoding') ?? '';
    if (!/\bgzip\b/i.test(acceptEncoding) || req.method === 'HEAD') {
      next();
      return;
    }

    appendVaryAcceptEncoding(res);

    const origEnd = res.end.bind(res);
    let wroteChunk = false;
    const origWrite = res.write.bind(res);

    res.write = ((
      chunk: unknown,
      encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void
    ) => {
      wroteChunk = true;
      return origWrite(
        chunk as string | Uint8Array,
        encodingOrCb as BufferEncoding,
        cb
      );
    }) as typeof res.write;

    res.end = ((
      chunkOrCb?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ) => {
      const canCompress =
        !wroteChunk &&
        !res.headersSent &&
        !res.getHeader('Content-Encoding') &&
        chunkOrCb !== undefined &&
        chunkOrCb !== null &&
        typeof chunkOrCb !== 'function';

      if (canCompress) {
        const contentType = String(res.getHeader('Content-Type') ?? '');
        const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : 'utf8';
        const raw = Buffer.isBuffer(chunkOrCb)
          ? chunkOrCb
          : chunkOrCb instanceof Uint8Array
            ? Buffer.from(chunkOrCb)
            : Buffer.from(String(chunkOrCb), encoding);

        if (COMPRESSIBLE_RE.test(contentType) && raw.byteLength >= MIN_COMPRESS_BYTES) {
          const compressed = gzipSync(raw);
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Content-Length', String(compressed.byteLength));
          res.removeHeader('ETag');
          const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
          return origEnd(compressed, callback as () => void);
        }
      }

      return origEnd(
        chunkOrCb as string | Uint8Array,
        encodingOrCb as BufferEncoding,
        cb
      );
    }) as typeof res.end;

    next();
  };
}
