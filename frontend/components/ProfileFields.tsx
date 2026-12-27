import { ALLERGENS, CITIES, DIETS, type Profile } from "@/lib/api";

// The food rules, for sign-up and for editing. Read them back with readProfile().
export default function ProfileFields({ me }: { me?: Profile }) {
  const other = me?.allergens.filter(a => !ALLERGENS[a]).join(", ") ?? "";
  return (
    <>
      <label className="fld">City <select name="city" defaultValue={me?.city ?? "Bengaluru"}>{CITIES.map(c => <option key={c}>{c}</option>)}</select></label>
      <label className="fld">Delivery address <input name="address" maxLength={300} autoComplete="street-address" defaultValue={me?.address ?? ""} /></label>
      <fieldset className="chk"><legend>I eat</legend>
        {Object.entries(DIETS).map(([k, v]) => <label key={k}><input type="radio" name="diet" value={k} defaultChecked={(me?.diet ?? "veg") === k} /><span>{v}</span></label>)}
      </fieldset>
      <fieldset className="chk"><legend>Never give me</legend>
        {Object.entries(ALLERGENS).map(([k, v]) => <label key={k}><input type="checkbox" name="allergens" value={k} defaultChecked={me?.allergens.includes(k)} /><span>{v}</span></label>)}
      </fieldset>
      <label className="fld">Other allergies, separated by commas <input name="other" defaultValue={other} /></label>
      <label className="fld">Usual budget for one order, in rupees <input name="budget" type="number" min={1} max={1000000} defaultValue={me ? me.budget ?? "" : 500} /></label>
    </>
  );
}

export function readProfile(form: HTMLFormElement): Profile {
  const f = new FormData(form);
  return {
    city: String(f.get("city")), address: String(f.get("address") ?? ""), diet: String(f.get("diet") ?? "veg"), budget: Number(f.get("budget")) || null,
    allergens: [...f.getAll("allergens").map(String), ...String(f.get("other") ?? "").split(",").map(s => s.trim()).filter(Boolean)],
  };
}
