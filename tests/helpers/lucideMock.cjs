const React = require('react');

const cache = new Map();
const target = { __esModule: true };

module.exports = new Proxy(target, {
  get(obj, prop) {
    if (prop in obj) return obj[prop];
    if (prop === 'then' || typeof prop === 'symbol') return undefined;
    if (!cache.has(prop)) {
      const Icon = React.forwardRef(function LucideMockIcon(props, ref) {
        return React.createElement('Lucide' + String(prop), { ...props, ref });
      });
      Icon.displayName = 'Lucide' + String(prop);
      cache.set(prop, Icon);
    }
    return cache.get(prop);
  },
});
