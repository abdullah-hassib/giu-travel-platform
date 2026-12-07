"use client";

import { SessionGuard } from "@/components/auth/session-guard";
import { PageState } from "@/components/ui/status";
import { LinkButton } from "@/components/ui/button";

// Destination reserved for the later accounts issue; H1 does not implement password forms.
export default function PasswordRequiredPage() {
  return <SessionGuard allowPasswordChange><div className="container"><PageState title="Your account needs a new password"
    description="Your temporary password must be replaced before you can use your workspace. Please contact your platform administrator for help while account settings are being prepared."
    action={<LinkButton variant="secondary" href="/">Back to discover</LinkButton>} /></div></SessionGuard>;
}
