"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.upstreamDeadline = upstreamDeadline;
function upstreamDeadline(timeoutMs, parent) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (parent?.aborted)
        controller.abort();
    else
        parent?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, timeoutMs);
    return { signal: controller.signal, dispose: () => { clearTimeout(timer); parent?.removeEventListener('abort', abort); } };
}
