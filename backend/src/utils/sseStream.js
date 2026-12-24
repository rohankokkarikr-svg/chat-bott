export function writeSseEvent(res, eventName, payload) {
  if (res.writableEnded) return;
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
}

/**
 * Shared SSE streaming runner for chat & regenerate endpoints.
 * Validates pre-stream startup before sending SSE headers and supports
 * persistence hooks before headers and after completion/abort.
 */
export async function streamAiToSse({
  res,
  next,
  createStream,
  onBeforeHeaders,
  buildMeta,
  onFinished,
}) {
  const abortController = new AbortController();
  let sseHeadersSent = false;
  let accumulatedText = '';
  let resolvedModel = null;
  let finalUsage = null;
  let preHeaderData = null;

  const handleClientDisconnect = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };

  res.on('close', handleClientDisconnect);

  try {
    const stream = createStream(abortController.signal);
    const iterator = stream[Symbol.asyncIterator]();
    const firstStep = await iterator.next();

    if (abortController.signal.aborted || res.writableEnded) {
      return;
    }

    if (onBeforeHeaders) {
      preHeaderData = await onBeforeHeaders();
      if (abortController.signal.aborted || res.writableEnded) {
        return;
      }
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    sseHeadersSent = true;

    resolvedModel = firstStep.value?.model || null;
    const meta = buildMeta(firstStep.value, preHeaderData);
    writeSseEvent(res, 'meta', meta);

    const processChunk = (chunk) => {
      if (!chunk) return;
      if (chunk.model) resolvedModel = chunk.model;
      if (chunk.text) {
        accumulatedText += chunk.text;
        writeSseEvent(res, 'token', { text: chunk.text });
      }
      if (chunk.usage) {
        finalUsage = chunk.usage;
      }
    };

    if (!firstStep.done) {
      processChunk(firstStep.value);
      while (true) {
        if (abortController.signal.aborted || res.writableEnded) break;
        const nextStep = await iterator.next();
        if (nextStep.done) break;
        processChunk(nextStep.value);
      }
    }

    let extraDonePayload = {};
    if (accumulatedText && onFinished) {
      extraDonePayload =
        (await onFinished({
          text: accumulatedText,
          modelUsed: resolvedModel,
          usage: finalUsage,
          wasAborted: abortController.signal.aborted,
          preHeaderData,
        })) || {};
    }

    if (!abortController.signal.aborted && !res.writableEnded) {
      writeSseEvent(res, 'done', {
        usage: finalUsage,
        ...extraDonePayload,
      });
      res.end();
    }
  } catch (error) {
    if (abortController.signal.aborted) {
      if (accumulatedText && onFinished) {
        try {
          await onFinished({
            text: accumulatedText,
            modelUsed: resolvedModel,
            usage: finalUsage,
            wasAborted: true,
            preHeaderData,
          });
        } catch {
          // Best-effort save on client abort
        }
      }
      if (!res.writableEnded) res.end();
      return;
    }

    if (!sseHeadersSent) {
      next(error);
      return;
    }

    writeSseEvent(res, 'error', {
      code: error?.code || 'STREAM_ERROR',
      error: error?.message || 'An error occurred while streaming the response.',
      retryable: Boolean(error?.retryable),
    });
    if (!res.writableEnded) {
      res.end();
    }
  } finally {
    res.off('close', handleClientDisconnect);
  }
}
