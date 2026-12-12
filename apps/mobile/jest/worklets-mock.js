// Worklets stand-in for Jest: everything runs synchronously on the JS thread.
module.exports = {
  __esModule: true,
  scheduleOnRN: (fn, ...args) => fn(...args),
  scheduleOnUI: (fn, ...args) => fn(...args),
  runOnJS: (fn) => fn,
  runOnUI: (fn) => fn,
};
