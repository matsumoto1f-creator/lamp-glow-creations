import { createFileRoute } from "@tanstack/react-router";

// My follow-ups: Asad's calendar feed for Google Calendar (see src/lib/cadence.server.ts).
// The secret in the link is the key; it lists touches and changes nothing.
export const Route = createFileRoute("/api/follow-up/feed")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { feedGet } = await import("@/lib/cadence.server");
        return feedGet(request);
      },
    },
  },
});
