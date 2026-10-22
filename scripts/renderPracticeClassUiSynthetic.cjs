'use strict';
// Actual component/style reproduction with synthetic state. Not an Android capture.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ts = require('typescript'), React = require('react');
const root = path.resolve(__dirname, '..');
const out = process.argv[2] || path.join(root, 'scratch/practice-class-preview');
fs.mkdirSync(out, { recursive: true });
let scenario, slots, cache;
const react = { ...React, useEffect: () => {}, useRef: value => ({ current: value }), useMemo: fn => fn(),
  useState: value => { const slot = slots++; return [slot === 0 ? true : slot === 1 ? scenario.classId - 1 : value, () => {}]; } };
const native = { useWindowDimensions: () => ({ width: scenario.width, height: scenario.height, fontScale: scenario.scale }),
  StyleSheet: { create: value => value, hairlineWidth: 1 }, Platform: { OS: 'android' },
  PanResponder: { create: () => ({ panHandlers: {} }) },
  Animated: { View: 'View', Value: class { interpolate() { return '0deg'; } } } };
for (const name of ['View', 'Text', 'TouchableOpacity', 'Modal', 'ScrollView', 'ActivityIndicator', 'Pressable']) native[name] = name;
function load(file) {
  if (cache[file]) return cache[file].exports;
  const module = { exports: {} }; cache[file] = module;
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const requireUi = id => {
    if (id === 'react') return { ...react, __esModule: true, default: react };
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 24, bottom: 20, left: 0, right: 0 }), SafeAreaView: 'View' };
    if (id.endsWith('PracticeGoalContext')) return { usePracticeGoal: () => ({ goal: { version: 1, classId: 2, seconds: 90, sentences: 8 }, ready: true, available: true }) };
    if (id.includes('@expo/vector-icons')) return { __esModule: true, default: 'Icon' };
    const relative = path.relative(root, path.resolve(path.dirname(path.join(root, file)), id)).replaceAll('\\', '/');
    for (const ext of ['.ts', '.tsx']) if (fs.existsSync(path.join(root, relative + ext))) return load(relative + ext);
    return {};
  };
  vm.runInNewContext(`(function(require,module,exports){${compiled}\n})`, { console })(requireUi, module, module.exports);
  return module.exports;
}
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.map(flatten)) : value || {};
function css(style) {
  const flat = flatten(style), parts = [];
  for (let [key, value] of Object.entries(flat)) {
    if (value === undefined || value === null) continue;
    if (key === 'transform') { parts.push('transform:' + value.map(item => Object.entries(item).map(([name, amount]) => `${name}(${typeof amount === 'number' ? amount + (name === 'rotate' ? 'deg' : name.startsWith('scale') ? '' : 'px') : typeof amount === 'string' ? amount : 0})`).join(' ')).join(' ')); continue; }
    if (key.startsWith('shadow') || key === 'elevation') continue;
    if (typeof value === 'object') continue;
    if (key === 'paddingHorizontal' || key === 'marginHorizontal') { const prefix = key.startsWith('padding') ? 'padding' : 'margin'; parts.push(`${prefix}-left:${value}px;${prefix}-right:${value}px`); continue; }
    if (key === 'paddingVertical' || key === 'marginVertical') { const prefix = key.startsWith('padding') ? 'padding' : 'margin'; parts.push(`${prefix}-top:${value}px;${prefix}-bottom:${value}px`); continue; }
    if (key === 'flex') { parts.push(`flex:${value} 1 0%`); continue; }
    if (['fontSize', 'lineHeight'].includes(key)) value *= scenario.scale;
    parts.push(`${key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase())}:${typeof value === 'number' && !['flexGrow', 'flexShrink', 'fontWeight', 'opacity', 'zIndex'].includes(key) ? value + 'px' : value}`);
  }
  if (flat.shadowOpacity) parts.push(`box-shadow:${flat.shadowOffset?.width || 0}px ${flat.shadowOffset?.height || 0}px ${flat.shadowRadius || 0}px rgba(0,0,0,${flat.shadowOpacity})`);
  return parts.join(';');
}
function render(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (Array.isArray(node)) return node.map(render).join('');
  if (typeof node !== 'object') return escape(node);
  if (node.type === React.Fragment) return render(node.props.children);
  if (typeof node.type === 'function') return render(node.type(node.props));
  const { children, style, testID, contentContainerStyle } = node.props || {};
  if (node.type === 'Modal') return node.props.visible ? `<div class="modal">${render(children)}</div>` : '';
  if (node.type === 'Icon') return `<span class="icon" style="font-size:${node.props.size || 22}px;color:${node.props.color || '#737373'}">${node.props.name === 'x' ? '×' : node.props.name === 'chevron-left' ? '‹' : node.props.name === 'layers' ? '◇' : '›'}</span>`;
  if (node.type === 'ScrollView') return `<div class="scroll" style="${escape(css(style))}"><div class="view" style="${escape(css(contentContainerStyle))}">${render(children)}</div></div>`;
  return `<div class="${node.type === 'Text' ? 'text' : 'view'}" data-testid="${escape(testID || '')}" style="${escape(css(style))}">${render(children)}</div>`;
}
const scenarios = [
  { classId: 1, width: 360, height: 780, scale: 1 }, { classId: 2, width: 360, height: 780, scale: 1 },
  { classId: 3, width: 360, height: 780, scale: 1 }, { classId: 4, width: 360, height: 780, scale: 1 },
  { classId: 2, width: 320, height: 640, scale: 1.8 },
];
const panels = scenarios.map(value => {
  scenario = value; cache = {}; slots = 0;
  const Picker = load('src/features/goals/PracticeClassPicker.tsx').PracticeClassPicker;
  return `<section><p>${value.width}px · 글자 ${Math.round(value.scale * 100)}%</p><div class="phone" style="width:${value.width}px;height:${value.height}px">${render(Picker())}</div></section>`;
});
const html = `<!doctype html><meta charset="utf-8"><title>매일 오픽 · 반 선택 UI 검토</title><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#ececee;font-family:Arial,'Malgun Gothic',sans-serif;color:#1a1a1a}.panels{display:flex;gap:24px;align-items:flex-start}.phone{position:relative;background:#fbfbfb;border-radius:24px;overflow:hidden;box-shadow:0 0 0 1px #ddd}.view{display:flex;flex-direction:column;align-items:stretch;flex-shrink:0;position:relative;min-height:0}.text{white-space:pre-wrap;min-width:0}.scroll{display:flex;flex-direction:column;overflow-y:auto;min-height:0}.modal{position:absolute;inset:0;display:flex;flex-direction:column}.icon{font-size:28px;text-align:center}section>p{font-size:13px;color:#737373}</style><p>실제 React Native 컴포넌트·스타일 기반 합성 미리보기 / Android 기기 캡처 아님</p><main class="panels">${panels.join('')}</main>`;
fs.writeFileSync(path.join(out, 'ui-preview.html'), html);
console.log(path.join(out, 'ui-preview.html'));
