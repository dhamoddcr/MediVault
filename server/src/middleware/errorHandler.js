/**
 * Global Error Handler Middleware
 * Catches all errors and returns a consistent error response.
 */
import { ApiResponse } from '../utils/apiResponse.js';

export const errorHandler = (err, req, res, next) => {
  // Log error in development
  if (process.env.NODE_ENV === 'development') {
    console.error('ERROR:', {
      message: err.message,
      stack: err.stack,
      statusCode: err.statusCode,
    });
  }

  // Prisma known request error
  if (err.code === 'P2002') {
    return ApiResponse.error(
      res,
      'A record with this information already exists.',
      409
    );
  }

  if (err.code === 'P2025') {
    return ApiResponse.error(res, 'Record not found.', 404);
  }

  // Joi validation error
  if (err.isJoi) {
    const messages = err.details.map((d) => d.message);
    return ApiResponse.error(res, 'Validation Error', 422, messages);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return ApiResponse.error(res, 'Invalid token.', 401);
  }

  if (err.name === 'TokenExpiredError') {
    return ApiResponse.error(res, 'Token has expired.', 401);
  }

  // Custom application error
  if (err.isOperational) {
    return ApiResponse.error(res, err.message, err.statusCode, err.errors || null);
  }

  // Unknown errors
  return ApiResponse.error(
    res,
    process.env.NODE_ENV === 'development' ? err.message : 'Internal Server Error',
    500
  );
};

/**
 * 404 Not Found handler
 */
export const notFoundHandler = (req, res) => {
  return ApiResponse.error(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
};
