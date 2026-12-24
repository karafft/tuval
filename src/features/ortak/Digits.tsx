/** "09:00" gibi değerlerde rakamlar sabit genişlikte kalır, iki nokta açılmaz. */
export function Digits({ value }: { value: string }) {
  return value.split(':').map((part, index) => (
    <span key={index}>
      {index > 0 && ':'}
      <span className="digits">{part}</span>
    </span>
  ));
}
