"use client";
import { PageState } from "@/components/ui/status";
import { Button, LinkButton } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <PageState title="Something didn’t go to plan" description="Please try again, or return to discover."
    action={<><Button onClick={reset}>Try again</Button><LinkButton href="/" variant="secondary">Back to discover</LinkButton></>} />;
}
