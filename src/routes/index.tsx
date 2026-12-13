import { createFileRoute } from "@tanstack/react-router";
import { PcrDashboard } from "@/components/pcr-dashboard";
import { getNiftyPcr } from "@/lib/nifty/get-pcr";

export const Route = createFileRoute("/")({
  loader: () => getNiftyPcr(),
  component: Home,
});

function Home() {
  const initial = Route.useLoaderData();
  return <PcrDashboard initial={initial} />;
}
