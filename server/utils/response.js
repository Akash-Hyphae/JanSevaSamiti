export function sendSuccess(res, data = null, message = 'OK', statusCode = 200, meta = undefined) {
  const payload = { success: true, message, data };
  if (meta !== undefined) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

export function sendError(res, message = 'Something went wrong', statusCode = 500, code = 'SERVER_ERROR', details = undefined) {
  const payload = { success: false, message, code };
  if (details !== undefined) payload.details = details;
  return res.status(statusCode).json(payload);
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
