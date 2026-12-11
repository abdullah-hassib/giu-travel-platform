"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { cabinCategories } from "../../../flights/flight-contracts";
import styles from "../../../flights/flights.module.css";
import type { AssignedFlight } from "../airline-contracts";
import { CabinFields, cabinErrors, readCabin } from "./cabin-fields";

export function CabinEditor({ flight, onClose, onSave }: { flight: AssignedFlight; onClose: () => void; onSave: (message: string) => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [category, setCategory] = useState(flight.cabins[0]?.category ?? cabinCategories[0]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const cabin = flight.cabins.find((item) => item.category === category);
  const minSeats = Math.max(1, (cabin?.bookedSeats ?? 0) + (cabin?.heldSeats ?? 0));
  useEffect(() => { heading.current?.focus(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setProblem("");
    const values = readCabin(new FormData(event.currentTarget), category);
    const fields = cabinErrors(values, minSeats);
    setErrors(fields);
    if (Object.keys(fields).length) return;
    const patch = cabin ? {
      ...(values.price !== cabin.price && { price: values.price }),
      ...(values.totalSeats !== cabin.totalSeats && { totalSeats: values.totalSeats }),
    } : undefined;
    if (patch && !Object.keys(patch).length) {
      setProblem("Change the fare or seat capacity before saving.");
      return;
    }

    const path = `/flights/${encodeURIComponent(flight.id)}/cabins`;
    setPending(true);
    try {
      if (cabin) await api.request<AssignedFlight>(`${path}/${encodeURIComponent(category)}`, { method: "PATCH", json: patch });
      else await api.request<AssignedFlight>(path, { method: "POST", json: values });
      onSave(`${category} cabin ${cabin ? "updated" : "added"} for ${flight.flightNumber}.`);
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return <section className={styles.panel} aria-labelledby="cabin-editor">
    <h2 id="cabin-editor" tabIndex={-1} ref={heading}>Manage {flight.flightNumber} cabins</h2>
    <form className={styles.bookingFields} onSubmit={(event) => void submit(event)}>
      <fieldset className={styles.bookingFields} disabled={pending}>
        <div className="field">
          <label htmlFor="manage-cabin-category">Cabin category</label>
          <select id="manage-cabin-category" value={category} onChange={(event) => {
            setCategory(event.target.value);
            setErrors({});
            setProblem("");
          }}>
            {cabinCategories.map((item) => <option key={item} value={item}>
              {item} · {flight.cabins.some((existing) => existing.category === item) ? "Existing" : "Add cabin"}
            </option>)}
          </select>
        </div>
        {cabin && <p className="muted">{cabin.bookedSeats} booked · {cabin.heldSeats} held. Minimum capacity {minSeats}.</p>}
        <CabinFields key={category} category={category} existing={cabin} errors={errors} minSeats={minSeats} />
      </fieldset>
      {problem && <Alert tone="error">{problem}</Alert>}
      <div className="actions">
        <Button type="submit" pending={pending}>{cabin ? "Save cabin" : "Add cabin"}</Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>Close editor</Button>
      </div>
    </form>
  </section>;
}
