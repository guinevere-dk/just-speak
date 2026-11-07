"""Bytes-only Windows syntax adapter. No file/environment/process access."""
import re
from scripts.hosted_graph05.first_failure import (
    observe_first_failure, validate_observation, _unknown, MAX_BYTES)
from .root_binding import PublicRoot


def observe_bound_failure(raw, binding):
    if type(binding) is not PublicRoot or type(raw) is not bytes or not raw or len(raw) > MAX_BYTES:
        return _unknown()
    try:
        text = raw.decode('utf-8', errors='strict')
    except UnicodeDecodeError:
        return _unknown()
    if any(ord(c) < 32 and c not in '\r\n\t' for c in text):
        return _unknown()
    lines = text.splitlines()
    if (lines.count('FAILURE: Build failed with an exception.') != 1 or
            sum(x.startswith('FAILURE:') for x in lines) != 1 or
            any(lines.count(x) != 1 for x in ('* What went wrong:', '* Try:')) or
            lines.count('* Where:') > 1):
        return _unknown(True)
    start, what, end = (lines.index(x) for x in
        ('FAILURE: Build failed with an exception.', '* What went wrong:', '* Try:'))
    if not start < what < end or not any(x.strip() for x in lines[end+1:]):
        return _unknown(True)
    if any('Caused by:' in x for x in lines[start:end]):
        return _unknown(True)
    if '* Where:' in lines:
        where = lines.index('* Where:')
        if not start < where < what:
            return _unknown(True)
        positions = [i for i in range(where+1, what) if lines[i].strip()]
        if len(positions) != 1:
            return _unknown(True)
        i = positions[0]
        match = re.fullmatch(r"(Settings file|Build file) '([^'\r\n]{1,1024})' line: ([0-9]{1,6})", lines[i])
        if not match:
            return _unknown(True)
        relative = binding.relative(match[2])
        if relative is None:
            # No suffix matching, normalization, relative-path trust or guessing.
            return _unknown(True)
        lines[i] = match[1] + " '" + relative + "' line: " + match[3]
    body = [x for x in lines[what+1:end] if x.strip()]
    if len(body) == 1:
        return observe_first_failure(('\n'.join(lines)+'\n').encode('utf-8'))
    if len(body) != 2 or re.fullmatch(r'\s+> [^\r\n]+', body[1]) is None:
        return _unknown(True)
    def one(message):
        rewritten = lines[:what+1] + [message] + lines[end:]
        return observe_first_failure(('\n'.join(rewritten)+'\n').encode('utf-8'))
    outer, inner = one(body[0]), one(body[1].lstrip()[2:])
    if (outer['failureCategory'] != 'EVALUATION_FAILED' or
            outer['phase'] not in ('SETTINGS_EVALUATION', 'CONFIGURATION') or
            inner['failureCategory'] != 'NODE_MODULE_NOT_FOUND' or
            inner['recognizedPublicModule'] is None or inner['ambiguous']):
        return _unknown(True)
    # A single nested public-module syntax observation; not causal proof.
    inner['phase'] = outer['phase']
    validate_observation(inner)
    return inner
