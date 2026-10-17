"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TASK_TYPES = void 0;
exports.parseVersionedJson = parseVersionedJson;
/** Internal authoring archetypes, not an official OPIc taxonomy. Existing values stay stable. */
exports.TASK_TYPES = ['description', 'routine', 'experience', 'comparison', 'problem_solution',
    'change_over_time', 'preference_reason', 'roleplay', 'opinion'];
function parseVersionedJson(rawJson) {
    if (!rawJson)
        return { version: 'unknown', data: null };
    try {
        const parsed = JSON.parse(rawJson);
        const version = typeof parsed?.schema_version === 'string' ? parsed.schema_version : '1.0';
        return { version, data: parsed };
    }
    catch {
        return { version: 'invalid', data: null };
    }
}
