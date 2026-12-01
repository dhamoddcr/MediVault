/**
 * Async handler wrapper for Express route handlers.
 * Catches async errors and passes them to the global error handler.
 */
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
