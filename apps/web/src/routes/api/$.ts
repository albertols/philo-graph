import { createFileRoute } from "@tanstack/react-router";
import { handleApi } from "../../server/api.ts";

// Every method under /api/ goes to the Hono application.
export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      ANY: ({ request }) => handleApi(request),
    },
  },
});
