import { FormField } from "@/components/ui/form-field";
import styles from "../../../flights/flights.module.css";

export function readCabin(form: FormData, category: string) {
  const number = (field: string) => Number(form.get(`${category}-${field}`));
  return {
    category,
    price: Math.round(number("price") * 100),
    totalSeats: number("seats"),
    freeBags: number("bags"),
    maxWeightPerBag: number("weight"),
  };
}

export function cabinErrors(cabin: ReturnType<typeof readCabin>, minSeats = 1) {
  const errors: Record<string, string> = {};
  if (!Number.isSafeInteger(cabin.price)) errors[`${cabin.category}-price`] = "Enter a smaller fare.";
  if (!Number.isSafeInteger(cabin.totalSeats)) errors[`${cabin.category}-seats`] = "Enter a smaller seat capacity.";
  else if (cabin.totalSeats < minSeats) errors[`${cabin.category}-seats`] = "Capacity cannot be below booked plus held seats.";
  if (!Number.isSafeInteger(cabin.freeBags)) errors[`${cabin.category}-bags`] = "Enter a smaller baggage allowance.";
  return errors;
}

export function CabinFields({ category, errors, existing, minSeats = 1 }: {
  category: string;
  errors: Record<string, string>;
  existing?: { totalSeats: number; price: number };
  minSeats?: number;
}) {
  return <div className={styles.grid}>
    <FormField name={`${category}-seats`} label="Seat capacity" type="number" min={minSeats}
      defaultValue={existing?.totalSeats} required error={errors[`${category}-seats`]} />
    <FormField name={`${category}-price`} label="Fare per seat (USD)" type="number" min="0.01" step="0.01"
      defaultValue={existing ? existing.price / 100 : undefined} required error={errors[`${category}-price`]} />
    {!existing && <>
      <FormField name={`${category}-bags`} label="Free bags" type="number" min="0" defaultValue="1" required
        error={errors[`${category}-bags`]} />
      <FormField name={`${category}-weight`} label="Maximum weight per bag (kg)" type="number" min="0.01" step="0.01" required />
    </>}
  </div>;
}
