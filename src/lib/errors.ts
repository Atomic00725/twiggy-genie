/** A problem we expect and can explain, such as "this restaurant is closed". */
export class AppError extends Error {
  constructor(
    public code: string, // short name for programs, e.g. RESTAURANT_CLOSED
    message: string, // plain sentence for people and for the agent
    public status = 400, // HTTP status used by the website's API
  ) {
    super(message);
  }
}
