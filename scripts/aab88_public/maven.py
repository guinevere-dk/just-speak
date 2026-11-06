"""Bounded, offline inspection of caller-supplied public Maven POM text.

``inspect_pom(xml_text, public_documents={"g:a:v": pom_text})`` returns a JSON-safe
model. ``dependencies`` contains direct/inherited declarations, preserving
scope, optional and exclusions. ``runtimeDependencies`` is its compile/runtime
subset; optional declarations are retained, NOT promoted to mandatory transitives.
``dependencyConstraints`` contains dependencyManagement entries, never edges.

Supported subset: literal pinned coordinates, local/inherited properties, parent
inheritance, dependency overrides, and at most one imported BOM per model layer.
Parents/BOMs must be present in the explicit string map and identity-match its key.
Unsupported/ambiguous models raise MavenInspectionError with a fixed public code.
No filesystem, URL, environment, artifact lookup, plugin execution, variant
selection, version mediation or transitive resolver is implemented. A successful
inspection ALWAYS has graphComplete=False and is not an executable closure.

Semantics references: Maven's Introduction to the Dependency Mechanism and
Maven 3.9.11 Model reference. This module does not claim full Maven compatibility.
"""
from __future__ import annotations

from copy import deepcopy
import re
from xml.etree import ElementTree as ET

MAX_XML_BYTES = 1_048_576
MAX_DOCUMENTS = 64
MAX_TOTAL_BYTES = 8_388_608
MAX_DEPTH = 16
MAX_ELEMENTS = 20_000
MAX_XML_DEPTH = 64
MAX_ENTRIES = 4096
MAX_TEXT = 4096
MAX_PROPERTY_STEPS = 1024
_NS = 'http://maven.apache.org/POM/4.0.0'
_TOKEN = re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,255}\Z')
_PROPERTY = re.compile(r'\$\{([A-Za-z0-9_.-]+)\}')
_SCOPES = {'compile', 'runtime', 'provided', 'test'}
_FIELDS = {'groupId', 'artifactId', 'version', 'type', 'classifier', 'scope', 'optional'}
_DESCRIPTIVE = {'name', 'description', 'url', 'inceptionYear', 'organization',
                'licenses', 'developers', 'contributors', 'scm', 'issueManagement',
                'ciManagement', 'mailingLists'}
_ROOT_FIELDS = {'modelVersion', 'parent', 'groupId', 'artifactId', 'version',
                'packaging', 'properties', 'dependencies', 'dependencyManagement'}


class MavenInspectionError(ValueError):
    """Fail-closed fixed error code; never include raw XML, paths or credentials."""
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def _fail(code):
    raise MavenInspectionError(code)


def _token(value, code='INVALID_COORDINATE'):
    if not isinstance(value, str) or not _TOKEN.fullmatch(value):
        _fail(code)
    return value


def _version(value):
    _token(value, 'UNPINNED_VERSION')
    if value.upper() in {'LATEST', 'RELEASE'} or value.upper().endswith('-SNAPSHOT'):
        _fail('UNPINNED_VERSION')
    return value


def _coordinate(value):
    if not isinstance(value, str) or len(value.split(':')) != 3:
        _fail('INVALID_COORDINATE')
    g, a, v = value.split(':')
    return ':'.join((_token(g), _token(a), _version(v)))


def _children(node, allowed):
    result = {}
    for child in node:
        if child.tag not in allowed:
            _fail('UNSUPPORTED_ELEMENT')
        if child.tag in result:
            _fail('DUPLICATE_ELEMENT')
        result[child.tag] = child
    return result


def _text(node, *, empty=False):
    if node is None:
        return None
    if len(node) or node.attrib:
        _fail('UNSUPPORTED_STRUCTURE')
    value = (node.text or '').strip()
    if len(value) > MAX_TEXT or (not value and not empty):
        _fail('INVALID_TEXT')
    return value


def _dependency(node):
    fields = _children(node, _FIELDS | {'exclusions'})
    result = {name: _text(fields.get(name)) for name in _FIELDS}
    if not result['groupId'] or not result['artifactId']:
        _fail('MISSING_DEPENDENCY_IDENTITY')
    result['exclusions'] = []
    if 'exclusions' in fields:
        for exclusion in fields['exclusions']:
            if exclusion.tag != 'exclusion':
                _fail('UNSUPPORTED_ELEMENT')
            e = _children(exclusion, {'groupId', 'artifactId'})
            if set(e) != {'groupId', 'artifactId'}:
                _fail('INVALID_EXCLUSION')
            result['exclusions'].append({k: _text(e[k]) for k in ('groupId', 'artifactId')})
    return result


