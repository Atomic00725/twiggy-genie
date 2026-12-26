import { ZodError } from "zod";

/** An error we expect, such as "restaurant is closed". Its message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** What we tell the outside world about an error. The API and the MCP server both use this. */
export function publicError(error: unknown): { code: string; message: string; status: number } {
  if (error instanceof AppError) return { code: error.code, message: error.message, status: error.status };
  if (error instanceof ZodError) {
    const [issue] = error.issues;
    return { code: "BAD_INPUT", message: `${issue.path.join(".") || "body"}: ${issue.message}`, status: 400 };
  }
  console.error(error); // the details stay in our logs
  return { code: "SERVER_ERROR", message: "Something went wrong on our side. Please try again.", status: 500 };
}
