/**
 * Request Validation Middleware
 * Uses Joi schemas to validate request body, params, and query.
 */
import { ValidationError } from '../utils/errors.js';

export const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const messages = error.details.map((detail) => detail.message);
      throw new ValidationError('Validation failed', messages);
    }

    // Safely assign validated properties without reassigning getter-only objects
    if (property === 'body') {
      req.body = value;
    } else if (property === 'query') {
      // req.query is a getter in Node.js HTTP/Express - assign properties
      for (const key of Object.keys(req.query)) {
        if (!(key in value)) {
          delete req.query[key];
        }
      }
      Object.assign(req.query, value);
    } else if (property === 'params') {
      Object.assign(req.params, value);
    }

    next();
  };
};