def _dependencies(node):
    if node is None:
        return []
    if len(node) > MAX_ENTRIES:
        _fail('ENTRY_LIMIT')
    result = []
    for child in node:
        if child.tag != 'dependency':
            _fail('UNSUPPORTED_ELEMENT')
        result.append(_dependency(child))
    return result


def _parse(xml_text):
    if not isinstance(xml_text, str):
        _fail('XML_TEXT_REQUIRED')
    try:
        size = len(xml_text.encode('utf-8'))
    except UnicodeError:
        _fail('MALFORMED_XML')
    if size > MAX_XML_BYTES:
        _fail('XML_SIZE_LIMIT')
    if '\0' in xml_text or re.search(r'<!\s*(?:DOCTYPE|ENTITY)\b', xml_text, re.I):
        _fail('XML_DTD_OR_ENTITY_FORBIDDEN')
    try:
        root = ET.fromstring(xml_text)
    except (ET.ParseError, ValueError):
        _fail('MALFORMED_XML')
    if root.tag not in ('project', '{' + _NS + '}project'):
        _fail('INVALID_PROJECT_ROOT')
    namespace = '{' + _NS + '}' if root.tag.startswith('{') else ''
    count = 0
    todo = [(root, 1, ())]
    while todo:
        node, depth, path = todo.pop()
        count += 1
        if depth > MAX_XML_DEPTH or count > MAX_ELEMENTS:
            _fail('XML_STRUCTURE_LIMIT')
        if namespace:
            if not node.tag.startswith(namespace):
                _fail('FOREIGN_NAMESPACE')
            node.tag = node.tag[len(namespace):]
        elif node.tag.startswith('{'):
            _fail('FOREIGN_NAMESPACE')
        if node.tag in {'profiles', 'profile'}:
            _fail('UNSUPPORTED_PROFILES')
        if node.tag == 'dependency' and path not in {
                ('project', 'dependencies'), ('project', 'dependencyManagement', 'dependencies')}:
            _fail('UNSUPPORTED_DEPENDENCY_LOCATION')
        if node is not root and node.attrib:
            _fail('UNSUPPORTED_ATTRIBUTES')
        todo.extend((c, depth + 1, path + (node.tag,)) for c in node)
    if any(k != '{http://www.w3.org/2001/XMLSchema-instance}schemaLocation' for k in root.attrib):
        _fail('UNSUPPORTED_ATTRIBUTES')
    fields = _children(root, _ROOT_FIELDS | _DESCRIPTIVE)
    if _text(fields.get('modelVersion')) != '4.0.0':
        _fail('UNSUPPORTED_MODEL_VERSION')
    properties = {}
    if 'properties' in fields:
        for node in fields['properties']:
            key = _token(node.tag, 'INVALID_PROPERTY_NAME')
            if key in properties or key.startswith(('env.', 'settings.', 'project.', 'pom.')):
                _fail('UNSUPPORTED_PROPERTY')
            properties[key] = _text(node, empty=True)
    parent = None
    if 'parent' in fields:
        p = _children(fields['parent'], {'groupId', 'artifactId', 'version', 'relativePath'})
        if not {'groupId', 'artifactId', 'version'} <= set(p):
            _fail('INVALID_PARENT')
        # relativePath has no filesystem interpretation: explicit document-map-only.
        if 'relativePath' in p:
            _text(p['relativePath'], empty=True)
        parent = _coordinate(':'.join(_text(p[k]) for k in ('groupId', 'artifactId', 'version')))
    management = []
    if 'dependencyManagement' in fields:
        dm = _children(fields['dependencyManagement'], {'dependencies'})
        management = _dependencies(dm.get('dependencies'))
    return {'parent': parent, 'properties': properties,
            'groupId': _text(fields.get('groupId')), 'artifactId': _text(fields.get('artifactId')),
            'version': _text(fields.get('version')), 'packaging': _text(fields.get('packaging')) or 'jar',
            'dependencies': _dependencies(fields.get('dependencies')), 'management': management}


def _expand(value, context, trail=(), budget=None):
    if value is None:
        return None
    if budget is None:
        budget = [MAX_PROPERTY_STEPS]
    budget[0] -= 1
    if budget[0] < 0:
        _fail('PROPERTY_EXPANSION_LIMIT')
    if len(trail) > MAX_DEPTH:
        _fail('PROPERTY_DEPTH_LIMIT')
    def replacement(match):
        key = match.group(1)
        if key in trail:
            _fail('PROPERTY_CYCLE')
        if key not in context or context[key] is None:
            _fail('UNRESOLVED_PROPERTY')
        return _expand(context[key], context, trail + (key,), budget)
    expanded = _PROPERTY.sub(replacement, value)
    if '${' in expanded or len(expanded) > MAX_TEXT:
        _fail('UNRESOLVED_PROPERTY')
    return expanded


