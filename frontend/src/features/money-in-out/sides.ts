import type { TransferResponse } from "@/api/generated"

/** [transaction] and the [other] side of its Transfer or its match, the money out first. */
export function outAndInto(
  transaction: TransferResponse,
  other: TransferResponse
) {
  return transaction.amountCents < 0
    ? [transaction, other]
    : [other, transaction]
}
