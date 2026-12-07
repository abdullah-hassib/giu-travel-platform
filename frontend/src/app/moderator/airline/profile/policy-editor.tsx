"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/status";
import { errorMessage } from "@/lib/api/errors";
import styles from "../../../flights/flights.module.css";
import type { AssignedAirline, BaggagePolicy, CancellationTier } from "../airline-contracts";

export type PolicyChange =
  | { kind: "baggage-policy"; data: BaggagePolicy }
  | { kind: "cancellation-policy"; data: { tiers: CancellationTier[] } };

type TierDraft = { id: number; daysBeforeDeparture: string; refundPercentage: string };

function tierDrafts(tiers: CancellationTier[]): TierDraft[] {
  return tiers.length ? tiers.map((tier, id) => ({
    id,
    daysBeforeDeparture: String(tier.daysBeforeDeparture),
    refundPercentage: String(tier.refundPercentage),
  })) : [{ id: 0, daysBeforeDeparture: "", refundPercentage: "" }];
}

export function PolicyEditor({ profile, onSave, busy, pending }: {
  profile: AssignedAirline;
  onSave: (change: PolicyChange) => Promise<AssignedAirline>;
  busy: boolean;
  pending?: PolicyChange["kind"];
}) {
  const [tiers, setTiers] = useState(() => tierDrafts(profile.cancellationPolicy));
  const nextTierId = useRef(tiers.length);
  const [bagNotice, setBagNotice] = useState<{ success: boolean; message: string }>();
  const [tierNotice, setTierNotice] = useState<{ success: boolean; message: string }>();
  const [tierErrors, setTierErrors] = useState<Record<number, string>>({});

  async function saveBaggage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBagNotice(undefined);
    const data = new FormData(event.currentTarget);
    const policy = { extraBagPrice: Number(data.get("extraBagPrice")), maxExtraBags: Number(data.get("maxExtraBags")) };
    if (!Number.isSafeInteger(Math.round(policy.extraBagPrice * 100)) || !Number.isSafeInteger(policy.maxExtraBags)) {
      setBagNotice({ success: false, message: "Enter a smaller price or bag limit." });
      return;
    }
    try {
      await onSave({ kind: "baggage-policy", data: policy });
      setBagNotice({ success: true, message: "Baggage policy saved." });
    } catch (error) {
      setBagNotice({ success: false, message: errorMessage(error) });
    }
  }

  function changeTier(id: number, field: "daysBeforeDeparture" | "refundPercentage", value: string) {
    setTiers((current) => current.map((tier) => tier.id === id ? { ...tier, [field]: value } : tier));
  }

  async function saveCancellation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setTierNotice(undefined);
    const validation: Record<number, string> = {};
    const days = tiers.map((tier) => Number(tier.daysBeforeDeparture));
    tiers.forEach((tier, index) => {
      if (!Number.isSafeInteger(days[index])) validation[tier.id] = "Enter a smaller number of days.";
      else if (days.indexOf(days[index]) !== index) validation[tier.id] = "Use a different day threshold for each tier.";
    });
    setTierErrors(validation);
    if (Object.keys(validation).length) return;
    try {
      const updated = await onSave({
        kind: "cancellation-policy",
        data: { tiers: tiers.map((tier, index) => ({
          daysBeforeDeparture: days[index], refundPercentage: Number(tier.refundPercentage),
        })) },
      });
      const saved = tierDrafts(updated.cancellationPolicy);
      nextTierId.current = saved.length;
      setTiers(saved);
      setTierNotice({ success: true, message: "Cancellation policy saved." });
    } catch (error) {
      setTierNotice({ success: false, message: errorMessage(error) });
    }
  }

  return <>
    <section className={styles.panel}>
      <h2>Baggage policy</h2>
      <form className={styles.bookingFields} onSubmit={(event) => void saveBaggage(event)}>
        <fieldset className={styles.bookingFields} disabled={busy}>
          <div className={styles.grid}>
            <FormField key={profile.baggagePolicy?.extraBagPrice} label="Price per extra bag (USD)" name="extraBagPrice"
              type="number" min="0.01" step="0.01" required defaultValue={profile.baggagePolicy?.extraBagPrice} />
            <FormField key={`bags-${profile.baggagePolicy?.maxExtraBags}`} label="Maximum extra bags per passenger" name="maxExtraBags"
              type="number" min="0" required defaultValue={profile.baggagePolicy?.maxExtraBags} />
          </div>
        </fieldset>
        {bagNotice && <Alert tone={bagNotice.success ? "success" : "error"}>{bagNotice.message}</Alert>}
        <div><Button type="submit" variant="secondary" pending={pending === "baggage-policy"} disabled={busy}>Save baggage policy</Button></div>
      </form>
    </section>
    <section className={styles.panel}>
      <h2>Cancellation policy</h2>
      <form className={styles.bookingFields} onSubmit={(event) => void saveCancellation(event)}>
        <fieldset className={styles.bookingFields} disabled={busy}>
          {tiers.map((tier, index) => <fieldset key={tier.id} className={styles.result}>
            <legend>Refund tier {index + 1}</legend>
            <div className={styles.grid}>
              <FormField label="Minimum days before departure" type="number" min="0" required value={tier.daysBeforeDeparture}
                error={tierErrors[tier.id]} onChange={(event) => changeTier(tier.id, "daysBeforeDeparture", event.target.value)} />
              <FormField label="Refund percentage" type="number" min="0" max="100" step="0.01" required value={tier.refundPercentage}
                onChange={(event) => changeTier(tier.id, "refundPercentage", event.target.value)} />
            </div>
            {tiers.length > 1 && <div><Button type="button" variant="quiet"
              aria-label={`Remove refund tier ${index + 1}`}
              onClick={() => setTiers((current) => current.filter((item) => item.id !== tier.id))}>Remove tier</Button></div>}
          </fieldset>)}
          <div><Button type="button" variant="secondary" onClick={() => {
            const id = nextTierId.current++;
            setTiers((current) => [...current, { id, daysBeforeDeparture: "", refundPercentage: "" }]);
          }}>Add refund tier</Button></div>
        </fieldset>
        {tierNotice && <Alert tone={tierNotice.success ? "success" : "error"}>{tierNotice.message}</Alert>}
        <div><Button type="submit" variant="secondary" pending={pending === "cancellation-policy"} disabled={busy}>Save cancellation policy</Button></div>
      </form>
    </section>
  </>;
}
