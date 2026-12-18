import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // A short glow fade between pages (styles.css, ::view-transition); browsers without view
    // transitions just change page.
    defaultViewTransition: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
