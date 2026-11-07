"""Pure, bounded syntax recognition, never authenticated provenance or causality.

Accept bytes only. No file reader, process, environment, network or runner hooks.
Absolute paths deliberately remain unsupported until a trusted root binding is
reviewed. Even accepted Gradle-shaped text may have been forged by a plugin.
"""
import re
from .bindings import PUBLIC_SCRIPTS

MAX_BYTES = 1024 * 1024
PHASES = frozenset({'UNKNOWN', 'SETTINGS_EVALUATION', 'PLUGIN_RESOLUTION',
    'SCRIPT_COMPILATION', 'CONFIGURATION', 'DEPENDENCY_RESOLUTION', 'TASK_ENTRY'})
CATEGORIES = frozenset({'UNKNOWN', 'EVALUATION_FAILED', 'PLUGIN_NOT_FOUND',
    'SCRIPT_COMPILE_FAILED', 'DEPENDENCY_UNRESOLVED', 'NODE_MODULE_NOT_FOUND',
    'PROBE_EXECUTION_FAILED'})
LEVELS = frozenset({'UNKNOWN', 'OBSERVED_SYNTAX_UNTRUSTED'})
MODULES = frozenset({'expo', 'expo/package.json', 'react-native',
    'react-native/package.json', 'expo-modules-autolinking',
    'expo-modules-autolinking/package.json', '@react-native/gradle-plugin',
    '@react-native/gradle-plugin/package.json'})
KEYS = frozenset({'schemaVersion', 'phase', 'failureCategory', 'publicScriptRef',
    'publicLine', 'recognizedPublicModule', 'evidenceLevel', 'ambiguous'})


def _unknown(ambiguous=False):
    return dict(schemaVersion=1, phase='UNKNOWN', failureCategory='UNKNOWN',
        publicScriptRef=None, publicLine=None, recognizedPublicModule=None,
        evidenceLevel='UNKNOWN', ambiguous=ambiguous)


def validate_observation(value):
    """Independent closed-schema gate. Reject arbitrary values without echoing."""
    if type(value) is not dict or set(value) != KEYS:
        raise ValueError('INVALID_FIRST_FAILURE')
    if (type(value['schemaVersion']) is not int or value['schemaVersion'] != 1 or
            type(value['ambiguous']) is not bool):
        raise ValueError('INVALID_FIRST_FAILURE')
    for key, options in [('phase', PHASES), ('failureCategory', CATEGORIES),
                         ('evidenceLevel', LEVELS)]:
        if type(value[key]) is not str or value[key] not in options:
            raise ValueError('INVALID_FIRST_FAILURE')
    script, line, module = (value[k] for k in
        ('publicScriptRef', 'publicLine', 'recognizedPublicModule'))
    if script is not None and (type(script) is not str or script not in PUBLIC_SCRIPTS):
        raise ValueError('INVALID_FIRST_FAILURE')
    if line is not None and (script is None or type(line) is not int or
            not 1 <= line <= PUBLIC_SCRIPTS[script]['lines']):
        raise ValueError('INVALID_FIRST_FAILURE')
    if module is not None and (type(module) is not str or module not in MODULES):
        raise ValueError('INVALID_FIRST_FAILURE')
    if value['evidenceLevel'] == 'UNKNOWN' or value['ambiguous']:
        if value != _unknown(value['ambiguous']):
            raise ValueError('INVALID_FIRST_FAILURE')
    elif value['failureCategory'] == 'UNKNOWN':
        raise ValueError('INVALID_FIRST_FAILURE')


