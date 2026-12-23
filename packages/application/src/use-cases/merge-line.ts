type Bin = { id: string } | null;
type MergeCandidate = {
  status: string;
  product: { id: string };
  uom: { id: string };
  from_location?: Bin;
  to_location?: Bin;
};

/**
 * Baris yang menampung scan berikutnya: produk dan satuannya sama, dan binnya belum dipilih.
 * Scan produk yang sama menambah qty baris itu; bila tidak ada, dibuat baris baru.
 *
 * Baris yang binnya sudah dipilih tidak ikut: stoknya sudah dicek untuk qty itu, dan satu produk boleh
 * diambil dari (atau dipindah ke) beberapa bin lewat beberapa baris.
 */
export function findMergeLine<L extends MergeCandidate>(
  lines: L[],
  productId: string,
  uomId: string,
): L | undefined {
  return lines.find(
    (l) =>
      l.status === 'PENDING' &&
      l.product.id === productId &&
      l.uom.id === uomId &&
      !l.from_location &&
      !l.to_location,
  );
}
