// Operational error with an HTTP status; the central handler turns it into JSON.
class AppError extends Error {
  constructor(message, statusCode = 500, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}
module.exports = AppError;
