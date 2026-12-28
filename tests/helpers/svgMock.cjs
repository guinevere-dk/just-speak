const React = require('react');

const cache = new Map();

function createMockComponent(name) {
  const Component = React.forwardRef(function SvgMockComponent(props, ref) {
    return React.createElement(name, { ...props, ref });
  });
  Component.displayName = name;
  return Component;
}

const DefaultSvg = createMockComponent('Svg');
const target = {
  __esModule: true,
  default: DefaultSvg,
  Svg: DefaultSvg,
};

module.exports = new Proxy(target, {
  get(obj, prop) {
    if (prop in obj) return obj[prop];
    if (prop === 'then' || typeof prop === 'symbol') return undefined;
    const key = String(prop);
    if (!cache.has(key)) {
      cache.set(key, createMockComponent('Svg' + key));
    }
    return cache.get(key);
  },
});
