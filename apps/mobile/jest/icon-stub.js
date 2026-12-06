// Stubs every @solar-icons/react-native subpath in tests. Jest's resolver does
// not honour the package's `exports` subpaths the way Metro does, and icons are
// presentational, so any imported icon renders as a no-op element.
const React = require('react');

const Icon = (props) => React.createElement('Icon', props, null);

module.exports = new Proxy(
  { __esModule: true },
  {
    get: (_target, prop) => {
      if (prop === '__esModule') return true;
      return Icon;
    },
  },
);
