export default function CodeInput({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <label>6-digit code
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" required autoFocus />
    </label>
  );
}