def observe_first_failure(raw):
    """Extract only the first complete, unambiguous Gradle-shaped failure block.

    Offsets select a bounded block internally; they do not authenticate who wrote
    it. Multiple headings, nested causes, invalid locations or truncated blocks
    collapse to UNKNOWN. Help and later stack frames never supply evidence.
    """
    if type(raw) is not bytes or not raw or len(raw) > MAX_BYTES:
        return _unknown()
    try:
        text = raw.decode('utf-8', errors='strict')
    except UnicodeDecodeError:
        return _unknown()
    if any(ord(c) < 32 and c not in '\r\n\t' for c in text):
        return _unknown()
    lines = text.splitlines()
    if (lines.count('FAILURE: Build failed with an exception.') != 1 or
            sum(x.startswith('FAILURE:') for x in lines) != 1):
        return _unknown(bool(text.count('FAILURE:')))
    start = lines.index('FAILURE: Build failed with an exception.')
    headings = ['* What went wrong:', '* Try:']
    if any(lines.count(h) != 1 for h in headings) or lines.count('* Where:') > 1:
        return _unknown(True)
    what, end = (lines.index(h) for h in headings)
    if not start < what < end or not any(x.strip() for x in lines[end + 1:]):
        return _unknown(True)
    # Causes anywhere before the help boundary imply uncertain nesting/order.
    if any('Caused by:' in x for x in lines[start:end]):
        return _unknown(True)
    result = _unknown()
    if '* Where:' in lines:
        where = lines.index('* Where:')
        if not start < where < what:
            return _unknown(True)
        location = [x for x in lines[where + 1:what] if x.strip()]
        if len(location) != 1:
            return _unknown(True)
        match = re.fullmatch(r"(?:Settings file|Build file) '([^'\r\n]{1,160})' line: ([0-9]{1,6})", location[0])
        if not match or match[1] not in PUBLIC_SCRIPTS:
            return _unknown(True)
        script, line = match[1], int(match[2])
        if not 1 <= line <= PUBLIC_SCRIPTS[script]['lines']:
            return _unknown(True)
        result.update(publicScriptRef=script, publicLine=line)
    body = [x for x in lines[what + 1:end] if x.strip()]
    # Never search a later help message/stack trace for a more useful diagnosis.
    if len(body) != 1:
        return _unknown(True)
    message = body[0]
    pair = None
    if re.fullmatch(r"A problem occurred evaluating settings '[^'\r\n]{1,120}'\.", message):
        pair = ('SETTINGS_EVALUATION', 'EVALUATION_FAILED')
    elif message == "A problem occurred configuring project ':app'.":
        pair = ('CONFIGURATION', 'EVALUATION_FAILED')
    elif message == "Could not compile settings file 'android/settings.gradle'.":
        pair = ('SCRIPT_COMPILATION', 'SCRIPT_COMPILE_FAILED')
    elif message == "Plugin [id: 'com.facebook.react.settings'] was not found.":
        pair = ('PLUGIN_RESOLUTION', 'PLUGIN_NOT_FOUND')
    elif message == "Could not resolve all files for configuration ':app:internalPlayReleaseRuntimeClasspath'.":
        pair = ('DEPENDENCY_RESOLUTION', 'DEPENDENCY_UNRESOLVED')
    elif message == "Execution failed for task ':app:veroryPublicClosureProbe'.":
        pair = ('TASK_ENTRY', 'PROBE_EXECUTION_FAILED')
    else:
        match = re.fullmatch(r"Error: Cannot find module '([^'\r\n]{1,100})'", message)
        if match and match[1] in MODULES:
            phase = ('SETTINGS_EVALUATION' if result['publicScriptRef'] == 'android/settings.gradle'
                     else 'CONFIGURATION' if result['publicScriptRef'] else 'UNKNOWN')
            pair = (phase, 'NODE_MODULE_NOT_FOUND')
            result['recognizedPublicModule'] = match[1]
    if pair is None:
        return _unknown()
    if (result['publicScriptRef'] is not None and pair[0] == 'SETTINGS_EVALUATION'
            and result['publicScriptRef'] != 'android/settings.gradle'):
        return _unknown(True)
    result.update(phase=pair[0], failureCategory=pair[1],
                  evidenceLevel='OBSERVED_SYNTAX_UNTRUSTED')
    validate_observation(result)
    return result
