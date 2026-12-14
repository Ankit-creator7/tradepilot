export function errorHandler(err, req, res, _next) {
  if (process.env.NODE_ENV !== 'test') {
    console.error(err.stack || err.message);
  }

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    return res.status(400).json({
      error: { message: 'Invalid resource identifier' },
    });
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation failed';
    return res.status(400).json({
      error: { message: firstMsg },
    });
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    return res.status(409).json({
      error: { message: 'A record with this value already exists' },
    });
  }

  // Multer upload errors (e.g., file too large)
  if (err.name === 'MulterError') {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({
      error: { message: err.message || 'File upload error' },
    });
  }

  const status = err.status || err.statusCode || 500;
  const isProdUnhandled = process.env.NODE_ENV === 'production' && status >= 500;

  return res.status(status).json({
    error: {
      message: isProdUnhandled ? 'Internal server error' : (err.message || 'Internal server error'),
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    },
  });
}
