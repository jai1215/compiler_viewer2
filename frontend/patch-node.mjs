import util from 'node:util';

if (util && typeof util.styleText === 'function') {
  const originalStyleText = util.styleText;
  util.styleText = function (format, text, ...args) {
    if (Array.isArray(format)) {
      return format.reduce((acc, fmt) => {
        try {
          return originalStyleText(fmt, acc, ...args);
        } catch {
          return acc;
        }
      }, text);
    }
    return originalStyleText(format, text, ...args);
  };
}
