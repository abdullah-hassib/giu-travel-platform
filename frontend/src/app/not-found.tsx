import { PageState } from "@/components/ui/status";
import { LinkButton } from "@/components/ui/button";
export default function NotFound() { return <PageState title="A little off the map" description="We couldn’t find that page. Let’s get you back on track." action={<LinkButton href="/">Back to discover</LinkButton>} />; }
