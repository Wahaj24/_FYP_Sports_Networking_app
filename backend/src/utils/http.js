export function sendData(res, data, status = 200) {
  return res.status(status).json({ data });
}

export function sendError(res, status, message, details) {
  return res.status(status).json({
    error: {
      message,
      details: details || undefined,
    },
  });
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function requireFields(body, fields) {
  const missing = fields.filter((key) => {
    const value = body?.[key];
    return value === undefined || value === null || value === "";
  });
  return missing;
}

export function toNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
