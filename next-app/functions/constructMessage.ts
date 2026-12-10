import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";

export function constructMessage(
  binCollectionDetailsArray: BinCollectionDetails[]
) {
  let message = "";
  for (const bin of binCollectionDetailsArray) {
    message += `${bin.name}: ${bin.value}\n`;
  }

  message += "\nNeed to make changes? Email: help@binday.org";
  return message;
}