def _key(dependency):
    return (dependency['groupId'], dependency['artifactId'],
            dependency.get('type') or 'jar', dependency.get('classifier') or '')


def _expand_dependency(raw, context):
    dep = {k: _expand(raw[k], context) for k in _FIELDS}
    for field in ('groupId', 'artifactId'):
        _token(dep[field])
    for field in ('type', 'classifier'):
        if dep[field] is not None:
            _token(dep[field], 'INVALID_ARTIFACT_SELECTOR')
    if dep['version'] is not None:
        _version(dep['version'])
    if dep['scope'] is not None and dep['scope'] not in _SCOPES | {'import'}:
        _fail('UNSUPPORTED_SCOPE')
    if dep['optional'] not in (None, 'true', 'false'):
        _fail('INVALID_OPTIONAL')
    dep['exclusions'] = []
    for raw_exclusion in raw['exclusions']:
        exclusion = {k: _expand(v, context) for k, v in raw_exclusion.items()}
        for value in exclusion.values():
            if value != '*':
                _token(value, 'INVALID_EXCLUSION')
        if exclusion not in dep['exclusions']:
            dep['exclusions'].append(exclusion)
    return dep


def _merge(inherited, local):
    if inherited is None:
        return deepcopy(local)
    result = deepcopy(inherited)
    for key in _FIELDS:
        if local.get(key) is not None:
            result[key] = local[key]
    # Preserve edge-specific exclusions; never apply them globally to other edges.
    for exclusion in local['exclusions']:
        if exclusion not in result['exclusions']:
            result['exclusions'].append(deepcopy(exclusion))
    return result


def _finish(dep):
    result = deepcopy(dep)
    if not result['version']:
        _fail('UNRESOLVED_VERSION')
    _version(result['version'])
    result['type'] = result['type'] or 'jar'
    result['classifier'] = result['classifier'] or ''
    result['scope'] = result['scope'] or 'compile'
    result['optional'] = result['optional'] == 'true'
    result['coordinate'] = ':'.join(result[k] for k in ('groupId', 'artifactId', 'version'))
    return result


def _inherited_project_interpolation(layer):
    values = list(layer['properties'].values())
    for declaration in layer['dependencies'] + layer['management']:
        values.extend(value for key, value in declaration.items() if key != 'exclusions')
        values.extend(value for exclusion in declaration['exclusions'] for value in exclusion.values())
    return any('${project.' in (value or '') or '${pom.' in (value or '') for value in values)


