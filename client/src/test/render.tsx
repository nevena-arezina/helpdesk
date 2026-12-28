import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";

interface RenderOptions {
  // Render ui at this URL, matched against path, so useParams works.
  route?: { path: string; url: string };
}

export function renderWithQuery(ui: React.ReactElement, { route }: RenderOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={route ? [route.url] : undefined}>
      <QueryClientProvider client={queryClient}>
        {route ? (
          <Routes>
            <Route path={route.path} element={ui} />
          </Routes>
        ) : (
          ui
        )}
      </QueryClientProvider>
    </MemoryRouter>
  );
}
