/** Sıfır her zaman ölçeğin içindedir; hepsi sıfırsa bölme hatası olmasın diye aralık 1 sayılır. */
export function scaleFor(values: number[], top: number, bottom: number): (value: number) => number {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const upper = max === min ? 1 : max;
  return (value) => top + ((upper - value) / span) * (bottom - top);
}
