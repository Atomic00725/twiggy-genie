import { endSession, publicRoute } from "@/lib/http";

export const POST = publicRoute(endSession);