class _Inspector:
    def __init__(self, documents):
        if type(documents) is not dict or len(documents) > MAX_DOCUMENTS:
            _fail('DOCUMENT_MAP_LIMIT')
        total = 0
        for key, text in documents.items():
            _coordinate(key)
            if not isinstance(text, str):
                _fail('XML_TEXT_REQUIRED')
            try:
                size = len(text.encode('utf-8'))
            except UnicodeError:
                _fail('MALFORMED_XML')
            if size > MAX_XML_BYTES:
                _fail('XML_SIZE_LIMIT')
            total += size
        if total > MAX_TOTAL_BYTES:
            _fail('TOTAL_XML_LIMIT')
        self.documents = documents
        self.cache = {}
        self.calls = 0

    def referenced(self, coordinate, stack, kind):
        if coordinate in stack:
            _fail('PARENT_OR_BOM_CYCLE')
        if coordinate not in self.documents:
            _fail('MISSING_' + kind + '_DOCUMENT')
        if coordinate not in self.cache:
            model = self.build(self.documents[coordinate], stack + (coordinate,), coordinate)
            if model['packaging'] != 'pom':
                _fail('REFERENCED_MODEL_NOT_POM')
            self.cache[coordinate] = model
        return self.cache[coordinate]

    def build(self, text, stack=(), expected=None):
        self.calls += 1
        if len(stack) > MAX_DEPTH or self.calls > MAX_DOCUMENTS:
            _fail('MODEL_EXPANSION_LIMIT')
        raw = _parse(text)
        parent = self.referenced(raw['parent'], stack, 'PARENT') if raw['parent'] else None
        chain = (parent['_chain'] if parent else []) + [raw]
        properties = {}
        for layer in chain:
            properties.update(layer['properties'])
        parent_parts = parent['coordinate'].split(':') if parent else (None, None, None)
        group = raw['groupId'] or parent_parts[0]
        version = raw['version'] or parent_parts[2]
        context = dict(properties)
        for prefix in ('project.', 'pom.'):
            context.update({prefix + 'groupId': group, prefix + 'artifactId': raw['artifactId'],
                            prefix + 'version': version})
            if parent:
                context.update({prefix + 'parent.' + key: value for key, value in
                                zip(('groupId', 'artifactId', 'version'), parent_parts)})
        for value in properties.values():
            _expand(value, context)
        coordinate = ':'.join((_token(_expand(group, context)),
                               _token(_expand(raw['artifactId'], context)),
                               _version(_expand(version, context))))
        if expected is not None and coordinate != expected:
            _fail('DOCUMENT_IDENTITY_MISMATCH')
        constraints = {}
        declarations = {}
        imported = []
        for layer in chain:
            # Context-dependent builtins in inherited declarations need full Maven
            # model-building semantics; do not guess their interpolation timing.
            if layer is not raw and _inherited_project_interpolation(layer):
                _fail('INHERITED_PROJECT_INTERPOLATION_UNSUPPORTED')
            managed = [_expand_dependency(d, context) for d in layer['management']]
            local = [d for d in managed if d['scope'] != 'import']
            imports = [d for d in managed if d['scope'] == 'import']
            if len(imports) > 1:
                _fail('MULTIPLE_BOM_IMPORTS_UNSUPPORTED')
            local_keys = [_key(d) for d in local]
            if len(set(local_keys)) != len(local_keys):
                _fail('DUPLICATE_CONSTRAINT')
            for declaration in imports:
                if declaration['type'] != 'pom' or declaration['classifier'] or declaration['optional'] or declaration['exclusions']:
                    _fail('UNSUPPORTED_BOM_IMPORT')
                bom_key = ':'.join((declaration['groupId'], declaration['artifactId'],
                                    _version(declaration['version'])))
                bom = self.referenced(bom_key, stack, 'BOM')
                imported.append(bom_key)
                for dep in bom['_constraints'].values():
                    key = _key(dep)
                    if key in constraints and constraints[key] != dep and key not in local_keys:
                        _fail('AMBIGUOUS_IMPORTED_CONSTRAINT')
                    if key not in constraints:
                        constraints[key] = deepcopy(dep)
            for dep in local:
                key = _key(dep)
                constraints[key] = _merge(constraints.get(key), dep)
            seen = set()
            for declaration in layer['dependencies']:
                dep = _expand_dependency(declaration, context)
                if dep['scope'] == 'import':
                    _fail('IMPORT_OUTSIDE_DEPENDENCY_MANAGEMENT')
                key = _key(dep)
                if key in seen:
                    _fail('DUPLICATE_DEPENDENCY')
                seen.add(key)
                declarations[key] = _merge(declarations.get(key), dep)
            if len(constraints) + len(declarations) > MAX_ENTRIES:
                _fail('ENTRY_LIMIT')
        dependencies = []
        for key, dep in declarations.items():
            management = constraints.get(key)
            if management and management['exclusions'] and dep['exclusions']:
                _fail('MANAGED_AND_DIRECT_EXCLUSIONS_UNSUPPORTED')
            dependencies.append(_finish(_merge(management, dep)))
        result = {'schemaVersion': 1, 'coordinate': coordinate,
                  'packaging': _token(_expand(raw['packaging'], context)), 'parent': raw['parent'],
                  'dependencies': dependencies,
                  'runtimeDependencies': [deepcopy(d) for d in dependencies if d['scope'] in {'compile', 'runtime'}],
                  'dependencyConstraints': [_finish(d) for d in constraints.values()],
                  'importedBoms': list(dict.fromkeys(imported)),
                  'graphComplete': False,
                  'inspectionScope': 'BOUNDED_PUBLIC_POM_METADATA_ONLY',
                  '_chain': chain, '_constraints': constraints}
        return result


def inspect_pom(xml_text: str, *, public_documents: dict[str, str] | None = None) -> dict:
    """Inspect the documented subset; unresolved/unsupported input raises a fixed code.

    ``public_documents`` is an exact coordinate -> XML string map, not paths or
    URLs. Its presence does NOT attest that documents are authentic/public; the
    caller must separately bind their provenance and digests. ``relativePath``
    never triggers file lookup. Only parents/imported BOMs are traversed; ordinary
    dependency declarations never fetch or recursively resolve other documents.
    """
    inspector = _Inspector({} if public_documents is None else public_documents)
    model = inspector.build(xml_text)
    return {key: value for key, value in model.items() if not key.startswith('_')}
